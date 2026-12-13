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
 * The shell shared by the shop screens (garage, workshop, dealer): a centred DOM card
 * with a title, the player's money, a message line, the sections the screen builds and
 * a Close button. Keyboard: Tab / Shift+Tab or Up / Down between buttons, Enter to
 * press, Esc or Backspace to close. The game is paused while it is open.
 */
import { formatMoney } from '../gameplay/economy.js';

/**
 * @typedef {{
 *   button: (text: string, fn: () => void, disabled?: boolean) => HTMLButtonElement,
 *   row: (cells: string[], ...buttons: HTMLElement[]) => HTMLElement,
 *   section: (title: string, ...children: HTMLElement[]) => HTMLElement,
 *   act: (fn: () => string, done: string, after?: () => void) => void,
 * }} ShopUi
 *   act: run an operation, show its refusal or `done`, call `after` when it worked, redraw
 */

/**
 * @param {{ el: HTMLElement, money: () => number, onClose?: () => void }} deps
 */
export function createShopScreen({ el, money, onClose = () => {} }) {
  /** @type {{ title: string, build: (ui: ShopUi) => HTMLElement[], idle?: () => string } | null} */
  let screen = null;
  let message = '';
  let messageCls = '';

  function close() {
    if (!screen) return;
    screen = null;
    el.hidden = true;
    el.replaceChildren();
    onClose();
  }

  el.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      close();
    } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      const all = /** @type {HTMLElement[]} */ ([...el.querySelectorAll('button:not(:disabled)')]);
      const i = all.indexOf(/** @type {any} */ (document.activeElement));
      all[Math.max(0, Math.min(all.length - 1, i + (e.code === 'ArrowDown' ? 1 : -1)))]?.focus();
    }
    e.stopPropagation(); // not a game key while the screen is open
  });

  /** @type {ShopUi} */
  const ui = {
    button(text, fn, disabled = false) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.disabled = disabled;
      b.addEventListener('click', fn);
      return b;
    },
    row(cells, ...buttons) {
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
    },
    section(title, ...children) {
      const s = document.createElement('section');
      const h = document.createElement('h3');
      h.textContent = title;
      s.append(h, ...children);
      return s;
    },
    act(fn, done, after) {
      const why = fn();
      message = why || done;
      messageCls = why ? 'error' : 'ok';
      if (!why && after) after();
      render();
    },
  };

  function render() {
    if (!screen) return;
    const focused = document.activeElement && el.contains(document.activeElement)
      ? [...el.querySelectorAll('button')].indexOf(/** @type {any} */ (document.activeElement)) : 0;
    const head = document.createElement('div');
    head.className = 'head';
    head.textContent = screen.title;
    const cash = document.createElement('div');
    cash.className = 'cash';
    cash.textContent = formatMoney(money());
    const msg = document.createElement('div');
    msg.className = `msg ${messageCls}`;
    msg.textContent = message || (screen.idle ? screen.idle() : '');
    const foot = document.createElement('div');
    foot.className = 'foot';
    foot.append(ui.button('Close (Esc)', close));
    el.replaceChildren(head, cash, msg, ...screen.build(ui), foot);
    const all = [...el.querySelectorAll('button')];
    const target = all[focused] && !all[focused].disabled ? all[focused] : el.querySelector('button:not(:disabled)');
    /** @type {HTMLElement | null} */ (target)?.focus();
  }

  return {
    get open() { return !!screen; },
    /**
     * Open a screen. @param {string} title
     * @param {(ui: ShopUi) => HTMLElement[]} build its sections, rebuilt after each action
     * @param {() => string} [idle] the message line when nothing happened
     */
    show(title, build, idle) {
      screen = { title, build, idle };
      message = '';
      messageCls = '';
      el.hidden = false;
      render();
    },
    render,
    close,
  };
}
