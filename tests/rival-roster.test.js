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
import { rosterFor, driverLabel, ROSTER, STYLES } from '../src/ai/rival-roster.js';
import { modelOf } from '../src/gameplay/cars.js';
import { raceModelIds } from '../src/gameplay/race-categories.js';

test('rival roster: a race always gets the same distinct drivers of its tier, fastest first', () => {
  const def = { id: 'limassol-seafront', tier: 1 };
  const a = rosterFor(def, 3), b = rosterFor(def, 3);
  assertEqual(a.map((d) => d.name).join(), b.map((d) => d.name).join(), 'stable');
  assertEqual(new Set(a.map((d) => d.name)).size, 3, 'distinct');
  const names = ROSTER[1].map((d) => d.name);
  assert(a.every((d) => names.includes(d.name)), 'from tier 1');
  for (let i = 1; i < a.length; i++) assert(a[i - 1].pace >= a[i].pace, 'fastest first (skill × top speed)');
  const other = rosterFor({ id: 'paphos-europis', tier: 1 }, 3).map((d) => d.name).join();
  const t3 = rosterFor({ id: 'kyrenia-harbour', tier: 3 }, 3);
  assert(t3.every((d) => ROSTER[3].some((r) => r.name === d.name)), 'tier 3 drivers');
  assert(other.length > 0);
});

test('rival roster: drivers carry their car and skill; more asked than the tier has', () => {
  const all = rosterFor({ id: 'x', tier: 2 }, 99);
  assertEqual(all.length, ROSTER[2].length);
  for (const d of all) {
    const m = modelOf(d.model);
    assertEqual(d.type, m.type);
    assertEqual(d.look, m.look);
    assertEqual(d.skill, STYLES[d.style].skill);
  }
  assertEqual(driverLabel({ name: 'Andreas', modelName: 'Meridian Corsa', style: 'aggressive' }), 'Andreas (Meridian Corsa, aggressive)');
  assertEqual(rosterFor({ id: 'y' }, 2).length, 2, 'no tier: tier 1');
});

test('rival roster: category races use models from their allowed car class', () => {
  for (const category of ['city-cars', 'light-sports', '4x4', 'muscle', 'grand-tourers', 'supercars']) {
    const ids = raceModelIds({ category });
    const drivers = rosterFor({ id: `race-${category}`, category, tier: 3 }, 4);
    assert(drivers.length > 0);
    assert(drivers.every((driver) => ids.includes(driver.model)), category);
  }
});
