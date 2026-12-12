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
 * Kerb lines at junctions (world/street-layout.js): where a dual carriageway joins a
 * single road (two one-way ways and a two-way one meeting nearly in line), the kerb
 * lines are not cut as at a crossing; instead, near every junction, the pieces of a kerb
 * line lying on another road's carriageway are removed (the inner lines of the two
 * carriageways would otherwise cross over the merged road). Pure (no DOM).
 */

export const KERB_CLIP = {
  /** A junction is a merge when every arm is within this angle of the road's axis (rad). */
  mergeAngle: (35 * Math.PI) / 180,
  /** A kerb point on another road farther than this inside its edge is on it (m). */
  insideM: 0.2,
  /** Kerb lines are checked within this distance of a junction (m)... */
  nearM: 40,
  /** ...in steps of at most this length (m). */
  stepM: 1,
};

/**
 * Do all the arms at vertex `i` of `road` (a junction entry of street-layout.js
 * nodeIndex) run nearly along the road's axis (a merge, not a crossing)?
 * @param {{ at: { road: any, i: number }[] }} entry @param {any} road @param {number} i
 */
export function isMerge(entry, road, i, config = KERB_CLIP) {
  const p = road.points;
  const x = p[2 * i], y = p[2 * i + 1];
  // The road's own axis at the vertex.
  const j = i + 1 < road.nodes.length ? i + 1 : i - 1;
  let ax = p[2 * j] - x, ay = p[2 * j + 1] - y;
  const al = Math.hypot(ax, ay) || 1;
  ax /= al; ay /= al;
  const cos = Math.cos(config.mergeAngle);
  for (const a of entry.at) {
    const q = a.road.points;
    for (const k of [a.i - 1, a.i + 1]) {
      if (k < 0 || k >= a.road.nodes.length) continue;
      const dx = q[2 * k] - x, dy = q[2 * k + 1] - y;
      const l = Math.hypot(dx, dy) || 1;
      if (Math.abs((dx * ax + dy * ay) / l) < cos) return false;
    }
  }
  return true;
}

/** Is (x, y) on the carriageway of a road (beside a segment, not past its ends)? */
function onRoad(road, x, y, config) {
  const b = road.bbox, half = road.width / 2 - config.insideM;
  if (half <= 0 || x < b.minX - half || x > b.maxX + half || y < b.minY - half || y > b.maxY + half) return false;
  const p = road.points;
  for (let k = 0; k + 3 < p.length; k += 2) {
    const ex = p[k + 2] - p[k], ey = p[k + 3] - p[k + 1];
    const l2 = ex * ex + ey * ey;
    if (!l2) continue;
    const t = ((x - p[k]) * ex + (y - p[k + 1]) * ey) / l2;
    if (t <= 0 || t >= 1) continue;
    const dx = p[k] + ex * t - x, dy = p[k + 1] + ey * t - y;
    if (dx * dx + dy * dy < half * half) return true;
  }
  return false;
}

/**
 * A kerb line without its pieces on the roads met at nearby junctions.
 * @param {number[] | Float32Array} points flat [x, y, ...]
 * @param {{ x: number, y: number, road: any }[]} near junction points and the other roads there
 * @returns {number[][]} the pieces kept (each at least 2 points)
 */
export function clipKerb(points, near, config = KERB_CLIP) {
  if (!near.length) return [Array.from(points)];
  const R2 = (config.nearM * config.nearM);
  const pieces = [];
  let cur = [];
  const visit = (x, y) => {
    let inside = false;
    for (const n of near) {
      const dx = x - n.x, dy = y - n.y;
      if (dx * dx + dy * dy < R2 && onRoad(n.road, x, y, config)) { inside = true; break; }
    }
    if (inside) {
      if (cur.length >= 4) pieces.push(cur);
      cur = [];
    } else cur.push(x, y);
  };
  visit(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) {
    const x0 = points[i - 2], y0 = points[i - 1], x1 = points[i], y1 = points[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    // Fine steps only near a junction.
    const close = near.some((n) => Math.hypot((x0 + x1) / 2 - n.x, (y0 + y1) / 2 - n.y) < config.nearM + len / 2);
    const steps = close ? Math.max(1, Math.ceil(len / config.stepM)) : 1;
    for (let s = 1; s <= steps; s++) visit(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
  }
  if (cur.length >= 4) pieces.push(cur);
  return pieces;
}
