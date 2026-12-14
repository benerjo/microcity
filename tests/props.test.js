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
import { createProps, benchAngle, PROP_KINDS } from '../src/world/props.js';
import { propColour } from '../src/render/props-render.js';
import { drawFallenFurniture, drawFurniture } from '../src/render/furniture-render.js';
import { classify } from '../src/osm/classify.js';

const bench = (id, x, y, extra = {}) => ({ id, cls: 'bench', x, y, colour: '', material: '', backrest: '', armrest: '', seats: 0, direction: '', ...extra });
/** A car body as the physics uses it (compact, 4.2 x 1.8 m). */
const car = (x, y, vx, vy = 0) => ({
  x, y, angle: Math.atan2(vy, vx), vx, vy, yawRate: 0, halfLength: 2.1, halfWidth: 0.9, level: 0,
  tuning: { length: 4.2, width: 1.8 },
});
const road = { points: new Float32Array([-50, 10, 50, 10]), bbox: { minX: -50, minY: 10, maxX: 50, maxY: 10 } };

test('furniture: fallen lamps are drawn only in their level pass, standing lamps remain separate', () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 200;
  const ctx = canvas.getContext('2d');
  ctx.scale(10, 10);
  const lamp = (x, level, loose) => ({ cls: 'lamp', x, y: 5, angle: 0, level, loose, kind: {}, feature: {} });
  const props = [lamp(2, 0, true), lamp(2, 1, true), lamp(2, 0, false)];
  const rect = { minX: 0, minY: 0, maxX: 20, maxY: 20 };
  drawFallenFurniture(ctx, [props[1]], rect, false);
  assertEqual(ctx.getImageData(50, 50, 1, 1).data[3], 0, 'high lamp is not drawn on the ground');
  drawFallenFurniture(ctx, [props[0]], rect, false);
  assert(ctx.getImageData(50, 50, 1, 1).data[3] > 0, 'ground lamp is drawn');
  ctx.clearRect(0, 0, 20, 20);
  drawFallenFurniture(ctx, [{ ...props[0], cls: 'signal' }], rect, false);
  assert(ctx.getImageData(50, 50, 1, 1).data[3] > 0, 'fallen signal is drawn');
  ctx.clearRect(0, 0, 20, 20);
  drawFurniture(ctx, [props[0]], rect, 0, false);
  assertEqual(ctx.getImageData(50, 50, 1, 1).data[3], 0, 'fallen lamp is not drawn with standing furniture');
  drawFurniture(ctx, [props[2]], rect, 0, false);
  assert(ctx.getImageData(20, 50, 1, 1).data[3] > 0, 'standing lamp remains visible');
});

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

test('props: bollards and traffic lights break away like lamp posts', () => {
  for (const cls of ['bollard', 'signal']) {
    const props = createProps();
    const post = { id: `n-${cls}`, cls, x: 0, y: 0, angle: 0 };
    props.sync([post], []);
    const slow = car(-3, 0, 3);
    const impact = run(props, [slow], 0.5);
    assert(!props.list[0].loose, 'still standing');
    assert(slow.vx < 0, `the car bounces back: ${slow.vx}`);
    assert(impact > 2, `felt as a crash: ${impact}`);
    const fast = createProps();
    fast.sync([post], []);
    const c = car(-3, 0, 25);
    run(fast, [c], 0.3);
    assert(fast.list[0].loose, 'broken off');
    assert(c.vx > 25 * 0.6 && c.vx < 25 * 0.7, `car keeps about 65 %: ${c.vx}`);
    run(fast, [], 3);
    const next = car(fast.list[0].x - 3, fast.list[0].y, 20);
    run(fast, [next], 0.4);
    assertClose(next.vx, 20, 1e-9, 'fallen post does not stop another car');
  }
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

test('props: market stalls in rows inside a marketplace, off the road, thrown by a car', async () => {
  const { marketStalls } = await import('../src/world/market.js');
  const { classify } = await import('../src/osm/classify.js');
  assertEqual(classify({ amenity: 'marketplace', highway: 'pedestrian', area: 'yes' }, 'way').cls, 'marketplace');
  const ring = [0, 0, 40, 0, 40, 20, 0, 20, 0, 0];
  const area = { id: 'w5', cls: 'marketplace', rings: [ring], bbox: { minX: 0, minY: 0, maxX: 40, maxY: 20 } };
  const road = { drivable: true, width: 7, points: new Float32Array([-10, 30, 50, 30]), bbox: { minX: -10, minY: 30, maxX: 50, maxY: 30 } };
  const stalls = marketStalls([], [road], [area]);
  assert(stalls.length > 10, `rows of stalls: ${stalls.length}`);
  for (const s of stalls) {
    assert(s.x > 1 && s.x < 39 && s.y > 0.5 && s.y < 19.5, `inside: ${s.x}, ${s.y}`);
  }
  const point = marketStalls([{ id: 'n8', cls: 'poi', kind: 'marketplace', x: 0, y: 34 }], [road], []);
  for (const s of point) assert(Math.abs(s.y - 30) > 3.5 + 1.3, `off the carriageway: ${s.y}`);
  assertEqual(marketStalls([], [road], [area]).map((s) => s.id).join(), stalls.map((s) => s.id).join(), 'seeded');
  const props = createProps();
  props.sync([], [], [{ ...stalls[0], x: 0, y: 0, angle: Math.PI / 2 }]);
  const c = car(-5, 0, 15);
  run(props, [c], 0.5);
  assert(props.list[0].loose && props.list[0].vx > 5, `stall thrown: ${props.list[0].vx}`);
  assert(c.vx > 9, `the car keeps going: ${c.vx}`);
});

test('daylight: dark at night, light by day, smooth at dusk; the clock runs', async () => {
  const { darknessAt, createClock, DAY_CONFIG } = await import('../src/gameplay/daylight.js');
  assertEqual(darknessAt(12), 0, 'noon');
  assertClose(darknessAt(23), DAY_CONFIG.maxDarkness, 1e-9, 'night');
  assertClose(darknessAt(3), DAY_CONFIG.maxDarkness, 1e-9, 'small hours');
  const dusk = darknessAt(DAY_CONFIG.sunset + DAY_CONFIG.twilightH / 2);
  assert(dusk > 0.1 && dusk < DAY_CONFIG.maxDarkness - 0.1, `dusk: ${dusk}`);
  const clock = createClock({ hour: 23.5 });
  assert(clock.lightsOn, 'lights on at night');
  clock.step(DAY_CONFIG.dayLengthS / 24); // one game hour
  assertClose(clock.hour, 0.5, 1e-6, 'wraps past midnight');
  assertEqual(clock.label, '00:30');
  assert(!createClock({ hour: 12 }).lightsOn, 'off by day');
});

test('kerb parking: OSM sides, cars at the kerb off the lanes, none at the junctions', async () => {
  const { kerbParking } = await import('../src/osm/classify.js');
  const { kerbParked } = await import('../src/world/kerb-parking.js');
  const { SCENERY_CONFIG } = await import('../src/world/scenery.js');
  assertEqual(kerbParking({ 'parking:both': 'lane' }), 'both');
  assertEqual(kerbParking({ 'parking:lane:right': 'parallel', 'parking:lane:left': 'no' }), 'right');
  assertEqual(kerbParking({ 'parking:left': 'half_on_kerb' }), 'left');
  assertEqual(kerbParking({ 'parking:both': 'no' }), '');
  const road = { id: 'w3', drivable: true, width: 7, parking: 'both', layer: 0,
    points: new Float32Array([0, 0, 200, 0]), bbox: { minX: 0, minY: 0, maxX: 200, maxY: 0 } };
  const cross = { id: 'w4', drivable: true, width: 6, parking: '', layer: 0,
    points: new Float32Array([100, -50, 100, 50]), bbox: { minX: 100, minY: -50, maxX: 100, maxY: 50 } };
  const cars = kerbParked([road, cross], SCENERY_CONFIG);
  assert(cars.length > 20, `cars along both kerbs: ${cars.length}`);
  for (const c of cars) {
    const inner = Math.abs(c.y) - c.halfWidth;
    assert(inner > 3.5 - 0.75, `lanes clear: ${inner}`);
    assert(c.x > 8 && c.x < 192, `none at the ends: ${c.x}`);
    assert(Math.abs(c.x - 100) > 3 + 3, `none across the side street: ${c.x}`);
  }
  assert(cars.some((c) => c.y < 0) && cars.some((c) => c.y > 0), 'both sides');
  const left = cars.find((c) => c.y < 0);
  assertClose(Math.cos(left.angle), 1, 1e-9, 'the left side runs along the way');
  assertEqual(kerbParked([{ ...road, bridge: true }], SCENERY_CONFIG).length, 0, 'not on bridges');
});

test('props: a power pole stops a slow car, breaks away at speed and falls along its way', () => {
  const pole = { id: 'n55', cls: 'power_pole', x: 0, y: 0 };
  const slow = createProps();
  slow.sync([pole], []);
  const s = car(-3, 0, 4);
  run(slow, [s], 0.5);
  assert(!slow.list[0].loose && s.vx <= 0, `bounces: ${s.vx}`);
  const fast = createProps();
  fast.sync([pole], []);
  const c = car(-3, 0, 25);
  run(fast, [c], 0.4);
  const p = fast.list[0];
  assert(p.loose, 'knocked down');
  assertClose(p.fallAngle, 0, 0.2, 'falls along the car');
  assert(c.vx > 25 * 0.5 && c.vx < 25 * 0.7, `the car keeps about 60 %: ${c.vx}`);
});
