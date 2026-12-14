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
import { carve, solidKind, opens, OBSTACLE_CONFIG } from '../src/world/obstacles.js';
import { createWorld } from '../src/world/world.js';
import { bboxOf } from '../src/osm/parser.js';
import { boxHitsGrid } from '../src/world/collision.js';

const road = (pts, extra = {}) => {
  const points = new Float32Array(pts);
  return { id: extra.id || 'w1', cls: 'residential', width: 6, drivable: true, bridge: false, tunnel: false, passage: false, layer: 0, points, bbox: bboxOf(points), ...extra };
};
const empty = () => ({ roads: [], buildings: [], areas: [], lines: [], points: [] });
const square = (x0, y0, s) => new Float32Array([x0, y0, x0 + s, y0, x0 + s, y0 + s, x0, y0 + s, x0, y0]);

test('obstacles: carve leaves an uncrossed line untouched', () => {
  const line = new Float32Array([0, 0, 100, 0]);
  const out = carve(line, [road([0, 50, 100, 50])], bboxOf(line));
  assertEqual(out.length, 1);
  assert(out[0] === line, 'same array, no copy');
});

test('obstacles: a perpendicular road cuts a gap of road width + margins', () => {
  const line = new Float32Array([0, 0, 100, 0]);
  const out = carve(line, [road([50, -10, 50, 10])], bboxOf(line));
  assertEqual(out.length, 2);
  const half = 3 + OBSTACLE_CONFIG.gapMarginM;
  assertClose(out[0][2], 50 - half, 1e-4);
  assertClose(out[1][0], 50 + half, 1e-4);
  assertClose(out[1][2], 100, 1e-4);
});

test('obstacles: oblique crossing gaps are wider but capped', () => {
  const line = new Float32Array([0, 0, 200, 0]);
  const out = carve(line, [road([90, -1, 110, 1])], bboxOf(line));
  const gap = out[1][0] - out[0][2];
  assertClose(gap, OBSTACLE_CONFIG.maxGapM, 1e-3);
});

test('obstacles: a ring crossed twice keeps two pieces, joined across its start', () => {
  const ring = square(0, 0, 20); // start corner (0, 0)
  const out = carve(ring, [road([10, -10, 10, 30])], bboxOf(ring));
  assertEqual(out.length, 2, 'two walls left');
  // The left wall piece runs through the start vertex without a split there.
  const left = out.find((p) => Array.from(p).some((v, i) => i % 2 === 0 && v === 0));
  const xs = Array.from(left).filter((_, i) => i % 2 === 0);
  assert(xs.includes(0) && Math.min(...xs) === 0 && left.length >= 8, 'continuous piece');
});

test('obstacles: solid kinds and which roads open them', () => {
  assertEqual(solidKind('buildings', { layer: 0 }), 'building');
  assertEqual(solidKind('buildings', { layer: -1 }), null);
  assertEqual(solidKind('areas', { cls: 'water' }), null, 'inland water is not solid');
  assertEqual(solidKind('lines', { cls: 'coastline' }), 'water', 'coastline remains solid');
  assertEqual(solidKind('areas', { cls: 'park' }), null);
  assertEqual(solidKind('lines', { cls: 'barrier', solid: true }), 'barrier');
  assertEqual(solidKind('lines', { cls: 'waterway' }), null);
  assert(opens('water', road([], { bridge: true })), 'bridge opens water');
  assert(!opens('water', road([])), 'plain road does not');
  assert(opens('building', road([], { passage: true })), 'passage opens building');
  assert(!opens('building', road([], { tunnel: true, layer: -1 })), 'underground ramp does not');
  assert(opens('barrier', road([])) && !opens('barrier', road([], { drivable: false })), 'drivable road opens barrier');
});

test('obstacles: world opens a barrier when the crossing road arrives in a later chunk', () => {
  const w = createWorld();
  const wall = { id: 'w9', cls: 'barrier', kind: 'wall', width: 0.3, solid: true, points: new Float32Array([0, 0, 100, 0]) };
  wall.bbox = bboxOf(wall.points);
  const a = empty(); a.lines.push(wall);
  w.addChunk('a', a);
  // A 2 x 2 m box centered on (x, 0).
  const hits = (x) => boxHitsGrid(w.obstacles, x, 0, 0, 1, 1);
  assert(hits(50), 'solid before the road is known');
  const b = empty(); b.roads.push(road([50, -10, 50, 10]));
  w.addChunk('b', b);
  assertEqual(hits(50), false, 'opening after the road arrives');
  assert(hits(15), 'rest of the wall still solid');
  const water = { id: 'r5', cls: 'water', layer: 0, rings: [square(200, 0, 50)] };
  water.bbox = bboxOf(water.rings[0]);
  const c = empty(); c.areas.push(water);
  w.addChunk('c', c);
  assertEqual(boxHitsGrid(w.obstacles, 200, 25, 0, 1, 1), false, 'inland water edge is not solid');
  w.removeChunk('c');
  assertEqual(boxHitsGrid(w.obstacles, 200, 25, 0, 1, 1), false, 'removed with its chunk');
});

test('obstacles: a road ending just before an edge still opens it (bridge on a bank)', () => {
  const edge = new Float32Array([0, -50, 0, 50]);
  const bridge = road([1, 0, 100, 0], { bridge: true }); // stops 1 m short of the edge
  assertEqual(carve(edge, [bridge], bboxOf(edge)).length, 2);
  const far = road([10, 0, 100, 0], { bridge: true });
  assertEqual(carve(edge, [far], bboxOf(edge)).length, 1, 'but not one 10 m away');
});

test('obstacles: buildings open for roads at another layer, never for tunnels', () => {
  assert(opens('building', road([], { layer: 1, bridge: true }), { layer: 0 }), 'bridge over a low building');
  assert(opens('building', road([], { layer: 1 }), { layer: 3 }), 'road under a raised building');
  assert(!opens('building', road([], { layer: 0 }), { layer: 0 }), 'same layer: wall');
  assert(!opens('building', road([], { layer: -1, tunnel: true }), { layer: 0 }), 'ramp: wall');
});

test('obstacles: deferred world builds collision geometry only when flushed', () => {
  const w = createWorld({ deferObstacles: true });
  const wall = { id: 'b1', cls: 'barrier', kind: 'wall', width: 0.3, solid: true, points: new Float32Array([0, 0, 100, 0]) };
  wall.bbox = bboxOf(wall.points);
  const a = empty(); a.lines.push(wall);
  w.addChunk('a', a);
  assertEqual(w.obstacles.size, 0, 'nothing yet');
  assertEqual(w.pendingObstacles, 1);
  const b = empty(); b.roads.push(road([50, -10, 50, 10]));
  w.addChunk('b', b);
  assertEqual(w.flushObstacles(), 0, 'queue drained');
  assert(!boxHitsGrid(w.obstacles, 50, 0, 0, 1, 1) && boxHitsGrid(w.obstacles, 15, 0, 0, 1, 1), 'opening built');
  w.removeChunk('a');
  const c = empty(); c.lines.push({ ...wall, id: 'w2' });
  w.addChunk('c', c);
  w.removeChunk('c');
  w.flushObstacles();
  assertEqual(w.obstacles.size, 0, 'unloaded before its build: never built');
});
