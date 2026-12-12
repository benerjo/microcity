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
 * Roundabout islands (world/road-joins.js `islands`), drawn by the ground over the ring's
 * inner edge: a light kerb, then grass, or the white painted dome of a mini roundabout.
 */

export const ISLAND_STYLE = {
  kerb: '#bdb6a8',
  mini: '#dcd9d0',
};

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, r: number, mini: boolean, outline: Float32Array, inner: Float32Array }[]} islands
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {string} grass colour of the grass inside
 */
export function drawIslands(ctx, islands, rect, grass, style = ISLAND_STYLE) {
  for (const k of islands) {
    const m = k.r + 20; // an oval reaches beyond its mean radius
    if (k.x + m < rect.minX || k.x - m > rect.maxX || k.y + m < rect.minY || k.y - m > rect.maxY) continue;
    ctx.fillStyle = style.kerb;
    fillOutline(ctx, k.outline);
    ctx.fillStyle = k.mini ? style.mini : grass;
    fillOutline(ctx, k.inner);
  }
}

function fillOutline(ctx, o) {
  ctx.beginPath();
  ctx.moveTo(o[0], o[1]);
  for (let i = 2; i < o.length; i += 2) ctx.lineTo(o[i], o[i + 1]);
  ctx.closePath();
  ctx.fill();
}
