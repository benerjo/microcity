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
import { CHUNK_DEG, chunkIndex, chunkKey, parseChunkKey, chunkBBox, chunksAround } from '../src/geo/chunks.js';

test('chunks: key round trip', () => {
  const { iy, ix } = chunkIndex(48.8556, 2.3655);
  assertEqual(chunkKey(iy, ix), '9771_473');
  const p = parseChunkKey('9771_473');
  assertEqual(p.iy, 9771);
  assertEqual(p.ix, 473);
});

test('chunks: negative coordinates floor down', () => {
  const { iy, ix } = chunkIndex(-33.8688, -0.0001);
  assertEqual(ix, -1);
  assert(iy < 0);
});

test('chunks: bbox contains the point and has the right size', () => {
  const lat = 45.764, lon = 4.8357;
  const { iy, ix } = chunkIndex(lat, lon);
  const b = chunkBBox(chunkKey(iy, ix));
  assert(b.south <= lat && lat < b.north, 'lat inside');
  assert(b.west <= lon && lon < b.east, 'lon inside');
  assert(Math.abs(b.north - b.south - CHUNK_DEG) < 1e-9, 'height');
});

test('chunks: around with radius 0 is the containing chunk', () => {
  const keys = chunksAround(48.8556, 2.3655, 0);
  assertEqual(keys.length, 1);
  assertEqual(keys[0], '9771_473');
});

test('chunks: around is sorted nearest first and covers the radius', () => {
  const keys = chunksAround(48.8556, 2.3655, 400);
  assertEqual(keys[0], '9771_473');
  assert(keys.length >= 4 && keys.length <= 12, `count ${keys.length}`);
  assert(keys.includes('9771_472'), 'west neighbor (400 m away is past the border)');
  assertEqual(new Set(keys).size, keys.length, 'unique');
});
