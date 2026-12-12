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
 * Vehicle vs vehicle collisions: oriented boxes (separating axis test on the 4 box
 * axes), pushed apart in proportion to their masses, with a restitution impulse,
 * tangential friction and some spin from the contact point. Pure (no DOM).
 */

export const CONTACT_CONFIG = {
  restitution: 0.3,
  friction: 0.25,
  /** Spin added per unit of (lever arm × velocity change), as for walls. */
  impactSpin: 0.06,
};

/** Scratch results (no allocation per test). */
const pen = { nx: 0, ny: 0, depth: 0 };
/** Last car-car contact: point, normal (from the first car to the second), strength. */
export const CAR_IMPACT = { x: 0, y: 0, nx: 0, ny: 0, strength: 0 };

/**
 * Overlap of two oriented boxes. On overlap returns true and leaves in `out` the unit
 * normal pointing from a to b and the penetration depth.
 * @param {{ x: number, y: number, angle: number, halfLength: number, halfWidth: number }} a
 * @param {{ x: number, y: number, angle: number, halfLength: number, halfWidth: number }} b
 */
export function boxBoxPenetration(a, b, out = pen) {
  const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
  const dx = b.x - a.x, dy = b.y - a.y;
  let best = Infinity, nx = 0, ny = 0;
  // Axes: a forward, a side, b forward, b side.
  for (let k = 0; k < 4; k++) {
    const ax = k === 0 ? ca : k === 1 ? -sa : k === 2 ? cb : -sb;
    const ay = k === 0 ? sa : k === 1 ? ca : k === 2 ? sb : cb;
    const ra = a.halfLength * Math.abs(ca * ax + sa * ay) + a.halfWidth * Math.abs(-sa * ax + ca * ay);
    const rb = b.halfLength * Math.abs(cb * ax + sb * ay) + b.halfWidth * Math.abs(-sb * ax + cb * ay);
    const d = dx * ax + dy * ay;
    const overlap = ra + rb - Math.abs(d);
    if (overlap <= 0) return false;
    if (overlap < best) {
      best = overlap;
      const s = d >= 0 ? 1 : -1;
      nx = ax * s;
      ny = ay * s;
    }
  }
  out.nx = nx;
  out.ny = ny;
  out.depth = best;
  return true;
}

/** Mass proxy: footprint area (a van pushes a compact around, not the reverse). */
export const massOf = (car) => car.tuning.length * car.tuning.width;

/**
 * Separate two overlapping cars and exchange an impulse.
 * @returns {number} impact strength (closing speed removed, m/s), 0 if no contact;
 *   the contact point is left in CAR_IMPACT
 */
export function resolveCarPair(a, b, config = CONTACT_CONFIG) {
  if (!boxBoxPenetration(a, b, pen)) return 0;
  const { nx, ny, depth } = pen;
  const ia = 1 / massOf(a), ib = 1 / massOf(b);
  const sum = ia + ib;
  // Positional correction by inverse mass.
  a.x -= nx * depth * (ia / sum);
  a.y -= ny * depth * (ia / sum);
  b.x += nx * depth * (ib / sum);
  b.y += ny * depth * (ib / sum);

  // Contact point: corner of b deepest towards a (or the midpoint).
  const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
  let px = (a.x + b.x) / 2, py = (a.y + b.y) / 2, deepest = Infinity;
  for (let k = 0; k < 4; k++) {
    const sl = k & 1 ? 1 : -1, sw = k & 2 ? 1 : -1;
    const ox = cb * b.halfLength * sl - sb * b.halfWidth * sw;
    const oy = sb * b.halfLength * sl + cb * b.halfWidth * sw;
    const d = ox * nx + oy * ny;
    if (d < deepest) { deepest = d; px = b.x + ox; py = b.y + oy; }
  }

  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0; // separating already
  const j = (-(1 + config.restitution) * vn) / sum;
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const jt = -Math.sign(vt) * Math.min(Math.abs(vt) / sum, config.friction * j);
  const jx = j * nx + jt * tx, jy = j * ny + jt * ty;
  a.vx -= jx * ia; a.vy -= jy * ia;
  b.vx += jx * ib; b.vy += jy * ib;
  // Spin around each center from the lever arm to the contact point.
  a.yawRate += ((px - a.x) * -jy * ia - (py - a.y) * -jx * ia) * config.impactSpin;
  b.yawRate += ((px - b.x) * jy * ib - (py - b.y) * jx * ib) * config.impactSpin;
  CAR_IMPACT.x = px;
  CAR_IMPACT.y = py;
  CAR_IMPACT.nx = nx;
  CAR_IMPACT.ny = ny;
  CAR_IMPACT.strength = -vn;
  return -vn;
}

/**
 * Resolve every overlapping pair among the cars (few dozen cars: all pairs, with a
 * cheap distance reject).
 * @param {any[]} cars
 * @param {(a: any, b: any, strength: number) => void} [onImpact] called once per hit
 */
export function resolveAllPairs(cars, onImpact) {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    const ra = a.halfLength + a.halfWidth;
    for (let k = i + 1; k < cars.length; k++) {
      const b = cars[k];
      if ((a.level || 0) !== (b.level || 0)) continue; // a bridge over a road
      const r = ra + b.halfLength + b.halfWidth;
      if (Math.abs(a.x - b.x) > r || Math.abs(a.y - b.y) > r) continue;
      const s = resolveCarPair(a, b);
      if (s > 0 && onImpact) onImpact(a, b, s);
    }
  }
}
