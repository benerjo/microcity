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
import { motorRoadClass } from '../osm/classify.js';
/**
 * Find a place to put a vehicle: on a drivable road near a point, aligned with
 * the road, not overlapping any obstacle.
 */

export const SPAWN_CONFIG = {
  maxCandidates: 40,
};

/**
 * @param {any[]} roads world roads
 * @param {number} x @param {number} y target point
 * @param {(x: number, y: number, angle: number) => boolean} isFree
 * @param {{ groundOnly?: boolean, includeRestricted?: boolean }} [opts] groundOnly: no bridge nor raised road;
 *   includeRestricted: vehicle-capable private roads, for debug travel
 * @returns {{ x: number, y: number, angle: number, oneway: boolean, road: any } | null} oneway: the
 *   angle is the only way along the road
 */
export function findRoadSpawn(roads, x, y, isFree, { groundOnly = false, includeRestricted = false } = {}) {
  const candidates = [];
  for (const road of roads) {
    if ((!road.drivable && !(includeRestricted && motorRoadClass(road.cls))) || road.tunnel || road.layer < 0) continue;
    if (groundOnly && (road.bridge || road.layer > 0)) continue;
    const p = road.points;
    let best = null;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3];
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
      const px = ax + u * dx, py = ay + u * dy;
      const d = Math.hypot(px - x, py - y);
      if (!best || d < best.d) {
        best = { d, x: px, y: py, angle: Math.atan2(dy, dx) + (road.oneway === -1 ? Math.PI : 0), oneway: !!road.oneway, road };
      }
    }
    if (best) candidates.push(best);
  }
  candidates.sort((a, b) => a.d - b.d);
  for (const c of candidates.slice(0, SPAWN_CONFIG.maxCandidates)) {
    if (isFree(c.x, c.y, c.angle)) return { x: c.x, y: c.y, angle: c.angle, oneway: c.oneway, road: c.road };
  }
  return null;
}
