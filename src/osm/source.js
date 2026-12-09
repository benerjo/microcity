/**
 * Chunk sources: where raw OSM data for a chunk comes from.
 * Both expose loadChunk(key) -> Promise<{ elements: any[] }>.
 */
import { chunkBBox } from '../geo/chunks.js';
import { QUERY_VERSION } from './overpass.js';
import { recordState } from './cache.js';

/**
 * Cache first, Overpass on miss. Stale records are returned immediately and
 * refreshed in the background. Works without a cache (e.g. IndexedDB blocked).
 * @param {{ overpass: { fetchBBox: Function }, cache?: { getChunk: Function, putChunk: Function } | null }} deps
 */
export function createLiveSource({ overpass, cache = null }) {
  async function download(key) {
    const data = await overpass.fetchBBox(chunkBBox(key));
    if (cache) await cache.putChunk(key, data, QUERY_VERSION).catch(() => {});
    return data;
  }

  return {
    kind: 'live',
    async loadChunk(key) {
      const record = cache ? await cache.getChunk(key).catch(() => undefined) : undefined;
      const state = recordState(record, QUERY_VERSION, Date.now());
      if (state === 'fresh') return record.data;
      if (state === 'stale') {
        download(key).catch(() => {});
        return record.data;
      }
      return download(key);
    },
  };
}

/**
 * Offline source backed by a fixture file: { name, center: {lat, lon}, chunks: { key: raw } }.
 * Chunks not in the fixture are empty.
 */
export function createFixtureSource(fixture) {
  return {
    kind: 'fixture',
    center: fixture.center,
    async loadChunk(key) {
      return fixture.chunks[key] || { elements: [] };
    },
  };
}

/** @param {string} name @returns {Promise<any>} */
export async function loadFixture(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid fixture name "${name}"`);
  const res = await fetch(new URL(`../../tests/fixtures/${name}.json`, import.meta.url));
  if (!res.ok) throw new Error(`Fixture "${name}" not found`);
  return res.json();
}
