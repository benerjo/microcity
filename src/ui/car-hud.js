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
 * Car cluster (DOM, bottom left): the speed, big, and the damage as a bar (green, then
 * orange, then red). The DOM is touched only on change.
 */

export const CAR_HUD = {
  /** Damage bar colours change from these shares. */
  hurt: 0.35,
  wreck: 0.7,
  /** Below this share the bar is hidden: an intact car needs no gauge. */
  showFrom: 0.05,
};

/** @param {HTMLElement} el */
export function createCarHud(el) {
  el.innerHTML = '<div class="speed">0</div><div class="unit">km/h</div>'
    + '<div class="damage"><div class="label">Damage</div><div class="bar"><i></i></div></div>';
  const speed = /** @type {HTMLElement} */ (el.querySelector('.speed'));
  const damage = /** @type {HTMLElement} */ (el.querySelector('.damage'));
  const bar = /** @type {HTMLElement} */ (el.querySelector('.bar i'));
  let shownKmh = -1;
  let shownDamage = -1;
  return {
    /**
     * @param {number} kmh speed, or -1 to hide
     * @param {number} share damage 0..1
     */
    update(kmh, share) {
      if (kmh !== shownKmh) {
        shownKmh = kmh;
        el.hidden = kmh < 0;
        speed.textContent = String(Math.max(0, kmh));
      }
      const pct = Math.round(share * 100);
      if (pct !== shownDamage) {
        shownDamage = pct;
        bar.style.width = `${pct}%`;
        damage.classList.toggle('hurt', share >= CAR_HUD.hurt && share < CAR_HUD.wreck);
        damage.classList.toggle('wreck', share >= CAR_HUD.wreck);
        damage.title = `${pct}% damage`;
        damage.hidden = share < CAR_HUD.showFrom;
      }
    },
  };
}
