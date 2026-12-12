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
 * Market stalls (scenery option `market`) on the OSM marketplaces (`amenity=marketplace`):
 * - a marketplace area gets rows of stalls along its longest side, facing the aisles
 *   two by two, every stall wholly inside the area;
 * - a marketplace point gets a small cluster: two facing rows along the nearest road.
 * A stall never stands on a carriageway. The stalls are props (world/props.js, kind
 * `stall`): a car sends them flying. Seeded by OSM ids. Pure (no DOM).
 */
import { insideRings } from './scenery.js';
import { hashId } from './props.js';

export const MARKET_CONFIG = {
  /** A stall (m): length along its row, depth. */
  stallL: 2.6,
  stallD: 1.8,
  /** Gap between two stalls of a row, and the aisle between two facing rows (m). */
  gapM: 0.5,
  aisleM: 3.5,
  /** Share of the places taken, and at most this many stalls per market. */
  taken: 0.8,
  maxStalls: 60,
  /** A point market: stalls per row (two rows), the road it lines up with (m). */
  pointStalls: 3,
  roadReachM: 40,
  /** Gap kept from the edge of a carriageway (m). */
  laneClearM: 1.5,
  awnings: ['#c8463c', '#2f6f8f', '#3f7a4a', '#d9a62e', '#8a3f6b', '#d27a2c', '#f2efe6'],
};

const rand01 = (h) => (h % 10007) / 10007;
const mix = (a, b) => Math.imul(a ^ b, 2654435761) >>> 0;

/**
 * @param {any[]} points @param {any[]} roads @param {any[]} areas
 * @returns {{ id: string, cls: 'stall', x: number, y: number, angle: number, awning: string, halfLength: number, halfWidth: number }[]}
 */
export function marketStalls(points, roads, areas, config = MARKET_CONFIG) {
  const lanes = roads.filter((r) => r.drivable);
  const markets = areas.filter((a) => a.cls === 'marketplace');
  const out = [];
  for (const a of markets) areaStalls(a, lanes, config, out);
  for (const p of points) {
    if (p.cls !== 'poi' || p.kind !== 'marketplace') continue;
    if (markets.some((a) => insideBox(a.bbox, p.x, p.y) && insideRings(a.rings, p.x, p.y))) continue;
    pointStalls(p, lanes, config, out);
  }
  return out;
}

const insideBox = (b, x, y) => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;

/** Rows of stalls across the area, along its longest side. */
function areaStalls(a, lanes, config, out) {
  const ring = a.rings[0];
  let best = 0, ux = 1, uy = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const ex = ring[i + 2] - ring[i], ey = ring[i + 3] - ring[i + 1];
    const l = Math.hypot(ex, ey);
    if (l > best) { best = l; ux = ex / l; uy = ey / l; }
  }
  const vx = -uy, vy = ux;
  // The area's extent in its own frame.
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i + 1 < ring.length; i += 2) {
    const u = ring[i] * ux + ring[i + 1] * uy, v = ring[i] * vx + ring[i + 1] * vy;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const angle = Math.atan2(uy, ux);
  const stepU = config.stallL + config.gapM;
  // Rows in pairs back to back: depth, depth, aisle.
  const pairV = config.stallD * 2 + config.aisleM;
  const h0 = hashId(a.id);
  let n = 0, k = 0;
  for (let v = v0 + config.aisleM / 2 + config.stallD / 2; v < v1 && n < config.maxStalls; v += pairV) {
    for (const [dv, face] of [[0, 0], [config.stallD, Math.PI]]) {
      for (let u = u0 + stepU / 2; u < u1 && n < config.maxStalls; u += stepU, k++) {
        const vv = v + dv;
        const x = ux * u + vx * vv, y = uy * u + vy * vv;
        const h = mix(h0, k);
        if (rand01(h) >= config.taken) continue;
        if (!fits(a.rings, x, y, ux, uy, vx, vy, config) || nearLane(lanes, x, y, config)) continue;
        out.push(stall(`m:${a.id}:${k}`, x, y, angle + face, h, config));
        n++;
      }
    }
  }
}

/** Two facing rows by the point, along the nearest road. */
function pointStalls(p, lanes, config, out) {
  let angle = ((hashId(p.id) % 360) * Math.PI) / 180;
  let bestD = config.roadReachM;
  for (const r of lanes) {
    const q = nearest(r, p.x, p.y, bestD);
    if (q && q.d < bestD) { bestD = q.d; angle = Math.atan2(q.uy, q.ux); }
  }
  const ux = Math.cos(angle), uy = Math.sin(angle), vx = -uy, vy = ux;
  const h0 = hashId(p.id);
  const stepU = config.stallL + config.gapM;
  let k = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < config.pointStalls; i++, k++) {
      const u = (i - (config.pointStalls - 1) / 2) * stepU;
      const v = side * (config.aisleM + config.stallD) / 2;
      const x = p.x + ux * u + vx * v, y = p.y + uy * u + vy * v;
      if (nearLane(lanes, x, y, config)) continue;
      out.push(stall(`m:${p.id}:${k}`, x, y, angle + (side > 0 ? 0 : Math.PI), mix(h0, k), config));
    }
  }
}

function stall(id, x, y, angle, h, config) {
  return {
    id, cls: 'stall', x, y, angle,
    awning: config.awnings[h % config.awnings.length],
    halfLength: config.stallL / 2, halfWidth: config.stallD / 2,
  };
}

/** Are the stall's four corners inside the area? */
function fits(rings, x, y, ux, uy, vx, vy, config) {
  const L = config.stallL / 2, D = config.stallD / 2;
  for (const [a, b] of [[-L, -D], [L, -D], [L, D], [-L, D]]) {
    if (!insideRings(rings, x + ux * a + vx * b, y + uy * a + vy * b)) return false;
  }
  return true;
}

function nearLane(lanes, x, y, config) {
  const clear = config.laneClearM + config.stallL / 2;
  for (const r of lanes) {
    const q = nearest(r, x, y, clear + r.width);
    if (q && q.d < clear + r.width / 2) return true;
  }
  return false;
}

/** Nearest point of a road to (x, y) within R: distance and direction, or null. */
function nearest(r, x, y, R) {
  const b = r.bbox;
  if (x < b.minX - R || x > b.maxX + R || y < b.minY - R || y > b.maxY + R) return null;
  const p = r.points;
  let best = null;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
    const l2 = ex * ex + ey * ey;
    if (l2 < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    const d = Math.hypot(ax + ex * t - x, ay + ey * t - y);
    if (!best || d < best.d) { const l = Math.sqrt(l2); best = { d, ux: ex / l, uy: ey / l }; }
  }
  return best;
}
