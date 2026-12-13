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
 * Night (scenery option `dayNight`, gameplay/daylight.js): drawn over the world, under
 * the HUD.
 * - darkness: a blue-black veil on an offscreen canvas the size of the screen, with
 *   holes cut where the light falls (street lamps, the cones of the headlights);
 * - then glows added on top: warm pools under the lamps, headlights, red tail lights,
 *   the police's blue and red flashes, and lit windows on the walls of the buildings
 *   that face the camera (seeded per building: the same windows are lit every night).
 * World lights are given in meters and drawn with the camera's transform.
 */
import { roofScale, BUILDING_STYLE } from './buildings.js';
import { hashId } from '../world/props.js';
import { insideRings } from '../world/scenery.js';

export const NIGHT_STYLE = {
  veil: [8, 14, 36],
  /** The veil is soft: drawn at this share of the screen resolution and scaled up (a
   * full-resolution veil filled, cut and blended every frame is costly in Firefox). */
  veilScale: 0.5,
  lampR: 11,
  lampGlow: 'rgba(255, 196, 110, 0.16)',
  headR: 16,
  headAhead: 9,
  headGlow: 'rgba(255, 244, 210, 0.13)',
  tail: 'rgba(255, 40, 30, 0.55)',
  sirenR: 10,
  window: 'rgba(255, 214, 140, 0.9)',
  /** Windows (m): spacing along a wall, floor height, size; share lit; at most per building. */
  windowEveryM: 3.2,
  floorM: 3,
  windowW: 0.9,
  windowH: 0.5,
  windowLit: 0.45,
  maxWindows: 60,
  /** A wall with another building this close outside it (m) is shared: no windows. */
  sharedM: 0.8,
};

/** @type {WeakMap<object, Float32Array>} windows per building: x, y, height, nx, ny */
const windowCache = new WeakMap();

/**
 * The windows of a building: along each wall of its outer ring, one row per floor, a
 * seeded share lit. Each is its foot point on the wall, its height and the wall's
 * outward normal (to skip walls turned away from the camera). A wall against another
 * building (a terrace of houses, a city block) has none.
 * @param {any} f @param {any[]} [others] the buildings around (shared walls)
 * @returns {Float32Array}
 */
export function buildingWindows(f, others = [], style = NIGHT_STYLE) {
  let w = windowCache.get(f);
  if (w) return w;
  const out = [];
  const ring = f.rings[0];
  let area = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) area += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
  const sign = area > 0 ? 1 : -1; // y down: positive area = clockwise on screen
  const floors = Math.max(1, Math.min(8, Math.floor(f.height / style.floorM)));
  const h0 = hashId(f.id);
  let n = 0;
  for (let i = 0; i + 3 < ring.length && n < style.maxWindows; i += 2) {
    const ax = ring[i], ay = ring[i + 1], ex = ring[i + 2] - ax, ey = ring[i + 3] - ay;
    const len = Math.hypot(ex, ey);
    if (len < style.windowEveryM) continue;
    const nx = (ey / len) * sign, ny = (-ex / len) * sign;
    if (against(others, f, ax + ex * 0.5 + nx * style.sharedM, ay + ey * 0.5 + ny * style.sharedM)) continue;
    const count = Math.floor(len / style.windowEveryM);
    for (let fl = 0; fl < floors; fl++) {
      const h = (fl + 0.55) * style.floorM;
      if (h > f.height - 0.5) break;
      for (let k = 0; k < count && n < style.maxWindows; k++) {
        const hk = Math.imul(h0 ^ (i * 131 + fl * 7919 + k * 31), 2654435761) >>> 0;
        if ((hk % 1000) / 1000 >= style.windowLit) continue;
        const t = (k + 0.5) / count;
        out.push(ax + ex * t, ay + ey * t, h, nx, ny);
        n++;
      }
    }
  }
  w = new Float32Array(out);
  windowCache.set(f, w);
  return w;
}

/** Is (x, y) inside a building other than f? */
function against(others, f, x, y) {
  for (const o of others) {
    if (o === f) continue;
    const b = o.bbox;
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
    if (insideRings(o.rings, x, y)) return true;
  }
  return false;
}

export function createNight(style = NIGHT_STYLE) {
  /** @type {HTMLCanvasElement | null} */
  let veil = null;
  return {
    /**
     * @param {CanvasRenderingContext2D} ctx the screen, camera transform applied
     * @param {number} darkness 0 to 1
     * @param {{ lamps: { x: number, y: number }[], cars: any[], buildings: any[], rect: any,
     *   camX: number, camY: number, now: number, lightsOn: boolean }} world lamps: their heads
     */
    draw(ctx, darkness, { lamps, cars, buildings, rect, camX, camY, now, lightsOn }) {
      if (darkness <= 0.001) return;
      if (!lightsOn) { lamps = NONE; cars = NONE; }
      const W = ctx.canvas.width, H = ctx.canvas.height;
      const s = style.veilScale;
      const VW = Math.ceil(W * s), VH = Math.ceil(H * s);
      if (!veil) veil = document.createElement('canvas');
      if (veil.width !== VW || veil.height !== VH) { veil.width = VW; veil.height = VH; }
      const v = veil.getContext('2d');
      v.setTransform(1, 0, 0, 1, 0, 0);
      v.globalCompositeOperation = 'source-over';
      v.clearRect(0, 0, VW, VH);
      const [r, g, b] = style.veil;
      v.fillStyle = `rgba(${r}, ${g}, ${b}, ${darkness})`;
      v.fillRect(0, 0, VW, VH);
      // Holes where the light falls.
      v.globalCompositeOperation = 'destination-out';
      const m = ctx.getTransform();
      v.setTransform(m.a * s, m.b * s, m.c * s, m.d * s, m.e * s, m.f * s);
      for (const l of lamps) hole(v, l.x, l.y, style.lampR, 0.85);
      for (const c of cars) {
        if (!near(c, rect)) continue;
        const ux = Math.cos(c.angle), uy = Math.sin(c.angle);
        hole(v, c.x + ux * style.headAhead, c.y + uy * style.headAhead, style.headR, 0.8);
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(veil, 0, 0, W, H);
      ctx.restore();

      // Glows on top, in world units (the caller's camera transform is on ctx).
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const a = Math.min(1, darkness / 0.5);
      ctx.globalAlpha = a;
      for (const l of lamps) glow(ctx, l.x, l.y, style.lampR * 0.7, style.lampGlow);
      for (const c of cars) {
        if (!near(c, rect)) continue;
        const ux = Math.cos(c.angle), uy = Math.sin(c.angle);
        glow(ctx, c.x + ux * style.headAhead * 0.8, c.y + uy * style.headAhead * 0.8, style.headR * 0.6, style.headGlow);
        const back = (c.tuning?.length || 4.4) / 2;
        glow(ctx, c.x - ux * back, c.y - uy * back, 1.4, style.tail);
        if (c.siren) {
          const blue = Math.floor(now * 4) % 2 === 0;
          glow(ctx, c.x, c.y, style.sirenR, blue ? 'rgba(60, 110, 255, 0.35)' : 'rgba(255, 50, 50, 0.3)');
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      if (lightsOn) drawWindows(ctx, buildings, rect, camX, camY, style);
      ctx.restore();
    },
  };
}

const NONE = [];
const near = (c, r) => c.x > r.minX - 20 && c.x < r.maxX + 20 && c.y > r.minY - 20 && c.y < r.maxY + 20;

function hole(v, x, y, R, strength) {
  const gr = v.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
  gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  v.fillStyle = gr;
  v.fillRect(x - R, y - R, R * 2, R * 2);
}

function glow(ctx, x, y, R, colour) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, colour);
  gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gr;
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
}

/** Lit windows on the walls that face the camera (a wall turned away is behind its roof). */
function drawWindows(ctx, buildings, rect, camX, camY, style) {
  ctx.fillStyle = style.window;
  ctx.beginPath();
  const hw = style.windowW / 2, hh = style.windowH / 2;
  for (const f of buildings) {
    if ((f.layer || 0) < 0 || f.height < 2.5) continue;
    const b = f.bbox;
    if (b.maxX < rect.minX - 20 || b.minX > rect.maxX + 20 || b.maxY < rect.minY - 20 || b.minY > rect.maxY + 20) continue;
    const w = buildingWindows(f, buildings, style);
    for (let i = 0; i < w.length; i += 5) {
      const x = w[i], y = w[i + 1];
      if ((camX - x) * w[i + 3] + (camY - y) * w[i + 4] <= 0) continue; // back wall
      const k = roofScale(w[i + 2], BUILDING_STYLE);
      // Slightly off the wall, towards the camera side, so the roof edge does not hide it.
      const px = camX + (x + w[i + 3] * 0.05 - camX) * k, py = camY + (y + w[i + 4] * 0.05 - camY) * k;
      ctx.rect(px - hw, py - hh, hw * 2, hh * 2);
    }
  }
  ctx.fill();
}
