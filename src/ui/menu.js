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
 * Start menu (DOM) over the island map (menu-map.js): "Continue", then two tabs.
 * - Races: the races open to the player as a list grouped by town (the island tour
 *   first) and on the map; locked races are not shown, one line under the list tells
 *   what opens the next tier. Arrows move through the list, Enter (or the card's button,
 *   or a double click) starts the focused race, whose card (race-card.js) shows on the
 *   right. The map zooms on the focused race's town (Z: island).
 * - Free roam: towns, the player's garages and the address search (Nominatim).
 * The career line with "New career" (asks twice) closes the panel.
 *
 * Keys: Up / Down (W / S) move, Enter starts, Left / Right (or R / F) switch tabs,
 * C continues, Z zooms the map out and back.
 */
import { createMenuMap } from './menu-map.js';
import { showRaceCard, drawRoutePreview } from './race-card.js';

const KEYS = {
  races: '<kbd>↑</kbd><kbd>↓</kbd> race · <kbd>Enter</kbd> start · <kbd>←</kbd><kbd>→</kbd> tabs · <kbd>Z</kbd> map · <kbd>C</kbd> continue',
  roam: '<kbd>↑</kbd><kbd>↓</kbd> choose · <kbd>Enter</kbd> drive · <kbd>←</kbd><kbd>→</kbd> tabs · <kbd>C</kbd> continue',
};

/**
 * @typedef {{ def: any, title: string, kind: string, card: any, featured: boolean, why: string }} MenuRace
 *   why: '' or why it cannot start now (entry fee); card: race-board.js raceCard
 * @typedef {{ lat: number, lon: number, label: string }} Place
 */

/**
 * @param {object} opts
 * @param {HTMLElement} opts.el the #menu element (index.html)
 * @param {{ search: (q: string) => Promise<Place[]> }} opts.geocoder
 * @param {(place: Place) => void} opts.onPick start driving at a place
 * @param {(def: any) => void} opts.onStart start a race
 * @param {(def: any) => ({ points: number[][], loop: boolean } | null | Promise<{ points: number[][], loop: boolean } | null>)} opts.routeOf
 *   the route shape of a race ([lat, lon] points) for the map and the card preview
 * @param {() => void} [opts.onNewCareer] erase the career (after a second press)
 * @param {() => void} [opts.onOptions] the settings (sound, camera, scenery, controls)
 */
export function createMenu({ el, geocoder, onPick, onStart, routeOf, onNewCareer = () => {}, onOptions = () => {} }) {
  const $ = (sel) => /** @type {any} */ (el.querySelector(sel));
  const map = createMenuMap({ canvas: $('canvas.map') });
  const panel = $('.panel');
  const cardEl = $('.race-card');
  const list = $('.race-list');
  const form = $('form');
  const input = $('#address');
  const results = $('#results');
  const searchButton = $('form button[type="submit"]');
  const continueButton = $('#continue');
  const note = $('.note');
  const tabs = [...el.querySelectorAll('.tabs button')];
  const keysEl = $('.keys');
  const legend = $('.legend');
  const newCareer = $('#new-career');
  const NEW_CAREER = 'New career';

  let open = false;
  /** @type {MenuRace[]} */
  let races = [];
  /** @type {MenuRace | null} */
  let selected = null;
  /** The race whose card is shown. */
  /** @type {MenuRace | null} */
  let shown = null;
  /** @type {Place | null} */
  let continueAt = null;
  let tab = 'races';
  /** '' or what opens the next tier (its races are hidden). */
  let nextTier = '';
  const routes = new Map();

  newCareer.textContent = NEW_CAREER;
  const resetNewCareer = () => {
    newCareer.textContent = NEW_CAREER;
    newCareer.classList.remove('danger');
  };
  newCareer.addEventListener('click', () => {
    if (newCareer.textContent === NEW_CAREER) {
      newCareer.textContent = 'Erase my career? Press again to confirm';
      newCareer.classList.add('danger');
      return;
    }
    resetNewCareer();
    onNewCareer();
  });
  newCareer.addEventListener('blur', resetNewCareer);
  continueButton.addEventListener('click', () => { if (continueAt) onPick(continueAt); });
  $('#options').addEventListener('click', () => onOptions());

  function setTab(name, focus = true) {
    tab = name;
    for (const b of tabs) {
      const on = b.dataset.tab === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    }
    $('.tab-races').hidden = name !== 'races';
    $('.tab-roam').hidden = name !== 'roam';
    keysEl.innerHTML = KEYS[name];
    // Free roam: no race card, the map gets the room.
    cardEl.hidden = name !== 'races' || !shown;
    if (name !== 'races') map.setFocus(null, null);
    layout();
    if (!focus) return;
    if (name === 'races') { select(selected, true); layout(); }
    else $('.tab-roam button')?.focus();
  }
  for (const b of tabs) b.addEventListener('click', () => setTab(b.dataset.tab));

  /** The route of a race, loaded once (tours fetch their pre-computed route). */
  function route(def) {
    if (routes.has(def)) return routes.get(def);
    const r = Promise.resolve(routeOf(def)).catch(() => null);
    routes.set(def, r);
    return r;
  }

  /** Show a race's card and route (does not move the focus). */
  function preview(race) {
    if (!race) { cardEl.hidden = true; map.setFocus(null, null); return; }
    showRaceCard(cardEl, race, () => start(race));
    drawRoutePreview(cardEl, null);
    route(race.def).then((r) => {
      if (shown !== race) return;
      drawRoutePreview(cardEl, r);
      map.setFocus(race.def, r);
    });
    shown = race;
    map.setFocus(race.def, null);
  }

  const buttons = () => /** @type {any[]} */ ([...list.querySelectorAll('button.race')]);

  /** Make a race the focused one: list focus, card, pin. */
  function select(race, focus) {
    if (!race) return;
    selected = race;
    const own = buttons().find((b) => b.races.includes(race));
    for (const b of buttons()) b.classList.toggle('selected', b === own);
    if (focus) own?.focus();
    preview(race);
  }

  function start(race) {
    if (race.card.locked || race.why) return;
    onStart(race.def);
  }

  /** A list line. @param {MenuRace} race */
  function raceButton(race) {
    const b = /** @type {any} */ (document.createElement('button'));
    b.type = 'button';
    b.className = `race s-${race.card.state}`;
    b.race = race;
    b.races = [race];
    const badge = race.featured ? '<span class="featured">Start here</span>' : '';
    const medal = race.card.medal ? `<span class="medal-dot m${race.card.medal}"></span>` : '';
    b.innerHTML = `<span class="pin t${race.card.tier}"></span><span class="text"><span class="title"></span>`
      + `<span class="detail"></span></span>${medal}${badge}`;
    b.querySelector('.title').textContent = shortTitle(race);
    b.querySelector('.detail').textContent = race.kind;
    b.addEventListener('focus', () => { if (selected !== race) select(race, false); });
    b.addEventListener('click', () => select(race, true));
    b.addEventListener('dblclick', () => start(race));
    return b;
  }

  /** "Limassol · Seafront" in the Limassol group: "Seafront". */
  function shortTitle(race) {
    const town = race.def.town || '';
    return town && race.title.startsWith(`${town} · `) ? race.title.slice(town.length + 3) : race.title;
  }

  /** The list: the tour first, then each town; the line about the next tier last. */
  function listItems() {
    const towns = [];
    for (const r of races) {
      const name = r.def.tour ? '' : r.def.town || '';
      let t = towns.find((x) => x.name === name);
      if (!t) towns.push((t = { name, races: [] }));
      t.races.push(r);
    }
    towns.sort((a, b) => (a.name === '' ? -1 : b.name === '' ? 1 : 0));
    const out = [];
    for (const t of towns) {
      const h = document.createElement('div');
      h.className = 'town';
      h.textContent = t.name || 'Island tour';
      out.push(h);
      for (const r of t.races) out.push(raceButton(r));
    }
    if (nextTier) {
      const p = document.createElement('p');
      p.className = 'next-tier';
      p.textContent = nextTier;
      out.push(p);
    }
    return out;
  }

  function placeButton(place, cls = 'place') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = place.label;
    b.addEventListener('click', () => onPick(place));
    return b;
  }

  function message(text, cls = 'info') {
    const li = document.createElement('li');
    li.className = cls;
    li.textContent = text;
    results.replaceChildren(li);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    searchButton.disabled = true;
    message('Searching…');
    try {
      const found = await geocoder.search(q);
      if (!found.length) {
        message('No place found. Try a city name or a full address.', 'error');
        return;
      }
      results.replaceChildren(...found.map((place) => {
        const li = document.createElement('li');
        li.append(placeButton(place, 'result'));
        return li;
      }));
      results.querySelector('button')?.focus();
    } catch (err) {
      message(`Search failed: ${err.message}`, 'error');
    } finally {
      searchButton.disabled = false;
    }
  });

  /** Move the focus to the next (+1) or previous (-1) line of the race list, or roam button. */
  function move(step) {
    if (tab === 'races') {
      const all = buttons();
      if (!all.length) return;
      const i = all.findIndex((b) => b.races.includes(selected));
      select(all[Math.max(0, Math.min(all.length - 1, i < 0 ? 0 : i + step))].race, true);
      return;
    }
    const items = [...el.querySelectorAll('.tab-roam button, .tab-roam input')];
    const i = items.indexOf(document.activeElement);
    items[Math.max(0, Math.min(items.length - 1, i < 0 ? 0 : i + step))]?.focus();
  }

  window.addEventListener('keydown', (e) => {
    if (!open) return;
    const typing = document.activeElement === input;
    if (typing && e.code !== 'ArrowDown' && e.code !== 'Escape') return;
    if (typing && e.code === 'Escape') { input.blur(); return; }
    const keys = {
      ArrowUp: () => move(-1), KeyW: () => move(-1),
      ArrowDown: () => move(1), KeyS: () => move(1),
      ArrowLeft: () => setTab('races'), KeyR: () => setTab('races'),
      ArrowRight: () => setTab('roam'), KeyF: () => setTab('roam'),
      KeyC: () => continueButton.click(),
      KeyZ: () => { if (tab === 'races') map.setOverview(!map.overview); },
      Enter: () => { if (tab === 'races' && selected) start(selected); },
      NumpadEnter: () => { if (tab === 'races' && selected) start(selected); },
    };
    const fn = keys[e.code];
    if (!fn) return;
    // Enter on a focused button that is not a race (tabs, garages, New career) clicks it.
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && document.activeElement?.tagName === 'BUTTON'
      && !document.activeElement.classList.contains('race')) return;
    e.preventDefault();
    fn();
  });

  $('canvas.map').addEventListener('click', (e) => {
    const r = e.target.getBoundingClientRect();
    const def = map.pinAt(e.clientX - r.left, e.clientY - r.top);
    const race = def && races.find((x) => x.def === def);
    if (!race) return;
    setTab('races', false);
    map.setOverview(false);
    select(race, true);
  });

  function layout() {
    if (!open) return;
    const left = panel.getBoundingClientRect().right;
    const right = cardEl.hidden ? 0 : window.innerWidth - cardEl.getBoundingClientRect().left;
    legend.style.left = `${Math.round(left + 16)}px`;
    legend.hidden = tab !== 'races' || !races.length;
    map.layout(left, right);
  }
  window.addEventListener('resize', layout);

  return {
    get open() { return open; },
    /**
     * @param {{ source: any, races: MenuRace[], focus: any, places: Place[], homes: Place[],
     *   continueAt: Place | null, career: string, note?: string }} m
     */
    show(m) {
      open = true;
      el.hidden = false;
      // Only the races open to the player; the lowest locked tier says how to open it.
      races = m.races.filter((r) => r.card.state !== 'locked');
      const locked = m.races.filter((r) => r.card.state === 'locked').sort((a, b) => a.card.tier - b.card.tier);
      const hidden = locked.filter((r) => r.card.tier === locked[0]?.card.tier).length;
      nextTier = locked.length
        ? `${hidden} more tier-${locked[0].card.tier} race${hidden > 1 ? 's' : ''}: ${locked[0].card.locked.charAt(0).toLowerCase()}${locked[0].card.locked.slice(1)}`
        : '';
      routes.clear();
      map.setSource(m.source);
      map.setGarages(m.homes);
      list.replaceChildren(...listItems());
      // Pins in list order (a town's pins are laid out in that order).
      map.setPins(buttons().flatMap((bt) => bt.races).map((r) => ({
        def: r.def, tier: r.card.tier, state: r.card.state, featured: r.featured, medal: r.card.medal, title: r.title,
      })));
      $('.tab-races .empty').hidden = races.length > 0;
      $('#places').replaceChildren(...m.places.map((p) => placeButton(p)));
      $('#homes').replaceChildren(...m.homes.map((p) => placeButton(p)));
      $('.homes-title').hidden = !m.homes.length;
      continueAt = m.continueAt;
      continueButton.hidden = !continueAt;
      continueButton.innerHTML = continueAt ? `Continue <small>${continueAt.label.replace(/[&<>]/g, '')}</small> <kbd>C</kbd>` : '';
      $('#career').textContent = m.career;
      note.hidden = !m.note;
      note.textContent = m.note || '';
      results.replaceChildren();
      selected = races.find((r) => r.def === m.focus) || null;
      setTab(races.length ? 'races' : 'roam', false);
      cardEl.hidden = !selected;
      layout();
      if (selected) select(selected, true); else $('.tab-roam button')?.focus();
      layout();
    },
    /** Start at a place, as if picked in the menu. @param {Place} place */
    pick(place) {
      onPick(place);
    },
    hide() {
      open = false;
      el.hidden = true;
    },
  };
}
