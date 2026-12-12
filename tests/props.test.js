import { test, assert, assertEqual, assertClose } from './runner.js';
import { createProps, benchAngle, PROP_KINDS } from '../src/world/props.js';
import { propColour } from '../src/render/props-render.js';
import { classify } from '../src/osm/classify.js';

const bench = (id, x, y, extra = {}) => ({ id, cls: 'bench', x, y, colour: '', material: '', backrest: '', armrest: '', seats: 0, direction: '', ...extra });
/** A car body as the physics uses it (compact, 4.2 x 1.8 m). */
const car = (x, y, vx, vy = 0) => ({
  x, y, angle: Math.atan2(vy, vx), vx, vy, yawRate: 0, halfLength: 2.1, halfWidth: 0.9, level: 0,
  tuning: { length: 4.2, width: 1.8 },
});
const road = { points: new Float32Array([-50, 10, 50, 10]), bbox: { minX: -50, minY: 10, maxX: 50, maxY: 10 } };

function run(props, cars, seconds) {
  let worst = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    for (const c of cars) { c.x += c.vx / 60; c.y += c.vy / 60; }
    worst = Math.max(worst, props.step(1 / 60, cars, null, cars[0]));
  }
  return worst;
}

test('props: classified with their look tags', () => {
  const f = classify({ amenity: 'bench', colour: 'green', backrest: 'no', seats: '3' }, 'node');
  assertEqual(f.cls, 'bench');
  assertEqual(f.colour, 'green');
  assertEqual(f.backrest, 'no');
  assertEqual(f.seats, 3);
  assertEqual(propColour('Dark Green'), '#2d4f2a');
  assertEqual(propColour('#AABBCC'), '#aabbcc');
  assertEqual(propColour('sparkly'), '');
});

test('props: face the nearest road, or the OSM direction', () => {
  // Road 10 m south (+y): the front (local +y) points south, long axis east-west.
  const a = benchAngle(bench('n1', 0, 0), [road]);
  assertClose(Math.cos(a + Math.PI / 2), 0, 1e-6);
  assertClose(Math.sin(a + Math.PI / 2), 1, 1e-6, 'front towards the road');
  // Sitter looking east (90°): front = +x.
  const e = benchAngle(bench('n2', 0, 0, { direction: '90' }), []);
  assertClose(Math.cos(e + Math.PI / 2), 1, 1e-6);
});

test('props: a fast car tears a bench off, loses speed and throws it', () => {
  const benches = createProps();
  benches.sync([bench('n1', 0, 0)], []);
  const c = car(-4, 0, 20);
  run(benches, [c], 0.3);
  const b = benches.list[0];
  assert(b.loose, 'torn off');
  assert(c.vx < 20 * PROP_KINDS.bench.kept + 0.01, `car slowed: ${c.vx}`);
  assert(b.vx > 10, `bench thrown forward: ${b.vx}`);
  assert(b.z > 0 || b.vz !== 0 || b.x > 3, 'bench flies');
  assertEqual(b.thrownBy, c);
  run(benches, [], 5);
  assertEqual(benches.moving.length, 0, 'comes to rest');
  assert(b.x > 8, 'rests where it landed');
});

test('props: a slow push does not move a bolted bench', () => {
  const benches = createProps();
  benches.sync([bench('n1', 0, 0)], []);
  const c = car(-2.5, 0, 1);
  run(benches, [c], 1);
  const b = benches.list[0];
  assertEqual(b.x, 0);
  assert(!b.loose);
  assert(c.x < -2.3, 'the car is stopped by the bench');
});

test('props: a thrown bench hits a parked car', () => {
  const benches = createProps();
  benches.sync([bench('n1', 0, 0)], []);
  const parked = car(8, 0, 0);
  const b = benches.list[0];
  b.loose = true;
  b.vx = 15;
  benches.moving.push(b);
  b.moving = true;
  run(benches, [parked], 1);
  assert(parked.vx > 0.3, `parked car pushed: ${parked.vx}`);
  assert(b.vx < 15, 'bench slowed');
});

test('props: kept while their chunk is loaded, reset or forgotten on unload', () => {
  const benches = createProps();
  const points = [bench('n1', 0, 0), bench('n2', 100, 0)];
  benches.sync(points, []);
  const b = benches.list[0];
  b.x = 300; b.y = 0; // thrown into another chunk
  benches.sync([...points], []);
  assertEqual(benches.list[0].x, 300, 'a reloaded point keeps the moved bench');
  // The chunk where it lies unloads, its own chunk is loaded: back home.
  benches.unloadArea({ minX: 250, minY: -50, maxX: 350, maxY: 50 }, () => true);
  assertEqual(b.x, 0);
  // Its own chunk unloads: forgotten.
  benches.unloadArea({ minX: -50, minY: -50, maxX: 50, maxY: 50 }, (id) => id !== 'n1');
  assertEqual(benches.list.length, 1);
  assertEqual(benches.list[0].id, 'n2');
});

test('props: bins and bollards classified', () => {
  assertEqual(classify({ amenity: 'waste_basket', colour: 'green' }, 'node').cls, 'bin');
  const b = classify({ barrier: 'bollard', material: 'concrete' }, 'node');
  assertEqual(b.cls, 'bollard');
  assertEqual(b.material, 'concrete');
});

test('props: a bin barely slows the car and flies away', () => {
  const props = createProps();
  props.sync([{ id: 'n9', cls: 'bin', x: 0, y: 0, colour: '', material: '' }], []);
  const c = car(-4, 0, 20);
  run(props, [c], 0.4);
  const bin = props.list[0];
  assert(c.vx > 19.3, `car keeps its speed: ${c.vx}`);
  assert(bin.loose && bin.vx > 15, `bin thrown: ${bin.vx}`);
});

test('props: a bollard stops a slow car like a wall, breaks off at speed', () => {
  const props = createProps();
  const bollard = { id: 'n7', cls: 'bollard', x: 0, y: 0, colour: '', material: '', bollard: '' };
  props.sync([bollard], []);
  const slow = car(-3, 0, 10);
  const impact = run(props, [slow], 0.5);
  assert(!props.list[0].loose, 'still standing');
  assert(slow.vx < 0, `the car bounces back: ${slow.vx}`);
  assert(impact > 9, `felt as a crash: ${impact}`);
  const fast = createProps();
  fast.sync([bollard], []);
  const c = car(-3, 0, 25);
  run(fast, [c], 0.3);
  assert(fast.list[0].loose, 'broken off');
  assert(c.vx < 25 * PROP_KINDS.bollard.kept + 0.5 && c.vx > 5, `car loses about half its speed: ${c.vx}`);
});

const lampProp = (props) => {
  props.sync([], [], [{ id: 'f:lamp:0:0', cls: 'lamp', x: 0, y: 0, angle: 0, armM: 1.6 }]);
  return props.list[0];
};

test('props: a lamp post stops a slow car, breaks away at speed and lies as debris', () => {
  const slow = createProps();
  lampProp(slow);
  const s = car(-2.4, 0, 3);
  run(slow, [s], 0.5);
  assert(!slow.list[0].loose, 'still standing');
  assert(s.vx <= 0, `the slow car bounces: ${s.vx}`);

  const props = createProps();
  const lamp = lampProp(props);
  const c = car(-3, 0, 25);
  let down = 0, impact = 0;
  for (let t = 0; t < 0.4; t += 1 / 60) {
    c.x += c.vx / 60; c.y += c.vy / 60;
    impact = Math.max(impact, props.step(1 / 60, [c], null, c));
    down += props.lampsDown;
  }
  assert(lamp.loose, 'knocked down');
  assertEqual(down, 1, 'counted once for the wanted level');
  assert(c.vx > 25 * 0.6 && c.vx < 25 * 0.7, `car keeps about 65 %: ${c.vx}`);
  assert(impact <= PROP_KINDS.lamp.maxCarLoss + 1e-9 && impact > 5, `damage capped: ${impact}`);
  // It lies near its base; another car drives over it.
  run(props, [], 3);
  assert(Math.hypot(lamp.x, lamp.y) < 8, `lies near its base: ${lamp.x}`);
  const next = car(lamp.x - 3, lamp.y, 20);
  run(props, [next], 0.4);
  assertClose(next.vx, 20, 1e-9, 'debris has no collision');
});

test('props: race and police cars knock lamps down too, traffic drives through', () => {
  const player = car(-100, 50, 0);
  const rival = createProps();
  lampProp(rival);
  const r = car(-3, 0, 25);
  for (let t = 0; t < 0.4; t += 1 / 60) { r.x += r.vx / 60; rival.step(1 / 60, [player, r], null, player); }
  assert(rival.list[0].loose, 'a rival knocks it down');
  assert(r.vx < 25 * 0.7, `and pays for it: ${r.vx}`);
  const traffic = createProps();
  lampProp(traffic);
  const t0 = { ...car(-3, 0, 25), traffic: true };
  for (let t = 0; t < 0.4; t += 1 / 60) { t0.x += t0.vx / 60; traffic.step(1 / 60, [player, t0], null, player); }
  assert(!traffic.list[0].loose, 'traffic does not');
  assertEqual(t0.vx, 25);
});

test('props: a bin hit at 90 km/h lands a few car lengths away', () => {
  const props = createProps();
  props.sync([{ id: 'n9', cls: 'bin', x: 0, y: 0, colour: '', material: '' }], []);
  const c = car(-4, 0, 25);
  run(props, [c], 0.3);
  run(props, [], 8);
  const bin = props.list[0];
  const d = Math.hypot(bin.x, bin.y);
  assert(d > 10 && d < 30, `bin travelled ${d.toFixed(1)} m`);
});

test('props: a power pylon is a wall at any speed', () => {
  for (const speed of [8, 35]) {
    const props = createProps();
    props.sync([{ id: 'n9', ...classify({ power: 'tower' }, 'node'), x: 0, y: 0 }], []);
    const c = car(-5, 0, speed);
    run(props, [c], 0.5);
    assert(!props.list[0].loose && props.list[0].x === 0, 'never moves');
    assert(c.vx < 0, `the car bounces back at ${speed} m/s: ${c.vx.toFixed(1)}`);
  }
});

test('props: a car sends café tables, chairs and umbrellas flying', async () => {
  const { terraceProps } = await import('../src/world/scenery.js');
  const set = terraceProps([{ id: 't:n1:0', x: 0, y: 0, angle: 0, umbrella: '#c8463c', table: '#e8e2d4' }]);
  assertEqual(set.length, 5, 'a table and four chairs');
  assertEqual(set[0].umbrella, '#c8463c', 'the umbrella goes with the table');
  const props = createProps();
  props.sync([], [], set);
  assertEqual(props.list.length, 5);
  const c = car(-4, 0, 15);
  run(props, [c], 0.5);
  const table = props.list.find((p) => p.cls === 'cafe_table');
  assert(table.loose && Math.hypot(table.vx, table.vy) > 8, `table thrown: ${table.vx}`);
  assert(props.list.filter((p) => p.cls === 'cafe_chair' && p.loose).length >= 2, 'chairs in the way thrown too');
  assert(c.vx > 13.5, `the car barely slows: ${c.vx}`);
  const excluded = createProps();
  excluded.exclude(new Set(['cafe_table', 'cafe_chair']));
  excluded.sync([], [], terraceProps([{ id: 't:n2:0', x: 0, y: 0, angle: 0, umbrella: '', table: '#fff' }]));
  assertEqual(excluded.list.length, 0, 'terraces off: none');
});
