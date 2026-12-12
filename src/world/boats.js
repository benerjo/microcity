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
 * Boats moored in the marinas (pure, no DOM; scenery option `boats`): along both sides of
 * the piers (`man_made=pier`) that lie in or by a marina (`leisure=marina`), stern to the
 * pier as in Mediterranean harbours, only where the water is (sea or water areas). Seeded
 * by the pier's OSM id: the same harbour always looks the same. Drawn by
 * render/boats-render.js; not solid (the water already is).
 * Also fishing boats pulled up on the beaches (`beachedBoats`): props `boat` a car
 * pushes (world/props.js), bow up the sand, at the water's edge.
 */
import { hashId } from './props.js';
import { insideRings } from './scenery.js';

export const BOATS_CONFIG = {
  /** A pier counts for a marina when its middle is within this distance of it (m). */
  marinaReachM: 60,
  /** Gap between the pier's edge and a boat's stern (m), and between two boats. */
  sternGapM: 0.8,
  sideGapM: 0.9,
  /** Share of the berths taken. */
  taken: 0.8,
  maxPerPier: 80,
  /** [length, beam] (m) per kind; sailing boats are the most common in Cyprus marinas. */
  kinds: { sail: [11, 3.6], motor: [9, 3.2], yacht: [18, 5], dinghy: [5, 2.1] },
  mix: ['sail', 'sail', 'sail', 'motor', 'motor', 'yacht', 'dinghy'],
  hulls: ['#f4f2ec', '#f4f2ec', '#f4f2ec', '#e9edf2', '#1f3552', '#8b1e24', '#2f5f4a'],
};

export const BEACH_CONFIG = {
  /** A place every this many meters along the coast (m), taken with this chance. */
  everyM: 40,
  taken: 0.3,
  /** Gap between the water line and the stern (m), and a seeded turn (rad). */
  shoreGapM: 1.2,
  turn: 0.35,
  maxPerCoast: 30,
  /** [length, beam] (m): open fishing boats and dinghies. */
  sizes: [[5.5, 2], [4.5, 1.8], [6.5, 2.3]],
  hulls: ['#f4f2ec', '#2f6fa8', '#f4f2ec', '#3a8a8a', '#d8d2c0', '#8b1e24'],
};

const rand01 = (h) => (h % 10007) / 10007;

/**
 * Fishing boats on the beaches: along each coastline (land on its left), where the
 * boat would lie wholly on a beach (sand area).
 * @param {any[]} areas @param {any[]} lines
 * @returns {{ id: string, cls: 'boat', x: number, y: number, angle: number, length: number, beam: number, hull: string, halfLength: number, halfWidth: number }[]}
 */
export function beachedBoats(areas, lines, config = BEACH_CONFIG) {
  const out = [];
  const sand = areas.filter((a) => a.cls === 'sand');
  if (!sand.length) return out;
  for (const c of lines) {
    if (c.cls !== 'coastline') continue;
    const b = c.bbox;
    if (!sand.some((a) => a.bbox.maxX >= b.minX && a.bbox.minX <= b.maxX && a.bbox.maxY >= b.minY && a.bbox.minY <= b.maxY)) continue;
    const p = c.points;
    let s = config.everyM / 2, count = 0, walked = 0;
    for (let i = 0; i + 3 < p.length && count < config.maxPerCoast; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
      const len = Math.hypot(ex, ey);
      if (len < 1e-6) continue;
      const ux = ex / len, uy = ey / len;
      const lx = uy, ly = -ux; // inland: left of the coastline (y down)
      for (; s < walked + len && count < config.maxPerCoast; s += config.everyM) {
        const t = s - walked;
        const h = hashId(`${c.id}:${Math.round(s)}`);
        if (rand01(h) >= config.taken) continue;
        const [L0, B0] = config.sizes[(h >>> 5) % config.sizes.length];
        const turn = (rand01(h >>> 9) - 0.5) * 2 * config.turn;
        const dx = lx * Math.cos(turn) - ly * Math.sin(turn), dy = lx * Math.sin(turn) + ly * Math.cos(turn);
        const off = config.shoreGapM + L0 / 2;
        const x = ax + ux * t + lx * off, y = ay + uy * t + ly * off;
        if (!onWater(sand, x - dx * L0 / 2, y - dy * L0 / 2) || !onWater(sand, x + dx * L0 / 2, y + dy * L0 / 2)) continue;
        out.push({
          id: `bb:${c.id}:${Math.round(s)}`, cls: 'boat', x, y, angle: Math.atan2(dy, dx),
          length: L0, beam: B0, hull: config.hulls[(h >>> 13) % config.hulls.length],
          halfLength: L0 / 2, halfWidth: B0 / 2, kind: 'dinghy',
        });
        count++;
      }
      walked += len;
    }
  }
  return out;
}

/** Is (x, y) inside one of these areas (open water, a beach)? */
function onWater(waters, x, y) {
  for (const a of waters) {
    const b = a.bbox;
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
    if (insideRings(a.rings, x, y)) return true;
  }
  return false;
}

/**
 * @param {any[]} areas world areas (marinas, sea, water) @param {any[]} lines world lines (piers)
 * @param {typeof BOATS_CONFIG} [config]
 * @returns {{ id: string, x: number, y: number, angle: number, kind: string, length: number, beam: number, hull: string, phase: number }[]}
 *   angle: from stern to bow; phase: seeded offset of the swell
 */
export function mooredBoats(areas, lines, config = BOATS_CONFIG) {
  const out = [];
  const marinas = areas.filter((a) => a.cls === 'marina');
  if (!marinas.length) return out;
  const waters = areas.filter((a) => a.cls === 'sea' || a.cls === 'water');
  const R = config.marinaReachM;
  for (const pier of lines) {
    if (pier.cls !== 'pier' || pier.kind !== 'pier') continue;
    const b = pier.bbox;
    const mx = (b.minX + b.maxX) / 2, my = (b.minY + b.maxY) / 2;
    const near = marinas.some((m) => mx >= m.bbox.minX - R && mx <= m.bbox.maxX + R && my >= m.bbox.minY - R && my <= m.bbox.maxY + R);
    if (!near) continue;
    const p = pier.points;
    let count = 0;
    for (let i = 0; i + 3 < p.length && count < config.maxPerPier; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
      const len = Math.hypot(ex, ey);
      if (len < 4) continue;
      const ux = ex / len, uy = ey / len;
      for (const side of [-1, 1]) {
        const nx = -uy * side, ny = ux * side;
        let s = config.sideGapM;
        while (s < len && count < config.maxPerPier) {
          const id = `${pier.id}:${i}:${side}:${Math.round(s)}`;
          const h = hashId(id);
          const kind = config.mix[(h >>> 3) % config.mix.length];
          const [L0, B0] = config.kinds[kind];
          const scale = 0.85 + rand01(h >>> 6) * 0.3;
          const L = L0 * scale, B = B0 * scale;
          if (s + B / 2 > len) break;
          const off = pier.width / 2 + config.sternGapM + L / 2;
          const x = ax + ux * (s + B / 2) + nx * off, y = ay + uy * (s + B / 2) + ny * off;
          // Bow and stern on the water, else no berth here (the pier's root on land).
          if (rand01(h) < config.taken && onWater(waters, x + nx * L / 2, y + ny * L / 2) && onWater(waters, x - nx * (L / 2 - 0.5), y - ny * (L / 2 - 0.5))) {
            out.push({
              id: `b:${id}`, x, y, angle: Math.atan2(ny, nx), kind, length: L, beam: B,
              hull: config.hulls[(h >>> 9) % config.hulls.length], phase: rand01(h >>> 12) * Math.PI * 2,
            });
            count++;
          }
          s += B + config.sideGapM;
        }
      }
    }
  }
  return out;
}

let memo = { areas: null, lines: null, value: [] };

/** mooredBoats, recomputed when a world list changes. */
export function cachedBoats(areas, lines) {
  if (memo.areas !== areas || memo.lines !== lines) memo = { areas, lines, value: mooredBoats(areas, lines) };
  return memo.value;
}
