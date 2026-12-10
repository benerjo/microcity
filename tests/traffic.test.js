import { test, assert, assertEqual, assertClose } from './runner.js';
import { createTraffic, chooseEdge, laneOffset, turnSpeed, TRAFFIC_CONFIG } from '../src/ai/traffic.js';
import { buildRoadGraph } from '../src/osm/roadgraph.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { createRng } from '../src/core/rng.js';
import { resolveAllPairs } from '../src/world/vehicle-contacts.js';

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
    resolveAllPairs(traffic.cars, (c, s) => { if (s > 3) crashes += 0.5; });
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
