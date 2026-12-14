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
/** Water containment and safe road recovery, independent of rendering and the DOM. */
import { pointInRing } from '../osm/parser.js';
import { roadLevel } from './levels.js';

export const WATER_CONFIG = {
  /** Sidewalks extend this far beyond a drivable bridge's edge. */
  sidewalkM: 2,
  /** Recovery searches road segments at this spacing (m). */
  recoveryStepM: 5,
};

function nearLine(points, x, y, radius) {
  const radius2 = radius * radius;
  for (let i = 0; i + 3 < points.length; i += 2) {
    const ax = points[i], ay = points[i + 1], dx = points[i + 2] - ax, dy = points[i + 3] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const sx = ax + dx * t - x, sy = ay + dy * t - y;
    if (sx * sx + sy * sy <= radius2) return true;
  }
  return false;
}

function nearBox(b, x, y, pad = 0) {
  return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
}

/** Rebuild the water and bridge lists only when the world lists change. */
export function createWaterMap() {
  let oldAreas = null, oldLines = null, oldRoads = null;
  let areas = [], lines = [], bridges = [];
  return {
    /** @param {any[]} nextAreas @param {any[]} nextLines @param {any[]} roads */
    update(nextAreas, nextLines, roads) {
      if (nextAreas !== oldAreas) { oldAreas = nextAreas; areas = nextAreas.filter((a) => a.cls === 'water' || a.cls === 'sea'); }
      if (nextLines !== oldLines) { oldLines = nextLines; lines = nextLines.filter((l) => l.cls === 'waterway'); }
      if (roads !== oldRoads) { oldRoads = roads; bridges = roads.filter((r) => r.bridge && !r.tunnel); }
    },
    /** True on water except on a mapped bridge.
     * @param {number} x @param {number} y @param {boolean} [walking] include bridge sidewalks
     * @param {number | null} [level] only count a bridge at this level, when known
     * @returns {boolean} */
    contains(x, y, walking = false, level = null) {
      let wet = false;
      for (const a of areas) {
        if (!nearBox(a.bbox, x, y)) continue;
        let inside = false;
        for (const ring of a.rings) if (pointInRing(x, y, ring)) inside = !inside;
        if (inside) { wet = true; break; }
      }
      if (!wet) {
        for (const l of lines) {
          const r = (l.width || 1) / 2;
          if (nearBox(l.bbox, x, y, r) && nearLine(l.points, x, y, r)) { wet = true; break; }
        }
      }
      if (!wet) return false;
      for (const road of bridges) {
        if (level !== null && roadLevel(road) !== level) continue;
        const r = (road.width || 6) / 2 + (walking && road.drivable ? WATER_CONFIG.sidewalkM : 0);
        if (nearBox(road.bbox, x, y, r) && nearLine(road.points, x, y, r)) return false;
      }
      return true;
    },
  };
}

/**
 * Find the closest free ground-level point on a drivable road.
 * @param {any[]} roads @param {number} x @param {number} y
 * @param {(x: number, y: number, angle: number) => boolean} isFree
 * @param {{x:number,y:number,angle:number}|null} [lastDry] recently visited dry ground
 * @returns {{x:number,y:number,angle:number}|null}
 */
export function waterRecovery(roads, x, y, isFree, lastDry = null) {
  let best = null, bestD = Infinity;
  for (const road of roads) {
    if (!road.drivable || road.tunnel || road.bridge || (road.layer || 0) !== 0) continue;
    const p = road.points;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      const angle = Math.atan2(dy, dx) + (road.oneway === -1 ? Math.PI : 0);
      const closest = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (len * len)));
      const steps = Math.ceil(len / WATER_CONFIG.recoveryStepM);
      for (let j = -1; j <= steps; j++) {
        const t = j < 0 ? closest : j / steps;
        const px = ax + dx * t, py = ay + dy * t;
        const d = (px - x) ** 2 + (py - y) ** 2;
        if (d >= bestD || !isFree(px, py, angle)) continue;
        bestD = d;
        best = { x: px, y: py, angle };
      }
    }
  }
  if (!best && lastDry && isFree(lastDry.x, lastDry.y, lastDry.angle)) return lastDry;
  return best;
}
