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
 * Street props drawn as vector shapes, seen from above (world/props.js):
 * - benches in a few models chosen from the OSM tags and the id: wooden slats on a frame
 *   (with or without backrest and armrests), a metal mesh seat, a stone or concrete block;
 * - waste baskets: a round bin with its opening, a square bin, or a small bin on a post;
 *   on its side once knocked over;
 * - bollards: a metal post with a light cap, a wider concrete one, or a striped one;
 *   lying on the ground once broken off;
 * - parked cars (world/scenery.js), drawn like the traffic (sprites.js);
 * - café tables and chairs (terraces-render.js; the umbrellas are drawn above the cars);
 * - fishing boats pulled up on the beaches (boats-render.js);
 * - market stalls: crates of produce on a trestle under a striped awning (sagging once
 *   knocked over).
 * The OSM `colour` paints them when it is set, else the material. A thrown prop grows
 * with its height and casts a shadow. Called with the camera transform applied (meters).
 */

import { drawVehicle } from './sprites.js';
import { drawTerraceProp } from './terraces-render.js';
import { drawBoat } from './boats-render.js';

export const PROP_STYLE = {
  /** Colours for OSM colour names. */
  names: {
    brown: '#7a5232', wood: '#94663d', green: '#3f6b3a', darkgreen: '#2d4f2a', red: '#a63a2e',
    blue: '#2f5d8a', white: '#e8e4da', black: '#2a2a2a', grey: '#8a8a86', gray: '#8a8a86',
    silver: '#b8b8b4', yellow: '#d8b13a', orange: '#d27a2c', beige: '#cdbb94', pink: '#c77d93',
    purple: '#6f4a86', turquoise: '#3a9a96',
  },
  /** Seat colour by material when there is no colour tag. */
  materials: {
    wood: '#94663d', metal: '#4d5a52', steel: '#5b6064', stone: '#b3ab9c', concrete: '#a9a59c',
    plastic: '#3f6b8a', granite: '#9a948c', marble: '#ddd8cc',
  },
  /** Default wood tones (by bench id). */
  woods: ['#94663d', '#7a5232', '#a5754a', '#86603e'],
  frame: '#2f2f2f',
  shadow: 'rgba(20, 18, 16, 0.28)',
  /** Drawn size grows by this per meter of height. */
  growPerM: 0.12,
  bins: ['#3f5a46', '#4a4f55', '#5c6b3a', '#2f4f6f'],
  binInside: '#1c1c1c',
  bollards: ['#a7adb1', '#8b9196', '#b8a98a'],
  bollardEdge: '#1e1f21',
  /** Bollards are drawn this much larger than their collision box (readable at speed). */
  bollardDrawScale: 1.5,
  bollardConcrete: '#b9b4a8',
  bollardCap: 'rgba(255, 255, 255, 0.6)',
  stripe: '#e8c23a',
};

/** A CSS colour for an OSM colour tag ('' if unknown). */
export function propColour(tag, style = PROP_STYLE) {
  const t = (tag || '').trim().toLowerCase().split(/[;,]/)[0].trim();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(t)) return t;
  return style.names[t.replace(/[\s_-]/g, '')] || '';
}

/** Look of a prop: model and colours, cached on it. */
function lookOf(b, style) {
  if (b.look) return b.look;
  if (b.cls === 'bin') return (b.look = binLook(b, style));
  if (b.cls === 'bollard') return (b.look = bollardLook(b, style));
  const f = b.feature;
  const material = (f.material || '').toLowerCase();
  const block = /stone|concrete|granite|marble/.test(material);
  const metal = /metal|steel|iron/.test(material);
  const seat = propColour(f.colour, style) || style.materials[material] || style.woods[b.variant % style.woods.length];
  const backrest = f.backrest === 'no' ? false : f.backrest === 'yes' ? true : !block && b.variant % 4 !== 0;
  const armrest = f.armrest === 'yes' || (f.armrest !== 'no' && backrest && b.variant % 3 === 0);
  b.look = { model: block ? 'block' : metal ? 'mesh' : 'slats', seat, backrest, armrest };
  return b.look;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {any[]} props @param {number} alpha interpolation
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {boolean} airborne draw only the flying ones (above cars), else the others
 */
export function drawProps(ctx, props, alpha, rect, airborne = false, style = PROP_STYLE) {
  for (const b of props) {
    // Street furniture (lamp posts included, standing or fallen): furniture-render.js.
    if (b.kind.fixed || b.kind.power || b.cls === 'lamp' || b.cls === 'signal' || (b.z > 0.4) !== airborne) continue;
    const x = b.prevX + (b.x - b.prevX) * alpha;
    const y = b.prevY + (b.y - b.prevY) * alpha;
    if (x < rect.minX - 3 || x > rect.maxX + 3 || y < rect.minY - 3 || y > rect.maxY + 3) continue;
    const z = b.prevZ + (b.z - b.prevZ) * alpha;
    const angle = b.prevAngle + (b.angle - b.prevAngle) * alpha;
    if (b.cls === 'parked') { drawParked(ctx, b, x, y, angle); continue; }
    if (b.cls === 'cafe_table' || b.cls === 'cafe_chair') { drawTerrace(ctx, b, x, y, z, angle, style); continue; }
    if (b.cls === 'stall') { drawStall(ctx, b, x, y, z, angle, style); continue; }
    if (b.cls === 'boat') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      drawBoat(ctx, b.feature);
      ctx.restore();
      continue;
    }
    const look = lookOf(b, style);
    // A knocked-over bin or bollard lies on its side: longer than it is wide.
    const lying = b.loose && b.cls !== 'bench';
    const L = lying ? look.lyingHalf : b.halfLength, W = b.halfWidth;
    if (z > 0.05) {
      ctx.fillStyle = style.shadow;
      ctx.save();
      ctx.translate(x + z * 0.35, y + z * 0.5);
      ctx.rotate(angle);
      ctx.fillRect(-L, -W, L * 2, W * 2);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const g = 1 + z * style.growPerM;
    if (g !== 1) ctx.scale(g, g);
    if (b.cls === 'bench') drawBench(ctx, look, L, W, style);
    else if (lying) drawLying(ctx, look, L, W);
    else if (b.cls === 'bin') drawBin(ctx, look, W, style);
    else drawBollard(ctx, look, W, style);
    ctx.restore();
  }
}

const PRODUCE = ['#d8432f', '#e9a22b', '#7cae3a', '#b74d8a', '#e8d24a', '#5f9a3a'];

/** A market stall seen from above: the awning covers most of it, crates show in front. */
function drawStall(ctx, b, x, y, z, angle, style) {
  const L = b.halfLength, W = b.halfWidth;
  ctx.save();
  ctx.translate(x + 0.5, y + 0.7);
  ctx.rotate(angle);
  ctx.fillStyle = style.shadow;
  ctx.fillRect(-L, -W, L * 2, W * 2);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = 1 + z * style.growPerM;
  if (g !== 1) ctx.scale(g, g);
  // Crates of produce along the front edge (local +y: the aisle).
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(-L, W * 0.2, L * 2, W * 0.8);
  const n = 4;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = PRODUCE[(b.variant + i * 3) % PRODUCE.length];
    ctx.fillRect(-L + 0.1 + (i * (L * 2 - 0.2)) / n, W * 0.32, (L * 2 - 0.2) / n - 0.12, W * 0.56);
  }
  // The awning: stripes of its colour and white, tilted down to the front; it sags once
  // the stall was knocked over.
  const front = b.loose ? W * 0.1 : W * 0.35;
  const colour = b.feature.awning || '#c8463c';
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#f2efe6' : colour;
    const x0 = -L + (i * L * 2) / stripes;
    if (b.loose) {
      ctx.beginPath();
      ctx.moveTo(x0, -W);
      ctx.lineTo(x0 + (L * 2) / stripes, -W);
      ctx.lineTo(x0 + (L * 2) / stripes + 0.25, front);
      ctx.lineTo(x0 + 0.25, front);
      ctx.fill();
    } else ctx.fillRect(x0, -W, (L * 2) / stripes + 0.01, W + front);
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-L, -W, L * 2, W + front);
  ctx.restore();
}

/** A café table or chair, with its shadow while it flies. */
function drawTerrace(ctx, b, x, y, z, angle, style) {
  ctx.save();
  if (z > 0.05) {
    ctx.fillStyle = style.shadow;
    ctx.beginPath();
    ctx.arc(x + z * 0.35, y + z * 0.5, b.halfLength, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = 1 + z * style.growPerM;
  if (g !== 1) ctx.scale(g, g);
  drawTerraceProp(ctx, b);
  ctx.restore();
}

const parkedPose = { x: 0, y: 0, angle: 0 };

/** A parked car (world/scenery.js) as the traffic's cars are drawn. */
function drawParked(ctx, b, x, y, angle) {
  if (!b.look) {
    const f = b.feature;
    b.look = { type: f.type, color: f.color, tuning: { length: b.halfLength * 2, width: b.halfWidth * 2 } };
  }
  parkedPose.x = x; parkedPose.y = y; parkedPose.angle = angle;
  drawVehicle(ctx, parkedPose, b.look);
}

/** One bench in its own frame: long axis x, front (where people sit facing) +y. */
function drawBench(ctx, look, L, W, style) {
  const seat = look.seat;
  if (look.model === 'block') {
    ctx.fillStyle = seat;
    ctx.fillRect(-L, -W, L * 2, W * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = 0.05;
    ctx.strokeRect(-L, -W, L * 2, W * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(-L, -W, L * 2, W * 0.5);
    return;
  }
  // Frame: two or three legs across the seat.
  ctx.fillStyle = style.frame;
  const legs = L > 0.9 ? [-L + 0.08, 0, L - 0.16] : [-L + 0.08, L - 0.16];
  for (const lx of legs) ctx.fillRect(lx, -W, 0.08, W * 2);
  // Seat: slats (wood) or a mesh panel (metal).
  ctx.fillStyle = seat;
  const back = look.backrest ? 0.16 : 0;
  const top = -W + back;
  if (look.model === 'mesh') {
    ctx.fillRect(-L, top, L * 2, W * 2 - back);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (let gx = -L + 0.12; gx < L; gx += 0.12) { ctx.moveTo(gx, top); ctx.lineTo(gx, W); }
    ctx.stroke();
  } else {
    const n = 3;
    const h = (W * 2 - back) / n;
    for (let i = 0; i < n; i++) ctx.fillRect(-L, top + i * h + 0.015, L * 2, h - 0.03);
  }
  // Backrest: a darker rail along the back.
  if (look.backrest) {
    ctx.fillStyle = seat;
    ctx.fillRect(-L, -W, L * 2, back - 0.02);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(-L, -W, L * 2, back - 0.02);
  }
  if (look.armrest) {
    ctx.fillStyle = style.frame;
    ctx.fillRect(-L, -W, 0.07, W * 2);
    ctx.fillRect(L - 0.07, -W, 0.07, W * 2);
  }
}

function binLook(b, style) {
  const f = b.feature;
  const colour = propColour(f.colour, style) || style.materials[(f.material || '').toLowerCase()]
    || style.bins[b.variant % style.bins.length];
  const model = ['round', 'round', 'square', 'post'][(b.variant >>> 3) % 4]; // unsigned: never a negative index
  return { model, colour, lyingHalf: 0.4 };
}

function bollardLook(b, style) {
  const f = b.feature;
  const material = (f.material || '').toLowerCase();
  const concrete = /concrete|stone|granite/.test(material);
  const colour = propColour(f.colour, style) || (concrete ? style.bollardConcrete : style.materials[material])
    || style.bollards[b.variant % style.bollards.length];
  const striped = !concrete && (b.variant >> 4) % 5 === 0;
  return { model: concrete ? 'block' : striped ? 'striped' : 'post', colour, lyingHalf: concrete ? 0.4 : 0.5 };
}

/** A bin standing, seen from above: its body and the dark opening. */
function drawBin(ctx, look, W, style) {
  ctx.fillStyle = look.colour;
  if (look.model === 'square') {
    ctx.fillRect(-W, -W, W * 2, W * 2);
    ctx.fillStyle = style.binInside;
    ctx.fillRect(-W * 0.6, -W * 0.6, W * 1.2, W * 1.2);
    return;
  }
  if (look.model === 'post') {
    ctx.fillStyle = style.frame;
    ctx.fillRect(-0.04, -W, 0.08, W * 0.5);
    ctx.fillStyle = look.colour;
    ctx.beginPath();
    ctx.arc(0, W * 0.15, W * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.binInside;
    ctx.beginPath();
    ctx.arc(0, W * 0.15, W * 0.45, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.arc(0, 0, W, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.binInside;
  ctx.beginPath();
  ctx.arc(0, 0, W * 0.65, 0, Math.PI * 2);
  ctx.fill();
}

/** A bollard standing, seen from above: a disc (or a square block) with a light cap. */
function drawBollard(ctx, look, W0, style) {
  const W = W0 * style.bollardDrawScale;
  ctx.strokeStyle = style.bollardEdge;
  ctx.lineWidth = W * 0.3;
  ctx.fillStyle = look.colour;
  if (look.model === 'block') {
    const s = W * 1.3;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.fillStyle = style.bollardCap;
    ctx.fillRect(-s, -s, s * 2, s * 0.6);
    return;
  }
  ctx.beginPath();
  ctx.arc(0, 0, W, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  if (look.model === 'striped') {
    ctx.strokeStyle = style.stripe;
    ctx.lineWidth = W * 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, W * 0.7, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = style.bollardCap;
  ctx.beginPath();
  ctx.arc(-W * 0.25, -W * 0.25, W * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** A bin or bollard on its side: a rounded bar, darker at the base. */
function drawLying(ctx, look, L, W) {
  ctx.fillStyle = look.colour;
  ctx.beginPath();
  ctx.moveTo(-L + W, -W);
  ctx.lineTo(L, -W);
  ctx.lineTo(L, W);
  ctx.lineTo(-L + W, W);
  ctx.arc(-L + W, 0, W, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(L - W * 0.5, -W, W * 0.5, W * 2);
}
