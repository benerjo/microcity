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
/**
 * Washing lines on the flat roofs of Cyprus homes. OSM maps none of them, so a placement
 * rule decides: a share of the flat residential roofs (the same roofs that carry the solar
 * water heaters, render/roof-look.js) get two or three parallel lines strung between two
 * T-shaped posts, on the half of the roof away from the heaters, with clothes and sheets
 * pegged along them. The layout is computed once per building (cached with its look by
 * render/buildings.js) in the roof's own frame (u along the longest wall, v across); it is
 * drawn on the roof at its height, one transform per building. Lines that would leave the
 * roof (concave footprints, courtyards) drop the whole building.
 */

import { orientedFrame, RESIDENTIAL } from './roof-look.js';

export const WASHING_STYLE = {
  /** Share of flat residential roofs with washing lines. */
  share: 0.4,
  /** Roof size needed (m): along the lines, and across them (with heaters: both fit). */
  minLength: 4,
  minWidth: 4,
  minWidthWithHeaters: 6,
  /** Footprints (m²) that get lines: sheds and big blocks stay plain. */
  minArea: 40,
  maxArea: 1500,
  /** Lines: 2 or 3, this far apart (m), at most this long, kept this far from the parapet. */
  spacing: 0.55,
  maxLineM: 6.5,
  edgeM: 0.8,
  /** Clothes along a line: a slot every slotM, taken with this chance; sheets are wider. */
  slotM: 0.75,
  taken: 0.72,
  sheetChance: 0.18,
  clothWidth: [0.3, 0.6],
  sheetWidth: [1.1, 1.6],
  /** Cloth seen from above: its thickness across the line (m). */
  depth: 0.2,
  /** Shadow of the hanging clothes on the roof, away from the light (m). */
  shadowM: 0.45,
  shadow: 'rgba(30, 26, 22, 0.22)',
  post: '#6c6760',
  line: 'rgba(70, 66, 60, 0.85)',
  clothes: ['#f2f0ea', '#e9e6de', '#3f6fb5', '#c4413b', '#e8c547', '#6aa36f', '#d987a8', '#2f3440', '#8fb7d9', '#f0a35e'],
  sheets: ['#f4f2ec', '#e8eef4', '#f3e7da', '#dfe9df'],
};

/** Small deterministic generator from a building hash (no global rng: render only). */
function seeded(h) {
  let s = (h ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * The washing lines of a building, or null.
 * @param {any} f building feature ({ rings, kind, use })
 * @param {{ tiled: boolean, deco: string }} look its roof look (roof-look.js)
 * @param {number} h stable hash of its id
 * @returns {null | { cx: number, cy: number, ux: number, uy: number,
 *   lines: Float32Array, clothes: Float32Array, colours: string[] }}
 *   lines: [u0, u1, v] per line; clothes: [u, v, width] per item (colours[i] for item i)
 */
export function washingLayout(f, look, h, style = WASHING_STYLE) {
  if (look.tiled || f.use || !RESIDENTIAL.has(f.kind || '') || f.kind === 'ruins') return null;
  if (look.deco && look.deco !== 'heaters') return null;
  const rand = seeded(h);
  if (rand() >= style.share) return null;
  const ring = f.rings[0];
  const area = Math.abs(ringArea(ring));
  if (area < style.minArea || area > style.maxArea) return null;
  const [cx, cy, ux, uy, hu, hv] = orientedFrame(ring);
  const heaters = look.deco === 'heaters';
  if (2 * hv < (heaters ? style.minWidthWithHeaters : style.minWidth)) return null;
  const room = 2 * hu - 2 * style.edgeM;
  if (room < style.minLength) return null;
  const length = Math.min(style.maxLineM, room) * (0.75 + 0.25 * rand());
  const n = 2 + (rand() < 0.5 ? 1 : 0);
  // Away from the heaters (their side: roof-look.js drawRoofDetail), else either side.
  const side = heaters ? (((h >>> 3) & 1) ? -1 : 1) : (rand() < 0.5 ? -1 : 1);
  const vFar = side * (hv - style.edgeM);
  const uMid = (rand() - 0.5) * Math.max(0, room - length);
  const lines = new Float32Array(n * 3);
  const items = [];
  const colours = [];
  for (let i = 0; i < n; i++) {
    const v = vFar - side * i * style.spacing;
    const u0 = uMid - length / 2, u1 = uMid + length / 2;
    lines.set([u0, u1, v], i * 3);
    let u = u0 + 0.15;
    while (u < u1 - 0.3) {
      const sheet = rand() < style.sheetChance;
      const [w0, w1] = sheet ? style.sheetWidth : style.clothWidth;
      const w = Math.min(w0 + (w1 - w0) * rand(), u1 - 0.15 - u);
      if (rand() < style.taken && w > 0.2) {
        items.push(u + w / 2, v, w);
        const list = sheet ? style.sheets : style.clothes;
        colours.push(list[Math.floor(rand() * list.length)]);
      }
      u += Math.max(w, style.slotM * (0.6 + 0.6 * rand())) + 0.08;
    }
  }
  // Concave roofs and courtyards: every line (ends, middle, posts) must be on the roof.
  for (let i = 0; i < lines.length; i += 3) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const u = lines[i] + (lines[i + 1] - lines[i]) * t;
      for (const dv of [-0.3, 0.3]) {
        const v = lines[i + 2] + dv;
        if (!onRoof(f.rings, cx + ux * u - uy * v, cy + uy * u + ux * v)) return null;
      }
    }
  }
  return { cx, cy, ux, uy, lines, clothes: new Float32Array(items), colours };
}

/** Inside the outer ring and outside every hole (even-odd over all rings). */
function onRoof(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0; i + 3 < ring.length; i += 2) {
      const ax = ring[i], ay = ring[i + 1], bx = ring[i + 2], by = ring[i + 3];
      if ((ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
    }
  }
  return inside;
}

function ringArea(ring) {
  let a = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) a += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
  return a / 2;
}

/**
 * Draws one building's washing on its roof (roof point = p * k + (ox, oy)).
 * @param {CanvasRenderingContext2D} ctx @param {NonNullable<ReturnType<typeof washingLayout>>} w
 * @param {number} k @param {number} ox @param {number} oy
 * @param {{ x: number, y: number }} light unit vector the light comes from
 */
export function drawWashing(ctx, w, k, ox, oy, light, style = WASHING_STYLE) {
  const { ux, uy } = w;
  ctx.save();
  // Local frame: x along the lines, y across, meters, on the roof plane.
  ctx.transform(ux * k, uy * k, -uy * k, ux * k, w.cx * k + ox, w.cy * k + oy);
  // Shadow direction in the local frame (away from the light).
  const su = -(light.x * ux + light.y * uy) * style.shadowM;
  const sv = -(-light.x * uy + light.y * ux) * style.shadowM;
  const c = w.clothes, d = style.depth;
  ctx.fillStyle = style.shadow;
  ctx.beginPath();
  for (let i = 0; i < c.length; i += 3) ctx.rect(c[i] - c[i + 2] / 2 + su, c[i + 1] - d / 2 + sv, c[i + 2], d * 1.4);
  ctx.fill();
  // Posts: a bar across the lines at each end.
  const L = w.lines;
  let v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < L.length; i += 3) { v0 = Math.min(v0, L[i + 2]); v1 = Math.max(v1, L[i + 2]); }
  ctx.strokeStyle = style.post;
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.moveTo(L[0], v0 - 0.2); ctx.lineTo(L[0], v1 + 0.2);
  ctx.moveTo(L[1], v0 - 0.2); ctx.lineTo(L[1], v1 + 0.2);
  ctx.stroke();
  ctx.strokeStyle = style.line;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (let i = 0; i < L.length; i += 3) { ctx.moveTo(L[i], L[i + 2]); ctx.lineTo(L[i + 1], L[i + 2]); }
  ctx.stroke();
  for (let i = 0, j = 0; i < c.length; i += 3, j++) {
    ctx.fillStyle = w.colours[j];
    ctx.fillRect(c[i] - c[i + 2] / 2, c[i + 1] - d / 2, c[i + 2], d);
  }
  ctx.restore();
}
