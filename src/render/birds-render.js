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
 * Pigeons (world/birds.js) seen from above: on the ground a grey body with a darker
 * head, pecking; in the air spread wings that flap, larger with height, and a small
 * shadow on the ground. Ground birds are drawn under the cars, flying ones above
 * everything. Camera transform applied (meters).
 */

export const BIRD_STYLE = {
  body: '#8c9097',
  head: '#4f5a5f',
  wing: '#a3a7ad',
  wingTip: '#3f4347',
  shadow: 'rgba(0, 0, 0, 0.18)',
  growPerM: 0.05,
  /** Drawn this much larger than life (as pedestrians), or they vanish at race zoom. */
  drawScale: 1.9,
  flapHz: 14,
};

/**
 * @param {CanvasRenderingContext2D} ctx @param {any[]} birds @param {number} alpha
 * @param {any} rect @param {boolean} flying draw the flying ones (else those on the ground)
 */
export function drawBirds(ctx, birds, alpha, rect, flying, style = BIRD_STYLE) {
  for (const b of birds) {
    if (b.flying !== flying) continue;
    const x = b.prevX + (b.x - b.prevX) * alpha;
    const y = b.prevY + (b.y - b.prevY) * alpha;
    if (x < rect.minX - 2 || x > rect.maxX + 2 || y < rect.minY - 2 || y > rect.maxY + 2) continue;
    const z = b.prevZ + (b.z - b.prevZ) * alpha;
    if (flying) {
      ctx.fillStyle = style.shadow;
      ctx.beginPath();
      ctx.ellipse(x + z * 0.35, y + z * 0.45, 0.25 * style.drawScale, 0.12 * style.drawScale, b.angle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(b.angle);
    const g = (1 + z * style.growPerM) * style.drawScale;
    ctx.scale(g, g);
    if (flying) {
      const flap = 0.55 + 0.45 * Math.sin(b.phase * style.flapHz);
      ctx.fillStyle = style.wing;
      ctx.beginPath();
      for (let side = -1; side <= 1; side += 2) {
        ctx.moveTo(0.05, 0);
        ctx.lineTo(-0.08, side * 0.38 * flap);
        ctx.lineTo(-0.2, side * 0.36 * flap);
        ctx.lineTo(-0.1, 0);
      }
      ctx.fill();
    }
    ctx.fillStyle = style.body;
    ctx.beginPath();
    ctx.ellipse(-0.02, 0, 0.17, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head bobs forward while pecking.
    const peck = flying ? 0 : Math.max(0, Math.sin(b.phase * 5)) * 0.05;
    ctx.fillStyle = style.head;
    ctx.beginPath();
    ctx.arc(0.15 + peck, 0, 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.wingTip;
    ctx.fillRect(-0.2, -0.04, 0.06, 0.08);
    ctx.restore();
  }
}
