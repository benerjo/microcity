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
import { createLevels, roadLevel, sameLevel } from '../src/world/levels.js';
import { resolveAllPairs } from '../src/world/vehicle-contacts.js';
import { createVehicle } from '../src/entities/vehicle-physics.js';
import { createWaterMap } from '../src/world/water.js';
import { bboxOf } from '../src/osm/parser.js';
import { buildRoadGraph } from '../src/osm/roadgraph.js';
import { bridgeHeight, bridgeProfiles, BRIDGE_PROFILE } from '../src/world/bridge-profile.js';

const way = (points, props = {}) => ({ drivable: true, width: 8, layer: 0, bridge: false, tunnel: false, points: new Float32Array(points), ...props });

/** A road along x (ground) and an overpass along y: ramp (0) - bridge (1) - ramp (0). */
function overpass() {
  return [
    way([-150, 0, 150, 0]),
    way([0, -150, 0, -12]),
    way([0, -12, 0, 12], { layer: 1, bridge: true }),
    way([0, 12, 0, 150]),
  ];
}

/** Walk from (x0, y0) to (x1, y1) by 0.5 m steps; level changes as [from, to, coord]. */
function walk(levels, x0, y0, x1, y1, start = 0) {
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5);
  let lv = start;
  const changes = [];
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
    const next = levels.levelAt(x, y, lv, false, angle);
    if (next !== lv) changes.push([lv, next, x1 !== x0 ? x : y]);
    lv = next;
  }
  return changes;
}

/** Changes match [from, to, coord] within 1.5 m (the deck ends). */
function assertChanges(got, want, msg = '') {
  assertEqual(got.length, want.length, `${msg} ${JSON.stringify(got)}`);
  want.forEach(([a, b, at], i) => {
    assert(got[i][0] === a && got[i][1] === b && Math.abs(got[i][2] - at) <= 1.5, `${msg} ${JSON.stringify(got)}`);
  });
}

test('levels: way level from layer, bridge, tunnel', () => {
  assertEqual(roadLevel({ layer: 2 }), 2);
  assertEqual(roadLevel({ layer: 0, bridge: true }), 1);
  assertEqual(roadLevel({ tunnel: true }), -1);
  assertEqual(roadLevel({}), 0);
  assert(sameLevel({}, { level: 0 }) && !sameLevel({ level: 1 }, {}));
});

test('levels: over a ramp and a bridge up then down at the deck ends', () => {
  const levels = createLevels();
  levels.update(overpass());
  assertChanges(walk(levels, 0, -100, 0, 100), [[0, 1, -12], [1, 0, 12]]);
  assertChanges(walk(levels, 0, 100, 0, -100), [[0, 1, 12], [1, 0, -12]], 'the other way');
});

test('bridge profiles: a short bridge has a smooth ascent, flat section and descent in both directions', () => {
  const bridge = way([0, 0, 7, 0, 14, 0], { layer: 1, bridge: true, nodes: [1, 2, 3] });
  const profile = bridgeProfiles([bridge]).get(bridge);
  const height = (x) => bridgeHeight(profile, x);
  assertEqual(height(0), 0);
  assert(height(1) > 0 && height(2) > height(1) && height(2) < 1);
  assertEqual(height(5), 1);
  assertEqual(height(9), 1);
  assert(height(12) > height(13) && height(13) > 0);
  assertEqual(height(14), 0);
  assert(Math.abs(height(1) - height(13)) < 1e-6, 'same profile in reverse');
});

test('bridge profiles: split elevated ways remain level at their shared node', () => {
  const a = way([0, 0, 10, 0], { layer: 1, nodes: [1, 2] });
  const b = way([10, 0, 30, 0], { layer: 1, nodes: [2, 3] });
  const profiles = bridgeProfiles([a, b]);
  assertEqual(bridgeHeight(profiles.get(a), 10), 1);
  assertEqual(bridgeHeight(profiles.get(b), 0), 1);
  assertEqual(bridgeHeight(profiles.get(a), 0), 0);
  assertEqual(bridgeHeight(profiles.get(b), 20), 0);
});

test('bridge profiles: connected different layers meet at the lower deck height', () => {
  const low = way([0, 0, 10, 0], { layer: 1, nodes: [1, 2] });
  const high = way([10, 0, 30, 0], { layer: 2, nodes: [2, 3] });
  const profiles = bridgeProfiles([low, high]);
  assertEqual(bridgeHeight(profiles.get(low), 10), 1);
  assertEqual(2 * bridgeHeight(profiles.get(high), 0), 1);
  assertEqual(2 * bridgeHeight(profiles.get(high), 10), 2);
});

test('levels: continuous height follows the selected bridge, not the road underneath', () => {
  const roads = overpass();
  const levels = createLevels();
  levels.update(roads);
  const car = { x: 0, y: -11, angle: Math.PI / 2 };
  const at = (y) => { car.y = y; levels.assign([car]); return car.elevation; };
  const start = at(-11), middle = at(0), end = at(11);
  assert(start > 0 && start < middle && end > 0 && end < middle);
  assertEqual(middle, BRIDGE_PROFILE.heightM);
  car.angle = 0; car.level = 0; car.levelRoad = roads[0];
  assertEqual(at(0), 0, 'crossing traffic remains at ground height');
  assertEqual(car.level, 0);
  car.x = 100;
  assertEqual(at(100), 0, 'height is cleared away from a bridge');
});

test('levels: a private service bridge carries a car without becoming an AI route', () => {
  const approach = way([1.5, -12, 1.5, 5.7], { cls: 'service', drivable: false, nodes: [1, 2] });
  const bridge = way([1.5, 5.7, 5.3, 26], { cls: 'service', drivable: false, bridge: true, layer: 1, nodes: [2, 3] });
  const exit = way([5.3, 26, 7.9, 38], { cls: 'service', drivable: false, nodes: [3, 4] });
  const roads = [approach, bridge, exit];
  const levels = createLevels();
  levels.update(roads);
  const riverPoints = new Float32Array([-1, 16, 8, 16]);
  const water = createWaterMap();
  water.update([], [{ cls: 'waterway', width: 8, points: riverPoints, bbox: bboxOf(riverPoints) }],
    roads.map((r) => ({ ...r, bbox: bboxOf(r.points) })));
  const angle = Math.atan2(20.3, 3.8);
  for (let t = 0.3; t < 0.8; t += 0.1) {
    const x = 1.5 + 3.8 * t, y = 5.7 + 20.3 * t;
    const level = levels.levelAt(x, y, 0, false, angle);
    assertEqual(level, 1, 'car is on the bridge');
    assert(!water.contains(x, y, false, level), 'car is not recovered from water');
  }
  assertEqual(buildRoadGraph(roads).ids.length, 0, 'restricted roads stay out of the traffic graph');
  levels.update([...roads, way([-30, 16, 30, 16], { cls: 'residential' })]);
  assertEqual(levels.levelAt(3.4, 16, 0, false, 0), 0, 'a car on the crossing road stays below');
  levels.update([way([0, -10, 0, 10], { cls: 'footway', drivable: false, bridge: true, layer: 1 })]);
  assertEqual(levels.levelAt(0, 0, 0, false, Math.PI / 2), 0, 'footbridges do not lift cars');
});

test('water: a connected ground approach tolerates a river extending past the bridge end', () => {
  const bridge = way([0, 0, 10, 0], { layer: 1, bridge: true, nodes: [1, 2] });
  const exit = way([10, 0, 20, 0], { nodes: [2, 3] });
  const below = way([11, -10, 11, 10], { nodes: [4, 5] });
  const river = new Float32Array([11, -20, 11, 20]);
  const water = createWaterMap();
  water.update([], [{ cls: 'waterway', width: 12, points: river, bbox: bboxOf(river) }],
    [bridge, exit, below].map((r) => Object.assign(r, { bbox: bboxOf(r.points) })));
  assert(!water.contains(11, 0, false, 0, exit), 'connected exit is safe');
  assert(!water.contains(11, 5, true, 0, exit), 'the connected sidewalk is safe too');
  assert(water.contains(11, 0, false, 0, below), 'unconnected road below is not exempt');
  assert(water.contains(11, 0, false, 0), 'ground without a selected approach is not exempt');
  assert(water.contains(14, 0, false, 0, exit), 'the exemption ends near the shared node');
});

test('levels: the road below stays below, both ways', () => {
  const levels = createLevels();
  levels.update(overpass());
  assertChanges(walk(levels, -100, 0, 100, 0), []);
  assertChanges(walk(levels, 100, 0, -100, 0), []);
  // A car on the deck above the crossing stays on the deck.
  assertEqual(levels.levelAt(0, 0, 1, false, Math.PI / 2), 1);
  assertEqual(levels.levelAt(0, 0, 0, false, 0), 0);
});

test('levels: a flyover right above a parallel road: the car on the ramp climbs, the car below stays', () => {
  // Road below along y; the flyover's deck above it; its ramps come in at a slight angle.
  const below = way([0, -150, 0, 150], { nodes: [10, 11] });
  const rampIn = way([5, -80, 0, -12], { nodes: [1, 2] });
  const deck = way([0, -12, 0, 12], { layer: 1, bridge: true, nodes: [2, 3] });
  const rampOut = way([0, 12, 5, 80], { nodes: [3, 4] });
  const levels = createLevels();
  levels.update([below, rampIn, deck, rampOut]);
  const drive = (pts) => {
    const e = { x: pts[0][0], y: pts[0][1], angle: 0, level: 0 };
    const seen = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5);
      e.angle = Math.atan2(by - ay, bx - ax);
      for (let i = 0; i <= n; i++) {
        e.x = ax + ((bx - ax) * i) / n;
        e.y = ay + ((by - ay) * i) / n;
        levels.assign([e]);
        if (seen.at(-1) !== e.level) seen.push(e.level);
      }
    }
    return seen.join('');
  };
  assertEqual(drive([[5, -80], [0, -12], [0, 12], [5, 80]]), '010', 'up the ramp, over, down');
  assertEqual(drive([[0, -100], [0, 100]]), '0', 'the road below stays below');
});

test('levels: no raised way anywhere: everything on the ground, nothing indexed', () => {
  const levels = createLevels();
  levels.update([way([-50, 0, 50, 0])]);
  assertEqual(levels.levelAt(0, 0, 1), 0);
  const cars = [{ x: 0, y: 0, angle: 0, level: 3 }];
  levels.assign(cars);
  assertEqual(cars[0].level, 0);
});

test('levels: cars on different decks do not collide', () => {
  const car = (level, x) => Object.assign(createVehicle('compact', x, 0, 0), { level });
  const a = car(0, 0), b = car(1, 4);
  let hits = 0;
  resolveAllPairs([a, b], () => hits++);
  assertEqual(b.x, 4, 'not pushed apart');
  assertEqual(hits, 0);
  const c = car(0, 4);
  resolveAllPairs([a, c], () => hits++);
  assert(c.x - a.x > 4.2, `same deck: pushed apart (${a.x}, ${c.x})`);
});
