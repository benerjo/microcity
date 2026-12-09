/**
 * Chunk sources: where raw OSM data for chunks comes from.
 * Both expose loadChunks(keys, onChunk, onError) -> Promise<void>, calling
 * onChunk(key, raw) as soon as each chunk is available (in any order).
 */
import { chunkBBox, parseChunkKey, chunkKey } from '../geo/chunks.js';
import { QUERY_VERSION } from './overpass.js';
import { recordState } from './cache.js';

export const BATCH_CONFIG = {
  /** Chunks per side of a request block: missing chunks in the same block share one request. */
  block: 2,
};

/**
 * Group chunk keys into requests. Chunks of the same block × block cell of the chunk
 * grid share one bounding-box request (one request for 4 chunks took 44 s vs ~40 s for
 * 1 chunk when measured). Batches keep the order of first appearance in `keys`, so
 * nearest-first input gives nearest-first batches.
 * @param {string[]} keys
 * @param {number} [block]
 * @returns {{ keys: string[], bbox: { south: number, west: number, north: number, east: number } }[]}
 */
export function planBatches(keys, block = BATCH_CONFIG.block) {
  const groups = new Map();
  for (const key of keys) {
    const { iy, ix } = parseChunkKey(key);
    const cell = chunkKey(Math.floor(iy / block), Math.floor(ix / block));
    if (!groups.has(cell)) groups.set(cell, []);
    groups.get(cell).push(key);
  }
  return [...groups.values()].map((group) => {
    const boxes = group.map(chunkBBox);
    return {
      keys: group,
      bbox: {
        south: Math.min(...boxes.map((b) => b.south)),
        west: Math.min(...boxes.map((b) => b.west)),
        north: Math.max(...boxes.map((b) => b.north)),
        east: Math.max(...boxes.map((b) => b.east)),
      },
    };
  });
}

/**
 * Split one response into per-chunk responses so each chunk is cached on its own.
 * Nodes go to the chunks containing them; ways and relations (with `out geom` bounds)
 * to every chunk their bounds overlap. Elements without position info go everywhere.
 * Features shared by several chunks are de-duplicated later by the world.
 * @param {{ elements: any[] }} raw
 * @param {string[]} keys
 * @returns {Map<string, { elements: any[] }>}
 */
export function splitByChunks(raw, keys) {
  const parts = new Map(keys.map((k) => [k, { elements: [] }]));
  const boxes = keys.map((k) => [k, chunkBBox(k)]);
  for (const e of raw.elements) {
    for (const [k, b] of boxes) {
      let inside;
      if (e.type === 'node') {
        inside = e.lat >= b.south && e.lat <= b.north && e.lon >= b.west && e.lon <= b.east;
      } else if (e.bounds) {
        const o = e.bounds;
        inside = o.maxlat >= b.south && o.minlat <= b.north && o.maxlon >= b.west && o.minlon <= b.east;
      } else {
        inside = true;
      }
      if (inside) parts.get(k).elements.push(e);
    }
  }
  return parts;
}

/**
 * Cache first, Overpass on miss (batched). Stale records are delivered immediately
 * and refreshed in the background. Works without a cache (e.g. IndexedDB blocked).
 * @param {{ overpass: { fetchBBox: Function }, cache?: { getChunk: Function, putChunk: Function } | null }} deps
 */
export function createLiveSource({ overpass, cache = null }) {
  async function download(keys, onChunk, onError) {
    await Promise.all(planBatches(keys).map(async (batch) => {
      try {
        const raw = await overpass.fetchBBox(batch.bbox);
        for (const [key, part] of splitByChunks(raw, batch.keys)) {
          if (cache) await cache.putChunk(key, part, QUERY_VERSION).catch(() => {});
          onChunk(key, part);
        }
      } catch (err) {
        for (const key of batch.keys) onError(key, err);
      }
    }));
  }

  return {
    kind: 'live',
    /**
     * @param {string[]} keys nearest first
     * @param {(key: string, raw: { elements: any[] }) => void} onChunk
     * @param {(key: string, err: Error) => void} onError
     */
    async loadChunks(keys, onChunk, onError) {
      const now = Date.now();
      const records = await Promise.all(keys.map((k) => (cache ? cache.getChunk(k).catch(() => undefined) : undefined)));
      const missing = [];
      const stale = [];
      keys.forEach((key, i) => {
        const state = recordState(records[i], QUERY_VERSION, now);
        if (state === 'missing') missing.push(key);
        else {
          onChunk(key, records[i].data);
          if (state === 'stale') stale.push(key);
        }
      });
      await download(missing, onChunk, onError);
      // Refresh outdated chunks for next time; the current session keeps the old data.
      if (stale.length) download(stale, () => {}, () => {});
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
    async loadChunks(keys, onChunk) {
      for (const key of keys) onChunk(key, fixture.chunks[key] || { elements: [] });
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
