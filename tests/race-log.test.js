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
import { raceLog, formatRaceLog } from '../src/gameplay/race-log.js';

test('race log: times and gaps to the player at each gate', () => {
  const active = {
    def: { id: 'r', tier: 2 },
    race: { splits: [10, 20, 30], time: 30, phase: 'finished' },
    rivals: { rivals: [
      { name: 'Andreas', model: 'Saloon', race: { splits: [9, 21.04, 29], time: 29, phase: 'finished' } },
      { name: 'Maria', model: 'Hatchback', race: { splits: [12, 25], time: 25, phase: 'running' } },
    ] },
  };
  const log = raceLog(active);
  assertEqual(log.tier, 2);
  assertEqual(log.rows.length, 3);
  assertEqual(log.rows[0].gaps.join(), '0,0,0');
  assertEqual(log.rows[1].gaps.join(), '-1,1,-1');
  assertEqual(log.rows[1].time, 29);
  assertEqual(log.rows[2].time, null, 'not finished');
  const text = formatRaceLog(log);
  assert(text.includes('Andreas (Saloon)') && text.includes('+5.0'), text);
});
