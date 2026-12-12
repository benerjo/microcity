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
 * Cars parked along the kerb where OSM maps it (`parking:<side>`, `parking:lane:<side>`:
 * classify.js `kerbParking`), part of the scenery option `parkedCars`. They stand at the
 * edge of the carriageway, mostly over the kerb, so the lanes stay clear for the traffic
 * and the races; none near the ends of the way (junctions), on bridges, in tunnels or
 * across another drivable road. They are props `parked` (world/props.js). Seeded by OSM
 * ids. Pure (no DOM).
 */
import { hashId } from './props.js';

export const KERB_CONFIG = {
  /** Room per car along the kerb (m), and how much of the car's width stays on the
   * carriageway (m). */
  slotM: 6.2,
  onRoadM: 0.7,
  /** No car this close to either end of the way (junctions), or to another drivable road (m). */
  endClearM: 9,
  crossClearM: 3,
  taken: 0.7,
  maxPerWay: 80,
};

const rand01 = (h) => (h % 10007) / 10007;

/**
 * @param {any[]} roads
 * @param {{ paints: string[], types: string[], sizes: Record<string, number[]> }} cars scenery
 *   paints, vehicle types and their sizes (SCENERY_CONFIG)
 * @returns {{ id: string, cls: 'parked', x: number, y: number, angle: number, color: string, type: string, halfLength: number, halfWidth: number }[]}
 */
export function kerbParked(roads, cars, config = KERB_CONFIG) {
  const out = [];
  const drivable = roads.filter((r) => r.drivable && !r.tunnel);
  for (const r of roads) {
    if (!r.parking || !r.drivable || r.bridge || r.tunnel || (r.layer || 0) !== 0) continue;
    const sides = r.parking === 'both' ? [1, -1] : r.parking === 'left' ? [1] : [-1];
    const p = r.points;
    // Length along the way.
    let total = 0;
    for (let i = 0; i + 3 < p.length; i += 2) total += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
    const h0 = hashId(r.id);
    let n = 0, k = 0;
    for (let s = config.endClearM; s < total - config.endClearM && n < config.maxPerWay; s += config.slotM) {
      const at = pointAt(p, s);
      if (!at) break;
      for (const side of sides) {
        const h = Math.imul(h0 ^ (k++ * 2654435761), 2246822519) >>> 0;
        if (rand01(h) >= config.taken) continue;
        const type = cars.types[(h >>> 11) % cars.types.length];
        const [L, W] = cars.sizes[type];
        // Left of the way's direction on screen (y down) is (uy, -ux).
        const off = r.width / 2 + W / 2 - config.onRoadM;
        const x = at.x + at.uy * off * side, y = at.y - at.ux * off * side;
        if (crossesOther(drivable, r, x, y, config.crossClearM + W / 2)) continue;
        out.push({
          id: `kp:${r.id}:${k}`, cls: 'parked', x, y,
          // With the traffic of its side (Cyprus drives on the left: the left side runs
          // along the way).
          angle: Math.atan2(at.uy, at.ux) + (side > 0 ? 0 : Math.PI),
          color: cars.paints[(h >>> 7) % cars.paints.length], type, halfLength: L / 2, halfWidth: W / 2,
        });
        n++;
      }
    }
  }
  return out;
}

/** Point and direction at distance s along a polyline, or null past its end. */
function pointAt(p, s) {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ex = p[i + 2] - p[i], ey = p[i + 3] - p[i + 1];
    const l = Math.hypot(ex, ey);
    if (l < 1e-9) continue;
    if (s <= l) return { x: p[i] + (ex * s) / l, y: p[i + 1] + (ey * s) / l, ux: ex / l, uy: ey / l };
    s -= l;
  }
  return null;
}

/** Is (x, y) on or near another drivable road's carriageway? */
function crossesOther(drivable, self, x, y, clear) {
  for (const r of drivable) {
    if (r === self) continue;
    const b = r.bbox, R = clear + r.width;
    if (x < b.minX - R || x > b.maxX + R || y < b.minY - R || y > b.maxY + R) continue;
    const p = r.points;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
      const l2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
      if (Math.hypot(ax + ex * t - x, ay + ey * t - y) < clear + r.width / 2) return true;
    }
  }
  return false;
}
