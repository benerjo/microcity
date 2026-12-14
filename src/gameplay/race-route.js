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
 * Race routes: hand-picked waypoints -> a drivable route on the road graph (A* leg by
 * leg), checked for sanity, with checkpoint gates placed along it. Pure (no DOM).
 *
 * Route: { points: Float32Array [x0, y0, ...], cum: distance at each vertex,
 * widths: road width per segment, length, waypointDist, loop, names }.
 */
import { nearestNode, findRoute } from '../osm/roadgraph.js';

export const ROUTE_CONFIG = {
  /** A waypoint must be this close to a routable road (meters). */
  snapM: 80,
  /** A leg longer than this times the straight distance is a detour (bad waypoint). */
  maxDetour: 3,
  minLengthM: 500,
  maxLengthM: 25000,
  /** Turning back by more than this at a waypoint is a U-turn (radians). */
  maxTurn: (160 * Math.PI) / 180,
  /** Checkpoints: at every waypoint, plus fill-ins so gaps stay under maxGapM. */
  maxGapM: 450,
  minGapM: 120,
  /** Gate half-width = road half-width + this (meters). */
  gateMarginM: 3,
  minGateHalfM: 6,
  /** Waypoint gates sit this far after the waypoint, on the road leaving the junction. */
  waypointGateOffsetM: 15,
  /** Shortcuts (race-shortcuts.js): gates are added down to this gap (meters), at most
   * this many halvings of one gap. */
  shortcutMinGapM: 50,
  shortcutDepth: 5,
  /** Roads shorter than this on the route are not used to name it (meters). */
  nameMinM: 150,
};

/**
 * @param {ReturnType<import('../osm/roadgraph.js').buildRoadGraph>} graph
 * @param {{ x: number, y: number }[]} waypoints at least 2 (3 for a loop)
 * @param {{ loop?: boolean, config?: typeof ROUTE_CONFIG }} [opts]
 * @returns {{ route?: ReturnType<typeof makeRoute>, error?: string }}
 */
export function buildRaceRoute(graph, waypoints, { loop = false, config = ROUTE_CONFIG } = {}) {
  if (waypoints.length < (loop ? 3 : 2)) return { error: 'not enough waypoints' };
  const snapped = [];
  for (let i = 0; i < waypoints.length; i++) {
    const n = nearestNode(graph, waypoints[i].x, waypoints[i].y, config.snapM);
    if (n < 0) return { error: `waypoint ${i} is not near a road` };
    snapped.push(n);
  }
  if (loop) snapped.push(snapped[0]);
  const nodes = [snapped[0]];
  const edges = [];
  /** Index in `nodes` where each waypoint is reached. */
  const at = [0];
  for (let i = 0; i + 1 < snapped.length; i++) {
    // Carry on from a waypoint without turning back the way the route came.
    const cameFrom = nodes.length > 1 ? nodes[nodes.length - 2] : -1;
    const leg = findRoute(graph, snapped[i], snapped[i + 1], cameFrom) || findRoute(graph, snapped[i], snapped[i + 1]);
    if (!leg) return { error: `no route from waypoint ${i} to ${(i + 1) % waypoints.length}` };
    const straight = Math.hypot(graph.x[snapped[i + 1]] - graph.x[snapped[i]], graph.y[snapped[i + 1]] - graph.y[snapped[i]]);
    if (leg.length > config.maxDetour * straight + 200) return { error: `leg ${i} is a detour (${Math.round(leg.length)} m)` };
    for (let k = 1; k < leg.nodes.length; k++) nodes.push(leg.nodes[k]);
    edges.push(...leg.edges);
    at.push(nodes.length - 1);
  }
  const route = makeRoute(graph, nodes, edges, at, loop);
  if (route.length < config.minLengthM || route.length > config.maxLengthM) {
    return { error: `route length ${Math.round(route.length)} m out of range` };
  }
  // U-turns where legs meet (and at the start/finish of a loop).
  const joints = loop ? at.slice(0, -1) : at.slice(1, -1);
  for (const j of joints) {
    if (turnAt(route, j) > config.maxTurn) return { error: `U-turn at waypoint ${at.indexOf(j)}` };
  }
  return { route };
}

function makeRoute(graph, nodes, edges, at, loop) {
  const points = new Float32Array(nodes.length * 2);
  const cum = new Float64Array(nodes.length);
  const widths = new Float32Array(Math.max(nodes.length - 1, 1));
  const byName = new Map();
  for (let i = 0; i < nodes.length; i++) {
    points[2 * i] = graph.x[nodes[i]];
    points[2 * i + 1] = graph.y[nodes[i]];
    if (i > 0) {
      const e = edges[i - 1];
      cum[i] = cum[i - 1] + e.len;
      widths[i - 1] = e.road.width || 7;
      if (e.road.name) byName.set(e.road.name, (byName.get(e.road.name) || 0) + e.len);
    }
  }
  const names = [];
  for (let i = 0; i < edges.length; i++) {
    const n = edges[i].road.name;
    if (n && names[names.length - 1] !== n) names.push(n);
  }
  return {
    points, cum, widths, loop,
    /** Graph node index of each vertex (side streets are found from them). */
    nodes: Int32Array.from(nodes),
    length: cum[nodes.length - 1],
    waypointDist: at.map((i) => cum[i]),
    /** Road names in driving order (consecutive duplicates removed). */
    names,
    /** Meters driven per road name. */
    nameLengths: byName,
  };
}

/**
 * Route of a tour, routed at build time by tools/region_tours.py (see its format there):
 * same shape as buildRaceRoute's, without graph nodes (tours are street races, no
 * closed side streets).
 * @param {{ loop: boolean, p: number[], w: [number, number][], n: [number, string][], wp: number[] }} doc
 * @param {(lat: number, lon: number) => { x: number, y: number }} toWorld
 */
export function routeFromTour(doc, toWorld) {
  const count = doc.p.length / 2;
  const points = new Float32Array(count * 2);
  const cum = new Float64Array(count);
  let lat = 0, lon = 0;
  for (let i = 0; i < count; i++) {
    lat += doc.p[2 * i];
    lon += doc.p[2 * i + 1];
    const q = toWorld(lat / 1e6, lon / 1e6);
    points[2 * i] = q.x;
    points[2 * i + 1] = q.y;
    if (i > 0) cum[i] = cum[i - 1] + Math.hypot(q.x - points[2 * i - 2], q.y - points[2 * i - 1]);
  }
  const widths = new Float32Array(Math.max(count - 1, 1));
  let s = 0;
  for (const [runs, dm] of doc.w) for (let k = 0; k < runs && s < widths.length; k++) widths[s++] = dm / 10;
  const names = [];
  const nameLengths = new Map();
  doc.n.forEach(([first, name], k) => {
    const last = k + 1 < doc.n.length ? doc.n[k + 1][0] : count - 1;
    if (!name) return;
    if (names[names.length - 1] !== name) names.push(name);
    nameLengths.set(name, (nameLengths.get(name) || 0) + cum[last] - cum[first]);
  });
  return {
    points, cum, widths, loop: !!doc.loop, nodes: null,
    length: cum[count - 1],
    waypointDist: [...doc.wp.map((i) => cum[i]), cum[count - 1]],
    names, nameLengths,
  };
}

/** Heading change (radians, 0..PI) at route vertex i. */
function turnAt(route, i) {
  const p = route.points;
  const n = p.length / 2;
  const prev = i > 0 ? i - 1 : route.loop ? n - 2 : -1;
  const next = i < n - 1 ? i + 1 : route.loop ? 1 : -1;
  if (prev < 0 || next < 0) return 0;
  const ax = p[2 * i] - p[2 * prev], ay = p[2 * i + 1] - p[2 * prev + 1];
  const bx = p[2 * next] - p[2 * i], by = p[2 * next + 1] - p[2 * i + 1];
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  if (!la || !lb) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))));
}

/**
 * Position and heading on the route at a distance from its start.
 * @param {any} route @param {number} dist
 * @param {{ x: number, y: number, dirX: number, dirY: number, seg: number }} [out]
 */
export function pointAt(route, dist, out = { x: 0, y: 0, dirX: 1, dirY: 0, seg: 0 }) {
  const { points: p, cum } = route;
  const n = cum.length;
  let lo = 0, hi = n - 1;
  dist = Math.max(0, Math.min(route.length, dist));
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= dist) lo = mid; else hi = mid;
  }
  // Skip zero-length segments so the heading is defined.
  while (hi < n - 1 && cum[hi] - cum[lo] < 1e-6) hi++;
  const segLen = cum[hi] - cum[lo] || 1;
  const t = Math.min(1, (dist - cum[lo]) / segLen);
  const ax = p[2 * lo], ay = p[2 * lo + 1], bx = p[2 * hi], by = p[2 * hi + 1];
  out.x = ax + (bx - ax) * t;
  out.y = ay + (by - ay) * t;
  const l = Math.hypot(bx - ax, by - ay) || 1;
  out.dirX = (bx - ax) / l;
  out.dirY = (by - ay) / l;
  out.seg = lo;
  return out;
}

/**
 * Checkpoint gates: one at each waypoint after the start, the finish at the end
 * (the start line, for a loop), and fill-ins so no gap exceeds maxGapM. With
 * `hasShortcut` (race-shortcuts.js), a gap with a shorter way by road between its gates
 * gets gates in its middle until no shortcut is left.
 * @param {any} route
 * @param {typeof ROUTE_CONFIG} [config]
 * @param {((d0: number, d1: number) => boolean) | null} [hasShortcut]
 * @returns {{ dist: number, x: number, y: number, dirX: number, dirY: number, halfWidth: number }[]}
 */
export function placeCheckpoints(route, config = ROUTE_CONFIG, hasShortcut = null) {
  const marks = route.waypointDist.slice(1, -1)
    .map((d) => Math.min(d + config.waypointGateOffsetM, route.length - config.minGapM))
    .filter((d) => d > 0 && d < route.length);
  marks.push(route.length);
  const dists = [];
  let last = 0;
  for (const m of marks) {
    const gap = m - last;
    const fills = Math.ceil(gap / config.maxGapM) - 1;
    for (let k = 1; k <= fills; k++) dists.push(last + (gap * k) / (fills + 1));
    if (m - last >= config.minGapM || m === route.length) dists.push(m);
    last = dists.length ? dists[dists.length - 1] : 0;
  }
  // The finish must not sit right after the previous gate.
  if (dists.length > 1 && route.length - dists[dists.length - 2] < config.minGapM) dists.splice(dists.length - 2, 1);
  if (hasShortcut) {
    const all = [];
    const split = (a, b, depth) => {
      if (depth >= config.shortcutDepth || b - a < 2 * config.shortcutMinGapM || !hasShortcut(a, b)) return;
      const m = (a + b) / 2;
      split(a, m, depth + 1);
      all.push(m);
      split(m, b, depth + 1);
    };
    let prev = 0;
    for (const d of dists) {
      split(prev, d, 0);
      all.push(d);
      prev = d;
    }
    dists.splice(0, dists.length, ...all);
  }
  return dists.map((dist) => {
    const p = pointAt(route, dist);
    const half = Math.max(config.minGateHalfM, route.widths[p.seg] / 2 + config.gateMarginM);
    return { dist, x: p.x, y: p.y, dirX: p.dirX, dirY: p.dirY, halfWidth: half };
  });
}

/**
 * Display name from the roads the route uses: "A → B" for a sprint between two named
 * roads, "<main road> circuit" for a loop.
 * @param {any} route @param {string} fallback e.g. the town
 */
export function routeName(route, fallback) {
  let main = '';
  let best = 0;
  for (const [name, len] of route.nameLengths) if (len > best) { best = len; main = name; }
  if (route.loop) return `${main || fallback} circuit`;
  // First and last roads that matter (a junction stub of a few meters does not).
  const major = route.names.filter((n) => route.nameLengths.get(n) >= ROUTE_CONFIG.nameMinM);
  const first = major[0], last = major[major.length - 1];
  if (first && last && first !== last) return `${first} → ${last}`;
  return `${main || fallback} sprint`;
}

/**
 * Distance along the route of its point nearest to (x, y), searched between `from` and
 * `to` (the stretch the car is racing on: a route can pass the same street twice).
 * @param {any} route @param {number} x @param {number} y
 * @param {number} [from] @param {number} [to]
 * @param {{ distance?: number } | null} [out] optional cross-track distance result
 * @returns {number}
 */
export function nearestOnRoute(route, x, y, from = 0, to = route.length, out = null) {
  const { points: p, cum } = route;
  let best = Infinity, dist = from;
  // First segment of the stretch (binary search: a tour has thousands of segments).
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= from) lo = mid; else hi = mid;
  }
  for (let i = lo; i + 1 < cum.length; i++) {
    if (cum[i] > to) break;
    if (cum[i + 1] < from) continue;
    const ax = p[2 * i], ay = p[2 * i + 1], ex = p[2 * i + 2] - ax, ey = p[2 * i + 3] - ay;
    const l2 = ex * ex + ey * ey;
    const u = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
    const d = Math.hypot(ax + ex * u - x, ay + ey * u - y);
    if (d < best) {
      best = d;
      dist = Math.max(from, Math.min(to, cum[i] + u * (cum[i + 1] - cum[i])));
    }
  }
  if (out) out.distance = best;
  return dist;
}
