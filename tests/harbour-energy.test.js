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
import { classify, energyKind } from '../src/osm/classify.js';
import { mooredBoats } from '../src/world/boats.js';
import { policeCars } from '../src/world/scenery.js';
import { towFee, ARREST_CONFIG } from '../src/gameplay/arrest.js';
import { createCareer } from '../src/gameplay/career.js';
import { SCENERY_OPTIONS, createSettings } from '../src/ui/settings.js';

const box = (x0, y0, x1, y1) => ({ rings: [new Float32Array([x0, y0, x1, y0, x1, y1, x0, y1, x0, y0])], bbox: { minX: x0, minY: y0, maxX: x1, maxY: y1 } });

test('M19: substations, solar farms, marinas and piers are classified', () => {
  assertEqual(energyKind({ power: 'substation' }), 'substation');
  assertEqual(energyKind({ power: 'generator', 'generator:source': 'solar' }), 'solar');
  assertEqual(energyKind({ power: 'plant', 'plant:source': 'solar' }), 'solar');
  assertEqual(energyKind({ power: 'generator', 'generator:source': 'wind' }), '');
  assertEqual(classify({ power: 'substation', landuse: 'industrial' }, 'way').cls, 'substation', 'before the land use');
  assertEqual(classify({ power: 'substation', building: 'yes' }, 'way').cls, 'building', 'a substation building stays a building');
  assertEqual(classify({ leisure: 'marina' }, 'way').cls, 'marina');
  const pier = classify({ man_made: 'pier', width: '4' }, 'way');
  assertEqual(pier.group, 'line');
  assertEqual(pier.width, 4);
  assertEqual(classify({ man_made: 'breakwater' }, 'way').kind, 'breakwater');
  assertEqual(classify({ man_made: 'pier', area: 'yes' }, 'way').group, 'area');
});

test('M19: boats moor along marina piers, only on the water', () => {
  // Sea south of y = 0, land north of it; a pier runs 60 m out to sea.
  const sea = { id: 'sea', cls: 'sea', ...box(-200, 0, 200, 200) };
  const marina = { id: 'm', cls: 'marina', ...box(-100, -20, 100, 120) };
  const pier = { id: 'w1', cls: 'pier', kind: 'pier', width: 3, points: new Float32Array([0, -10, 0, 60]), bbox: { minX: 0, minY: -10, maxX: 0, maxY: 60 } };
  const boats = mooredBoats([sea, marina], [pier]);
  assert(boats.length >= 8, `${boats.length} boats`);
  for (const b of boats) {
    assert(b.y > 0, 'not on land');
    assert(Math.abs(b.x) > 1.5 + b.length / 2 - 0.01, 'clear of the pier');
    assertClose(Math.abs(Math.cos(b.angle)), 1, 1e-6);
  }
  assert(boats.some((b) => b.x < 0) && boats.some((b) => b.x > 0), 'both sides');
  assertEqual(JSON.stringify(mooredBoats([sea, marina], [pier])), JSON.stringify(boats), 'seeded');
  assertEqual(mooredBoats([sea], [pier]).length, 0, 'no marina, no boats');
  const far = { ...pier, id: 'w2', points: new Float32Array([1000, -10, 1000, 60]), bbox: { minX: 1000, minY: -10, maxX: 1000, maxY: 60 } };
  assertEqual(mooredBoats([sea, marina], [far]).length, 0, 'a pier far from the marina');
});

function assertClose(a, b, eps) { assert(Math.abs(a - b) <= eps, `${a} != ${b}`); }

test('M19: police cars at the kerb in front of a station', () => {
  const station = { id: 'w9', use: 'police', layer: 0, ...box(-10, 10, 10, 30) };
  const road = { id: 'r', cls: 'residential', drivable: true, layer: 0, width: 8, points: new Float32Array([-100, 0, 100, 0]), bbox: { minX: -100, minY: 0, maxX: 100, maxY: 0 } };
  const cars = policeCars([station, { id: 'w8', use: 'shop', layer: 0, ...box(50, 10, 60, 20) }], [road]);
  assertEqual(cars.length, 2);
  for (const c of cars) {
    assertEqual(c.type, 'police');
    assert(c.y > 0 && c.y < 4, `on the station's side of the road: ${c.y}`);
  }
  assert(Math.abs(cars[0].x - cars[1].x) > 4.6, 'not overlapping');
  assertEqual(policeCars([station], []).length, 0, 'no road near');
  const pt = { id: 'n1', cls: 'poi', kind: 'police', x: 0, y: 20 };
  assertEqual(policeCars([], [road], undefined, [pt]).length, 2, 'a station mapped as a point');
  assertEqual(policeCars([station], [road], undefined, [pt]).length, 2, 'building and point: one station');
  assertEqual(policeCars([], [road], undefined, [], [{ ...station, use: undefined, cls: 'police' }]).length, 2, 'police grounds');
  assertEqual(classify({ amenity: 'police' }, 'way').cls, 'police');
});

test('M19: the tow to a garage costs base + per km, capped', () => {
  assertEqual(towFee(0), ARREST_CONFIG.towBase);
  assertEqual(towFee(10000), 250);
  assertEqual(towFee(100000), ARREST_CONFIG.towMax);
  const c = createCareer(null);
  const m = c.money;
  assertEqual(c.pay(100), '');
  assertEqual(c.money, m - 100);
  assert(c.pay(1e9) !== '', 'no debt');
  assertEqual(c.money, m - 100);
});

test('M19: the new scenery parts have their own options, on by default', () => {
  for (const key of ['energy', 'boats', 'signs']) assert(SCENERY_OPTIONS.some((o) => o.key === key), key);
  const s = createSettings(null);
  assert(s.scenery.energy && s.scenery.boats && s.scenery.signs);
});

test('M19: a solar farm only has whole panels, all inside it', async () => {
  const { solarPanels, ENERGY_STYLE: S } = await import('../src/render/energy-render.js');
  const { insideRings } = await import('../src/world/scenery.js');
  // A triangle: a grid clipped to it would cut panels along the slanted edge.
  const ring = new Float32Array([0, 0, 60, 0, 0, 40, 0, 0]);
  const farm = { id: 'w5', cls: 'solar', rings: [ring], bbox: { minX: 0, minY: 0, maxX: 60, maxY: 40 } };
  const p = solarPanels(farm);
  assert(p.length / 2 > 50, `${p.length / 2} panels`);
  const w = S.panelM - S.panelGapM;
  for (let i = 0; i < p.length; i += 2) {
    for (const [dx, dy] of [[0, 0], [w, 0], [0, S.rowM], [w, S.rowM]]) {
      assert(insideRings(farm.rings, p[i] + dx, p[i + 1] + dy), `panel ${i / 2} sticks out`);
    }
  }
  assert(solarPanels(farm) === p, 'cached');
});

test('boats: fishing boats pulled up on the beach, bow inland, none off the sand', async () => {
  const { beachedBoats } = await import('../src/world/boats.js');
  // Coastline running east along y = 0, land (on its left) to the north (y < 0).
  const coast = { id: 'w1', cls: 'coastline', points: new Float32Array([0, 0, 1600, 0]), bbox: { minX: 0, minY: 0, maxX: 1600, maxY: 0 } };
  const beach = { id: 'w2', cls: 'sand', rings: [[0, 0, 1000, 0, 1000, -30, 0, -30, 0, 0]], bbox: { minX: 0, minY: -30, maxX: 1000, maxY: 0 } };
  const boats = beachedBoats([beach], [coast]);
  assert(boats.length > 0, `boats on the beach: ${boats.length}`);
  for (const b of boats) {
    assert(b.x < 1000 && b.y < 0 && b.y > -30, `on the sand: ${b.x}, ${b.y}`);
    assert(Math.sin(b.angle) < -0.8, `bow inland: ${b.angle}`);
  }
  assertEqual(beachedBoats([], [coast]).length, 0, 'no beach, no boat');
});

test('flags: kind from the OSM flag tags, a fixed pole prop', async () => {
  const { classify, flagKind } = await import('../src/osm/classify.js');
  const { PROP_KINDS } = await import('../src/world/prop-kinds.js');
  assertEqual(flagKind({ 'flag:name': 'Cyprus' }), 'cyprus');
  assertEqual(flagKind({ 'flag:wikidata': 'Q41' }), 'greece');
  assertEqual(flagKind({ subject: 'Turkish Republic of Northern Cyprus' }), 'trnc');
  assertEqual(flagKind({ 'flag:name': 'European Union' }), 'eu');
  assertEqual(flagKind({}), '');
  const f = classify({ man_made: 'flagpole', 'flag:name': 'Greece' }, 'node');
  assertEqual(f.cls, 'flagpole');
  assertEqual(f.flag, 'greece');
  assert(PROP_KINDS.flagpole.fixed, 'set in the ground');
});
