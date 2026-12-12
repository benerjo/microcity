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
import { buildRoadGraph } from '../src/osm/roadgraph.js';
import { buildRaceRoute, placeCheckpoints, pointAt, routeName, nearestOnRoute, ROUTE_CONFIG } from '../src/gameplay/race-route.js';
import { createRace, stepRace, crossesGate, passesGate, formatTime, totalCheckpoints } from '../src/gameplay/race.js';
import { createRecords, RECORDS_KEY } from '../src/gameplay/records.js';

/** 5 x 5 street grid, 200 m blocks: rows "Row r" (west-east), columns "Col c". Node id r*10+c. */
function grid() {
  const roads = [];
  const mk = (id, name, ids) => ({
    id, name, cls: 'residential', width: 8, drivable: true, oneway: 0, layer: 0, tunnel: false,
    nodes: ids,
    points: new Float32Array(ids.flatMap((n) => [(n % 10) * 200, Math.floor(n / 10) * 200])),
  });
  for (let r = 0; r < 5; r++) roads.push(mk(`r${r}`, `Row ${r}`, [0, 1, 2, 3, 4].map((c) => r * 10 + c)));
  for (let c = 0; c < 5; c++) roads.push(mk(`c${c}`, `Col ${c}`, [0, 1, 2, 3, 4].map((r) => r * 10 + c)));
  return buildRoadGraph(roads);
}

test('race route: sprint along roads through waypoints', () => {
  const { route, error } = buildRaceRoute(grid(), [{ x: 0, y: 5 }, { x: 790, y: 0 }, { x: 800, y: 800 }]);
  assert(!error, error);
  assertClose(route.length, 1600, 1e-6);
  assertEqual(route.waypointDist.join(','), '0,800,1600');
  assertEqual(routeName(route, 'Town'), 'Row 0 → Col 4');
});

test('race route: circuit loops back to the start', () => {
  const { route, error } = buildRaceRoute(grid(), [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 0, y: 400 }], { loop: true });
  assert(!error, error);
  assertClose(route.length, 1600, 1e-6);
  const p = route.points;
  assertEqual(p[0], p[p.length - 2]);
  assertEqual(p[1], p[p.length - 1]);
  assert(routeName(route, 'Town').endsWith(' circuit'));
});

test('race route: bad waypoints are reported', () => {
  const g = grid();
  assert(buildRaceRoute(g, [{ x: 0, y: 0 }, { x: 5000, y: 0 }]).error.includes('not near a road'));
  assert(buildRaceRoute(g, [{ x: 0, y: 0 }, { x: 200, y: 0 }]).error.includes('out of range'));
  // On the grid the route goes round the block instead of turning back...
  assert(!buildRaceRoute(g, [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 200, y: 0 }]).error);
  // ...but out to the end of a dead-end road and back is a U-turn.
  const line = buildRoadGraph([{ id: 'l', name: 'L', cls: 'residential', width: 8, drivable: true, oneway: 0, layer: 0,
    nodes: [1, 2, 3, 4, 5], points: new Float32Array([0, 0, 200, 0, 400, 0, 600, 0, 800, 0]) }]);
  assert(buildRaceRoute(line, [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 200, y: 0 }]).error.includes('U-turn'));
});

test('race route: point and heading at a distance', () => {
  const { route } = buildRaceRoute(grid(), [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 800 }]);
  const a = pointAt(route, 300);
  assertClose(a.x, 300, 1e-4); assertClose(a.y, 0, 1e-4); assertClose(a.dirX, 1, 1e-6);
  const b = pointAt(route, 1000);
  assertClose(b.x, 800, 1e-4); assertClose(b.y, 200, 1e-4); assertClose(b.dirY, 1, 1e-6);
  assertClose(pointAt(route, 99999).y, 800, 1e-4);
  // Back on the route: the nearest point, within the stretch being raced.
  assertClose(nearestOnRoute(route, 310, 25), 310, 1e-3);
  assertClose(nearestOnRoute(route, 830, 400), 1200, 1e-3);
  assertClose(nearestOnRoute(route, 310, 25, 500, 1600), 500, 1e-3, 'clamped to the stretch');
});

test('race route: checkpoints at waypoints, gaps filled, finish last', () => {
  const { route } = buildRaceRoute(grid(), [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 800 }]);
  const cps = placeCheckpoints(route);
  const d = cps.map((c) => Math.round(c.dist));
  assertEqual(d[d.length - 1], 1600);
  assert(d.includes(800 + ROUTE_CONFIG.waypointGateOffsetM), 'waypoint gate, just after the junction');
  for (let i = 1; i < d.length; i++) assert(d[i] - d[i - 1] <= ROUTE_CONFIG.maxGapM + 1, `gap ${d[i - 1]}-${d[i]}`);
  assertEqual(d[0] <= ROUTE_CONFIG.maxGapM, true);
  assertClose(cps[0].halfWidth, 4 + ROUTE_CONFIG.gateMarginM, 1e-6);
});

test('race: gate crossing needs the motion to cross the line within its width', () => {
  const g = { x: 0, y: 0, dirX: 1, dirY: 0, halfWidth: 5 };
  assert(crossesGate(g, -1, 0, 1, 0));
  assert(crossesGate(g, 1, 4, -1, 4)); // backwards counts too
  assert(!crossesGate(g, -1, 6, 1, 6)); // beside the gate
  assert(!crossesGate(g, 1, 0, 2, 0)); // already past
  // Cutting the corner: moving along the gate line close to its center counts as passing.
  assert(!crossesGate(g, 0.5, -3, 0.5, 3));
  assert(passesGate(g, 0.5, -3, 0.5, 3));
  assert(!passesGate(g, 8, -3, 8, 3));
});

/** Drive a straight east-west race: checkpoints at x = 100, 200 (finish). */
function straightRace(laps = 1) {
  const cp = (x) => ({ x, y: 0, dirX: 1, dirY: 0, halfWidth: 6 });
  return createRace({ checkpoints: [cp(100), cp(200)], laps });
}

test('race: countdown, then checkpoints in order, then finish', () => {
  const race = straightRace();
  let x = 0;
  assertEqual(stepRace(race, x, 0, x, 0, 1), null);
  assertEqual(race.phase, 'countdown');
  assertEqual(stepRace(race, x, 0, x, 0, 2.5), 'go');
  assertEqual(race.phase, 'running');
  const events = [];
  for (let i = 0; i < 25; i++) { const e = stepRace(race, x, 0, x + 10, 0, 0.5); x += 10; if (e) events.push(e); }
  assertEqual(events.join(','), 'checkpoint,finish');
  assertEqual(race.phase, 'finished');
  assertEqual(race.splits.length, 2);
  assertClose(race.time, 10, 1e-9);
  assertEqual(stepRace(race, 0, 0, 300, 0, 1), null);
});

test('race: a later gate before the next one is a missed checkpoint, once', () => {
  const cp = (x) => ({ x, y: 0, dirX: 1, dirY: 0, halfWidth: 6 });
  const race = createRace({ checkpoints: [cp(100), cp(200), cp(300)] });
  stepRace(race, 0, 0, 0, 0, 5);
  // Go round the first gate (y = 50), then cross the second.
  assertEqual(stepRace(race, 90, 50, 110, 50, 0.1), null);
  assertEqual(stepRace(race, 190, 0, 210, 0, 0.1), 'missed');
  assertEqual(stepRace(race, 210, 0, 190, 0, 0.1), null); // same gate again: not repeated
  assertEqual(race.next, 0);
  assertEqual(stepRace(race, 90, 0, 110, 0, 0.1), 'checkpoint');
});

test('race: laps restart at the first checkpoint', () => {
  const race = straightRace(2);
  stepRace(race, 0, 0, 0, 0, 5);
  const ev = [];
  for (let lap = 0; lap < 2; lap++) {
    for (let x = 0; x < 300; x += 10) { const e = stepRace(race, x, 0, x + 10, 0, 0.1); if (e) ev.push(e); }
  }
  assertEqual(ev.join(','), 'checkpoint,lap,checkpoint,finish');
  assertEqual(race.lapTimes.length, 2);
  assertEqual(totalCheckpoints(race), 4);
});

test('race: time format', () => {
  assertEqual(formatTime(83.42), '1:23.4');
  assertEqual(formatTime(5), '0:05.0');
  assertEqual(formatTime(600.05), '10:00.0');
  assertEqual(formatTime(3599.9), '59:59.9');
  assertEqual(formatTime(3600), '1:00:00.0');
  assertEqual(formatTime(4 * 3600 + 65.25), '4:01:05.2');
});

test('records: best time kept, worse ignored, survives a reload', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const rec = createRecords(storage);
  assertEqual(rec.get('a'), null);
  assertEqual(rec.submit('a', { time: 60, splits: [30, 60], lapTimes: [60] }).isBest, true);
  const worse = rec.submit('a', { time: 70, splits: [], lapTimes: [] });
  assertEqual(worse.isBest, false);
  assertEqual(worse.previous, 60);
  assertEqual(createRecords(storage).get('a').time, 60);
  mem.set(RECORDS_KEY, '{broken');
  assertEqual(createRecords(storage).get('a'), null);
  assertEqual(createRecords(null).submit('b', { time: 1, splits: [], lapTimes: [] }).isBest, true);
});
