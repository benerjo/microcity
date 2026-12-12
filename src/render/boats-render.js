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
 * Harbours: piers on the ground tiles (`drawPiers`, always: they are part of the map) and
 * the moored boats (`drawBoats`, each frame, scenery option `boats`) rocking gently on
 * the swell. Vector shapes: hull, deck, cabin, mast and boom (world/boats.js places them).
 */

export const BOAT_STYLE = {
  deck: '#d9c7a0',
  deckEdge: '#5a4a34',
  pier: '#b49a74',
  pierEdge: '#4f4130',
  breakwater: '#8f8a80',
  breakwaterEdge: '#55524c',
  cabin: '#eef0f2',
  glass: '#3a4c5e',
  mast: '#2b2b2b',
  edge: 'rgba(20, 24, 30, 0.75)',
  shadow: 'rgba(10, 30, 50, 0.28)',
  /** Swell: rocking angle (rad) and period (s). */
  rock: 0.035,
  periodS: 4.5,
};

function visible(b, rect, m = 0) {
  return b.maxX >= rect.minX - m && b.minX <= rect.maxX + m && b.maxY >= rect.minY - m && b.minY <= rect.maxY + m;
}

/**
 * Piers and breakwaters (lines and areas), on the ground tiles.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} lines @param {any[]} areas @param {any} rect
 */
export function drawPiers(ctx, lines, areas, rect, S = BOAT_STYLE) {
  let drawn = 0;
  for (const f of areas) {
    if (f.cls !== 'pier' || !visible(f.bbox, rect)) continue;
    const p = new Path2D();
    for (const r of f.rings) {
      p.moveTo(r[0], r[1]);
      for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]);
      p.closePath();
    }
    ctx.fillStyle = S.pier;
    ctx.fill(p, 'evenodd');
    ctx.strokeStyle = S.pierEdge;
    ctx.lineWidth = 0.3;
    ctx.stroke(p);
    drawn++;
  }
  ctx.lineCap = 'butt';
  for (const f of lines) {
    if (f.cls !== 'pier' || !visible(f.bbox, rect, f.width)) continue;
    const p = new Path2D();
    const pts = f.points;
    p.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    const stone = f.kind === 'breakwater';
    ctx.strokeStyle = stone ? S.breakwaterEdge : S.pierEdge;
    ctx.lineWidth = f.width + 0.5;
    ctx.stroke(p);
    ctx.strokeStyle = stone ? S.breakwater : S.pier;
    ctx.lineWidth = f.width;
    ctx.stroke(p);
    drawn++;
  }
  ctx.lineCap = 'round';
  return drawn;
}

/**
 * @param {CanvasRenderingContext2D} ctx (camera transform applied)
 * @param {ReturnType<import('../world/boats.js').mooredBoats>} boats
 * @param {any} rect visible world rect @param {number} now seconds
 */
export function drawBoats(ctx, boats, rect, now, S = BOAT_STYLE) {
  const w = (Math.PI * 2) / S.periodS;
  for (const b of boats) {
    const r = b.length;
    if (b.x < rect.minX - r || b.x > rect.maxX + r || b.y < rect.minY - r || b.y > rect.maxY + r) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle + Math.sin(now * w + b.phase) * S.rock);
    drawBoat(ctx, b, S);
    ctx.restore();
  }
}

/** One boat in its frame: bow towards +x, length along x (also the beached ones,
 * props-render.js). */
export function drawBoat(ctx, b, S = BOAT_STYLE) {
  const L = b.length / 2, B = b.beam / 2;
  // Hull: a square stern, a pointed bow.
  const hull = new Path2D();
  hull.moveTo(-L, -B * 0.85);
  hull.lineTo(L * 0.35, -B);
  hull.quadraticCurveTo(L * 0.85, -B * 0.8, L, 0);
  hull.quadraticCurveTo(L * 0.85, B * 0.8, L * 0.35, B);
  hull.lineTo(-L, B * 0.85);
  hull.closePath();
  ctx.save();
  ctx.translate(0.5, 0.6);
  ctx.fillStyle = S.shadow;
  ctx.fill(hull);
  ctx.restore();
  ctx.fillStyle = b.hull;
  ctx.fill(hull);
  ctx.strokeStyle = S.edge;
  ctx.lineWidth = 0.12;
  ctx.stroke(hull);
  // Teak deck inside the gunwale.
  ctx.save();
  ctx.scale(0.86, 0.78);
  ctx.fillStyle = S.deck;
  ctx.fill(hull);
  ctx.restore();
  if (b.kind === 'dinghy') {
    ctx.fillStyle = S.cabin;
    ctx.fillRect(-L * 0.2, -B * 0.7, L * 0.15, B * 1.4); // thwart
    return;
  }
  // Cabin roof, with a windscreen on motor boats and yachts.
  const cab0 = b.kind === 'sail' ? -L * 0.35 : -L * 0.45, cab1 = b.kind === 'sail' ? L * 0.15 : L * 0.3;
  ctx.fillStyle = S.cabin;
  ctx.strokeStyle = S.edge;
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.roundRect(cab0, -B * 0.55, cab1 - cab0, B * 1.1, B * 0.25);
  ctx.fill();
  ctx.stroke();
  if (b.kind !== 'sail') {
    ctx.fillStyle = S.glass;
    ctx.fillRect(cab1 - L * 0.12, -B * 0.45, L * 0.08, B * 0.9);
    if (b.kind === 'yacht') {
      ctx.fillStyle = S.cabin;
      ctx.beginPath();
      ctx.roundRect(cab0 + L * 0.1, -B * 0.35, (cab1 - cab0) * 0.55, B * 0.7, B * 0.2); // flybridge
      ctx.fill();
      ctx.stroke();
    }
    return;
  }
  // Mast, boom along the deck towards the stern (sail furled on it).
  ctx.strokeStyle = S.mast;
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.moveTo(L * 0.25, 0);
  ctx.lineTo(-L * 0.55, 0);
  ctx.stroke();
  ctx.fillStyle = S.mast;
  ctx.beginPath();
  ctx.arc(L * 0.25, 0, 0.18, 0, Math.PI * 2);
  ctx.fill();
}
