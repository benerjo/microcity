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
 * Road line of the HUD (DOM), just above the speedometer: a speed-limit sign (dimmer
 * when the limit is the class's usual one, not tagged; red when the car is well over
 * it), the street name, a "Wrong way" tag on a one-way street, and the surface when it
 * grips less than asphalt (gravel, grass, sand...). Small on purpose: an
 * indication, not a panel. The DOM is touched only on change.
 */

export const ROAD_HUD = {
  /** The sign turns red this far over the limit (km/h). */
  overKmh: 10,
};

const NO_LIMIT = Object.freeze({ limit: 0 });
const NO_NAME = Object.freeze({ name: '' });
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** @param {HTMLElement} el */
export function createRoadHud(el) {
  let shown = '';
  /** The road info without its limit (reused). */
  const bare = {};
  return {
    /**
     * @param {{ name: string, limit: number, limitKnown: boolean, wrongWay: boolean } | null} info
     *   gameplay/road-info.js, null to hide
     * @param {number} kmh the car's speed
     * @param {string} [surface] loose surface to name ('' on a paved one)
     * @param {boolean} [noLimit] no speed-limit sign (closed-road race: it means nothing there)
     * @param {boolean} [noName] no street name (racing: the race says where you are)
     */
    update(info, kmh, surface = '', noLimit = false, noName = false) {
      if (info && ((noLimit && info.limit) || (noName && info.name))) {
        info = Object.assign(bare, info, noLimit ? NO_LIMIT : null, noName ? NO_NAME : null);
      }
      const over = !!info && info.limit > 0 && kmh > info.limit + ROAD_HUD.overKmh;
      const key = info ? `${info.name}|${info.limit}|${info.limitKnown}|${info.wrongWay}|${over}|${surface}` : '';
      if (key === shown) return;
      shown = key;
      el.hidden = !info || (!info.limit && !info.name && !surface);
      if (el.hidden) return;
      const sign = info.limit
        ? `<span class="limit${info.limitKnown ? '' : ' guess'}${over ? ' over' : ''}" title="${info.limitKnown ? 'Speed limit' : 'Usual limit (not signposted on the map)'}">${info.limit}</span>`
        : '';
      const name = info.name ? `<span class="name">${escape(info.name)}</span>` : '';
      const wrong = info.wrongWay ? '<span class="wrong">Wrong way</span>' : '';
      const ground = surface ? `<span class="surface">${escape(surface)}</span>` : '';
      el.innerHTML = sign + name + ground + wrong;
    },
  };
}
