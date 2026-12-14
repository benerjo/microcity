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
import { test, assert, assertEqual, assertClose } from './runner.js';
import { routeFromTour, placeCheckpoints } from '../src/gameplay/race-route.js';
import { createRace, stepRace } from '../src/gameplay/race.js';
import { createTourSaves, snapshotTour, restoreRace, raceState, TOUR_SAVE_KEY } from '../src/gameplay/tour-save.js';
import { createRaceSession, SESSION_CONFIG } from '../src/gameplay/race-session.js';
import { createRecords } from '../src/gameplay/records.js';
import { createProjection } from '../src/geo/projection.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { projectOnRoute } from '../src/ai/driver.js';

const ORIGIN = { lat: 35, lon: 33 };

/**
 * A tour file (tools/region_tours.py format): a square loop of `sideM` meters, east then
 * south then west then north, a vertex every 100 m, on two roads.
 */
function squareTour(sideM = 2000) {
  const proj = createProjection(ORIGIN);
  const pts = [];
  const n = sideM / 100;
  for (let i = 0; i < n; i++) pts.push([i * 100, 0]);
  for (let i = 0; i < n; i++) pts.push([sideM, i * 100]);
  for (let i = 0; i < n; i++) pts.push([sideM - i * 100, sideM]);
  for (let i = 0; i <= n; i++) pts.push([0, sideM - i * 100]);
  const p = [];
  let plat = 0, plon = 0;
  for (const [x, y] of pts) {
    const g = proj.toGeo(x, y);
    const lat = Math.round(g.lat * 1e6), lon = Math.round(g.lon * 1e6);
    p.push(lat - plat, lon - plon);
    plat = lat; plon = lon;
  }
  const segs = pts.length - 1;
  return {
    v: 1, id: 'test-tour', name: 'Test tour', loop: true, length: 4 * sideM, p,
    w: [[2 * n, 100], [segs - 2 * n, 70]],
    n: [[0, 'North Road'], [2 * n, 'South Road']],
    wp: [0, 2 * n],
  };
}

const memStorage = () => {
  const mem = new Map();
  return { mem, getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
};

test('tour: a pre-computed route decodes to a race route', () => {
  const proj = createProjection(ORIGIN);
  const route = routeFromTour(squareTour(), (lat, lon) => proj.toWorld(lat, lon));
  assert(route.loop, 'loop');
  assertClose(route.length, 8000, 2);
  assertClose(route.points[0], 0, 0.2);
  const last = route.points.length - 2;
  assertClose(route.points[last], route.points[0], 0.2, 'closed loop');
  assertEqual(route.widths[0], 10);
  assertEqual(route.widths[route.widths.length - 1], 7);
  assertEqual(route.names.join('|'), 'North Road|South Road');
  assertClose(route.nameLengths.get('North Road'), 4000, 2);
  assertEqual(route.waypointDist.length, 3);
  assertClose(route.waypointDist[1], 4000, 2);
  const cps = placeCheckpoints(route);
  assert(cps.length >= 18, `${cps.length} gates`);
  assertClose(cps[cps.length - 1].dist, route.length, 1e-6, 'finish on the start line');
});

test('tour: projectOnRoute finds the same point when searching a window only', () => {
  const proj = createProjection(ORIGIN);
  const route = routeFromTour(squareTour(), (lat, lon) => proj.toWorld(lat, lon));
  assertClose(projectOnRoute(route, 2003, 1500, 3480), 3500, 1);
  assertClose(projectOnRoute(route, 30, 2, 7990), 8030, 1, 'past the line, unwrapped');
  assertClose(projectOnRoute(route, 2, 30, 7990), 7970, 1, 'before the line');
  assertClose(projectOnRoute(route, 2, 30, 10), -30, 1, 'just before the line: below 0');
  // Same results as scanning every segment (the version before the window search).
  const full = (x, y, hint, back = 30, ahead = 60) => {
    const p = route.points, cum = route.cum, L = route.length;
    let best = hint, bestD = Infinity;
    for (let s = 0; s < 3; s++) {
      const shift = (s - 1) * L + Math.floor(hint / L) * L;
      for (let i = 0; i + 1 < cum.length; i++) {
        const s0 = cum[i] + shift, s1 = cum[i + 1] + shift;
        if (s1 < hint - back || s0 > hint + ahead || s1 - s0 < 1e-6) continue;
        const ax = p[2 * i], ay = p[2 * i + 1], dx = p[2 * i + 2] - ax, dy = p[2 * i + 3] - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
        const d2 = (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2;
        if (d2 < bestD) { bestD = d2; best = s0 + (s1 - s0) * t; }
      }
    }
    return best;
  };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 500; k++) {
    const x = rnd() * 2400 - 200, y = rnd() * 2400 - 200, hint = rnd() * 10000 - 1000;
    assertClose(projectOnRoute(route, x, y, hint), full(x, y, hint), 1e-6, `${x}, ${y}, ${hint}`);
  }
});

test('tour save: race state and car poses round-trip through the storage', () => {
  const store = memStorage();
  const saves = createTourSaves(store);
  const cps = [{ dist: 100, x: 0, y: 0, dirX: 1, dirY: 0, halfWidth: 5 }, { dist: 300 }, { dist: 500 }];
  const race = createRace({ checkpoints: cps });
  race.phase = 'running'; race.time = 75.5; race.next = 2; race.splits = [10, 40];
  const toGeo = (x, y) => ({ lat: y / 1000, lon: x / 1000 });
  const rival = { race: createRace({ checkpoints: cps }), car: { x: 5, y: 6, angle: 1, gone: true }, dist: 290 };
  const snap = snapshotTour({ race, checkpoints: cps, rivals: { rivals: [rival] } }, { x: 2000, y: 1000, angle: 0.5 }, toGeo, 42);
  assertEqual(snap.dist, 300, 'last checkpoint passed');
  saves.put('t', snap);
  assert(store.mem.has(TOUR_SAVE_KEY));
  const back = createTourSaves(store).get('t');
  assertEqual(back.player.car.lat, 1);
  assertEqual(back.player.car.lon, 2);
  assertEqual(back.rivals[0].gone, true);
  assertEqual(back.rivals[0].dist, 290);
  const fresh = restoreRace(createRace({ checkpoints: cps }), back.player.race);
  assertEqual(fresh.phase, 'countdown', 'a new countdown before going on');
  assertEqual(fresh.time, 75.5);
  assertEqual(fresh.next, 2);
  assertEqual(fresh.splits.join(','), '10,40');
  snap.player.race.splits.push(99);
  assertEqual(raceState(race).splits.length, 2, 'copies, not shared arrays');
  saves.clear('t');
  assertEqual(createTourSaves(store).get('t'), null);
  assertEqual(createTourSaves({ getItem: () => '{bad json', setItem() {} }).get('t'), null);
});

test('tour save: malformed nested race and rival data is rejected', () => {
  const store = memStorage();
  const race = createRace({ checkpoints: [{ dist: 0 }] });
  const save = snapshotTour({ race, checkpoints: [{ dist: 0 }], rivals: {
    rivals: [{ race, car: { x: 0, y: 0, angle: 0 }, dist: 0 }],
  } }, { x: 0, y: 0, angle: 0 }, () => ({ lat: 35, lon: 33 }), 42);
  for (const corrupt of [
    (s) => { s.player.car.lon = 'bad'; },
    (s) => { s.player.race.splits = null; },
    (s) => { s.player.race.next = -1; },
    (s) => { s.rivals[0].race = null; },
    (s) => { s.rivals[0].gone = 'yes'; },
  ]) {
    const broken = JSON.parse(JSON.stringify(save));
    corrupt(broken);
    store.setItem(TOUR_SAVE_KEY, JSON.stringify({ tour: broken }));
    assertEqual(createTourSaves(store).get('tour'), null);
  }
});

function tourSetup(rivals = 2) {
  const projection = createProjection(ORIGIN);
  const doc = squareTour();
  const pinned = [];
  const placed = [];
  const store = memStorage();
  const tourSaves = createTourSaves(store);
  const world = { list: () => [], flushObstacles: () => 0, obstacles: createSegmentGrid() };
  const def = { id: 'test-tour', region: 'test', town: 'Test', type: 'circuit', laps: 1, mode: 'street', tour: true, name: 'Test tour', waypoints: [[ORIGIN.lat, ORIGIN.lon]] };
  const make = () => createRaceSession({
    races: [def], projection, world,
    streamer: { pin: async (keys) => { pinned.push(...keys); }, unpin: () => { pinned.length = 0; } },
    records: createRecords(memStorage()),
    placeCar: (x, y, angle) => placed.push({ x, y, angle }),
    loadTour: async (id) => { assertEqual(id, 'test-tour'); return doc; },
    tourSaves,
    config: { ...SESSION_CONFIG, rivals },
  });
  return { make, def, pinned, placed, tourSaves };
}

/** Drive the session along its route from distance d0 to d1 at 30 m/s. */
function drive(session, d0, d1) {
  const route = session.active.route;
  let d = d0;
  const at = (dist) => {
    const k = Math.min(dist, route.length - 1e-3);
    let i = 0;
    while (route.cum[i + 1] < k) i++;
    const t = (k - route.cum[i]) / (route.cum[i + 1] - route.cum[i]);
    return [route.points[2 * i] + (route.points[2 * i + 2] - route.points[2 * i]) * t,
      route.points[2 * i + 1] + (route.points[2 * i + 3] - route.points[2 * i + 1]) * t];
  };
  let [px, py] = at(d);
  const events = [];
  for (let i = 0; i < 100000 && d < d1 && session.active.race.phase !== 'finished'; i++) {
    if (!session.frozen) d += 0.5;
    const [x, y] = at(d);
    const ev = session.step({ prevX: px, prevY: py, x, y, angle: 0 }, 1 / 60);
    if (ev) events.push(ev);
    px = x; py = y;
  }
  return events;
}

test('tour session: loads the pre-computed route, saves at checkpoints, resumes after leaving', async () => {
  const { make, def, pinned, placed, tourSaves } = tourSetup();
  let session = make();
  assertEqual(await session.enter(def), '');
  assertEqual(session.active.name, 'Test tour');
  assert(pinned.length > 0 && pinned.length < 30, `only the start area pinned (${pinned.length})`);
  assertEqual(session.rivalCars.length, 2);
  const events = drive(session, 0, 3000);
  assert(events.includes('checkpoint'), 'gates passed');
  const save = tourSaves.get('test-tour');
  assert(save && save.player.race.next > 2, 'saved at a checkpoint');
  const next = session.active.race.next;
  const time = session.active.race.time;
  session.leave();
  const left = tourSaves.get('test-tour');
  assertClose(left.player.race.time, time, 1e-6, 'saved when leaving');
  assertEqual(session.tourSave('test-tour').player.race.next, next);

  // A new game session (e.g. after a reload): Enter continues where the player left.
  session = make();
  placed.length = 0;
  assertEqual(await session.enter(def), '');
  const a = session.active;
  assertEqual(a.race.phase, 'countdown');
  assertEqual(a.race.next, next);
  assertClose(a.race.time, time, 1e-6);
  assertEqual(session.rivalCars.length, 2);
  assert(Math.hypot(placed[0].x - 3000 + 2000, placed[0].y - 1000) < 30 || placed[0].y > 900, `player back where it left (${placed[0].x.toFixed(0)}, ${placed[0].y.toFixed(0)})`);

  // R: back at the last checkpoint passed, the clock running on.
  drive(session, 3000, 3001);
  assert(session.rejoin(), 'rejoin while running');
  const back = placed[placed.length - 1];
  const gate = a.checkpoints[a.race.next - 1];
  assertClose(back.x, gate.x, 0.5);
  assertClose(back.y, gate.y, 0.5);

  // Finishing clears the save; starting over too.
  const end = drive(session, gate.dist, 8100);
  assertEqual(end[end.length - 1], 'finish');
  assertEqual(tourSaves.get('test-tour'), null, 'finished: no save');
  assert(a.result.time > time, 'total time over both sessions');
});

test('tour session: busted keeps the last save, a fresh start drops it', async () => {
  const { make, def, tourSaves } = tourSetup(0);
  const session = make();
  await session.enter(def);
  drive(session, 0, 2500);
  const saved = tourSaves.get('test-tour');
  assert(saved, 'saved');
  assert(session.bust(), 'busted');
  session.leave();
  assertEqual(tourSaves.get('test-tour').player.race.next, saved.player.race.next, 'busted: not saved');
  await session.enter(def, { fresh: true });
  assertEqual(session.active.race.next, 0);
  assertEqual(session.active.race.time, 0);
  assertEqual(tourSaves.get('test-tour'), null, 'fresh start drops the save');
});
