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
 * Pause menu (DOM), short on purpose:
 * - Resume; Restart / Leave (racing); Map; Settings; debug cheats; Quit to the start menu.
 * - Settings: volume and mute, camera zoom (stopped, at full speed), Scenery (each part
 *   of the world's life on or off), Controls (rebind the driving keys), credits.
 * "New career" lives in the start menu only. Opened with Esc or P while driving; the
 * game is paused while it is open.
 * Keyboard: up / down between lines, left / right change a setting, Enter to press, Esc
 * back one level (or resume), P resume.
 */
import { SETTINGS_CONFIG, SCENERY_OPTIONS, DIFFICULTIES } from './settings.js';
import { REBINDABLE, FIXED_KEYS, rebind, keyLabel } from '../core/input.js';

const CREDITS = `Map data © OpenStreetMap contributors (ODbL), Cyprus extract by Geofabrik,
address search by Nominatim. Cars, map and sound are drawn and synthesized in code
(vector Canvas, Web Audio). Made with plain JavaScript.`;

/**
 * @param {{ el: HTMLElement, settings: ReturnType<import('./settings.js').createSettings>,
 *   audio: { setVolume: (v: number) => void, setMuted: (m: boolean) => void, setPaused: (p: boolean) => void },
 *   onQuit: () => void, onMap?: () => void,
 *   bindings: Record<string, string[]>, defaults: Record<string, string[]>,
 *   race?: { kind: () => '' | 'race' | 'tour', restart: () => void, leave: () => void },
 *   onZoom?: () => void, onScenery?: (key: string) => void, position?: () => string,
 *   cheats?: { key: string, label: string, run: () => string }[] | null,
 *   travelGps?: (lat: number, lon: number, cancelled: () => boolean) => Promise<string> }} deps
 *   position: where the car is, as text (GPS), '' when unknown
 *   onZoom: the zoom settings changed (applied to the camera); onScenery: a scenery option changed
 *   bindings: the object the input reads (changed in place); defaults: core/input.js BINDINGS;
 *   race: restart / leave the race being driven
 */
export function createPauseMenu({ el, settings, audio, onQuit, bindings, defaults, race, onZoom, onScenery, onMap, position, cheats = null, travelGps = null }) {
  let open = false;
  /** Opened from the start menu (settings only): Back and Esc close it. */
  let fromMenu = false;
  /** Called once the settings opened from the start menu close (focus back there). */
  let onDone = null;
  let focusKey = 'resume';
  /** 'main', 'controls' or 'scenery'. */
  let view = 'main';
  /** Action waiting for its new key, or ''. */
  let waiting = '';
  let note = '';
  let gpsLat = '', gpsLon = '', gpsRequest = 0, gpsBusy = false;
  /** Keyboard layout (letters as printed on the player's keys), when the browser tells. */
  let layout = null;
  /** @type {any} */ (navigator).keyboard?.getLayoutMap?.().then((m) => { layout = m; }, () => {});

  /** Keys of the fixed actions (Enter, R, Backspace, M, Esc...): not available. */
  function reserved(code) {
    for (const [action, codes] of Object.entries(bindings)) if (!REBINDABLE[action] && codes.includes(code)) return action;
    return '';
  }

  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // not a game key while the menu is open
    if (waiting) {
      e.preventDefault();
      if (e.code === 'Escape') {
        waiting = '';
      } else if (reserved(e.code)) {
        note = `${keyLabel(e.code, layout)} is kept for "${reserved(e.code)}"`;
        return render();
      } else {
        Object.assign(bindings, rebind(bindings, waiting, e.code));
        settings.saveBindings(bindings, defaults);
        focusKey = `key-${waiting}`;
        waiting = '';
      }
      note = '';
      return render();
    }
    if (e.code === 'Escape' && view !== 'main') {
      e.preventDefault();
      if (view === 'coordinates') {
        gpsRequest++;
        view = 'cheats'; focusKey = 'cheat-gps'; note = '';
        return render();
      }
      // Back one level: scenery and controls are under the settings.
      focusKey = view;
      if (view === 'cheats') note = '';
      if (view === 'settings' && fromMenu) return close();
      view = view === 'settings' || view === 'cheats' ? 'main' : 'settings';
      return render();
    }
    if (view === 'coordinates' && e.target instanceof HTMLInputElement &&
        !['ArrowUp', 'ArrowDown'].includes(e.code)) return;
    if (arrowKey(e)) return;
    if (e.code === 'KeyM' && view === 'main' && onMap) {
      e.preventDefault();
      close();
      onMap();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      close();
    }
  });

  /** @param {string} [hint] its key, shown on the right ("Esc", "M") */
  function button(key, label, onClick, cls = '', hint = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    b.textContent = label;
    if (hint) {
      const k = document.createElement('kbd');
      k.textContent = hint;
      b.append(k);
    }
    if (cls) b.className = cls;
    b.addEventListener('click', () => { focusKey = key; onClick(); });
    return b;
  }

  /**
   * Arrows: up / down move between the lines of the menu (a settings row is one line),
   * left / right press the ◀ ▶ of a settings row or move along a row of buttons.
   * @returns {boolean} handled
   */
  function arrowKey(e) {
    const dir = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -2, ArrowRight: 2 }[e.code];
    if (!dir) return false;
    if (Math.abs(dir) === 2 && document.activeElement instanceof HTMLInputElement) return false;
    e.preventDefault();
    const active = /** @type {HTMLElement | null} */ (document.activeElement);
    const lines = [...el.children].filter((c) => (c.tagName === 'BUTTON' && !c.disabled) || (c.classList.contains('row') && c.querySelector('button:not(:disabled), input:not(:disabled)')));
    const line = lines.find((l) => l === active || l.contains(active));
    if (Math.abs(dir) === 1) {
      const i = line ? lines.indexOf(line) : -1;
      const next = lines[(i + dir + lines.length) % lines.length];
      /** @type {HTMLElement | null} */ (next?.tagName === 'BUTTON' ? next : next?.querySelector('button:not(:disabled), input:not(:disabled)'))?.focus();
      return true;
    }
    if (!line || line.tagName === 'BUTTON') return true;
    if (line.classList.contains('value')) {
      const id = line.querySelector('button').dataset.key.replace(/-down$/, '');
      const b = /** @type {HTMLButtonElement | null} */ (line.querySelector(`[data-key="${id}-${dir < 0 ? 'down' : 'up'}"]`));
      if (b) b.click();
      return true;
    }
    const buttons = [...line.querySelectorAll('button')];
    const i = buttons.indexOf(/** @type {any} */ (active));
    buttons[Math.max(0, Math.min(buttons.length - 1, i + Math.sign(dir)))]?.focus();
    return true;
  }

  function renderScenery() {
    const title = document.createElement('h2');
    title.textContent = 'Scenery';
    const rows = SCENERY_OPTIONS.map((o) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('span');
      label.textContent = o.label;
      const on = settings.scenery[o.key];
      row.append(label, button(`scenery-${o.key}`, on ? 'On' : 'Off', () => {
        settings.setScenery(o.key, !on);
        onScenery?.(o.key);
        render();
      }, on ? 'primary' : ''));
      return row;
    });
    const help = document.createElement('p');
    help.className = 'credits';
    help.textContent = 'All on by default. Turn some off if the game runs slowly on this computer: '
      + 'the world gets less lively (no parked cars or pylons to hit when they are off). Saved on this computer.';
    el.replaceChildren(
      title,
      ...rows,
      button('back', 'Back', () => { view = 'settings'; focusKey = 'scenery'; render(); }, '', 'Esc'),
      help,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  function renderControls() {
    const title = document.createElement('h2');
    title.textContent = 'Controls';
    const rows = Object.entries(REBINDABLE).map(([action, name]) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('span');
      label.textContent = name;
      const keys = waiting === action ? 'Press a key… (Esc: cancel)' : bindings[action].map((c) => keyLabel(c, layout)).join(' / ');
      row.append(label, button(`key-${action}`, keys, () => { waiting = action; note = ''; render(); }, waiting === action ? 'primary' : ''));
      return row;
    });
    // The fixed keys, for reference (not rebindable).
    const fixed = FIXED_KEYS.map(([action, name]) => {
      const row = document.createElement('div');
      row.className = 'row fixed';
      const label = document.createElement('span');
      label.textContent = name;
      const keys = document.createElement('span');
      keys.className = 'keys';
      keys.textContent = (defaults[action] || []).map((c) => keyLabel(c, layout)).join(' / ');
      row.append(label, keys);
      return row;
    });
    const help = document.createElement('p');
    help.className = 'credits';
    help.textContent = note || 'Press a button, then the new key. A key taken from another action swaps with it. '
      + 'The keys below the line stay as they are.';
    const line = document.createElement('hr');
    el.replaceChildren(
      title,
      ...rows,
      line,
      ...fixed,
      button('reset-keys', 'Default keys', () => {
        Object.assign(bindings, defaults);
        settings.saveBindings(bindings, defaults);
        render();
      }),
      button('back', 'Back', () => { view = 'settings'; focusKey = 'controls'; render(); }, '', 'Esc'),
      help,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${waiting ? `key-${waiting}` : focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  /** A row of the settings: its label and the buttons that change it (◀ ▶ with ← →). */
  function valueRow(id, text, down, up, extra = []) {
    const row = document.createElement('div');
    row.className = 'row value';
    const label = document.createElement('span');
    label.textContent = text;
    row.append(label, button(`${id}-down`, '◀', down, 'step'), button(`${id}-up`, '▶', up, 'step'), ...extra);
    return row;
  }

  function renderSettings() {
    const title = document.createElement('h2');
    title.textContent = 'Settings';
    const step = SETTINGS_CONFIG.volumeStep;
    const volume = valueRow('volume', `Volume ${settings.muted ? 'muted' : `${Math.round(settings.volume * 100)}%`}`,
      () => setVolume(settings.volume - step), () => setVolume(settings.volume + step),
      [button('mute', settings.muted ? 'Sound on' : 'Mute', () => { settings.setMuted(!settings.muted); audio.setMuted(settings.muted); render(); })]);
    const zoomStep = SETTINGS_CONFIG.zoomStep;
    const zoomRow = (which, name) => {
      const set = (v) => { settings.setZoom(which, v); onZoom?.(); render(); };
      return valueRow(which, `${name} ${Math.round(settings[which] * 100)}%`,
        () => set(settings[which] - zoomStep), () => set(settings[which] + zoomStep));
    };
    const changeDifficulty = (delta) => {
      const i = DIFFICULTIES.findIndex((d) => d.id === settings.difficulty.id);
      settings.setDifficulty(DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, i + delta))].id);
      render();
    };
    const help = document.createElement('p');
    help.className = 'credits';
    help.textContent = '← → change the line in focus. Zoom ▶ brings the camera closer. Saved on this computer.';
    const offCount = SCENERY_OPTIONS.filter((o) => !settings.scenery[o.key]).length;
    const credits = document.createElement('p');
    credits.className = 'credits';
    credits.textContent = CREDITS;
    el.replaceChildren(
      title,
      volume,
      valueRow('difficulty', `Difficulty ${settings.difficulty.label}`, () => changeDifficulty(-1), () => changeDifficulty(1)),
      zoomRow('zoomRest', 'Zoom stopped'),
      zoomRow('zoomFast', 'Zoom at speed'),
      button('scenery', offCount ? `Scenery · ${offCount} off` : 'Scenery', () => {
        view = 'scenery'; note = ''; focusKey = `scenery-${SCENERY_OPTIONS[0].key}`; render();
      }, 'more'),
      button('controls', 'Controls', () => { view = 'controls'; note = ''; focusKey = `key-${Object.keys(REBINDABLE)[0]}`; render(); }, 'more'),
      button('back', 'Back', () => { if (fromMenu) { close(); return; } view = 'main'; focusKey = 'settings'; render(); }, '', 'Esc'),
      help,
      credits,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  function renderCheats() {
    const title = document.createElement('h2');
    title.textContent = 'Debug cheats';
    const help = document.createElement('p');
    help.className = 'credits';
    help.textContent = note || 'Testing only. Actions marked saved permanently change this career.';
    el.replaceChildren(
      title,
      ...cheats.map((action) => button(action.key, action.label, () => { note = action.run(); render(); })),
      ...(travelGps ? [button('cheat-gps', 'Travel to GPS coordinates', () => {
        view = 'coordinates'; note = ''; focusKey = 'gps-lat'; render();
      }, 'more')] : []),
      button('back', 'Back', () => { view = 'main'; focusKey = 'cheats'; note = ''; render(); }, '', 'Esc'),
      help,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  async function submitCoordinates() {
    if (gpsBusy) return;
    const decimal = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;
    const latText = gpsLat.trim(), lonText = gpsLon.trim();
    const lat = Number(latText.replace(',', '.')), lon = Number(lonText.replace(',', '.'));
    if (!decimal.test(latText) || !decimal.test(lonText) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      note = 'Enter decimal latitude (-90 to 90) and longitude (-180 to 180).';
      focusKey = 'gps-lat';
      render();
      return;
    }
    const request = ++gpsRequest;
    const cancelled = () => !open || view !== 'coordinates' || request !== gpsRequest;
    gpsBusy = true; note = 'Finding a safe road…'; focusKey = 'back'; render();
    try {
      const why = await travelGps(lat, lon, cancelled);
      if (cancelled()) return;
      if (!why) { close(); return; }
      note = why;
      focusKey = 'gps-go';
    } catch (err) {
      console.error('GPS travel failed:', err);
      if (!cancelled()) { note = `GPS travel failed: ${err instanceof Error ? err.message : String(err)}`; focusKey = 'gps-go'; }
    } finally {
      gpsBusy = false;
      if (open && view === 'coordinates') render();
    }
  }

  function renderCoordinates() {
    const title = document.createElement('h2');
    title.textContent = 'Travel to GPS';
    const field = (key, labelText, value, set) => {
      const row = document.createElement('label');
      row.className = 'row';
      const label = document.createElement('span');
      label.textContent = labelText;
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.dataset.key = key;
      input.value = value;
      input.disabled = gpsBusy;
      input.addEventListener('input', () => set(input.value));
      input.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); submitCoordinates(); }
      });
      row.append(label, input);
      return row;
    };
    const help = document.createElement('p');
    help.className = 'credits';
    help.setAttribute('role', 'status');
    help.textContent = note || 'Decimal degrees. Lands on a nearby road; Esc cancels.';
    const go = button('gps-go', 'Travel', submitCoordinates, 'primary', 'Enter');
    go.disabled = gpsBusy;
    el.replaceChildren(
      title,
      field('gps-lat', 'Latitude', gpsLat, (v) => { gpsLat = v; }),
      field('gps-lon', 'Longitude', gpsLon, (v) => { gpsLon = v; }),
      go,
      button('back', 'Back', () => { gpsRequest++; view = 'cheats'; focusKey = 'cheat-gps'; note = ''; render(); }, '', 'Esc'),
      help,
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]:not(:disabled)`) || el.querySelector('button:not(:disabled)'))?.focus();
  }

  function render() {
    if (view === 'controls') return renderControls();
    if (view === 'scenery') return renderScenery();
    if (view === 'settings') return renderSettings();
    if (view === 'cheats') return renderCheats();
    if (view === 'coordinates') return renderCoordinates();
    const title = document.createElement('h2');
    title.textContent = 'Paused';
    const status = document.createElement('p');
    status.className = 'credits';
    status.textContent = note;
    const where = document.createElement('p');
    where.className = 'credits position';
    where.textContent = position ? position() : '';
    const kind = race ? race.kind() : '';
    const raceButtons = kind ? [
      button('restart', kind === 'tour' ? 'Last checkpoint' : 'Restart race', () => { close(); race.restart(); }, '', 'R'),
      button('leave', kind === 'tour' ? 'Leave (progress saved)' : 'Leave race', () => { close(); race.leave(); }, '', '⌫'),
    ] : [];
    el.replaceChildren(
      title,
      button('resume', 'Resume', close, 'primary', 'Esc'),
      ...raceButtons,
      ...(note ? [status] : []),
      ...(onMap ? [button('map', 'Map', () => { close(); onMap(); }, '', 'M')] : []),
      button('settings', 'Settings', () => { view = 'settings'; note = ''; focusKey = 'volume-up'; render(); }, 'more'),
      ...(cheats ? [button('cheats', 'Debug cheats', () => { view = 'cheats'; note = ''; focusKey = cheats[0]?.key || (travelGps ? 'cheat-gps' : 'back'); render(); }, 'more')] : []),
      button('quit', 'Quit to the start menu', () => { close(); onQuit(); }),
      ...(where.textContent ? [where] : []),
    );
    /** @type {HTMLElement | null} */ (el.querySelector(`[data-key="${focusKey}"]`) || el.querySelector('button'))?.focus();
  }

  function setVolume(v) {
    audio.setVolume(settings.setVolume(v));
    render();
  }

  function close() {
    if (!open) return;
    open = false;
    gpsRequest++;
    note = '';
    view = 'main';
    waiting = '';
    el.hidden = true;
    el.replaceChildren();
    audio.setPaused(false);
    if (fromMenu) {
      fromMenu = false;
      const done = onDone;
      onDone = null;
      done?.();
    }
  }

  return {
    get open() { return open; },
    show() {
      if (open) return;
      open = true;
      fromMenu = false;
      focusKey = 'resume';
      el.hidden = false;
      audio.setPaused(true);
      render();
    },
    /**
     * The settings alone, from the start menu (no game running).
     * @param {() => void} [done] called when they close
     */
    showSettings(done) {
      if (open) return;
      open = true;
      fromMenu = true;
      onDone = done || null;
      view = 'settings';
      focusKey = 'volume-up';
      el.hidden = false;
      render();
    },
    close,
  };
}
