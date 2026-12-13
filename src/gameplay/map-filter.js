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
 * Which points of interest the map screen shows: groups of POI kinds, each shown or
 * hidden. F cycles all -> one group -> the next ... -> all; a click on a legend entry
 * shows or hides its group. Pure (no DOM).
 */

/** [key, title, POI kinds (ui/map-screen.js pois)]. */
export const MAP_GROUPS = [
  ['race', 'Races', ['race', 'tour']],
  ['home', 'Homes', ['garage']],
  ['dealer', 'Dealers', ['dealer']],
  ['workshop', 'Workshops', ['workshop']],
  ['police', 'Police', ['police']],
  ['unknown', 'Places left', ['unknown']],
];

/** Group key of a POI kind, or '' (always shown). @param {string} kind */
export function groupOf(kind) {
  for (const [key, , kinds] of MAP_GROUPS) if (kinds.includes(kind)) return key;
  return '';
}

export function createMapFilter() {
  /** Hidden group keys. */
  const hidden = new Set();
  const all = MAP_GROUPS.map(([k]) => k);
  return {
    /** @param {{ kind: string }} poi */
    shows(poi) {
      const g = groupOf(poi.kind);
      return !g || !hidden.has(g);
    },
    /** @param {string} key */
    isShown(key) { return !hidden.has(key); },
    /** Show or hide one group. @param {string} key */
    toggle(key) {
      if (hidden.has(key)) hidden.delete(key); else hidden.add(key);
    },
    /** Only this group (null: all of them). @param {string | null} key */
    only(key) {
      hidden.clear();
      if (key) for (const k of all) if (k !== key) hidden.add(k);
    },
    /** The single group shown, 'all', or 'mixed'. */
    get mode() {
      if (!hidden.size) return 'all';
      const shown = all.filter((k) => !hidden.has(k));
      return shown.length === 1 ? shown[0] : 'mixed';
    },
    /** F: all -> the first group alone -> the next alone ... -> all. */
    cycle() {
      const m = this.mode;
      const i = all.indexOf(m);
      this.only(m === 'all' ? all[0] : i >= 0 && i < all.length - 1 ? all[i + 1] : null);
    },
    /** "Dealers only", "3 of 6 kinds", or '' (all). */
    get label() {
      const m = this.mode;
      if (m === 'all') return '';
      const g = MAP_GROUPS.find(([k]) => k === m);
      return g ? `${g[1]} only` : `${all.length - hidden.size} of ${all.length} kinds`;
    },
  };
}
