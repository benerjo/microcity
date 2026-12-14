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
 * Workshops (M21): stopped on the forecourt of a found workshop, Enter opens the
 * workshop screen (ui/shop-screen.js shell): the repair at the top (partial when the
 * money is short; broke with one car, a free repair of half the damage once a session),
 * then the upgrades, at the tuning shops only (one per city).
 */
import { UPGRADES, CARS_CONFIG, modelOf, upgradeCost, repairCost, tuningOf } from '../gameplay/cars.js';
import { formatMoney } from '../gameplay/economy.js';
import { specs } from './garage.js';

const UPGRADE_FIELDS = {
  maxSpeed: 'top speed', accel: 'acceleration', grip: 'grip',
  handbrakeGrip: 'handbrake grip', brake: 'braking',
};

/** Description of the next level's total contribution, relative to the stock car.
 * @param {string} kind @param {number} level current level @returns {string} */
export function upgradeDescription(kind, level) {
  const spec = UPGRADES[kind];
  if (!spec) throw new Error(`Unknown upgrade "${kind}"`);
  const next = Math.min(CARS_CONFIG.upgradeMax, level + 1);
  const effects = Object.entries(spec).filter(([field]) => field !== 'name')
    .map(([field, amount]) => `${UPGRADE_FIELDS[field]} +${Math.round(amount * next * 100)}%`).join(', ');
  return `${level >= CARS_CONFIG.upgradeMax ? 'Max' : 'Next'} level ${next}/${CARS_CONFIG.upgradeMax}: ${effects}`;
}

/**
 * @param {{ shop: ReturnType<import('./shop-screen.js').createShopScreen>, career: any,
 *   discovery: ReturnType<import('./discovery-controls.js').createDiscoveryControls>,
 *   input: any, onCarChanged: (what: 'switch' | 'tuning') => void }} deps
 */
export function createWorkshopControls({ shop, career, discovery, input, onCarChanged }) {
  /** The free repair was given this session. */
  let charityUsed = false;

  function show(place) {
    const tuning = !!place.garage?.tuning;
    shop.show(`${place.label} · ${place.town}`, (ui) => {
      const cur = career.current;
      const cost = repairCost(cur);
      const broke = career.money <= 0 && career.cars.length === 1;
      const repairButton = cost && broke && !charityUsed
        ? ui.button('Free repair (half)', () => ui.act(() => career.charityRepair(), 'Repaired for free: drive carefully', () => { charityUsed = true; onCarChanged('tuning'); }))
        : ui.button(cost ? `Repair ${formatMoney(cost)}${career.money < cost ? ' (partial)' : ''}` : 'Repaired',
          () => ui.act(() => career.repair(), career.money >= cost ? 'Repaired' : 'Partly repaired', () => onCarChanged('tuning')), !cost || career.money <= 0);
      const repair = ui.section(`Repair: ${modelOf(cur.model).name}`,
        ui.row([cur.damage > 0 ? `${Math.round(cur.damage * 100)}% damage` : 'no damage', specs(tuningOf(cur))], repairButton));
      if (!tuning) return [repair, ui.section('Upgrades', ui.row(['Upgrades are fitted at the tuning shops, one in each city']))];
      const upgrades = ui.section('Upgrades · each part’s bonus relative to stock',
        ...Object.entries(UPGRADES).map(([kind, u]) => {
          const level = cur.upgrades[kind] || 0;
          const price = upgradeCost(cur.model, level);
          const dots = '●'.repeat(level) + '○'.repeat(CARS_CONFIG.upgradeMax - level);
          return ui.row([u.name, dots, upgradeDescription(kind, level)],
            ui.button(price === null ? 'Max' : `Upgrade ${formatMoney(price)}`,
              () => ui.act(() => career.upgrade(kind), `${u.name} upgraded`, () => onCarChanged('tuning')), price === null || price > career.money));
        }));
      return [repair, upgrades];
    });
  }

  return {
    /** A new game session: the free repair is offered again. */
    newSession() { charityUsed = false; },

    /** Free driving, every step: Enter on a forecourt opens the workshop. */
    update(car) {
      if (!input.actionPressed('enter')) return;
      const p = discovery.workshopAt(car);
      if (!p) return;
      car.vx = car.vy = car.speed = 0;
      show(p);
    },

    /** Prompt on a forecourt, or ''. */
    hint(car) {
      const p = discovery.workshopAt(car);
      if (!p) return '';
      const cost = repairCost(career.current);
      return `<b>${p.label}</b> · ${p.town}${cost ? ` · repair ${formatMoney(cost)}` : ''} — <b>Enter</b> to open`;
    },
  };
}
