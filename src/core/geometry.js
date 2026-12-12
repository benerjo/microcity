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
 * Pure 2D geometry helpers on flat coordinate arrays [x0, y0, x1, y1, ...].
 */

/**
 * Polyline offset sideways by d meters (positive = right of the direction of travel on
 * screen, with y pointing down). Joins use the miter, limited to `miterLimit` × d so
 * sharp turns do not spike.
 * @param {ArrayLike<number>} pts
 * @param {number} d
 * @param {number} [miterLimit]
 * @returns {Float32Array}
 */
export function offsetPolyline(pts, d, miterLimit = 3) {
  const n = pts.length / 2;
  const out = new Float32Array(pts.length);
  if (n < 2) { out.set(pts); return out; }
  for (let i = 0; i < n; i++) {
    // Normals of the segment before and after vertex i (right-hand side, y down).
    let nx = 0, ny = 0, count = 0;
    let n1x = 0, n1y = 0;
    if (i > 0) {
      const dx = pts[2 * i] - pts[2 * i - 2], dy = pts[2 * i + 1] - pts[2 * i - 1];
      const l = Math.hypot(dx, dy) || 1;
      n1x = -dy / l; n1y = dx / l;
      nx += n1x; ny += n1y; count++;
    }
    if (i < n - 1) {
      const dx = pts[2 * i + 2] - pts[2 * i], dy = pts[2 * i + 3] - pts[2 * i + 1];
      const l = Math.hypot(dx, dy) || 1;
      if (!count) { n1x = -dy / l; n1y = dx / l; }
      nx += -dy / l; ny += dx / l; count++;
    }
    const len = Math.hypot(nx, ny);
    if (len < 1e-9) { nx = n1x; ny = n1y; } else { nx /= len; ny /= len; }
    // Miter length: d / cos(half angle) = d / (n · n1).
    const cos = nx * n1x + ny * n1y;
    const scale = Math.min(1 / Math.max(cos, 1e-6), miterLimit);
    out[2 * i] = pts[2 * i] + nx * d * scale;
    out[2 * i + 1] = pts[2 * i + 1] + ny * d * scale;
  }
  return out;
}
