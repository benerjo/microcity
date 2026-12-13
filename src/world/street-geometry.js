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
/** Road geometry shared by the street layout and the road joins: node index, arrivals at a node, crossing widths, arc lengths and cut polylines. Pure, no DOM. */

/** Ways the street furniture and the joins work on: drivable, on the ground. */
export const usable = (r) => r.drivable && !r.tunnel && (r.layer || 0) === 0 && r.nodes;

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
export function arrival(road, i, s, out) {
  const p = road.points, j = i - s;
  const dx = p[2 * i] - p[2 * j], dy = p[2 * i + 1] - p[2 * j + 1];
  const l = Math.hypot(dx, dy) || 1;
  out.dx = dx / l; out.dy = dy / l;
  return out;
}

/** Directions (+1 along the way, -1 against) that may arrive at vertex i. */
export function approaches(road, i, dirTag) {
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
export function pointAt(p, s, t, out) {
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
