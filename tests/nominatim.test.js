import { test, assert, assertEqual } from './runner.js';
import { parseResults, createGeocoder } from '../src/ui/nominatim.js';

test('nominatim: parseResults keeps valid entries', () => {
  const r = parseResults([
    { lat: '48.85', lon: '2.36', display_name: 'Place des Vosges, Paris' },
    { lat: 'x', lon: '2' },
  ]);
  assertEqual(r.length, 1);
  assertEqual(r[0].lat, 48.85);
  assertEqual(r[0].label, 'Place des Vosges, Paris');
  assertEqual(parseResults(null).length, 0);
});

test('nominatim: same label at the same place is merged', () => {
  const r = parseResults([
    { lat: '48.8556', lon: '2.3655', display_name: 'Place des Vosges, Paris' },
    { lat: '48.8559', lon: '2.3652', display_name: 'Place des Vosges, Paris' },
    { lat: '45.0', lon: '5.0', display_name: 'Place des Vosges, Paris' },
    { lat: '48.8556', lon: '2.3655', display_name: 'Square Louis XIII, Paris' },
  ]);
  assertEqual(r.length, 3);
});

test('nominatim: requests are throttled', async () => {
  const times = [];
  const urls = [];
  const geo = createGeocoder({
    minIntervalMs: 60,
    fetchFn: async (url) => {
      times.push(performance.now());
      urls.push(url);
      return { ok: true, json: async () => [] };
    },
  });
  await Promise.all([geo.search('a'), geo.search('b'), geo.search('c')]);
  assertEqual(times.length, 3);
  assert(times[1] - times[0] >= 50 && times[2] - times[1] >= 50, `gaps ${times.map((t) => t.toFixed(0))}`);
  assert(urls[0].includes('format=jsonv2') && urls[0].includes('q=a'), urls[0]);
});

test('nominatim: empty query does not hit the network', async () => {
  let n = 0;
  const geo = createGeocoder({ fetchFn: async () => { n++; return { ok: true, json: async () => [] }; } });
  assertEqual((await geo.search('   ')).length, 0);
  assertEqual(n, 0);
});
