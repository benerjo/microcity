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
import { bboxOf } from '../src/osm/parser.js';
import { createWaterMap, waterRecovery } from '../src/world/water.js';
import { createPedestrians, PEDESTRIAN_CONFIG } from '../src/ai/pedestrians.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { createRng } from '../src/core/rng.js';

const ring = (a, b, c, d) => new Float32Array([a, b, c, b, c, d, a, d, a, b]);
const road = (points, extra = {}) => {
  const p = new Float32Array(points);
  return { id: 'road', cls: 'footway', nodes: [1, 2], points: p, bbox: bboxOf(p), width: 4, drivable: false, layer: 0, ...extra };
};

test('water: polygons, holes, waterways and mapped bridges', () => {
  const outer = ring(0, 0, 40, 40), hole = ring(15, 15, 25, 25);
  const lake = { cls: 'water', rings: [outer, hole], bbox: bboxOf(outer) };
  const river = road([50, 0, 50, 40], { cls: 'waterway', width: 4 });
  const bridge = road([-10, 10, 60, 10], { bridge: true, drivable: true, width: 6 });
  const water = createWaterMap();
  water.update([lake], [river], [bridge]);
  assert(water.contains(5, 5), 'lake');
  assert(!water.contains(20, 20), 'island');
  assert(water.contains(50, 20), 'waterway');
  assert(!water.contains(5, 10) && !water.contains(50, 10), 'bridge');
  assert(water.contains(5, 10, false, 0), 'ground-level car below the bridge is in water');
  assert(!water.contains(5, 10, false, 1), 'car on the bridge is safe');
  assert(!water.contains(5, 14, true), 'bridge sidewalk');
  assert(water.contains(5, 14, false), 'off the carriageway');
});

test('water: a road sharing a stream node crosses only that stream near the node', () => {
  const water = createWaterMap();
  const track = road([0, -20, 0, 0, 0, 20], { cls: 'track', drivable: true, width: 3.5, nodes: [1, 2, 3] });
  const stream = road([-20, 0, 0, 0, 20, 0], { cls: 'waterway', width: 2, nodes: [4, 2, 5] });
  const other = road([-20, 8, 20, 8], { cls: 'waterway', width: 2, nodes: [6, 7] });
  const roads = [track];
  water.update([], [], roads);
  water.update([], [stream, other], roads);
  assert(!water.contains(0, 0, false, 0), 'shared OSM node is passable');
  assert(water.contains(5, 0, false, 0), 'water remains off the road');
  assert(water.contains(0, 8, false, 0), 'unconnected stream still blocks the road');
  assert(water.contains(0, 0, false, 1), 'crossing does not lift a different level');
  water.update([], [stream, { ...stream, nodes: [4, 9, 5] }], roads);
  assert(water.contains(0, 0, false, 0), 'a second unconnected stream remains water');
  water.update([], [{ ...stream, nodes: [4, 9, 5] }], roads);
  assert(water.contains(0, 0, false, 0), 'geometric crossing without a shared node stays water');
});

test('water: recovery finds the nearest clear dry road, including another point on the same way', () => {
  const outer = ring(-5, -20, 5, 20);
  const water = createWaterMap();
  const street = road([-30, 0, 30, 0], { drivable: true });
  water.update([{ cls: 'water', rings: [outer], bbox: bboxOf(outer) }], [], [street]);
  const spot = waterRecovery([street], 0, 0, (x, y) => !water.contains(x, y) && x >= 0);
  assert(spot && spot.x >= 5 && spot.x <= 10, 'safe and close to the bank');
  assertEqual(waterRecovery([street], 0, 0, () => false), null, 'no unsafe fallback');
  const dry = { x: 12, y: 3, angle: 1 };
  assertEqual(waterRecovery([], 0, 0, () => true, dry), dry, 'return to recently visited dry ground if roads are unavailable');
  assertEqual(waterRecovery([], 0, 0, () => false, dry), null, 'never return to obstructed dry ground');
  assert(waterRecovery([street], 0, 0, () => true, dry) !== dry, 'prefer a clear road to the fallback');
});

test('water: pedestrians stop at the edge but can walk on a bridge', () => {
  const outer = ring(0, -10, 20, 10);
  const lake = { cls: 'water', rings: [outer], bbox: bboxOf(outer) };
  const walk = road([-10, 0, 30, 0]);
  const water = createWaterMap();
  water.update([lake], [], [walk]);
  const peds = createPedestrians({ rng: createRng(3), config: { ...PEDESTRIAN_CONFIG, maxPeds: 0 } });
  const grid = createSegmentGrid(), player = { x: -10, y: -10 };
  const roads = [walk];
  peds.step(0.01, { roads, grid, player, cars: [], water });
  const ped = { x: -1, y: 0, prevX: -1, prevY: 0, angle: 0, vx: 0, vy: 0, speed: 0, state: 'walk', t: 0, phase: 0,
    walk: 1.5, path: [{ x: -10, y: 0 }, { x: 30, y: 0, node: 1, from: 0 }], i: 1, side: 1, onRoad: false, halfLength: 0.3, halfWidth: 0.3 };
  peds.peds.push(ped);
  for (let i = 0; i < 240; i++) peds.step(1 / 60, { roads, grid, player, cars: [], water });
  assert(!water.contains(ped.x, ped.y, true), 'never entered water');
  assert(peds.peds.includes(ped), 'replans rather than disappearing at the water');
  water.update([lake], [], [{ ...walk, bridge: true }]);
  ped.x = -1; ped.y = 0; ped.i = 1; ped.blocked = 0;
  ped.path = [{ x: -10, y: 0 }, { x: 30, y: 0, node: 1, from: 0 }];
  ped.level = 1;
  for (let i = 0; i < 120; i++) peds.step(1 / 60, { roads, grid, player, cars: [], water });
  assert(ped.x > 1, 'walks onto a bridge');
});

test('water: a pedestrian below a bridge is not treated as walking on it', () => {
  const outer = ring(0, -10, 20, 10);
  const bridge = road([-10, 0, 30, 0], { bridge: true });
  const water = createWaterMap();
  water.update([{ cls: 'water', rings: [outer], bbox: bboxOf(outer) }], [], [bridge]);
  const peds = createPedestrians({ rng: createRng(7), config: { ...PEDESTRIAN_CONFIG, maxPeds: 0 } });
  const grid = createSegmentGrid(), player = { x: -10, y: -10 };
  peds.step(0.01, { roads: [bridge], grid, player, cars: [], water });
  peds.peds.push({ x: 5, y: 0, level: 0, state: 'watch' });
  peds.step(0.01, { roads: [bridge], grid, player, cars: [], water });
  assertEqual(peds.peds.length, 0, 'ground-level pedestrian is in the water');
});
