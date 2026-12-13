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
 * car being driven, the cars parked here (drive one: the current car takes its place;
 * sell), and the dealer (buy a car into this home) until the dealers of the makers
 * milestone. Repairs and upgrades are at the workshops (ui/workshop-controls.js).
 */
import { CAR_MODELS, modelOf, sellPrice, tuningOf, noUpgrades } from '../gameplay/cars.js';
import { formatMoney } from '../gameplay/economy.js';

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
        const driving = ui.section(`Driving: ${modelOf(cur.model).name}`,
          ui.row([specs(tuningOf(cur)), cur.damage > 0 ? `${Math.round(cur.damage * 100)}% damage: repair it at a workshop` : 'no damage']));
        const parked = career.carsIn(property.id);
        const space = career.space(property.id);
        const here = ui.section(`Parked here (${parked.length}/${property.capacity})`,
          ...(parked.length ? parked.map((c) => ui.row([modelOf(c.model).name, specs(tuningOf(c))],
            ui.button('Drive', () => ui.act(() => career.switchTo(c.id), `Now driving the ${modelOf(c.model).name}`, () => onCarChanged('switch'))),
            ui.button(`Sell ${formatMoney(sellPrice(c))}`, () => ui.act(() => career.sellCar(c.id), `${modelOf(c.model).name} sold`)))) : [ui.row(['No car parked here'])]));
        const dealer = ui.section('Dealer',
          ...[...CAR_MODELS].sort((a, b) => a.price - b.price).map((m) => ui.row([m.name, specs(tuningOf({ model: m.id, upgrades: noUpgrades(), damage: 0 }))],
            ui.button(`Buy ${formatMoney(m.price)}`, () => ui.act(() => career.buyCar(m.id, property.id), `${m.name} bought, parked here`),
              space <= 0 || m.price > career.money))));
        return [driving, here, dealer];
      }, () => (career.space(property.id) <= 0 ? 'Home full: sell a car to buy another one here.' : ''));
    },
  };
}
