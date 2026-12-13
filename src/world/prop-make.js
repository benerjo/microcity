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
/** Making a prop from an OSM point (props.js): a stable hash per id, the angle of a bench
 * along its street, the prop object. Pure, no DOM. */

import { PROP_KINDS, PROP_CONFIG } from './prop-kinds.js';

/** Stable hash of an id (variety without randomness). */
export function hashId(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Facing angle of a bench at (x, y): its front (local +y) towards the nearest road or
 * path, or the OSM `direction` (compass degrees the sitter looks at).
 * @param {{ x: number, y: number, id: string, direction?: string }} f
 * @param {{ points: Float32Array, bbox: any }[]} roads
 * @returns {number} radians, the bench's long axis
 */
export function benchAngle(f, roads, config = PROP_CONFIG) {
  const deg = Number.parseFloat(f.direction || '');
  if (Number.isFinite(deg)) {
    const a = (deg * Math.PI) / 180; // front = (sin, -cos)
    return Math.atan2(-Math.cos(a), Math.sin(a)) - Math.PI / 2;
  }
  const R = config.faceRoadM;
  let best = R * R, fx = 0, fy = 0;
  for (const r of roads) {
    const b = r.bbox;
    if (f.x < b.minX - R || f.x > b.maxX + R || f.y < b.minY - R || f.y > b.maxY + R) continue;
    const p = r.points;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay;
      const l2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((f.x - ax) * ex + (f.y - ay) * ey) / l2));
      const dx = ax + ex * t - f.x, dy = ay + ey * t - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; fx = dx; fy = dy; }
    }
  }
  if (best < R * R && (fx || fy)) return Math.atan2(fy, fx) - Math.PI / 2;
  return ((hashId(f.id) % 360) * Math.PI) / 180;
}

/**
 * A prop body from an OSM point (cls bench, bin or bollard).
 * @param {{ id: string, cls: string, x: number, y: number, seats?: number }} f
 * @param {number} angle
 */
export function makeProp(f, angle, config = PROP_CONFIG) {
  const kind = PROP_KINDS[f.cls];
  const h = hashId(f.id);
  let halfLength = kind.halfLength;
  if (f.halfLength) halfLength = f.halfLength; // parked cars: by vehicle type
  if (f.cls === 'bench') {
    halfLength = (f.seats > 0 ? Math.min(3.6, Math.max(1, f.seats * config.seatLength))
      : config.benchLengths[h % config.benchLengths.length]) / 2;
  }
  return {
    id: f.id, cls: f.cls, kind, feature: f,
    homeX: f.x, homeY: f.y, homeAngle: angle,
    x: f.x, y: f.y, angle, prevX: f.x, prevY: f.y, prevAngle: angle,
    vx: 0, vy: 0, yawRate: 0, speed: 0,
    z: 0, vz: 0, prevZ: 0,
    halfLength, halfWidth: f.halfWidth || kind.halfWidth,
    level: 0,
    /** Marks a prop used as the hitting body (prop against prop). */
    prop: true,
    /** Torn off the ground (lies where it landed). */
    loose: false,
    moving: false,
    /** The car that threw it (a pedestrian hit counts for that driver). */
    thrownBy: null,
    tuning: config.tuning,
    variant: h,
  };
}

/** @param {typeof PROP_CONFIG} [config] */
