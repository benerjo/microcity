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
import { fitCircle, ringCircle, smoothRoundabouts, ROUNDABOUT_CONFIG } from '../src/osm/roundabouts.js';

/** Vertices of a polygon of n corners on a circle (centre cx, cy, radius r), from angle a0. */
function polygon(n, cx, cy, r, a0 = 0, squash = 1) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 2 * Math.PI;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * squash]);
  }
  return out;
}

/** A one-way roundabout way through vertices [i, j) of a ring (node ids 100 + index). */
function ringWay(id, verts, i, j) {
  const idx = [];
  for (let k = i; k <= j; k++) idx.push(k % verts.length);
  return {
    id, cls: 'secondary', width: 6, lanes: 1, drivable: true, oneway: 1, roundabout: true, layer: 0,
    nodes: idx.map((k) => 100 + k), points: new Float32Array(idx.flatMap((k) => verts[k])),
    bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  };
}

test('roundabouts: circle fit', () => {
  const v = polygon(9, 12, -7, 15, 0.3);
  const c = fitCircle(v.map((p) => p[0]), v.map((p) => p[1]));
  assertClose(c.x, 12, 1e-6); assertClose(c.y, -7, 1e-6); assertClose(c.r, 15, 1e-6);
  assertEqual(fitCircle([0, 1], [0, 1]), null, 'needs three points');
  const oval = polygon(16, 0, 0, 15, 0, 0.7);
  assertEqual(ringCircle(oval.map((p) => p[0]), oval.map((p) => p[1])), null, 'an oval is not round');
  const arc = polygon(24, 0, 0, 15).slice(0, 6);
  assertEqual(ringCircle(arc.map((p) => p[0]), arc.map((p) => p[1])), null, 'a quarter of a ring does not go round');
});

test('roundabouts: a ring split in two ways is resampled along its circle', () => {
  const v = polygon(12, 40, 20, 14);
  const a = ringWay('w7', v, 0, 6), b = ringWay('w8', v, 6, 12);
  const arm = { id: 'w9', roundabout: false, nodes: [100, 500], points: new Float32Array([...v[0], 80, 20]) };
  const before = a.points.length;
  assertEqual(smoothRoundabouts([a, b, arm]), 2);
  assert(a.points.length > before * 2, `denser: ${before / 2} -> ${a.points.length / 2} vertices`);
  assertEqual(a.nodes.length * 2, a.points.length);
  for (let k = 0; k < a.points.length; k += 2) {
    assertClose(Math.hypot(a.points[k] - 40, a.points[k + 1] - 20), 14, 0.01, 'on the circle');
  }
  // The mapped nodes stay, in order, where they were; the new ones are unique negatives.
  const kept = a.nodes.filter((n) => n > 0);
  assertEqual(kept.join(), [100, 101, 102, 103, 104, 105, 106].join());
  assertEqual(a.points[0], v[0][0]); assertEqual(a.points[a.points.length - 1], Math.fround(v[6][1]));
  const synthetic = [...a.nodes, ...b.nodes].filter((n) => n < 0);
  assertEqual(new Set(synthetic).size, synthetic.length, 'no shared synthetic node');
  assert(Math.max(...a.nodes.map((n, i) => (n > 0 ? 0 : i))) > 0);
  // Arc steps no longer than the configured angle.
  for (let k = 2; k < a.points.length; k += 2) {
    const d = Math.hypot(a.points[k] - a.points[k - 2], a.points[k + 1] - a.points[k - 1]);
    assert(d <= 14 * ROUNDABOUT_CONFIG.step * 1.01, `step ${d}`);
  }
  assertEqual(arm.points.length, 4, 'the arm is untouched');
  // An oval ring stays as mapped.
  const oval = ringWay('w10', polygon(12, 0, 0, 14, 0, 0.7), 0, 12);
  assertEqual(smoothRoundabouts([oval]), 0);
});
