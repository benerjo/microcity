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
import { createBirds, BIRD_CONFIG } from '../src/world/birds.js';

const bench = (id, x, y) => ({ id, cls: 'bench', x, y });
/** Benches until one is an anchor (a share of benches gets a flock). */
const benches = Array.from({ length: 40 }, (_, i) => bench(`n${i}`, i * 0.01, 0));
const car = (x, y, vx = 0, vy = 0) => ({ x, y, vx, vy });

function run(birds, cars, player, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    for (const c of cars) { c.x += c.vx / 60; c.y += c.vy / 60; }
    birds.step(1 / 60, cars, player, benches, []);
  }
}

test('birds: flocks live near the player only, peck on the ground', () => {
  const birds = createBirds();
  const player = car(500, 0);
  run(birds, [player], player, 0.1);
  assertEqual(birds.flockCount, 0, 'too far');
  player.x = 30;
  run(birds, [player], player, 2);
  assert(birds.flockCount > 0, 'made when the player comes near');
  assert(birds.birds.length >= BIRD_CONFIG.flock[0], `${birds.birds.length} birds`);
  assert(birds.birds.every((b) => !b.flying && b.z === 0), 'on the ground');
  player.x = 5000;
  run(birds, [player], player, 0.1);
  assertEqual(birds.flockCount, 0, 'dropped when far');
});

test('birds: a passing car scares them, they fly off and land again near their spot', () => {
  const birds = createBirds();
  const player = car(40, 0);
  run(birds, [player], player, 0.5);
  const anchorX = birds.birds[0].x;
  // A car drives past at 15 m/s.
  const c = car(-30, 2, 15, 0);
  run(birds, [player, c], player, 3);
  assert(birds.birds.some((b) => b.flying && b.z > 1), 'flying');
  c.vx = 0; c.x = -200;
  run(birds, [player, c], player, 25);
  for (const b of birds.birds) {
    assert(!b.flying && b.z === 0, 'landed');
    assert(Math.abs(b.x - anchorX) < 40, `near its spot: ${b.x.toFixed(1)}`);
  }
});
