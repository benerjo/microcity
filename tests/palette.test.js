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
import { test, assert } from './runner.js';
import { DAY_CONFIG } from '../src/gameplay/daylight.js';
import { BUILDING_STYLE } from '../src/render/buildings.js';
import { STYLE } from '../src/render/ground.js';
import { MARKING_STYLE } from '../src/render/markings-render.js';
import { NIGHT_STYLE } from '../src/render/night-render.js';
import { ROOF_STYLE } from '../src/render/roof-look.js';

function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function nightColour(hex) {
  const colour = rgb(hex);
  return colour.map((channel, i) => channel * (1 - DAY_CONFIG.maxDarkness) + NIGHT_STYLE.veil[i] * DAY_CONFIG.maxDarkness);
}

function luminance(colour) {
  const linear = colour.map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('palette: sunlit land, pedestrian areas and roofs stay light and distinct', () => {
  assert(luminance(rgb(STYLE.background)) > 0.45);
  assert(luminance(rgb(STYLE.areas.pedestrian)) > 0.65);
  assert(luminance(rgb(STYLE.areas.pedestrian)) > luminance(rgb(STYLE.areas.landuse)));
  assert(ROOF_STYLE.flat.every((colour) => luminance(rgb(colour)) > 0.5));
  assert(BUILDING_STYLE.roofs.every((colour) => luminance(rgb(colour)) > 0.5));
});

test('palette: road lines keep night contrast without changing the night veil', () => {
  const road = nightColour(STYLE.road);
  for (const marking of [STYLE.marking, MARKING_STYLE.white, MARKING_STYLE.yellow]) {
    assert(contrast(nightColour(marking), road) >= 2, `${marking} remains legible at max darkness`);
  }
});
