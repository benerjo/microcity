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
 * Player settings (volume, mute, camera zoom, key bindings), saved in localStorage. Pure apart from
 * the injected storage, so it is unit tested with a fake one.
 */

export const SETTINGS_KEY = 'microcity.settings.v1';

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy', rivalSpeed: 0.7, damage: 0.35 },
  { id: 'normal', label: 'Normal', rivalSpeed: 0.85, damage: 0.65 },
  { id: 'hard', label: 'Hard', rivalSpeed: 1, damage: 1 },
];

export const SETTINGS_CONFIG = {
  /** Volume step of the pause menu's − / + buttons. */
  volumeStep: 0.1,
  /** Camera zoom factors (1 = the default view, more = closer): range and menu step. */
  zoomMin: 0.5,
  zoomMax: 2.5,
  zoomStep: 0.1,
};

/**
 * The world's life, each part on or off in the pause menu (Scenery): a modest computer
 * plays with fewer of them. Every one is on by default. `ground: true` ones are baked in
 * the ground tiles (redrawn when changed); `props: true` ones are also solid props.
 */
export const SCENERY_OPTIONS = [
  { key: 'streetDetail', label: 'Street detail (manholes, cracks, grass, bays, kerb ramps)', ground: true },
  { key: 'parkedCars', label: 'Parked cars', props: ['parked'] },
  { key: 'dayNight', label: 'Day and night' },
  { key: 'market', label: 'Market stalls', props: ['stall'] },
  { key: 'flags', label: 'Flags', props: ['flagpole'] },
  { key: 'terraces', label: 'Café terraces', props: ['cafe_table', 'cafe_chair'] },
  { key: 'windTrees', label: 'Trees in the wind' },
  { key: 'birds', label: 'Pigeons' },
  { key: 'surf', label: 'Surf on the coast' },
  { key: 'roofDetail', label: 'Roof detail (ridges, domes, solar heaters)' },
  { key: 'washing', label: 'Washing lines on roofs' },
  { key: 'powerLines', label: 'Power lines', ground: true, props: ['power_tower', 'power_pole'] },
  { key: 'energy', label: 'Substations and solar farms', ground: true },
  { key: 'boats', props: ['boat'], label: 'Boats' },
  { key: 'heavyTraffic', label: 'Buses and trucks in the traffic' },
];

/** @returns {Record<string, boolean>} every scenery option on */
export function defaultScenery() {
  return Object.fromEntries(SCENERY_OPTIONS.map((o) => [o.key, true]));
}

/**
 * @returns {{ volume: number, muted: boolean, zoomRest: number, zoomFast: number, difficulty: string, scenery: Record<string, boolean>, keys: Record<string, string[]> }}
 *   zoomRest / zoomFast: camera zoom factors when stopped and at full speed;
 *   scenery: SCENERY_OPTIONS on or off; keys: rebound actions only
 */
export function defaultSettings() {
  return { volume: 0.8, muted: false, zoomRest: 1, zoomFast: 1, difficulty: 'normal', scenery: defaultScenery(), keys: {} };
}

/** A zoom factor within the range, on the step. @param {number} v */
export function clampZoom(v, config = SETTINGS_CONFIG) {
  const r = Math.round(v / config.zoomStep) * config.zoomStep;
  return Math.max(config.zoomMin, Math.min(config.zoomMax, Math.round(r * 100) / 100));
}

const isCodeList = (v) => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string' && /^[A-Za-z0-9]+$/.test(c));

/**
 * @param {Storage | null} [storage] null: nothing is saved (tests, fixtures)
 */
export function createSettings(storage = globalThis.localStorage ?? null) {
  let data = defaultSettings();
  try {
    const saved = JSON.parse(storage?.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (Number.isFinite(saved.volume)) data.volume = clamp01(saved.volume);
      if (typeof saved.muted === 'boolean') data.muted = saved.muted;
      if (Number.isFinite(saved.zoomRest)) data.zoomRest = clampZoom(saved.zoomRest);
      if (Number.isFinite(saved.zoomFast)) data.zoomFast = clampZoom(saved.zoomFast);
      if (DIFFICULTIES.some((d) => d.id === saved.difficulty)) data.difficulty = saved.difficulty;
      if (saved.scenery && typeof saved.scenery === 'object') {
        for (const o of SCENERY_OPTIONS) {
          if (typeof saved.scenery[o.key] === 'boolean') data.scenery[o.key] = saved.scenery[o.key];
        }
      } else if (saved.scenery === 'light') {
        // Before the options: 'light' dropped what is drawn every frame.
        for (const k of ['terraces', 'windTrees', 'birds', 'surf']) data.scenery[k] = false;
      }
      if (saved.keys && typeof saved.keys === 'object') {
        for (const [action, codes] of Object.entries(saved.keys)) if (isCodeList(codes)) data.keys[action] = codes;
      }
    }
  } catch { /* corrupt or unavailable storage: defaults */ }

  function save() {
    try { storage?.setItem(SETTINGS_KEY, JSON.stringify(data)); } catch { /* full or blocked */ }
  }

  return {
    get volume() { return data.volume; },
    get muted() { return data.muted; },
    get zoomRest() { return data.zoomRest; },
    get zoomFast() { return data.zoomFast; },
    get difficulty() { return DIFFICULTIES.find((d) => d.id === data.difficulty); },
    /** @param {string} id a difficulty from DIFFICULTIES */
    setDifficulty(id) {
      if (!DIFFICULTIES.some((d) => d.id === id)) throw new Error(`Unknown difficulty "${id}"`);
      data.difficulty = id;
      save();
    },
    /** Scenery options (SCENERY_OPTIONS keys): read every frame, do not modify. */
    get scenery() { return data.scenery; },
    /** @param {string} key a SCENERY_OPTIONS key @param {boolean} on */
    setScenery(key, on) {
      if (!SCENERY_OPTIONS.some((o) => o.key === key)) return;
      data.scenery = { ...data.scenery, [key]: !!on };
      save();
    },
    /**
     * @param {'zoomRest'|'zoomFast'} which @param {number} v factor, clamped to the range and step
     * @returns {number} the saved value
     */
    setZoom(which, v) {
      data[which] = clampZoom(v);
      save();
      return data[which];
    },
    /** @param {number} v 0..1, rounded to the step */
    setVolume(v) {
      const step = SETTINGS_CONFIG.volumeStep;
      data.volume = clamp01(Math.round(v / step) * step);
      save();
      return data.volume;
    },
    /** @param {boolean} m */
    setMuted(m) {
      data.muted = !!m;
      save();
    },
    /**
     * The default bindings with the player's changes, written into `target` (the object
     * the input reads, kept the same).
     * @param {Record<string, string[]>} defaults @param {Record<string, string[]>} [target]
     */
    applyBindings(defaults, target = {}) {
      for (const [action, codes] of Object.entries(defaults)) target[action] = data.keys[action] || codes;
      return target;
    },
    /** Save the bindings that differ from the defaults. */
    saveBindings(bindings, defaults) {
      data.keys = {};
      for (const [action, codes] of Object.entries(bindings)) {
        if (codes.join() !== (defaults[action] || []).join()) data.keys[action] = [...codes];
      }
      save();
    },
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Math.round(v * 100) / 100));
}
