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
import { test, assertEqual, assertClose } from './runner.js';
import { offsetPolyline } from '../src/core/geometry.js';

test('geometry: offsetPolyline on a straight line', () => {
  // Going east, "right" on screen (y down) is south: +y.
  const o = offsetPolyline([0, 0, 10, 0], 2);
  assertEqual(Array.from(o).join(), '0,2,10,2');
});

test('geometry: offsetPolyline keeps the distance at a right-angle corner (miter)', () => {
  const o = offsetPolyline([0, 0, 10, 0, 10, 10], -1); // left side = outside of the turn
  assertClose(o[2], 11, 1e-5);
  assertClose(o[3], -1, 1e-5);
  assertClose(o[4], 11, 1e-5);
  assertClose(o[5], 10, 1e-5);
});

test('geometry: offsetPolyline limits the miter on hairpins', () => {
  const o = offsetPolyline([0, 0, 10, 0, 0, 0.01], 1, 3);
  const d = Math.hypot(o[2] - 10, o[3]);
  assertClose(d, 3, 1e-3);
});
