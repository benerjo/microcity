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
 * The map screen's discovery log (M21): the places found, by kind, with counts
 * ("Dealers 1/7"). L opens it; Left / Right change the filter, Up / Down move,
 * Enter sets the waypoint, T travels to a visited place, L or Esc returns to the map.
 */

/** Filters: [key, title, POI kinds]; counts come from the discovery (gameplay kinds). */
const FILTERS = [
  ['all', 'All', null],
  ['home', 'Homes', ['garage']],
  ['race', 'Races', ['race', 'tour']],
  ['dealer', 'Dealers', ['dealer']],
  ['workshop', 'Workshops', ['workshop']],
  ['police', 'Police', ['police']],
  ['unknown', 'Places left', ['unknown']],
];

/**
 * @param {{ onPick: (poi: any) => void, onTravel?: (poi: any) => void, onFilter?: (key: string) => void }} deps onPick: Enter on
 *   a place; onFilter: Left / Right changed the filter (the map shows the same kind)
 */
export function createMapList({ onPick, onTravel = null, onFilter = () => {} }) {
  const el = document.createElement('div');
  el.className = 'map-list';
  let filter = 0;
  let sel = 0;
  let active = false;
  /** @type {any[]} */
  let all = [];
  let counts = {};

  const shown = () => {
    const kinds = FILTERS[filter][2];
    return all.filter((p) => (kinds ? kinds.includes(p.kind) : ['garage', 'race', 'tour', 'dealer', 'workshop', 'police', 'unknown'].includes(p.kind)));
  };

  function render() {
    const tabs = FILTERS.map(([key, title], i) => {
      const c = counts[key];
      const n = c ? ` ${c.found}/${c.total}` : '';
      return `<span class="${i === filter ? 'on' : ''}">${title}${n}</span>`;
    }).join('');
    const items = shown();
    sel = Math.max(0, Math.min(sel, items.length - 1));
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const rows = items.length
      ? items.map((p, i) => `<li class="${active && i === sel ? 'sel' : ''}">${esc(p.label)}${onTravel && p.visited ? ' · fast travel' : ''}</li>`).join('')
      : '<li class="none">Nothing found yet: drive around</li>';
    el.innerHTML = `<div class="tabs">${tabs}</div>${active ? `<ul>${rows}</ul>` : ''}`
      + `<div class="hint">${active ? `<b>←→</b> filter · <b>↑↓</b> choose · <b>Enter</b> marker${onTravel ? ' · <b>T</b> travel' : ''} · <b>L</b> back` : '<b>L</b> list of places'}</div>`;
    el.querySelector('li.sel')?.scrollIntoView({ block: 'nearest' });
  }

  return {
    el,
    get active() { return active; },
    /** @param {any[]} pois the map's points of interest @param {Record<string, { found: number, total: number }>} c */
    set(pois, c) {
      all = pois.filter((p) => p.label).sort((a, b) => a.label.localeCompare(b.label));
      counts = { ...c, all: undefined };
      render();
    },
    /** Follow the map's filter: a kind the list has, else all. @param {string} key */
    setFilter(key) {
      const i = FILTERS.findIndex(([k]) => k === key);
      filter = Math.max(0, i);
      sel = 0;
      render();
    },
    toggle() {
      active = !active;
      render();
    },
    /** A key while the list is open: true when it was the list's. @param {string} code */
    key(code) {
      if (!active) return false;
      const items = shown();
      if (code === 'ArrowUp' || code === 'KeyW') sel = Math.max(0, sel - 1);
      else if (code === 'ArrowDown' || code === 'KeyS') sel = Math.min(items.length - 1, sel + 1);
      else if (code === 'ArrowLeft' || code === 'KeyA') { filter = (filter + FILTERS.length - 1) % FILTERS.length; sel = 0; onFilter(FILTERS[filter][0]); }
      else if (code === 'ArrowRight' || code === 'KeyD') { filter = (filter + 1) % FILTERS.length; sel = 0; onFilter(FILTERS[filter][0]); }
      else if (code === 'Enter' || code === 'NumpadEnter') { if (items[sel]) onPick(items[sel]); }
      else if (code === 'KeyT' && onTravel) { if (items[sel]) onTravel(items[sel]); }
      else if (code === 'KeyL' || code === 'Escape') active = false;
      else return false;
      render();
      return true;
    },
  };
}
