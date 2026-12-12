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
 * Where the player has been: the map chunks (geo/chunks.js, 0.005°, about 550 x 450 m)
 * the camera has shown. The map screen greys the rest out and allows travelling only
 * to explored places. Saved in the career as compact runs per chunk row:
 * "iy:ix0-ix1,ix2;iy2:..." (a whole island explored row by row stays a few KB).
 * Pure: no DOM.
 */
import { chunkIndex, chunkKey } from '../geo/chunks.js';

export const EXPLORED_CONFIG = {
  /** The camera's view is marked every this many seconds. */
  markEveryS: 0.5,
  /** Margin around the visible rectangle (m) also counted as seen. */
  marginM: 0,
};

/** @param {string} text saved runs @returns {Set<string>} chunk keys */
export function decodeExplored(text) {
  const out = new Set();
  if (typeof text !== 'string' || !text) return out;
  for (const row of text.split(';')) {
    const [iyText, runs] = row.split(':');
    const iy = Number(iyText);
    if (!Number.isInteger(iy) || !runs) continue;
    for (const run of runs.split(',')) {
      const [a, b = a] = run.split('-').map(Number);
      if (!Number.isInteger(a) || !Number.isInteger(b) || b < a || b - a > 10000) continue;
      for (let ix = a; ix <= b; ix++) out.add(chunkKey(iy, ix));
    }
  }
  return out;
}

/** @param {Set<string>} keys chunk keys @returns {string} runs, rows and runs sorted */
export function encodeExplored(keys) {
  /** @type {Map<number, number[]>} */
  const rows = new Map();
  for (const k of keys) {
    const [iy, ix] = k.split('_').map(Number);
    if (!rows.has(iy)) rows.set(iy, []);
    rows.get(iy).push(ix);
  }
  const parts = [];
  for (const iy of [...rows.keys()].sort((a, b) => a - b)) {
    const xs = rows.get(iy).sort((a, b) => a - b);
    const runs = [];
    let start = xs[0], prev = xs[0];
    for (let i = 1; i <= xs.length; i++) {
      if (i < xs.length && xs[i] === prev + 1) { prev = xs[i]; continue; }
      runs.push(start === prev ? `${start}` : `${start}-${prev}`);
      if (i < xs.length) start = prev = xs[i];
    }
    parts.push(`${iy}:${runs.join(',')}`);
  }
  return parts.join(';');
}

/**
 * The explored chunks of one map, marked from the camera's view.
 * @param {string} [saved] encodeExplored text
 */
export function createExplored(saved = '') {
  const keys = decodeExplored(saved);
  let dirty = false;
  return {
    keys,
    /** Something was marked since the last `take()`. */
    get dirty() { return dirty; },
    /** @param {number} lat @param {number} lon */
    has(lat, lon) {
      const { iy, ix } = chunkIndex(lat, lon);
      return keys.has(chunkKey(iy, ix));
    },
    /**
     * Mark the chunks of a geographic rectangle (the camera's view).
     * @returns {number} chunks newly marked
     */
    markRect(south, west, north, east) {
      const a = chunkIndex(south, west), b = chunkIndex(north, east);
      let added = 0;
      for (let iy = a.iy; iy <= b.iy; iy++) {
        for (let ix = a.ix; ix <= b.ix; ix++) {
          const k = chunkKey(iy, ix);
          if (!keys.has(k)) { keys.add(k); added++; }
        }
      }
      if (added) dirty = true;
      return added;
    },
    /** The text to save, and the dirty flag cleared. */
    take() {
      dirty = false;
      return encodeExplored(keys);
    },
  };
}

/**
 * Why the player cannot travel from the map now, or ''.
 * @param {{ racing: boolean, stars: number }} s racing: a race is on (preparing, countdown,
 *   running or its results); stars: wanted level
 */
export function travelRefusal({ racing, stars }) {
  if (racing) return 'Not during a race: leave it first (pause menu).';
  if (stars > 0) return 'Lose the police first.';
  return '';
}
