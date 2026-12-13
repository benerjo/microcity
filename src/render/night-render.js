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
 * - then glows added on top: warm pools under the lamps, headlight beams, red tail
 *   lights, the police's blue and red flashes.
 * World lights are given in meters and drawn with the camera's transform.
 */

export const NIGHT_STYLE = {
  veil: [8, 14, 36],
  /** The veil is soft: drawn at this share of the screen resolution and scaled up (a
   * full-resolution veil filled, cut and blended every frame is costly in Firefox). */
  veilScale: 0.5,
  lampR: 11,
  lampGlow: 'rgba(255, 196, 110, 0.16)',
  /** Headlight beam: a cone from the nose, this long (m), this half-angle (rad); the glow
   * on top is shorter. */
  headLen: 26,
  headHalf: 0.42,
  headGlowLen: 17,
  headGlow: ['rgba(255, 244, 210, 0.16)', 'rgba(255, 244, 210, 0.09)'],
  /** The beam's hole in the veil: at the lamps, half-way. */
  headHole: ['rgba(0, 0, 0, 0.85)', 'rgba(0, 0, 0, 0.5)'],
  tail: 'rgba(255, 40, 30, 0.55)',
  sirenR: 10,
};

export function createNight(style = NIGHT_STYLE) {
  /** @type {HTMLCanvasElement | null} */
  let veil = null;
  return {
    /**
     * @param {CanvasRenderingContext2D} ctx the screen, camera transform applied
     * @param {number} darkness 0 to 1
     * @param {{ lamps: { x: number, y: number }[], cars: any[], rect: any, now: number,
     *   lightsOn: boolean }} world lamps: their heads
     */
    draw(ctx, darkness, { lamps, cars, rect, now, lightsOn }) {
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
        const nose = (c.tuning?.length || 4.4) / 2;
        beam(v, c.x + Math.cos(c.angle) * nose, c.y + Math.sin(c.angle) * nose, c.angle, style.headLen, style.headHalf, style.headHole);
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
        const back = (c.tuning?.length || 4.4) / 2;
        beam(ctx, c.x + ux * back, c.y + uy * back, c.angle, style.headGlowLen, style.headHalf * 0.9, style.headGlow);
        glow(ctx, c.x - ux * back, c.y - uy * back, 1.4, style.tail);
        if (c.siren) {
          const blue = Math.floor(now * 4) % 2 === 0;
          glow(ctx, c.x, c.y, style.sirenR, blue ? 'rgba(60, 110, 255, 0.35)' : 'rgba(255, 50, 50, 0.3)');
        }
      }
      ctx.globalCompositeOperation = 'source-over';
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

/**
 * A headlight beam: a cone from (x, y) along `angle`, `len` long, fading with the
 * distance (a hole in the veil, or a glow): colours at the lamps and half-way.
 */
function beam(c, x, y, angle, len, half, colours) {
  const gr = c.createRadialGradient(x, y, 0, x, y, len);
  gr.addColorStop(0, colours[0]);
  gr.addColorStop(0.55, colours[1]);
  gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = gr;
  c.beginPath();
  c.moveTo(x + Math.cos(angle + Math.PI / 2) * 0.7, y + Math.sin(angle + Math.PI / 2) * 0.7);
  c.arc(x, y, len, angle - half, angle + half);
  c.lineTo(x + Math.cos(angle - Math.PI / 2) * 0.7, y + Math.sin(angle - Math.PI / 2) * 0.7);
  c.closePath();
  c.fill();
}

function glow(ctx, x, y, R, colour) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, colour);
  gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gr;
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
}
