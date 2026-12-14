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
import { roofScale } from './buildings.js';
/**
 * Pedestrians seen from above, drawn procedurally in world units (camera transform
 * applied): shadow, legs swinging with the walk phase, arms, shirt, head. Knocked-down
 * pedestrians lie flat; spectators wave their arms.
 */

export const PED_STYLE = {
  /** Drawn bigger than life, so people read at driving zoom. */
  scale: 1.4,
  skin: '#d9a77c',
  legs: '#2b2f3a',
  shadow: 'rgba(0, 0, 0, 0.3)',
};

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {any[]} peds
 * @param {number} alpha render interpolation
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {boolean} [high] draw those on raised decks (else the others)
 */
export function drawPedestrians(ctx, peds, alpha, rect, high = false, style = PED_STYLE) {
  for (const p of peds) {
    if ((p.level > 0) !== high) continue;
    const x = p.prevX + (p.x - p.prevX) * alpha;
    const y = p.prevY + (p.y - p.prevY) * alpha;
    if (x < rect.minX - 2 || x > rect.maxX + 2 || y < rect.minY - 2 || y > rect.maxY + 2) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = style.shadow;
    ctx.beginPath();
    ctx.ellipse(0.12, 0.16, p.state === 'down' ? 0.55 : 0.3, 0.3, p.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(p.angle);
    const scale = style.scale * roofScale(p.elevation || 0);
    ctx.scale(scale, scale);
    if (p.state === 'down') drawLying(ctx, p, style);
    else drawStanding(ctx, p, style);
    ctx.restore();
  }
}

function drawStanding(ctx, p, style) {
  const swing = p.speed > 0.1 ? Math.sin(p.phase) * 0.2 : 0;
  // Legs (forward axis = +x).
  ctx.fillStyle = style.legs;
  ctx.fillRect(-0.06 + swing, -0.15, 0.16, 0.1);
  ctx.fillRect(-0.06 - swing, 0.05, 0.16, 0.1);
  // Arms: swinging, or raised and waving (spectators).
  ctx.fillStyle = style.skin;
  if (p.state === 'watch') {
    const wave = Math.sin(p.phase) * 0.08;
    ctx.fillRect(0.05, -0.36 - wave, 0.1, 0.1);
    ctx.fillRect(0.05, 0.26 + wave, 0.1, 0.1);
  } else {
    ctx.fillRect(-0.05 - swing * 0.8, -0.33, 0.12, 0.08);
    ctx.fillRect(-0.05 + swing * 0.8, 0.25, 0.12, 0.08);
  }
  // Body and head.
  ctx.fillStyle = p.shirt;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.16, 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(0.02, 0, 0.12, 0, Math.PI * 2);
  ctx.fill();
}

function drawLying(ctx, p, style) {
  ctx.fillStyle = style.legs;
  ctx.fillRect(-0.55, -0.13, 0.35, 0.1);
  ctx.fillRect(-0.55, 0.03, 0.35, 0.1);
  ctx.fillStyle = p.shirt;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.27, 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.skin;
  ctx.fillRect(0.05, -0.4, 0.1, 0.18);
  ctx.fillRect(0.05, 0.22, 0.1, 0.18);
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(0.36, 0, 0.12, 0, Math.PI * 2);
  ctx.fill();
}
