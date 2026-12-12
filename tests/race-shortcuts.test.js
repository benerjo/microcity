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
import { buildRoadGraph } from '../src/osm/roadgraph.js';
import { roadDistance, shortcutTest } from '../src/gameplay/race-shortcuts.js';
import { placeCheckpoints, ROUTE_CONFIG } from '../src/gameplay/race-route.js';

// A 200 m block: A(0,0) B(200,0) C(200,200) D(0,200), every side a street.
const P = { 1: [0, 0], 2: [200, 0], 3: [200, 200], 4: [0, 200] };
const way = (id, a, b, oneway = 0) => ({ id, cls: 'residential', drivable: true, oneway, width: 7, nodes: [a, b], points: [...P[a], ...P[b]] });
const roads = [way(1, 1, 2, 1), way(2, 1, 4), way(3, 4, 3), way(4, 3, 2)];
const anyWay = buildRoadGraph(roads, undefined, { undirected: true });

/** A route along the given corners (A -> B is one-way: the router went round, the player may not). */
function routeVia(ids) {
  const pts = ids.flatMap((i) => P[i]);
  const cum = new Float64Array(ids.length);
  for (let i = 1; i < ids.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  return {
    points: new Float32Array(pts), cum, widths: new Float32Array(ids.length).fill(7), length: cum[ids.length - 1], loop: false,
    nodes: Int32Array.from(ids.map((i) => anyWay.index.get(i))), waypointDist: [0, cum[ids.length - 1]],
  };
}

test('race shortcuts: road distance ignores one-way streets, bounded', () => {
  const a = anyWay.index.get(1), b = anyWay.index.get(2);
  assertEqual(Math.round(roadDistance(anyWay, [[a, 0]], [[b, 0]], 1000)), 200);
  assertEqual(roadDistance(anyWay, [[a, 0]], [[b, 0]], 100), Infinity, 'longer than allowed');
  assertEqual(Math.round(roadDistance(anyWay, [[a, 5]], [[b, 7]], 1000)), 212, 'offsets to the route points');
});

test('race shortcuts: a way round the block gets gates until no shortcut is left', () => {
  const route = routeVia([1, 4, 3, 2]);
  const has = shortcutTest(anyWay, route, anyWay.ids);
  assert(has(0, 600), 'A to B straight is 200 m, the route 600 m');
  assert(!has(0, 200), 'no shortcut along one side');
  // Gates far apart: only the finish, 600 m away by the route and 200 m by A -> B.
  const sparse = { ...ROUTE_CONFIG, maxGapM: 1000 };
  const plain = placeCheckpoints(route, sparse).map((c) => Math.round(c.dist));
  const guarded = placeCheckpoints(route, sparse, has).map((c) => Math.round(c.dist));
  assertEqual(plain.join(), '600');
  assert(guarded.length > plain.length, `gates added: ${guarded}`);
  const ds = [0, ...guarded];
  for (let i = 1; i < ds.length; i++) assert(!has(ds[i - 1], ds[i]), `no shortcut left between ${ds[i - 1]} and ${ds[i]}`);
});
