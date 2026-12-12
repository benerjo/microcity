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
import { expandChunk, parseOsm } from '../src/osm/parser.js';
import { seaChunk } from '../src/osm/source.js';
import { createProjection } from '../src/geo/projection.js';

// Chunk 6934_6608: south-west corner at 34.67, 33.04 (0.005 deg = 50000 units of 1e-7 deg).
const DOC = {
  key: '6934_6608', v: 2,
  n: [100, 1, 1, 1, 7],
  p: [1000, 1000, 1000, 9000, 9000, 9000, 9000, 1000, 20000, 20000],
  t: { 4: { natural: 'tree' } },
  w: [[55, { building: 'yes' }, [0, 1, 2, 3, 0]], [56, 0, [0, 1]]],
  r: [[7, { type: 'multipolygon', building: 'yes' }, [['way', 55, 'outer']]]],
  s: [[0, 0, 0, 50000, 50000, 50000, 50000, 0, 0, 0], [0, 0, 0, 25000, 25000, 25000, 25000, 0, 0, 0]],
};

test('region: expandChunk restores ids, coordinates, tags and members', () => {
  const raw = expandChunk(DOC);
  const nodes = raw.elements.filter((e) => e.type === 'node');
  assertEqual(nodes.map((n) => n.id).join(','), '100,101,102,103,110');
  assert(Math.abs(nodes[0].lat - 34.6701) < 1e-9 && Math.abs(nodes[0].lon - 33.0401) < 1e-9, 'relative coordinates');
  assertEqual(nodes[4].tags.natural, 'tree');
  const way = raw.elements.find((e) => e.id === 55);
  assertEqual(way.nodes.join(','), '100,101,102,103,100');
  assert(!raw.elements.find((e) => e.id === 56).tags, 'untagged member way');
  assertEqual(raw.elements.find((e) => e.type === 'relation').members[0].ref, 55);
  assertEqual(raw.sea.length, 2);
  assert(Math.abs(raw.sea[0][2] - 34.67) < 1e-9 && Math.abs(raw.sea[0][3] - 33.045) < 1e-9, 'sea ring in degrees');
});

test('region: parseOsm reads the compact format, sea becomes an area', () => {
  const proj = createProjection({ lat: 34.6725, lon: 33.0425 });
  const out = parseOsm(DOC, proj);
  assertEqual(out.buildings.length, 2, 'way building + relation building');
  assertEqual(out.points.length, 1);
  const sea = out.areas.find((a) => a.cls === 'sea');
  assert(sea && sea.rings.length === 2, 'sea with a land hole');
  assertEqual(sea.id, 'sea:6934_6608');
});

test('region: missing chunks are open sea covering the whole chunk', () => {
  const raw = expandChunk(seaChunk('6934_6608'));
  assertEqual(raw.elements.length, 0);
  const r = raw.sea[0];
  assert(Math.abs(r[0] - 34.67) < 1e-9 && Math.abs(r[4] - 34.675) < 1e-9 && Math.abs(r[5] - 33.045) < 1e-9, 'chunk corners');
});
