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
/** Cached Path2D of map features and the visibility test shared by the ground layers. */

/** @type {WeakMap<object, Path2D>} */
const paths = new WeakMap();

export function ringsPath(f) {
  let p = paths.get(f);
  if (!p) {
    p = new Path2D();
    for (const ring of f.rings) {
      p.moveTo(ring[0], ring[1]);
      for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i], ring[i + 1]);
      p.closePath();
    }
    paths.set(f, p);
  }
  return p;
}

export function linePath(f) {
  let p = paths.get(f);
  if (!p) {
    p = new Path2D();
    const pts = f.points;
    p.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    paths.set(f, p);
  }
  return p;
}

export const visible = (b, r, pad = 0) =>
  b.maxX + pad >= r.minX && b.minX - pad <= r.maxX && b.maxY + pad >= r.minY && b.minY - pad <= r.maxY;
