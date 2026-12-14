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
 * Keyboard state by physical key (KeyboardEvent.code), so the WASD bindings are
 * ZQSD on AZERTY automatically. Keys typed into form fields are ignored.
 */

/** Action -> physical keys. */
export const BINDINGS = {
  accelerate: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  handbrake: ['Space'],
  freeCamera: ['KeyC'],
  zoomIn: ['Equal', 'NumpadAdd'],
  zoomOut: ['Minus', 'Digit6', 'NumpadSubtract'],
  fast: ['ShiftLeft', 'ShiftRight'],
  mute: ['KeyN'],
  enter: ['Enter', 'NumpadEnter'],
  restart: ['KeyR'],
  leave: ['Backspace'],
  traffic: ['KeyT'],
  recover: ['KeyB'],
  horn: ['KeyH'],
  pause: ['Escape', 'KeyP'],
  map: ['KeyM'],
  /** Accept the tow to your garage offered after an arrest (ui/arrest-controls.js). */
  tow: ['KeyG'],
};

/** Actions the player may rebind (pause menu), with their names. The others (Enter, R,
 * Backspace, M, Esc...) are named in the game's texts and stay fixed. */
export const REBINDABLE = {
  accelerate: 'Accelerate',
  brake: 'Brake / reverse',
  left: 'Steer left',
  right: 'Steer right',
  handbrake: 'Handbrake',
  mute: 'Mute sound',
  traffic: 'Traffic on / off',
  recover: 'Back on the road',
  horn: 'Horn',
};

/** The fixed keys, listed under the rebindable ones on the controls screen. */
export const FIXED_KEYS = [
  ['enter', 'Enter a race, a garage, a dealer'],
  ['restart', 'Restart the race'],
  ['leave', 'Leave the race'],
  ['map', 'Map'],
  ['tow', 'Accept the tow'],
  ['zoomIn', 'Zoom in'],
  ['zoomOut', 'Zoom out'],
  ['pause', 'Pause menu'],
];

/**
 * Bindings with `code` as the first key of `action`. A key used by another action moves
 * here; if that leaves the other action without a key, it gets this action's old first
 * key (a swap). Returns a new object; arrays are new where they changed.
 * @param {Record<string, string[]>} bindings @param {string} action @param {string} code
 * @returns {Record<string, string[]>}
 */
export function rebind(bindings, action, code) {
  const out = { ...bindings };
  const old = bindings[action] || [];
  const replaced = old[0];
  out[action] = [code, ...old.slice(1).filter((c) => c !== code)];
  for (const [other, keys] of Object.entries(bindings)) {
    if (other === action || !keys.includes(code)) continue;
    const left = keys.filter((c) => c !== code);
    out[other] = left.length || !replaced ? left : [replaced];
  }
  return out;
}

/**
 * Short label of a physical key: "W", "↑", "Space"... With the browser's layout map
 * (navigator.keyboard.getLayoutMap), letters follow the player's layout (Z on AZERTY).
 * @param {string} code KeyboardEvent.code @param {Map<string, string> | null} [layout]
 */
export function keyLabel(code, layout = null) {
  const arrows = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  if (arrows[code]) return arrows[code];
  const mapped = layout?.get(code);
  if (mapped) return mapped.length === 1 ? mapped.toUpperCase() : mapped;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return `Num ${code.slice(6)}`;
  return code.replace(/(Left|Right)$/, '');
}

/** Keys whose default browser behavior (scrolling) is blocked while playing. */
const BLOCKED_DEFAULTS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

const isFormField = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

/**
 * @param {EventTarget} [target]
 * @param {Record<string, string[]>} [bindings]
 */
export function createInput(target = window, bindings = BINDINGS) {
  const down = new Set();
  const pressed = new Set();

  function onDown(e) {
    if (isFormField(e.target)) return;
    if (BLOCKED_DEFAULTS.has(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  }
  function onUp(e) {
    down.delete(e.code);
  }
  function onBlur() {
    down.clear();
  }

  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  const keysOf = (action) => {
    const keys = bindings[action];
    if (!keys) throw new Error(`Unknown input action "${action}"`);
    return keys;
  };

  return {
    /** @param {string} code */
    isDown: (code) => down.has(code),
    /** True while any key bound to the action is held. @param {string} action */
    action: (action) => keysOf(action).some((c) => down.has(c)),
    /** True once after a key bound to the action went down; cleared by endStep(). @param {string} action */
    actionPressed: (action) => keysOf(action).some((c) => pressed.has(c)),
    /** Call after each simulation step. */
    endStep: () => pressed.clear(),
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
