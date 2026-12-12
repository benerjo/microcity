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
 * Parses raw OSM JSON in a module worker (parser.worker.js), falling back to the
 * main thread if workers are unavailable or the worker fails to load.
 */
import { parseOsm } from './parser.js';
import { createProjection } from '../geo/projection.js';

/**
 * @param {{ lat: number, lon: number }} origin projection origin of the session
 * @param {{ useWorker?: boolean }} [opts]
 */
export function createParser(origin, { useWorker = true } = {}) {
  const projection = createProjection(origin);
  /** @type {Map<number, { raw: any, resolve: Function, reject: Function }>} */
  const pending = new Map();
  let nextId = 1;
  let worker = null;

  function fallBackToMainThread(reason) {
    if (worker) worker.terminate();
    worker = null;
    if (reason) console.warn('Parser worker unavailable, parsing on the main thread:', reason);
    for (const [id, p] of pending) {
      pending.delete(id);
      try { p.resolve(parseOsm(p.raw, projection)); } catch (err) { p.reject(err); }
    }
  }

  if (useWorker && typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./parser.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const p = pending.get(data.id);
        if (!p) return;
        pending.delete(data.id);
        if (data.error) p.reject(new Error(data.error));
        else p.resolve(data.parsed);
      };
      worker.onerror = (e) => {
        e.preventDefault?.();
        fallBackToMainThread(e.message || 'worker error');
      };
    } catch (err) {
      worker = null;
      console.warn('Parser worker unavailable, parsing on the main thread:', err);
    }
  }

  return {
    get usesWorker() { return worker !== null; },

    /** @param {{ elements: any[] }} raw @returns {Promise<ReturnType<typeof parseOsm>>} */
    parse(raw) {
      if (!worker) return Promise.resolve().then(() => parseOsm(raw, projection));
      return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { raw, resolve, reject });
        worker.postMessage({ id, raw, origin });
      });
    },

    dispose() {
      if (worker) worker.terminate();
      worker = null;
      pending.clear();
    },
  };
}
