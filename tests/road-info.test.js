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
import { roadUnder, speedLimitOf, createRoadInfo, ROAD_INFO_CONFIG } from '../src/gameplay/road-info.js';

const road = (id, name, pts, extra = {}) => {
  const points = new Float32Array(pts);
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1);
  return {
    id, name, cls: 'residential', width: 8, drivable: true, oneway: 0, layer: 0, maxspeed: 0, points,
    bbox: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }, ...extra,
  };
};
// A west-east one-way street (y = 0) crossing a north-south street (x = 100).
const east = road('e', 'Makariou Avenue', [0, 0, 200, 0], { oneway: 1, maxspeed: 30 });
const north = road('n', 'Ledra Street', [100, -100, 100, 100], { cls: 'primary' });
const bridge = road('b', 'Flyover', [0, 2, 200, 2], { bridge: true });
const roads = [east, north];

test('road info: the road under a point, the better aligned one at a junction', () => {
  assertEqual(roadUnder(roads, 50, 1, 0).road, east);
  assertEqual(roadUnder(roads, 100, 50, Math.PI / 2).road, north);
  assertEqual(roadUnder(roads, 101, 1, 0).road, east, 'junction, heading east');
  assertEqual(roadUnder(roads, 101, 1, Math.PI / 2).road, north, 'junction, heading south');
  assertEqual(roadUnder(roads, 50, 30, 0), null, 'off road');
  assertEqual(roadUnder([east, bridge], 50, 1, 0, 1).road, bridge, 'on the bridge deck');
  assertEqual(roadUnder([east, bridge], 50, 1.5, 0, 0).road, east, 'under the bridge');
});

test('road info: tagged speed limit, else the usual one of the class', () => {
  assertEqual(speedLimitOf(east).limit, 30);
  assertEqual(speedLimitOf(east).known, true);
  assertEqual(speedLimitOf(north).limit, ROAD_INFO_CONFIG.defaultLimits.primary);
  assertEqual(speedLimitOf(north).known, false);
});

test('road info: wrong way on a one-way street, after a short hold', () => {
  const ri = createRoadInfo();
  const car = { x: 50, y: 0, angle: Math.PI, vx: -10, vy: 0, speed: 10, level: 0 };
  let info = ri.update(roads, car, 1 / 60);
  assertEqual(info.name, 'Makariou Avenue');
  assertEqual(info.limit, 30);
  assertEqual(info.wrongWay, false, 'not at once');
  for (let i = 0; i < 60; i++) info = ri.update(roads, car, 1 / 60);
  assert(info.wrongWay, 'after a second against the flow');
  car.vx = 10;
  car.angle = 0;
  for (let i = 0; i < 20; i++) info = ri.update(roads, car, 1 / 60);
  assertEqual(info.wrongWay, false, 'turned around');
  // Two-way street: never wrong way.
  Object.assign(car, { x: 100, y: 50, angle: -Math.PI / 2, vx: 0, vy: -10 });
  for (let i = 0; i < 60; i++) info = ri.update(roads, car, 1 / 60);
  assertEqual(info.name, 'Ledra Street');
  assertEqual(info.wrongWay, false);
});
