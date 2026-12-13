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
 * The makers' cues on the branded looks (render/brand-looks.js), drawn in the car frame
 * (front along +x, meters): shaped body outlines, lamp shapes, stripes, trim, canopies,
 * fins and wings (the lamps are in render/car-lamps.js). render/sprites.js calls these
 * hooks only for looks with `brand: true`.
 */

const STYLE = {
  dark: '#1d1f24',
  trim: '#2a2c31',
  chrome: 'rgba(228, 234, 240, 0.9)',
  glass: '#22303c',
  canopy: '#141a21',
  glassRoof: '#1a2530',
  shine: 'rgba(255, 255, 255, 0.18)',
  outline: 'rgba(0, 0, 0, 0.45)',
  /** Body luminance (0..1) above which the light-body accent is used. */
  lightBody: 0.6,
};

/** Accent colour per body colour and look, cached. */
const accents = new Map();
function accentOf(shape, body) {
  const key = shape.accent[0] + shape.accent[1] + body;
  let a = accents.get(key);
  if (!a) {
    const v = parseInt(body.slice(1), 16);
    const n = [v >> 16, (v >> 8) & 255, v & 255];
    const lum = (0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]) / 255;
    a = lum > STYLE.lightBody ? shape.accent[1] : shape.accent[0];
    accents.set(key, a);
  }
  return a;
}

/**
 * Trace the body outline of a look with a profile (smooth curve through the midpoints).
 * @param {CanvasRenderingContext2D} ctx
 * @param {[number, number][]} profile @param {number} L @param {number} W
 */
export function traceProfile(ctx, profile, L, W) {
  const hw = W / 2;
  const n = profile.length;
  const px = (i) => (i < n ? profile[i][0] : profile[2 * n - 1 - i][0]) * L;
  const py = (i) => (i < n ? profile[i][1] : -profile[2 * n - 1 - i][1]) * hw;
  const m = 2 * n;
  ctx.moveTo((px(m - 1) + px(0)) / 2, (py(m - 1) + py(0)) / 2);
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    ctx.quadraticCurveTo(px(i), py(i), (px(i) + px(j)) / 2, (py(i) + py(j)) / 2);
  }
  ctx.closePath();
}

/**
 * Cues under the cabin: stripes' base, arches, scoops, vents, louvres, grille bar.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} shape @param {{ body: string, roof: string, shade: string }} t tones
 * @param {number} L @param {number} W
 */
export function drawBrandBody(ctx, shape, t, L, W) {
  const hl = L / 2, hw = W / 2;
  const c0 = L * shape.cabin[0], c1 = L * shape.cabin[1];
  ctx.fillStyle = STYLE.trim;
  if (shape.fenders) {
    // Black plastic wheel arches.
    for (const x of [-L * 0.3, L * 0.3]) {
      ctx.beginPath();
      ctx.roundRect(x - 0.5, -hw, 1, 0.16, 0.06);
      ctx.roundRect(x - 0.5, hw - 0.16, 1, 0.16, 0.06);
      ctx.fill();
    }
  }
  if (shape.twinScoop) {
    for (const y of [-0.3, 0.3]) {
      ctx.fillStyle = t.shade;
      ctx.beginPath();
      ctx.roundRect(c1 + 0.25, y - 0.17, 0.85, 0.34, 0.1);
      ctx.fill();
      ctx.fillStyle = STYLE.dark;
      ctx.fillRect(c1 + 0.3, y - 0.1, 0.1, 0.2);
    }
  }
  if (shape.bonnetVents) {
    ctx.fillStyle = STYLE.dark;
    const x = c1 + Math.max(0.3, (hl - c1) * 0.35);
    for (const y of [-0.5, -0.38, 0.38, 0.5]) ctx.fillRect(x, y - 0.03, 0.42, 0.06);
  }
  if (shape.louvreGrid) {
    // A grid of small slots on the engine cover (behind the cabin, or on the bonnet).
    const front = shape.louvreGrid === 'front';
    const x0 = front ? c1 + 0.35 : -hl + 0.45;
    const x1 = front ? hl - 0.55 : c0 - 0.12;
    ctx.fillStyle = 'rgba(16, 16, 20, 0.75)';
    for (let x = x0; x + 0.1 < x1; x += 0.2) {
      for (const y of [-0.42, -0.15, 0.12]) ctx.fillRect(x, y, 0.1, 0.24);
    }
  }
  if (shape.grilleBar) {
    // Wide chrome bar across the nose.
    const n = hw * (shape.noseW || 1);
    // Wide chrome grille bar across the nose, between the lamps, with a badge.
    ctx.fillStyle = STYLE.chrome;
    ctx.fillRect(hl - 0.22, -n + 0.68, 0.13, 2 * n - 1.36);
    ctx.beginPath();
    ctx.arc(hl - 0.36, 0, 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  if (shape.lamps === 'twinRound') {
    // Black grille band holding the twin lamps.
    const n = hw * (shape.noseW || 1);
    ctx.fillStyle = STYLE.dark;
    ctx.beginPath();
    ctx.roundRect(hl - 0.36, -n + 0.1, 0.3, 2 * n - 0.2, 0.08);
    ctx.fill();
  }
}

/** Stripe bands across the car (y0, y1 in shares of the half-width, or meters for offset). */
function stripeBands(kind, hw) {
  switch (kind) {
    case 'twin': return [[-0.3, -0.16], [0.16, 0.3]];
    case 'twinWide': return [[-0.58, -0.32], [0.32, 0.58]];
    case 'single': return [[-0.2, 0.2]];
    case 'offset': return [[-hw * 0.6, -hw * 0.6 + 0.32]];
    default: return [[-0.14, 0.14]];
  }
}

/**
 * Cues over the cabin: roof paint, stripes, glass roof, window line, pillars, fins.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} shape @param {{ body: string, roof: string, shade: string }} t tones
 * @param {number} L @param {number} W @param {number} c0 @param {number} c1
 * @param {number} inset @param {number} screen @param {number} rear
 */
export function drawBrandTop(ctx, shape, t, L, W, c0, c1, inset, screen, rear) {
  const hl = L / 2, hw = W / 2;
  const accent = accentOf(shape, t.body);
  const r0 = c0 + rear, r1 = c1 - screen, rw = hw - inset - 0.12;
  if (shape.roofPaint || shape.twoTone || shape.darkRoof) {
    ctx.fillStyle = shape.darkRoof ? STYLE.canopy : accent;
    ctx.beginPath();
    ctx.roundRect(r0, -rw, r1 - r0, 2 * rw, 0.2);
    ctx.fill();
  }
  if (shape.stripe) {
    ctx.fillStyle = accent;
    const open = shape.open;
    for (const [y0, y1] of stripeBands(shape.stripe, hw)) {
      if (shape.stripe === 'roof') {
        ctx.fillRect(r0, y0, r1 - r0, y1 - y0);
        continue;
      }
      ctx.fillRect(-hl + 0.08, y0, c0 - (-hl + 0.08), y1 - y0); // boot
      ctx.fillRect(c1, y0, hl - 0.08 - c1, y1 - y0); // bonnet
      if (!open && shape.stripe !== 'twinWide') ctx.fillRect(r0, y0, r1 - r0, y1 - y0); // roof
    }
  }
  if (shape.glassRoof) {
    // Glass roof: a dark band down the middle of the roof, joining the windscreen.
    ctx.fillStyle = STYLE.glassRoof;
    ctx.fillRect(r0 - 0.02, -rw * 0.62, r1 - r0 + 0.04, rw * 1.24);
    ctx.fillStyle = STYLE.shine;
    ctx.fillRect(r0 + 0.15, -rw * 0.45, r1 - r0 - 0.3, 0.06);
  }
  if (shape.windowLine) {
    ctx.strokeStyle = STYLE.chrome;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.roundRect(c0, -hw + inset, c1 - c0, W - 2 * inset, 0.3);
    ctx.stroke();
  }
  if (shape.pillars) {
    // B and C pillars on the side glass of a long four-door cabin.
    ctx.fillStyle = t.roof;
    for (const x of [r0 + (r1 - r0) * 0.55, r0 + (r1 - r0) * 0.1]) {
      ctx.fillRect(x, -hw + inset, 0.1, 0.14);
      ctx.fillRect(x, hw - inset - 0.14, 0.1, 0.14);
    }
  }
  if (shape.fins) {
    // Twin fins running from the canopy to the tail, their crest in the accent colour.
    for (const y of [-W * 0.2, W * 0.2]) {
      ctx.fillStyle = STYLE.dark;
      ctx.beginPath();
      ctx.moveTo(c0, y - 0.03);
      ctx.lineTo(-hl + 0.1, y - 0.1);
      ctx.lineTo(-hl + 0.1, y + 0.1);
      ctx.lineTo(c0, y + 0.03);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-hl + 0.12, y - 0.02, c0 - (-hl + 0.12), 0.04);
    }
  }
  if (shape.sideFins) {
    ctx.fillStyle = STYLE.dark;
    ctx.fillRect(-hl + 0.12, -hw + 0.12, 0.9, 0.08);
    ctx.fillRect(-hl + 0.12, hw - 0.2, 0.9, 0.08);
  }
  if (shape.pinstripe) {
    // Fine pinstripe following the body outline.
    ctx.save();
    ctx.scale(0.94, 0.88);
    ctx.beginPath();
    traceProfile(ctx, shape.profile, L, W);
    ctx.restore();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 0.045;
    ctx.stroke();
  }
}

/**
 * Teardrop canopy of a hypercar, in place of the closed cabin.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} c0 @param {number} c1 cabin rear and front (m) @param {number} hw @param {number} inset
 */
export function drawCanopy(ctx, c0, c1, hw, inset) {
  const len = c1 - c0;
  const w = hw - inset;
  ctx.fillStyle = STYLE.canopy;
  ctx.beginPath();
  ctx.moveTo(c1, 0);
  ctx.bezierCurveTo(c1, -w, c1 - len * 0.3, -w, c1 - len * 0.45, -w);
  ctx.bezierCurveTo(c0 + len * 0.25, -w, c0, -w * 0.3, c0 - 0.1, 0);
  ctx.bezierCurveTo(c0, w * 0.3, c0 + len * 0.25, w, c1 - len * 0.45, w);
  ctx.bezierCurveTo(c1 - len * 0.3, w, c1, w, c1, 0);
  ctx.fill();
  ctx.strokeStyle = STYLE.outline;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.fillStyle = STYLE.shine;
  ctx.beginPath();
  ctx.ellipse(c1 - len * 0.3, -w * 0.4, len * 0.22, w * 0.14, -0.15, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Cues standing out of the body (drawn outside its clip): wings, splitter, bumper bar,
 * roll hoop, exhausts.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} shape @param {{ body: string, roof: string, shade: string }} t tones
 * @param {number} L @param {number} W
 */
export function drawBrandAero(ctx, shape, t, L, W) {
  const hl = L / 2, hw = W / 2;
  const n = hw * (shape.noseW || 1);
  if (shape.hoop) {
    const x = L * shape.cabin[0] - 0.05;
    ctx.fillStyle = '#3a3d42';
    ctx.fillRect(x, -hw + 0.3, 0.16, W - 0.6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x + 0.03, -hw + 0.34, 0.04, W - 0.68);
  }
  if (shape.quadExhaust) {
    ctx.fillStyle = '#4a4d52';
    ctx.beginPath();
    for (const y of [-0.62, -0.4, 0.4, 0.62]) {
      ctx.moveTo(-hl + 0.07, y);
      ctx.arc(-hl - 0.02, y, 0.09, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  if (shape.splitter) {
    ctx.fillStyle = STYLE.dark;
    ctx.beginPath();
    ctx.roundRect(hl - 0.08, -n + 0.02, 0.14, 2 * n - 0.04, 0.05);
    ctx.fill();
  }
  if (shape.bumperBar) {
    // Bolt-on bar across the nose with two mounts.
    ctx.fillStyle = STYLE.dark;
    ctx.beginPath();
    ctx.roundRect(hl - 0.02, -hw + 0.08, 0.16, W - 0.16, 0.06);
    ctx.fill();
    ctx.fillRect(hl - 0.2, -0.45, 0.2, 0.1);
    ctx.fillRect(hl - 0.2, 0.35, 0.2, 0.1);
  }
  if (shape.bigWing) {
    const kind = shape.bigWing;
    const chord = kind === 'active' ? 0.5 : kind === 'big' ? 0.42 : 0.3;
    const span = kind === 'low' ? W * 0.82 : kind === 'light' ? W + 0.06 : W + 0.2;
    const x = -hl + (kind === 'low' ? 0.12 : 0.02);
    ctx.fillStyle = kind === 'low' ? t.shade : STYLE.dark;
    ctx.beginPath();
    ctx.roundRect(x, -span / 2, chord, span, 0.07);
    ctx.fill();
    if (kind === 'big' || kind === 'active') {
      // End plates.
      ctx.fillStyle = '#0e0f12';
      ctx.fillRect(x - 0.06, -span / 2 - 0.02, chord + 0.12, 0.08);
      ctx.fillRect(x - 0.06, span / 2 - 0.06, chord + 0.12, 0.08);
    }
    if (kind === 'active' || kind === 'low') {
      ctx.fillStyle = accentOf(shape, t.body);
      ctx.fillRect(x + chord - 0.06, -span / 2 + 0.12, 0.04, span - 0.24);
    }
    if (kind === 'light') {
      ctx.fillStyle = '#d8301e';
      ctx.fillRect(x, -span / 2 + 0.15, 0.06, span - 0.3);
    }
  }
}
