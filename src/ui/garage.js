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
 * Home garage screen (ui/shop-screen.js shell), opened at a home the player owns: the
 * car being driven (repaint it free: its maker's colours and the special paints
 * earned), the cars parked here (drive one: the current car takes its place). Cars are
 * bought and sold at the dealers (ui/dealer-controls.js), repaired and upgraded at the
 * workshops (ui/workshop-controls.js).
 */
import { modelOf, tuningOf } from '../gameplay/cars.js';
import { makerOf, paintName, SPECIAL_PAINTS } from '../gameplay/makers.js';
import { createCarPreview } from './car-preview.js';

/** "150 km/h · accel 9.0 · grip 16.0" for a car's tuning. */
export function specs(t) {
  return `${Math.round(t.maxSpeed * 3.6)} km/h · accel ${t.accel.toFixed(1)} · grip ${t.grip.toFixed(1)}`;
}

/**
 * @param {{ shop: ReturnType<import('./shop-screen.js').createShopScreen>,
 *   career: ReturnType<import('../gameplay/career.js').createCareer>,
 *   onCarChanged: (what: 'switch' | 'tuning') => void }} deps
 */
export function createGarage({ shop, career, onCarChanged }) {
  return {
    /** @param {import('../gameplay/properties.js').Property} property */
    show(property) {
      shop.show(`${property.name} · ${property.town}`, (ui) => {
        const cur = career.current;
        const driving = ui.section(`Driving: ${modelOf(cur.model).name}`, createCarPreview(cur),
          ui.row([specs(tuningOf(cur)), cur.damage > 0 ? `${Math.round(cur.damage * 100)}% damage: repair it at a workshop` : 'no damage']));
        const model = modelOf(cur.model);
        const maker = makerOf(model.maker);
        const paints = [...maker.palette.map((hex, i) => [i, hex]), ...career.paints.map((name) => [name, SPECIAL_PAINTS[name]])];
        const swatches = paints.filter(([, hex]) => hex).map(([paint, hex]) => {
          const b = ui.button(paintName(model, paint), () => ui.act(() => career.repaint(paint), `Repainted ${paintName(model, paint)}`, () => onCarChanged('switch')));
          b.className = `swatch${(cur.paint ?? 0) === paint ? ' on' : ''}`;
          b.style.setProperty('--swatch', hex);
          return b;
        });
        const paint = ui.section('Paint (free)', ui.row([paintName(model, cur.paint)], ...swatches));
        const parked = career.carsIn(property.id);
        const here = ui.section(`Parked here (${parked.length}/${property.capacity})`,
          ...(parked.length ? parked.map((c) => ui.row([modelOf(c.model).name, specs(tuningOf(c))],
            ui.button('Drive', () => ui.act(() => career.switchTo(c.id), `Now driving the ${modelOf(c.model).name}`, () => onCarChanged('switch'))))) : [ui.row(['No car parked here'])]));
        return [driving, paint, here];
      }, () => 'Cars are bought and sold at the dealers.');
    },
  };
}
