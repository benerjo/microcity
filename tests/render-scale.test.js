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
import { createRenderScale, RENDER_SCALE_CONFIG } from '../src/core/render-scale.js';

/**
 * Feed `seconds` of frames; `frameMs(scale)` gives each frame's time at the current
 * scale. Returns how many times the scale changed.
 */
function feed(rs, frameMs, seconds) {
  let changes = 0;
  for (let t = 0; t < seconds;) {
    const ms = typeof frameMs === 'function' ? frameMs(rs.scale) : frameMs;
    t += ms / 1000;
    if (rs.update(ms / 1000)) changes++;
  }
  return changes;
}

/** A GPU filling pixels: `fillMs` at full resolution (pixels go with scale²), on a display of `hz`. */
const gpu = (fillMs, hz = 60) => (scale) => Math.max(1000 / hz, fillMs * scale * scale);

test('render scale: stays at 1 while frames keep the refresh rate (60 Hz or 30 Hz)', () => {
  const a = createRenderScale();
  feed(a, 16.7, 10);
  assertEqual(a.scale, 1);
  const b = createRenderScale();
  feed(b, 33.3, 10);
  assertEqual(b.scale, 1, 'a 30 Hz display is not a slow GPU');
});

test('render scale: a slow GPU gets fewer pixels, never below min', () => {
  const rs = createRenderScale();
  feed(rs, 16.7, 2); // the display runs at 60 Hz
  feed(rs, gpu(30), 10);
  assert(rs.scale < 1, 'scaled down');
  assert(rs.scale > RENDER_SCALE_CONFIG.min, `stops once frames keep up: ${rs.scale}`);
  const hopeless = createRenderScale();
  feed(hopeless, 16.7, 2);
  feed(hopeless, gpu(200), 30);
  // Down to min (the last, clamped step is too small to show a gain and may be undone).
  assert(hopeless.scale >= RENDER_SCALE_CONFIG.min && hopeless.scale < RENDER_SCALE_CONFIG.min / RENDER_SCALE_CONFIG.stepDown, `${hopeless.scale}`);
});

test('render scale: a step down that does not help is undone (irregular or capped frame rate)', () => {
  const rs = createRenderScale();
  feed(rs, 16.7, 2);
  // 30 FPS whatever the resolution (browser cap, CPU-bound): fewer pixels never help.
  assert(feed(rs, 33.3, 20) >= 2, 'tried, then undone');
  assertEqual(rs.scale, 1, 'back to full resolution');
  feed(rs, 33.3, RENDER_SCALE_CONFIG.blockS - 30);
  assertEqual(rs.scale, 1, 'no new try for a while');
});

test('render scale: never lowered above minFps (a fast high-refresh screen keeps its pixels)', () => {
  const rs = createRenderScale();
  feed(rs, 1000 / 144, 2); // 144 Hz display
  feed(rs, gpu(10, 144), 20); // 100 FPS: GPU-bound, but fast enough
  assertEqual(rs.scale, 1);
});

test('render scale: rises again with room, not above the scale that was too slow', () => {
  const rs = createRenderScale();
  feed(rs, 16.7, 2);
  feed(rs, gpu(24), 2.2);
  const low = rs.scale;
  assert(low < 1, `scaled down: ${low}`);
  feed(rs, 16.7, 20);
  assert(rs.scale > low && rs.scale < 1, `rises, but stays under the scale that was too slow: ${rs.scale}`);
  feed(rs, 16.7, 30);
  assertEqual(rs.scale, 1, 'back to full resolution once the ceiling expires');
  assertEqual(rs.update(5), false, 'a pause is not measured');
});
