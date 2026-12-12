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
import { streetLayout, nodeIndex, signalColour } from '../src/world/street-layout.js';
import { createProps } from '../src/world/props.js';
import { classify } from '../src/osm/classify.js';

/** A road through the given [nodeId, x, y] vertices. */
function road(cls, width, verts, extra = {}) {
  const points = new Float32Array(verts.flatMap(([, x, y]) => [x, y]));
  const xs = verts.map((v) => v[1]), ys = verts.map((v) => v[2]);
  return {
    id: `w${cls}${verts[0][0]}`, cls, width, drivable: true, oneway: 0, layer: 0, tunnel: false,
    bridge: false, sidewalk: true, lit: false, nodes: verts.map((v) => v[0]), points,
    bbox: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) },
    ...extra,
  };
}
// Primary along x (10 m wide); a residential street (6 m) arriving from the south at node 3.
const major = road('primary', 10, [[10, -80, 0], [3, 0, 0], [11, 80, 0]]);
const minor = road('residential', 6, [[1, 0, 90], [2, 0, 40], [3, 0, 0]]);
const point = (id, cls, x, y, extra = {}) => ({ id: `n${id}`, cls, x, y, direction: '', ...extra });

test('street layout: junction arms', () => {
  const index = nodeIndex([major, minor]);
  assertEqual(index.get(3).arms, 3);
  assertEqual(index.get(2).arms, 2);
});

test('street layout: a stop sign on the left kerb of the minor approach, line and STOP', () => {
  const l = streetLayout([point(3, 'stop', 0, 0)], [major, minor]);
  assertEqual(l.furniture.length, 1);
  const s = l.furniture[0];
  assertEqual(s.cls, 'stop_sign');
  // Driving north, the driver's left is west; the line stands clear of the main road.
  assert(Math.abs(s.x + 3.9) < 0.01 && Math.abs(s.y - 6.5) < 0.01, `sign at ${s.x}, ${s.y}`);
  assertEqual(l.lines[0].kind, 'stop');
  assert(l.lines[0].from < -2.5 && l.lines[0].to <= 0, 'across the left lane only');
  assertEqual(l.texts[0].text, 'STOP');
  assert(l.texts[0].y > 6.5 && l.texts[0].x < 0, 'painted before the line, in the lane');
});

test('street layout: traffic lights on every approach of a junction', () => {
  const through = road('residential', 6, [[1, 0, 90], [3, 0, 0], [4, 0, -90]]);
  const l = streetLayout([point(3, 'traffic_signals', 0, 0)], [major, through]);
  const signals = l.furniture.filter((f) => f.cls === 'signal');
  assertEqual(signals.length, 4);
  assertEqual(l.lines.length, 4);
  const axes = new Set(signals.map((f) => f.axis));
  assert(axes.has(0) && axes.has(1), 'two axes');
  const a = signals.find((f) => f.axis === 0), b = signals.find((f) => f.axis === 1);
  for (const t of [1, 8, 20, 27]) {
    assert(!(signalColour(a, t) === 'green' && signalColour(b, t) === 'green'), `never both green at ${t}`);
  }
});

test('street layout: zebra with beacons, kerb lines broken there and at junctions', () => {
  const l = streetLayout([point(2, 'crossing', 0, 40, { crossing: 'zebra' })], [major, minor]);
  assertEqual(l.zebras.length, 1);
  assertEqual(l.furniture.filter((f) => f.cls === 'beacon').length, 2);
  // Primary: double yellow on both sides, split by the junction (2 pieces x 4 lines).
  const yellowOnMajor = l.kerbs.filter((k) => Math.abs(k.points[1]) < 6);
  assertEqual(yellowOnMajor.length, 8);
  for (const k of l.kerbs) {
    for (let i = 0; i < k.points.length; i += 2) {
      assert(Math.hypot(k.points[i], k.points[i + 1] - 40) > 2.5 || Math.abs(k.points[i + 1]) < 6, 'no kerb line on the zebra');
    }
  }
});

test('street layout: lamps along lit roads, away from junctions', () => {
  const lit = road('tertiary', 7, [[20, -200, 50], [21, 200, 50]], { lit: true });
  const l = streetLayout([], [lit]);
  const lamps = l.furniture.filter((f) => f.cls === 'lamp');
  assert(lamps.length >= 10 && lamps.length <= 13, `${lamps.length} lamps on 400 m`);
  for (const f of lamps) assert(Math.abs(Math.abs(f.y - 50) - 4.4) < 0.01, 'at the kerb');
});

test('street layout: classify street nodes and lit roads', () => {
  assertEqual(classify({ highway: 'crossing', crossing: 'uncontrolled' }, 'node').crossing, 'zebra');
  assertEqual(classify({ highway: 'crossing', crossing: 'traffic_signals' }, 'node').crossing, 'signals');
  assertEqual(classify({ highway: 'traffic_signals' }, 'node').cls, 'traffic_signals');
  assertEqual(classify({ highway: 'street_lamp' }, 'node').cls, 'street_lamp');
  assertEqual(classify({ highway: 'residential', lit: 'yes' }, 'way').lit, true);
});

test('street layout: furniture never moves, whatever the speed', () => {
  const props = createProps();
  const l = streetLayout([point(3, 'stop', 0, 0)], [major, minor]);
  props.sync([], [], l.furniture);
  const s = props.list[0];
  const car = {
    x: s.x - 4, y: s.y, angle: 0, vx: 40, vy: 0, yawRate: 0, halfLength: 2.1, halfWidth: 0.9, level: 0, z: 0,
    tuning: { length: 4.2, width: 1.8 },
  };
  let impact = 0;
  for (let t = 0; t < 0.3; t += 1 / 60) { car.x += car.vx / 60; impact = Math.max(impact, props.step(1 / 60, [car], null, car)); }
  assert(!s.loose && s.x === s.homeX, 'still standing');
  assert(car.vx < 0 && impact > 30, `bounced: ${car.vx}, impact ${impact}`);
});
