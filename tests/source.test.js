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
import { createFixtureSource, createStaticSource } from '../src/osm/source.js';

/** Collects onChunk / onError calls. */
function sink() {
  const got = new Map();
  const errors = new Map();
  return { got, errors, onChunk: (k, raw) => got.set(k, raw), onError: (k, e) => errors.set(k, e) };
}

const REGION = {
  name: 'test', format: 2, bbox: { south: 34.6, west: 32.3, north: 35.7, east: 34.6 },
  start: { lat: 35.17, lon: 33.36 }, rows: { 6934: [[6608, 6609]] },
};

test('source: fixture reports whether coordinates are within a supplied chunk', () => {
  const src = createFixtureSource({ center: { lat: 34.67, lon: 33.04 }, chunks: { '6934_6608': { elements: [] } } });
  assert(src.containsChunk(34.671, 33.041));
  assert(!src.containsChunk(34.68, 33.041));
  assert(!src.containsChunk(90, 0));
});

/** Fake fetch serving region.json and chunk files from a map of path -> body. */
function fakeFetch(files, log) {
  return async (url) => {
    const path = new URL(url).pathname.replace(/^.*data\/regions\/test\//, '');
    log.push(path);
    if (!(path in files)) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => files[path] };
  };
}

test('source: static region fetches listed chunks, makes the others sea, reports errors', async () => {
  const log = [];
  const files = { 'region.json': REGION, 'c/6934/6608.json': { key: '6934_6608', v: 2, n: [1], p: [0, 0] } };
  const src = await createStaticSource('test', { fetchFn: fakeFetch(files, log), baseUrl: 'http://x/game/' });
  assertEqual(src.center.lat, 35.17, 'start point from region.json');
  assert(src.contains(35, 33) && !src.contains(48.8, 2.3), 'bbox check');
  const s = sink();
  await src.loadChunks(['6934_6608', '6934_6609', '7000_7000'], s.onChunk, s.onError);
  assertEqual(s.got.get('6934_6608').n.length, 1, 'listed chunk fetched');
  assert(s.got.get('7000_7000').s, 'unlisted chunk is sea');
  assert(!log.includes('c/7000/7000.json'), 'unlisted chunk never requested');
  assert(s.errors.has('6934_6609'), 'listed but missing file is an error (retried later)');
});

test('source: a packed region fetches each pack once for its chunks', async () => {
  const log = [];
  // Pack of 4: chunks 6934_6608 and 6934_6609 are both in p/1733/1652.json.
  const files = {
    'region.json': { ...REGION, pack: 4 },
    'p/1733/1652.json': { v: 1, chunks: { '6934/6608': { key: '6934_6608', v: 2, n: [1], p: [0, 0] } } },
  };
  const src = await createStaticSource('test', { fetchFn: fakeFetch(files, log), baseUrl: 'http://x/game/' });
  const s = sink();
  await src.loadChunks(['6934_6608', '6934_6609', '7000_7000'], s.onChunk, s.onError);
  assertEqual(s.got.get('6934_6608').n.length, 1, 'chunk read from its pack');
  assert(s.errors.has('6934_6609'), 'a listed chunk missing from its pack is an error');
  assert(s.got.get('7000_7000').s, 'unlisted chunk is sea');
  await src.loadChunks(['6934_6608'], s.onChunk, s.onError);
  assertEqual(log.filter((p) => p.startsWith('p/')).length, 1, 'the pack is fetched once');
  assert(!log.some((p) => p.startsWith('c/')), 'no chunk file requested');
});

test('source: static region rejects bad names and a missing region', async () => {
  let failed = false;
  try { await createStaticSource('../x', { fetchFn: fakeFetch({}, []), baseUrl: 'http://x/' }); } catch { failed = true; }
  assert(failed, 'invalid name');
  failed = false;
  try { await createStaticSource('test', { fetchFn: fakeFetch({}, []), baseUrl: 'http://x/' }); } catch { failed = true; }
  assert(failed, 'missing region.json');
});

test('source: fixture returns empty data for unknown chunks', async () => {
  const src = createFixtureSource({ center: { lat: 0, lon: 0 }, chunks: { a: { elements: [1] } } });
  const s = sink();
  await src.loadChunks(['a', 'b'], s.onChunk, s.onError);
  assertEqual(s.got.get('a').elements.length, 1);
  assertEqual(s.got.get('b').elements.length, 0);
});
