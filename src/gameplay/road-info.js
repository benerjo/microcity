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
 * The road under the player's car, for the HUD: its name, its speed limit (tagged, or
 * the usual limit of its class) and whether the car is driving the wrong way down a
 * one-way road. Looked up a few times a second, not every step. Pure (no DOM).
 */
import { roadLevel } from '../world/levels.js';

export const ROAD_INFO_CONFIG = {
  /** Seconds between two lookups. */
  everyS: 0.25,
  /** A road is under the car within half its width + this (m). */
  marginM: 1.5,
  /** Junctions: a road this much better aligned with the heading wins (m per unit of cos). */
  alignWeightM: 3,
  /** Wrong way: moving faster than this (m/s) against the one-way direction (cos below). */
  wrongWayMinSpeed: 3,
  wrongWayCos: -0.35,
  /** Shown after this long against the flow (s), so a U-turn does not flash it. */
  wrongWayHoldS: 0.6,
  /** Usual limits (km/h) of untagged roads, by class (Cyprus: 50 in town, 80 out, 100 on motorways). */
  defaultLimits: {
    motorway: 100, motorway_link: 60, trunk: 80, trunk_link: 60, primary: 65, primary_link: 50,
    secondary: 50, tertiary: 50, unclassified: 50, residential: 50, living_street: 20, service: 30, track: 30,
  },
  fallbackLimit: 50,
};

/**
 * Speed limit of a road (km/h) and whether it is tagged.
 * @param {{ maxspeed?: number, cls: string }} road
 * @returns {{ limit: number, known: boolean }}
 */
export function speedLimitOf(road, config = ROAD_INFO_CONFIG) {
  if (road.maxspeed > 0) return { limit: road.maxspeed, known: true };
  return { limit: config.defaultLimits[road.cls] || config.fallbackLimit, known: false };
}

/**
 * The drivable road under a point: the closest one (on the car's level when there is
 * one there), the better aligned with the heading at junctions.
 * @param {any[]} roads world roads
 * @param {number} x @param {number} y @param {number} angle heading (radians)
 * @param {number} [level] the car's level (world/levels.js)
 * @returns {{ road: any, dirX: number, dirY: number } | null} dirX/Y: the segment's direction in point order
 */
export function roadUnder(roads, x, y, angle, level = 0, config = ROAD_INFO_CONFIG) {
  const hx = Math.cos(angle), hy = Math.sin(angle);
  let best = null, bestScore = Infinity, bestLevelMatch = false, bx = 1, by = 0;
  for (const road of roads) {
    if (!road.drivable) continue;
    const reach = (road.width || 6) / 2 + config.marginM;
    const b = road.bbox;
    if (b && (x < b.minX - reach || x > b.maxX + reach || y < b.minY - reach || y > b.maxY + reach)) continue;
    const levelMatch = roadLevel(road) === level;
    if (bestLevelMatch && !levelMatch) continue;
    const p = road.points;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
      const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
      if (d > reach) continue;
      const len = Math.sqrt(len2);
      const score = d + (1 - Math.abs((dx * hx + dy * hy) / len)) * config.alignWeightM;
      if (score < bestScore || (levelMatch && !bestLevelMatch)) {
        best = road; bestScore = score; bestLevelMatch = levelMatch; bx = dx / len; by = dy / len;
      }
    }
  }
  return best ? { road: best, dirX: bx, dirY: by } : null;
}

/**
 * Road info of the player's car, refreshed every `everyS`.
 * @param {typeof ROAD_INFO_CONFIG} [config]
 */
export function createRoadInfo(config = ROAD_INFO_CONFIG) {
  let wait = 0;
  let against = 0;
  const info = {
    /** Road name ('' when unnamed or off road). */
    name: '',
    /** Speed limit (km/h), 0 off road. */
    limit: 0,
    /** The limit is tagged on the road (else the class's usual limit). */
    limitKnown: false,
    wrongWay: false,
  };
  return {
    info,
    /**
     * @param {any[]} roads world roads
     * @param {{ x: number, y: number, angle: number, vx: number, vy: number, speed: number, level?: number } | null} car
     * @param {number} dt
     */
    update(roads, car, dt) {
      if ((wait -= dt) > 0) return info;
      const step = config.everyS - wait; // time since the last lookup
      wait = config.everyS;
      const hit = car ? roadUnder(roads, car.x, car.y, car.angle, car.level || 0, config) : null;
      if (!hit) {
        info.name = '';
        info.limit = 0;
        info.limitKnown = false;
        info.wrongWay = false;
        against = 0;
        return info;
      }
      const { limit, known } = speedLimitOf(hit.road, config);
      info.name = hit.road.name || '';
      info.limit = limit;
      info.limitKnown = known;
      const v = Math.hypot(car.vx, car.vy);
      const oneway = hit.road.oneway || 0;
      const cos = v > 0 ? ((car.vx * hit.dirX + car.vy * hit.dirY) / v) * oneway : 0;
      if (oneway !== 0 && v > config.wrongWayMinSpeed && cos < config.wrongWayCos) against += step;
      else against = 0;
      info.wrongWay = against >= config.wrongWayHoldS;
      return info;
    },
  };
}
