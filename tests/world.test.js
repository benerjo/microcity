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
import { test, assertEqual } from './runner.js';
import { createWorld } from '../src/world/world.js';

const empty = () => ({ areas: [], roads: [], lines: [], buildings: [], points: [] });

function chunk(...roadIds) {
  const c = empty();
  c.roads = roadIds.map((id) => ({ id, layer: 0, width: 7 }));
  return c;
}

test('world: features shared by two chunks are de-duplicated', () => {
  const w = createWorld();
  w.addChunk('a', chunk('w1', 'w2'));
  w.addChunk('b', chunk('w2', 'w3'));
  assertEqual(w.list('roads').length, 3);
});

test('world: removing a chunk keeps features still referenced', () => {
  const w = createWorld();
  w.addChunk('a', chunk('w1', 'w2'));
  w.addChunk('b', chunk('w2', 'w3'));
  w.removeChunk('a');
  const ids = w.list('roads').map((r) => r.id).sort();
  assertEqual(ids.join(','), 'w2,w3');
  w.removeChunk('b');
  assertEqual(w.list('roads').length, 0);
});

test('world: adding the same chunk twice is a no-op', () => {
  const w = createWorld();
  w.addChunk('a', chunk('w1'));
  w.addChunk('a', chunk('w1'));
  w.removeChunk('a');
  assertEqual(w.list('roads').length, 0);
});
