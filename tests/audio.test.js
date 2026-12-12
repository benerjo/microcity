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
import { engineRpm, AUDIO_CONFIG } from '../src/audio/engine-audio.js';

test('audio: engine RPM climbs within a gear and drops at each shift', () => {
  const E = AUDIO_CONFIG.engine;
  assertEqual(engineRpm(0, 40).rpm, E.idleRpm);
  assertEqual(engineRpm(0, 40).gear, 1);
  const before = engineRpm(7.9, 40), after = engineRpm(8.1, 40); // 40 / 5 gears = 8 m/s each
  assertEqual(before.gear, 1);
  assertEqual(after.gear, 2);
  assert(after.rpm < before.rpm, 'shift drops RPM');
  assert(engineRpm(14, 40).rpm > after.rpm, 'climbs in gear');
  assertEqual(engineRpm(99, 40).gear, E.gears, 'capped at top gear');
  assert(engineRpm(-5, 40).rpm === engineRpm(5, 40).rpm, 'reverse sounds like forward');
});
