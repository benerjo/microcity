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
 * Fake-3D buildings, drawn above vehicles. A perspective camera at `cameraHeight` meters
 * above the screen center sees a roof at height h scaled about the camera point by
 * k = H / (H - h): roofs lean away from the center of the screen, GTA style. Walls are
 * the quads between the footprint and the roof, shaded by their orientation to the light.
 *
 * Draw order: every wall of every visible building first, farthest building from the
 * camera first (a nearer building's walls hide a farther one's), then the roofs from the
 * lowest to the tallest. A wall facing the camera only covers its own footprint, so the
 * roof of a lower neighbour that leans over it must hide it: drawing a building's walls
 * and roof together (by height) let a tall building's wall paint over the next
 * building's roof.
 * Walls facing away from the camera are hidden by the building itself: they are skipped
 * (in one path, a back wall overlapping a front wall with the opposite winding cut a
 * hole in it).
 * Must be called with the camera transform applied (units = meters).
 */

import { roofLook, drawRoofDetail } from './roof-look.js';
import { washingLayout, drawWashing } from './washing-lines.js';
import { drawRoofMark } from './landmarks-render.js';

export const BUILDING_STYLE = {
  /** Height of the virtual camera above the ground, meters. Lower = stronger effect. */
  cameraHeight: 180,
  /**
   * Drawn height = heightCap * tanh(h / heightCap): low buildings keep their height,
   * towers approach the cap instead of leaning over half the screen (a 170 m tower drawn
   * at 170 m under a 180 m camera had a roof 2.5x its footprint covering the street).
   */
  heightCap: 45,
  /** Direction the light comes from (unit vector, world axes: x east, y south). */
  light: { x: -0.6, y: -0.8 },
  roofs: ['#dfd0b1', '#d4c3a3', '#ead9b8', '#d0c3ac', '#e1caa0', '#d9ccb3', '#e6d5b5', '#c9bda6'],
  roofEdge: 'rgba(40, 34, 28, 0.55)',
  /** Wall color = roof color darkened by this factor, then lit 0..1 by orientation. */
  wallDark: 0.45,
  wallLight: 0.8,
  /** Number of wall shade buckets (walls are batched per bucket). */
  shades: 4,
  /** Shadow of the bridges on the ground (ground.js). */
  shadow: 'rgba(30, 28, 26, 0.32)',
};

/**
 * Perspective factor for a point at height h (softly capped, see heightCap).
 * @param {number} h meters @returns {number}
 */
export function roofScale(h, style = BUILDING_STYLE) {
  const drawn = style.heightCap * Math.tanh(Math.max(h, 0) / style.heightCap);
  return style.cameraHeight / (style.cameraHeight - drawn);
}

/** Small stable hash of a feature id, for per-building color variety. */
export function idHash(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Signed area of a closed flat ring (> 0 = clockwise on screen, y down). */
export function ringArea(ring) {
  let a = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) a += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
  return a / 2;
}

function shadeColors(hex, style) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const out = [];
  for (let i = 0; i < style.shades; i++) {
    const t = style.wallDark + ((style.wallLight - style.wallDark) * i) / (style.shades - 1);
    out.push(`rgb(${Math.round(r * t)}, ${Math.round(g * t)}, ${Math.round(b * t)})`);
  }
  return out;
}

/** @type {WeakMap<object, { roof: string, walls: string[], signs: number[], look: any, hash: number, washing: any }>} */
const meta = new WeakMap();
const palette = new Map();

/** Walls from the tagged `building:colour`, else from the roof colour (render/roof-look.js). */
function metaOf(f, style) {
  let m = meta.get(f);
  if (!m) {
    const hash = idHash(f.id);
    const look = roofLook(f, hash);
    const wall = f.wallColour || (f.roofColour || look.tiled ? style.roofs[hash % style.roofs.length] : look.colour);
    if (!palette.has(wall)) palette.set(wall, shadeColors(wall, style));
    m = { roof: look.colour, walls: palette.get(wall), signs: f.rings.map((r) => Math.sign(ringArea(r)) || 1), look, hash, washing: washingLayout(f, look, hash) };
    meta.set(f, m);
  }
  return m;
}

/** Buildings sorted by height (low first: tall roofs cover low ones), cached per list. */
let sortedFor = null;
let sorted = [];
function byHeight(list) {
  if (list !== sortedFor) {
    sortedFor = list;
    sorted = list.filter((f) => (f.layer || 0) >= 0).sort((a, b) => a.height - b.height);
  }
  return sorted;
}

/** Visible buildings of the current frame, and their wall drawing order (reused). */
const visible = [];
let wallOrder = new Uint32Array(256);
let wallDist = new Float64Array(256);

/** Distance from the camera point to a footprint's bounding box (0 inside). */
function bboxDistance(b, x, y) {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dy = Math.max(b.minY - y, 0, y - b.maxY);
  return Math.hypot(dx, dy);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {any[]} buildings world.list('buildings')
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
 * @param {number} camX @param {number} camY perspective center (screen center in world)
 * @param {boolean} [roofDetail] ridges, domes and solar heaters (render/roof-look.js)
 * @param {boolean} [washing] washing lines on flat roofs (render/washing-lines.js)
 * @param {typeof BUILDING_STYLE} [style]
 * @param {Map<any, { kind: string, x: number, y: number }> | null} [marks] interactive place roof badges
 * @returns {number} buildings drawn
 */
export function drawBuildings(ctx, buildings, rect, camX, camY, roofDetail = true, washing = true, style = BUILDING_STYLE, marks = null) {
  const lx = style.light.x, ly = style.light.y;
  const shades = style.shades;
  visible.length = 0;
  for (const f of byHeight(buildings)) {
    const b = f.bbox;
    const k = roofScale(f.height, style);
    // Roof bbox: footprint bbox scaled about the camera point.
    const rx0 = camX + (b.minX - camX) * k, rx1 = camX + (b.maxX - camX) * k;
    const ry0 = camY + (b.minY - camY) * k, ry1 = camY + (b.maxY - camY) * k;
    if (Math.max(b.maxX, rx1) < rect.minX || Math.min(b.minX, rx0) > rect.maxX ||
        Math.max(b.maxY, ry1) < rect.minY || Math.min(b.minY, ry0) > rect.maxY) continue;
    visible.push(f);
  }

  // Walls of every visible building, farthest first, one small path per building and
  // shade (a single huge path per color was measured 5-8x slower: big paths fall off the
  // fast raster path).
  if (wallOrder.length < visible.length) {
    wallOrder = new Uint32Array(visible.length * 2);
    wallDist = new Float64Array(visible.length * 2);
  }
  for (let i = 0; i < visible.length; i++) {
    wallOrder[i] = i;
    wallDist[i] = bboxDistance(visible[i].bbox, camX, camY);
  }
  // Farthest first. An insertion sort in place: a typed array sorted with a comparator
  // copied its numbers to the heap every frame.
  for (let i = 1; i < visible.length; i++) {
    const o = wallOrder[i], d = wallDist[o];
    let j = i - 1;
    while (j >= 0 && wallDist[wallOrder[j]] < d) { wallOrder[j + 1] = wallOrder[j]; j--; }
    wallOrder[j + 1] = o;
  }
  for (let w = 0; w < visible.length; w++) {
    const f = visible[wallOrder[w]];
    const m = metaOf(f, style);
    const k = roofScale(f.height, style);
    const ox = camX * (1 - k), oy = camY * (1 - k); // roof point = p * k + o
    for (let s = 0; s < shades; s++) {
      let any = false;
      ctx.beginPath();
      for (let r = 0; r < f.rings.length; r++) {
        const ring = f.rings[r];
        // Outward normal of the solid: away from the outer ring, into each hole.
        const sign = r === 0 ? m.signs[r] : -m.signs[r];
        for (let i = 0; i + 3 < ring.length; i += 2) {
          const ax = ring[i], ay = ring[i + 1], bx = ring[i + 2], by = ring[i + 3];
          const ex = bx - ax, ey = by - ay;
          // Back face: the camera is on the inner side of this wall.
          if (((camX - ax) * ey - (camY - ay) * ex) * sign <= 0) continue;
          const len = Math.hypot(ex, ey);
          if (len < 1e-6) continue;
          // Outward normal for a clockwise ring (y down) is (ey, -ex) / len.
          const lit = ((ey * lx - ex * ly) * sign) / len; // 1 = facing the light
          const bucket = Math.min(shades - 1, Math.max(0, Math.floor(((lit + 1) / 2) * shades)));
          if (bucket !== s) continue;
          any = true;
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.lineTo(bx * k + ox, by * k + oy);
          ctx.lineTo(ax * k + ox, ay * k + oy);
          ctx.closePath();
        }
      }
      if (any) {
        ctx.fillStyle = m.walls[s];
        ctx.fill();
      }
    }
  }

  // Roofs, lowest first: a tall roof leaning over a low one covers it.
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.3;
  ctx.strokeStyle = style.roofEdge;
  for (const f of visible) {
    const m = metaOf(f, style);
    const k = roofScale(f.height, style);
    const ox = camX * (1 - k), oy = camY * (1 - k);
    ctx.beginPath();
    for (const ring of f.rings) {
      ctx.moveTo(ring[0] * k + ox, ring[1] * k + oy);
      for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i] * k + ox, ring[i + 1] * k + oy);
      ctx.closePath();
    }
    ctx.fillStyle = m.roof;
    ctx.fill('evenodd');
    ctx.stroke();
    if (roofDetail && m.look.deco) {
      drawRoofDetail(ctx, m.look, m.hash, k, ox, oy, style.light);
      ctx.lineWidth = 0.3;
      ctx.strokeStyle = style.roofEdge;
    }
    if (washing && m.washing) {
      drawWashing(ctx, m.washing, k, ox, oy, style.light);
      ctx.lineWidth = 0.3;
      ctx.strokeStyle = style.roofEdge;
    }
    if (marks?.has(f)) {
      ctx.beginPath();
      for (const ring of f.rings) {
        ctx.moveTo(ring[0] * k + ox, ring[1] * k + oy);
        for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i] * k + ox, ring[i + 1] * k + oy);
        ctx.closePath();
      }
      drawRoofMark(ctx, marks.get(f), k, ox, oy);
    }
  }
  return visible.length;
}
