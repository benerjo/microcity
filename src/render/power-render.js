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
 * Overhead power lines (OSM power=line / minor_line, their nodes are the pylons and
 * poles): lattice pylons and poles that lean with height like the buildings, and cables
 * that sag between them, drawn above the roofs. Their shadows are baked in the ground
 * tiles (drawPowerShadows). The supports are also solid props (world/prop-kinds.js); a
 * pole knocked down by a car lies along its fall and its cables hang down to its top on
 * the ground (`fallen`).
 * Must be called with the camera transform applied (units = meters).
 */
import { roofScale, BUILDING_STYLE } from './buildings.js';

export const POWER_STYLE = {
  /** Height of the cables at the supports (m): high-voltage pylons, distribution poles. */
  lineH: 24,
  minorH: 9,
  /** Half span of the cross-arm (m) and the cable offsets along it, as fractions. */
  lineArm: 5.5,
  minorArm: 0.9,
  lineWires: [-1, 0, 1],
  minorWires: [-1, 1],
  /** Lattice footing half-size (m). */
  footing: 1.6,
  /** Sag at mid-span: this share of the span, at most maxSagM. */
  sag: 0.05,
  maxSagM: 5,
  steel: '#4f5358',
  steelDark: '#33363a',
  footingFill: 'rgba(40, 42, 45, 0.5)',
  pole: '#7a6a55',
  /** A knocked-down pole on the ground: dark wood with a darker edge (reads on asphalt
   * and on the dusty verges). */
  fallenPole: '#4a3c2c',
  fallenEdge: 'rgba(15, 12, 10, 0.6)',
  cable: 'rgba(28, 28, 30, 0.7)',
  /** Thinnest drawn line, in device pixels: cables must still read at race zoom. */
  minPx: 0.9,
  shadow: 'rgba(25, 25, 25, 0.16)',
  /** Shadow length on the ground per meter of height. */
  shadowPerM: 0.22,
  /** Spans longer than this are not drawn (a line crossing a chunk gap). */
  maxSpanM: 900,
};

const heightOf = (f, s) => (f.kind === 'line' ? s.lineH : s.minorH);

/**
 * Cross-arms of every support, shared by the ways that meet there: OSM splits a line
 * into several ways at some pylons, and each way must hang its cables from the same arm
 * (and the pylon be drawn once). Per way, a Float32Array of [armX, armY, owner] per
 * vertex: the arm is perpendicular to the mean direction of every span at that support,
 * its sign follows the way (no cable crosses within a span); owner = 1 on the one way
 * that draws the support. Cached per lines list.
 * @param {any[]} lines world.list('lines') @returns {Map<any, Float32Array>}
 */
export function powerArms(lines) {
  if (lines === armsFor) return arms;
  armsFor = lines;
  arms = new Map();
  // Per support, the unit vectors towards its neighbouring supports, from every way
  // through it (whatever direction each way was drawn in).
  /** @type {Map<string, { out: number[], dir: number[] | null, owned: boolean }>} */
  const at = new Map();
  const power = lines.filter((f) => f.cls === 'power');
  for (const f of power) {
    const p = f.points, n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const k = supportKey(p[2 * i], p[2 * i + 1]);
      let s = at.get(k);
      if (!s) at.set(k, s = { out: [], dir: null, owned: false });
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= n) continue;
        const dx = p[2 * j] - p[2 * i], dy = p[2 * j + 1] - p[2 * i + 1];
        const l = Math.hypot(dx, dy);
        if (l > 1e-6) s.out.push(dx / l, dy / l);
      }
    }
  }
  // The line's direction at a support: from the most opposite pair of neighbours (the
  // line passing through), else along its only span.
  for (const s of at.values()) {
    const o = s.out;
    if (o.length < 4) { s.dir = o.length ? [o[0], o[1]] : [1, 0]; continue; }
    let best = 2, bi = 0, bj = 2;
    for (let i = 0; i < o.length; i += 2) {
      for (let j = i + 2; j < o.length; j += 2) {
        const d = o[i] * o[j] + o[i + 1] * o[j + 1];
        if (d < best) { best = d; bi = i; bj = j; }
      }
    }
    const dx = o[bj] - o[bi], dy = o[bj + 1] - o[bi + 1];
    const l = Math.hypot(dx, dy) || 1;
    s.dir = l > 1e-6 ? [dx / l, dy / l] : [o[bi + 1], -o[bi]];
  }
  for (const f of power) {
    const p = f.points, n = p.length / 2;
    const out = new Float32Array(n * 3);
    let px = 0, py = 0;
    for (let i = 0; i < n; i++) {
      const sup = at.get(supportKey(p[2 * i], p[2 * i + 1]));
      let ax = -sup.dir[1], ay = sup.dir[0];
      if (i > 0 && ax * px + ay * py < 0) { ax = -ax; ay = -ay; }
      px = ax; py = ay;
      out[3 * i] = ax;
      out[3 * i + 1] = ay;
      if (!sup.owned) { sup.owned = true; out[3 * i + 2] = 1; }
    }
    arms.set(f, out);
  }
  return arms;
}
/** Key of a support by its place (the line's vertex, the pole's point). */
export const supportKey = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;

let armsFor = null;
/** @type {Map<any, Float32Array>} */
let arms = new Map();

const arm = [0, 0];
const arm2 = [0, 0];
function armAt(a, i, out) { out[0] = a[3 * i]; out[1] = a[3 * i + 1]; }
const tip = [0, 0, 0, 0];
const tip2 = [0, 0, 0, 0];

/**
 * Top of a knocked-down pole on the ground and its cross-arm's direction, into out
 * ([x, y, armX, armY]); false if the support at vertex i stands.
 */
function fallenTip(fallen, p, i, H, half, out) {
  const x = p[2 * i], y = p[2 * i + 1];
  const a = fallen.get(supportKey(x, y));
  if (a === undefined) return false;
  const ux = Math.cos(a), uy = Math.sin(a);
  out[0] = x + ux * H;
  out[1] = y + uy * H;
  out[2] = -uy;
  out[3] = ux;
  return true;
}

const visible = (b, r, m) => b.maxX + m >= r.minX && b.minX - m <= r.maxX && b.maxY + m >= r.minY && b.minY - m <= r.maxY;

/**
 * Pylons, poles and cables of every power line in view.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} lines world.list('lines')
 * @param {any} rect visible world rect @param {number} camX @param {number} camY
 * @param {Map<string, number> | null} [fallen] knocked-down poles: supportKey -> fall angle
 * @returns {number} lines drawn
 */
export function drawPower(ctx, lines, rect, camX, camY, fallen = null, style = POWER_STYLE) {
  const t = ctx.getTransform();
  const px = 1 / (Math.hypot(t.a, t.b) || 1);
  let drawn = 0;
  const all = powerArms(lines);
  ctx.lineCap = 'round';
  for (const f of lines) {
    if (f.cls !== 'power' || !visible(f.bbox, rect, 20)) continue;
    drawn++;
    const A = all.get(f);
    const p = f.points;
    const n = p.length / 2;
    const H = heightOf(f, style);
    const k = roofScale(H);
    const ox = camX * (1 - k), oy = camY * (1 - k);
    const big = f.kind === 'line';
    const half = big ? style.lineArm : style.minorArm;
    const wires = big ? style.lineWires : style.minorWires;

    // Supports: legs from the footing to the cross-arm (pylons), a post (poles).
    ctx.strokeStyle = big ? style.steelDark : style.pole;
    ctx.lineWidth = Math.max(big ? 0.35 : 0.3, style.minPx * px);
    if (big) {
      // Concrete footings: the square under the lattice.
      ctx.fillStyle = style.footingFill;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = p[2 * i], y = p[2 * i + 1];
        if (!A[3 * i + 2] || x < rect.minX - 30 || x > rect.maxX + 30 || y < rect.minY - 30 || y > rect.maxY + 30) continue;
      if (fallen && fallen.has(supportKey(x, y))) continue;
        armAt(A, i, arm);
        const fo = style.footing, ax = arm[0] * fo, ay = arm[1] * fo;
        ctx.moveTo(x + ax - ay, y + ay + ax);
        ctx.lineTo(x + ax + ay, y + ay - ax);
        ctx.lineTo(x - ax + ay, y - ay - ax);
        ctx.lineTo(x - ax - ay, y - ay + ax);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = p[2 * i], y = p[2 * i + 1];
      if (!A[3 * i + 2] || x < rect.minX - 30 || x > rect.maxX + 30 || y < rect.minY - 30 || y > rect.maxY + 30) continue;
      if (fallen && fallen.has(supportKey(x, y))) continue;
      armAt(A, i, arm);
      const tx = x * k + ox, ty = y * k + oy;
      if (big) {
        const fo = style.footing, ax = arm[0], ay = arm[1];
        for (let s = -1; s <= 1; s += 2) {
          for (let q = -1; q <= 1; q += 2) {
            // Corner of the square footing -> the waist of the tower, under the arm.
            ctx.moveTo(x + (ax * s - ay * q) * fo, y + (ay * s + ax * q) * fo);
            ctx.lineTo(tx + ax * s * 0.6, ty + ay * s * 0.6);
          }
        }
      } else {
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
      }
    }
    ctx.stroke();
    ctx.strokeStyle = big ? style.steel : style.steelDark;
    ctx.lineWidth = Math.max(big ? 0.6 : 0.2, style.minPx * px);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = p[2 * i], y = p[2 * i + 1];
      if (!A[3 * i + 2] || x < rect.minX - 30 || x > rect.maxX + 30 || y < rect.minY - 30 || y > rect.maxY + 30) continue;
      if (fallen && fallen.has(supportKey(x, y))) continue;
      armAt(A, i, arm);
      const tx = x * k + ox, ty = y * k + oy;
      ctx.moveTo(tx - arm[0] * half * k, ty - arm[1] * half * k);
      ctx.lineTo(tx + arm[0] * half * k, ty + arm[1] * half * k);
    }
    ctx.stroke();

    // Knocked-down poles: lying along their fall, cross-arm at the top.
    if (fallen) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (!A[3 * i + 2] || !fallenTip(fallen, p, i, H, half, tip)) continue;
        ctx.moveTo(p[2 * i], p[2 * i + 1]);
        ctx.lineTo(tip[0], tip[1]);
        ctx.moveTo(tip[0] - tip[2] * half, tip[1] - tip[3] * half);
        ctx.lineTo(tip[0] + tip[2] * half, tip[1] + tip[3] * half);
      }
      ctx.strokeStyle = style.fallenEdge;
      ctx.lineWidth = Math.max(0.55, 3 * style.minPx * px);
      ctx.stroke();
      ctx.strokeStyle = style.fallenPole;
      ctx.lineWidth = Math.max(0.35, 2 * style.minPx * px);
      ctx.stroke();
    }

    // Cables: a quadratic curve through the sagging mid-span point; to a fallen pole,
    // down to its top on the ground.
    ctx.strokeStyle = style.cable;
    ctx.lineWidth = Math.max(0.06, style.minPx * px);
    ctx.beginPath();
    for (let i = 0; i + 1 < n; i++) {
      const x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * i + 2], y1 = p[2 * i + 3];
      const span = Math.hypot(x1 - x0, y1 - y0);
      if (span > style.maxSpanM || span < 1) continue;
      const bx = Math.min(x0, x1), Bx = Math.max(x0, x1), by = Math.min(y0, y1), By = Math.max(y0, y1);
      if (Bx < rect.minX - 30 || bx > rect.maxX + 30 || By < rect.minY - 30 || by > rect.maxY + 30) continue;
      armAt(A, i, arm);
      armAt(A, i + 1, arm2);
      const sag = Math.min(span * style.sag, style.maxSagM);
      const down0 = fallen !== null && fallenTip(fallen, p, i, H, half, tip);
      const down1 = fallen !== null && fallenTip(fallen, p, i + 1, H, half, tip2);
      const km = roofScale(Math.max(0, (down0 ? 0 : H / 2) + (down1 ? 0 : H / 2) - sag));
      for (const w of wires) {
        const ax = x0 + arm[0] * half * w, ay = y0 + arm[1] * half * w;
        const cx = x1 + arm2[0] * half * w, cy = y1 + arm2[1] * half * w;
        const sx = down0 ? tip[0] + tip[2] * half * w : ax * k + ox, sy = down0 ? tip[1] + tip[3] * half * w : ay * k + oy;
        const ex = down1 ? tip2[0] + tip2[2] * half * w : cx * k + ox, ey = down1 ? tip2[1] + tip2[3] * half * w : cy * k + oy;
        const mx = ((ax + cx) / 2) * km + camX * (1 - km), my = ((ay + cy) / 2) * km + camY * (1 - km);
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(2 * mx - (sx + ex) / 2, 2 * my - (sy + ey) / 2, ex, ey);
      }
    }
    ctx.stroke();
  }
  return drawn;
}

/**
 * Shadows of the cables and supports, cast away from the light (ground tiles).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} lines @param {any} rect
 */
export function drawPowerShadows(ctx, lines, rect, style = POWER_STYLE) {
  const lx = -BUILDING_STYLE.light.x, ly = -BUILDING_STYLE.light.y;
  ctx.strokeStyle = style.shadow;
  ctx.lineCap = 'round';
  const all = powerArms(lines);
  for (const f of lines) {
    if (f.cls !== 'power' || !visible(f.bbox, rect, 20)) continue;
    const A = all.get(f);
    const p = f.points;
    const n = p.length / 2;
    const big = f.kind === 'line';
    const d = heightOf(f, style) * style.shadowPerM;
    const half = big ? style.lineArm : style.minorArm;
    // Supports: a stroke from the foot to the shadow of the arm.
    ctx.lineWidth = big ? 0.9 : 0.35;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (!A[3 * i + 2]) continue; // a support shared by two ways casts one shadow
      const x = p[2 * i], y = p[2 * i + 1];
      ctx.moveTo(x, y);
      ctx.lineTo(x + lx * d, y + ly * d);
    }
    ctx.stroke();
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    for (const w of big ? style.lineWires : style.minorWires) {
      for (let i = 0; i < n; i++) {
        armAt(A, i, arm);
        const x = p[2 * i] + arm[0] * half * w + lx * d, y = p[2 * i + 1] + arm[1] * half * w + ly * d;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
}
