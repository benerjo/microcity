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
import { createPedestrians, PEDESTRIAN_CONFIG } from '../src/ai/pedestrians.js';
import { createPolice, nodeAhead } from '../src/ai/police.js';
import { policePursuitTarget, POLICE_CONFIG } from '../src/ai/police-config.js';
import { createWanted } from '../src/gameplay/wanted.js';
import { closeRoads, crossesRoute } from '../src/gameplay/closed-roads.js';
import { buildRoadGraph, walkable } from '../src/osm/roadgraph.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { segmentBlocked } from '../src/world/collision.js';
import { createRng } from '../src/core/rng.js';
import { createVehicle } from '../src/entities/vehicle-physics.js';
import { resolveAllPairs } from '../src/world/vehicle-contacts.js';
import { gridRoads, still } from './street-helpers.js';

const DT = 1 / 60;

test('pedestrians: horn makes only nearby pedestrians on the same level flee', () => {
  const peds = createPedestrians({ rng: createRng(5) });
  const near = { x: 4, y: 3, state: 'walk', level: 0 };
  const far = { x: 100, y: 0, state: 'walk', level: 0 };
  const raised = { x: 4, y: 3, state: 'walk', level: 1 };
  const down = { x: 2, y: 0, state: 'down', level: 0 };
  peds.peds.push(near, far, raised, down);
  peds.honk({ x: 0, y: 0, angle: 0, level: 0 });
  assertEqual(near.state, 'flee');
  assert(near.fleeX > 0 && near.fleeY > 0, 'runs away');
  assertEqual(near.t, PEDESTRIAN_CONFIG.hornS);
  assertEqual(far.state, 'walk');
  assertEqual(raised.state, 'walk');
  assertEqual(down.state, 'down');
});

test('walkable: footways and streets with sidewalks, not tunnels', () => {
  const base = { nodes: [1, 2], layer: 0, tunnel: false };
  assert(walkable({ ...base, cls: 'residential', drivable: true, sidewalk: true }));
  assert(!walkable({ ...base, cls: 'primary', drivable: true, sidewalk: false }), 'no sidewalk');
  assert(walkable({ ...base, cls: 'footway', drivable: false }));
  assert(!walkable({ ...base, cls: 'footway', drivable: false, tunnel: true }));
  assert(!walkable({ ...base, cls: 'footway', drivable: false, layer: -1 }), 'underground');
});

test('segmentBlocked: line of sight through walls', () => {
  const grid = createSegmentGrid();
  grid.addSegment('w', 0, -5, 0, 5);
  assert(segmentBlocked(grid, -5, 0, 5, 0), 'through the wall');
  assert(!segmentBlocked(grid, -5, 10, 5, 10), 'beside it');
  assert(!segmentBlocked(grid, -5, 0, -1, 0), 'stops short');
});

test('pedestrians: spawn around the player on sidewalks, keep walking', () => {
  const roads = gridRoads({ n: 6, block: 100 });
  const grid = createSegmentGrid();
  const peds = createPedestrians({ rng: createRng(5) });
  const player = still(250, 250);
  for (let i = 0; i < 60 * 20; i++) peds.step(DT, { roads, grid, player, cars: [player], ambient: true });
  const list = peds.peds;
  assert(list.length >= PEDESTRIAN_CONFIG.maxPeds / 2, `${list.length} pedestrians`);
  let onSidewalk = 0;
  for (const p of list) {
    const d = Math.hypot(p.x - player.x, p.y - player.y);
    assert(d < PEDESTRIAN_CONFIG.despawnM, 'despawned when far');
    // Distance to the nearest street centerline (grid every 100 m).
    const off = Math.min(Math.abs(p.x - Math.round(p.x / 100) * 100), Math.abs(p.y - Math.round(p.y / 100) * 100));
    if (off > 4 && off < 6.5) onSidewalk++;
  }
  assert(onSidewalk >= list.length * 0.7, `${onSidewalk}/${list.length} on a sidewalk`);
  assert(list.some((p) => p.speed > 0.5), 'walking');
});

test('pedestrians: a fast car knocks one down (hit event), the walk resumes later', () => {
  const roads = gridRoads({ n: 6, block: 100 });
  const grid = createSegmentGrid();
  const peds = createPedestrians({ rng: createRng(9) });
  const player = still(250, 250);
  for (let i = 0; i < 10 && !peds.peds.length; i++) peds.step(DT, { roads, grid, player, cars: [player], ambient: true });
  const p = peds.peds[0];
  const car = { ...still(p.x - 1, p.y), vx: 12, vy: 0, speed: 12 };
  const hits = peds.step(DT, { roads, grid, player, cars: [car], ambient: true });
  assertEqual(hits.length, 1);
  assertEqual(hits[0].car, car);
  assertEqual(p.state, 'down');
  for (let i = 0; i < 60 * (PEDESTRIAN_CONFIG.downS + 2); i++) peds.step(DT, { roads, grid, player, cars: [], ambient: true });
  assert(p.state !== 'down', 'gets up');
});

test('pedestrians: spectators stand at their spots; closed race clears walkers nearby only', () => {
  const peds = createPedestrians({ rng: createRng(1) });
  peds.setSpectators([{ x: 10, y: 20, angle: 0 }, { x: 12, y: 20, angle: 0 }]);
  assertEqual(peds.spectators.length, 2);
  const player = still(500, 500);
  for (let i = 0; i < 120; i++) peds.step(DT, { roads: gridRoads(), grid: createSegmentGrid(), player, cars: [], ambient: false });
  assertEqual(peds.spectators[0].state, 'watch');
  assert(Math.hypot(peds.spectators[0].x - 10, peds.spectators[0].y - 20) < 0.5, 'stays');
  peds.setSpectators([]);
  assertEqual(peds.spectators.length, 0);
});

test('police: nodeAhead follows the street', () => {
  const g = buildRoadGraph(gridRoads());
  const a = nodeAhead(g, g.index.get(20), 1, 0, 350);
  assertEqual(g.ids[a.node], 22);
  assertEqual(a.dx, 1);
  const lane = buildRoadGraph([gridRoads()[0]]);
  assertEqual(nodeAhead(lane, lane.index.get(4), 1, 0, 100), null, 'dead end');
});

test('police: close pursuit targets the rear quarter and keeps a controlled speed advantage', () => {
  const player = { x: 0, y: 0, angle: 0, vx: 10, vy: 0, speed: 10 };
  const car = { x: -8, y: -2, lightPhase: 0 };
  const target = policePursuitTarget(car, player, 8, { x: 0, y: 0, speed: 0 });
  assert(target.y < 0, 'aims at the nearer side of the player');
  assert(target.speed > player.speed && target.speed <= player.speed + POLICE_CONFIG.pushAdvantageMS, 'pushes rather than dropping back');
  player.speed = player.vx = 0;
  assertEqual(policePursuitTarget(car, player, 5, target).speed, 0, 'stops to arrest a stationary player');
});

test('police: a pursuing car can make contact with a moving player', () => {
  const roads = gridRoads(), grid = createSegmentGrid(), wanted = createWanted();
  const config = { ...POLICE_CONFIG, counts: [0, 0, 0, 0, 0, 0] };
  const police = createPolice({ rng: createRng(4), side: 1, config });
  const player = createVehicle('compact', 400, 400, 0);
  player.vx = player.speed = 10;
  const car = createVehicle('police', 392, 399, 0);
  car.vx = car.speed = 12;
  car.police = true;
  car.lightPhase = 0;
  police.cars.push(car);
  police.agents.push({ car, mode: 'chase', path: [], i: 1, replan: 0, sees: false, stuck: 0, reverse: 0, stuckCount: 0 });
  wanted.atLeast(1);
  let contacts = 0;
  for (let i = 0; i < 360 && !contacts; i++) {
    player.x += player.vx * DT;
    player.y += player.vy * DT;
    police.step(DT, { roads, grid, player, wanted, enabled: true, others: [player, car] });
    resolveAllPairs([player, car], () => { contacts++; });
  }
  assert(contacts > 0, 'police makes contact instead of merely following');
});

test('police: patrols without stars, chase and bust a stopped wanted player', () => {
  const roads = gridRoads();
  const grid = createSegmentGrid();
  const police = createPolice({ rng: createRng(4), side: 1 });
  const wanted = createWanted();
  const player = still(400, 400);
  const step = () => {
    const s = police.step(DT, { roads, grid, player, wanted, enabled: true, others: [player, ...police.cars] });
    wanted.step(DT, { seen: s.seen, x: player.x, y: player.y, speed: 0, racing: false });
    return s;
  };
  for (let i = 0; i < 60 * 10; i++) step();
  assertEqual(police.cars.length, 2, 'two patrols');
  assert(police.agents.every((a) => a.mode === 'patrol'));
  wanted.atLeast(2);
  let busted = false, t = 0;
  for (; t < 90 && !busted; t += DT) busted = step().busted;
  assert(busted, 'busted');
  assert(police.agents.some((a) => a.mode === 'chase'), 'chasing');
  assert(police.cars.length >= 3, `${police.cars.length} cars at 2 stars`);
});

test('police: disabled (closed roads) removes them', () => {
  const roads = gridRoads();
  const police = createPolice({ rng: createRng(4), side: 1 });
  const wanted = createWanted();
  const player = still(400, 400);
  for (let i = 0; i < 60; i++) police.step(DT, { roads, grid: createSegmentGrid(), player, wanted, enabled: false, others: [] });
  assertEqual(police.cars.length, 0);
});

/** Route along row 2 from node 21 to node 23. */
function rowRoute(g) {
  const ids = [21, 22, 23];
  const nodes = Int32Array.from(ids.map((id) => g.index.get(id)));
  const points = new Float32Array(ids.flatMap((id) => [(id % 10) * 200, 400]));
  return { nodes, points };
}

test('closed roads: barriers across every side street, start and finish streets open', () => {
  const g = buildRoadGraph(gridRoads());
  const route = rowRoute(g);
  const { barriers } = closeRoads(g, route, []);
  assertEqual(barriers.length, 6, 'up and down at 3 junctions');
  for (const b of barriers) {
    assert(Math.abs(b[1] - 400) >= 6.9 && Math.abs(b[3] - 400) >= 6.9, 'clear of the race road');
    assert(Math.abs(b[0] - b[2]) > 8, 'across the side street');
  }
  assert(crossesRoute(route, [300, 395, 300, 405], 4), 'crossing detected');
  assert(!crossesRoute(route, [300, 410, 300, 420], 4), 'clear');
});

test('closed roads: spectators behind barriers at checkpoints, none on a corner leg', () => {
  const g = buildRoadGraph(gridRoads());
  const route = rowRoute(g);
  const cp = { dist: 100, x: 300, y: 400, dirX: 1, dirY: 0, halfWidth: 7 };
  const { barriers, spectators } = closeRoads(g, route, [cp]);
  assertEqual(spectators.length, 8);
  for (const s of spectators) assert(Math.abs(s.y - 400) > 5.5, 'off the road');
  assertEqual(barriers.length, 6 + 8);
  const blocked = closeRoads(g, route, [cp], (x, y) => y < 400);
  assertEqual(blocked.spectators.length, 4, 'spots inside walls are skipped');
});
