import { test, assert, assertEqual } from './runner.js';
import { buildQuery, parseResponse, createOverpassClient, OVERPASS_CONFIG } from '../src/osm/overpass.js';

const bbox = { south: 48.855, west: 2.365, north: 48.86, east: 2.37 };
const noSleep = async () => {};

function fakeResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, text: async () => body };
}

test('overpass: query uses s,w,n,e bbox order and json output', () => {
  const q = buildQuery(bbox);
  assert(q.startsWith('[out:json]'), 'json output');
  assert(q.includes('way["building"](48.855,2.365,48.86,2.37);'), 'bbox order');
  assert(q.includes('relation["building"]'), 'multipolygon buildings');
  assert(q.endsWith('out geom qt;'), 'inline geometry, no recursion');
});

test('overpass: parseResponse rejects HTML error pages and error remarks', () => {
  let threw = false;
  try { parseResponse('<?xml version="1.0"?><html>Error</html>'); } catch { threw = true; }
  assert(threw, 'html rejected');
  threw = false;
  try { parseResponse('{"elements":[],"remark":"runtime error: Query timed out"}'); } catch { threw = true; }
  assert(threw, 'timeout remark rejected');
  assertEqual(parseResponse('{"elements":[{"type":"node"}]}').elements.length, 1);
});

test('overpass: falls back to the next endpoint on bad answers', async () => {
  const calls = [];
  const client = createOverpassClient({
    endpoints: ['a', 'b', 'c'],
    sleep: noSleep,
    storage: null,
    fetchFn: async (url) => {
      calls.push(url);
      if (url === 'a') return fakeResponse(429, '');
      if (url === 'b') return fakeResponse(200, '<html>error</html>');
      return fakeResponse(200, '{"elements":[]}');
    },
  });
  const data = await client.fetchBBox(bbox);
  assertEqual(data.elements.length, 0);
  assertEqual(calls.join(','), 'a,b,c');
  // the working endpoint is now preferred
  await client.fetchBBox(bbox);
  assertEqual(calls[3], 'c');
});

test('overpass: retries rounds with backoff, then fails', async () => {
  const sleeps = [];
  let n = 0;
  const client = createOverpassClient({
    endpoints: ['a'],
    storage: null,
    sleep: async (ms) => { sleeps.push(ms); },
    fetchFn: async () => { n++; throw new Error('network down'); },
  });
  let error = null;
  try { await client.fetchBBox(bbox); } catch (e) { error = e; }
  assert(error && /network down/.test(error.message), 'last error surfaced');
  assertEqual(n, OVERPASS_CONFIG.maxRounds);
  assert(sleeps.length === OVERPASS_CONFIG.maxRounds - 1 && sleeps[1] === sleeps[0] * 2, 'exponential backoff');
});

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}

test('overpass: at most 2 requests in flight, the rest wait their turn', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  let done = 0;
  const client = createOverpassClient({
    endpoints: ['a'],
    sleep: noSleep,
    storage: null,
    fetchFn: async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      done++;
      return fakeResponse(200, '{"elements":[]}');
    },
  });
  const first = [client.fetchBBox(bbox), client.fetchBBox(bbox), client.fetchBBox(bbox)];
  await first[0];
  // A new caller arriving right when a slot is handed over must not exceed the limit.
  const more = [client.fetchBBox(bbox), client.fetchBBox(bbox)];
  await Promise.all([...first, ...more]);
  assertEqual(maxInFlight, 2);
  assertEqual(done, 5);
});

test('overpass: the working endpoint is remembered across sessions', async () => {
  const storage = memoryStorage();
  const fetchFn = async (url) => (url === 'b' ? fakeResponse(200, '{"elements":[]}') : fakeResponse(504, ''));
  const first = createOverpassClient({ endpoints: ['a', 'b'], sleep: noSleep, storage, fetchFn });
  await first.fetchBBox(bbox);
  assertEqual(storage.m.get('microcity.overpass.endpoint'), 'b');
  const calls = [];
  const second = createOverpassClient({
    endpoints: ['a', 'b'], sleep: noSleep, storage,
    fetchFn: async (url) => { calls.push(url); return fakeResponse(200, '{"elements":[]}'); },
  });
  assertEqual(second.preferred, 1);
  await second.fetchBBox(bbox);
  assertEqual(calls[0], 'b', 'starts with the remembered endpoint');
  const unknown = createOverpassClient({ endpoints: ['a', 'b'], storage: memoryStorage({ 'microcity.overpass.endpoint': 'zzz' }) });
  assertEqual(unknown.preferred, 0, 'unknown stored endpoint is ignored');
});
