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
import { createWanted, WANTED_CONFIG } from '../src/gameplay/wanted.js';
import { startHeat } from '../src/gameplay/street-life.js';

const at = (seen, extra = {}) => ({ seen, x: 0, y: 0, speed: 0, racing: false, ...extra });

test('wanted: offences add stars, capped at 5', () => {
  const w = createWanted();
  assertEqual(w.stars, 0);
  w.pedestrianHit(true);
  assertEqual(w.stars, 1);
  w.pedestrianHit(false);
  assertEqual(w.stars, 1, 'unseen: half as much');
  for (let i = 0; i < 10; i++) w.add(1);
  assertEqual(w.stars, WANTED_CONFIG.maxStars);
  w.atLeast(2);
  assertEqual(w.stars, 5, 'atLeast never lowers');
});

test('wanted: crashes count by strength and victim', () => {
  const w = createWanted();
  w.crash(1, true, true);
  assertEqual(w.stars, 0, 'light touch on a police car');
  w.crash(5, true, false);
  assertEqual(w.stars, 1, 'ramming the police');
  const v = createWanted();
  v.crash(3, false, true);
  assertEqual(v.heat, 0, 'light civilian crash ignored');
  v.crash(10, false, true);
  assert(v.heat > 0 && v.stars === 0, 'civilian crash adds a little heat');
});

test('wanted: seen speeding or racing raises it; unseen long enough escapes', () => {
  const r = createWanted();
  r.atLeast(1);
  for (let i = 0; i < 60 * 10; i++) r.step(1 / 60, at(true, { speed: 30, racing: true }));
  assert(Math.abs(r.heat - (1 + 10 * WANTED_CONFIG.racingPerS)) < 0.01, `racing in sight: racing heat only, not speeding too (${r.heat})`);
  const w = createWanted();
  w.atLeast(1);
  for (let i = 0; i < 60 * 30; i++) w.step(1 / 60, at(true, { speed: 30 }));
  assertEqual(w.stars, WANTED_CONFIG.drivingMaxStars, 'speeding alone stops at 3 stars');
  const h = createWanted();
  h.atLeast(3);
  h.pedestrianHit(true);
  assertEqual(h.stars, 4, 'a hit pedestrian still adds a star past the cap');
  const stars = w.stars;
  let result = null, t = 0;
  // Far from where the police last saw the player: full rate.
  while (!result && t < 60) { result = w.step(1 / 60, at(false, { x: 500 })); t += 1 / 60; }
  assertEqual(result, 'escaped');
  assert(Math.abs(t - (WANTED_CONFIG.escapeBaseS + WANTED_CONFIG.escapePerStarS * stars)) < 0.1, `escaped after ${t.toFixed(1)} s`);
  assertEqual(w.stars, 0);
});

test('wanted: hiding next to the last sighting escapes slower', () => {
  const near = createWanted(), far = createWanted();
  near.atLeast(1); far.atLeast(1);
  near.step(1 / 60, at(true)); far.step(1 / 60, at(true)); // last seen at (0, 0)
  for (let i = 0; i < 60 * 8; i++) { near.step(1 / 60, at(false)); far.step(1 / 60, at(false, { x: 300 })); }
  assert(near.hidden < far.hidden / 2, `near ${near.hidden.toFixed(1)} s vs far ${far.hidden.toFixed(1)} s`);
});

test('wanted: an offence tells the police where it happened', () => {
  const w = createWanted();
  w.step(1, at(false));
  w.pedestrianHit(false);
  w.step(1 / 60, at(false, { x: 42, y: 7 }));
  assertEqual(w.lastX, 42);
  assertEqual(w.lastY, 7);
  assert(w.unseen < 0.1, 'freshly reported');
});

test('wanted: frozen (closed-road race) ignores offences; heat below a star cools down', () => {
  const w = createWanted();
  w.frozen = true;
  w.add(3);
  w.atLeast(1);
  assertEqual(w.heat, 0);
  w.frozen = false;
  w.add(0.5);
  for (let i = 0; i < 60 * 10; i++) w.step(1 / 60, at(false));
  assertEqual(w.heat, 0);
});

test('wanted: a tier-1 street race starts below one star, later tiers with one', () => {
  const w = createWanted();
  w.atLeast(startHeat({ tier: 1 }, WANTED_CONFIG));
  assertEqual(w.stars, 0);
  assert(w.heat > 0, 'some heat: the police notice');
  w.atLeast(startHeat({ tier: 2 }, WANTED_CONFIG));
  assertEqual(w.stars, 1);
  assertEqual(startHeat(undefined, WANTED_CONFIG), WANTED_CONFIG.streetRaceByTier[1]);
});
