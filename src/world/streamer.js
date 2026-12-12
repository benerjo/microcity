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
 * Chunk streaming around the player: decides which chunks to load (nearest first, plus a
 * prefetch area ahead in the driving direction) and which to unload (hysteresis), and
 * runs the load -> parse -> world.addChunk pipeline. Pinned chunks (a race corridor) are
 * loaded and kept whatever the player's position. No DOM.
 */
import { chunksAround, chunkBBox } from '../geo/chunks.js';
import { METERS_PER_DEGREE } from '../geo/projection.js';

export const STREAM_CONFIG = {
  /** Chunks overlapping this square half-size around the player are loaded. */
  loadRadiusM: 400,
  /** Chunks farther than this (square distance to the chunk edge) are unloaded. */
  unloadRadiusM: 800,
  /** Prefetch point: position + velocity * aheadS, at most maxAheadM away. */
  aheadS: 6,
  maxAheadM: 300,
  aheadRadiusM: 250,
  /** The HUD says "Loading map" only once chunks have been pending this long (s). */
  showAfterS: 2,
  /** A chunk that failed is retried after retryS, then twice as long after each new
   * failure, up to retryMaxS (a server hiccup heals fast, an outage is not hammered). */
  retryS: 5,
  retryMaxS: 60,
};

/**
 * Keys to have loaded: around the player (nearest first), then around the prefetch point.
 * @param {number} lat @param {number} lon player position
 * @param {number} aheadLat @param {number} aheadLon prefetch point
 * @param {typeof STREAM_CONFIG} [cfg]
 * @returns {string[]}
 */
export function wantedChunks(lat, lon, aheadLat, aheadLon, cfg = STREAM_CONFIG) {
  const keys = chunksAround(lat, lon, cfg.loadRadiusM);
  const seen = new Set(keys);
  for (const k of chunksAround(aheadLat, aheadLon, cfg.aheadRadiusM)) {
    if (!seen.has(k)) { seen.add(k); keys.push(k); }
  }
  return keys;
}

/**
 * Square (Chebyshev) distance in meters from a point to a chunk's rectangle, 0 inside.
 * @param {string} key @param {number} lat @param {number} lon
 */
export function chunkDistanceM(key, lat, lon) {
  const b = chunkBBox(key);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const dLat = Math.max(b.south - lat, 0, lat - b.north) * METERS_PER_DEGREE;
  const dLon = Math.max(b.west - lon, 0, lon - b.east) * METERS_PER_DEGREE * cosLat;
  return Math.max(dLat, dLon);
}

/**
 * @param {Iterable<string>} keys @param {number} lat @param {number} lon @param {number} radiusM
 * @returns {string[]} keys farther than radiusM
 */
export function chunksToUnload(keys, lat, lon, radiusM) {
  const out = [];
  for (const k of keys) if (chunkDistanceM(k, lat, lon) > radiusM) out.push(k);
  return out;
}

/**
 * @param {{
 *   source: { loadChunks: (keys: string[], onChunk: Function, onError: Function) => Promise<void> },
 *   parse: (raw: any) => Promise<any>,
 *   world: { addChunk: Function, removeChunk: Function },
 *   config?: typeof STREAM_CONFIG,
 *   onLoaded?: (key: string) => void,
 *   onFailed?: (key: string, err: Error) => void,
 *   onUnloaded?: (key: string) => void,
 *   clock?: () => number,
 * }} deps
 */
export function createStreamer({ source, parse, world, config = STREAM_CONFIG, onLoaded, onFailed, onUnloaded, clock = () => performance.now() }) {
  /** @type {Map<string, 'loading'|'loaded'|'error'>} */
  const states = new Map();
  /** key -> token of the current load, so a load finishing after an unload is dropped */
  const tokens = new Map();
  const failedAt = new Map();
  /** Failures in a row per chunk (back-off). */
  const failures = new Map();
  const retryDue = (key, now) =>
    now - failedAt.get(key) > Math.min(config.retryMaxS, config.retryS * 2 ** ((failures.get(key) || 1) - 1)) * 1000;
  let nextToken = 1;
  /** Keys kept loaded whatever the distance (see pin). */
  const pinned = new Set();
  /** @type {{ keys: string[], resolve: () => void }[]} */
  let waiters = [];

  /** Resolve the settled() promises whose chunks are all loaded or failed. */
  function checkWaiters() {
    if (!waiters.length) return;
    waiters = waiters.filter((w) => {
      const done = w.keys.every((k) => { const s = states.get(k); return s === 'loaded' || s === 'error'; });
      if (done) w.resolve();
      return !done;
    });
  }

  function fail(key, token, err) {
    if (tokens.get(key) !== token) return;
    states.set(key, 'error');
    failedAt.set(key, clock());
    failures.set(key, (failures.get(key) || 0) + 1);
    onFailed?.(key, err);
    checkWaiters();
  }

  function load(keys) {
    const mine = new Map();
    for (const key of keys) {
      const token = nextToken++;
      tokens.set(key, token);
      mine.set(key, token);
      states.set(key, 'loading');
    }
    return source.loadChunks(
      keys,
      (key, raw) => {
        const token = mine.get(key);
        if (tokens.get(key) !== token) return;
        parse(raw).then((parsed) => {
          if (tokens.get(key) !== token) return;
          world.addChunk(key, parsed);
          states.set(key, 'loaded');
          failures.delete(key);
          onLoaded?.(key);
          checkWaiters();
        }, (err) => fail(key, token, err));
      },
      (key, err) => fail(key, mine.get(key), err),
    ).catch((err) => { for (const key of keys) fail(key, mine.get(key), err); });
  }

  return {
    /** @type {ReadonlyMap<string, string>} */
    states,

    /** Number of chunks that failed (retried later). */
    get failed() {
      let n = 0;
      for (const s of states.values()) if (s === 'error') n++;
      return n;
    },

    /** Number of chunks still loading. */
    get pending() {
      let n = 0;
      for (const s of states.values()) if (s === 'loading') n++;
      return n;
    },

    /**
     * Start loads for missing chunks, unload far ones. Call a few times per second.
     * @returns {Promise<void> | null} settles when the loads started now are done
     */
    update(lat, lon, aheadLat, aheadLon) {
      const now = clock();
      const fresh = [];
      for (const key of wantedChunks(lat, lon, aheadLat, aheadLon, config)) {
        const s = states.get(key);
        if (!s || (s === 'error' && retryDue(key, now))) fresh.push(key);
      }
      // Pinned chunks (a race corridor) too, failed ones included, wherever the player is.
      for (const key of pinned) {
        if (fresh.includes(key)) continue;
        const s = states.get(key);
        if (!s || (s === 'error' && retryDue(key, now))) fresh.push(key);
      }
      for (const key of chunksToUnload(states.keys(), lat, lon, config.unloadRadiusM)) {
        if (pinned.has(key)) continue;
        const wasLoaded = states.get(key) === 'loaded';
        world.removeChunk(key);
        states.delete(key);
        if (wasLoaded) onUnloaded?.(key);
        tokens.delete(key);
        failedAt.delete(key);
        failures.delete(key);
      }
      return fresh.length ? load(fresh) : null;
    },

    /**
     * Keep these chunks loaded (loading them now if needed) until unpin().
     * @param {string[]} keys
     * @returns {Promise<void>} resolves when each of them is loaded or failed
     */
    pin(keys) {
      for (const k of keys) pinned.add(k);
      const fresh = keys.filter((k) => !states.has(k));
      if (fresh.length) load(fresh);
      return this.settled(keys);
    },

    /** Release the pinned chunks: the next update unloads the far ones. */
    unpin() {
      pinned.clear();
    },

    /** @param {string[]} keys @returns {Promise<void>} */
    settled(keys) {
      return new Promise((resolve) => {
        waiters.push({ keys, resolve });
        checkWaiters();
      });
    },
  };
}
