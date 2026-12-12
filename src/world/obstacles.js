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
 * Which features are solid for vehicles, and the openings roads cut into them:
 * - buildings: solid, opened by drivable building passages (tunnel=building_passage,
 *   covered=yes) and by roads at another layer >= 0 (a bridge over a low building, a
 *   building over a street). Underground ramps (layer < 0) keep the wall: their
 *   entrance is blocked.
 * - water areas: solid, opened by bridges.
 * - barriers (walls, fences, hedges…): solid, opened by any drivable road crossing them
 *   (gates are mapped as a node on the road, so the road crossing means a way through).
 * Pure geometry, no DOM.
 */

export const OBSTACLE_CONFIG = {
  /** Extra half-width of an opening, on each side of the road edge. */
  gapMarginM: 1,
  /** An opening is never longer than this, even for very oblique crossings. */
  maxGapM: 30,
  /** Below this |sin(angle)| a crossing is treated as this oblique (avoids huge gaps). */
  minSin: 0.25,
  /** Roads are extended by this at both ends when looking for crossings: a bridge way
   * often ends exactly on the bank, a hair before the water edge. */
  endExtendM: 3,
};

/**
 * @param {'areas'|'roads'|'lines'|'buildings'|'points'} group
 * @param {any} f
 * @returns {null | 'building' | 'water' | 'barrier'} solid kind, or null if not solid
 */
export function solidKind(group, f) {
  if (group === 'buildings') return (f.layer || 0) >= 0 ? 'building' : null;
  if (group === 'areas' && f.cls === 'water') return 'water';
  if (group === 'lines' && f.cls === 'coastline') return 'water';
  if (group === 'lines' && f.solid) return 'barrier';
  return null;
}

/**
 * Does this road open a gap in solids of this kind? Without a feature, answers for a
 * typical one (buildings at layer 0); pass the feature for its exact answer.
 * @param {'building'|'water'|'barrier'} kind @param {any} road @param {any} [f]
 */
export function opens(kind, road, f) {
  if (kind === 'building') {
    return road.drivable && (road.passage || (road.layer >= 0 && road.layer !== ((f && f.layer) || 0)));
  }
  if (kind === 'water') return road.bridge;
  return road.drivable && !road.tunnel;
}

/** @returns {Float32Array[]} the polylines of a solid feature (rings or a line). */
export function solidPolylines(f) {
  return f.rings || [f.points];
}

const overlaps = (a, b, pad) =>
  a.maxX + pad >= b.minX && a.minX - pad <= b.maxX && a.maxY + pad >= b.minY && a.minY - pad <= b.maxY;

/**
 * Cut openings where roads cross a polyline.
 * @param {Float32Array} pts flat [x0, y0, x1, y1, ...]; closed if last point == first
 * @param {Iterable<any>} roads roads that may open it ({ points, width, bbox })
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} bbox of pts
 * @returns {Float32Array[]} remaining solid pieces (the input itself if nothing crosses)
 */
export function carve(pts, roads, bbox, cfg = OBSTACLE_CONFIG) {
  const n = pts.length / 2;
  if (n < 2) return [];
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  }
  const total = cum[n - 1];
  const closed = n > 2 && pts[0] === pts[2 * n - 2] && pts[1] === pts[2 * n - 1];

  /** @type {number[][]} [start, end] arc-length intervals to remove */
  const cuts = [];
  for (const road of roads) {
    if (!overlaps(road.bbox, bbox, road.width)) continue;
    const q = road.points;
    const lastJ = q.length - 4;
    const rb = road.bbox;
    const pad = cfg.endExtendM;
    // Outer loop on the solid's segments with a bbox reject: rings of large water
    // areas have thousands of vertices and only a few are near the road.
    for (let i = 0; i < n - 1; i++) {
      const ax = pts[2 * i], ay = pts[2 * i + 1];
      const ex = pts[2 * i + 2], ey = pts[2 * i + 3];
      if ((ax < ex ? ax : ex) > rb.maxX + pad || (ax > ex ? ax : ex) < rb.minX - pad ||
          (ay < ey ? ay : ey) > rb.maxY + pad || (ay > ey ? ay : ey) < rb.minY - pad) continue;
      const bx = ex - ax, by = ey - ay;
      for (let j = 0; j + 3 < q.length; j += 2) {
        const cx = q[j], cy = q[j + 1], dx = q[j + 2] - cx, dy = q[j + 3] - cy;
        const ext = cfg.endExtendM / (Math.hypot(dx, dy) || 1);
        const uMin = j === 0 ? -ext : 0;
        const uMax = j === lastJ ? 1 + ext : 1;
        const den = bx * dy - by * dx;
        if (den === 0) continue;
        const t = ((cx - ax) * dy - (cy - ay) * dx) / den;
        const u = ((cx - ax) * by - (cy - ay) * bx) / den;
        if (t < 0 || t > 1 || u < uMin || u > uMax) continue;
        const len = cum[i + 1] - cum[i];
        const sin = Math.max(Math.abs(den) / (len * Math.hypot(dx, dy)), cfg.minSin);
        const half = Math.min((road.width / 2 + cfg.gapMarginM) / sin, cfg.maxGapM / 2);
        const s = cum[i] + t * len;
        cuts.push([s - half, s + half]);
        if (closed && s - half < 0) cuts.push([total + s - half, total]);
        if (closed && s + half > total) cuts.push([0, s + half - total]);
      }
    }
  }
  if (!cuts.length) return [pts];

  cuts.sort((a, b) => a[0] - b[0]);
  const keep = [];
  let from = 0;
  for (const [a, b] of cuts) {
    if (a > from) keep.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < total) keep.push([from, total]);
  const kept = keep.filter(([a, b]) => b - a >= 0.05);

  const pieces = [];
  for (const [a, b] of kept) {
    const out = [];
    pushAt(pts, cum, a, out);
    for (let i = 0; i < n; i++) if (cum[i] > a && cum[i] < b) out.push(pts[2 * i], pts[2 * i + 1]);
    pushAt(pts, cum, b, out);
    pieces.push(new Float32Array(out));
  }
  // A closed ring cut once or more: join the piece ending at the end with the one
  // starting at 0, so the ring's start vertex does not leave a fake split.
  if (closed && pieces.length > 1 && kept[0][0] === 0 && kept[kept.length - 1][1] === total) {
    const last = pieces.pop();
    const first = pieces.shift();
    const joined = new Float32Array(last.length + first.length - 2);
    joined.set(last);
    joined.set(first.subarray(2), last.length);
    pieces.unshift(joined);
  }
  return pieces;
}

/** Append the point at arc length s along pts. */
function pushAt(pts, cum, s, out) {
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1] < s) i++;
  const len = cum[i + 1] - cum[i];
  const t = len > 0 ? Math.min(Math.max((s - cum[i]) / len, 0), 1) : 0;
  out.push(pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * t, pts[2 * i + 1] + (pts[2 * i + 3] - pts[2 * i + 1]) * t);
}
