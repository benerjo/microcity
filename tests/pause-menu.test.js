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
import { test, assert, assertEqual } from './runner.js';
import { createPauseMenu } from '../src/ui/pause-menu.js';
import { createSettings } from '../src/ui/settings.js';
import { BINDINGS } from '../src/core/input.js';

test('pause: debug cheats are absent unless supplied and navigate back with Escape', () => {
  const el = document.createElement('div');
  document.body.append(el);
  const base = { el, settings: createSettings(null), audio: { setPaused() {}, setVolume() {}, setMuted() {} },
    onQuit() {}, bindings: { ...BINDINGS }, defaults: BINDINGS };
  try {
    const normal = createPauseMenu(base);
    normal.show();
    assert(!el.querySelector('[data-key="cheats"]'), 'normal pause has no cheats');
    normal.close();

    let runs = 0;
    const debug = createPauseMenu({ ...base, cheats: [{ key: 'test-cheat', label: 'Test action', run: () => { runs++; return 'Action done'; } }] });
    debug.show();
    el.querySelector('[data-key="cheats"]').click();
    assertEqual(document.activeElement.dataset.key, 'test-cheat', 'first action receives focus');
    el.querySelector('[data-key="test-cheat"]').click();
    assertEqual(runs, 1);
    assert(el.textContent.includes('Action done'), 'action result is shown');
    el.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    assert(el.querySelector('[data-key="resume"]'), 'Escape returns to the main pause menu');
    assertEqual(document.activeElement.dataset.key, 'cheats', 'focus returns to the debug entry');
    debug.close();
  } finally {
    el.remove();
  }
});

test('pause: GPS entry validates decimal coordinates and handles travel failures', async () => {
  const el = document.createElement('div');
  document.body.append(el);
  const calls = [];
  const menu = createPauseMenu({ el, settings: createSettings(null), audio: { setPaused() {}, setVolume() {}, setMuted() {} },
    onQuit() {}, bindings: { ...BINDINGS }, defaults: BINDINGS, cheats: [],
    travelGps: async (lat, lon) => { calls.push([lat, lon]); return calls.length === 1 ? 'No road to land on there' : ''; } });
  const set = (key, value) => {
    const input = el.querySelector(`[data-key="${key}"]`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  try {
    menu.show();
    el.querySelector('[data-key="cheats"]').click();
    el.querySelector('[data-key="cheat-gps"]').click();
    assertEqual(document.activeElement.dataset.key, 'gps-lat');
    set('gps-lat', '91');
    set('gps-lon', '33');
    el.querySelector('[data-key="gps-go"]').click();
    assertEqual(calls.length, 0, 'out-of-range latitude is rejected');
    assert(el.textContent.includes('Enter decimal latitude'), 'validation error is visible');
    set('gps-lat', '34,66939');
    set('gps-lon', '33.0404');
    const input = el.querySelector('[data-key="gps-lat"]');
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }));
    assert(menu.open && el.querySelector('[data-key="gps-lat"]'), 'typing does not close pause');
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
    assertEqual(document.activeElement.dataset.key, 'gps-lon', 'arrows navigate the fields');
    el.querySelector('[data-key="gps-go"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEqual(calls[0][0], 34.66939);
    assertEqual(calls[0][1], 33.0404);
    assert(el.textContent.includes('No road to land on there'), 'travel error is visible');
    assertEqual(el.querySelector('[data-key="gps-lat"]').value, '34,66939', 'input is preserved');
    el.querySelector('[data-key="gps-go"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert(!menu.open, 'successful travel resumes the game');
  } finally { menu.close(); el.remove(); }
});

test('pause: cancelling GPS travel invalidates the pending request', async () => {
  const el = document.createElement('div');
  document.body.append(el);
  let resolveTravel, cancelled;
  const menu = createPauseMenu({ el, settings: createSettings(null), audio: { setPaused() {}, setVolume() {}, setMuted() {} },
    onQuit() {}, bindings: { ...BINDINGS }, defaults: BINDINGS, cheats: [],
    travelGps: (lat, lon, stale) => { cancelled = stale; return new Promise((resolve) => { resolveTravel = resolve; }); } });
  try {
    menu.show();
    el.querySelector('[data-key="cheats"]').click();
    el.querySelector('[data-key="cheat-gps"]').click();
    for (const [key, value] of [['gps-lat', '34'], ['gps-lon', '33']]) {
      const input = el.querySelector(`[data-key="${key}"]`);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.querySelector('[data-key="gps-go"]').click();
    assert(!cancelled(), 'request starts active');
    el.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    assert(cancelled(), 'Escape cancels the request');
    resolveTravel('');
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert(menu.open && el.querySelector('[data-key="cheat-gps"]'), 'late completion does not close the menu');
  } finally { menu.close(); el.remove(); }
});
