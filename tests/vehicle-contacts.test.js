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
import { boxBoxPenetration, resolveCarPair, resolveAllPairs } from '../src/world/vehicle-contacts.js';
import { createVehicle } from '../src/entities/vehicle-physics.js';

test('vehicle contacts: box overlap, normal from a to b, depth', () => {
  const a = createVehicle('compact', 0, 0, 0);
  const b = createVehicle('compact', 4, 0, 0); // 4.3 long: 0.3 overlap
  const out = { nx: 0, ny: 0, depth: 0 };
  assert(boxBoxPenetration(a, b, out));
  assertClose(out.nx, 1, 1e-9);
  assertClose(out.depth, 0.3, 1e-6);
  b.x = 5;
  assert(!boxBoxPenetration(a, b, out), 'apart');
  b.x = 3; b.y = 1.5; b.angle = Math.PI / 2; // rotated, touching the side
  assert(boxBoxPenetration(a, b, out));
});

test('vehicle contacts: rear-end hit pushes apart and transfers speed, heavier wins', () => {
  const a = createVehicle('compact', 0, 0, 0);
  const b = createVehicle('compact', 4, 0, 0);
  a.vx = 10;
  const s = resolveCarPair(a, b);
  assertClose(s, 10, 1e-9);
  assert(b.vx > 5 && a.vx < 5, `momentum moved forward (a ${a.vx.toFixed(1)}, b ${b.vx.toFixed(1)})`);
  assertClose(a.vx + b.vx, 10, 1e-9, 'momentum kept (equal masses)');
  assert(b.x - a.x >= 4.3 - 1e-6, 'separated');

  const van = createVehicle('van', 0, 0, 0);
  const small = createVehicle('compact', 4.6, 0, 0);
  van.vx = 10;
  resolveCarPair(van, small);
  assert(van.vx > 10 - small.vx, 'heavier van loses less speed');

  const cars = [createVehicle('compact', 0, 0, 0), createVehicle('compact', 4, 0, 0), createVehicle('compact', 100, 0, 0)];
  cars[0].vx = 5;
  let hits = 0;
  resolveAllPairs(cars, () => hits++);
  assertEqual(hits, 1, 'one pair, one call');
});
