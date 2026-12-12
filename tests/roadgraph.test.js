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
import { buildRoadGraph, nearestNode, findRoute, routable } from '../src/osm/roadgraph.js';
import { createWorld } from '../src/world/world.js';

/** Road through OSM nodes given as [id, x, y]. */
function road(id, pts, props = {}) {
  return {
    id, cls: 'residential', width: 7, drivable: true, oneway: 0, layer: 0, tunnel: false, name: '',
    nodes: pts.map((p) => p[0]),
    points: new Float32Array(pts.flatMap((p) => [p[1], p[2]])),
    bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    ...props,
  };
}

// A square block: 1 (0,0) - 2 (100,0) - 3 (100,100) - 4 (0,100).
const north = road('w1', [[1, 0, 0], [2, 100, 0]]);
const east = road('w2', [[2, 100, 0], [3, 100, 100]]);
const south = road('w3', [[3, 100, 100], [4, 0, 100]]);
const west = road('w4', [[4, 0, 100], [1, 0, 0]]);

test('roadgraph: ways join on shared OSM nodes', () => {
  const g = buildRoadGraph([north, east, south, west]);
  assertEqual(g.size, 4);
  assertEqual(g.adj[g.index.get(1)].length, 2);
});

test('roadgraph: A* finds the shortest way round', () => {
  const g = buildRoadGraph([north, east, south, west]);
  const r = findRoute(g, g.index.get(1), g.index.get(3));
  assert(r, 'route');
  assertClose(r.length, 200, 1e-6);
  assertEqual(r.nodes.length, 3);
  assertEqual(r.edges.length, 2);
});

test('roadgraph: oneway ways are only followed forwards', () => {
  const g = buildRoadGraph([north, east, south, road('w4', [[4, 0, 100], [1, 0, 0]], { oneway: 1 })]);
  // 1 -> 4 directly is against the oneway: must go round 1-2-3-4.
  const r = findRoute(g, g.index.get(1), g.index.get(4));
  assertClose(r.length, 300, 1e-6);
  const back = findRoute(g, g.index.get(4), g.index.get(1));
  assertClose(back.length, 100, 1e-6);
  const rev = buildRoadGraph([road('w5', [[1, 0, 0], [2, 100, 0]], { oneway: -1 })]);
  assertEqual(findRoute(rev, rev.index.get(1), rev.index.get(2)), null);
  assert(findRoute(rev, rev.index.get(2), rev.index.get(1)));
});

test('roadgraph: service lanes cost more than streets', () => {
  // Short service lane 1-3 (diagonal, 141 m) vs streets 1-2-3 (200 m): factor 3 -> streets win.
  const g = buildRoadGraph([north, east, road('w9', [[1, 0, 0], [3, 100, 100]], { cls: 'service' })]);
  const r = findRoute(g, g.index.get(1), g.index.get(3));
  assertClose(r.length, 200, 1e-6);
});

test('roadgraph: tunnels, footways and underground ways are left out', () => {
  assert(!routable(road('a', [[1, 0, 0], [2, 1, 0]], { tunnel: true })));
  assert(!routable(road('b', [[1, 0, 0], [2, 1, 0]], { drivable: false })));
  assert(!routable(road('c', [[1, 0, 0], [2, 1, 0]], { layer: -1 })));
  assert(routable(road('d', [[1, 0, 0], [2, 1, 0]], { layer: 1, bridge: true })));
});

test('roadgraph: notFirst forbids leaving by a given neighbour', () => {
  const g = buildRoadGraph([north, east, south, west]);
  const r = findRoute(g, g.index.get(1), g.index.get(2), g.index.get(2));
  assertClose(r.length, 300, 1e-6); // the long way round
});

test('roadgraph: unreachable target gives null, nearest node skips dead nodes', () => {
  const g = buildRoadGraph([north, road('w7', [[10, 500, 500], [11, 600, 500]])]);
  assertEqual(findRoute(g, g.index.get(1), g.index.get(10)), null);
  assertEqual(nearestNode(g, 90, 5), g.index.get(2));
  assertEqual(nearestNode(g, 1000, 1000, 50), -1);
});

test('roadgraph: built from a world merges roads of two chunks', () => {
  const w = createWorld();
  const empty = () => ({ areas: [], roads: [], lines: [], buildings: [], points: [] });
  w.addChunk('a', { ...empty(), roads: [north, east] });
  w.addChunk('b', { ...empty(), roads: [east, south] }); // east delivered by both chunks
  const g = buildRoadGraph(w.list('roads'));
  const r = findRoute(g, g.index.get(1), g.index.get(4));
  assertClose(r.length, 300, 1e-6);
  assertEqual(g.adj[g.index.get(2)].length, 2);
});
