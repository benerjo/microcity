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
  // Simulated clock: the gaps do not depend on the machine (timer jitter, GC pauses).
  let t = 1000;
  const times = [];
  const urls = [];
  const geo = createGeocoder({
    minIntervalMs: 60,
    now: () => t,
    sleep: async (ms) => { t += ms; },
    fetchFn: async (url) => {
      times.push(t);
      t += 7; // the request itself takes time
      urls.push(url);
      return { ok: true, json: async () => [] };
    },
  });
  await Promise.all([geo.search('a'), geo.search('b'), geo.search('c')]);
  assertEqual(times.length, 3);
  assertEqual(times.join(','), '1000,1060,1120', 'sent 60 ms apart, the first at once');
  assert(urls[0].includes('format=jsonv2') && urls[0].includes('q=a'), urls[0]);
});

test('nominatim: empty query does not hit the network', async () => {
  let n = 0;
  const geo = createGeocoder({ fetchFn: async () => { n++; return { ok: true, json: async () => [] }; } });
  assertEqual((await geo.search('   ')).length, 0);
  assertEqual(n, 0);
});

test('nominatim: searches are bounded to the region', async () => {
  const urls = [];
  const geo = createGeocoder({
    minIntervalMs: 0,
    bounds: () => ({ south: 34.5, west: 32.2, north: 35.7, east: 34.6 }),
    fetchFn: async (url) => {
      urls.push(url);
      return { ok: true, json: async () => [
        { lat: '35.17', lon: '33.36', display_name: 'Nicosia' },
        { lat: '48.85', lon: '2.35', display_name: 'Paris' },
      ] };
    },
  });
  const results = await geo.search('city');
  assert(urls[0].includes('bounded=1') && urls[0].includes('viewbox=32.2%2C35.7%2C34.6%2C34.5'), urls[0]);
  assertEqual(results.map((r) => r.label).join(), 'Nicosia', 'results outside the region dropped');
});
