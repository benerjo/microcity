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
import { cacheCovers, createMinimap, MINIMAP_CONFIG } from '../src/render/minimap.js';

test('minimap: cacheCovers checks the view square against the cache square', () => {
  assertEqual(cacheCovers(0, 0, 700, 0, 0, 350), true);
  assertEqual(cacheCovers(0, 0, 700, 300, 0, 350), true);
  assertEqual(cacheCovers(0, 0, 700, 400, 0, 350), false);
});

test('minimap: redraws the cache when the player nears its edge or the map changed', () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 100;
  const world = { list: () => [] };
  const mm = createMinimap(canvas);
  mm.draw(world, 0, 0, 0, 0);
  assertEqual(mm.stats.redraws, 1);
  mm.draw(world, 50, 0, 0, 0.1);
  assertEqual(mm.stats.redraws, 1, 'small move: cached');
  mm.invalidate();
  mm.draw(world, 50, 0, 0, 0.2);
  assertEqual(mm.stats.redraws, 1, 'throttled');
  mm.draw(world, 50, 0, 0, 0.2 + MINIMAP_CONFIG.redrawEveryS);
  assertEqual(mm.stats.redraws, 2, 'map change redrawn');
  mm.draw(world, MINIMAP_CONFIG.cacheM, 0, 0, 5);
  assertEqual(mm.stats.redraws, 3, 'moved out: re-centered');
});
