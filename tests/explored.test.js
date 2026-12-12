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
import { createExplored, encodeExplored, decodeExplored, travelRefusal } from '../src/gameplay/explored.js';
import { CHUNK_DEG, chunkKey } from '../src/geo/chunks.js';

test('explored: runs encode and decode the same chunks', () => {
  const keys = new Set([chunkKey(6935, 6600), chunkKey(6935, 6601), chunkKey(6935, 6602), chunkKey(6935, 6610), chunkKey(6936, 6599)]);
  const text = encodeExplored(keys);
  assertEqual(text, '6935:6600-6602,6610;6936:6599');
  assertEqual(JSON.stringify([...decodeExplored(text)].sort()), JSON.stringify([...keys].sort()));
  assertEqual(decodeExplored('').size, 0);
  assertEqual(decodeExplored('garbage;1:x;2:5-3').size, 0, 'bad text: nothing, no throw');
  // A whole island seen (about 37,580 land chunks, as rows of runs) stays small.
  const island = new Set();
  for (let iy = 6900; iy < 7040; iy++) for (let ix = 6490; ix < 6760; ix++) island.add(chunkKey(iy, ix));
  assert(encodeExplored(island).length < 4000, `whole rows: ${encodeExplored(island).length} chars`);
});

test('explored: the camera view marks chunks, has() answers by place', () => {
  const ex = createExplored();
  const lat = 34.6735, lon = 33.042;
  assert(!ex.has(lat, lon));
  const added = ex.markRect(lat - 0.001, lon - 0.001, lat + 0.001, lon + 0.001);
  assert(added >= 1 && added <= 4, `${added} chunks`);
  assert(ex.has(lat, lon));
  assert(!ex.has(lat + 3 * CHUNK_DEG, lon), 'far away: not seen');
  assert(ex.dirty);
  const saved = ex.take();
  assert(!ex.dirty);
  assertEqual(ex.markRect(lat - 0.001, lon - 0.001, lat + 0.001, lon + 0.001), 0, 'already seen');
  assert(createExplored(saved).has(lat, lon), 'kept by the save');
});

test('explored: no travel while racing or wanted', () => {
  assertEqual(travelRefusal({ racing: false, stars: 0 }), '');
  assert(travelRefusal({ racing: true, stars: 0 }).includes('race'));
  assert(travelRefusal({ racing: false, stars: 2 }).includes('police'));
});
