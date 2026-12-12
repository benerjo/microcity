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
import { routeTurns, nextTurn, turnKind } from '../src/gameplay/route-turns.js';
import { splitGap, playerGaps, raceShare } from '../src/gameplay/race-gaps.js';

/** Route through these points (x, y pairs), straight segments. */
function route(xy, loop = false) {
  const points = Float32Array.from(xy);
  const cum = [0];
  for (let i = 2; i < xy.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(xy[i] - xy[i - 2], xy[i + 1] - xy[i - 1]));
  return { points, cum: Float64Array.from(cum), length: cum[cum.length - 1], loop };
}

test('route turns: right, left and hairpin found where the heading changes', () => {
  // East 200 m, south 200 m (a right turn: y points south), east 200 m (left),
  // then back west (hairpin).
  const r = route([0, 0, 100, 0, 200, 0, 200, 100, 200, 200, 300, 200, 400, 200, 400, 210, 300, 210, 200, 210]);
  const t = routeTurns(r);
  assertEqual(t.length, 3, JSON.stringify(t));
  assertClose(t[0].dist, 200, 1);
  assertEqual(turnKind(t[0].angle), 'sharp-right');
  assertClose(t[1].dist, 400, 1);
  assertEqual(turnKind(t[1].angle), 'sharp-left');
  assertEqual(turnKind(t[2].angle), 'hairpin-right');
  assertEqual(turnKind(0.7), 'right');
  assertEqual(turnKind(-0.7), 'left');
});

test('route turns: a gentle bend is not a turn; next turn ahead and on the next lap', () => {
  const bend = route([0, 0, 100, 0, 200, 10, 300, 20]);
  assertEqual(routeTurns(bend).length, 0);
  const square = route([0, 0, 100, 0, 100, 100, 0, 100, 0, 0], true);
  const t = routeTurns(square);
  assertEqual(t.length, 3, 'corners inside the lap (the start corner is the line)');
  assertEqual(nextTurn(t, 50, square).turn, t[0]);
  assertClose(nextTurn(t, 50, square).ahead, 50, 1);
  assertEqual(nextTurn(t, 102, square).turn, t[0], 'still the turn just passed');
  assertEqual(nextTurn(t, 150, square).turn, t[1]);
  const wrap = nextTurn(t, 390, square);
  assertEqual(wrap.turn, t[0]);
  assertClose(wrap.ahead, 110, 1);
  assertEqual(nextTurn(t, 390, { ...square, loop: false }), null);
});

test('race gaps: split gaps to the cars ahead and behind, share of the race', () => {
  const player = { splits: [10, 21] };
  const ahead = { splits: [9, 19, 30] };
  const behind = { splits: [12] };
  assertEqual(splitGap(ahead, player), 2, 'at the 2nd checkpoint');
  assertEqual(splitGap(player, behind), 2);
  assertEqual(splitGap(player, { splits: [] }), null);
  const field = { rivals: [{ race: behind }, { race: ahead }] };
  const g = playerGaps([{ who: 1 }, { who: 'player' }, { who: 0 }], player, field);
  assertEqual(g.ahead, 2);
  assertEqual(g.behind, 2);
  const lead = playerGaps([{ who: 'player' }, { who: 1 }], player, field);
  assertEqual(lead.ahead, null);
  assertEqual(lead.behind, -2, 'a car behind on the standings can be ahead at a split');
  assertClose(raceShare(150, { length: 100 }, 2), 0.75, 1e-9);
  assertEqual(raceShare(500, { length: 100 }, 2), 1);
});
