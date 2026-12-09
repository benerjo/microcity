import { test, assert, assertEqual } from './runner.js';
import { planBatches, splitByChunks, createLiveSource, createFixtureSource } from '../src/osm/source.js';
import { chunkBBox, chunksAround } from '../src/geo/chunks.js';
import { QUERY_VERSION } from '../src/osm/overpass.js';

function memoryCache() {
  const m = new Map();
  return {
    m,
    getChunk: async (id) => m.get(id),
    putChunk: async (id, data, version) => { m.set(id, { id, data, version, fetchedAt: Date.now() }); },
  };
}

/** Collects onChunk / onError calls. */
function sink() {
  const got = new Map();
  const errors = new Map();
  return { got, errors, onChunk: (k, raw) => got.set(k, raw), onError: (k, e) => errors.set(k, e) };
}

test('source: planBatches groups 2x2 blocks, nearest first, bbox covers its chunks', () => {
  const keys = chunksAround(48.8556, 2.3655, 400);
  const batches = planBatches(keys);
  assertEqual(batches.flatMap((b) => b.keys).sort().join(), [...keys].sort().join(), 'every key once');
  assert(batches.length < keys.length, `${batches.length} requests for ${keys.length} chunks`);
  assert(batches[0].keys.includes(keys[0]), 'first batch has the nearest chunk');
  for (const b of batches) {
    assert(b.keys.length <= 4, 'at most 2x2');
    for (const k of b.keys) {
      const c = chunkBBox(k);
      assert(c.south >= b.bbox.south && c.north <= b.bbox.north && c.west >= b.bbox.west && c.east <= b.bbox.east, `${k} inside its batch bbox`);
    }
  }
  assertEqual(planBatches([]).length, 0);
});

test('source: splitByChunks by node position and way bounds', () => {
  const [a, b] = ['9771_472', '9771_473']; // lon 2.360-2.365 | 2.365-2.370
  const raw = { elements: [
    { type: 'node', id: 1, lat: 48.857, lon: 2.362 },
    { type: 'node', id: 2, lat: 48.857, lon: 2.368 },
    { type: 'way', id: 3, bounds: { minlat: 48.856, minlon: 2.363, maxlat: 48.858, maxlon: 2.367 } },
    { type: 'way', id: 4, bounds: { minlat: 48.856, minlon: 2.366, maxlat: 48.858, maxlon: 2.369 } },
    { type: 'relation', id: 5 },
  ] };
  const parts = splitByChunks(raw, [a, b]);
  assertEqual(parts.get(a).elements.map((e) => e.id).join(), '1,3,5');
  assertEqual(parts.get(b).elements.map((e) => e.id).join(), '2,3,4,5');
});

test('source: live source batches misses into one request and caches each chunk', async () => {
  const bboxes = [];
  const overpass = { fetchBBox: async (bbox) => { bboxes.push(bbox); return { elements: [{ type: 'node', id: 1, lat: 48.857, lon: 2.362 }] }; } };
  const cache = memoryCache();
  const src = createLiveSource({ overpass, cache });
  const s = sink();
  await src.loadChunks(['9771_472', '9771_473'], s.onChunk, s.onError);
  assertEqual(bboxes.length, 1, 'one request for two chunks of the same block');
  assertEqual(s.got.size, 2);
  assertEqual(s.got.get('9771_472').elements.length, 1);
  assertEqual(s.got.get('9771_473').elements.length, 0);
  assertEqual(cache.m.get('9771_473').version, QUERY_VERSION);

  const s2 = sink();
  await src.loadChunks(['9771_472', '9771_473'], s2.onChunk, s2.onError);
  assertEqual(bboxes.length, 1, 'second load served from cache');
  assertEqual(s2.got.size, 2);
});

test('source: outdated query version is refetched, errors reach every chunk of the batch', async () => {
  let downloads = 0;
  const cache = memoryCache();
  cache.m.set('9771_472', { id: '9771_472', version: QUERY_VERSION - 1, fetchedAt: Date.now(), data: { elements: [] } });
  const ok = createLiveSource({ overpass: { fetchBBox: async () => { downloads++; return { elements: [] }; } }, cache });
  await ok.loadChunks(['9771_472'], () => {}, () => {});
  assertEqual(downloads, 1);

  const failing = createLiveSource({ overpass: { fetchBBox: async () => { throw new Error('down'); } } });
  const s = sink();
  await failing.loadChunks(['9771_472', '9771_473'], s.onChunk, s.onError);
  assertEqual(s.errors.size, 2);
  assertEqual(s.got.size, 0);
});

test('source: fixture returns empty data for unknown chunks', async () => {
  const src = createFixtureSource({ center: { lat: 0, lon: 0 }, chunks: { a: { elements: [1] } } });
  const s = sink();
  await src.loadChunks(['a', 'b'], s.onChunk, s.onError);
  assertEqual(s.got.get('a').elements.length, 1);
  assertEqual(s.got.get('b').elements.length, 0);
});
