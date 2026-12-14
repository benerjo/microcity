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
 * Scenery placed from the OSM data, for a livelier world (pure, no DOM):
 * - café terraces: tables (some under umbrellas) on the pavement in front of cafés,
 *   restaurants and bars (`outdoor_seating`, or untagged ones by a seeded chance);
 * - parked cars in surface car parks (`amenity=parking`): back-to-back rows of bays
 *   along the car park's longest side, about half of them taken, never on the lanes
 *   that cross it. They are props a car can push (world/props.js, kind `parked`);
 * - police cars parked at the kerb in front of police stations (buildings used as
 *   `police`), also `parked` props.
 * Terrace tables and chairs are props too (`cafe_table`, `cafe_chair`: `terraceProps`).
 * Seeded by OSM ids: the same place always looks the same. Recomputed when the world
 * lists change (`cachedScenery`).
 */
import { cachedStreetLayout } from './street-layout.js';
import { hashId } from './props.js';
import { marketStalls } from './market.js';
import { kerbParked } from './kerb-parking.js';
import { beachedBoats } from './boats.js';
import { boxSegmentPenetration } from './collision.js';

export const SCENERY_CONFIG = {
  terraceKinds: ['cafe', 'restaurant', 'bar', 'pub', 'fast_food', 'ice_cream'],
  /** Untagged places get a terrace with this chance. */
  untaggedTerrace: 0.6,
  /** A terrace stands by the nearest road within this distance of the place (m). */
  terraceReachM: 30,
  /** On the pavement: this far beyond a street's edge; on a pedestrian way, inside it. */
  pavementM: 1.6,
  tableSpacingM: 2.4,
  tables: [2, 4],
  umbrellaChance: 0.7,
  umbrellaColours: ['#c8463c', '#f2efe6', '#2f6f8f', '#3f7a4a', '#d9a62e', '#8a3f6b'],
  tableColour: ['#e8e2d4', '#7a5232', '#3b3e42'],
  /** Parking bays (m): width, depth; aisle between two double rows. */
  bayW: 2.6,
  bayD: 5,
  aisleM: 6,
  taken: 0.55,
  maxCarsPerLot: 150,
  /** Gap kept between a bay and the edge of a road crossing the car park (its lanes). */
  laneClearM: 1,
  paints: ['red', 'blue', 'green', 'black', 'white', 'grey', 'grey', 'white', 'black', 'yellow', 'purple'],
  types: ['compact', 'compact', 'sedan', 'sedan', 'compact', 'van', 'micro', 'suv', 'estate', 'micro'],
  /** Body size per type (m): length, width (as sprites.js and vehicle-physics.js). */
  sizes: { compact: [4.2, 1.8], sedan: [4.6, 1.85], van: [5.2, 2.1], police: [4.6, 1.85], micro: [3.6, 1.65], suv: [4.8, 2], estate: [4.8, 1.9] },
  /** Police cars in front of a station: how many, the road within reach (m), the gap
   * between two cars along the kerb (m). */
  policeCars: 2,
  policeReachM: 40,
  policeGapM: 1.2,
  policeMergeM: 80,
  /** Clear carriageway width per remaining traffic direction (m). */
  policeLaneM: 3.2,
};

const rand01 = (h) => (h % 10007) / 10007;

/** Nearest point of a road polyline to (x, y): { d2, qx, qy, ux, uy } or null. */
function nearestOnRoad(r, x, y, R) {
  const b = r.bbox;
  if (x < b.minX - R || x > b.maxX + R || y < b.minY - R || y > b.maxY + R) return null;
  const p = r.points;
  let best = null;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
    const l2 = ex * ex + ey * ey;
    if (l2 < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    const qx = ax + ex * t, qy = ay + ey * t;
    const d2 = (qx - x) ** 2 + (qy - y) ** 2;
    if (!best || d2 < best.d2) {
      const l = Math.sqrt(l2);
      best = { d2, qx, qy, ux: ex / l, uy: ey / l };
    }
  }
  return best;
}

/**
 * Café terraces: one per place, its tables in a line along the road.
 * @param {any[]} points @param {any[]} roads
 * @returns {{ id: string, x: number, y: number, angle: number, umbrella: string, table: string }[]}
 */
export function terraces(points, roads, config = SCENERY_CONFIG) {
  const out = [];
  const R = config.terraceReachM;
  for (const f of points) {
    if (f.cls !== 'poi' || !config.terraceKinds.includes(f.kind) || f.seating === 'no') continue;
    const h = hashId(f.id);
    if (f.seating !== 'yes' && rand01(h) >= config.untaggedTerrace) continue;
    let best = null, road = null;
    for (const r of roads) {
      if (r.layer !== 0 || r.bridge || r.tunnel || (!r.drivable && r.cls !== 'pedestrian')) continue;
      if (r.cls === 'motorway' || r.cls === 'trunk') continue;
      const q = nearestOnRoad(r, f.x, f.y, R);
      if (q && q.d2 < R * R && (!best || q.d2 < best.d2)) { best = q; road = r; }
    }
    if (!best) continue;
    // Normal from the road towards the place.
    let nx = -best.uy, ny = best.ux;
    if ((f.x - best.qx) * nx + (f.y - best.qy) * ny < 0) { nx = -nx; ny = -ny; }
    const off = road.drivable ? road.width / 2 + config.pavementM : road.width / 4;
    const cx = best.qx + nx * off, cy = best.qy + ny * off;
    const n = config.tables[0] + ((h >>> 4) % (config.tables[1] - config.tables[0] + 1));
    const angle = Math.atan2(best.uy, best.ux);
    const umbrella = config.umbrellaColours[(h >>> 8) % config.umbrellaColours.length];
    const table = config.tableColour[(h >>> 11) % config.tableColour.length];
    for (let k = 0; k < n; k++) {
      const s = (k - (n - 1) / 2) * config.tableSpacingM;
      const hk = hashId(`${f.id}:${k}`);
      out.push({
        id: `t:${f.id}:${k}`, x: cx + best.ux * s, y: cy + best.uy * s, angle,
        umbrella: rand01(hk) < config.umbrellaChance ? umbrella : '', table,
      });
    }
  }
  return out;
}

/** Chairs around a table, in its frame (m). */
const CHAIRS = [[0, -0.68], [0, 0.68], [-0.68, 0], [0.68, 0]];

/**
 * The terraces as props: each table (carrying its umbrella) and its four chairs.
 * @param {ReturnType<typeof terraces>} list
 * @returns {{ id: string, cls: 'cafe_table' | 'cafe_chair', x: number, y: number, angle: number, umbrella?: string, table?: string }[]}
 */
export function terraceProps(list) {
  const out = [];
  for (const t of list) {
    out.push({ id: t.id, cls: 'cafe_table', x: t.x, y: t.y, angle: t.angle, umbrella: t.umbrella, table: t.table });
    const c = Math.cos(t.angle), s = Math.sin(t.angle);
    CHAIRS.forEach(([cx, cy], k) => {
      out.push({ id: `${t.id}:c${k}`, cls: 'cafe_chair', x: t.x + cx * c - cy * s, y: t.y + cx * s + cy * c, angle: t.angle });
    });
  }
  return out;
}

/** Is (x, y) inside the area's rings (even-odd)? */
export function insideRings(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/**
 * Parked cars in the surface car parks.
 * @param {any[]} areas @param {any[]} roads
 * @param {typeof SCENERY_CONFIG} [config]
 * @param {{ x: number, y: number, angle: number }[]} [bays] filled with every bay, taken
 *   or free (their white lines: render/ground-detail.js)
 * @returns {{ id: string, cls: 'parked', x: number, y: number, angle: number, color: string, type: string }[]}
 */
export function parkedCars(areas, roads, config = SCENERY_CONFIG, bays = null) {
  const out = [];
  for (const a of areas) {
    if (a.cls !== 'parking' || (a.layer || 0) !== 0 || (a.parking && a.parking !== 'surface')) continue;
    const ring = a.rings[0];
    // Rows along the longest side.
    let ux = 1, uy = 0, best = 0;
    for (let i = 0; i + 3 < ring.length; i += 2) {
      const dx = ring[i + 2] - ring[i], dy = ring[i + 3] - ring[i + 1];
      const l = Math.hypot(dx, dy);
      if (l > best) { best = l; ux = dx / l; uy = dy / l; }
    }
    const vx = -uy, vy = ux;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < ring.length; i += 2) {
      const u = ring[i] * ux + ring[i + 1] * uy, v = ring[i] * vx + ring[i + 1] * vy;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const lanes = roads.filter((r) => r.bbox.maxX >= a.bbox.minX - 5 && r.bbox.minX <= a.bbox.maxX + 5
      && r.bbox.maxY >= a.bbox.minY - 5 && r.bbox.minY <= a.bbox.maxY + 5);
    const period = config.bayD * 2 + config.aisleM;
    const angle = Math.atan2(vy, vx);
    let count = 0;
    const h0 = hashId(a.id);
    for (let v = minV + config.bayD / 2 + 0.5; v < maxV && count < config.maxCarsPerLot; v += period) {
      for (const dv of [0, config.bayD]) {
        const row = v + dv;
        if (row > maxV - config.bayD / 2) continue;
        for (let u = minU + config.bayW; u < maxU - config.bayW / 2 && count < config.maxCarsPerLot; u += config.bayW) {
          const x = u * ux + row * vx, y = u * uy + row * vy;
          const id = `pk:${a.id}:${Math.round(u)}:${Math.round(row)}`;
          const h = (hashId(id) ^ h0) >>> 0;
          if (!bayFits(a.rings, x, y, ux, uy, vx, vy, config)) continue;
          if (nearLane(lanes, x, y, config.bayD / 2 + config.laneClearM)) continue;
          bays?.push({ x, y, angle });
          if (rand01(h) >= config.taken) continue;
          const type = config.types[(h >>> 11) % config.types.length];
          const [L, W] = config.sizes[type];
          out.push({
            id, cls: 'parked', x, y, angle: angle + ((h >>> 5) & 1 ? Math.PI : 0),
            color: config.paints[(h >>> 7) % config.paints.length], type, halfLength: L / 2, halfWidth: W / 2,
          });
          count++;
        }
      }
    }
  }
  return out;
}

/** Police stations: buildings used as `police` and police grounds (their centroid), and
 * `amenity=police` points, one per place (within `policeMergeM` of an earlier one: dropped). */
function stationSpots(buildings, points, areas, config) {
  const spots = [];
  const near = (x, y) => spots.some((s) => Math.hypot(s.x - x, s.y - y) < config.policeMergeM);
  for (const b of [...buildings, ...areas]) {
    if ((b.use !== 'police' && b.cls !== 'police') || (b.layer || 0) !== 0) continue;
    const ring = b.rings[0];
    let cx = 0, cy = 0;
    const n = ring.length / 2;
    for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cy += ring[i + 1]; }
    if (!near(cx / n, cy / n)) spots.push({ id: b.id, x: cx / n, y: cy / n });
  }
  for (const p of points) {
    if (p.cls === 'poi' && p.kind === 'police' && !near(p.x, p.y)) spots.push({ id: p.id, x: p.x, y: p.y });
  }
  return spots;
}

/**
 * Police cars parked along the kerb of the street in front of each police station.
 * @param {any[]} buildings @param {any[]} roads @param {any[]} [points] @param {any[]} [areas]
 * @returns {ReturnType<typeof parkedCars>}
 */
export function policeCars(buildings, roads, config = SCENERY_CONFIG, points = [], areas = []) {
  const out = [];
  const R = config.policeReachM;
  const [L, W] = config.sizes.police;
  for (const b of stationSpots(buildings, points, areas, config)) {
    const cx = b.x, cy = b.y;
    let best = null, road = null;
    for (const r of roads) {
      if (!r.drivable || r.layer !== 0 || r.bridge || r.tunnel || r.cls === 'motorway' || r.cls === 'trunk') continue;
      const q = nearestOnRoad(r, cx, cy, R);
      if (q && q.d2 < R * R && (!best || q.d2 < best.d2)) { best = q; road = r; }
    }
    if (!best) continue;
    const directions = road.oneway ? 1 : 2;
    if (road.width - W - 0.2 < directions * config.policeLaneM) continue;
    // On the carriageway, at the kerb on the station's side.
    let nx = -best.uy, ny = best.ux;
    if ((cx - best.qx) * nx + (cy - best.qy) * ny < 0) { nx = -nx; ny = -ny; }
    const off = Math.max(0, road.width / 2 - W / 2 - 0.2);
    const angle = Math.atan2(best.uy, best.ux);
    const others = roads.filter((r) => r !== road && r.drivable && (r.layer || 0) === 0 && !r.bridge && !r.tunnel);
    for (let k = 0; k < config.policeCars; k++) {
      const s = (k - (config.policeCars - 1) / 2) * (L + config.policeGapM);
      const x = best.qx + nx * off + best.ux * s, y = best.qy + ny * off + best.uy * s;
      if (nearLane(others, x, y, L / 2)) continue;
      out.push({
        id: `pol:${b.id}:${k}`, cls: 'parked', x, y,
        angle, color: 'white', type: 'police', halfLength: L / 2, halfWidth: W / 2,
      });
    }
  }
  return out;
}

const bayContact = { nx: 0, ny: 0, depth: 0 };

function bayFits(rings, x, y, ux, uy, vx, vy, config) {
  const hu = config.bayW / 2, hv = config.bayD / 2;
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    if (!insideRings(rings, x + ux * hu * su + vx * hv * sv, y + uy * hu * su + vy * hv * sv)) return false;
  }
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      if (boxSegmentPenetration(x, y, ux, uy, hu, hv, ring[j], ring[j + 1], ring[i], ring[i + 1], bayContact)) return false;
    }
  }
  return true;
}

/** Is (x, y) closer than `clear` to the edge of one of the roads? */
function nearLane(lanes, x, y, clear) {
  for (const r of lanes) {
    const q = nearestOnRoad(r, x, y, clear + r.width);
    if (q && Math.sqrt(q.d2) < clear + r.width / 2) return true;
  }
  return false;
}

let memo = { points: null, roads: null, areas: null, buildings: null, lines: null, value: null };

/**
 * Terraces, parked cars and the props to feed to world/props.js (street furniture and
 * parked cars, police cars), recomputed when a world list changes. Every caller passes
 * the same lists (the memo holds one set).
 * @returns {{ terraces: ReturnType<typeof terraces>, parked: ReturnType<typeof parkedCars>,
 *   bays: { x: number, y: number, angle: number }[], furniture: any[] }}
 */
export function cachedScenery(points, roads, areas, buildings, lines) {
  if (memo.points !== points || memo.roads !== roads || memo.areas !== areas || memo.buildings !== buildings || memo.lines !== lines) {
    const bays = [];
    const parked = parkedCars(areas, roads, SCENERY_CONFIG, bays);
    for (const c of kerbParked(roads, SCENERY_CONFIG)) parked.push(c);
    for (const c of policeCars(buildings || [], roads, SCENERY_CONFIG, points, areas)) parked.push(c);
    memo = {
      points, roads, areas, buildings, lines,
      value: (() => {
        const ts = terraces(points, roads);
        return { terraces: ts, parked, bays, furniture: [...cachedStreetLayout(points, roads).furniture, ...parked, ...terraceProps(ts),
          ...marketStalls(points, roads, areas), ...beachedBoats(areas, lines || [])] };
      })(),
    };
  }
  return memo.value;
}
