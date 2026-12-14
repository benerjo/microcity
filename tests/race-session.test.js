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
import { createRaceSession, corridorChunks, SESSION_CONFIG } from '../src/gameplay/race-session.js';
import { createRecords } from '../src/gameplay/records.js';
import { chunksAround } from '../src/geo/chunks.js';
import { createProjection } from '../src/geo/projection.js';
import { RACES, racesFor, raceTitle, raceKind, addGeneratedRaces } from '../src/gameplay/race-catalog.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { createCareer } from '../src/gameplay/career.js';
import { createArrest, ARREST_CONFIG } from '../src/gameplay/arrest.js';
import { createStreetLife } from '../src/gameplay/street-life.js';

const ORIGIN = { lat: 35, lon: 33 };

/** World with a 5 x 5 street grid (200 m blocks) east/south of the origin. */
function gridWorld() {
  const roads = [];
  const mk = (id, ids) => ({
    id, name: id, cls: 'residential', width: 8, drivable: true, oneway: 0, layer: 0, tunnel: false, nodes: ids,
    points: new Float32Array(ids.flatMap((n) => [(n % 10) * 200, Math.floor(n / 10) * 200])),
  });
  for (let r = 0; r < 5; r++) roads.push(mk(`r${r}`, [0, 1, 2, 3, 4].map((c) => r * 10 + c)));
  for (let c = 0; c < 5; c++) roads.push(mk(`c${c}`, [0, 1, 2, 3, 4].map((r) => r * 10 + c)));
  return { list: (g) => (g === 'roads' ? roads : []), flushObstacles: () => 0, obstacles: createSegmentGrid() };
}

function setup(def, rivals = 0, callbacks = {}) {
  const projection = createProjection(ORIGIN);
  const pinned = [];
  const streamer = { pin: async (keys) => { pinned.push(...keys); }, unpin: () => { pinned.length = 0; } };
  const placed = [];
  const mem = new Map();
  const records = createRecords({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const session = createRaceSession({
    races: [def], projection, world: gridWorld(), streamer, records,
    placeCar: (x, y, angle) => placed.push({ x, y, angle }),
    config: { ...SESSION_CONFIG, rivals },
    ...callbacks,
  });
  return { session, pinned, placed, projection };
}

test('race session: only restarting restores the pre-race car damage', async () => {
  const career = createCareer(null);
  career.damage(12);
  const before = career.current.damage;
  const { session } = setup(defAt([[0, 0], [800, 0]]), 0, {
    snapshotDamage: () => ({ id: career.current.id, damage: career.current.damage }),
    restoreDamage: (snapshot) => career.restoreDamage(snapshot),
  });
  await session.enter(session.markers[0].def);
  assertClose(career.current.damage, before, 1e-9, 'starting does not restore');
  career.damage(20);
  const hurt = career.current.damage;
  const car = { prevX: 0, prevY: 0, x: 0, y: 0 };
  session.step(car, 3);
  assert(session.rejoin(), 'rejoin on the route');
  assertClose(career.current.damage, hurt, 1e-9, 'rejoining keeps damage');
  session.restart();
  assertClose(career.current.damage, before, 1e-9, 'restart restores initial damage');
  career.damage(20);
  session.leave();
  assertClose(career.current.damage, hurt, 1e-9, 'leaving keeps damage');
  await session.enter(session.markers[0].def);
  career.damage(20);
  session.active.race.phase = 'finished';
  assert(career.current.damage > hurt, 'finishing keeps damage');
  session.restart();
  assertClose(career.current.damage, hurt, 1e-9, 'next race has a fresh baseline');
});

/** Race definition with waypoints given in world meters. */
function defAt(points, type = 'sprint', laps = 1) {
  const p = createProjection(ORIGIN);
  return { id: 't', region: 'test', town: 'Test', type, laps, waypoints: points.map(([x, y]) => { const g = p.toGeo(x, y); return [g.lat, g.lon]; }) };
}

test('race session: corridor covers the waypoints with a margin', () => {
  const keys = corridorChunks([[35, 33], [35.01, 33.01]], 400);
  for (const k of chunksAround(35.005, 33.005, 1)) assert(keys.includes(k), 'middle');
  assertEqual(new Set(keys).size, keys.length);
  assert(keys.length >= 16 && keys.length < 60, `${keys.length} chunks`);
});

test('race session: marker -> prepare -> countdown on the start line -> finish -> record', async () => {
  const { session, pinned, placed } = setup(defAt([[0, 0], [800, 0], [800, 800]]));
  assertEqual(session.markerAt({ x: 5, y: 3, speed: 2 })?.def.id, 't');
  assertEqual(session.markerAt({ x: 5, y: 3, speed: 20 }), null, 'too fast');
  assertEqual(session.markerAt({ x: 50, y: 0, speed: 0 }), null, 'too far');
  const err = await session.enter(session.markers[0].def);
  assertEqual(err, '');
  assert(pinned.length > 0, 'corridor pinned');
  assertEqual(session.mode, 'racing');
  assert(session.frozen, 'held during the countdown');
  assertClose(placed[0].x, 0, 0.5);
  assertClose(placed[0].angle, 0, 1e-3, 'facing east');
  assertEqual(session.active.name, 'r0 → c4');

  // Drive the route at 20 m/s.
  const route = session.active.route;
  let d = 0;
  let px = 0, py = 0;
  const events = [];
  for (let i = 0; i < 10000 && session.active.race.phase !== 'finished'; i++) {
    if (!session.frozen) d += 20 / 60;
    const x = d <= 800 ? d : 800, y = d <= 800 ? 0 : Math.min(d - 800, route.length);
    const ev = session.step({ prevX: px, prevY: py, x, y }, 1 / 60);
    if (ev) events.push(ev);
    px = x; py = y;
  }
  assertEqual(events[0], 'go');
  assertEqual(events[events.length - 1], 'finish');
  assert(session.active.result.isBest, 'first result is the record');
  assertClose(session.active.result.time, 80, 0.5); // the gate counts from its half-width away

  session.restart();
  assertEqual(session.active.race.phase, 'countdown');
  assertEqual(placed.length, 2, 'back on the start line');
  session.leave();
  assertEqual(session.mode, 'free');
  assertEqual(pinned.length, 0, 'unpinned');
});

test('race session: an unroutable race reports an error and stays free', async () => {
  const { session, pinned } = setup(defAt([[0, 0], [5000, 5000]]));
  const err = await session.enter(session.markers[0].def);
  assert(err.startsWith('Race unavailable'), err);
  assertEqual(session.mode, 'free');
  assertEqual(session.error, err);
  assertEqual(pinned.length, 0);
});

test('race session: warns after leaving the route and re-arms after returning', async () => {
  const { session } = setup(defAt([[0, 0], [800, 0], [800, 800]]));
  await session.enter(session.markers[0].def);
  const player = { prevX: 0, prevY: 0, x: 200, y: 50 };
  assertEqual(session.step(player, 3), 'go');
  let event = null;
  for (let i = 0; i < 60 && !event; i++) event = session.step(player, 1 / 60);
  assertEqual(event, 'off-course');
  assert(session.active.distanceFromRoute >= SESSION_CONFIG.offRouteM);
  player.y = 0;
  session.step(player, 1 / 60);
  player.y = 50;
  event = null;
  for (let i = 0; i < 60 && !event; i++) event = session.step(player, 1 / 60);
  assertEqual(event, 'off-course', 'warns again after returning to the route');
});

test('race cycle: recovery, arrest, lost race, fine, saved station and release', async () => {
  const { session, placed, projection } = setup(defAt([[0, 0], [800, 0], [800, 800]]));
  const def = session.markers[0].def;
  await session.enter(def);
  const player = { prevX: 0, prevY: 0, x: 200, y: 40 };
  assertEqual(session.step(player, 3), 'go');
  const timeBeforeRecovery = session.active.race.time;
  assertEqual(session.recover(player), 'route');
  assertEqual(session.active.race.time, timeBeforeRecovery + SESSION_CONFIG.recoverPenaltyS);
  assert(session.bust(), 'police bust ends the race');
  assert(session.active.result.busted);
  assertEqual(session.bestOf(def.id), null, 'a lost race does not create a record');

  const saved = new Map();
  const career = createCareer({ getItem: (key) => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) });
  const fine = career.busted(2, def);
  assert(fine > 0);
  assertEqual(career.finishRace(def, null), 0, 'a busted race pays no prize');
  career.damage(20);

  const arrest = createArrest({ ...ARREST_CONFIG, bustedS: 0.1, fadeS: 0.1, minCardS: 0.1, towTimeoutS: 1 });
  arrest.start({ fine, raceLost: true });
  arrest.step(0.11);
  assertEqual(arrest.step(0.11), 'tow');
  arrest.towDone('Police station');
  career.setLastPlace('fixture:paris-small', 48.8585, 2.3632, placed[0].angle, 'here');
  career.flush();
  arrest.step(0.11);
  assertEqual(arrest.step(0.11), 'released');

  const life = createStreetLife({ side: 1 });
  life.wanted.atLeast(2);
  life.release(10);
  assertEqual(life.wanted.stars, 0, 'released with a clean wanted level');
  const resumed = createCareer({ getItem: (key) => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) });
  assertEqual(resumed.lastPlace.resume, 'here', 'Continue resumes at the station');
  assertEqual(resumed.money, career.money);
  assert(resumed.current.damage > 0, 'vehicle damage survives the arrest save');
  assert(projection, 'the race recovery used the map projection');
});

test('race catalog: every race has an id, waypoints and a known type', () => {
  const ids = new Set();
  for (const r of RACES) {
    assert(!ids.has(r.id), `duplicate ${r.id}`);
    ids.add(r.id);
    assert(r.type === 'sprint' || r.type === 'circuit', r.id);
    if (r.region === 'cyprus') assert(r.category, `${r.id} has a car category`);
    // A tour stores only its start: its route is pre-computed (tools/region_tours.py).
    assert(r.waypoints.length >= (r.tour ? 1 : r.type === 'circuit' ? 3 : 2), r.id);
  }
  assert(racesFor('cyprus').length >= 6);
  assertEqual(racesFor('fixture:paris-small').length, 2);
  for (const r of RACES) assert(r.mode === 'street' || r.mode === 'closed', `${r.id} mode`);
  assert(RACES.some((r) => r.region === 'cyprus' && r.mode === 'closed') && RACES.some((r) => r.region === 'cyprus' && r.mode === 'street'), 'both modes on Cyprus');
});

test('race session: rivals line up ahead of the player, race and are ranked', async () => {
  const { session, placed } = setup(defAt([[0, 0], [800, 0], [800, 800]]), 3);
  await session.enter(session.markers[0].def);
  const a = session.active;
  assertEqual(session.rivalCars.length, 3);
  assert(placed[0].x < -5, `player at the back of the grid (${placed[0].x.toFixed(1)})`);
  for (const car of session.rivalCars) assert(car.x > placed[0].x + 3, 'rivals in front');
  // The player stays on the grid: every rival must finish ahead of it.
  const me = { prevX: placed[0].x, prevY: placed[0].y, x: placed[0].x, y: placed[0].y };
  for (let i = 0; i < 60 * 240 && a.rivals.rivals.some((r) => r.race.phase !== 'finished'); i++) {
    session.step(me, 1 / 60, [me, ...session.rivalCars]);
  }
  for (const r of a.rivals.rivals) assertEqual(r.race.phase, 'finished', `${r.name} finished`);
  assertEqual(a.position, 4, 'player last');
  const times = a.rivals.rivals.map((r) => r.race.time);
  assert(Math.min(...times) > 45 && Math.max(...times) < 150, `rival times ${times.map((t) => t.toFixed(1))}`);
});

test('race catalog: menu titles and kinds', () => {
  const byId = (id) => RACES.find((r) => r.id === id);
  assertEqual(raceTitle(byId('limassol-old-town')), 'Limassol · Old town');
  assertEqual(raceTitle(byId('cyprus-tour')), 'Tour of Cyprus');
  assertEqual(raceKind(byId('limassol-old-town')), 'City cars · Closed roads · circuit, 2 laps');
  assertEqual(raceKind(byId('limassol-seafront')), 'City cars · Street race · sprint');
  assertEqual(raceKind(byId('cyprus-tour')), 'Endurance · Grand tourers · Street race · island tour, progress saved');
  assertEqual(new Set(RACES.map(raceTitle)).size, RACES.length, 'titles are unique');
});

test('race catalog: town races generated at build time join the list after their town', () => {
  const list = [
    { id: 'a-1', region: 'r', town: 'A', type: 'sprint', mode: 'street', waypoints: [[1, 1], [1, 2]] },
    { id: 'b-1', region: 'r', town: 'B', type: 'sprint', mode: 'street', waypoints: [[1, 1], [1, 2]] },
    { id: 'tour', region: 'r', town: 'R', type: 'circuit', mode: 'street', tour: true, waypoints: [[1, 1]] },
  ];
  const doc = { races: [
    { id: 'a-circuit-1', region: 'r', town: 'A', name: 'A · Main street', type: 'circuit', category: 'city-cars', tier: 2, mode: 'closed', laps: 2, lengthM: 3600, waypoints: [[1, 1], [1, 2], [2, 2]] },
    { id: 'c-sprint-1', region: 'r', town: 'C', type: 'sprint', category: 'city-cars', tier: 1, mode: 'street', waypoints: [[1, 1], [1, 2]] },
    { id: 'a-1', region: 'r', town: 'A', type: 'sprint', mode: 'street', waypoints: [[1, 1], [1, 2]] },
    { id: 'bad', region: 'r', town: 'A', type: 'drift', category: 'unknown', mode: 'street', waypoints: [[1, 1], [1, 2]] },
    { id: 'other', region: 'elsewhere', town: 'A', type: 'sprint', mode: 'street', waypoints: [[1, 1], [1, 2]] },
  ] };
  assertEqual(addGeneratedRaces(list, doc, 'r'), 2);
  assertEqual(list.map((r) => r.id).join(), 'a-1,a-circuit-1,b-1,c-sprint-1,tour');
  assertEqual(raceTitle(list[1]), 'A · Main street');
  assertEqual(list[1].lengthM, 3600);
  assertEqual(addGeneratedRaces(list, null, 'r'), 0);
});
