import { test, assertEqual } from './runner.js';
import { openCache, recordState, CACHE_CONFIG } from '../src/osm/cache.js';
import { createLiveSource, createFixtureSource } from '../src/osm/source.js';
import { QUERY_VERSION } from '../src/osm/overpass.js';

test('cache: recordState', () => {
  const now = 1e12;
  assertEqual(recordState(undefined, 1, now), 'missing');
  assertEqual(recordState({ version: 0, fetchedAt: now }, 1, now), 'missing');
  assertEqual(recordState({ version: 1, fetchedAt: now - 1000 }, 1, now), 'fresh');
  assertEqual(recordState({ version: 1, fetchedAt: now - CACHE_CONFIG.ttlMs - 1 }, 1, now), 'stale');
});

test('cache: IndexedDB round trip', async () => {
  const cache = await openCache('microcity-test');
  await cache.clear();
  await cache.putChunk('1_2', { elements: [{ type: 'node', id: 7 }] }, 3);
  const rec = await cache.getChunk('1_2');
  assertEqual(rec.version, 3);
  assertEqual(rec.data.elements[0].id, 7);
  assertEqual(await cache.getChunk('nope'), undefined);
  cache.close();
});

function memoryCache() {
  const m = new Map();
  return {
    m,
    getChunk: async (id) => m.get(id),
    putChunk: async (id, data, version) => { m.set(id, { id, data, version, fetchedAt: Date.now() }); },
  };
}

test('source: live source downloads once then serves from cache', async () => {
  let downloads = 0;
  const overpass = { fetchBBox: async () => { downloads++; return { elements: [] }; } };
  const cache = memoryCache();
  const src = createLiveSource({ overpass, cache });
  await src.loadChunk('9771_473');
  await src.loadChunk('9771_473');
  assertEqual(downloads, 1);
  assertEqual(cache.m.get('9771_473').version, QUERY_VERSION);
});

test('source: live source refetches an outdated query version', async () => {
  let downloads = 0;
  const overpass = { fetchBBox: async () => { downloads++; return { elements: [] }; } };
  const cache = memoryCache();
  cache.m.set('k', { id: 'k', version: QUERY_VERSION - 1, fetchedAt: Date.now(), data: { elements: [] } });
  await createLiveSource({ overpass, cache }).loadChunk('k');
  assertEqual(downloads, 1);
});

test('source: fixture returns empty data for unknown chunks', async () => {
  const src = createFixtureSource({ center: { lat: 0, lon: 0 }, chunks: { a: { elements: [1] } } });
  assertEqual((await src.loadChunk('a')).elements.length, 1);
  assertEqual((await src.loadChunk('b')).elements.length, 0);
});
