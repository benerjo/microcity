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
/**
 * A small, static preview using the same vector vehicle renderer as the game world.
 */
import { drawVehicle } from '../render/sprites.js';
import { modelOf, noUpgrades, tuningOf } from '../gameplay/cars.js';
import { paintHex, paintName } from '../gameplay/makers.js';

const PREVIEW = { width: 180, height: 78, padding: 18, maxPixelRatio: 2 };

/**
 * Draw an owned or prospective car with its chosen paint and cosmetic options.
 * @param {{ model: string, paint?: number|string, livery?: boolean, wheels?: boolean,
 *   upgrades?: Record<string, number>, damage?: number, wear?: number }} car
 * @returns {HTMLCanvasElement}
 */
export function createCarPreview(car) {
  const model = modelOf(car.model);
  const canvas = document.createElement('canvas');
  const ratio = Math.min(window.devicePixelRatio || 1, PREVIEW.maxPixelRatio);
  canvas.className = 'car-preview';
  canvas.width = Math.round(PREVIEW.width * ratio);
  canvas.height = Math.round(PREVIEW.height * ratio);
  canvas.style.width = `${PREVIEW.width}px`;
  canvas.style.height = `${PREVIEW.height}px`;
  const options = [
    model.name,
    `${paintName(model, car.paint)} paint`,
    ...(car.livery ? ['livery'] : []),
    ...(car.wheels ? ['sport wheels'] : []),
  ];
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', options.join(', '));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create a 2D context for the car preview');
  const tuning = tuningOf({
    model: car.model,
    upgrades: car.upgrades || noUpgrades(),
    damage: car.damage || 0,
    wear: car.wear,
  });
  const scale = Math.min(
    (PREVIEW.width - PREVIEW.padding * 2) / tuning.length,
    (PREVIEW.height - PREVIEW.padding) / tuning.width,
  );
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.translate(PREVIEW.width / 2, PREVIEW.height / 2);
  ctx.scale(scale, scale);
  drawVehicle(ctx, { x: 0, y: 0, angle: 0 }, {
    type: model.type,
    look: model.look,
    color: paintHex(model, car.paint),
    livery: !!car.livery,
    wheels: !!car.wheels,
    tuning,
  }, { damage: car.damage || 0 });
  return canvas;
}
