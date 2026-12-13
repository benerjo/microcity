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
import { test, assertClose, assertEqual } from './runner.js';
import { createProjection, METERS_PER_DEGREE, formatGeo } from '../src/geo/projection.js';

test('projection: origin maps to (0, 0)', () => {
  const p = createProjection({ lat: 48.8584, lon: 2.2945 });
  const { x, y } = p.toWorld(48.8584, 2.2945);
  assertClose(x, 0);
  assertClose(y, 0);
});

test('projection: north is negative y', () => {
  const p = createProjection({ lat: 0, lon: 0 });
  const { y } = p.toWorld(0.001, 0);
  assertClose(y, -0.001 * METERS_PER_DEGREE, 1e-6);
});

test('projection: east distance shrinks with cos(lat)', () => {
  const p = createProjection({ lat: 60, lon: 10 });
  const { x } = p.toWorld(60, 10.001);
  assertClose(x, 0.001 * METERS_PER_DEGREE * 0.5, 1e-6);
});

test('projection: toGeo is the inverse of toWorld', () => {
  const p = createProjection({ lat: 45.764, lon: 4.8357 });
  const w = p.toWorld(45.77, 4.84);
  const g = p.toGeo(w.x, w.y);
  assertClose(g.lat, 45.77, 1e-9);
  assertClose(g.lon, 4.84, 1e-9);
});

test('projection: GPS position written with hemispheres, 5 decimals', () => {
  assertEqual(formatGeo(34.707123, 33.090849), '34.70712° N, 33.09085° E');
  assertEqual(formatGeo(-22.9, -43.2), '22.90000° S, 43.20000° W');
});
