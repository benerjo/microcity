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
import { createTraffic, chooseEdge, laneOffset, turnSpeed, TRAFFIC_CONFIG } from '../src/ai/traffic.js';
import { buildRoadGraph } from '../src/osm/roadgraph.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { createRng } from '../src/core/rng.js';
import { resolveAllPairs } from '../src/world/vehicle-contacts.js';
import { createFleet } from '../src/ai/fleet.js';
import { createStreetLife } from '../src/gameplay/street-life.js';
import { createVehicle } from '../src/entities/vehicle-physics.js';
import { stepDriving } from '../src/gameplay/drive-step.js';

/** 5 x 5 street grid, 200 m blocks; node id = row * 10 + col. */
function gridRoads(props = {}) {
  const roads = [];
  const mk = (id, ids) => {
    const points = new Float32Array(ids.flatMap((n) => [(n % 10) * 200, Math.floor(n / 10) * 200]));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
      minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1]);
    }
    return { id, name: id, cls: 'residential', width: 8, drivable: true, oneway: 0, layer: 0, tunnel: false, nodes: ids, points, bbox: { minX, minY, maxX, maxY }, ...props };
  };
  for (let r = 0; r < 5; r++) roads.push(mk(`r${r}`, [0, 1, 2, 3, 4].map((c) => r * 10 + c)));
  for (let c = 0; c < 5; c++) roads.push(mk(`c${c}`, [0, 1, 2, 3, 4].map((r) => r * 10 + c)));
  return roads;
}

test('traffic: lane offset, turn speed', () => {
  assertEqual(laneOffset({ width: 8, oneway: 0 }), 2);
  assertEqual(laneOffset({ width: 6, oneway: 0 }), 1.5);
  assertEqual(laneOffset({ width: 8, oneway: 1 }), 0, 'one-way: middle of the road');
  assertEqual(turnSpeed(0.05, 14), 14);
  const right = turnSpeed(Math.PI / 2, 14);
  assert(right < 6 && right >= TRAFFIC_CONFIG.minTurnSpeed, `90° at ${right.toFixed(1)} m/s`);
});

test('traffic: junction choice never turns back, respects one-way streets', () => {
  const roads = gridRoads();
  roads[2].oneway = -1; // r2 only westbound
  const g = buildRoadGraph(roads);
  const at = g.index.get(22), from = g.index.get(21); // arriving eastbound at (400, 400)
  const seen = new Set();
  const rng = createRng(3);
  for (let i = 0; i < 200; i++) seen.add(g.ids[chooseEdge(g, at, from, 1, 0, rng.next).to]);
  assert(!seen.has(21), 'no U-turn');
  assert(!seen.has(23), 'not against the one-way');
  assert(seen.has(12) && seen.has(32), 'turns left and right');
  // Dead end: back the way it came.
  const end = g.index.get(4);
  const back = chooseEdge(buildRoadGraph([roads[0]]), buildRoadGraph([roads[0]]).index.get(4), buildRoadGraph([roads[0]]).index.get(3), 1, 0, rng.next);
  assert(back && end !== undefined, 'dead end gives an edge back');
});

test('traffic: spawns out of sight, drives on the left in Cyprus, keeps its distance', () => {
  const roads = gridRoads();
  const grid = createSegmentGrid();
  const traffic = createTraffic({ region: 'cyprus', rng: createRng(7) });
  const player = { x: 400, y: 400, vx: 0, vy: 0, speed: 0, angle: 0, halfLength: 2.15, halfWidth: 0.9 };
  let crashes = 0, laneChecks = 0, wrongSide = 0;
  for (let i = 0; i < 60 * 30; i++) {
    const others = [player, ...traffic.cars];
    traffic.update(1 / 60, { roads, grid, player, others });
    resolveAllPairs(traffic.cars, (a, b, s) => { if (s > 3) crashes++; });
    if (i === 0) for (const c of traffic.cars) assert(Math.hypot(c.x - 400, c.y - 400) >= TRAFFIC_CONFIG.spawnMinM - 1, 'spawned out of sight');
    for (const c of traffic.cars) {
      // Eastbound or westbound on a row road: left lane = north of the center line.
      if (Math.abs(c.vx) > 3 && Math.abs(c.vy) < 0.5) {
        const row = Math.round(c.y / 200) * 200;
        if (Math.abs(c.y - row) < 4 && Math.abs(c.x % 200 - 100) < 70) {
          laneChecks++;
          if (Math.sign(c.y - row) !== (c.vx > 0 ? -1 : 1)) wrongSide++;
        }
      }
    }
  }
  assert(traffic.cars.length >= 5, `${traffic.cars.length} cars`);
  assert(laneChecks > 100, `${laneChecks} lane samples`);
  assert(wrongSide / laneChecks < 0.02, `${wrongSide}/${laneChecks} on the wrong side`);
  assert(crashes <= 1, `${crashes} crashes`);
  traffic.enabled = false;
  traffic.update(1 / 60, { roads, grid, player, others: [] });
  assertEqual(traffic.cars.length, 0, 'disabled: cleared');
});

test('traffic: buses and trucks on main roads only, dressed, capped, keep their distance', () => {
  const roads = gridRoads();
  for (const r of roads) if (r.id === 'r2' || r.id === 'c2') r.cls = 'primary';
  const grid = createSegmentGrid();
  const config = { ...TRAFFIC_CONFIG, heavyShare: 1 };
  const traffic = createTraffic({ region: 'cyprus', rng: createRng(11), config });
  const player = { x: 400, y: 400, vx: 0, vy: 0, speed: 0, angle: 0, halfLength: 2.15, halfWidth: 0.9 };
  let heavySeen = 0, offMain = 0, samples = 0, crashes = 0;
  const kinds = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    traffic.update(1 / 60, { roads, grid, player, others: [player, ...traffic.cars] });
    resolveAllPairs(traffic.cars, (a, b, s) => { if (s > 3) crashes++; });
    let heavy = 0;
    for (const c of traffic.cars) {
      if (c.type !== 'bus' && c.type !== 'truck') continue;
      heavy++;
      kinds.add(c.livery || c.kind);
      assert(c.type === 'bus' ? !!c.livery : !!(c.kind && c.cab), 'dressed');
      samples++;
      if (Math.abs(c.x - 400) > 6 && Math.abs(c.y - 400) > 6) offMain++;
    }
    heavySeen = Math.max(heavySeen, heavy);
    assert(heavy <= config.maxHeavy, `${heavy} heavy vehicles`);
  }
  assert(heavySeen >= 2, `${heavySeen} heavy at once`);
  assert(kinds.size >= 2, `looks: ${[...kinds]}`);
  assert(offMain / samples < 0.1, `${offMain}/${samples} samples off the main roads`);
  assert(crashes <= 1, `${crashes} crashes`);
  // Option off: no new heavy vehicles.
  traffic.clear();
  traffic.heavy = false;
  for (let i = 0; i < 60 * 5; i++) traffic.update(1 / 60, { roads, grid, player, others: [player, ...traffic.cars] });
  assert(traffic.cars.length > 0 && traffic.cars.every((c) => c.type !== 'bus' && c.type !== 'truck'), 'heavy off');
});

test('traffic: heavy vehicles keep to the main road at a junction', () => {
  const roads = gridRoads();
  roads[2].cls = 'primary'; // r2 eastbound through (400, 400)
  const g = buildRoadGraph(roads);
  const at = g.index.get(22), from = g.index.get(21);
  const rng = createRng(5);
  let side = 0;
  for (let i = 0; i < 300; i++) if (g.ids[chooseEdge(g, at, from, 1, 0, rng.next, TRAFFIC_CONFIG, true).to] !== 23) side++;
  assert(side < 15, `${side}/300 turns into side streets`);
});

test('traffic: closed-road race suspends civilian traffic and pedestrians', () => {
  const roads = gridRoads();
  const grid = createSegmentGrid();
  const fleet = createFleet({ region: 'fixture:paris-small', traffic: true });
  const life = createStreetLife({ side: 1 });
  const car = createVehicle('compact', 400, 400, 0);
  for (let i = 0; i < 60 * 30; i++) {
    fleet.traffic.update(1 / 60, { roads, grid, player: car, others: [car, ...fleet.traffic.cars] });
  }
  assert(fleet.traffic.cars.length > 0, 'civilian traffic is active before the race');
  const world = { obstacles: grid, list: (group) => group === 'roads' ? roads : [] };
  const raceControls = { update() {}, flash() {}, banner() {} };
  const races = {
    mode: 'racing', frozen: false, rivalCars: [],
    active: { mode: 'closed', race: { phase: 'running' }, spectators: [] },
  };
  const input = { action: () => false, actionPressed: () => false, endStep() {} };
  const effects = { update() {} };
  const audio = { update() {}, siren() {} };
  for (let i = 0; i < 120; i++) {
    stepDriving({ input, car, dt: 1 / 60, races, fleet, life, raceControls, world, effects, audio, locked: true });
  }
  assert(fleet.traffic.suspended);
  assertEqual(fleet.traffic.cars.length, 0, 'civilian traffic cleared');
  assertEqual(life.pedestrians.peds.length, 0, 'ambient pedestrians do not spawn');
  assert(life.wanted.frozen, 'wanted level stays frozen');
});
