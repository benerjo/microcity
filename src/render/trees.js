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
 * Trees seen from above. The shadows lie on the ground (drawn into the cached ground
 * tiles); the crowns stand above the cars (drawn every frame after the vehicles, before
 * the buildings), so a car passes under a tree instead of over it.
 *
 * A broadleaved crown = five lobes around a center disc (an irregular, leafy outline);
 * a conifer (`leaf_type=needleleaved`, pines, cypresses) a smaller, darker star; a palm
 * (`leaf_type=palm`, Arecaceae...) eight long fronds around a trunk. Each has a darker
 * rim, one of two greens and a highlight towards the light; size, green and angle come
 * from the tree's id. Crowns sway a little in the wind (each at its own phase); the
 * shadows in the ground tiles stay still. The tree list is rebuilt only when the world's
 * point list changes; each pass is one path, without allocations per frame.
 */
import { idHash } from './buildings.js';

/** Crown radius range (meters), colors, shadow offset (same light as the buildings). */
export const TREE = {
  radius: [2.2, 3.1],
  greens: ['#3f7a37', '#4f8a3c'],
  dark: 'rgba(30, 62, 30, 0.9)',
  light: 'rgba(140, 190, 100, 0.45)',
  shadow: 'rgba(0, 0, 0, 0.22)',
  shadowOffset: { x: 0.9, y: 1.1 },
  conifer: { scale: 0.75, greens: ['#2f5e34', '#3a6b3a'] },
  palm: { scale: 1.15, greens: ['#5f9a3e', '#6ea845'], trunk: '#7a6248' },
  /** Sway: crown offset as a share of its radius, and the wind's frequency (rad/s). */
  sway: 0.05,
  swayHz: 1.4,
};

const KINDS = { '': 0, conifer: 1, palm: 2 };
/** Greens per kind index. */
const GREENS = [TREE.greens, TREE.conifer.greens, TREE.palm.greens];

/** Per tree: x, y, radius, green index, lobe angle, kind (0 broadleaved, 1 conifer, 2 palm). */
const STRIDE = 6;
/** Wind time (s) of the current crown pass; 0 for the still shadows. */
let windT = 0;
let cachedFrom = null;
let data = new Float32Array(0);
let count = 0;
/** Indices of the trees in view this frame (reused). */
let visible = new Int32Array(0);

/** The trees of the world's point list (rebuilt when the list changes). */
function treesOf(points) {
  if (points === cachedFrom) return;
  cachedFrom = points;
  let n = 0;
  for (const f of points) if (f.cls === 'tree') n++;
  if (data.length < n * STRIDE) {
    data = new Float32Array(n * STRIDE);
    visible = new Int32Array(n);
  }
  count = 0;
  for (const f of points) {
    if (f.cls !== 'tree') continue;
    const h = idHash(f.id);
    const o = count++ * STRIDE;
    data[o] = f.x;
    data[o + 1] = f.y;
    data[o + 2] = TREE.radius[0] + ((h % 97) / 96) * (TREE.radius[1] - TREE.radius[0]);
    data[o + 3] = (h >>> 7) % TREE.greens.length; // unsigned: a negative index matched no green pass
    data[o + 4] = ((h >> 9) % 360) * (Math.PI / 180);
    const kind = KINDS[f.kind || ''] || 0;
    data[o + 5] = kind;
    if (kind === 1) data[o + 2] *= TREE.conifer.scale;
    if (kind === 2) data[o + 2] *= TREE.palm.scale;
  }
}

/** Trees within the rect (indices into `visible`); returns how many. */
function cull(rect) {
  const pad = TREE.radius[1] + 2;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const x = data[i * STRIDE], y = data[i * STRIDE + 1];
    if (x >= rect.minX - pad && x <= rect.maxX + pad && y >= rect.minY - pad && y <= rect.maxY + pad) visible[n++] = i;
  }
  return n;
}

/** Add the outline of tree i (its kind's shape) to the current path. */
function lobes(ctx, i, scale, dx, dy) {
  const o = i * STRIDE;
  const turn = data[o + 4];
  let x = data[o] + dx, y = data[o + 1] + dy;
  const rr = data[o + 2] * scale;
  if (windT) {
    const s = Math.sin(windT * TREE.swayHz + turn * 3) * TREE.sway * data[o + 2];
    x += s; y += s * 0.4;
  }
  if (data[o + 5] === 2) return fronds(ctx, x, y, rr, turn);
  if (data[o + 5] === 1) return star(ctx, x, y, rr, turn);
  ctx.moveTo(x + rr * 0.62, y);
  ctx.arc(x, y, rr * 0.62, 0, Math.PI * 2);
  for (let k = 0; k < 5; k++) {
    const a = turn + (k * Math.PI * 2) / 5;
    const cx = x + Math.cos(a) * rr * 0.45;
    const cy = y + Math.sin(a) * rr * 0.45;
    ctx.moveTo(cx + rr * 0.5, cy);
    ctx.arc(cx, cy, rr * 0.5, 0, Math.PI * 2);
  }
}

/** Eight fronds (pointed leaves) around the trunk. */
function fronds(ctx, x, y, rr, turn) {
  for (let k = 0; k < 8; k++) {
    const a = turn + (k * Math.PI * 2) / 8;
    const c = Math.cos(a), s = Math.sin(a), w = rr * 0.2;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + c * rr * 0.5 - s * w, y + s * rr * 0.5 + c * w, x + c * rr, y + s * rr);
    ctx.quadraticCurveTo(x + c * rr * 0.5 + s * w, y + s * rr * 0.5 - c * w, x, y);
  }
}

/** A dense star of needles. */
function star(ctx, x, y, rr, turn) {
  const n = 10;
  ctx.moveTo(x + Math.cos(turn) * rr, y + Math.sin(turn) * rr);
  for (let k = 1; k <= n * 2; k++) {
    const a = turn + (k * Math.PI) / n, r = k % 2 ? rr * 0.72 : rr;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** kind: -1 every tree, else only that kind; green: -1 every green, else that index. */
function fillPass(ctx, n, style, scale, dx, dy, green = -1, kind = -1) {
  ctx.beginPath();
  for (let j = 0; j < n; j++) {
    const i = visible[j];
    if ((green < 0 || data[i * STRIDE + 3] === green) && (kind < 0 || data[i * STRIDE + 5] === kind)) lobes(ctx, i, scale, dx, dy);
  }
  ctx.fillStyle = style;
  ctx.fill('nonzero');
}

/**
 * Tree shadows on the ground (ground tiles).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} points world points @param {any} rect
 * @returns {number} trees drawn
 */
export function drawTreeShadows(ctx, points, rect) {
  windT = 0;
  treesOf(points);
  const n = cull(rect);
  if (n) fillPass(ctx, n, TREE.shadow, 1, TREE.shadowOffset.x, TREE.shadowOffset.y);
  return n;
}

/**
 * Tree crowns, above the cars (every frame).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} points world points @param {any} rect
 * @param {number} [time] seconds: the wind (0 = still)
 * @returns {number} trees drawn
 */
export function drawTreeCrowns(ctx, points, rect, time = 0) {
  treesOf(points);
  const n = cull(rect);
  if (!n) return 0;
  windT = time;
  fillPass(ctx, n, TREE.dark, 1.06, 0, 0);
  for (let k = 0; k < 3; k++) {
    for (let g = 0; g < 2; g++) fillPass(ctx, n, GREENS[k][g], 0.96, 0, 0, g, k);
  }
  fillPass(ctx, n, TREE.light, 0.5, -0.35, -0.45);
  // Palm trunks show at the center of the fronds.
  ctx.fillStyle = TREE.palm.trunk;
  ctx.beginPath();
  for (let j = 0; j < n; j++) {
    const o = visible[j] * STRIDE;
    if (data[o + 5] !== 2) continue;
    ctx.moveTo(data[o] + 0.3, data[o + 1]);
    ctx.arc(data[o], data[o + 1], 0.3, 0, Math.PI * 2);
  }
  ctx.fill();
  windT = 0;
  return n;
}
