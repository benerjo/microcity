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
import { createMapFilter, groupOf } from '../src/gameplay/map-filter.js';
import { createMapList } from '../src/ui/map-list.js';

test('map filter: cycle one kind at a time, toggle kinds, the player always shown', () => {
  const f = createMapFilter();
  assertEqual(f.mode, 'all');
  assertEqual(groupOf('tour'), 'race');
  assertEqual(groupOf('player'), '');
  f.cycle();
  assertEqual(f.mode, 'race');
  assert(f.shows({ kind: 'tour' }) && !f.shows({ kind: 'dealer' }) && f.shows({ kind: 'player' }));
  assertEqual(f.label, 'Races only');
  for (let i = 0; i < 5; i++) f.cycle();
  assertEqual(f.mode, 'unknown');
  f.cycle();
  assertEqual(f.mode, 'all', 'back to all');
  f.toggle('police');
  f.toggle('dealer');
  assertEqual(f.mode, 'mixed');
  assertEqual(f.label, '4 of 6 kinds');
  assert(!f.shows({ kind: 'police' }) && f.shows({ kind: 'garage' }));
  f.toggle('police');
  assert(f.shows({ kind: 'police' }));
  f.only('workshop');
  assertEqual(f.mode, 'workshop');
});

test('map places list: police stations and undiscovered places are filterable', () => {
  const filters = [];
  const list = createMapList({ onPick: () => {}, onFilter: (key) => filters.push(key) });
  list.set([
    { kind: 'police', label: 'Police station' },
    { kind: 'unknown', label: 'Limassol: something left to find' },
  ], {});
  list.toggle();
  assert(list.el.textContent.includes('Police station'));
  assert(list.el.textContent.includes('something left to find'));
  list.setFilter('police');
  assert(list.el.textContent.includes('Police station'));
  assert(!list.el.textContent.includes('something left to find'));
  list.key('ArrowRight');
  assertEqual(filters.at(-1), 'unknown');
  assert(list.el.textContent.includes('something left to find'));
});
