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
import { raceAllowsModel, raceAllowedCars, raceAllowedMakers, raceCategoryName, RACE_CLASSES, RACE_TARGETS } from '../src/gameplay/race-categories.js';
import { modelOf } from '../src/gameplay/cars.js';
import { RACES } from '../src/gameplay/race-catalog.js';

test('race categories: every eligible car exists and maker names are available', () => {
  for (const [id, category] of Object.entries(RACE_CLASSES)) {
    assert(category.models.length > 0, `${id} has models`);
    for (const model of category.models) assertEqual(modelOf(model).id, model);
  }
  assert(raceAllowedMakers({ category: '4x4' }).includes('Karavi'));
});

test('race categories: only the race class is eligible, including endurance classes', () => {
  assert(raceAllowsModel({ category: 'city-cars' }, 'aphra-strada'));
  assert(!raceAllowsModel({ category: 'city-cars' }, 'karavi-petra'));
  assert(raceAllowsModel({ category: 'endurance', enduranceClass: '4x4' }, 'karavi-petra'));
  assertEqual(raceCategoryName({ category: 'endurance', enduranceClass: '4x4' }), 'Endurance · 4x4');
  assertEqual(raceAllowedCars({ category: 'muscle' }).map((car) => car.short).join(', '), 'Arges, Brontes, Steropes');
});

test('race categories: malformed generated categories are rejected explicitly', () => {
  let allowed = true;
  try { raceAllowsModel({ category: 'spaceships' }, 'aphra-strada'); } catch { allowed = false; }
  assert(!allowed);
  let thrown = false;
  try { raceCategoryName({ category: 'endurance', enduranceClass: 'spaceships' }); } catch { thrown = true; }
  assert(thrown);
});

test('race categories: fixed races fit the island-wide 80-race class targets', () => {
  const targets = Object.values(RACE_TARGETS).reduce((sum, n) => sum + n, 0);
  assertEqual(targets, 80);
  for (const [category, target] of Object.entries(RACE_TARGETS)) {
    const fixed = RACES.filter((race) => race.region === 'cyprus' && race.category === category).length;
    assert(fixed <= target, `${category}: ${fixed} fixed races exceed ${target}`);
  }
});
