import { test, assertEqual } from './runner.js';
import { openCache, recordState, CACHE_CONFIG } from '../src/osm/cache.js';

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
