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
import { isMerge, clipKerb } from '../src/world/kerb-clip.js';

const road = (pts, width, nodes) => {
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1);
  return { points: pts, width, nodes, bbox: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
};

// A dual carriageway (two one-way ways 10° apart) joining a single road at (0, 0).
const single = road([-100, 0, 0, 0], 6.4, [1, 2]);
const left = road([0, 0, 100, -17.6], 6, [2, 3]);
const right = road([0, 0, 100, 17.6], 6, [2, 4]);
const merge = { at: [{ road: single, i: 1 }, { road: left, i: 0 }, { road: right, i: 0 }] };
// A side street at right angles.
const side = road([0, 0, 0, 100], 6, [2, 5]);

test('kerb clip: a dual carriageway joining a road is a merge, a side street is not', () => {
  assert(isMerge(merge, left, 0));
  assert(isMerge(merge, single, 1));
  assert(!isMerge({ at: [...merge.at, { road: side, i: 0 }] }, single, 1));
});

test('kerb clip: the inner kerb of one carriageway is cut where it lies on the other', () => {
  // Inner kerb of the left carriageway: 2.65 m towards the right one.
  const n = { x: -0.174, y: 0.985 };
  const inner = [0 + n.x * 2.65, 0 + n.y * 2.65, 100 + n.x * 2.65, -17.6 + n.y * 2.65];
  const near = [{ x: 0, y: 0, road: right }, { x: 0, y: 0, road: single }];
  const pieces = clipKerb(inner, near);
  assertEqual(pieces.length, 1);
  assert(pieces[0][0] > 10 && pieces[0][0] < 25, `starts once clear of the other carriageway: x ${pieces[0][0].toFixed(1)}`);
  const outer = [0 - n.x * 2.65, 0 - n.y * 2.65, 100 - n.x * 2.65, -17.6 - n.y * 2.65];
  const kept = clipKerb(outer, near);
  assertEqual(kept.length, 1, 'the outer kerb stays whole');
  assert(kept[0][0] < 2, 'from (nearly) the junction');
  assertEqual(clipKerb(inner, []).length, 1, 'no junction: unchanged');
});
