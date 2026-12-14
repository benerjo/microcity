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
import { classify, roadWidth, parseOneway, parseMaxspeed, buildingHeight, parseMeters, motorVehicleAllowed, TUNING } from '../src/osm/classify.js';

test('classify: residential road', () => {
  const c = classify({ highway: 'residential', name: 'Rue X' }, 'way');
  assertEqual(c.group, 'road');
  assertEqual(c.cls, 'residential');
  assertEqual(c.width, 7);
  assertEqual(c.drivable, true);
  assertEqual(c.name, 'Rue X');
  assertEqual(classify({ highway: 'primary', name: 'Οδός', 'name:en': 'Odos Street' }, 'way').name, 'Odos Street');
});

test('classify: footway is a road but not drivable', () => {
  const c = classify({ highway: 'footway' }, 'way');
  assertEqual(c.group, 'road');
  assertEqual(c.drivable, false);
});

test('classify: bridges without a layer are drawn on their raised deck', () => {
  assertEqual(classify({ highway: 'residential', bridge: 'yes' }, 'way').layer, 1);
  assertEqual(classify({ highway: 'residential', bridge: 'yes', layer: '2' }, 'way').layer, 2);
  assertEqual(classify({ highway: 'residential', bridge: 'no' }, 'way').layer, 0);
});

test('classify: access=no road is not drivable', () => {
  assertEqual(classify({ highway: 'service', access: 'no' }, 'way').drivable, false);
});

test('classify: motor-vehicle access restrictions respect tag specificity', () => {
  assertEqual(classify({ highway: 'residential', access: 'private' }, 'way').drivable, false);
  assertEqual(classify({ highway: 'residential', vehicle: 'no' }, 'way').drivable, false);
  assertEqual(classify({ highway: 'residential', motorcar: 'no' }, 'way').drivable, false);
  assertEqual(motorVehicleAllowed({ access: 'private', motorcar: 'yes' }), true);
  assertEqual(motorVehicleAllowed({ vehicle: 'no', motor_vehicle: 'yes' }), true);
  assertEqual(classify({ highway: 'track', surface: 'gravel' }, 'way').drivable, true);
});

test('classify: ignored highways', () => {
  assertEqual(classify({ highway: 'proposed' }, 'way'), null);
  assertEqual(classify({ highway: 'platform' }, 'way'), null);
  assertEqual(classify({ highway: 'bus_stop' }, 'node'), null);
});

test('classify: pedestrian area', () => {
  const c = classify({ highway: 'pedestrian', area: 'yes' }, 'way');
  assertEqual(c.group, 'area');
  assertEqual(c.cls, 'pedestrian');
});

test('roadWidth: explicit width, lanes, defaults', () => {
  assertEqual(roadWidth({ highway: 'primary', width: '15' }), 15);
  assertEqual(roadWidth({ highway: 'primary', width: '15 m' }), 15);
  assertEqual(roadWidth({ highway: 'primary', width: 'narrow' }), 11);
  assertClose(roadWidth({ highway: 'primary', lanes: '4' }), 4 * TUNING.laneWidth);
  assertClose(roadWidth({ highway: 'residential', lanes: '1' }), 7 * 0.6, 1e-9);
  assertEqual(roadWidth({ highway: 'service' }), 4.5);
});

test('parseOneway: variants', () => {
  assertEqual(parseOneway({ highway: 'residential', oneway: 'yes' }), 1);
  assertEqual(parseOneway({ highway: 'residential', oneway: '-1' }), -1);
  assertEqual(parseOneway({ highway: 'residential', junction: 'roundabout' }), 1);
  assertEqual(parseOneway({ highway: 'motorway' }), 1);
  assertEqual(parseOneway({ highway: 'motorway', oneway: 'no' }), 0);
  assertEqual(parseOneway({ highway: 'residential' }), 0);
});

test('buildingHeight: height, levels, default', () => {
  assertEqual(buildingHeight({ building: 'yes', height: '21.5' }), 21.5);
  assertClose(buildingHeight({ building: 'yes', 'building:levels': '5' }), 5 * TUNING.levelHeight);
  assertClose(buildingHeight({ building: 'yes', 'building:levels': '3', 'roof:levels': '2' }), 4 * TUNING.levelHeight);
  assertEqual(buildingHeight({ building: 'yes' }), TUNING.defaultBuildingHeight);
});

test('classify: buildings', () => {
  assertEqual(classify({ building: 'apartments' }, 'way').group, 'building');
  assertEqual(classify({ building: 'yes', type: 'multipolygon' }, 'relation').group, 'building');
  assertEqual(classify({ building: 'no' }, 'way'), null);
  assertEqual(classify({ building: 'yes', 'building:part': 'yes' }, 'way'), null);
  assertEqual(classify({ building: 'yes', type: 'building' }, 'relation'), null);
});

test('classify: areas', () => {
  assertEqual(classify({ natural: 'water' }, 'way').cls, 'water');
  assertEqual(classify({ natural: 'water', type: 'multipolygon' }, 'relation').cls, 'water');
  assertEqual(classify({ leisure: 'park' }, 'way').cls, 'park');
  assertEqual(classify({ landuse: 'grass' }, 'way').cls, 'grass');
  assertEqual(classify({ natural: 'wood' }, 'way').cls, 'forest');
  assertEqual(classify({ amenity: 'parking' }, 'way').cls, 'parking');
});

test('classify: lines', () => {
  const wall = classify({ barrier: 'wall' }, 'way');
  assertEqual(wall.group, 'line');
  assertEqual(wall.solid, true);
  assertEqual(classify({ waterway: 'river' }, 'way').cls, 'waterway');
  assertEqual(classify({ railway: 'rail' }, 'way').cls, 'rail');
  assertEqual(classify({ railway: 'subway', tunnel: 'yes' }, 'way'), null);
  assertEqual(classify({ barrier: 'bollard' }, 'way'), null);
});

test('classify: points', () => {
  assertEqual(classify({ natural: 'tree' }, 'node').cls, 'tree');
  const poi = classify({ amenity: 'restaurant', name: 'Chez Paul' }, 'node');
  assertEqual(poi.cls, 'poi');
  assertEqual(poi.kind, 'restaurant');
  assertEqual(poi.name, 'Chez Paul');
  assertEqual(classify({ highway: 'crossing' }, 'node').cls, 'crossing');
  assertEqual(classify({ highway: 'bus_stop' }, 'node'), null);
  assertEqual(classify(undefined, 'node'), null);
});

test('parseMeters', () => {
  assertEqual(parseMeters('3,5'), 3.5);
  assert(Number.isNaN(parseMeters('12 ft')));
  assert(Number.isNaN(parseMeters(undefined)));
});

test('classify: lanes from tag or width, sidewalks by tag or class', async () => {
  const { roadLanes, hasSidewalk } = await import('../src/osm/classify.js');
  assertEqual(roadLanes({ highway: 'primary', lanes: '4' }), 4);
  assertEqual(roadLanes({ highway: 'residential' }), 2);
  assertEqual(roadLanes({ highway: 'service' }), 1);
  assertEqual(roadLanes({ highway: 'footway' }), 0);
  assertEqual(hasSidewalk({ highway: 'residential' }), true);
  assertEqual(hasSidewalk({ highway: 'residential', sidewalk: 'separate' }), false);
  assertEqual(hasSidewalk({ highway: 'service' }), false);
  assertEqual(hasSidewalk({ highway: 'service', sidewalk: 'both' }), true);
  assertEqual(hasSidewalk({ highway: 'motorway' }), false);
});

test('classify: maxspeed in km/h, mph, zones; 0 when unknown', () => {
  assertEqual(parseMaxspeed({ maxspeed: '50' }), 50);
  assertEqual(parseMaxspeed({ maxspeed: '30 mph' }), 48);
  assertEqual(parseMaxspeed({ maxspeed: 'CY:urban' }), 50);
  assertEqual(parseMaxspeed({ maxspeed: 'CY:rural' }), 80);
  assertEqual(parseMaxspeed({ maxspeed: 'walk' }), 6);
  assertEqual(parseMaxspeed({ maxspeed: 'none' }), 0);
  assertEqual(parseMaxspeed({}), 0);
  assertEqual(classify({ highway: 'primary', maxspeed: '65' }, 'way').maxspeed, 65);
});
