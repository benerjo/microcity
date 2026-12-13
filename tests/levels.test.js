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
