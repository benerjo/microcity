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
import { roofLook, orientedFrame, onRoof, ROOF_STYLE } from '../src/render/roof-look.js';
import { classify, buildingHeight, parseColour, BUILDING_TYPE_HEIGHTS, TUNING } from '../src/osm/classify.js';

// A 20 x 10 m footprint turned 30 degrees.
const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
const corner = (u, v) => [u * c - v * s, u * s + v * c];
const rect = new Float32Array([...corner(-10, -5), ...corner(10, -5), ...corner(10, 5), ...corner(-10, 5), ...corner(-10, -5)]);
const building = (extra) => ({ id: 'w1', rings: [rect], kind: '', roof: '', roofColour: '', use: '', ...extra });

test('roof-look: oriented frame along the longest wall', () => {
  const [cx, cy, ux, uy, hu, hv] = orientedFrame(rect);
  assertClose(cx, 0, 1e-4); assertClose(cy, 0, 1e-4);
  assertClose(Math.abs(ux), c, 1e-4); assertClose(Math.abs(uy), s, 1e-4);
  assertClose(hu, 10, 1e-3); assertClose(hv, 5, 1e-3);
});

test('roof-look: colours and details by building type', () => {
  assertEqual(roofLook(building({ roof: 'gabled' }), 7).deco, 'ridge');
  assert(ROOF_STYLE.tiles.includes(roofLook(building({ roof: 'hipped' }), 7).colour), 'tiles on a pitched roof');
  assertEqual(roofLook(building({ roof: 'hipped' }), 7).deco, 'hip');
  assertEqual(roofLook(building({ roofColour: '#123456', roof: 'flat' }), 7).colour, '#123456');
  assertEqual(roofLook(building({ use: 'church' }), 7).deco, 'dome');
  assert(ROOF_STYLE.glass.includes(roofLook(building({ kind: 'greenhouse' }), 7).colour), 'greenhouse glass');
  assert(ROOF_STYLE.metal.includes(roofLook(building({ kind: 'warehouse' }), 7).colour), 'warehouse metal');
  assertEqual(roofLook(building({ kind: 'warehouse' }), 7).deco, '', 'no heaters on a warehouse');
  // Over many flat-roofed homes, about the configured share has solar water heaters.
  let heaters = 0, tiled = 0;
  for (let h = 0; h < 2000; h++) {
    const look = roofLook(building({ kind: 'house', id: `w${h}` }), (h * 2654435761) >>> 0);
    if (look.deco === 'heaters') heaters++;
    if (look.tiled) tiled++;
  }
  assertClose(tiled / 2000, ROOF_STYLE.tiledHouses, 0.06);
  assertClose(heaters / 2000, (1 - ROOF_STYLE.tiledHouses) * ROOF_STYLE.heaters, 0.06);
});

test('roof-look: heaters stay on concave roofs, no ridge across an L', () => {
  // U-shaped block 40 x 24 m, a 20 x 16 m courtyard open to the street on the north side.
  const u = new Float32Array([0, 0, 10, 0, 10, 16, 30, 16, 30, 0, 40, 0, 40, 24, 0, 24, 0, 0]);
  // A closed courtyard: outer 40 x 30 m, hole 24 x 14 m.
  const outer = new Float32Array([0, 0, 40, 0, 40, 30, 0, 30, 0, 0]);
  const hole = new Float32Array([8, 8, 8, 22, 32, 22, 32, 8, 8, 8]);
  let shown = 0, dropped = 0;
  for (const rings of [[u], [outer, hole]]) {
    for (let k = 0; k < 400; k++) {
      const h = (k * 2654435761) >>> 0;
      const look = roofLook({ id: `w${k}`, rings, kind: 'apartments', roof: 'flat', roofColour: '', use: '' }, h);
      if (look.deco !== 'heaters') continue;
      assert(look.heaters.length >= 2, 'at least one heater');
      for (let i = 0; i < look.heaters.length; i += 2) {
        assert(onRoof(rings, look.heaters[i], look.heaters[i + 1]), 'heater on the roof');
        shown++;
      }
      if (look.heaters.length < 8) dropped++;
    }
  }
  assert(shown > 100 && dropped > 0, `${shown} heaters, ${dropped} roofs lost some`);
  const ell = new Float32Array([0, 0, 20, 0, 20, 6, 6, 6, 6, 16, 0, 16, 0, 0]);
  assertEqual(roofLook({ id: 'w1', rings: [ell], kind: 'house', roof: 'gabled', roofColour: '', use: '' }, 7).deco, '', 'no ridge across an L');
});

test('classify: building look, height per type, colours', () => {
  const f = classify({ building: 'church', 'roof:colour': 'red', name: 'Agios Andreas', amenity: 'place_of_worship', religion: 'christian' }, 'way');
  assertEqual(f.kind, 'church');
  assertEqual(f.use, 'church');
  assertEqual(f.roofColour, parseColour('red'));
  assertEqual(f.name, 'Agios Andreas');
  assertEqual(classify({ building: 'yes', amenity: 'police' }, 'way').use, 'police');
  assertEqual(classify({ building: 'yes' }, 'way').kind, '');
  assertEqual(buildingHeight({ building: 'house' }), BUILDING_TYPE_HEIGHTS.house);
  assertEqual(buildingHeight({ building: 'apartments', 'building:levels': '2' }), 2 * TUNING.levelHeight);
  assertEqual(buildingHeight({ building: 'yes' }), TUNING.defaultBuildingHeight);
  assertEqual(parseColour('#ABC'), '#aabbcc');
  assertEqual(parseColour('Light Grey'), parseColour('lightgrey'));
  assertEqual(parseColour('mauve-ish'), '');
});

test('classify: power lines and their supports', () => {
  const line = classify({ power: 'line', voltage: '132000' }, 'way');
  assertEqual(line.group, 'line');
  assertEqual(line.cls, 'power');
  assertEqual(line.kind, 'line');
  assertEqual(line.voltage, 132000);
  assertEqual(classify({ power: 'minor_line' }, 'way').kind, 'minor_line');
  assertEqual(classify({ power: 'tower' }, 'node').cls, 'power_tower');
  assertEqual(classify({ power: 'pole' }, 'node').cls, 'power_pole');
  assertEqual(classify({ power: 'cable' }, 'way'), null, 'underground cables are not drawn');
});

test('power: two ways meeting at a pylon hang their cables from the same arm', async () => {
  const { powerArms } = await import('../src/render/power-render.js');
  const line = (id, pts) => ({ id, cls: 'power', kind: 'line', points: new Float32Array(pts) });
  // A line split at the pylon (100, 0), turning 90 degrees there; the second way is
  // drawn backwards (from its far end to the shared pylon).
  const a = line('w1', [0, 0, 100, 0]);
  const b = line('w2', [100, 100, 100, 0]);
  const arms = powerArms([a, b]);
  const A = arms.get(a), B = arms.get(b);
  // Same axis at the shared pylon: along the bisector's normal, +-(1, -1)/sqrt 2.
  const ax = A[3], ay = A[4], bx = B[3], by = B[4];
  assertClose(Math.abs(ax * bx + ay * by), 1, 1e-5, 'one arm for both ways');
  assertClose(Math.abs(ax), Math.SQRT1_2, 1e-5);
  assertClose(ax * ay, -0.5, 1e-5, 'perpendicular to the bisector of the turn');
  assertEqual(A[5] + B[5], 1, 'the pylon is drawn once');
  // Within a way the arm keeps its side from one support to the next.
  assert(A[0] * A[3] + A[1] * A[4] > 0 && B[0] * B[3] + B[1] * B[4] > 0, 'no crossed cables in a span');
  // Lone ends: perpendicular to their span.
  assertClose(Math.abs(A[1]), 1, 1e-5);
  assertEqual(A[2], 1);
});

test('power: every cable starts and ends on a cross-arm of a pylon', async () => {
  const { drawPower, POWER_STYLE } = await import('../src/render/power-render.js');
  const line = (id, kind, pts) => {
    const points = new Float32Array(pts);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]);
      minY = Math.min(minY, pts[i + 1]); maxY = Math.max(maxY, pts[i + 1]);
    }
    return { id, cls: 'power', kind, points, bbox: { minX, minY, maxX, maxY } };
  };
  // A high-voltage line split in two ways at a turn (the second drawn backwards), and a
  // pole line; the camera off to one side so the supports lean.
  const lines = [
    line('w1', 'line', [-150, 20, -40, 0, 60, 10]),
    line('w2', 'line', [90, 140, 60, 10]),
    line('w3', 'minor_line', [-80, -60, -30, -70, 20, -65]),
  ];
  // Records each stroke's path, tagged by the stroke colour.
  const strokes = [];
  let path = [];
  const ctx = {
    getTransform: () => ({ a: 4, b: 0 }),
    beginPath() { path = []; },
    moveTo(x, y) { path.push(['M', x, y]); },
    lineTo(x, y) { path.push(['L', x, y]); },
    quadraticCurveTo(cx, cy, x, y) { path.push(['Q', x, y]); },
    closePath() {}, fill() {},
    stroke() { strokes.push({ colour: this.strokeStyle, width: this.lineWidth, path }); },
  };
  const rect = { minX: -200, minY: -150, maxX: 200, maxY: 200 };
  drawPower(ctx, lines, rect, -100, 120);
  const armEnds = [];
  const cables = [];
  for (const s of strokes) {
    if (s.colour === POWER_STYLE.cable) {
      for (let i = 0; i + 1 < s.path.length; i += 2) cables.push([s.path[i], s.path[i + 1]]);
    } else if (s.colour === POWER_STYLE.steel || (s.colour === POWER_STYLE.steelDark && s.width < 0.3)) {
      // Cross-arms (pylon legs are steelDark too, but 0.35 m wide): ends and middle.
      for (let i = 0; i + 1 < s.path.length; i += 2) {
        const [, ax, ay] = s.path[i], [, bx, by] = s.path[i + 1];
        armEnds.push([ax, ay], [bx, by], [(ax + bx) / 2, (ay + by) / 2]);
      }
    }
  }
  assertEqual(cables.length, 3 * 3 + 2 * 2, 'cables: 3 high-voltage spans x 3, 2 pole spans x 2');
  const onArm = (x, y) => armEnds.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < 1e-3);
  for (const [[, x0, y0], [, x1, y1]] of cables) {
    assert(onArm(x0, y0), `cable start (${x0.toFixed(2)}, ${y0.toFixed(2)}) on an arm`);
    assert(onArm(x1, y1), `cable end (${x1.toFixed(2)}, ${y1.toFixed(2)}) on an arm`);
  }
});

test('washing lines: on a share of flat home roofs, inside the roof, away from the heaters', async () => {
  const { washingLayout, WASHING_STYLE } = await import('../src/render/washing-lines.js');
  assertEqual(washingLayout(building({ roof: 'gabled' }), { tiled: true, deco: 'ridge' }, 1), null, 'no lines on tiles');
  assertEqual(washingLayout(building({ kind: 'warehouse' }), { tiled: false, deco: '' }, 1), null, 'no lines on a warehouse');
  assertEqual(washingLayout(building({ use: 'school' }), { tiled: false, deco: '' }, 1), null, 'no lines on a school');
  let count = 0, checked = 0;
  for (let h = 0; h < 1000; h++) {
    const hash = (h * 2654435761) >>> 0;
    const look = { tiled: false, deco: h % 2 ? 'heaters' : '' };
    const w = washingLayout(building({ kind: 'house' }), look, hash);
    if (!w) continue;
    count++;
    const [, , , , hu, hv] = orientedFrame(rect);
    assert(w.lines.length === 6 || w.lines.length === 9, 'two or three lines');
    for (let i = 0; i < w.lines.length; i += 3) {
      assert(w.lines[i] >= -hu && w.lines[i + 1] <= hu && w.lines[i] < w.lines[i + 1], 'line within the roof length');
      assert(Math.abs(w.lines[i + 2]) <= hv, 'line within the roof width');
      // Heaters sit on the side given by bit 3 of the hash (roof-look.js): lines on the other.
      if (look.deco === 'heaters') assert(Math.sign(w.lines[i + 2]) === (((hash >>> 3) & 1) ? -1 : 1), 'away from the heaters');
    }
    assertEqual(w.clothes.length / 3, w.colours.length);
    for (let i = 0; i < w.clothes.length; i += 3) {
      assert(w.clothes[i] - w.clothes[i + 2] / 2 >= w.lines[0] - 1e-4 && w.clothes[i] + w.clothes[i + 2] / 2 <= w.lines[1] + 1e-4, 'cloth on its line');
    }
    checked += w.clothes.length / 3;
  }
  assertClose(count / 1000, WASHING_STYLE.share, 0.06);
  assert(checked > count * 4, 'lines carry clothes');
  // A courtyard block: a thin ring of roof around a big hole never gets lines in the hole.
  const sq = (r) => new Float32Array([-r, -r, r, -r, r, r, -r, r, -r, -r]);
  for (let h = 0; h < 300; h++) {
    const w = washingLayout({ id: 'c', rings: [sq(12), sq(9)], kind: 'apartments', use: '' }, { tiled: false, deco: '' }, (h * 2654435761) >>> 0);
    if (!w) continue;
    for (let i = 0; i < w.lines.length; i += 3) {
      for (const u of [w.lines[i], w.lines[i + 1]]) {
        const x = w.cx + w.ux * u - w.uy * w.lines[i + 2], y = w.cy + w.uy * u + w.ux * w.lines[i + 2];
        assert(Math.max(Math.abs(x), Math.abs(y)) > 9, 'line end outside the courtyard');
      }
    }
  }
  // Stable: the same building always gets the same washing.
  const a = washingLayout(building({ kind: 'house' }), { tiled: false, deco: '' }, 12345);
  const b = washingLayout(building({ kind: 'house' }), { tiled: false, deco: '' }, 12345);
  assertEqual(JSON.stringify(a && Array.from(a.clothes)), JSON.stringify(b && Array.from(b.clothes)));
});
