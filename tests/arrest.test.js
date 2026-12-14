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
import { createArrest, nearestStations, ARREST_CONFIG, FIXTURE_STATIONS } from '../src/gameplay/arrest.js';
import { findRoadSpawn } from '../src/world/spawn.js';
import { createStreetLife } from '../src/gameplay/street-life.js';

const STATIONS = [
  [34.6786, 33.0380, 'Limassol Central'],
  [34.6960, 33.0894, 'Germasogeia'],
  [34.7752, 32.4245, 'Paphos'],
  [35.1643, 33.3636, 'Nicosia Central'],
];

test('arrest: nearest stations in a straight line, within the cutoff', () => {
  const near = nearestStations(STATIONS, 34.68, 33.04);
  assertEqual(near.map((s) => s.name).join(','), 'Limassol Central,Germasogeia', 'Paphos and Nicosia are over 30 km');
  assert(near[0].d < 300, `${near[0].d} m`);
  assertEqual(nearestStations(STATIONS, 34.68, 33.04, { count: 1 }).length, 1);
  assertEqual(nearestStations(STATIONS, 34.68, 33.04, { maxM: 100 }).length, 0);
  assertEqual(nearestStations([], 34.68, 33.04).length, 0);
  assertEqual(nearestStations([[34.68, 33.04]], 34.68, 33.04)[0].name, 'Police station', 'unnamed');
  assert(FIXTURE_STATIONS['fixture:paris-small'].length >= 1);
});

test('arrest: busted, fade out, tow, fade in, released', () => {
  const a = createArrest();
  const C = ARREST_CONFIG;
  assert(!a.active && a.fade === 0);
  a.start({ fine: 400, raceLost: true });
  assert(a.active && a.locked && !a.frozen);
  assertEqual(a.step(C.bustedS + 0.01), '');
  assertEqual(a.phase, 'fadeOut');
  assert(a.frozen);
  a.step(C.fadeS / 2);
  assert(a.fade > 0.4 && a.fade < 0.6, `half faded ${a.fade}`);
  assertEqual(a.step(C.fadeS), 'tow', 'tow once, at full black');
  assertEqual(a.fade, 1);
  a.towDone('Limassol Central');
  assertEqual(a.step(C.minCardS / 2), '', 'the card stays a moment');
  assertEqual(a.phase, 'tow');
  a.step(C.minCardS);
  assertEqual(a.phase, 'fadeIn');
  assert(a.locked && !a.frozen);
  assertEqual(a.step(C.fadeS + 0.01), 'released');
  assert(!a.active);
  assertEqual(a.place, 'Limassol Central');
  assertEqual(a.fine, 400);
});

test('arrest: a tow that takes too long leaves the car where it was', () => {
  const a = createArrest();
  a.start({ fine: 0, raceLost: false });
  a.step(ARREST_CONFIG.bustedS + 0.01);
  a.step(ARREST_CONFIG.fadeS + 0.01);
  let ev = '';
  for (let t = 0; t < ARREST_CONFIG.towTimeoutS + 1 && !ev; t += 0.5) ev = a.step(0.5);
  assertEqual(ev, 'timeout');
  a.towDone('Late station');
  assertEqual(a.place, '', 'a late answer is ignored');
  a.step(0.1);
  assertEqual(a.phase, 'fadeIn');
  a.clear();
  assert(!a.active);
});

test('arrest: the car lands on a ground road, not on a bridge', () => {
  const roads = [
    { drivable: true, tunnel: false, layer: 1, bridge: true, oneway: 0, points: new Float32Array([0, 2, 100, 2]) },
    { drivable: true, tunnel: false, layer: 0, bridge: false, oneway: 1, points: new Float32Array([0, 30, 100, 30]) },
  ];
  assertEqual(findRoadSpawn(roads, 50, 0, () => true).y, 2, 'default: the bridge is nearest');
  const s = findRoadSpawn(roads, 50, 0, () => true, { groundOnly: true });
  assertEqual(s.y, 30);
  assert(s.oneway, 'one-way: the car must not be turned round');
});

test('arrest: released, no heat and no police for a while', () => {
  const life = createStreetLife({ side: 1 });
  life.wanted.atLeast(2);
  assert(life.canBust, 'wanted player can be arrested');
  life.release(10);
  assert(!life.canBust, 'release immunity prevents impact arrests');
  assertEqual(life.wanted.stars, 0);
  const player = { x: 0, y: 0, vx: 0, vy: 0, speed: 0, angle: 0 };
  life.step(1, { player, cars: [player], others: [player], roads: [], grid: null, race: null });
  life.wanted.atLeast(1);
  assertEqual(life.wanted.stars, 0, 'frozen during the grace');
  for (let i = 0; i < 10; i++) life.step(1, { player, cars: [player], others: [player], roads: [], grid: null, race: null });
  life.wanted.atLeast(1);
  assertEqual(life.wanted.stars, 1, 'heat again after the grace');
  assert(life.canBust, 'arrests resume after the grace');
});

test('arrest: escape event preserves the cleared wanted stars for its reward', () => {
  const life = createStreetLife({ side: 1 });
  life.wanted.atLeast(2);
  const player = { x: 0, y: 0, vx: 0, vy: 0, speed: 0, angle: 0 };
  life.step(1, { player, cars: [player], others: [player], roads: [], grid: null, race: null });
  player.x = 500;
  let event = null;
  for (let i = 0; i < 20 && !event; i++) {
    const result = life.step(1, { player, cars: [player], others: [player], roads: [], grid: null, race: null });
    if (result.escaped) event = result;
  }
  assert(event, 'wanted level escaped');
  assertEqual(event.escapedStars, 2);
  assertEqual(life.wanted.stars, 0);
});
