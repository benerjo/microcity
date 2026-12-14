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
import { CAR_MODELS, noUpgrades } from '../src/gameplay/cars.js';
import { paintName } from '../src/gameplay/makers.js';
import { createCarPreview } from '../src/ui/car-preview.js';

test('car preview: every catalogue model draws a visible vector car', () => {
  for (const model of CAR_MODELS) {
    const canvas = createCarPreview({ model: model.id, upgrades: noUpgrades(), damage: 0 });
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let visible = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) visible++;
    assert(visible > 100, `${model.id} preview has visible artwork`);
  }
});

test('car preview: selected paint and options update the vector artwork and label', () => {
  const model = CAR_MODELS[0];
  const standard = createCarPreview({ model: model.id, paint: 0, upgrades: noUpgrades(), damage: 0 });
  const custom = createCarPreview({
    model: model.id, paint: 3, livery: true, wheels: true, upgrades: noUpgrades(), damage: 0,
  });
  assert(standard.getAttribute('aria-label').includes(`${paintName(model, 0)} paint`));
  assert(custom.getAttribute('aria-label').includes(`${paintName(model, 3)} paint, livery, sport wheels`));
  const a = standard.getContext('2d').getImageData(0, 0, standard.width, standard.height).data;
  const b = custom.getContext('2d').getImageData(0, 0, custom.width, custom.height).data;
  let different = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) different++;
  assert(different > 100, `selected options change ${different} pixels`);
  assertEqual(custom.width, standard.width);
});
