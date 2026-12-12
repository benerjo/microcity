/*
 * MicroCity: a top-down racing game on the real streets of Cyprus.
 * Copyright (C) 2026 benerjo
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
/**
 * Street furniture and road markings laid out from the road network and the OSM nodes,
 * in the Cyprus style (left-hand traffic, British-derived markings):
 * - stop (highway=stop): a stop sign at the kerb on the driver's left, a solid stop line
 *   across the approach lane and "STOP" painted before it;
 * - give way (highway=give_way): a double dashed line and the give-way triangle;
 * - traffic lights (highway=traffic_signals): a signal pole at the kerb of each approach
 *   with an arm over the lane, and a stop line; at a junction node, one per approach;
 * - zebra crossings (highway=crossing): white stripes across the road and the orange
 *   flashing beacons on both kerbs; signal crossings get stripes and stud lines;
 * - street lamps: the mapped ones (highway=street_lamp), and on lit roads (lit=yes) one
 *   every `lampSpacingM` at the kerb, away from junctions;
 * - kerb lines: double yellow (no waiting) along main town roads, single yellow along
 *   the others, white edge lines along motorways and trunk roads; broken at junctions
 *   and crossings.
 * Furniture becomes fixed props (world/props.js); markings are drawn into the ground
 * (render/markings-render.js). Pure (no DOM).
 */
import { offsetPolyline } from '../core/geometry.js';
import { isMerge, clipKerb } from './kerb-clip.js';

export const STREET_CONFIG = {
  /** Cyprus drives on the left: signs stand on the driver's left. */
  leftHand: true,
  /** Furniture stands this far beyond the road edge (m). */
  kerbOffsetM: 0.9,
  /** A stop line stands this far before the edge of the crossing road (m). */
  junctionClearM: 1.5,
  /** Signals not at a junction node: line this far before the node (m). */
  signalBackM: 2,
  /** "STOP" text and give-way triangle: this far before the line (m). */
  textBackM: 3.5,
  /** Furniture closer than this to another of its kind is dropped (m). */
  dedupeM: 3,
  lampSpacingM: 32,
  lampJunctionClearM: 9,
  /** A road with a mapped lamp this close gets no generated lamp there (m). */
  lampNearOsmM: 20,
  /** Roads at least this wide get lamps on both sides, staggered. */
  lampBothSidesWidthM: 11,
  /** Zebra: length along the road (m), stripe and gap width (m). */
  zebraDepthM: 3,
  stripeM: 0.5,
  /** Kerb lines per road class: 2 double yellow, 1 single yellow, 'edge' white edge. */
  kerbLines: {
    primary: 2, secondary: 2, tertiary: 1, primary_link: 1, secondary_link: 1, tertiary_link: 1,
    unclassified: 1, motorway: 'edge', trunk: 'edge', motorway_link: 'edge', trunk_link: 'edge',
  },
  kerbLineInsetM: 0.35,
  doubleGapM: 0.25,
  /** Kerb lines stop this far beyond a crossing road's edge (m). */
  kerbClearM: 2,
  /** Road classes ranked for "which approach has the stop" (lower: the minor road). */
  rank: {
    service: 0, track: 0, living_street: 1, residential: 2, unclassified: 3, tertiary: 4,
    tertiary_link: 4, secondary: 5, secondary_link: 5, primary: 6, primary_link: 6,
    trunk: 7, trunk_link: 7, motorway: 8, motorway_link: 8,
  },
  /** Signal cycle (s) and the share of it each axis is green, then amber. */
  signalCycleS: 30,
};

const usable = (r) => r.drivable && !r.tunnel && (r.layer || 0) === 0 && r.nodes;

/**
 * Node index of the drivable roads: for each OSM node id, the roads through it and the
 * number of arms (neighbouring vertices) meeting there. 3+ arms: a junction.
 * @param {any[]} roads
 * @returns {Map<number, { arms: number, at: { road: any, i: number }[] }>}
 */
export function nodeIndex(roads) {
  const index = new Map();
  for (const r of roads) {
    if (!usable(r)) continue;
    const n = r.nodes.length;
    for (let i = 0; i < n; i++) {
      let e = index.get(r.nodes[i]);
      if (!e) index.set(r.nodes[i], (e = { arms: 0, at: [] }));
      e.at.push({ road: r, i });
      e.arms += (i > 0 ? 1 : 0) + (i < n - 1 ? 1 : 0);
    }
  }
  return index;
}

/** Unit travel direction arriving at vertex i of a road from vertex i - s. */
function arrival(road, i, s, out) {
  const p = road.points, j = i - s;
  const dx = p[2 * i] - p[2 * j], dy = p[2 * i + 1] - p[2 * j + 1];
  const l = Math.hypot(dx, dy) || 1;
  out.dx = dx / l; out.dy = dy / l;
  return out;
}

/** Directions (+1 along the way, -1 against) that may arrive at vertex i. */
function approaches(road, i, dirTag) {
  const out = [];
  for (const s of [1, -1]) {
    if (i - s < 0 || i - s >= road.nodes.length) continue;
    if (road.oneway && road.oneway !== s) continue;
    if (dirTag === 'forward' && s !== 1) continue;
    if (dirTag === 'backward' && s !== -1) continue;
    out.push(s);
  }
  return out;
}

/** Half width of the widest other road through a node (0 if none). */
export function crossHalfWidth(entry, road) {
  let w = 0;
  for (const a of entry.at) if (a.road !== road) w = Math.max(w, a.road.width / 2);
  return w;
}

/** Arc length of each vertex. */
export function arcLengths(p) {
  const s = new Float32Array(p.length / 2);
  for (let k = 1; k < s.length; k++) s[k] = s[k - 1] + Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]);
  return s;
}

/** Point at arc length t along a polyline (and its unit direction). */
function pointAt(p, s, t, out) {
  let k = 1;
  while (k < s.length - 1 && s[k] < t) k++;
  const seg = s[k] - s[k - 1] || 1;
  const u = Math.max(0, Math.min(1, (t - s[k - 1]) / seg));
  const dx = p[2 * k] - p[2 * k - 2], dy = p[2 * k + 1] - p[2 * k - 1];
  const l = Math.hypot(dx, dy) || 1;
  out.x = p[2 * k - 2] + dx * u; out.y = p[2 * k - 1] + dy * u;
  out.dx = dx / l; out.dy = dy / l;
  return out;
}

/** The part of a polyline between arc lengths a and b. */
export function subPolyline(p, s, a, b) {
  const pts = [];
  const tmp = { x: 0, y: 0, dx: 0, dy: 0 };
  pointAt(p, s, a, tmp); pts.push(tmp.x, tmp.y);
  for (let k = 0; k < s.length; k++) if (s[k] > a && s[k] < b) pts.push(p[2 * k], p[2 * k + 1]);
  pointAt(p, s, b, tmp); pts.push(tmp.x, tmp.y);
  return Float32Array.from(pts);
}

/** [a, b] pieces of [0, length] outside the given [from, to] cuts. */
export function keptIntervals(length, cuts, minLength) {
  cuts.sort((u, v) => u[0] - v[0]);
  const out = [];
  let t = 0;
  for (const [a, b] of cuts) {
    if (a > t + minLength) out.push([t, a]);
    t = Math.max(t, b);
  }
  if (length > t + minLength) out.push([t, length]);
  return out;
}

/**
 * @param {any[]} points world points (classified OSM nodes)
 * @param {any[]} roads world roads
 * @returns {{ furniture: any[], zebras: any[], lines: any[], texts: any[], triangles: any[], kerbs: any[] }}
 */
export function streetLayout(points, roads, config = STREET_CONFIG) {
  const out = { furniture: [], zebras: [], lines: [], texts: [], triangles: [], kerbs: [] };
  const index = nodeIndex(roads);
  const side = config.leftHand ? 1 : -1;
  const taken = new Set();
  const dir = { dx: 0, dy: 0 };
  /** Roads with a crossing: arc ranges where kerb lines stop. */
  const cutsOf = new Map();
  const addCut = (road, a, b) => {
    let c = cutsOf.get(road);
    if (!c) cutsOf.set(road, (c = []));
    c.push([a, b]);
  };
  let arcs = new Map();
  const arcOf = (road) => {
    let s = arcs.get(road);
    if (!s) arcs.set(road, (s = arcLengths(road.points)));
    return s;
  };

  function place(cls, x, y, angle, extra) {
    const key = `${cls}:${Math.round(x / config.dedupeM)}:${Math.round(y / config.dedupeM)}`;
    if (taken.has(key)) return false;
    taken.add(key);
    out.furniture.push({ id: `f:${cls}:${Math.round(x * 2)}:${Math.round(y * 2)}`, cls, x, y, angle, ...extra });
    return true;
  }

  /** The approach of a stop line: road vertex, direction, line position (x, y). */
  function approachLine(road, i, s, back) {
    arrival(road, i, s, dir);
    const p = road.points;
    return { x: p[2 * i] - dir.dx * back, y: p[2 * i + 1] - dir.dy * back, dx: dir.dx, dy: dir.dy };
  }

  /** Stop line, give-way line or signal line across the approach lane. */
  function laneLine(road, a, kind) {
    const half = road.width / 2;
    // Across the road, measured towards the driver's right: the approach lane is on the
    // driver's left in left-hand traffic.
    const from = road.oneway || side === 1 ? -half : 0;
    const to = road.oneway || side === -1 ? half : 0;
    out.lines.push({ x: a.x, y: a.y, dx: a.dx, dy: a.dy, from: from + 0.15, to: to - 0.15, kind });
    const lane = road.oneway ? 0 : half / 2;
    // Driver's left: (dy, -dx) for left-hand traffic.
    const kx = a.dy * side, ky = -a.dx * side;
    const bx = a.x - a.dx * config.textBackM + kx * lane, by = a.y - a.dy * config.textBackM + ky * lane;
    if (kind === 'stop') out.texts.push({ x: bx, y: by, dx: a.dx, dy: a.dy, text: 'STOP' });
    if (kind === 'giveway') out.triangles.push({ x: bx, y: by, dx: a.dx, dy: a.dy });
    return { kx, ky, kerb: half + config.kerbOffsetM };
  }

  /** For a stop or give-way node: the approach that has it (the minor road). */
  function minorApproach(entry, f) {
    let best = null, bestRank = Infinity;
    for (const { road, i } of entry.at) {
      for (const s of approaches(road, i, f.direction)) {
        // At a junction the stop is on a way that ends there; elsewhere, towards the
        // nearer end of the way (where it usually meets the next road).
        const ends = i === 0 || i === road.nodes.length - 1;
        if (entry.arms >= 3 && !ends && entry.at.length > 1) continue;
        if (entry.arms < 3) {
          const s2 = arcOf(road), t = s2[i];
          const towardEnd = s === 1 ? s2[s2.length - 1] - t : t;
          const awayEnd = s === 1 ? t : s2[s2.length - 1] - t;
          if (towardEnd > awayEnd && approaches(road, i, f.direction).length > 1) continue;
        }
        const r = config.rank[road.cls] ?? 3;
        if (r < bestRank) { bestRank = r; best = { road, i, s }; }
      }
    }
    // Crossroads of through ways: the minor road's first approach.
    if (!best) {
      for (const { road, i } of entry.at) {
        const r = config.rank[road.cls] ?? 3;
        const s = approaches(road, i, f.direction)[0];
        if (s && r < bestRank) { bestRank = r; best = { road, i, s }; }
      }
    }
    return best;
  }

  const lamps = [];
  for (const f of points) {
    if (f.cls === 'street_lamp') { lamps.push(f); continue; }
    if (f.cls !== 'stop' && f.cls !== 'give_way' && f.cls !== 'traffic_signals' && f.cls !== 'crossing') continue;
    const entry = index.get(Number(f.id.slice(1)));
    if (!entry) continue;
    const junction = entry.arms >= 3;

    if (f.cls === 'crossing') {
      if (f.crossing === 'unmarked' || junction) continue;
      const { road, i } = entry.at[0];
      const s = arcOf(road);
      const n = road.nodes.length;
      const a = i > 0 ? i - 1 : i, b = i < n - 1 ? i + 1 : i;
      const p = road.points;
      const dx = p[2 * b] - p[2 * a], dy = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dy) || 1;
      const z = { x: f.x, y: f.y, dx: dx / l, dy: dy / l, half: road.width / 2, depth: config.zebraDepthM, kind: f.crossing, stripe: config.stripeM,
        sidewalk: !!road.sidewalk };
      out.zebras.push(z);
      addCut(road, s[i] - z.depth, s[i] + z.depth);
      if (f.crossing === 'zebra') {
        const kx = z.dy, ky = -z.dx, k = z.half + config.kerbOffsetM * 0.7;
        for (const e of [1, -1]) {
          place('beacon', f.x + kx * k * e - z.dx * z.depth * 0.5 * e, f.y + ky * k * e - z.dy * z.depth * 0.5 * e, 0);
        }
      }
      continue;
    }

    if (f.cls === 'traffic_signals') {
      const cycle = (Number(f.id.slice(1)) % 997) / 997 * config.signalCycleS;
      for (const { road, i } of entry.at) {
        for (const s of approaches(road, i, junction ? '' : f.direction)) {
          const back = junction ? crossHalfWidth(entry, road) + config.junctionClearM : config.signalBackM;
          const a = approachLine(road, i, s, back);
          const { kx, ky, kerb } = laneLine(road, a, 'signal');
          // The two axes of a junction take turns; lights off a junction (a pedestrian
          // crossing) are mostly green.
          const axis = junction ? (Math.abs(a.dx) >= Math.abs(a.dy) ? 0 : 1) : 2;
          place('signal', a.x + kx * kerb, a.y + ky * kerb, Math.atan2(a.dy, a.dx),
            { axis, cycle, armM: config.kerbOffsetM + (road.oneway ? road.width / 2 : road.width / 4) });
        }
      }
      continue;
    }

    const m = minorApproach(entry, f);
    if (!m) continue;
    const back = junction ? crossHalfWidth(entry, m.road) + config.junctionClearM : 0.5;
    const a = approachLine(m.road, m.i, m.s, back);
    const { kx, ky, kerb } = laneLine(m.road, a, f.cls === 'stop' ? 'stop' : 'giveway');
    if (f.cls === 'stop') place('stop_sign', a.x + kx * kerb, a.y + ky * kerb, Math.atan2(a.dy, a.dx));
  }

  layRoads(roads, index, lamps, config, side, arcOf, cutsOf, place, out);
  arcs = null;
  return out;
}

/** Street lamps (mapped and along lit roads) and kerb lines. */
function layRoads(roads, index, lamps, config, side, arcOf, cutsOf, place, out) {
  const at = { x: 0, y: 0, dx: 0, dy: 0 };
  for (const f of lamps) {
    // The arm reaches towards the nearest road.
    let best = Infinity, ang = 0;
    for (const r of roads) {
      if (!usable(r)) continue;
      const b = r.bbox, R = 25;
      if (f.x < b.minX - R || f.x > b.maxX + R || f.y < b.minY - R || f.y > b.maxY + R) continue;
      const p = r.points;
      for (let k = 0; k + 3 < p.length; k += 2) {
        const ex = p[k + 2] - p[k], ey = p[k + 3] - p[k + 1], l2 = ex * ex + ey * ey || 1;
        const t = Math.max(0, Math.min(1, ((f.x - p[k]) * ex + (f.y - p[k + 1]) * ey) / l2));
        const dx = p[k] + ex * t - f.x, dy = p[k + 1] + ey * t - f.y, d = dx * dx + dy * dy;
        if (d < best) { best = d; ang = Math.atan2(dy, dx); }
      }
    }
    place('lamp', f.x, f.y, ang, { armM: 1.6 });
  }

  for (const r of roads) {
    if (!usable(r) || r.bridge) continue;
    const s = arcOf(r), L = s[s.length - 1], p = r.points;
    // Junction vertices of this road: lamps and kerb lines keep clear of them.
    const cuts = cutsOf.get(r) || [];
    const junctions = [];
    /** Junction points and the other roads there (kerb lines keep off them). */
    const near = [];
    for (let k = 0; k < r.nodes.length; k++) {
      const e = index.get(r.nodes[k]);
      if (e && e.arms >= 3) {
        junctions.push(s[k]);
        for (const a of e.at) if (a.road !== r) near.push({ x: p[2 * k], y: p[2 * k + 1], road: a.road });
        // A dual carriageway merging into one road: the lines run on, clipped.
        if (isMerge(e, r, k)) continue;
        const c = crossHalfWidth(e, r) + config.kerbClearM;
        cuts.push([s[k] - c, s[k] + c]);
      }
    }

    if (r.lit) {
      const sp = config.lampSpacingM;
      const h = Math.abs(r.nodes[0] % 9973);
      const both = r.width >= config.lampBothSidesWidthM;
      let n = 0;
      for (let t = (h % sp) + sp / 2; t < L - 2; t += sp) {
        if (junctions.some((j) => Math.abs(j - t) < config.lampJunctionClearM)) continue;
        pointAt(p, s, t, at);
        if (lamps.some((f) => Math.abs(f.x - at.x) < config.lampNearOsmM && Math.abs(f.y - at.y) < config.lampNearOsmM)) continue;
        const e = both ? (n++ % 2 ? 1 : -1) : h % 2 ? 1 : -1;
        const k = r.width / 2 + config.kerbOffsetM;
        const kx = at.dy * side * e, ky = -at.dx * side * e;
        place('lamp', at.x + kx * k, at.y + ky * k, Math.atan2(-ky, -kx), { armM: 1.6 });
      }
    }

    const kind = config.kerbLines[r.cls];
    if (!kind || (kind !== 'edge' && !r.sidewalk)) continue;
    const colour = kind === 'edge' ? 'white' : 'yellow';
    for (const [a, b] of keptIntervals(L, cuts, 2)) {
      const sub = subPolyline(p, s, a, b);
      for (const e of [1, -1]) {
        const d = e * (r.width / 2 - config.kerbLineInsetM);
        for (const q of clipKerb(offsetPolyline(sub, d), near)) out.kerbs.push(kerb(q, colour));
        if (kind !== 2) continue;
        for (const q of clipKerb(offsetPolyline(sub, d - e * config.doubleGapM), near)) out.kerbs.push(kerb(q, colour));
      }
    }
  }
}

function kerb(points, colour) {
  const bbox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < points.length; i += 2) {
    bbox.minX = Math.min(bbox.minX, points[i]); bbox.maxX = Math.max(bbox.maxX, points[i]);
    bbox.minY = Math.min(bbox.minY, points[i + 1]); bbox.maxY = Math.max(bbox.maxY, points[i + 1]);
  }
  return { points, colour, bbox };
}

let memo = { points: null, roads: null, layout: null };

/**
 * The layout of the current world, computed again only when its points or roads change.
 * @param {any[]} points @param {any[]} roads
 */
export function cachedStreetLayout(points, roads) {
  if (memo.points !== points || memo.roads !== roads) {
    memo = { points, roads, layout: streetLayout(points, roads) };
  }
  return memo.layout;
}

/**
 * Colour a traffic light shows at a time: 'green', 'amber' or 'red'.
 * @param {{ axis: number, cycle: number }} f @param {number} time seconds
 */
export function signalColour(f, time, config = STREET_CONFIG) {
  const T = config.signalCycleS;
  const t = (((time + f.cycle) % T) + T) % T;
  if (f.axis === 2) return t < T * 0.7 ? 'green' : t < T * 0.8 ? 'amber' : 'red';
  const u = f.axis === 0 ? t : (t + T / 2) % T;
  return u < T * 0.4 ? 'green' : u < T * 0.5 ? 'amber' : 'red';
}
