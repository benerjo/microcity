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
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { boxSegmentPenetration, boxHitsGrid, resolveVehicleCollisions } from '../src/world/collision.js';
import { createVehicle, stepVehicle } from '../src/entities/vehicle-physics.js';
import { createWorld } from '../src/world/world.js';
import { pointInRing } from '../src/osm/parser.js';
import { findRoadSpawn } from '../src/world/spawn.js';
import { createProjection } from '../src/geo/projection.js';
import { parseOsm } from '../src/osm/parser.js';

const DT = 1 / 60;
const square = (x0, y0, s) => new Float32Array([x0, y0, x0 + s, y0, x0 + s, y0 + s, x0, y0 + s, x0, y0]);

test('grid: query finds segments once, removeOwner removes them', () => {
  const g = createSegmentGrid(10);
  g.addSegment('a', 0, 0, 35, 0); // spans 4 cells
  g.addSegment('b', 100, 100, 101, 101);
  assertEqual(g.query(-1, -1, 40, 1).length, 1, 'deduplicated across cells');
  assertEqual(g.query(90, 90, 110, 110).length, 1);
  assertEqual(g.query(200, 200, 210, 210).length, 0);
  g.removeOwner('a');
  assertEqual(g.query(-1, -1, 40, 1).length, 0);
  assertEqual(g.size, 1);
  g.addSegment('c', 0, 0, 5, 0); // reuses the freed slot
  assertEqual(g.query(-1, -1, 6, 1).length, 1);
});

test('collision: box vs segment penetration and normal', () => {
  const out = { nx: 0, ny: 0, depth: 0 };
  // Box 4 x 2 centred at origin, wall along y = 0.8 (inside the box's half width 1).
  assert(boxSegmentPenetration(0, 0, 1, 0, 2, 1, -5, 0.8, 5, 0.8, out), 'overlap');
  assertClose(out.depth, 0.2, 1e-9);
  assertClose(out.ny, -1, 1e-9, 'pushed north, away from the wall');
  assert(!boxSegmentPenetration(0, 0, 1, 0, 2, 1, -5, 1.2, 5, 1.2, out), 'apart');
  // Rotated 45°: corner reaches sqrt(2)*... the wall at x = 2.0 is hit by the corner.
  const c = Math.SQRT1_2;
  assert(boxSegmentPenetration(0, 0, c, c, 2, 1, 2, -5, 2, 5, out), 'rotated corner hits');
  assert(out.nx < 0, 'pushed west');
});

test('collision: boxHitsGrid', () => {
  const g = createSegmentGrid();
  g.addPolyline('b', square(10, -5, 10));
  assert(!boxHitsGrid(g, 0, 0, 0, 2, 1), 'clear');
  assert(boxHitsGrid(g, 9, 0, 0, 2, 1), 'front touches the building');
});

test('collision: car hitting a wall head-on stops at the wall and bounces a little', () => {
  const g = createSegmentGrid();
  g.addSegment('w', 30, -50, 30, 50);
  const car = createVehicle('compact', 0, 0, 0);
  car.vx = 20;
  let impact = 0;
  for (let i = 0; i < 120; i++) {
    stepVehicle(car, DT);
    impact = Math.max(impact, resolveVehicleCollisions(car, g));
  }
  assert(impact > 15, `impact ${impact.toFixed(1)}`);
  assert(car.x + car.halfLength <= 30 + 1e-3, `front at ${(car.x + car.halfLength).toFixed(3)}`);
  assert(car.vx <= 0, 'not moving into the wall');
});

test('collision: glancing hit slides along the wall and adds spin', () => {
  const g = createSegmentGrid();
  g.addSegment('w', -50, 3, 200, 3);
  const car = createVehicle('compact', 0, 0, 0.35);
  car.vx = Math.cos(0.35) * 20;
  car.vy = Math.sin(0.35) * 20;
  let spun = false;
  for (let i = 0; i < 60; i++) {
    stepVehicle(car, DT);
    if (resolveVehicleCollisions(car, g) > 0) spun ||= Math.abs(car.yawRate) > 0.1;
  }
  assert(car.x > 10, 'kept moving along the wall');
  assert(car.y < 3, 'stayed on the open side');
  assert(spun, 'impact rotated the car');
});

function carInsideAny(car, rings) {
  const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
  for (let k = 0; k < 5; k++) {
    const sl = [1, 1, -1, -1, 0][k], sw = [1, -1, 1, -1, 0][k];
    const px = car.x + cos * car.halfLength * sl - sin * car.halfWidth * sw;
    const py = car.y + sin * car.halfLength * sl + cos * car.halfWidth * sw;
    if (rings.some((r) => pointInRing(px, py, r))) return true;
  }
  return false;
}

test('collision: full throttle into a building never ends inside it', () => {
  const world = createWorld();
  const ring = square(20, -10, 20);
  world.addChunk('k', { areas: [], roads: [], lines: [], points: [],
    buildings: [{ id: 'w1', height: 10, layer: 0, rings: [ring], bbox: { minX: 20, minY: -10, maxX: 40, maxY: 10 } }] });
  for (const [angle, steer] of [[0, 0], [0.2, 1], [-0.3, -1], [0, 0.5]]) {
    const car = createVehicle('compact', 0, 0, angle);
    Object.assign(car.controls, { throttle: 1, steer, handbrake: steer === 1 });
    for (let i = 0; i < 60 * 6; i++) {
      stepVehicle(car, DT);
      resolveVehicleCollisions(car, world.obstacles);
      assert(!carInsideAny(car, [ring]), `angle ${angle} steer ${steer}: inside at step ${i}`);
    }
  }
});

test('world: building outlines become obstacles and go away with their chunk', () => {
  const world = createWorld();
  const b = { id: 'w1', height: 10, layer: 0, rings: [square(0, 0, 10)], bbox: { minX: 0, minY: 0, maxX: 10, maxY: 10 } };
  const chunk = { areas: [], roads: [], lines: [], points: [], buildings: [b] };
  world.addChunk('a', chunk);
  world.addChunk('b', chunk);
  assertEqual(world.obstacles.size, 4, 'shared building added once');
  world.removeChunk('a');
  assertEqual(world.obstacles.size, 4, 'still referenced by chunk b');
  world.removeChunk('b');
  assertEqual(world.obstacles.size, 0);
});

test('spawn: picks the nearest free drivable road, aligned with it', () => {
  const roads = [
    { drivable: false, tunnel: false, layer: 0, oneway: 0, points: new Float32Array([0, 1, 10, 1]) },
    { drivable: true, tunnel: true, layer: -1, oneway: 0, points: new Float32Array([0, 2, 10, 2]) },
    { drivable: true, tunnel: false, layer: 0, oneway: -1, points: new Float32Array([0, 20, 100, 20]) },
    { drivable: true, tunnel: false, layer: 0, oneway: 0, points: new Float32Array([0, 10, 0, 100]) },
  ];
  const s = findRoadSpawn(roads, 5, 0, () => true);
  assertClose(s.y, 10, 1e-6, 'nearest drivable non-tunnel road');
  assertClose(s.angle, Math.PI / 2, 1e-6);
  const s2 = findRoadSpawn(roads, 5, 0, (x, y) => y > 15);
  assertClose(s2.angle, Math.PI, 1e-6, 'oneway=-1 faces backwards');
  assertEqual(findRoadSpawn([], 0, 0, () => true), null);
});

test('spawn: debug travel can select private vehicle roads but not footways', () => {
  const footway = { cls: 'footway', drivable: false, layer: 0, points: new Float32Array([0, 0, 10, 0]) };
  const bridge = { cls: 'service', drivable: false, bridge: true, layer: 1, points: new Float32Array([0, 1, 10, 1]) };
  const street = { cls: 'residential', drivable: true, layer: 0, points: new Float32Array([0, 10, 10, 10]) };
  const roads = [footway, bridge, street];
  assertEqual(findRoadSpawn(roads, 5, 0, () => true).road, street, 'ordinary spawn skips private roads');
  assertEqual(findRoadSpawn(roads, 5, 0, () => true, { includeRestricted: true }).road, bridge, 'debug selects the bridge');
});

test('spawn: Paris fixture gives a free spot near the origin', async () => {
  const fx = await (await fetch('fixtures/paris-small.json')).json();
  const proj = createProjection(fx.center);
  const world = createWorld();
  for (const [key, raw] of Object.entries(fx.chunks)) world.addChunk(key, parseOsm(raw, proj));
  const car = createVehicle('compact', 0, 0, 0);
  const s = findRoadSpawn(world.list('roads'), 0, 0,
    (x, y, a) => !boxHitsGrid(world.obstacles, x, y, a, car.halfLength, car.halfWidth));
  assert(s, 'found');
  assert(Math.hypot(s.x, s.y) < 100, `distance ${Math.hypot(s.x, s.y).toFixed(0)} m`);
});

test('collision: IMPACT holds the corner that hit and the wall normal', async () => {
  const { IMPACT } = await import('../src/world/collision.js');
  const { createSegmentGrid } = await import('../src/world/spatial-hash.js');
  const { createVehicle } = await import('../src/entities/vehicle-physics.js');
  const grid = createSegmentGrid();
  grid.addSegment('wall', 3, -10, 3, 10); // wall east of the car
  const car = createVehicle('compact', 1, 0, 0);
  car.vx = 10;
  const impact = resolveVehicleCollisions(car, grid);
  assert(impact > 5, `impact ${impact}`);
  assert(Math.abs(IMPACT.x - 3) < 0.1, `at the wall: ${IMPACT.x}`);
  assertClose(IMPACT.nx, -1, 1e-6);
});
