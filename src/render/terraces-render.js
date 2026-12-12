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
 * Café terraces seen from above. Their tables and chairs are props (world/props.js,
 * kinds `cafe_table` and `cafe_chair`, placed by world/scenery.js): a car sends them
 * flying. Here:
 * - `drawTerraceProp`: a table or a chair in its own frame (props-render.js calls it);
 * - `drawTerraceFloor`: the shadows of the open umbrellas, under the cars;
 * - `drawUmbrellas`: the umbrellas over the tables, above the cars and under the
 *   buildings, open while the table stands, folded (a closed canopy along the table's
 *   axis) once it was knocked over; a flying one grows with its height.
 * Camera transform applied (meters).
 */

export const TERRACE_STYLE = {
  tableR: 0.42,
  chair: '#5a5148',
  chairEdge: 'rgba(0, 0, 0, 0.35)',
  umbrellaR: 1.35,
  umbrellaShade: 'rgba(0, 0, 0, 0.18)',
  umbrellaRib: 'rgba(0, 0, 0, 0.22)',
  umbrellaShadow: 'rgba(0, 0, 0, 0.2)',
  shadowOffset: { x: 0.6, y: 0.8 },
  /** A folded umbrella (m): length, width. */
  foldedL: 2.4,
  foldedW: 0.28,
  growPerM: 0.12,
};

const isTable = (b) => b.cls === 'cafe_table';
const inRect = (x, y, r, pad) => x > r.minX - pad && x < r.maxX + pad && y > r.minY - pad && y < r.maxY + pad;

/**
 * A table (round top) or a chair (rounded square seat), in the prop's frame.
 * @param {CanvasRenderingContext2D} ctx @param {any} b the prop
 */
export function drawTerraceProp(ctx, b, style = TERRACE_STYLE) {
  ctx.strokeStyle = style.chairEdge;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  if (isTable(b)) {
    ctx.fillStyle = b.feature.table || '#e8e2d4';
    ctx.arc(0, 0, style.tableR, 0, Math.PI * 2);
  } else {
    ctx.fillStyle = style.chair;
    ctx.roundRect(-0.21, -0.21, 0.42, 0.42, 0.08);
  }
  ctx.fill();
  ctx.stroke();
}

/**
 * The shadows of the open umbrellas (standing tables).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} props world/props.js list @param {any} rect
 */
export function drawTerraceFloor(ctx, props, rect, style = TERRACE_STYLE) {
  const o = style.shadowOffset;
  ctx.fillStyle = style.umbrellaShadow;
  ctx.beginPath();
  for (const b of props) {
    if (!isTable(b) || !b.feature.umbrella || b.loose || !inRect(b.x, b.y, rect, 3)) continue;
    ctx.moveTo(b.x + o.x + style.umbrellaR, b.y + o.y);
    ctx.arc(b.x + o.x, b.y + o.y, style.umbrellaR, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * Umbrellas: eight panels in the terrace's colour, every other one shaded, ribs and a
 * finial; folded once their table was knocked over.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} props @param {number} alpha
 * @param {any} rect
 */
export function drawUmbrellas(ctx, props, alpha, rect, style = TERRACE_STYLE) {
  const R = style.umbrellaR;
  for (const b of props) {
    if (!isTable(b) || !b.feature.umbrella) continue;
    const x = b.prevX + (b.x - b.prevX) * alpha;
    const y = b.prevY + (b.y - b.prevY) * alpha;
    if (!inRect(x, y, rect, 3)) continue;
    const z = b.prevZ + (b.z - b.prevZ) * alpha;
    const angle = b.prevAngle + (b.angle - b.prevAngle) * alpha;
    ctx.save();
    ctx.translate(x, y);
    const g = 1 + z * style.growPerM;
    if (g !== 1) ctx.scale(g, g);
    if (b.loose) {
      drawFolded(ctx, b.feature.umbrella, angle, style);
      ctx.restore();
      continue;
    }
    ctx.rotate(angle + Math.PI / 8);
    ctx.fillStyle = b.feature.umbrella;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) ctx.lineTo(Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = style.umbrellaShade;
    ctx.beginPath();
    for (let k = 0; k < 8; k += 2) {
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
      ctx.lineTo(Math.cos(((k + 1) * Math.PI) / 4) * R, Math.sin(((k + 1) * Math.PI) / 4) * R);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = style.umbrellaRib;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
    }
    ctx.stroke();
    ctx.fillStyle = '#e6e1d6';
    ctx.beginPath();
    ctx.arc(0, 0, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** A closed umbrella lying across the table: a long canopy and its pole. */
function drawFolded(ctx, colour, angle, style) {
  const L = style.foldedL / 2, W = style.foldedW / 2;
  ctx.rotate(angle + 0.6);
  ctx.strokeStyle = '#d8d2c4';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-L, 0);
  ctx.lineTo(L, 0);
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.strokeStyle = style.umbrellaRib;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(-L * 0.55, 0);
  ctx.lineTo(L * 0.1, -W);
  ctx.lineTo(L * 0.75, 0);
  ctx.lineTo(L * 0.1, W);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
