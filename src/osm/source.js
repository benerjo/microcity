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
 * Chunk sources: where raw OSM data for chunks comes from.
 * Both expose loadChunks(keys, onChunk, onError) -> Promise<void>, calling
 * onChunk(key, raw) as soon as each chunk is available (in any order).
 * - static: the game's region (Cyprus), pre-built by tools/region_extract.py and served
 *   with the site;
 * - fixture: tests and offline playtests.
 */
import { chunkBBox, chunkIndex, chunkKey, parseChunkKey } from '../geo/chunks.js';

export const STATIC_CONFIG = {
  /** Chunk packs kept parsed in memory (each holds up to 16 chunks). */
  packsKept: 6,
};

/**
 * Offline source backed by a fixture file: { name, center: {lat, lon}, chunks: { key: raw } }.
 * Chunks not in the fixture are empty.
 */
export function createFixtureSource(fixture, stations = [], garages = { garages: [], towns: [] }) {
  return {
    kind: 'fixture',
    center: fixture.center,
    /** Whether the fixture actually supplies the chunk at these coordinates. */
    containsChunk(lat, lon) {
      const { iy, ix } = chunkIndex(lat, lon);
      return Object.prototype.hasOwnProperty.call(fixture.chunks, chunkKey(iy, ix));
    },
    /** Chunks of land (the explored share). */
    landChunks: Object.keys(fixture.chunks).length,
    /** Police stations (gameplay/arrest.js FIXTURE_STATIONS). */
    async loadStations() { return stations; },
    /** Dealers, workshops and towns (gameplay/garages.js FIXTURE_GARAGES). */
    async loadGarages() { return garages; },
    async loadChunks(keys, onChunk) {
      for (const key of keys) onChunk(key, fixture.chunks[key] || { elements: [] });
    },
  };
}

/**
 * Static region prepared by tools/region_extract.py and served with the site:
 * <base>/region.json and the chunks, packed by tools/region_pack.py into
 * <base>/p/<py>/<px>.json (`region.pack` x `region.pack` chunks per file:
 * `{ v, chunks: { "<iy>/<ix>": raw } }`), or one file per chunk <base>/c/<iy>/<ix>.json
 * when the region is not packed. region.json lists the chunks that exist (`rows`); any
 * other chunk is open sea and is never requested.
 * Not versioned with the code (shared by releases), so the base is page-relative.
 * The browser's HTTP cache keeps fetched chunks (no IndexedDB copy).
 * @param {string} name region folder under data/regions/
 * @param {{ fetchFn?: typeof fetch, baseUrl?: string }} [opts]
 */
export async function createStaticSource(name, { fetchFn = fetch.bind(globalThis), baseUrl = document.baseURI } = {}) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid region name "${name}"`);
  const base = new URL(`data/regions/${name}/`, baseUrl);
  const res = await fetchFn(new URL('region.json', base));
  if (!res.ok) throw new Error(`Region "${name}" not found`);
  const region = await res.json();
  const b = region.bbox;
  const exists = (key) => {
    const { iy, ix } = parseChunkKey(key);
    return (region.rows?.[iy] || []).some(([first, last]) => ix >= first && ix <= last);
  };
  const size = region.pack || 0;
  /** Packs fetched lately (a few: the streamer asks for neighbouring chunks in turn). */
  const packs = new Map();
  function packOf(py, px) {
    const id = `${py}/${px}`;
    let p = packs.get(id);
    if (p) {
      packs.delete(id); // most recent last
    } else {
      p = fetchFn(new URL(`p/${id}.json`, base)).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });
      p.catch(() => packs.delete(id));
    }
    packs.set(id, p);
    while (packs.size > STATIC_CONFIG.packsKept) packs.delete(packs.keys().next().value);
    return p;
  }
  async function loadOne(key) {
    const { iy, ix } = parseChunkKey(key);
    if (size) {
      const pack = await packOf(Math.floor(iy / size), Math.floor(ix / size));
      const raw = pack.chunks[`${iy}/${ix}`];
      if (!raw) throw new Error('chunk missing from its pack');
      return raw;
    }
    const r = await fetchFn(new URL(`c/${iy}/${ix}.json`, base));
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }
  let land = 0;
  for (const runs of Object.values(region.rows || {})) for (const [a, b] of runs) land += b - a + 1;
  return {
    kind: 'static',
    region,
    /** Chunks of land (the explored share). */
    landChunks: land,
    /** Is a point inside the region's bounding box? */
    contains: (lat, lon) => lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east,
    center: region.start || { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 },
    /** Main roads of the whole region (tools/region_overview.py), for the map screen. */
    async loadOverview() {
      const r = await fetchFn(new URL('overview.json', base));
      if (!r.ok) throw new Error(`overview not built (HTTP ${r.status})`);
      return r.json();
    },
    /** Police stations (tools/region_stations.py): [[lat, lon, name], ...]; none if not built. */
    async loadStations() {
      try {
        const r = await fetchFn(new URL('stations.json', base));
        return r.ok ? (await r.json()).stations || [] : [];
      } catch {
        return [];
      }
    },
    /**
     * Dealers, workshops and towns (tools/region_garages.py): { garages, towns }; none
     * if not built.
     */
    async loadGarages() {
      const get = async (file, key) => {
        try {
          const r = await fetchFn(new URL(file, base));
          return r.ok ? (await r.json())[key] || [] : [];
        } catch {
          return [];
        }
      };
      const [garages, towns] = await Promise.all([get('garages.json', 'garages'), get('towns.json', 'towns')]);
      return { garages, towns };
    },
    /** Town races generated at build time (tools/region_races.py): races.json, or none. */
    async loadRaces() {
      const r = await fetchFn(new URL('races.json', base));
      if (!r.ok) return { races: [] };
      return r.json();
    },
    /** A tour's pre-computed route (tools/region_tours.py): tours/<id>.json. */
    async loadTour(id) {
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Invalid tour id "${id}"`);
      const r = await fetchFn(new URL(`tours/${id}.json`, base));
      if (!r.ok) throw new Error(`tour not built (HTTP ${r.status})`);
      return r.json();
    },
    async loadChunks(keys, onChunk, onError) {
      await Promise.all(keys.map(async (key) => {
        if (!exists(key)) return onChunk(key, seaChunk(key));
        try {
          onChunk(key, await loadOne(key));
        } catch (err) {
          onError(key, err);
        }
      }));
    },
  };
}

/** A chunk with nothing but sea (compact format, see parser.js expandChunk). */
export function seaChunk(key) {
  const d = Math.round(chunkBBox(key).north * 1e7) - Math.round(chunkBBox(key).south * 1e7);
  return { key, v: 2, s: [[0, 0, 0, d, d, d, d, 0, 0, 0]] };
}

/** @param {string} name @returns {Promise<any>} */
export async function loadFixture(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid fixture name "${name}"`);
  const res = await fetch(new URL(`../../tests/fixtures/${name}.json`, import.meta.url));
  if (!res.ok) throw new Error(`Fixture "${name}" not found`);
  return res.json();
}
