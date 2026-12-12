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
import { test, assert, assertEqual, assertClose } from './runner.js';
import {
  speedProfile, racingLine, projectOnRoute, routeDistance, offsetPointAt, signedTurnAt, driveTowards, pathLookPoint,
} from '../src/ai/driver.js';
import { createVehicle, stepVehicle } from '../src/entities/vehicle-physics.js';

/** Route through points (x, y pairs), 8 m wide. */
function routeOf(pts, loop = false) {
  const points = new Float32Array(pts.flat());
  const n = pts.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { points, cum, widths: new Float32Array(n).fill(8), length: cum[n - 1], loop };
}

// East 200 m, then a right turn (south on screen) 200 m.
const L = routeOf([[0, 0], [100, 0], [200, 0], [200, 100], [200, 200]]);

test('driver: turn sign is + for a right turn on screen', () => {
  assertClose(signedTurnAt(L, 2), Math.PI / 2, 1e-6);
  assertEqual(signedTurnAt(L, 1), 0);
});

test('driver: speed profile slows for the corner and brakes before it', () => {
  const v = speedProfile(L, { latAccel: 8, brake: 4, maxSpeed: 40 });
  assert(v[2] < 12, `corner ${v[2].toFixed(1)} m/s`);
  assert(v[1] > v[2] && v[1] < 40, 'braking zone before the corner');
  assertClose(v[1] ** 2, v[2] ** 2 + 2 * 4 * 100, 1e-2);
  assertEqual(v[0], 40);
});

test('driver: racing line cuts to the inside of the corner, within the road', () => {
  const line = racingLine(L);
  assert(line[2] > 1, 'apex on the right (inside) for a right turn');
  for (const o of line) assert(Math.abs(o) <= 4 - 1.4 + 1e-6, 'inside the road');
  assertEqual(line[0], 0, 'straight far from the corner');
});

test('driver: projection stays near the hint; loops wrap', () => {
  assertClose(projectOnRoute(L, 150, 3, 140), 150, 1e-6);
  assertClose(projectOnRoute(L, 203, 50, 240), 250, 1e-6);
  const loop = routeOf([[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]], true);
  const d = projectOnRoute(loop, 10, 0, 395); // just past the start, seen from the end
  assertClose(d, 410, 1e-6, 'continues past the length');
  assertClose(routeDistance(loop, d), 10, 1e-6);
  const p = offsetPointAt(loop, 50, 2, { x: 0, y: 0, dirX: 0, dirY: 0 });
  assertClose(p.y, 2, 1e-6, '+ offset = right of the driving direction (south when driving east)');
});

test('driver: pure pursuit takes a car around the corner', () => {
  const car = createVehicle('compact', 0, 0, 0);
  const v = speedProfile(L, { latAccel: 7, brake: 8, maxSpeed: 25 });
  let d = 0;
  const p = { x: 0, y: 0, dirX: 0, dirY: 0 };
  let maxOff = 0;
  for (let i = 0; i < 60 * 40 && d < L.length - 5; i++) {
    d = projectOnRoute(L, car.x, car.y, d);
    offsetPointAt(L, Math.min(L.length, d + 4 + 0.35 * car.speed), 0, p);
    const seg = d < 200 ? 1 : 3;
    driveTowards(car, p.x, p.y, Math.min(v[seg], Math.sqrt(v[2] ** 2 + 2 * 8 * Math.max(0, 200 - d))));
    stepVehicle(car, 1 / 60);
    const off = d < 200 ? Math.abs(car.y) : Math.abs(car.x - 200);
    maxOff = Math.max(maxOff, off);
  }
  assert(d >= L.length - 5, `reached the end (${d.toFixed(0)} m)`);
  assert(maxOff < 4, `stayed on the 8 m road (max ${maxOff.toFixed(1)} m off)`);
});

test('driver: pathLookPoint stays finite on repeated path points', () => {
  const out = { x: 0, y: 0 };
  const path = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }];
  pathLookPoint(path, 0, 0, 0, 0, out);
  assert(Number.isFinite(out.x) && Number.isFinite(out.y), 'zero lookahead on a repeated point');
  pathLookPoint(path, 0, 0, 0, 4, out);
  assertClose(out.x, 4, 1e-9);
  pathLookPoint([{ x: 3, y: 3 }], 0, 3, 3, 5, out);
  assertEqual(out.x, 3, 'one point, on it');
});
