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
/** Shared test fixtures for street AI: a square street grid. */

/**
 * n x n street grid, `block` meters apart; node id = row * 10 + col.
 * @returns {any[]} roads
 */
export function gridRoads({ n = 5, block = 200, props = {} } = {}) {
  const roads = [];
  const mk = (id, ids) => {
    const points = new Float32Array(ids.flatMap((k) => [(k % 10) * block, Math.floor(k / 10) * block]));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
      minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1]);
    }
    return { id, name: id, cls: 'residential', width: 8, drivable: true, sidewalk: true, oneway: 0, layer: 0, tunnel: false, nodes: ids, points, bbox: { minX, minY, maxX, maxY }, ...props };
  };
  const idx = [...Array(n).keys()];
  for (let r = 0; r < n; r++) roads.push(mk(`r${r}`, idx.map((c) => r * 10 + c)));
  for (let c = 0; c < n; c++) roads.push(mk(`c${c}`, idx.map((r) => r * 10 + c)));
  return roads;
}

/** A car-like object at rest. */
export function still(x, y, angle = 0) {
  return { x, y, prevX: x, prevY: y, angle, vx: 0, vy: 0, speed: 0, halfLength: 2.15, halfWidth: 0.9 };
}
