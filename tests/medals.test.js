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
import { idealTime, medalTargets, medalFor, medalReward, MEDALS } from '../src/gameplay/medals.js';
import { RIVAL_CONFIG } from '../src/ai/rivals.js';
import { tuningOf, noUpgrades } from '../src/gameplay/cars.js';
import { ECONOMY } from '../src/gameplay/economy.js';
import { createCareer } from '../src/gameplay/career.js';

/** Route through points (x, y pairs), 8 m wide. */
function routeOf(pts) {
  const n = pts.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { points: new Float32Array(pts.flat()), cum, widths: new Float32Array(n).fill(8), length: cum[n - 1], loop: false };
}
const straight = routeOf([[0, 0], [500, 0], [1000, 0]]);
const corner = routeOf([[0, 0], [500, 0], [500, 500]]);
const car = (model) => tuningOf({ model, upgrades: noUpgrades(), damage: 0 });

test('medals: ideal time from a standing start; corners and slower cars take longer', () => {
  const t = idealTime(straight, 1, car('hatch'));
  assert(t > 1000 / car('hatch').maxSpeed, `slower than flat out all the way: ${t}`);
  assert(t < 1000 / 20, `but quick: ${t}`);
  assert(idealTime(corner, 1, car('hatch')) > t, 'a corner costs time');
  assert(idealTime(straight, 1, car('coupe')) < t, 'a coupé is faster');
});

test('medals: targets per tier car, medal by time, rewards once per level', () => {
  const targets = medalTargets({ tier: 1 }, corner, 1);
  assertEqual(targets.length, 3);
  assert(targets[0] < targets[1] && targets[1] < targets[2], 'gold < silver < bronze');
  assertClose(targets[0] / MEDALS.factors[0], idealTime(corner, 1, car(ECONOMY.tierCar[1])) / RIVAL_CONFIG.tierSkill[1], 0.1);
  assertEqual(medalTargets({ tier: 3, tour: true }, corner, 1), null, 'no medals on a tour');
  assertEqual(medalFor(targets[0] - 1, targets), 1);
  assertEqual(medalFor(targets[1], targets), 2);
  assertEqual(medalFor(targets[2] + 0.1, targets), 0);
  assertEqual(medalFor(10, null), 0);
  const r = MEDALS.rewards;
  assertEqual(medalReward({ tier: 1 }, 3), r[2]);
  assertEqual(medalReward({ tier: 1 }, 1, 3), r[0] + r[1], 'silver and gold newly reached');
  assertEqual(medalReward({ tier: 1 }, 2, 2), 0, 'no reward twice');
  assertEqual(medalReward({ tier: 1 }, 3, 1), 0, 'a worse medal pays nothing');
  assertEqual(medalReward({ tier: 2 }, 3), Math.round((r[2] * ECONOMY.tierFactor[2]) / 50) * 50);
});

test('medals: the career keeps the targets and the best medal, pays the reward once', () => {
  const mem = new Map();
  const c = createCareer({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const def = { id: 'm', tier: 1 };
  assertEqual(c.awardMedal(def, 50).medal, 0, 'no targets yet: no medal');
  c.setTargets('m', [60, 70, 80]);
  const m = c.money;
  assertEqual(c.awardMedal(def, 75).medal, 3);
  assertEqual(c.money, m + MEDALS.rewards[2]);
  assertEqual(c.awardMedal(def, 79).reward, 0);
  assertEqual(c.awardMedal(def, 59).reward, MEDALS.rewards[0] + MEDALS.rewards[1]);
  assertEqual(c.medals.m, 1);
  const again = createCareer({ getItem: (k) => mem.get(k) ?? null, setItem: () => {} });
  assertEqual(again.targetsOf('m').join(), '60,70,80');
  assertEqual(again.medals.m, 1);
});
