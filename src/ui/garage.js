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
 * Garage screen (DOM), opened at a property the player owns: the car being driven
 * (repair, upgrades), the cars parked here (drive, sell) and the dealer (buy a car into
 * this garage). Keyboard: Tab / Shift+Tab between buttons, Enter to press, Esc or
 * Backspace to close. The game is paused while it is open.
 */
import { CAR_MODELS, UPGRADES, CARS_CONFIG, modelOf, upgradeCost, repairCost, sellPrice, tuningOf, noUpgrades } from '../gameplay/cars.js';
import { formatMoney } from '../gameplay/economy.js';

/**
 * @param {{ el: HTMLElement, career: ReturnType<import('../gameplay/career.js').createCareer>,
 *   onCarChanged: (what: 'switch' | 'tuning') => void, onClose: () => void }} deps
 */
export function createGarage({ el, career, onCarChanged, onClose }) {
  let property = null;
  let message = '';
  let messageCls = '';

  function close() {
    if (!property) return;
    property = null;
    el.hidden = true;
    el.replaceChildren();
    onClose();
  }

  el.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      close();
    }
    e.stopPropagation(); // not a game key while the garage is open
  });

  /** Run an operation; show its refusal, or redraw. */
  function act(fn, done, change) {
    const why = fn();
    message = why || done;
    messageCls = why ? 'error' : 'ok';
    if (!why && change) onCarChanged(change);
    render();
  }

  function button(text, fn, disabled = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.disabled = disabled;
    b.addEventListener('click', fn);
    return b;
  }
  function row(cells, ...buttons) {
    const r = document.createElement('div');
    r.className = 'row';
    for (const c of cells) {
      const span = document.createElement('span');
      span.textContent = c;
      r.append(span);
    }
    const right = document.createElement('span');
    right.className = 'buttons';
    right.append(...buttons);
    r.append(right);
    return r;
  }
  function section(title, ...children) {
    const s = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = title;
    s.append(h, ...children);
    return s;
  }

  /** "150 km/h, 0-100 6.2 s" for a car's tuning. */
  function specs(t) {
    const kmh = Math.round(t.maxSpeed * 3.6);
    return `${kmh} km/h · accel ${t.accel.toFixed(1)} · grip ${t.grip.toFixed(1)}`;
  }

  function render() {
    const focused = document.activeElement && el.contains(document.activeElement)
      ? [...el.querySelectorAll('button')].indexOf(document.activeElement) : 0;
    const money = career.money;
    const cur = career.current;
    const curModel = modelOf(cur.model);
    const head = document.createElement('div');
    head.className = 'head';
    head.textContent = `${property.name} · ${property.town}`;
    const cash = document.createElement('div');
    cash.className = 'cash';
    cash.textContent = formatMoney(money);

    const repair = repairCost(cur);
    const driving = section(`Driving: ${curModel.name}`,
      row([specs(tuningOf(cur)), cur.damage > 0 ? `${Math.round(cur.damage * 100)}% damage` : 'no damage'],
        button(repair ? `Repair ${formatMoney(repair)}` : 'Repaired', () => act(() => career.repair(), 'Repaired', 'tuning'), !repair)),
      ...Object.entries(UPGRADES).map(([kind, u]) => {
        const level = cur.upgrades[kind] || 0;
        const cost = upgradeCost(cur.model, level);
        const dots = '●'.repeat(level) + '○'.repeat(CARS_CONFIG.upgradeMax - level);
        return row([u.name, dots],
          button(cost === null ? 'Max' : `Upgrade ${formatMoney(cost)}`,
            () => act(() => career.upgrade(kind), `${u.name} upgraded`, 'tuning'), cost === null || cost > money));
      }));

    const parked = career.carsIn(property.id);
    const space = career.space(property.id);
    const here = section(`Parked here (${parked.length}/${property.capacity})`,
      ...(parked.length ? parked.map((c) => row([modelOf(c.model).name, specs(tuningOf(c))],
        button('Drive', () => act(() => career.switchTo(c.id), `Now driving the ${modelOf(c.model).name}`, 'switch')),
        button(`Sell ${formatMoney(sellPrice(c))}`, () => act(() => career.sellCar(c.id), `${modelOf(c.model).name} sold`)))) : [row(['No car parked here'])]));

    const dealer = section('Dealer',
      ...[...CAR_MODELS].sort((a, b) => a.price - b.price).map((m) => row([m.name, specs(tuningOf({ model: m.id, upgrades: noUpgrades(), damage: 0 }))],
        button(`Buy ${formatMoney(m.price)}`, () => act(() => career.buyCar(m.id, property.id), `${m.name} bought, parked here`),
          space <= 0 || m.price > money))));

    const msg = document.createElement('div');
    msg.className = `msg ${messageCls}`;
    msg.textContent = message || (space <= 0 ? 'Garage full: sell a car to buy another one here.' : '');
    const foot = document.createElement('div');
    foot.className = 'foot';
    foot.append(button('Close (Esc)', close));

    el.replaceChildren(head, cash, msg, driving, here, dealer, foot);
    const buttons = [...el.querySelectorAll('button:not(:disabled)')];
    const all = [...el.querySelectorAll('button')];
    const target = all[focused] && !all[focused].disabled ? all[focused] : buttons[0];
    target?.focus();
  }

  return {
    get open() { return !!property; },
    /** @param {import('../gameplay/properties.js').Property} p */
    show(p) {
      property = p;
      message = '';
      el.hidden = false;
      render();
    },
    close,
  };
}
