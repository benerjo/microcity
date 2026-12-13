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
 * Start screen (DOM) over the dimmed island map (menu-map.js): one vertical list.
 * - Continue: back to the last stop, with the place and the car; "Start" on a first run,
 *   which shows the arrival card first.
 * - Homes: a sub-list of the player's homes, start at one of them.
 * - Options: the settings (sound, camera, scenery, controls).
 * - New career: asks Yes / No in place (No focused).
 *
 * Keys: Up / Down (W / S) move, Enter picks, Esc goes back one level.
 */
import { createMenuMap } from './menu-map.js';

/**
 * @typedef {{ lat: number, lon: number, label: string, heading?: number }} Place
 */

/** The arrival card of a new career. */
const INTRO = [
  'You have just arrived on Cyprus with $1,000 in your pocket and your first car, an old and '
    + 'tired one. Your home in Limassol has room for two cars.',
  'Drive around, find the street races, win them, and make a name for yourself on the island.',
];

/**
 * @param {object} opts
 * @param {HTMLElement} opts.el the #menu element (index.html)
 * @param {(place: Place) => void} opts.onPick start driving at a place
 * @param {() => void} [opts.onNewCareer] erase the career (after Yes)
 * @param {() => void} [opts.onIntroSeen] the arrival card was read
 * @param {() => void} [opts.onOptions] the settings
 */
export function createMenu({ el, onPick, onNewCareer = () => {}, onIntroSeen = () => {}, onOptions = () => {} }) {
  const $ = (sel) => /** @type {any} */ (el.querySelector(sel));
  const map = createMenuMap({ canvas: $('canvas.map') });
  const panel = $('.panel');
  const list = $('.menu-list');
  const note = $('.note');

  let open = false;
  /** 'main', 'homes', 'confirm' (new career) or 'intro'. */
  let view = 'main';
  /** @type {{ continueAt: Place | null, continueText: string, homes: Place[], intro: boolean, career: string }} */
  let m = { continueAt: null, continueText: '', homes: [], intro: false, career: '' };
  let focusKey = '';

  /** A list button; `detail` is a second, smaller line. */
  function button(key, label, onClick, { detail = '', cls = '' } = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    if (cls) b.className = cls;
    b.textContent = label;
    if (detail) {
      const small = document.createElement('small');
      small.textContent = detail;
      b.append(small);
    }
    b.addEventListener('click', () => { focusKey = key; onClick(); });
    return b;
  }

  function go(to, focus = '') {
    view = to;
    focusKey = focus;
    render();
  }

  function start() {
    if (!m.continueAt) return;
    if (m.intro) return go('intro');
    onPick(m.continueAt);
  }

  function render() {
    const items = [];
    if (view === 'main') {
      items.push(button('continue', m.intro ? 'Start' : 'Continue', start, { detail: m.continueText, cls: 'primary' }));
      if (m.homes.length && !m.intro) items.push(button('homes', 'Homes', () => go('homes'), { detail: `${m.homes.length} home${m.homes.length > 1 ? 's' : ''}` }));
      items.push(button('options', 'Options', () => onOptions()));
      items.push(button('new-career', 'New career', () => go('confirm', 'no')));
    } else if (view === 'homes') {
      const h = document.createElement('h3');
      h.textContent = 'Start at a home';
      items.push(h, ...m.homes.map((p, i) => button(`home-${i}`, p.label, () => onPick(p))));
      items.push(button('back', 'Back', () => go('main', 'homes')));
    } else if (view === 'confirm') {
      const p = document.createElement('p');
      p.className = 'ask';
      p.textContent = 'Erase your career and start again with $1,000?';
      items.push(p);
      items.push(button('yes', 'Yes, erase it', () => { go('main', 'continue'); onNewCareer(); }, { cls: 'danger' }));
      items.push(button('no', 'No', () => go('main', 'new-career')));
    } else {
      const card = document.createElement('div');
      card.className = 'intro';
      for (const line of INTRO) {
        const p = document.createElement('p');
        p.textContent = line;
        card.append(p);
      }
      items.push(card, button('drive', 'Drive', () => { onIntroSeen(); m.intro = false; onPick(m.continueAt); }, { cls: 'primary' }));
    }
    list.replaceChildren(...items);
    $('#career').textContent = view === 'intro' ? '' : m.career;
    const b = /** @type {HTMLElement | null} */ (list.querySelector(`[data-key="${focusKey}"]`) || list.querySelector('button'));
    b?.focus();
  }

  /** Move the focus to the next (+1) or previous (-1) button of the list. */
  function move(step) {
    const all = [...list.querySelectorAll('button')];
    const i = all.indexOf(/** @type {any} */ (document.activeElement));
    all[Math.max(0, Math.min(all.length - 1, i < 0 ? 0 : i + step))]?.focus();
  }

  window.addEventListener('keydown', (e) => {
    if (!open || el.hidden) return;
    const keys = {
      ArrowUp: () => move(-1), KeyW: () => move(-1),
      ArrowDown: () => move(1), KeyS: () => move(1),
      Escape: () => { if (view !== 'main') go('main', view === 'homes' ? 'homes' : view === 'confirm' ? 'new-career' : 'continue'); },
    };
    const fn = keys[e.code];
    if (!fn) return;
    e.preventDefault();
    fn();
  });

  function layout() {
    if (!open) return;
    map.layout(panel.getBoundingClientRect().right);
  }
  window.addEventListener('resize', layout);

  return {
    get open() { return open; },
    /**
     * @param {{ source: any, continueAt: Place | null, continueText: string, homes: Place[],
     *   intro: boolean, career: string, note?: string }} opts
     *   continueText: the place and the car under Continue; intro: show the arrival card
     *   before the first drive
     */
    show(opts) {
      open = true;
      el.hidden = false;
      m = { ...opts };
      map.setSource(opts.source);
      map.setHomes(opts.homes);
      note.hidden = !opts.note;
      note.textContent = opts.note || '';
      go('main', 'continue');
      layout();
    },
    hide() {
      open = false;
      el.hidden = true;
    },
  };
}
