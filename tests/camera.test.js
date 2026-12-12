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
import { test, assertClose, assertEqual } from './runner.js';
import { createCamera, CAMERA_CONFIG } from '../src/render/camera.js';

test('camera: visibleRect and screenToWorld', () => {
  const cam = createCamera();
  cam.x = 100;
  cam.y = -50;
  cam.zoom = 4;
  const r = cam.visibleRect(800, 600);
  assertClose(r.minX, 0);
  assertClose(r.maxX, 200);
  assertClose(r.minY, -125);
  const w = cam.screenToWorld(800, 0, 800, 600);
  assertClose(w.x, 200);
  assertClose(w.y, -125);
});

test('camera: follow converges ahead of a moving target and zooms out with speed', () => {
  const still = createCamera();
  still.snapTo(0, 0, 850);
  const restZoom = still.zoom;
  for (let i = 0; i < 600; i++) still.follow(0, 0, 0, 0, 850, 1 / 60);
  assertClose(still.zoom, 850 / CAMERA_CONFIG.restView, 1e-6);

  const cam = createCamera();
  cam.snapTo(0, 0, 850);
  for (let i = 0; i < 600; i++) cam.follow(100, 0, 30, 0, 850, 1 / 60);
  assertClose(cam.x, 100 + Math.min(30 * CAMERA_CONFIG.lookAhead, CAMERA_CONFIG.maxLookAhead), 0.01);
  assertClose(cam.y, 0, 1e-6);
  if (!(cam.zoom < restZoom)) throw new Error('zoomed out at speed');
});

test('camera: zoom is clamped', () => {
  const cam = createCamera();
  cam.zoomBy(1e6);
  assertEqual(cam.zoom, CAMERA_CONFIG.maxZoom);
  cam.zoomBy(1e-6);
  assertEqual(cam.zoom, CAMERA_CONFIG.minZoom);
});

test('camera: the player zoom factors scale the resting and full-speed views', () => {
  const cam = createCamera();
  cam.zoomRest = 2;
  cam.snapTo(0, 0, 850);
  assertClose(cam.zoom, (850 / CAMERA_CONFIG.restView) * 2, 1e-9, 'stopped: twice as close');
  cam.zoomFast = 0.5;
  for (let i = 0; i < 600; i++) cam.follow(0, 0, 100, 0, 850, 1 / 60);
  assertClose(cam.zoom, (850 / CAMERA_CONFIG.fastView) * 0.5, 1e-3, 'full speed: twice as far');
});
