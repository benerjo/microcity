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
import { roofScale, idHash, ringArea, BUILDING_STYLE } from '../src/render/buildings.js';

test('buildings: roof scale is perspective from the camera height, clamped', () => {
  assertEqual(roofScale(0), 1);
  const H = BUILDING_STYLE.cameraHeight;
  const cap = BUILDING_STYLE.heightCap;
  assertClose(roofScale(10), H / (H - cap * Math.tanh(10 / cap)), 1e-9);
  assert(roofScale(10) > H / (H - 10) - 0.01, 'low buildings keep about their height');
  assert(roofScale(170) < H / (H - cap) + 1e-9, 'towers stay under the cap');
  assert(roofScale(30) > roofScale(10), 'taller leans more');
});

test('buildings: ring winding sign and stable id hash', () => {
  const cw = new Float32Array([0, 0, 10, 0, 10, 10, 0, 10, 0, 0]); // clockwise on screen (y down)
  assertEqual(ringArea(cw), 100);
  const ccw = new Float32Array([0, 0, 0, 10, 10, 10, 10, 0, 0, 0]);
  assertEqual(ringArea(ccw), -100);
  assertEqual(idHash('w123'), idHash('w123'));
  assert(idHash('w123') !== idHash('w124'), 'different ids differ');
});

test('vehicles: every vehicle type and paint draws without error, finite path', async () => {
  const { drawVehicle, CAR_PAINT } = await import('../src/render/sprites.js');
  const { VEHICLE_TUNING } = await import('../src/entities/vehicle-physics.js');
  const ctx = document.createElement('canvas').getContext('2d');
  for (const type of Object.keys(VEHICLE_TUNING)) {
    for (const color of [undefined, ...Object.keys(CAR_PAINT)]) {
      drawVehicle(ctx, { x: 10, y: 5, angle: 0.7 }, { type, color, tuning: VEHICLE_TUNING[type] }, { braking: true });
    }
  }
  assertEqual(ctx.getTransform().a, 1, 'transform restored');
  assertEqual(ctx.shadowBlur, 0, 'glow not left on');
});
