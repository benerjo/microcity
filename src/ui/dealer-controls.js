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
 * Car dealers (M22): stopped on the forecourt of a found dealer, Enter opens its screen
 * (ui/shop-screen.js shell). A maker's dealer: its models, then a model's page (stat bars
 * against the car being driven, the maker's six colours, livery and wheel options, Buy).
 * A used lot: this session's pre-owned cars. Both buy parked cars back (sell, 60 %).
 * A bought car goes to the nearest owned home with a free place.
 */
import { CAR_MODELS, CARS_CONFIG, modelOf, sellPrice, tuningOf, noUpgrades, usedStock } from '../gameplay/cars.js';
import { makerOf } from '../gameplay/makers.js';
import { carPrice } from '../gameplay/career.js';
import { formatMoney } from '../gameplay/economy.js';
import { propertyOf } from '../gameplay/properties.js';
import { createCarPreview } from './car-preview.js';

/** The stat bars: [tuning field, label]; scaled on the best new car of the catalogue. */
const STATS = [['maxSpeed', 'Top speed'], ['accel', 'Acceleration'], ['grip', 'Grip'], ['brake', 'Brakes']];
const fresh = (model) => tuningOf({ model, upgrades: noUpgrades(), damage: 0 });
const BEST = Object.fromEntries(STATS.map(([k]) => [k, Math.max(...CAR_MODELS.map((m) => fresh(m.id)[k]))]));

/**
 * Bars of a car against the one being driven: green where it gains, red where it loses.
 * @param {any} t the car's tuning @param {any} cur the current car's tuning
 */
function statBars(t, cur) {
  const box = document.createElement('div');
  box.className = 'stats';
  for (const [k, label] of STATS) {
    const row = document.createElement('div');
    const name = document.createElement('span');
    name.textContent = label;
    const bar = document.createElement('span');
    bar.className = 'bar';
    const base = document.createElement('i');
    const diff = document.createElement('i');
    const a = Math.min(t[k], cur[k]) / BEST[k], b = Math.max(t[k], cur[k]) / BEST[k];
    base.style.width = `${a * 100}%`;
    diff.style.left = `${a * 100}%`;
    diff.style.width = `${(b - a) * 100}%`;
    diff.className = t[k] >= cur[k] ? 'gain' : 'loss';
    bar.append(base, diff);
    const val = document.createElement('span');
    val.textContent = k === 'maxSpeed' ? `${Math.round(t[k] * 3.6)} km/h` : t[k].toFixed(1);
    row.append(name, bar, val);
    box.append(row);
  }
  return box;
}

/**
 * @param {{ shop: ReturnType<import('./shop-screen.js').createShopScreen>, career: any,
 *   discovery: ReturnType<import('./discovery-controls.js').createDiscoveryControls>,
 *   input: any, properties: any[] }} deps properties: the map's homes (properties.js)
 */
export function createDealerControls({ shop, career, discovery, input, properties }) {
  /** The used lots' stock changes every session. */
  let seed = 1;
  /** Cars bought off a used lot this session (lot id -> model ids). */
  let sold = new Map();

  /** The owned home with a free place nearest to a place, or null. */
  function homeFor(place) {
    const pos = (pid) => discovery.places.find((p) => p.id === `home:${pid}`);
    return career.freeHome((pid) => {
      const h = pos(pid);
      return h ? Math.hypot(h.x - place.x, h.y - place.y) : Infinity;
    });
  }
  const homeName = (pid) => properties.find((p) => p.id === pid)?.name || propertyOf(pid)?.name || 'home';

  /** Sell rows: every parked car, wherever it is parked. */
  function sellSection(ui) {
    const parked = career.cars.filter((c) => c.garage !== null);
    return ui.section('Sell a parked car (60 % of what it cost)',
      ...(parked.length ? parked.map((c) => ui.row([modelOf(c.model).name, `parked at ${homeName(c.garage)}`],
        ui.button(`Sell ${formatMoney(sellPrice(c))}`, () => ui.act(() => career.sellCar(c.id), `${modelOf(c.model).name} sold`))))
        : [ui.row(['No parked car: the car you drive cannot be sold'])]));
  }

  /** The buy button: the price, "need $x", or no room. */
  function buyButton(ui, place, price, label, buy) {
    const home = homeFor(place);
    if (!home) return ui.button('No room: your homes are full', () => {}, true);
    if (price > career.money) return ui.button(`Need ${formatMoney(price - career.money)} more`, () => {}, true);
    return ui.button(`${label} ${formatMoney(price)}`, () => ui.act(() => buy(home), `Bought: parked at ${homeName(home)}`));
  }

  /** Another page of the screen: the focus goes back to its first button. */
  function go() {
    /** @type {HTMLElement} */ (document.activeElement)?.blur?.();
    shop.render();
  }

  function showMaker(place) {
    const maker = makerOf(place.garage.maker);
    /** null: the list; else the model being looked at and its choices. */
    let pick = null;
    shop.show(`${place.label} · ${place.town}`, (ui) => {
      const cur = tuningOf(career.current);
      if (!pick) {
        const list = ui.section(`${maker.name}: ${maker.tag.toLowerCase()}`,
          ...CAR_MODELS.filter((m) => m.maker === maker.id).map((m) => ui.row([m.short, `${m.body} · ${Math.round(fresh(m.id).maxSpeed * 3.6)} km/h`],
            ui.button(`${formatMoney(m.price)} · look`, () => { pick = { model: m, paint: 0, livery: false, wheels: false }; go(); }))));
        return [list, sellSection(ui)];
      }
      const m = pick.model;
      const previewCar = { model: m.id, paint: pick.paint, livery: pick.livery, wheels: pick.wheels };
      const head = ui.section(`${m.name} · ${m.body}`, createCarPreview(previewCar),
        ui.row([`"${m.line}"`, m.damageFactor ? `takes ${Math.round(m.damageFactor * 100)} % of the damage` : '']),
        statBars(fresh(m.id), cur));
      const swatches = maker.palette.map((hex, i) => {
        const b = ui.button(maker.colours[i], () => { pick.paint = i; shop.render(); });
        b.className = `swatch${pick.paint === i ? ' on' : ''}`;
        b.style.setProperty('--swatch', hex);
        return b;
      });
      const colour = ui.section('Colour (free)', ui.row([maker.colours[pick.paint]], ...swatches));
      const toggle = (key, name, price) => ui.button(`${pick[key] ? '✓ ' : ''}${name} +${formatMoney(price)}`, () => { pick[key] = !pick[key]; shop.render(); });
      const options = ui.section('Options (looks only)', ui.row(['Livery and wheels'],
        toggle('livery', 'Livery', CARS_CONFIG.liveryPrice), toggle('wheels', 'Wheel style', CARS_CONFIG.wheelsPrice)));
      const opts = { paint: pick.paint, livery: pick.livery, wheels: pick.wheels };
      const buy = ui.section('Buy', ui.row([`${m.name}, ${maker.colours[pick.paint]}`],
        buyButton(ui, place, carPrice(m, opts), 'Buy', (home) => career.buyCar(m.id, home, opts)),
        ui.button('Back', () => { pick = null; go(); })));
      return [head, colour, options, buy];
    }, () => (homeFor(place) ? '' : 'Your homes are full: sell a parked car first.'));
  }

  function showUsed(place) {
    shop.show(`${place.label} · ${place.town}`, (ui) => {
      const cur = tuningOf(career.current);
      const gone = sold.get(place.id) || [];
      const stock = usedStock(place.id, seed).filter((c) => !gone.includes(c.model));
      const cars = ui.section('Pre-owned cars (a tired engine, a low price)',
        ...(stock.length ? stock.flatMap((c) => {
          const m = modelOf(c.model);
          const t = tuningOf({ model: c.model, upgrades: noUpgrades(), damage: 0, wear: c.wear });
          return [createCarPreview({ model: c.model, wear: c.wear }),
            ui.row([m.name, `${m.body} · engine at ${Math.round(c.wear * 100)} % · new ${formatMoney(m.price)}`],
              buyButton(ui, place, c.price, 'Buy', (home) => {
                const why = career.buyCar(c.model, home, { used: { wear: c.wear, price: c.price } });
                if (!why) sold.set(place.id, [...gone, c.model]);
                return why;
              })), statBars(t, cur)];
        }) : [ui.row(['Sold out: come back another day'])]));
      return [cars, sellSection(ui)];
    }, () => (homeFor(place) ? '' : 'Your homes are full: sell a parked car first.'));
  }

  return {
    /** A new game session: the used lots have new stock. @param {number} sessionSeed */
    newSession(sessionSeed) {
      seed = sessionSeed >>> 0;
      sold = new Map();
    },

    /** Free driving, every step: Enter on a dealer's forecourt opens it. */
    update(car) {
      if (!input.actionPressed('enter')) return;
      const p = discovery.workshopAt(car, 'dealer');
      if (!p) return;
      car.vx = car.vy = car.speed = 0;
      if (p.garage?.used) showUsed(p);
      else showMaker(p);
    },

    /** Prompt on a forecourt, or ''. */
    hint(car) {
      const p = discovery.workshopAt(car, 'dealer');
      return p ? `<b>${p.label}</b> · ${p.town} — <b>Enter</b> to look at the cars` : '';
    },
  };
}
