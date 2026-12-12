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
import { test, assert, assertEqual } from './runner.js';
import { surfaceAt, surfaceName, createSurfaceTracker, SURFACES } from '../src/world/surface.js';
import { classify } from '../src/osm/classify.js';
import { createVehicle, stepVehicle } from '../src/entities/vehicle-physics.js';

const road = (cls, surface, y, width = 8) => ({
  cls, surface, width, layer: 0, points: new Float32Array([-100, y, 100, y]),
  bbox: { minX: -100, minY: y, maxX: 100, maxY: y },
});
const square = (cls, surface, half) => ({
  cls, surface, rings: [new Float32Array([-half, -half, half, -half, half, half, -half, half, -half, -half])],
  bbox: { minX: -half, minY: -half, maxX: half, maxY: half },
});

test('surface: OSM values and aliases', () => {
  assertEqual(surfaceName('asphalt'), 'asphalt');
  assertEqual(surfaceName('Gravel'), 'gravel');
  assertEqual(surfaceName('earth'), 'dirt');
  assertEqual(surfaceName('concrete:plates'), 'concrete');
  assertEqual(surfaceName('nonsense'), '');
  assertEqual(classify({ highway: 'track', surface: 'gravel' }, 'way').surface, 'gravel');
  assertEqual(classify({ natural: 'beach' }, 'way').cls, 'sand');
});

test('surface: road under the car, else the smallest ground area, else bare ground', () => {
  const world = {
    roads: [road('residential', '', 0), road('track', '', 30), road('tertiary', 'sett', 60), road('residential', '', 200)],
    areas: [square('landuse', '', 500), square('grass', '', 120), square('sand', '', 5)],
  };
  assertEqual(surfaceAt(world, 0, 2), 'asphalt', 'untagged street');
  assertEqual(surfaceAt(world, 0, 31), 'unpaved', 'untagged track');
  assertEqual(surfaceAt(world, 0, 60), 'sett');
  assertEqual(surfaceAt(world, 0, 90), 'grass', 'park inside the town');
  assertEqual(surfaceAt(world, 0, 400), 'paved', 'town ground');
  assertEqual(surfaceAt(world, 0, 206), 'paving_stones', 'sidewalk next to a town street');
  assertEqual(surfaceAt(world, 0, 900), 'ground', 'nowhere');
  assertEqual(surfaceAt({ roads: [], areas: world.areas }, 1, 1), 'sand', 'smallest area wins');
});

test('surface: sand slows the car and lets it slide', () => {
  const run = (name) => {
    const car = createVehicle('compact', 0, 0, 0);
    car.surface = SURFACES[name];
    car.controls.throttle = 1;
    for (let i = 0; i < 180; i++) stepVehicle(car, 1 / 60);
    return car.speed;
  };
  assert(run('sand') < run('asphalt') * 0.7, 'less speed on sand after 3 s');
  const t = createSurfaceTracker();
  const car = { x: 0, y: 0, level: 0 };
  const world = { roads: [], areas: [square('sand', '', 50)] };
  for (let i = 0; i < 60; i++) t.update(world, car, 1 / 60);
  assertEqual(t.factors.name, 'sand');
  assert(Math.abs(t.factors.grip - SURFACES.sand.grip) < 0.05, 'eased to sand grip');
});
