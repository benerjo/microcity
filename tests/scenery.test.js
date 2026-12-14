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
import { terraces, parkedCars, policeCars, insideRings, SCENERY_CONFIG } from '../src/world/scenery.js';
import { classify, treeKind } from '../src/osm/classify.js';
import { createSettings, SCENERY_OPTIONS, SETTINGS_KEY } from '../src/ui/settings.js';
import { createProps } from '../src/world/props.js';

const bbox = (pts) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]);
    minY = Math.min(minY, pts[i + 1]); maxY = Math.max(maxY, pts[i + 1]);
  }
  return { minX, minY, maxX, maxY };
};
const road = (id, pts, extra = {}) => ({
  id, cls: 'residential', width: 7, drivable: true, layer: 0, points: new Float32Array(pts), bbox: bbox(pts), ...extra,
});
const cafe = (id, x, y, seating = 'yes') => ({ id, cls: 'poi', kind: 'cafe', name: '', seating, x, y });

test('scenery: a café terrace stands on the pavement between the café and the street', () => {
  // Street along y = 0, café 12 m north (y = -12).
  const list = terraces([cafe('n1', 5, -12)], [road('w1', [-50, 0, 50, 0])]);
  assert(list.length >= SCENERY_CONFIG.tables[0] && list.length <= SCENERY_CONFIG.tables[1], `${list.length} tables`);
  for (const t of list) {
    const y = -(7 / 2 + SCENERY_CONFIG.pavementM);
    assert(Math.abs(t.y - y) < 1e-6, `on the pavement on the café's side: ${t.y}`);
    assert(Math.abs(t.x - 5) < 6, 'in front of the café');
  }
  assertEqual(terraces([cafe('n1', 5, -12, 'no')], [road('w1', [-50, 0, 50, 0])]).length, 0, 'outdoor_seating=no');
  assertEqual(terraces([cafe('n1', 5, -80)], [road('w1', [-50, 0, 50, 0])]).length, 0, 'no street near');
  const again = terraces([cafe('n1', 5, -12)], [road('w1', [-50, 0, 50, 0])]);
  assertEqual(JSON.stringify(again), JSON.stringify(list), 'seeded: the same every time');
});

test('scenery: parked cars fill the bays of a surface car park, off its lane', () => {
  // A 60 x 40 m car park with a service lane across it at y = 20.
  const ring = [0, 0, 60, 0, 60, 40, 0, 40, 0, 0];
  const lot = { id: 'w9', cls: 'parking', parking: '', layer: 0, rings: [ring], bbox: bbox(ring) };
  const lane = road('w10', [-10, 20, 70, 20], { cls: 'service', width: 4 });
  const cars = parkedCars([lot], [lane]);
  assert(cars.length > 10 && cars.length < 60, `${cars.length} cars`);
  for (const c of cars) {
    assert(insideRings(lot.rings, c.x, c.y), 'inside the car park');
    assert(Math.abs(c.y - 20) > 2 + SCENERY_CONFIG.bayD / 2, `off the lane: ${c.y.toFixed(1)}`);
    assertEqual(c.cls, 'parked');
    assert(c.halfLength >= 1.8 && c.halfWidth >= 0.8, 'sized by type');
  }
  assertEqual(parkedCars([{ ...lot, parking: 'underground' }], [lane]).length, 0, 'underground: none');
  assertEqual(JSON.stringify(parkedCars([lot], [lane])), JSON.stringify(cars), 'seeded');
});

test('scenery: a bay cannot straddle the lot boundary or enclose a hole', () => {
  const outer = [0, 0, 60, 0, 60, 40, 0, 40, 0, 0];
  const lot = { id: 'lot-hole', cls: 'parking', parking: 'surface', layer: 0, rings: [outer], bbox: bbox(outer) };
  const before = [];
  parkedCars([lot], [], SCENERY_CONFIG, before);
  const target = before[0];
  assert(target, 'the lot has bays');
  const { x, y } = target;
  const hole = [x - 0.3, y - 0.3, x + 0.3, y - 0.3, x + 0.3, y + 0.3, x - 0.3, y + 0.3, x - 0.3, y - 0.3];
  const after = [];
  parkedCars([{ ...lot, rings: [outer, hole] }], [], SCENERY_CONFIG, after);
  assert(after.length > 0, 'unaffected bays remain');
  assert(!after.some((b) => b.x === x && b.y === y), 'a bay enclosing the hole is rejected');
});

test('scenery: station cars leave enough road width for passing traffic', () => {
  const station = [{ id: 'station', cls: 'poi', kind: 'police', x: 0, y: -10 }];
  const street = road('street', [-50, 0, 50, 0], { width: 7, oneway: 0 });
  assertEqual(policeCars([], [street], SCENERY_CONFIG, station).length, 0, 'narrow two-way road stays clear');
  const wide = { ...street, width: 10 };
  const cars = policeCars([], [wide], SCENERY_CONFIG, station);
  assertEqual(cars.length, SCENERY_CONFIG.policeCars, 'wide road still has police cars');
  for (const car of cars) {
    const remaining = wide.width / 2 - car.y - car.halfWidth;
    assert(remaining >= 2 * SCENERY_CONFIG.policeLaneM, 'both directions can pass');
  }
  assertEqual(policeCars([], [{ ...street, oneway: 1 }], SCENERY_CONFIG, station).length, SCENERY_CONFIG.policeCars, 'one-way road retains a clear lane');
  assertEqual(policeCars([], [{ ...street, width: 5, oneway: 1 }], SCENERY_CONFIG, station).length, 0, 'narrow one-way road stays clear');
  const crossing = road('crossing', [0, -50, 0, 50], { width: 6 });
  const nearJunction = [{ ...station[0], x: 7, y: -5 }];
  assertEqual(policeCars([], [wide, crossing], SCENERY_CONFIG, nearJunction).length, 1, 'junction stays clear');
});

test('scenery: tree kinds from leaf_type and taxon, terrace seating kept', () => {
  assertEqual(treeKind({ leaf_type: 'palm' }), 'palm');
  assertEqual(treeKind({ taxon: 'Arecaceae' }), 'palm');
  assertEqual(treeKind({ genus: 'Phoenix' }), 'palm');
  assertEqual(treeKind({ leaf_type: 'needleleaved' }), 'conifer');
  assertEqual(treeKind({ species: 'Pinus brutia' }), 'conifer');
  assertEqual(treeKind({ leaf_type: 'broadleaved' }), '');
  assertEqual(classify({ natural: 'tree', leaf_type: 'palm' }, 'node').kind, 'palm');
  assertEqual(classify({ amenity: 'cafe', outdoor_seating: 'yes' }, 'node').seating, 'yes');
  assertEqual(classify({ amenity: 'parking', parking: 'surface' }, 'way').parking, 'surface');
});

test('settings: every scenery option on by default, each saved on its own', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = createSettings(storage);
  for (const o of SCENERY_OPTIONS) assertEqual(s.scenery[o.key], true, o.key);
  const before = s.scenery;
  s.setScenery('birds', false);
  assert(s.scenery !== before, 'a new object on change (renderers cache by it)');
  const again = createSettings(storage);
  assertEqual(again.scenery.birds, false);
  assertEqual(again.scenery.parkedCars, true);
  s.setScenery('nonsense', false);
  assertEqual(Object.keys(createSettings(storage).scenery).length, SCENERY_OPTIONS.length);
  // The old single setting: 'light' turned off what is drawn every frame.
  mem.set(SETTINGS_KEY, JSON.stringify({ scenery: 'light' }));
  const old = createSettings(storage).scenery;
  assertEqual(old.birds, false);
  assertEqual(old.surf, false);
  assertEqual(old.parkedCars, true);
});

test('props: parked cars and pylons turned off are removed and never made', () => {
  const props = createProps();
  const furniture = [
    { id: 'pk:1', cls: 'parked', x: 0, y: 0, angle: 0, halfLength: 2.1, halfWidth: 0.9, color: 'red', type: 'compact' },
  ];
  const points = [{ id: 'n1', ...classify({ power: 'tower' }, 'node'), x: 20, y: 0 }];
  props.sync(points, [], furniture);
  assertEqual(props.list.length, 2);
  const off = new Set(['parked', 'power_tower', 'power_pole']);
  props.exclude(off);
  assertEqual(props.list.length, 0, 'removed');
  props.sync(points.slice(), [], furniture.slice());
  assertEqual(props.list.length, 0, 'not made again');
  props.exclude(new Set());
  props.sync(points, [], furniture);
  assertEqual(props.list.length, 2, 'back on');
});
