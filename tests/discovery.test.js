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
import { createDiscovery, initialCityDealers, decodeFound, encodeFound, townReward, exploredRewards, nearestService, DISCOVERY } from '../src/gameplay/discovery.js';
import { placesOf, garageLabel, FIXTURE_GARAGES } from '../src/gameplay/garages.js';
import { createProjection } from '../src/geo/projection.js';
import { createCareer } from '../src/gameplay/career.js';
import { createDiscoveryControls } from '../src/ui/discovery-controls.js';

const PLACES = [
  { id: 'g:w1', kind: 'workshop', x: 0, y: 0, label: 'Workshop', town: 'A' },
  { id: 'g:d1', kind: 'dealer', x: 500, y: 0, label: 'Car dealer', town: 'A' },
  { id: 'home:h1', kind: 'home', x: 1000, y: 0, label: 'Home', town: 'B' },
  { id: 'town:A', kind: 'town', x: 3000, y: 0, label: 'A', town: 'A', city: true },
];

test('discovery: places found within reach, farther on open roads, saved as text', () => {
  const d = createDiscovery(PLACES);
  assertEqual(d.near(0, 70).map((p) => p.id).join(), 'g:w1', 'within 80 m');
  assertEqual(d.near(0, 70).length, 0, 'found once');
  assertEqual(d.near(500, 120).length, 0, 'too far at town speed');
  assertEqual(d.near(500, 120, true).map((p) => p.id).join(), 'g:d1', 'within 150 m on an open road');
  assertEqual(d.near(1500, 0).map((p) => p.id).join(), 'town:A', 'a city is entered within 2 km');
  const text = d.take();
  assertEqual(text, 'g:d1|g:w1|town:A');
  assertEqual(d.take(), null, 'nothing new');
  const again = createDiscovery(PLACES, text);
  assert(again.has('g:w1') && !again.has('home:h1'), 'restored');
  assertEqual(encodeFound(decodeFound('b|a')), 'a|b');
});

test('discovery: race flags are found within 60 m, even on open roads', () => {
  const race = { id: 'race:r1', kind: 'race', x: 0, y: 0, label: 'Race' };
  assertEqual(createDiscovery([race]).near(0, 60).map((p) => p.id).join(), 'race:r1');
  assertEqual(createDiscovery([race]).near(0, 60.1, true).length, 0);
});

test('discovery: a bought home reveals around it, not towns or dealers', () => {
  const d = createDiscovery([...PLACES, { id: 'g:ostro', kind: 'dealer', x: 1100, y: 0, label: 'Ostro dealer', hidden: true }]);
  const found = d.reveal(1000, 0, DISCOVERY.revealM).map((p) => p.id).sort();
  assertEqual(found.join(), 'g:w1,home:h1');
  assert(!d.has('town:A') && !d.has('g:d1') && !d.has('g:ostro'));
});

test('discovery: remotely revealed places become visited only when approached and visits persist', () => {
  const places = [...PLACES, { id: 'police:1:2', kind: 'police', x: 0, y: 0, label: 'Station' }];
  const d = createDiscovery(places);
  d.reveal(1000, 0, DISCOVERY.revealM);
  assert(d.has('g:w1') && !d.visited('g:w1'), 'reveal does not visit');
  d.near(0, 0);
  assert(d.visited('g:w1'), 'driving near a revealed place visits it');
  assert(d.visited('police:1:2'), 'nearby police station is visited');
  assert(!d.visited('home:h1'), 'distant home remains unvisited');
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const career = createCareer(storage);
  career.setVisited('test', d.takeVisited());
  const again = createDiscovery(places, d.take(), DISCOVERY, createCareer(storage).visitedOf('test'));
  assert(again.visited('g:w1') && again.visited('police:1:2') && !again.visited('home:h1'), 'visits round-trip independently');
});

test('discovery: one distinct visible dealer per city, without revealing neighbours', () => {
  const places = [
    { id: 'a', kind: 'dealer', x: 0, y: 0 },
    { id: 'b', kind: 'dealer', x: 2, y: 0 },
    { id: 'hidden', kind: 'dealer', x: 10, y: 0, hidden: true },
    { id: 'c', kind: 'dealer', x: 11, y: 0 },
    { id: 'workshop', kind: 'workshop', x: 0, y: 0 },
  ];
  const selected = initialCityDealers(places, [{ x: 0, y: 0 }, { x: 10, y: 0 }]);
  assertEqual(selected.map((p) => p.id).join(), 'a,c');
  const d = createDiscovery(places);
  for (const p of selected) d.revealPlace(p);
  assertEqual(d.take(), 'a|c');
  assert(!d.has('b') && !d.has('hidden') && !d.has('workshop'));
  assertEqual(initialCityDealers(places, [{ x: 10000, y: 0 }]).length, 0, 'a distant dealer is not in the city');
});

test('discovery: a new career persists six initial dealers without revealing nearby dealers', async () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const career = createCareer(storage);
  const cities = Array.from({ length: 6 }, (_, i) => ({ lat: 0, lon: i * 10000 }));
  const garages = cities.flatMap((city, i) => [
    { id: `dealer-${i}`, kind: 'dealer', lat: city.lat, lon: city.lon, town: `City ${i}`, entry: [city.lat, city.lon, 0] },
    { id: `other-${i}`, kind: 'dealer', lat: city.lat, lon: city.lon + 1, town: `City ${i}`, entry: [city.lat, city.lon + 1, 0] },
  ]);
  const source = { region: { places: cities }, loadGarages: async () => ({ garages, towns: [] }) };
  const projection = { toWorld: (lat, lon) => ({ x: lon, y: lat }), toGeo: (x, y) => ({ lat: y, lon: x }) };
  const make = (c) => createDiscoveryControls({
    career: c, careerControls: {}, region: 'cyprus', races: [], properties: [], raceTitle: () => '', flash() {},
  });
  const controls = make(career);
  controls.setSession(projection, source);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(controls.counts().dealer.found, 6);
  assert(controls.has('g:dealer-0') && !controls.has('g:other-0'));
  const resumed = createCareer(storage);
  assert(resumed.initialDealersRevealed);
  const again = make(resumed);
  again.setSession(projection, source);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(again.counts().dealer.found, 6);
});

test('discovery: town and exploration rewards', () => {
  assertEqual(townReward({ city: true }), DISCOVERY.cityReward);
  assertEqual(townReward({ city: false }), DISCOVERY.townReward);
  assertEqual(exploredRewards(0.05, 0).length, 0);
  assertEqual(exploredRewards(0.3, 0).map((r) => r.money).join(), '1000,2500');
  assertEqual(exploredRewards(0.3, 1).map((r) => r.step).join(), '2', 'paid steps skipped');
  assert(exploredRewards(0.8, 0)[3].paint, 'a special paint');
});

test('discovery: the tow goes to the nearest usable place', () => {
  const s = nearestService(PLACES, (p) => p.kind === 'workshop' || p.kind === 'home', 900, 0);
  assertEqual(s.place.id, 'home:h1');
  assertEqual(nearestService(PLACES, () => false, 0, 0), null);
});

test('garages: the fixture places in world meters, real names never shown', () => {
  const proj = createProjection({ lat: 48.857, lon: 2.365 });
  const homes = [{ id: 'h', name: 'Home', town: 'Marais', lat: 48.857, lon: 2.365 }];
  const races = [{ id: 'r', town: 'Marais', waypoints: [[48.858, 2.366]] }];
  const places = placesOf(FIXTURE_GARAGES['fixture:paris-small'], homes, races, proj);
  assertEqual(places.map((p) => p.kind).join(), 'workshop,dealer,dealer,home,race,town');
  assertEqual(places.find((p) => p.kind === 'workshop').label, 'Tuning shop');
  assertEqual(places.filter((p) => p.kind === 'dealer').map((p) => p.label).join(), 'Aphra dealer,Used cars');
  assertEqual(places.find((p) => p.kind === 'dealer').colour, '#e85d3a', 'flags in the maker\'s first colour');
  assertEqual(garageLabel({ kind: 'dealer', name: 'Real Motors' }), 'Car dealer');
  assertEqual(garageLabel({ kind: 'workshop' }), 'Workshop');
});
