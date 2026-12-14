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
 * Small ground details baked into the ground tiles (drawn by ground.js, so they cost
 * nothing per frame): manholes, repaired patches and cracks on the asphalt of the
 * ground-level streets, and textures on grass, parks and sand (vector strokes drawn
 * once into small pattern canvases, anchored to the world so tiles join seamlessly).
 * Placement is seeded by each road's id: the same street always looks the same.
 */
import { idHash } from './buildings.js';

export const DETAIL_STYLE = {
  /** One manhole per this many meters of street, a patch or crack per patchEveryM. */
  manholeEveryM: 55,
  patchEveryM: 70,
  /** Streets narrower than this get no detail (lanes, paths). */
  minWidthM: 5,
  manholeR: 0.38,
  manholeRim: '#3a3a3e',
  manholeLid: '#5c5c61',
  manholeLine: 'rgba(30, 30, 33, 0.7)',
  patch: 'rgba(30, 30, 34, 0.16)',
  patchEdge: 'rgba(25, 25, 28, 0.25)',
  crack: 'rgba(28, 28, 30, 0.45)',
  /** Texture patterns: tile size in meters, drawn at this many px per meter. */
  patternM: 8,
  patternPxPerM: 16,
  grassTuft: 'rgba(55, 85, 38, 0.32)',
  grassLight: 'rgba(225, 240, 178, 0.32)',
  sandRipple: 'rgba(166, 132, 72, 0.3)',
  waterRipple: 'rgba(220, 247, 243, 0.38)',
  bayLine: 'rgba(235, 235, 228, 0.55)',
};

/** A small deterministic random sequence (no shared state). */
function seq(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296);
}

/**
 * Details along every visible drivable ground-level road.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} roads @param {any} rect
 */
export function drawRoadDetail(ctx, roads, rect, style = DETAIL_STYLE) {
  for (const r of roads) {
    if (!r.drivable || r.layer !== 0 || r.bridge || r.tunnel || r.width < style.minWidthM) continue;
    if (r.surface && r.surface !== 'asphalt') continue;
    const b = r.bbox;
    if (b.maxX + 5 < rect.minX || b.minX - 5 > rect.maxX || b.maxY + 5 < rect.minY || b.minY - 5 > rect.maxY) continue;
    const rnd = seq(idHash(r.id));
    let nextHole = rnd() * style.manholeEveryM;
    let nextPatch = rnd() * style.patchEveryM;
    const p = r.points;
    let walked = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const ux = dx / len, uy = dy / len;
      while (nextHole < walked + len) {
        const t = nextHole - walked;
        const side = (Math.floor(rnd() * 3) - 1) * r.width * 0.22;
        manhole(ctx, ax + ux * t - uy * side, ay + uy * t + ux * side, rnd() * Math.PI, style);
        nextHole += style.manholeEveryM * (0.7 + rnd() * 0.6);
      }
      while (nextPatch < walked + len) {
        const t = nextPatch - walked;
        const side = (rnd() - 0.5) * r.width * 0.5;
        const x = ax + ux * t - uy * side, y = ay + uy * t + ux * side;
        if (rnd() < 0.5) patch(ctx, x, y, Math.atan2(uy, ux), rnd, style);
        else crack(ctx, x, y, Math.atan2(uy, ux), rnd, style);
        nextPatch += style.patchEveryM * (0.6 + rnd() * 0.8);
      }
      walked += len;
    }
  }
}

function manhole(ctx, x, y, turn, style) {
  const R = style.manholeR;
  ctx.fillStyle = style.manholeRim;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.manholeLid;
  ctx.beginPath();
  ctx.arc(x, y, R * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = style.manholeLine;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  for (const k of [-0.35, 0, 0.35]) {
    const c = Math.cos(turn), s = Math.sin(turn);
    const half = Math.sqrt(1 - (k / 0.78) ** 2) * R * 0.7;
    ctx.moveTo(x + c * k * R - s * half, y + s * k * R + c * half);
    ctx.lineTo(x + c * k * R + s * half, y + s * k * R - c * half);
  }
  ctx.stroke();
}

function patch(ctx, x, y, angle, rnd, style) {
  const L = 1.2 + rnd() * 2.2, W = 0.8 + rnd() * 1.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + (rnd() - 0.5) * 0.3);
  ctx.fillStyle = style.patch;
  ctx.fillRect(-L / 2, -W / 2, L, W);
  ctx.strokeStyle = style.patchEdge;
  ctx.lineWidth = 0.06;
  ctx.strokeRect(-L / 2, -W / 2, L, W);
  ctx.restore();
}

function crack(ctx, x, y, angle, rnd, style) {
  ctx.strokeStyle = style.crack;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  let a = angle + (rnd() - 0.5) * 1.6;
  ctx.moveTo(x, y);
  for (let k = 0; k < 5; k++) {
    a += (rnd() - 0.5) * 1.2;
    x += Math.cos(a) * (0.3 + rnd() * 0.5);
    y += Math.sin(a) * (0.3 + rnd() * 0.5);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * White lines of the car park bays (world/scenery.js): the two long sides of each bay.
 * @param {CanvasRenderingContext2D} ctx @param {{ x: number, y: number, angle: number }[]} bays
 * @param {any} rect @param {number} bayW @param {number} bayD
 */
export function drawBays(ctx, bays, rect, bayW, bayD, style = DETAIL_STYLE) {
  ctx.strokeStyle = style.bayLine;
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  for (const b of bays) {
    if (b.x < rect.minX - 4 || b.x > rect.maxX + 4 || b.y < rect.minY - 4 || b.y > rect.maxY + 4) continue;
    // angle: along the bay's depth (the car's length).
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    for (let side = -1; side <= 1; side += 2) {
      const ox = -s * side * bayW / 2, oy = c * side * bayW / 2;
      ctx.moveTo(b.x + ox - c * bayD / 2, b.y + oy - s * bayD / 2);
      ctx.lineTo(b.x + ox + c * bayD / 2, b.y + oy + s * bayD / 2);
    }
  }
  ctx.stroke();
}

/** Pattern canvases per area class, made on first use (null where unsupported). */
const patterns = new Map();

function makePattern(ctx, cls, style) {
  if (typeof document === 'undefined' || typeof DOMMatrix === 'undefined') return null;
  const px = style.patternM * style.patternPxPerM;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.scale(style.patternPxPerM, style.patternPxPerM);
  const rnd = seq(idHash(cls));
  const M = style.patternM;
  if (cls === 'water') {
    g.strokeStyle = style.waterRipple;
    g.lineWidth = 0.09;
    g.lineCap = 'round';
    for (let k = 0; k < 12; k++) {
      const x = rnd() * M, y = rnd() * M;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 0.5, y - 0.16, x + 1, y);
      g.stroke();
    }
  } else if (cls === 'sand') {
    g.strokeStyle = style.sandRipple;
    g.lineWidth = 0.07;
    for (let k = 0; k < 7; k++) {
      const y = (k + rnd() * 0.5) * (M / 7);
      g.beginPath();
      g.moveTo(-1, y);
      for (let x = 0; x <= M + 1; x += 0.5) g.lineTo(x, y + Math.sin((x / M) * Math.PI * 4 + k) * 0.18);
      g.stroke();
    }
  } else {
    // Grass: short tufts in two tones.
    g.lineWidth = 0.06;
    g.lineCap = 'round';
    for (const tone of [style.grassTuft, style.grassLight]) {
      g.strokeStyle = tone;
      g.beginPath();
      for (let k = 0; k < 70; k++) {
        const x = rnd() * M, y = rnd() * M;
        for (const lean of [-0.25, 0.05, 0.3]) {
          g.moveTo(x, y);
          g.lineTo(x + lean * 0.35, y - 0.3 - rnd() * 0.15);
        }
      }
      g.stroke();
    }
  }
  const pattern = ctx.createPattern(c, 'repeat');
  if (!pattern) return null;
  pattern.setTransform(new DOMMatrix().scale(1 / style.patternPxPerM));
  return pattern;
}

/** Area classes that get a texture. */
const TEXTURED = { grass: 'grass', park: 'grass', sand: 'sand', water: 'water' };

/**
 * The texture of an area class over its path (after its flat fill).
 * @param {CanvasRenderingContext2D} ctx @param {string} cls @param {Path2D} path
 */
export function drawAreaTexture(ctx, cls, path, style = DETAIL_STYLE) {
  const kind = TEXTURED[cls];
  if (!kind) return;
  if (!patterns.has(kind)) patterns.set(kind, makePattern(ctx, kind, style));
  const pattern = patterns.get(kind);
  if (!pattern) return;
  ctx.fillStyle = pattern;
  ctx.fill(path, 'evenodd');
}
