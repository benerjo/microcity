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
 * Nominatim geocoding. Usage policy: at most 1 request per second, search on
 * explicit submit only (no autocomplete). Searches can be bounded to the game's region:
 * Nominatim's viewbox + bounded=1, and results outside the box are dropped.
 */

export const NOMINATIM_CONFIG = {
  url: 'https://nominatim.openstreetmap.org/search',
  minIntervalMs: 1000,
  limit: 8,
  /** Results with the same label closer than this (degrees, ~300 m) are merged. */
  dedupeDeg: 0.003,
};

/**
 * @param {any[]} json raw jsonv2 results
 * @returns {{ lat: number, lon: number, label: string }[]}
 */
export function parseResults(json, bounds = null) {
  if (!Array.isArray(json)) return [];
  const out = [];
  for (const r of json) {
    const place = { lat: parseFloat(r.lat), lon: parseFloat(r.lon), label: String(r.display_name || '') };
    if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) continue;
    if (bounds && (place.lat < bounds.south || place.lat > bounds.north
      || place.lon < bounds.west || place.lon > bounds.east)) continue;
    // Same name for several OSM objects at one place (square, park, street): keep one.
    const dup = out.some((o) => o.label === place.label
      && Math.abs(o.lat - place.lat) < NOMINATIM_CONFIG.dedupeDeg
      && Math.abs(o.lon - place.lon) < NOMINATIM_CONFIG.dedupeDeg);
    if (!dup) out.push(place);
  }
  return out;
}

/**
 * @param {object} [opts]
 * @param {typeof fetch} [opts.fetchFn]
 * @param {number} [opts.minIntervalMs]
 * @param {() => ({ south: number, west: number, north: number, east: number } | null)} [opts.bounds]
 *   region to search in (read at each search)
 * @param {() => number} [opts.now] clock in ms (monotonic; injectable for tests)
 * @param {(ms: number) => Promise<void>} [opts.sleep]
 */
export function createGeocoder({
  fetchFn = fetch.bind(globalThis), minIntervalMs = NOMINATIM_CONFIG.minIntervalMs, bounds = () => null,
  now = () => performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  // Requests are chained: each one is sent at least minIntervalMs after the previous
  // one was actually sent, whatever the timer jitter. Monotonic clock (Date.now() can be
  // coarse or adjusted), checked again after waiting (a timer can fire early).
  let chain = Promise.resolve();
  let lastSent = -Infinity;

  async function send(q) {
    const params = new URLSearchParams({ q, format: 'jsonv2', limit: String(NOMINATIM_CONFIG.limit) });
    const b = bounds();
    if (b) {
      params.set('viewbox', [b.west, b.north, b.east, b.south].join(','));
      params.set('bounded', '1');
    }
    const url = `${NOMINATIM_CONFIG.url}?${params}`;
    for (let wait; (wait = lastSent + minIntervalMs - now()) > 0;) await sleep(Math.ceil(wait));
    lastSent = now();
    const res = await fetchFn(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Address search failed (HTTP ${res.status})`);
    return parseResults(await res.json(), b);
  }

  return {
    /** @param {string} query @returns {Promise<{ lat: number, lon: number, label: string }[]>} */
    search(query) {
      const q = query.trim();
      if (!q) return Promise.resolve([]);
      const run = chain.then(() => send(q));
      chain = run.catch(() => {});
      return run;
    },
  };
}
