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
 * Head and tail lamps of the makers' looks (render/brand-looks.js `lamps`), drawn in the
 * car frame (front along +x, meters): round, square, wrap-around slits, teardrops, twin
 * rounds in a grille, angled blades, one light bar, pinpoints.
 */

const LAMP = {
  head: '#fbf6d6',
  tail: '#8a1d14',
  tailLit: '#ff3a24',
};

/** Clear gap (m) kept between a lamp and the body outline (the outline stroke is 0.08 m). */
const MARGIN = 0.07;
/** Body half-width tables: depth step (m) and depth covered from each end. */
const STEP = 0.02;
const BINS = 90;
/** Angles sampled on the outer quarter of a round lamp. */
const ANGLES = [0, 0.4, 0.8, 1.2, Math.PI / 2];
/** Depths of the wrap-around slit along the side of the nose. */
const SLIT_DEPTHS = [0.15, 0.22, 0.3, 0.4, 0.5];

/** Half-width of a rounded-box body at a depth d (m) from its front or rear end. */
function halfAt(radius, hw, d) {
  const r = Math.min(radius, hw);
  if (d >= r) return hw;
  return hw - r + Math.sqrt(r * r - (r - d) * (r - d));
}

/**
 * Half-width tables of a body outline, from the nose and from the tail: entry k is a
 * half-width the body reaches at every depth from k * STEP on (rounded boxes exactly,
 * profiles sampled along the same curve as traceProfile), cached per look and size.
 */
const edges = new Map();
function edgesOf(shape, L, W) {
  let e = edges.get(shape);
  if (e && e.L === L && e.W === W) return e;
  const hw = W / 2, hl = L / 2;
  e = { L, W, front: new Float32Array(BINS), back: new Float32Array(BINS) };
  if (!shape.profile) {
    for (let k = 0; k < BINS; k++) {
      e.front[k] = halfAt(shape.front, hw, k * STEP);
      e.back[k] = halfAt(shape.back, hw, k * STEP);
    }
  } else {
    const p = shape.profile, n = p.length, m = 2 * n;
    const px = (i) => (i < n ? p[i][0] : p[2 * n - 1 - i][0]) * L;
    const py = (i) => (i < n ? p[i][1] : -p[2 * n - 1 - i][1]) * hw;
    const put = (x, y) => {
      const w = Math.abs(y);
      const kf = Math.ceil((hl - x) / STEP), kb = Math.ceil((x + hl) / STEP);
      if (kf < BINS) e.front[Math.max(0, kf)] = Math.max(e.front[Math.max(0, kf)], w);
      if (kb < BINS) e.back[Math.max(0, kb)] = Math.max(e.back[Math.max(0, kb)], w);
    };
    let ax = (px(m - 1) + px(0)) / 2, ay = (py(m - 1) + py(0)) / 2;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      const bx = (px(i) + px(j)) / 2, by = (py(i) + py(j)) / 2;
      for (let s = 0; s <= 16; s++) {
        const t = s / 16, u = 1 - t;
        put(u * u * ax + 2 * u * t * px(i) + t * t * bx, u * u * ay + 2 * u * t * py(i) + t * t * by);
      }
      ax = bx; ay = by;
    }
    for (let k = 1; k < BINS; k++) {
      e.front[k] = Math.max(e.front[k], e.front[k - 1]);
      e.back[k] = Math.max(e.back[k], e.back[k - 1]);
    }
  }
  edges.set(shape, e);
  return e;
}

/** Half-width of the body at depth d (m) from one end, from its table. */
function at(table, d) {
  return table[Math.min(BINS - 1, Math.max(0, Math.floor(d / STEP)))];
}

/** Largest centre offset of a round lamp (radius r, centre at depth cd) inside the body. */
function roundFit(table, cd, r) {
  let y = Infinity;
  for (const a of ANGLES) y = Math.min(y, at(table, cd - r * Math.cos(a)) - r * Math.sin(a));
  return y - MARGIN;
}

/**
 * Head and tail lamps in the maker's shape, always inside the body outline.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} shape @param {number} L @param {number} W @param {boolean} braking
 */
export function drawBrandLamps(ctx, shape, L, W, braking) {
  const hl = L / 2, hw = W / 2;
  const n = hw * (shape.noseW || 1);
  const tw = hw * (shape.tailW || 1);
  const { front: F, back: B } = edgesOf(shape, L, W);
  const head = LAMP.head;
  const tail = braking ? LAMP.tailLit : LAMP.tail;
  ctx.beginPath();
  ctx.fillStyle = head;
  switch (shape.lamps) {
    case 'round': {
      const y = Math.min(n - 0.42, roundFit(F, 0.28, 0.2));
      for (const s of [-1, 1]) {
        ctx.moveTo(hl - 0.08, s * y);
        ctx.arc(hl - 0.28, s * y, 0.2, 0, Math.PI * 2);
      }
      ctx.fill();
      const yt = Math.min(tw - 0.38, roundFit(B, 0.2, 0.14));
      ctx.fillStyle = tail;
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(-hl + 0.34, s * yt);
        ctx.arc(-hl + 0.2, s * yt, 0.14, 0, Math.PI * 2);
      }
      ctx.fill();
      return;
    }
    case 'square': {
      const o = Math.min(n - 0.08, at(F, 0.06) - MARGIN);
      for (const s of [-1, 1]) ctx.rect(hl - 0.42, s > 0 ? o - 0.36 : -o, 0.36, 0.36);
      ctx.fill();
      const ot = Math.min(tw - 0.1, at(B, 0.03) - MARGIN);
      ctx.fillStyle = tail;
      ctx.fillRect(-hl + 0.03, -ot, 0.16, 0.3);
      ctx.fillRect(-hl + 0.03, ot - 0.3, 0.16, 0.3);
      return;
    }
    case 'slit': {
      // Thin slits across the nose, wrapping round the corners along the outline.
      ctx.strokeStyle = head;
      ctx.lineWidth = 0.08;
      ctx.lineJoin = 'round';
      const y0 = Math.min(n - 0.1, at(F, 0.06) - MARGIN) - 0.04;
      for (const s of [-1, 1]) {
        ctx.moveTo(hl - 0.1, s * (y0 - 0.44));
        ctx.lineTo(hl - 0.1, s * y0);
        for (const d of SLIT_DEPTHS) ctx.lineTo(hl - d, s * (Math.min(n - 0.06, at(F, d) - MARGIN) - 0.04));
      }
      ctx.stroke();
      ctx.lineJoin = 'miter';
      const ot = Math.min(tw - 0.12, at(B, 0.05) - MARGIN);
      ctx.fillStyle = tail;
      ctx.fillRect(-hl + 0.05, -ot, 0.09, 0.66);
      ctx.fillRect(-hl + 0.05, ot - 0.66, 0.09, 0.66);
      return;
    }
    case 'teardrop': {
      const y = Math.min(n - 0.34, at(F, 0.06) - MARGIN, at(F, 0.12) - 0.16 - MARGIN, at(F, 0.3) - 0.18 - MARGIN);
      for (const s of [-1, 1]) {
        const c = s * y;
        ctx.moveTo(hl - 0.06, c);
        ctx.quadraticCurveTo(hl - 0.06, c + s * 0.2, hl - 0.3, c + s * 0.18);
        ctx.quadraticCurveTo(hl - 0.6, c + s * 0.1, hl - 0.8, c - s * 0.06);
        ctx.quadraticCurveTo(hl - 0.4, c - s * 0.2, hl - 0.06, c);
      }
      ctx.fill();
      const yt = Math.min(tw - 0.36, at(B, 0.06) - 0.12 - MARGIN, at(B, 0.12) - 0.22 - MARGIN, at(B, 0.2) - 0.26 - MARGIN);
      ctx.fillStyle = tail;
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(-hl + 0.3, s * yt);
        ctx.ellipse(-hl + 0.18, s * yt, 0.12, 0.24, s * 0.3, 0, Math.PI * 2);
      }
      ctx.fill();
      return;
    }
    case 'twinRound': {
      const y = Math.min(n - 0.28, roundFit(F, 0.21, 0.13));
      for (const s of [-1, 1]) {
        for (const yy of [y, y - 0.32]) {
          ctx.moveTo(hl - 0.08, s * yy);
          ctx.arc(hl - 0.21, s * yy, 0.13, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      const ot = Math.min(tw - 0.12, at(B, 0.03) - MARGIN);
      ctx.fillStyle = tail;
      ctx.fillRect(-hl + 0.03, -ot, 0.14, 0.62);
      ctx.fillRect(-hl + 0.03, ot - 0.62, 0.14, 0.62);
      return;
    }
    case 'blade': {
      const n2 = hw * Math.min(1, (shape.noseW || 1) + 0.3);
      const ya = Math.min(n - 0.22, at(F, 0.06) - 0.04 - MARGIN);
      const yb = Math.min(n2 - 0.14, at(F, 0.51) - 0.04 - MARGIN);
      ctx.strokeStyle = head;
      ctx.lineWidth = 0.08;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.moveTo(hl - 0.1, s * ya);
        ctx.lineTo(hl - 0.55, s * yb);
      }
      ctx.stroke();
      const yt = Math.min(tw - 0.1, at(B, 0.06) - 0.04 - MARGIN);
      ctx.strokeStyle = tail;
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(-hl + 0.1, s * yt);
        ctx.lineTo(-hl + 0.16, s * (yt - 0.6));
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
      return;
    }
    case 'bar': {
      // One bar from side to side, kept inside the rounded corners.
      const f = Math.min(n - 0.1, at(F, 0.06) - MARGIN);
      const r = Math.min(tw - 0.1, at(B, 0.05) - MARGIN);
      ctx.roundRect(hl - 0.14, -f, 0.08, 2 * f, 0.04);
      ctx.fill();
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.roundRect(-hl + 0.05, -r, 0.08, 2 * r, 0.04);
      ctx.fill();
      return;
    }
    case 'pin': {
      const y = Math.min(n - 0.18, roundFit(F, 0.2, 0.08));
      for (const s of [-1, 1]) {
        for (const yy of [y, y - 0.2]) {
          ctx.moveTo(hl - 0.12, s * yy);
          ctx.arc(hl - 0.2, s * yy, 0.08, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      const yt = Math.min(tw - 0.2, roundFit(B, 0.18, 0.08));
      ctx.fillStyle = tail;
      ctx.beginPath();
      for (const s of [-1, 1]) {
        for (const yy of [yt, yt - 0.22]) {
          ctx.moveTo(-hl + 0.26, s * yy);
          ctx.arc(-hl + 0.18, s * yy, 0.08, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
  }
}
