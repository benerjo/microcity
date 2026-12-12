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
import { raceState, raceCard, unlockText, unlocksText, featuredRace, firstFocus, nextRace, approxLength, tourShape } from '../src/gameplay/race-board.js';
import { prizeFor, entryFee } from '../src/gameplay/economy.js';
import { rivalCount } from '../src/ai/rivals.js';

const races = [
  { id: 'a', tier: 1, type: 'sprint', mode: 'street', waypoints: [[34.67, 33.04], [34.68, 33.05]] },
  { id: 'b', tier: 1, type: 'circuit', laps: 2, mode: 'closed', waypoints: [[35.17, 33.35], [35.16, 33.36], [35.17, 33.37]] },
  { id: 'c', tier: 2, type: 'sprint', mode: 'street', waypoints: [[34.9, 33.6], [34.91, 33.62]] },
  { id: 't', tier: 3, type: 'circuit', mode: 'street', tour: true, waypoints: [[34.69, 33.07]] },
];
const ctx = (bestPositions = {}, records = {}) => ({
  bestPositions,
  openTier: Object.values(bestPositions).filter((p) => p <= 3).length >= 2 ? 2 : 1,
  fee: entryFee, prize: prizeFor, best: (id) => records[id] || null,
});

test('race board: states from the best positions, locked above the open tier', () => {
  const c = ctx({ a: 1, b: 5 });
  assertEqual(raceState(races[0], c), 'won');
  assertEqual(raceState(races[1], c), 'raced');
  assertEqual(raceState(races[2], c), 'locked');
  assertEqual(raceState(races[0], ctx()), 'new');
  assertEqual(raceState(races[0], ctx({ a: 3 })), 'podium');
  assertEqual(raceState(races[0], ctx({}, { a: { time: 60 } })), 'raced', 'a record but no finish: raced (busted, DNF)');
});

test('race board: unlock progress and what a podium counts toward', () => {
  const c = ctx({ a: 2 });
  assertEqual(unlockText(races[2], races, c), 'Podium 2 tier-1 races to unlock (1/2)');
  assertEqual(unlockText(races[3], races, c), 'Unlock tier 2 first');
  assertEqual(unlocksText(races[1], races, c), 'A podium here counts toward tier 2 (1/2)');
  assertEqual(unlocksText(races[0], races, ctx({ a: 1, b: 2 })), 'Tier 2 is open');
});

test('race board: card with length, prizes, rivals, best; first launch and first focus', () => {
  const card = raceCard(races[1], races, ctx({}, { b: { time: 95 } }));
  assertEqual(card.laps, 2);
  assertEqual(card.prizes.join(), [1, 2, 3].map((p) => prizeFor(races[1], p)).join());
  assertEqual(card.rivals.length, 3);
  assertEqual(card.bestTime, 95);
  assert(card.lengthM > 2 * 2000, `two laps of a ~2.5 km loop: ${card.lengthM}`);
  assertEqual(approxLength(races[3]), null, 'a tour stores only its start');
  assertEqual(raceCard(races[2], races, ctx()).locked, 'Podium 2 tier-1 races to unlock (0/2)');
  const home = [35.17, 33.36];
  assertEqual(featuredRace(races, ctx(), home).id, 'b', 'closest tier-1 start to the home');
  assertEqual(featuredRace(races, ctx({ a: 4 }), home), null, 'not after the first race');
  assertEqual(featuredRace(races, ctx(), [34.67, 33.04]).id, 'b', 'a closed-road race first, even farther away');
  assertEqual(featuredRace(races.filter((r) => r.id !== 'b'), ctx(), home).id, 'a', 'else a street race');
  assertEqual(firstFocus(races, ctx({ a: 4 }), null).id, 'b', 'first open race not raced yet');
});

test('race board: after a race the menu focuses the next open race not won yet', () => {
  const c = ctx({ a: 1 });
  assertEqual(nextRace(races, c, races[0]).id, 'b', 'the next new race');
  assertEqual(nextRace(races, ctx({ a: 1, b: 1 }), races[1]).id, 'c', 'a race of the tier just opened');
  const t1 = races.filter((r) => r.tier === 1);
  assertEqual(nextRace(t1, ctx({ a: 1, b: 1 }), t1[1]).id, 'b', 'every open race won: stay');
  assertEqual(nextRace(t1, ctx({ a: 2, b: 1 }), t1[1]).id, 'a', 'wraps to a race not won');
  assertEqual(nextRace(races, c, null).id, 'b', 'nothing raced: the first focus');
});

test('race board: more rivals in later tiers, unless the race sets its own count', () => {
  assertEqual(rivalCount({ tier: 1 }), 3);
  assertEqual(rivalCount({ tier: 2 }), 4);
  assertEqual(rivalCount({ tier: 3, rivals: 2 }), 2);
  assertEqual(raceCard(races[2], races, ctx()).rivals.length, 4);
});

test('race board: a tour shape decodes its delta-coded route, one point in n and the last', () => {
  const shape = tourShape({ p: [34000000, 33000000, 10, 20, 10, 20, 10, 20] }, 2);
  assertEqual(shape.points.length, 3);
  assertEqual(shape.points[2][0], 34.00003);
  assertEqual(shape.points[1][1], 33.00004);
});
