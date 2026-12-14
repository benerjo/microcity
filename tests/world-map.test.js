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
import { decodeOverview, landRects, createMapView, pickPoi, bearingTo, createWaypoint, WORLD_MAP_CONFIG } from '../src/gameplay/world-map.js';
import { createProjection } from '../src/geo/projection.js';
import { createMapScreen } from '../src/ui/map-screen.js';

const projection = createProjection({ lat: 35, lon: 33 });

test('world map: overview roads decode from 1e-5 degree deltas to world meters', () => {
  // A road from (35, 33) going 0.001 deg north then 0.001 deg east.
  const doc = { classes: ['motorway', 'trunk'], roads: [[1, 3500000, 3300000, 100, 0, 0, 100]], sea: [[3500000, 3300000, 0, 100, 100, 0]] };
  const { roads: [road], sea } = decodeOverview(doc, projection);
  assertEqual(sea.length, 1);
  assertEqual(sea[0].length, 6, 'three sea ring points');
  assertEqual(road.cls, 'trunk');
  assertEqual(road.rank, 1);
  assertEqual(road.points.length, 6);
  assertClose(road.points[0], 0, 0.01);
  assertClose(road.points[1], 0, 0.01);
  assert(road.points[3] < -100 && road.points[3] > -120, 'north is -y, about 111 m');
  assert(road.points[4] > 85 && road.points[4] < 95, 'east is +x, about 91 m at 35°N');
});

test('world map: land rows become rectangles covering their chunks', () => {
  const iy = Math.floor(35 / 0.005);
  const rects = landRects({ [iy]: [[6600, 6601]] }, projection);
  assertEqual(rects.length, 4);
  assertClose(rects[2], 2 * 0.005 * 111320 * Math.cos((35 * Math.PI) / 180), 20, 'two chunks wide');
  assert(rects[3] > 540 && rects[3] < 570, 'one chunk tall');
});

test('world map: view maps screen and world both ways; zoom keeps the point under the cursor', () => {
  const view = createMapView();
  view.open(100, 200, 800, 600);
  const s = view.toScreen(150, 180);
  const w = view.toWorld(s.x, s.y);
  assertClose(w.x, 150, 1e-6);
  assertClose(w.y, 180, 1e-6);
  const before = view.toWorld(700, 100);
  view.zoomAt(2, 700, 100);
  const after = view.toWorld(700, 100);
  assertClose(after.x, before.x, 1e-6);
  assertClose(after.y, before.y, 1e-6);
  for (let i = 0; i < 40; i++) view.zoomAt(0.5);
  assertEqual(view.scale, WORLD_MAP_CONFIG.minScale, 'zoom clamped');
});

test('world map: pick the point of interest under the cursor', () => {
  const view = createMapView();
  view.open(0, 0, 400, 400);
  const pois = [{ x: 0, y: 0, label: 'a' }, { x: 50, y: 0, label: 'b' }];
  const sb = view.toScreen(50, 0);
  assertEqual(pickPoi(pois, view, sb.x + 5, sb.y)?.label, 'b');
  assertEqual(pickPoi(pois, view, 200 + 3, 200)?.label, 'a');
  assertEqual(pickPoi(pois, view, 10, 10), null);
});

test('world map: waypoint bearing as the crow flies, cleared on arrival', () => {
  const b = bearingTo(0, 0, 0, -100);
  assertClose(b.angle, -Math.PI / 2, 1e-9);
  assertClose(b.dist, 100, 1e-9);
  const wp = createWaypoint();
  assertEqual(wp.from(projection, { x: 0, y: 0 }), null);
  const target = projection.toGeo(300, 400);
  wp.set(target.lat, target.lon, 'Garage');
  const far = wp.from(projection, { x: 0, y: 0 });
  assertClose(far.dist, 500, 0.5);
  assertEqual(far.arrived, false);
  assertEqual(far.label, 'Garage');
  const near = wp.from(projection, { x: 290, y: 395 });
  assert(near.arrived, 'within 25 m');
  assertEqual(wp.target, null, 'cleared');
});

test('map screen: clear marker and travel only to visited places unless wanted', async () => {
  const el = document.createElement('div');
  el.style.cssText = 'width:800px;height:600px';
  document.body.append(el);
  const waypoint = createWaypoint();
  const pois = [
    { kind: 'workshop', label: 'Visited', x: 100, y: 0, visited: true, detail: '' },
    { kind: 'dealer', label: 'Revealed', x: 200, y: 0, visited: false, detail: '' },
  ];
  let refusal = '', destination = null;
  const screen = createMapScreen({
    el, waypoint, context: () => ({ source: {}, projection, player: { x: 0, y: 0, angle: 0 }, roads: [] }),
    pois: () => pois,
    travel: { check: () => refusal, go: async (lat, lon) => { destination = { lat, lon }; return ''; } },
  });

  test('map screen: travel from the places list and from the crosshair with an unrelated marker', async () => {
    const el = document.createElement('div');
    el.style.cssText = 'width:800px;height:600px';
    document.body.append(el);
    const waypoint = createWaypoint();
    const pois = [
      { kind: 'workshop', label: 'Alpha', x: 0, y: 0, visited: true, detail: '' },
      { kind: 'dealer', label: 'Beta', x: 200, y: 0, visited: false, detail: '' },
    ];
    let destination = null;
    const screen = createMapScreen({
      el, waypoint, context: () => ({ source: {}, projection, player: { x: 0, y: 0, angle: 0 }, roads: [] }),
      pois: () => pois,
      travel: { check: () => '', go: async (lat, lon) => { destination = { lat, lon }; return ''; } },
    });
    const key = (code) => el.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    try {
      screen.show();
      key('KeyL');
      assert(el.textContent.includes('Alpha · fast travel'), 'visited places identify travel eligibility');
      key('ArrowDown');
      key('KeyT');
      assert(el.textContent.includes('Beta is not available') && el.textContent.includes('Visit it first'), 'unvisited selection explains refusal');
      key('KeyL');
      key('ArrowUp');
      key('KeyT');
      assert(el.textContent.includes('Travel to Alpha'), 'selected place asks for confirmation');
      key('Escape');
      assert(!destination, 'cancel does not travel');
      const unrelated = projection.toGeo(1000, 1000);
      waypoint.set(unrelated.lat, unrelated.lon);
      key('KeyT');
      assert(el.textContent.includes('Travel to Alpha'), 'crosshair remains usable with an unrelated marker');
      key('Enter');
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert(destination, 'confirmed travel requested');
      assertClose(projection.toWorld(destination.lat, destination.lon).x, 0, 0.1);
    } finally {
      screen.close();
      el.remove();
    }
  });
  const key = (code) => el.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  const mark = (p) => { const g = projection.toGeo(p.x, p.y); waypoint.set(g.lat, g.lon, p.label); };
  try {
    screen.show();
    assert(el.textContent.includes('Backspace') && el.textContent.includes('Delete'), 'help names both keys');
    mark(pois[0]);
    key('Delete');
    assertEqual(waypoint.target, null);
    assert(el.textContent.includes('Marker cleared.'), 'clear has feedback');
    mark(pois[0]);
    key('Backspace');
    assertEqual(waypoint.target, null, 'Backspace clears too');
    mark(pois[1]);
    key('KeyT');
    assert(el.textContent.includes('Choose a visited place'), 'revealed but unvisited is refused');
    mark(pois[0]);
    refusal = 'Lose the police first.';
    key('KeyT');
    assert(el.textContent.includes(refusal), 'chase is refused');
    refusal = '';
    key('KeyT');
    assert(el.textContent.includes('Travel to'), 'visited place can be confirmed');
    key('Enter');
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert(destination, 'travel requested');
    assertClose(projection.toWorld(destination.lat, destination.lon).x, 100, 0.1);
  } finally {
    screen.close();
    el.remove();
  }
});
