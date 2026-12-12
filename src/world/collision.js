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
 * Collision between vehicles (oriented boxes) and static segments.
 * Narrow phase: separating axis test between the box and one segment.
 */

const hits = [];
const contact = { nx: 0, ny: 0, depth: 0 };

/**
 * Penetration of an oriented box into a segment.
 * Box: center (cx, cy), heading (cos, sin), half length hl (along heading), half width hw.
 * On overlap returns true and writes the push-out normal (unit, from segment towards the
 * box) and depth into out.
 */
export function boxSegmentPenetration(cx, cy, cos, sin, hl, hw, x1, y1, x2, y2, out) {
  sat.best = Infinity;
  if (!satAxis(cx, cy, x1, y1, x2, y2, cos, sin, hl)) return false;
  if (!satAxis(cx, cy, x1, y1, x2, y2, -sin, cos, hw)) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len > 1e-9) {
    const nx = -dy / len;
    const ny = dx / len;
    const ext = hl * Math.abs(cos * nx + sin * ny) + hw * Math.abs(-sin * nx + cos * ny);
    if (!satAxis(cx, cy, x1, y1, x2, y2, nx, ny, ext)) return false;
  }
  out.nx = sat.nx;
  out.ny = sat.ny;
  out.depth = sat.best;
  return true;
}

/** Scratch state of the current SAT test (avoids allocations in the hot path). */
const sat = { best: Infinity, nx: 0, ny: 0 };

/** Project box and segment on one axis; false when the axis separates them. */
function satAxis(cx, cy, x1, y1, x2, y2, ax, ay, ext) {
  const c = cx * ax + cy * ay;
  const p1 = x1 * ax + y1 * ay;
  const p2 = x2 * ax + y2 * ay;
  const smin = p1 < p2 ? p1 : p2;
  const smax = p1 < p2 ? p2 : p1;
  const o1 = c + ext - smin; // overlap if the box is pushed towards -axis
  const o2 = smax - (c - ext); // overlap if the box is pushed towards +axis
  if (o1 <= 0 || o2 <= 0) return false;
  if (o1 < o2) {
    if (o1 < sat.best) { sat.best = o1; sat.nx = -ax; sat.ny = -ay; }
  } else if (o2 < sat.best) {
    sat.best = o2; sat.nx = ax; sat.ny = ay;
  }
  return true;
}

/**
 * Is the straight line between two points blocked by a segment of the grid (line of
 * sight through buildings)?
 * @param {ReturnType<import('./spatial-hash.js').createSegmentGrid>} grid
 */
export function segmentBlocked(grid, x1, y1, x2, y2) {
  const c = grid.coords;
  const dx = x2 - x1, dy = y2 - y1;
  for (const i of grid.query(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2), hits)) {
    const ax = c[i * 4], ay = c[i * 4 + 1], ex = c[i * 4 + 2] - ax, ey = c[i * 4 + 3] - ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ax - x1) * ey - (ay - y1) * ex) / den;
    const u = ((ax - x1) * dy - (ay - y1) * dx) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) return true;
  }
  return false;
}

/**
 * True if a box at (x, y, angle) overlaps any segment of the grid.
 * @param {ReturnType<import('./spatial-hash.js').createSegmentGrid>} grid
 */
export function boxHitsGrid(grid, x, y, angle, hl, hw) {
  const r = hl + hw;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const c = grid.coords;
  for (const i of grid.query(x - r, y - r, x + r, y + r, hits)) {
    if (boxSegmentPenetration(x, y, cos, sin, hl, hw, c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3], contact)) return true;
  }
  return false;
}

/**
 * Push a vehicle out of static segments and bounce its velocity.
 * Iterates on the deepest contact a few times (corners touch two walls).
 * @param {ReturnType<import('../entities/vehicle-physics.js').createVehicle>} car
 * @param {ReturnType<import('./spatial-hash.js').createSegmentGrid>} grid
 * @returns {number} impact strength: largest normal speed removed (m/s), 0 if none;
 *   the point and normal of that impact are left in IMPACT
 */
/** Last impact found by resolveVehicleCollisions (reused, not allocated per call). */
export const IMPACT = { x: 0, y: 0, nx: 0, ny: 0 };

export function resolveVehicleCollisions(car, grid, maxIterations = 4) {
  const t = car.tuning;
  const hl = car.halfLength;
  const hw = car.halfWidth;
  const c = grid.coords;
  const r = hl + hw + 1;
  grid.query(car.x - r, car.y - r, car.x + r, car.y + r, hits);
  if (!hits.length) return 0;

  let impact = 0;
  for (let iter = 0; iter < maxIterations; iter++) {
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    let depth = 0;
    let nx = 0;
    let ny = 0;
    for (const i of hits) {
      if (boxSegmentPenetration(car.x, car.y, cos, sin, hl, hw, c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3], contact)
        && contact.depth > depth) {
        depth = contact.depth;
        nx = contact.nx;
        ny = contact.ny;
      }
    }
    if (depth === 0) break;

    car.x += nx * (depth + 1e-4);
    car.y += ny * (depth + 1e-4);

    const vn = car.vx * nx + car.vy * ny;
    if (vn >= 0) continue; // already separating
    const j = -(1 + t.restitution) * vn;
    // Tangential friction, never reversing the sliding direction.
    const tx = -ny;
    const ty = nx;
    const vt = car.vx * tx + car.vy * ty;
    const dvt = -Math.sign(vt) * Math.min(Math.abs(vt), t.wallFriction * j);
    const jx = j * nx + dvt * tx;
    const jy = j * ny + dvt * ty;
    car.vx += jx;
    car.vy += jy;

    // Spin from the corner that hit: the one deepest along -n.
    let rx = 0;
    let ry = 0;
    let deepest = Infinity;
    for (let k = 0; k < 4; k++) {
      const sl = k & 1 ? 1 : -1;
      const sw = k & 2 ? 1 : -1;
      const ox = cos * hl * sl - sin * hw * sw;
      const oy = sin * hl * sl + cos * hw * sw;
      const d = ox * nx + oy * ny;
      if (d < deepest) { deepest = d; rx = ox; ry = oy; }
    }
    car.yawRate += (rx * jy - ry * jx) * t.impactSpin;
    if (-vn > impact) {
      impact = -vn;
      IMPACT.x = car.x + rx;
      IMPACT.y = car.y + ry;
      IMPACT.nx = nx;
      IMPACT.ny = ny;
    }
  }
  return impact;
}
