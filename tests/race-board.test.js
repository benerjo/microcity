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
import { raceState, raceCard, unlockText, unlocksText, approxLength } from '../src/gameplay/race-board.js';
import { prizeFor } from '../src/gameplay/economy.js';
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
  prize: prizeFor, best: (id) => records[id] || null,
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

test('race board: card with length, prizes, rivals, best', () => {
  const card = raceCard(races[1], races, ctx({}, { b: { time: 95 } }));
  assertEqual(card.laps, 2);
  assertEqual(card.category, 'City cars');
  assert(card.allowedCars.includes('Aphra Strada'));
  assert(card.allowedMakers.includes('Elaia'));
  assertEqual(card.eligible, null);
  assertEqual(card.prizes.join(), [1, 2, 3].map((p) => prizeFor(races[1], p)).join());
  assertEqual(card.rivals.length, 3);
  assertEqual(card.bestTime, 95);
  assert(card.lengthM > 2 * 2000, `two laps of a ~2.5 km loop: ${card.lengthM}`);
  assertEqual(approxLength(races[3]), null, 'a tour stores only its start');
  assertEqual(raceCard(races[2], races, ctx()).locked, 'Podium 2 tier-1 races to unlock (0/2)');
});

test('race board: category and allowed models are shown for endurance class', () => {
  const race = { ...races[2], category: 'endurance', enduranceClass: '4x4' };
  const card = raceCard(race, [race], { ...ctx(), playerModel: 'karavi-petra' });
  assertEqual(card.category, 'Endurance · 4x4');
  assert(card.allowedCars.includes('Karavi Petra'));
  assertEqual(card.eligible, true);
});

test('race board: more rivals in later tiers, unless the race sets its own count', () => {
  assertEqual(rivalCount({ tier: 1 }), 3);
  assertEqual(rivalCount({ tier: 2 }), 4);
  assertEqual(rivalCount({ tier: 3, rivals: 2 }), 2);
  assertEqual(raceCard(races[2], races, ctx()).rivals.length, 4);
});
