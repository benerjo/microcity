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
 * What the car drives on, and how it grips: the OSM `surface` of the road or path under
 * it, else a sidewalk next to a road, else the ground area (grass, sand, forest, town),
 * else bare ground. Changes the
 * lateral grip, the traction (engine and brakes) and the rolling resistance of the
 * vehicle physics (vehicle-physics.js reads `car.surface`). Pure (no DOM).
 */
import { roadLevel } from './levels.js';
import { pointInRing } from '../osm/parser.js';

/**
 * Per surface: grip (x lateral grip), traction (x acceleration and braking),
 * rolling (m/s² of extra resistance). Asphalt is the reference.
 */
export const SURFACES = {
  asphalt: { grip: 1, traction: 1, rolling: 0 },
  concrete: { grip: 1, traction: 1, rolling: 0 },
  paved: { grip: 1, traction: 1, rolling: 0 },
  paving_stones: { grip: 0.9, traction: 0.95, rolling: 0.2 },
  sett: { grip: 0.85, traction: 0.9, rolling: 0.4 },
  cobblestone: { grip: 0.8, traction: 0.9, rolling: 0.6 },
  metal: { grip: 0.8, traction: 0.9, rolling: 0 },
  wood: { grip: 0.8, traction: 0.9, rolling: 0.2 },
  compacted: { grip: 0.8, traction: 0.85, rolling: 0.6 },
  fine_gravel: { grip: 0.75, traction: 0.8, rolling: 0.8 },
  gravel: { grip: 0.65, traction: 0.75, rolling: 1.2 },
  unpaved: { grip: 0.7, traction: 0.75, rolling: 1 },
  ground: { grip: 0.65, traction: 0.7, rolling: 1.2 },
  dirt: { grip: 0.65, traction: 0.7, rolling: 1.2 },
  grass: { grip: 0.55, traction: 0.6, rolling: 1.6 },
  mud: { grip: 0.4, traction: 0.45, rolling: 2.5 },
  sand: { grip: 0.45, traction: 0.5, rolling: 3 },
};

/** OSM surface values that mean one of the above. */
const ALIASES = {
  'asphalt;concrete': 'asphalt', 'concrete:plates': 'concrete', 'concrete:lanes': 'concrete',
  chipseal: 'asphalt', bricks: 'paving_stones', unhewn_cobblestone: 'cobblestone',
  pebblestone: 'gravel', rock: 'gravel', earth: 'dirt', soil: 'dirt', artificial_turf: 'grass',
  tartan: 'asphalt', rubber: 'asphalt', clay: 'dirt', salt: 'sand', shells: 'sand', snow: 'mud', ice: 'mud',
};

export const SURFACE_CONFIG = {
  /** Look-up period (s): the surface changes slowly at car scale. */
  everyS: 0.1,
  /** A road counts if the car's center is within its half width plus this (m). */
  marginM: 0.5,
  /** Off the road but this close to its edge (m): a sidewalk or verge, paved. */
  sidewalkM: 4,
  sidewalk: 'paving_stones',
  /** Untagged roads by class. */
  roadDefault: { track: 'unpaved', path: 'ground', bridleway: 'ground', footway: 'paving_stones', pedestrian: 'paving_stones' },
  /** Ground areas by class (classify.js AREA_RULES), when the area has no surface tag. */
  areaDefault: { grass: 'grass', park: 'grass', pitch: 'grass', forest: 'ground', sand: 'sand', parking: 'asphalt', pedestrian: 'paving_stones', landuse: 'paved' },
  /** Nowhere in particular (fields, wasteland). */
  offRoad: 'ground',
  /** Grip etc. follow the surface over this time (s), not in one step. */
  blendS: 0.25,
};

/** Surface name for an OSM `surface` value ('' if unknown). */
export function surfaceName(value) {
  const v = (value || '').trim().toLowerCase();
  if (SURFACES[v]) return v;
  if (ALIASES[v]) return ALIASES[v];
  const first = v.split(/[;:]/)[0];
  return SURFACES[first] ? first : ALIASES[first] || '';
}

/**
 * Surface at a point: road or path under it (at the car's level), else ground area.
 * @param {{ roads: any[], areas: any[] }} world lists
 * @param {number} x @param {number} y @param {number} [level]
 * @returns {string} a key of SURFACES
 */
export function surfaceAt({ roads, areas }, x, y, level = 0, config = SURFACE_CONFIG) {
  let best = null, bestD = Infinity, nearEdge = false;
  for (const r of roads) {
    const reach = (r.width || 4) / 2 + config.marginM;
    const near = reach + config.sidewalkM;
    const b = r.bbox;
    if (x < b.minX - near || x > b.maxX + near || y < b.minY - near || y > b.maxY + near) continue;
    if (roadLevel(r) !== level) continue;
    const p = r.points;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
      if (d <= near) nearEdge = true;
      // Wider roads win ties: a footway along a road does not take it over.
      if (d <= reach && d - (r.width || 4) * 0.01 < bestD) { best = r; bestD = d; }
    }
  }
  if (best) return surfaceName(best.surface) || config.roadDefault[best.cls] || 'asphalt';
  if (level !== 0) return 'asphalt';
  // Smallest area containing the point (a park inside a residential area).
  let area = null, areaSize = Infinity;
  for (const a of areas) {
    const b = a.bbox;
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY || !config.areaDefault[a.cls] && !a.surface) continue;
    const size = (b.maxX - b.minX) * (b.maxY - b.minY);
    if (size >= areaSize) continue;
    let inside = false;
    for (const ring of a.rings) if (pointInRing(x, y, ring)) inside = !inside;
    if (inside) { area = a; areaSize = size; }
  }
  const areaSurface = area ? surfaceName(area.surface) || config.areaDefault[area.cls] || '' : '';
  // Next to a road a town area or nothing means a sidewalk; a park or a beach is itself.
  if (nearEdge && (!area || area.cls === 'landuse')) return config.sidewalk;
  return areaSurface || config.offRoad;
}

/**
 * The player's surface, looked up every `everyS`, with the physics factors easing
 * towards it. Put `tracker.factors` on the car as `car.surface`.
 */
export function createSurfaceTracker(config = SURFACE_CONFIG) {
  let timer = 0;
  const factors = { grip: 1, traction: 1, rolling: 0, name: 'asphalt' };
  return {
    factors,
    /**
     * @param {{ roads: any[], areas: any[] }} world lists @param {any} car @param {number} dt
     */
    update(world, car, dt) {
      timer -= dt;
      if (timer <= 0) {
        timer = config.everyS;
        factors.name = surfaceAt(world, car.x, car.y, car.level || 0, config);
      }
      const s = SURFACES[factors.name];
      const k = 1 - Math.exp(-dt / config.blendS);
      factors.grip += (s.grip - factors.grip) * k;
      factors.traction += (s.traction - factors.traction) * k;
      factors.rolling += (s.rolling - factors.rolling) * k;
    },
    reset() {
      timer = 0;
      factors.grip = factors.traction = 1;
      factors.rolling = 0;
      factors.name = 'asphalt';
    },
  };
}
