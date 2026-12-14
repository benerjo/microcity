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
import { roofScale, idHash, ringArea, BUILDING_STYLE } from '../src/render/buildings.js';
import { placeRoofMarks, drawRoofMark, drawLandmarks, LANDMARKS } from '../src/render/landmarks-render.js';
import { MAP_STYLE } from '../src/render/map-render.js';
import { RACE_STYLE } from '../src/render/race-render.js';
import { createNight } from '../src/render/night-render.js';

test('buildings: roof scale is perspective from the camera height, clamped', () => {
  assertEqual(roofScale(0), 1);
  const H = BUILDING_STYLE.cameraHeight;
  const cap = BUILDING_STYLE.heightCap;
  assertClose(roofScale(10), H / (H - cap * Math.tanh(10 / cap)), 1e-9);
  assert(roofScale(10) > H / (H - 10) - 0.01, 'low buildings keep about their height');
  assert(roofScale(170) < H / (H - cap) + 1e-9, 'towers stay under the cap');
  assert(roofScale(30) > roofScale(10), 'taller leans more');
});

test('buildings: ring winding sign and stable id hash', () => {
  const cw = new Float32Array([0, 0, 10, 0, 10, 10, 0, 10, 0, 0]); // clockwise on screen (y down)
  assertEqual(ringArea(cw), 100);
  const ccw = new Float32Array([0, 0, 0, 10, 10, 10, 10, 0, 0, 0]);
  assertEqual(ringArea(ccw), -100);
  assertEqual(idHash('w123'), idHash('w123'));
  assert(idHash('w123') !== idHash('w124'), 'different ids differ');
});

test('buildings: interactive badges match nearby footprints and are clipped to the roof', () => {
  const building = { bbox: { minX: 10, minY: 10, maxX: 20, maxY: 20 },
    rings: [new Float32Array([10, 10, 20, 10, 20, 20, 10, 20, 10, 10])] };
  const projection = { toWorld: (lat, lon) => ({ x: lat, y: lon }) };
  const marks = placeRoofMarks([building], [
    { kind: 'police', x: 11, y: 15 },
    { kind: 'workshop', x: 300, y: 300, garage: { lat: 300, lon: 300 } },
  ], projection);
  assertEqual(marks.size, 1);
  assertEqual(marks.get(building).kind, 'police');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 100;
  const ctx = canvas.getContext('2d');
  ctx.scale(4, 4);
  ctx.beginPath(); ctx.rect(10, 10, 10, 10);
  drawRoofMark(ctx, marks.get(building), 1, 0, 0);
  assert(ctx.getImageData(44, 60, 1, 1).data[3] > 0, 'badge visible inside roof');
  assertEqual(ctx.getImageData(36, 60, 1, 1).data[3], 0, 'badge does not cover outside the footprint');
});

test('landmarks: services use race-sized rings and visible logos', () => {
  const colours = { dealer: MAP_STYLE.dealer, workshop: LANDMARKS.workshop, home: LANDMARKS.saleBoard, police: LANDMARKS.roofColours.police };
  for (const kind of ['dealer', 'workshop', 'home', 'police']) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 120;
    const ctx = canvas.getContext('2d');
    ctx.scale(5, 5);
    const place = { id: kind, kind, x: 12, y: 12, property: { id: 'home' } };
    drawLandmarks(ctx, [place], () => false, { minX: 0, minY: 0, maxX: 24, maxY: 24 });
    const ring = ctx.getImageData(60 + RACE_STYLE.markerRadius * 5, 60, 1, 1).data;
    assert(ring[3] > 0, `${kind} has a race-sized ring`);
    assertEqual(`#${[...ring.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`, colours[kind], `${kind} keeps its category colour`);
    const pixels = ctx.getImageData(45, 45, 30, 30).data;
    let white = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 220 && pixels[i + 1] > 220 && pixels[i + 2] > 220 && pixels[i + 3] > 200) white++;
    }
    assert(white > 0, `${kind} has a visible logo`);
    assertEqual(ctx.getImageData(0, 0, 1, 1).data[3], 0, 'outside the circle');
  }
  assertEqual(LANDMARKS.roofColours.dealer, MAP_STYLE.dealer, 'roof badge matches the map');
});

test('night: headlights illuminate a forward cone on both sides when turned', () => {
  for (const angle of [0, Math.PI / 2]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#aaa'; ctx.fillRect(0, 0, 320, 320);
    ctx.scale(8, 8);
    const car = { x: 20, y: 20, angle, tuning: { length: 4.4 } };
    createNight().draw(ctx, 0.8, { lamps: [], cars: [car], rect: { minX: 0, minY: 0, maxX: 40, maxY: 40 }, now: 0, lightsOn: true });
    const brightness = (forward, side) => {
      const x = 20 + Math.cos(angle) * forward - Math.sin(angle) * side;
      const y = 20 + Math.sin(angle) * forward + Math.cos(angle) * side;
      const d = ctx.getImageData(Math.round(x * 8), Math.round(y * 8), 1, 1).data;
      return d[0] + d[1] + d[2];
    };
    assert(brightness(3.2, 0.5) > brightness(3.2, 2) + 60, 'near left side of cone is lit');
    assert(brightness(3.2, -0.5) > brightness(3.2, -2) + 60, 'near right side of cone is lit');
  }
});

test('vehicles: every vehicle type and paint draws without error, finite path', async () => {
  const { drawVehicle, CAR_PAINT } = await import('../src/render/sprites.js');
  const { VEHICLE_TUNING } = await import('../src/entities/vehicle-physics.js');
  const ctx = document.createElement('canvas').getContext('2d');
  for (const type of Object.keys(VEHICLE_TUNING)) {
    for (const color of [undefined, ...Object.keys(CAR_PAINT)]) {
      drawVehicle(ctx, { x: 10, y: 5, angle: 0.7 }, { type, color, tuning: VEHICLE_TUNING[type] }, { braking: true });
    }
  }
  assertEqual(ctx.getTransform().a, 1, 'transform restored');
  assertEqual(ctx.shadowBlur, 0, 'glow not left on');
});
