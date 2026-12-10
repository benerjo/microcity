import { test, assert, assertEqual, assertClose } from './runner.js';
import { createRaceSession, corridorChunks } from '../src/gameplay/race-session.js';
import { createRecords } from '../src/gameplay/records.js';
import { chunksAround } from '../src/geo/chunks.js';
import { createProjection } from '../src/geo/projection.js';
import { RACES, racesFor } from '../src/gameplay/race-catalog.js';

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
  return { list: (g) => (g === 'roads' ? roads : []), flushObstacles: () => 0 };
}

function setup(def) {
  const projection = createProjection(ORIGIN);
  const pinned = [];
  const streamer = { pin: async (keys) => { pinned.push(...keys); }, unpin: () => { pinned.length = 0; } };
  const placed = [];
  const mem = new Map();
  const records = createRecords({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const session = createRaceSession({
    races: [def], projection, world: gridWorld(), streamer, records,
    placeCar: (x, y, angle) => placed.push({ x, y, angle }),
  });
  return { session, pinned, placed, projection };
}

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
    const ev = session.step(px, py, x, y, 1 / 60);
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

test('race catalog: every race has an id, waypoints and a known type', () => {
  const ids = new Set();
  for (const r of RACES) {
    assert(!ids.has(r.id), `duplicate ${r.id}`);
    ids.add(r.id);
    assert(r.type === 'sprint' || r.type === 'circuit', r.id);
    assert(r.waypoints.length >= (r.type === 'circuit' ? 3 : 2), r.id);
  }
  assert(racesFor('cyprus').length >= 6);
  assertEqual(racesFor('fixture:paris-small').length, 1);
});
