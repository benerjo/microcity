/**
 * How roads join on the ground, laid out from the road network (pure, no DOM):
 * - lane markings (dashed lines between lanes) cut where they cross a junction, so they
 *   never run through the crossing road;
 * - tapers where one way continues into another of a different width (a 3-lane road
 *   becoming a 2-lane one), at a plain node or straight through a junction: the wide
 *   road's round end would bulge out sideways, so the narrow road widens towards the
 *   node over a short length instead.
 * - end caps: ground-level roads are stroked with flat ends, and each end gets a disc
 *   no wider than the road it joins (a round line cap is as wide as its own road: a
 *   7 m side street ending on a 6.4 m road bulged out on the far side); a dead end gets
 *   its full round end.
 * Junctions are the nodes shared by 3+ arms (see street-layout.js nodeIndex).
 */
import { offsetPolyline } from '../core/geometry.js';
import { nodeIndex, crossHalfWidth, arcLengths, subPolyline, keptIntervals } from './street-layout.js';

export const JOIN_CONFIG = {
  /** Lane markings stop this far beyond the crossing road's edge (m). */
  markingClearM: 1,
  /** Marking pieces shorter than this are dropped (m). */
  minMarkingM: 3,
  /** Widths closer than this need no taper (m). */
  taperMinDiffM: 0.3,
  /** Taper length: this many times the width difference, within [min, max] (m), and at
   * most `taperShare` of the narrow way's length. */
  taperPerM: 3,
  taperMinM: 4,
  taperMaxM: 15,
  taperShare: 0.6,
  /** Two way ends continue each other when their directions from the node are this
   * close to opposite (rad). */
  straightRad: 0.6,
};

const drivable = (r) => r.drivable && !r.tunnel;
/** Roads in the node index (ground level): stroked with flat ends, capped here. */
export const capped = (r) => r.drivable && !r.tunnel && (r.layer || 0) === 0 && !!r.nodes;

/**
 * @param {any[]} roads world roads
 * @returns {{
 *   markings: Map<any, Float32Array[]>,
 *   tapers: { points: Float32Array, half: Float32Array, sidewalk: boolean, layer: number,
 *             bbox: { minX: number, minY: number, maxX: number, maxY: number } }[],
 *   caps: { x: number, y: number, r: number, sidewalk: boolean }[],
 * }} markings: per road with 2+ lanes, the polylines between its lanes;
 *   tapers: a centreline from the node into the narrow way and the half width at each vertex;
 *   caps: the end discs of the `capped` roads
 */
export function roadJoins(roads, config = JOIN_CONFIG) {
  const index = nodeIndex(roads);
  const markings = new Map();
  const tapers = [];
  const caps = [];

  for (const r of roads) {
    if (!capped(r)) continue;
    const n = r.nodes.length, p = r.points;
    for (const k of n > 1 ? [0, n - 1] : [0]) {
      const e = index.get(r.nodes[k]);
      const other = e ? crossHalfWidth(e, r) : 0;
      const half = r.width / 2;
      // Its sidewalk disc only where the road it joins has sidewalks too (else it would
      // stick out beyond that road).
      const sidewalk = !!r.sidewalk && (other === 0 || e.at.some((a) => a.road !== r && a.road.sidewalk));
      caps.push({ x: p[2 * k], y: p[2 * k + 1], r: other > 0 ? Math.min(half, other) : half, sidewalk });
    }
  }

  for (const r of roads) {
    if (!drivable(r) || r.lanes < 2) continue;
    const s = arcLengths(r.points), L = s[s.length - 1];
    const cuts = [];
    if (r.nodes) {
      for (let k = 0; k < r.nodes.length; k++) {
        const e = index.get(r.nodes[k]);
        if (!e || e.arms < 3) continue;
        const c = crossHalfWidth(e, r) + config.markingClearM;
        if (c > config.markingClearM) cuts.push([s[k] - c, s[k] + c]);
      }
    }
    const laneW = r.width / r.lanes;
    const lines = [];
    for (const [a, b] of keptIntervals(L, cuts, config.minMarkingM)) {
      const sub = a <= 0 && b >= L ? r.points : subPolyline(r.points, s, a, b);
      for (let k = 1; k < r.lanes; k++) lines.push(offsetPolyline(sub, -r.width / 2 + k * laneW));
    }
    markings.set(r, lines);
  }

  const cosStraight = -Math.cos(config.straightRad);
  for (const e of index.values()) {
    // Way ends at this node, with their direction leaving the node.
    const ends = [];
    for (const a of e.at) {
      const r = a.road, n = r.nodes.length;
      if ((a.i !== 0 && a.i !== n - 1) || n < 2 || r.bridge) continue;
      const p = r.points, j = a.i === 0 ? 1 : n - 2;
      const dx = p[2 * j] - p[2 * a.i], dy = p[2 * j + 1] - p[2 * a.i + 1], l = Math.hypot(dx, dy) || 1;
      ends.push({ a, dx: dx / l, dy: dy / l });
    }
    const used = new Set();
    for (let u = 0; u < ends.length; u++) {
      for (let v = u + 1; v < ends.length; v++) {
        const A = ends[u], B = ends[v];
        if (used.has(A) || used.has(B) || A.dx * B.dx + A.dy * B.dy > cosStraight) continue;
        if (Math.abs(A.a.road.width - B.a.road.width) < config.taperMinDiffM) continue;
        used.add(A); used.add(B);
        const [wide, narrow] = A.a.road.width > B.a.road.width ? [A.a, B.a] : [B.a, A.a];
        tapers.push(taper(narrow, wide.road.width, config, wide.road.sidewalk && narrow.road.sidewalk));
      }
    }
  }
  return { markings, tapers, caps };
}

/** Centreline from the node into the narrow way, half width from wide to narrow. */
function taper(narrow, wideW, config, sidewalk) {
  const r = narrow.road;
  let p = r.points;
  if (narrow.i !== 0) {
    // Walk the way from the node: reverse it.
    const q = new Float32Array(p.length);
    for (let k = 0; k < p.length; k += 2) { q[k] = p[p.length - 2 - k]; q[k + 1] = p[p.length - 1 - k]; }
    p = q;
  }
  const s = arcLengths(p), L = s[s.length - 1];
  const len = Math.min(L * config.taperShare,
    Math.max(config.taperMinM, Math.min(config.taperMaxM, config.taperPerM * (wideW - r.width))));
  const points = subPolyline(p, s, 0, len);
  const ss = arcLengths(points);
  const half = new Float32Array(ss.length);
  for (let k = 0; k < ss.length; k++) half[k] = wideW / 2 - ((wideW - r.width) / 2) * (ss[k] / (len || 1));
  const bbox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let k = 0; k < points.length; k += 2) {
    bbox.minX = Math.min(bbox.minX, points[k]); bbox.maxX = Math.max(bbox.maxX, points[k]);
    bbox.minY = Math.min(bbox.minY, points[k + 1]); bbox.maxY = Math.max(bbox.maxY, points[k + 1]);
  }
  return { points, half, sidewalk, layer: r.layer || 0, bbox };
}

/**
 * Outline of a taper grown by `pad` meters on each side (a closed polygon: left side
 * forward, right side back).
 * @param {{ points: Float32Array, half: Float32Array }} t @param {number} pad
 * @returns {Float32Array}
 */
export function taperOutline(t, pad) {
  const p = t.points, n = p.length / 2;
  const out = new Float32Array(4 * n);
  for (let k = 0; k < n; k++) {
    // Normal of the neighbouring segment(s) at vertex k.
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    const dx = p[2 * b] - p[2 * a], dy = p[2 * b + 1] - p[2 * a + 1];
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l, h = t.half[k] + pad;
    out[2 * k] = p[2 * k] + nx * h; out[2 * k + 1] = p[2 * k + 1] + ny * h;
    const j = 2 * n - 1 - k;
    out[2 * j] = p[2 * k] - nx * h; out[2 * j + 1] = p[2 * k + 1] - ny * h;
  }
  return out;
}

let memo = { roads: null, joins: null };

/** The joins of the current roads, computed again only when they change. @param {any[]} roads */
export function cachedRoadJoins(roads) {
  if (memo.roads !== roads) memo = { roads, joins: roadJoins(roads) };
  return memo.joins;
}
