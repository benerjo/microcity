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
 * Road markings of world/street-layout.js, drawn into the ground tiles over the roads:
 * kerb lines (double or single yellow, white motorway edges), zebra crossings (stripes
 * along the road, stud lines for signal crossings), stop lines with "STOP" painted long
 * for the approaching driver, give-way double dashed lines and triangles, signal lines;
 * kerb ramps with tactile paving on the pavement at both ends of the crossings.
 * Camera transform applied (meters).
 */

export const MARKING_STYLE = {
  white: 'rgba(238, 236, 226, 0.88)',
  yellow: 'rgba(232, 188, 52, 0.9)',
  kerbWidth: 0.12,
  stopWidth: 0.3,
  giveWayWidth: 0.15,
  giveWayDash: [0.6, 0.3],
  signalWidth: 0.2,
  studDash: [0.3, 0.3],
  /** "STOP": letter height across, stretched along the road (m). */
  textSize: 1,
  textStretch: 3.2,
  font: 'bold 10px sans-serif',
  /** Kerb ramp: depth into the pavement (m), its concrete, the tactile paving's studs. */
  rampM: 1.5,
  ramp: '#b9b2a4',
  rampEdge: 'rgba(60, 55, 48, 0.35)',
  studs: 'rgba(176, 96, 70, 0.85)',
  studStep: 0.3,
};

/** Kerb ramps on both pavements of a crossing (its frame: x along the road). */
function drawRamps(ctx, half, d, style) {
  const R = style.rampM;
  for (const e of [-1, 1]) {
    ctx.fillStyle = style.ramp;
    ctx.strokeStyle = style.rampEdge;
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(-d - 0.6, e * half);
    ctx.lineTo(d + 0.6, e * half);
    ctx.lineTo(d, e * (half + R));
    ctx.lineTo(-d, e * (half + R));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = style.studs;
    const s = style.studStep;
    for (let y = half + s; y < half + R - s / 2; y += s) {
      for (let x = -d + s / 2; x < d; x += s) ctx.fillRect(x - 0.05, e * y - 0.05, 0.1, 0.1);
    }
  }
  ctx.fillStyle = style.white;
  ctx.strokeStyle = style.white;
}

const near = (m, r, pad) => m.x > r.minX - pad && m.x < r.maxX + pad && m.y > r.minY - pad && m.y < r.maxY + pad;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('../world/street-layout.js').streetLayout>} layout
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 */
export function drawMarkings(ctx, layout, rect, style = MARKING_STYLE, ramps = true) {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.lineWidth = style.kerbWidth;
  for (const k of layout.kerbs) {
    const p = k.points, b = k.bbox;
    if (b.maxX < rect.minX || b.minX > rect.maxX || b.maxY < rect.minY || b.minY > rect.maxY) continue;
    ctx.strokeStyle = k.colour === 'white' ? style.white : style.yellow;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  }

  ctx.fillStyle = style.white;
  ctx.strokeStyle = style.white;
  for (const z of layout.zebras) {
    if (!near(z, rect, 12)) continue;
    frame(ctx, z);
    const h = z.half - 0.2, d = z.depth / 2, st = z.stripe;
    if (ramps && z.sidewalk) drawRamps(ctx, z.half, d, style);
    // Stripes run along the road, laid side by side across it.
    for (let y = -h; y < h; y += 2 * st) ctx.fillRect(-d, y, 2 * d, Math.min(st, h - y));
    if (z.kind === 'signals') {
      ctx.lineWidth = style.signalWidth;
      ctx.setLineDash(style.studDash);
      for (const e of [-1, 1]) line(ctx, e * (d + 0.4), -h, e * (d + 0.4), h);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  for (const l of layout.lines) {
    if (!near(l, rect, 12)) continue;
    frame(ctx, l);
    if (l.kind === 'giveway') {
      ctx.lineWidth = style.giveWayWidth;
      ctx.setLineDash(style.giveWayDash);
      line(ctx, 0, l.from, 0, l.to);
      line(ctx, -0.35, l.from, -0.35, l.to);
      ctx.setLineDash([]);
    } else {
      ctx.lineWidth = l.kind === 'stop' ? style.stopWidth : style.signalWidth;
      line(ctx, 0, l.from, 0, l.to);
    }
    ctx.restore();
  }

  ctx.font = style.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const t of layout.texts) {
    if (!near(t, rect, 12)) continue;
    // Read by the approaching driver: letters stand along the travel direction.
    frame(ctx, t);
    ctx.rotate(Math.PI / 2);
    ctx.scale(style.textSize / 10, (style.textSize * style.textStretch) / 10);
    ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }

  for (const t of layout.triangles) {
    if (!near(t, rect, 12)) continue;
    frame(ctx, t);
    // Apex towards the approaching driver.
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(0, -0.6);
    ctx.lineTo(0, 0.6);
    ctx.closePath();
    ctx.lineWidth = 0.15;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Local frame of a marking: +x along the travel (or road) direction, +y the driver's
 * right. Undone by ctx.restore(). */
function frame(ctx, m) {
  ctx.save();
  ctx.transform(m.dx, m.dy, -m.dy, m.dx, m.x, m.y);
}

function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
