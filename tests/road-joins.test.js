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
import { roadJoins, taperOutline, JOIN_CONFIG } from '../src/world/road-joins.js';
import { drawRoadLayer } from '../src/render/roads-render.js';
import { STYLE } from '../src/render/ground.js';

/** A road through the given [nodeId, x, y] vertices. */
function road(cls, width, lanes, verts, extra = {}) {
  const points = new Float32Array(verts.flatMap(([, x, y]) => [x, y]));
  const xs = verts.map(([, x]) => x), ys = verts.map(([, , y]) => y);
  return {
    id: `w${cls}${verts[0][0]}`, cls, width, lanes, drivable: true, oneway: 0, layer: 0, tunnel: false,
    bridge: false, sidewalk: true, nodes: verts.map((v) => v[0]), points,
    bbox: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }, ...extra,
  };
}

test('road joins: lane markings stop at a junction, beyond the crossing road', () => {
  // Main road along x (8 m, 2 lanes) crossed at x = 0 by a 10 m road.
  const main = road('primary', 8, 2, [[1, -60, 0], [2, 0, 0], [3, 60, 0]]);
  const cross = road('primary', 10, 2, [[4, 0, -60], [2, 0, 0], [5, 0, 60]]);
  const { markings } = roadJoins([main, cross]);
  const lines = markings.get(main);
  assertEqual(lines.length, 2, 'one centre line on each side of the junction');
  const xs = lines.flatMap((l) => [l[0], l[l.length - 2]]).map(Math.abs).sort((a, b) => a - b);
  const clear = 5 + JOIN_CONFIG.markingClearM;
  assert(Math.abs(xs[0] - clear) < 1e-3 && Math.abs(xs[1] - clear) < 1e-3, `ends ${clear} m from the centre: ${xs}`);
  const plain = roadJoins([main]).markings.get(main);
  assertEqual(plain.length, 1, 'no junction: one line end to end');
});

test('road joins: overlapping approaches in the Gladstonos junction do not carry conflicting lane markings', () => {
  const main = road('tertiary', 9, 2, [[1, 7.2, 6.1], [2, -15.2, -2.5]]);
  const branch = road('secondary_link', 6.4, 2,
    [[3, 13.6, -16.8], [4, 7.5, -5.2], [5, 2.5, -2.3], [6, -2.7, -1.7], [2, -15.2, -2.5]]);
  const approach = road('secondary', 10, 2, [[7, 11.6, 15], [1, 7.2, 6.1]]);
  const lines = roadJoins([main, branch, approach]).markings.get(main);
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 2) {
      const x = line[i], y = line[i + 1];
      if (x > -12 && x < -3) assert(Math.abs(y + 1.7) > 3, 'no marking inside the adjoining approach');
    }
  }
});

test('road joins: a taper where a way continues into a narrower one', () => {
  const wide = road('primary', 10, 3, [[1, -50, 0], [2, 0, 0]]);
  const narrow = road('primary', 7, 2, [[2, 0, 0], [3, 50, 0]]);
  const { tapers } = roadJoins([wide, narrow]);
  assertEqual(tapers.length, 1);
  const t = tapers[0];
  assertEqual(t.points[0], 0, 'starts at the node');
  assert(Math.abs(t.half[0] - 5) < 1e-6 && Math.abs(t.half[t.half.length - 1] - 3.5) < 1e-6, 'from wide to narrow');
  const len = t.points[t.points.length - 2];
  assert(len >= JOIN_CONFIG.taperMinM && len <= JOIN_CONFIG.taperMaxM, `length ${len}`);
  const o = taperOutline(t, 0.5);
  assertEqual(o.length, 2 * t.points.length, 'both sides');
  assert(Math.abs(Math.abs(o[1]) - 5.5) < 1e-6, 'grown by the pad');
  // Same width: no taper. Straight through a junction: still one.
  assertEqual(roadJoins([wide, road('primary', 10, 3, [[2, 0, 0], [3, 50, 0]])]).tapers.length, 0);
  const side = road('residential', 6, 2, [[2, 0, 0], [9, 0, 40]]);
  assertEqual(roadJoins([wide, narrow, side]).tapers.length, 1, 'the side road is not a continuation');
});

test('road joins: end caps never wider than the road they join; dead ends get their own width', () => {
  // A 7 m side street ending on a 6.4 m road at node 2; the far end is a dead end.
  const main = road('secondary', 6.4, 2, [[1, -40, 0], [2, 0, 0], [3, 40, 0]]);
  const side = road('residential', 7, 2, [[2, 0, 0], [4, 0, 30]]);
  const { caps } = roadJoins([main, side]);
  const at = (x, y) => caps.filter((c) => c.x === x && c.y === y).map((c) => c.r);
  assertEqual(at(0, 0).join(), '3.2', 'the side street ends within the main road');
  assertEqual(at(0, 30).join(), '3.5', 'dead end: full round end');
  assertEqual(at(-40, 0).join(), '3.2');
  const bridge = road('secondary', 6.4, 2, [[7, 0, 50], [8, 0, 90]], { layer: 1, bridge: true });
  assert(!roadJoins([bridge]).caps.length, 'bridges do not use ground-level caps');
});

test('road rendering: a short bridge does not extend its surface or parapet onto its approaches', () => {
  const bridge = road('secondary', 6.4, 2, [[1, -7, -2], [2, 6.5, 2.6]],
    { layer: 1, bridge: true, sidewalk: false, bbox: { minX: -7, minY: -2, maxX: 6.5, maxY: 2.6 } });
  const strokes = [];
  let translations = 0;
  const ctx = {
    lineCap: 'round', strokeStyle: '', lineWidth: 0,
    save() {}, restore() {}, translate() { translations++; }, beginPath() {}, fill() {}, setLineDash() {},
    stroke() { strokes.push({ color: this.strokeStyle, cap: this.lineCap }); },
  };
  drawRoadLayer(ctx, [bridge], 0, 1, { minX: -20, minY: -20, maxX: 20, maxY: 20 });
  for (const colour of [STYLE.bridgeEdge, STYLE.road]) {
    assert(strokes.some((s) => s.color === colour && s.cap === 'butt'), 'bridge strokes stop at their endpoints');
  }
  assertEqual(translations, 0, 'bridge rendering casts no offset shadow');
});

test('road joins: a wide way ending on a narrower road narrows down to it', () => {
  // A 9 m entry ending at node 2 on a 6 m road (a T junction).
  const main = road('secondary', 6, 1, [[1, -40, 0], [2, 0, 0], [3, 40, 0]]);
  const entry = road('tertiary', 9, 2, [[2, 0, 0], [4, 0, -40]]);
  const { tapers, trimmed } = roadJoins([main, entry]);
  const t = tapers.find((x) => x.points[0] === 0 && x.points[1] === 0);
  assert(t, 'a taper from the node');
  assertClose(t.half[0], 3, 1e-6, 'as wide as the road it joins at the node');
  assertClose(t.half[t.half.length - 1], 4.5, 1e-6, 'its own width at the end');
  const len = -t.points[t.points.length - 1];
  const p = trimmed.get(entry);
  assert(p, 'the way is drawn short of its narrowed end');
  assertClose(p[1], -len, 1e-4, 'from where the taper ends');
  assertEqual(p[p.length - 1], -40);
  assert(!trimmed.has(main), 'the road it joins is untouched');
  // The same width: nothing to narrow.
  assertEqual(roadJoins([main, road('tertiary', 6, 1, [[2, 0, 0], [4, 0, -40]])]).trimmed.size, 0);
});

test('road joins: a kerbed island inside a roundabout; no taper between ring and arm', () => {
  const ring = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * 2 * Math.PI;
    ring.push([i === 24 ? 100 : 100 + i, Math.cos(a) * 15, Math.sin(a) * 15]);
  }
  const rb = road('secondary', 6, 1, ring, { oneway: 1, roundabout: true });
  const arm = road('tertiary', 9, 2, [[100, 15, 0], [200, 60, 0]]);
  const { islands, tapers } = roadJoins([rb, arm]);
  assertEqual(islands.length, 1);
  const k = islands[0];
  assertClose(k.x, 0, 1e-3); assertClose(k.y, 0, 1e-3); assertClose(k.r, 12, 1e-3);
  assert(!k.mini);
  for (let i = 0; i < k.outline.length; i += 2) {
    assertClose(Math.hypot(k.outline[i], k.outline[i + 1]), 12, 1e-3, 'at the ring\'s inner edge');
    assertClose(Math.hypot(k.inner[i], k.inner[i + 1]), 12 - JOIN_CONFIG.islandKerbM, 1e-3, 'kerb inside');
  }
  assert(tapers.every((t) => Math.abs(t.half[0] - 4.5) > 1e-3), 'the ring does not widen to the arm');
  // A mini roundabout: a small island, painted.
  const small = road('residential', 6, 1, ring.map(([n, x, y]) => [n, x / 3, y / 3]), { oneway: 1, roundabout: true });
  assert(roadJoins([small]).islands[0].mini);
});
