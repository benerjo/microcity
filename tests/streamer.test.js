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
import { wantedChunks, chunkDistanceM, chunksToUnload, createStreamer, STREAM_CONFIG } from '../src/world/streamer.js';
import { chunksAround, chunkBBox } from '../src/geo/chunks.js';
import { METERS_PER_DEGREE } from '../src/geo/projection.js';
import { createParser } from '../src/osm/parser-client.js';
import { parseOsm } from '../src/osm/parser.js';
import { createProjection } from '../src/geo/projection.js';

const LAT = 48.8556;
const LON = 2.3655;
const tick = () => new Promise((r) => setTimeout(r, 0));

test('streamer: wantedChunks = around the player, then extra chunks ahead', () => {
  const near = chunksAround(LAT, LON, STREAM_CONFIG.loadRadiusM);
  const still = wantedChunks(LAT, LON, LAT, LON);
  assertEqual(still.join(), near.join(), 'standing still: only the load square');
  const aheadLon = LON + 600 / (METERS_PER_DEGREE * Math.cos((LAT * Math.PI) / 180));
  const moving = wantedChunks(LAT, LON, LAT, aheadLon);
  assertEqual(moving.slice(0, near.length).join(), near.join(), 'nearest first');
  assert(moving.length > near.length, 'prefetch adds chunks');
  assertEqual(new Set(moving).size, moving.length, 'no duplicates');
});

test('streamer: chunkDistanceM is 0 inside and grows outside', () => {
  const key = chunksAround(LAT, LON, 1)[0];
  assertEqual(chunkDistanceM(key, LAT, LON), 0);
  const b = chunkBBox(key);
  const d = chunkDistanceM(key, b.north + 1000 / METERS_PER_DEGREE, LON);
  assert(Math.abs(d - 1000) < 1, `1 km north: ${d}`);
  const far = chunksToUnload(chunksAround(LAT, LON, 2000), LAT, LON, STREAM_CONFIG.unloadRadiusM);
  assert(far.length > 0 && !far.includes(key), 'far ones only');
});

function fakeDeps() {
  const calls = [];
  const world = { added: new Set(), addChunk(k) { this.added.add(k); }, removeChunk(k) { this.added.delete(k); } };
  const source = {
    fail: new Set(),
    async loadChunks(keys, onChunk, onError) {
      calls.push(keys);
      for (const k of keys) {
        await tick();
        if (this.fail.has(k)) onError(k, new Error('boom'));
        else onChunk(k, { elements: [], key: k });
      }
    },
  };
  return { calls, world, source, parse: async (raw) => raw };
}

test('streamer: loads once, unloads far chunks, drops loads that finish after an unload', async () => {
  const d = fakeDeps();
  const s = createStreamer({ ...d, clock: () => 0 });
  await s.update(LAT, LON, LAT, LON);
  const near = chunksAround(LAT, LON, STREAM_CONFIG.loadRadiusM);
  assertEqual(d.world.added.size, near.length);
  assertEqual(s.pending, 0);
  assertEqual(s.update(LAT, LON, LAT, LON), null, 'nothing new to load');

  // Teleport 5 km east: everything old unloads, a new set loads.
  const lon2 = LON + 5000 / (METERS_PER_DEGREE * Math.cos((LAT * Math.PI) / 180));
  const p = s.update(LAT, lon2, LAT, lon2);
  for (const k of near) assert(!s.states.has(k) && !d.world.added.has(k), `${k} unloaded`);
  // Go back before the new loads finish: they must not reach the world.
  const back = s.update(LAT, LON, LAT, LON);
  await Promise.all([p, back]);
  for (const k of chunksAround(LAT, lon2, STREAM_CONFIG.loadRadiusM)) assert(!d.world.added.has(k), `${k} dropped`);
  assertEqual(d.world.added.size, near.length);
});

test('streamer: a failed chunk is retried after retryS, then backs off', async () => {
  const d = fakeDeps();
  let now = 0;
  const near = chunksAround(LAT, LON, STREAM_CONFIG.loadRadiusM);
  d.source.fail.add(near[0]);
  const failed = [];
  const s = createStreamer({ ...d, clock: () => now, onFailed: (k) => failed.push(k) });
  await s.update(LAT, LON, LAT, LON);
  assertEqual(s.states.get(near[0]), 'error');
  assertEqual(failed.join(), near[0]);
  now = STREAM_CONFIG.retryS * 1000 - 1;
  assertEqual(s.update(LAT, LON, LAT, LON), null, 'too early');
  assertEqual(s.failed, 1);
  // Fails again: the next retry waits twice as long.
  now = STREAM_CONFIG.retryS * 1000 + 1;
  await s.update(LAT, LON, LAT, LON);
  assertEqual(s.states.get(near[0]), 'error');
  now += STREAM_CONFIG.retryS * 1000 + 1;
  assertEqual(s.update(LAT, LON, LAT, LON), null, 'backing off');
  d.source.fail.clear();
  now += STREAM_CONFIG.retryS * 1000;
  await s.update(LAT, LON, LAT, LON);
  assertEqual(s.states.get(near[0]), 'loaded');
  assertEqual(s.failed, 0);
});

test('streamer: settled waits for parsing after the source has delivered chunks', async () => {
  const d = fakeDeps();
  const releases = [];
  d.parse = (raw) => new Promise((resolve) => releases.push(() => resolve(raw)));
  const s = createStreamer({ ...d, clock: () => 0 });
  await s.update(LAT, LON, LAT, LON);
  let done = false;
  const settled = s.settled([...s.states.keys()]).then(() => { done = true; });
  await Promise.resolve();
  assert(!done && s.pending > 0, 'download completion does not mean parsing is finished');
  for (const release of releases) release();
  await settled;
  assertEqual(s.pending, 0);
  assertEqual(d.world.added.size, releases.length);
});

test('streamer: pinned chunks load, settle, and survive moving away until unpinned', async () => {
  const d = fakeDeps();
  const s = createStreamer({ ...d, clock: () => 0 });
  const lon2 = LON + 5000 / (METERS_PER_DEGREE * Math.cos((LAT * Math.PI) / 180));
  const far = chunksAround(LAT, lon2, 300);
  const failing = far[1];
  d.source.fail.add(failing);
  await s.pin(far);
  for (const k of far) assert(s.states.get(k) === (k === failing ? 'error' : 'loaded'), `${k} settled`);
  await s.update(LAT, LON, LAT, LON); // player 5 km away
  assert(d.world.added.has(far[0]), 'kept while pinned');
  s.unpin();
  s.update(LAT, LON, LAT, LON);
  assert(!d.world.added.has(far[0]) && !s.states.has(far[0]), 'unloaded after unpin');
  await s.settled([]); // nothing to wait for
});

test('parser worker: same output as the main thread, buffers transferred', async () => {
  const fixture = await (await fetch(new URL('./fixtures/paris-small.json', import.meta.url))).json();
  const raw = Object.values(fixture.chunks)[0];
  const parser = createParser(fixture.center);
  try {
    const viaWorker = await parser.parse(raw);
    assert(parser.usesWorker, 'worker in use');
    const direct = parseOsm(raw, createProjection(fixture.center));
    for (const g of ['roads', 'buildings', 'areas', 'lines', 'points']) {
      assertEqual(viaWorker[g].length, direct[g].length, g);
    }
    const a = viaWorker.buildings[10];
    const b = direct.buildings[10];
    assert(a.rings[0] instanceof Float32Array, 'typed arrays survive');
    assertEqual(Array.from(a.rings[0]).join(), Array.from(b.rings[0]).join(), 'same coordinates');
  } finally {
    parser.dispose();
  }
});

test('parser worker: queued chunks fall back one task at a time after a failure', async () => {
  const OriginalWorker = globalThis.Worker;
  let fake;
  class FailingWorker {
    constructor() { fake = this; }
    postMessage() {}
    terminate() { this.terminated = true; }
  }
  globalThis.Worker = FailingWorker;
  let degraded = 0;
  const parser = createParser({ lat: 35, lon: 33 }, { onDegraded: () => { degraded++; } });
  globalThis.Worker = OriginalWorker;
  try {
    const raw = { elements: [] };
    let completed = 0;
    const first = parser.parse(raw).then(() => { completed++; });
    const second = parser.parse(raw).then(() => { completed++; });
    fake.onerror({ message: 'test failure', preventDefault() {} });
    assert(!parser.usesWorker && fake.terminated);
    assertEqual(degraded, 1, 'failure is reported to the game');
    assertEqual(completed, 0, 'failure does not synchronously drain queued chunks');
    await first;
    assertEqual(completed, 1, 'another task is scheduled for the next chunk');
    await second;
    assertEqual(completed, 2);
  } finally {
    parser.dispose();
    globalThis.Worker = OriginalWorker;
  }
});

test('parser worker: dispose rejects queued work', async () => {
  const parser = createParser({ lat: 35, lon: 33 }, { useWorker: false });
  const pending = parser.parse({ elements: [] }).then(() => '', (err) => err.message);
  parser.dispose();
  assertEqual(await pending, 'Parser has been disposed');
});
