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
 * Small notices under the minimap ("Traffic off", "Arrived", "+$1,200"): they slide in,
 * stay a moment and go, out of the way of the race (the centre banner is kept for the
 * countdown, GO, missed checkpoints and being busted). At most `max` at once, the
 * oldest dropped first; the same text again only restarts its timer.
 */

export const TOAST_CONFIG = {
  max: 3,
  seconds: 2,
};

/** @param {HTMLElement} el */
export function createToasts(el, config = TOAST_CONFIG) {
  /** @type {{ text: string, node: HTMLElement, timer: any }[]} */
  const shown = [];

  function drop(t) {
    const i = shown.indexOf(t);
    if (i >= 0) shown.splice(i, 1);
    clearTimeout(t.timer);
    t.node.remove();
  }

  return {
    /**
     * @param {string} text @param {number} [seconds]
     * @param {''|'good'|'bad'|'warn'} [cls] colour (money earned, spent, a refusal)
     */
    show(text, seconds = config.seconds, cls = '') {
      let t = shown.find((s) => s.text === text);
      if (!t) {
        const node = document.createElement('div');
        node.className = `toast${cls ? ` ${cls}` : ''}`;
        node.textContent = text;
        el.append(node);
        t = { text, node, timer: 0 };
        shown.push(t);
        if (shown.length > config.max) drop(shown[0]);
      }
      clearTimeout(t.timer);
      const tt = t;
      t.timer = setTimeout(() => drop(tt), seconds * 1000);
    },
    /** Take one notice away now (an offer accepted). @param {string} text */
    dismiss(text) {
      const t = shown.find((s) => s.text === text);
      if (t) drop(t);
    },
    clear() {
      while (shown.length) drop(shown[0]);
    },
  };
}
