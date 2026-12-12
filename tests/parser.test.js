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
import { parseOsm, assembleRings, pointInRing } from '../src/osm/parser.js';
import { createProjection } from '../src/geo/projection.js';

const proj = createProjection({ lat: 0, lon: 0 });
const D = 0.0001; // ~11 m

function node(id, lat, lon, tags) {
  return { type: 'node', id, lat, lon, ...(tags ? { tags } : {}) };
}

const sample = {
  elements: [
    node(1, 0, 0), node(2, 0, D), node(3, D, D), node(4, D, 0),
    node(5, 0, 2 * D), node(6, 0, 3 * D),
    // multipolygon: big square split in two ways + an inner square
    node(10, 0, 10 * D), node(11, 0, 20 * D), node(12, 10 * D, 20 * D), node(13, 10 * D, 10 * D),
    node(20, 4 * D, 14 * D), node(21, 4 * D, 16 * D), node(22, 6 * D, 16 * D), node(23, 6 * D, 14 * D),
    node(30, 0, 0, { natural: 'tree' }),
    node(31, 0, 0, { shop: 'bakery', name: 'Boulangerie' }),
    { type: 'way', id: 100, nodes: [1, 2, 3, 4, 1], tags: { building: 'yes', 'building:levels': '2' } },
    { type: 'way', id: 101, nodes: [5, 6], tags: { highway: 'residential', oneway: 'yes' } },
    { type: 'way', id: 102, nodes: [5, 999], tags: { highway: 'service' } }, // missing node
    { type: 'way', id: 103, nodes: [10, 11, 12] },
    { type: 'way', id: 104, nodes: [10, 13, 12] }, // reversed half
    { type: 'way', id: 105, nodes: [20, 21, 22, 23, 20] },
    { type: 'way', id: 106, nodes: [1, 2, 3], tags: { leisure: 'park' } }, // unclosed area
    {
      type: 'relation', id: 200, tags: { type: 'multipolygon', building: 'yes' },
      members: [
        { type: 'way', ref: 103, role: 'outer' },
        { type: 'way', ref: 104, role: 'outer' },
        { type: 'way', ref: 105, role: 'inner' },
      ],
    },
  ],
};

test('parser: groups and counts', () => {
  const r = parseOsm(sample, proj);
  assertEqual(r.buildings.length, 2);
  assertEqual(r.roads.length, 1, 'road with missing node dropped');
  assertEqual(r.areas.length, 0, 'unclosed area dropped');
  assertEqual(r.points.length, 2);
});

test('parser: way building geometry in meters', () => {
  const b = parseOsm(sample, proj).buildings.find((f) => f.id === 'w100');
  assertEqual(b.rings.length, 1);
  assertEqual(b.rings[0].length, 10);
  assertClose(b.bbox.maxX - b.bbox.minX, D * 111319.49, 0.01);
  assert(b.bbox.minY < 0, 'north is negative y');
  assertClose(b.height, 6.4, 1e-9);
});

test('parser: multipolygon with split outer and a hole', () => {
  const b = parseOsm(sample, proj).buildings.find((f) => f.id === 'r200');
  assert(b, 'relation building present');
  assertEqual(b.rings.length, 2, 'outer + inner');
  assertEqual(b.rings[0].length, 5 * 2, 'stitched outer ring is closed with 5 points');
});

test('parser: road props and points', () => {
  const r = parseOsm(sample, proj);
  assertEqual(r.roads[0].oneway, 1);
  assertEqual(r.roads[0].nodes.length, 2);
  const poi = r.points.find((p) => p.cls === 'poi');
  assertEqual(poi.name, 'Boulangerie');
  assertEqual(poi.id, 'n31');
});

const g = (lat, lon) => ({ lat, lon });
const geomSample = {
  elements: [
    { type: 'node', id: 31, lat: 0, lon: 0, tags: { shop: 'bakery', name: 'Boulangerie' } },
    {
      type: 'way', id: 100, nodes: [1, 2, 3, 4, 1], tags: { building: 'yes' },
      geometry: [g(0, 0), g(0, D), g(D, D), g(D, 0), g(0, 0)],
    },
    { type: 'way', id: 101, nodes: [5, 6], tags: { highway: 'residential' }, geometry: [g(0, 2 * D), g(0, 3 * D)] },
    {
      type: 'relation', id: 200, tags: { type: 'multipolygon', building: 'yes' },
      members: [
        { type: 'way', ref: 103, role: 'outer', geometry: [g(0, 10 * D), g(0, 20 * D), g(10 * D, 20 * D)] },
        { type: 'way', ref: 104, role: 'outer', geometry: [g(0, 10 * D), g(10 * D, 10 * D), g(10 * D, 20 * D)] },
        { type: 'way', ref: 105, role: 'inner', geometry: [g(4 * D, 14 * D), g(4 * D, 16 * D), g(6 * D, 16 * D), g(6 * D, 14 * D), g(4 * D, 14 * D)] },
      ],
    },
  ],
};

test('parser: out geom format (inline coordinates)', () => {
  const r = parseOsm(geomSample, proj);
  assertEqual(r.roads.length, 1);
  assertEqual(r.roads[0].nodes.length, 2, 'way keeps its node ids');
  assertEqual(r.points.length, 1, 'way geometry nodes are not points');
  const rel = r.buildings.find((f) => f.id === 'r200');
  assert(rel, 'relation assembled from member geometries');
  assertEqual(rel.rings.length, 2, 'outer + inner');
  assertEqual(rel.rings[0].length, 10, 'stitched outer ring is closed with 5 points');
  const w = r.buildings.find((f) => f.id === 'w100');
  assertClose(w.bbox.maxX - w.bbox.minX, D * 111319.49, 0.01);
});

test('assembleRings: joins, reverses, drops open fragments', () => {
  const rings = assembleRings([[1, 2, 3], [3, 4, 1], [7, 8]]);
  assertEqual(rings.length, 1);
  assertEqual(rings[0][0], rings[0][rings[0].length - 1]);
  assertEqual(assembleRings([[1, 2, 3], [1, 4, 3]]).length, 1, 'reversed way');
});

test('pointInRing', () => {
  const sq = new Float32Array([0, 0, 10, 0, 10, 10, 0, 10, 0, 0]);
  assert(pointInRing(5, 5, sq));
  assert(!pointInRing(15, 5, sq));
});

test('parser: real Paris fixture', async () => {
  const fx = await (await fetch('fixtures/paris-small.json')).json();
  const p = createProjection(fx.center);
  for (const [key, raw] of Object.entries(fx.chunks)) {
    const t0 = performance.now();
    const r = parseOsm(raw, p);
    const ms = performance.now() - t0;
    assert(r.buildings.length > 100, `${key} buildings ${r.buildings.length}`);
    assert(r.roads.length > 50, `${key} roads ${r.roads.length}`);
    assert(r.buildings.some((b) => b.id.startsWith('r')), `${key} has multipolygon buildings`);
    assert(r.points.some((pt) => pt.cls === 'poi' && pt.name), `${key} has named POIs`);
    for (const b of r.buildings) {
      const { minX, maxX } = b.bbox;
      assert(Number.isFinite(minX) && Math.abs(minX) < 2000 && Math.abs(maxX) < 2000, `${b.id} in range`);
    }
    assert(ms < 500, `${key} parse took ${ms.toFixed(0)} ms`);
  }
});
