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
 * Surf along the coast, every frame (the sea itself is in the ground tiles): a pale wash
 * that swells and ebbs on the sea side of each OSM coastline (land on the left, so the
 * sea is on the right: positive offsets of core/geometry.js), and two broken lines of
 * foam drifting along the shore. Offset paths are cached per coastline. Camera
 * transform applied (meters).
 */
import { offsetPolyline } from '../core/geometry.js';

export const SHORE_STYLE = {
  wash: 'rgba(225, 240, 245, 0.16)',
  washM: [1.6, 3.2],
  foam: 'rgba(240, 248, 250, 0.6)',
  foamFar: 'rgba(240, 248, 250, 0.3)',
  nearM: 1.2,
  farM: 4.5,
  /** Swell period (s) and how fast the foam drifts (m/s). */
  swellS: 5,
  drift: 0.8,
};

/** @type {WeakMap<object, { wash: Path2D, near: Path2D, far: Path2D }>} */
const paths = new WeakMap();

function pathOf(pts) {
  const p = new Path2D();
  p.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
  return p;
}

function shoreOf(f, style) {
  let s = paths.get(f);
  if (!s) {
    s = {
      wash: pathOf(offsetPolyline(f.points, style.washM[0])),
      near: pathOf(offsetPolyline(f.points, style.nearM)),
      far: pathOf(offsetPolyline(f.points, style.farM)),
    };
    paths.set(f, s);
  }
  return s;
}

const NEAR_DASH = [5, 3, 2, 4];
const FAR_DASH = [9, 7];
const SOLID = [];

/**
 * @param {CanvasRenderingContext2D} ctx @param {any[]} lines world.list('lines')
 * @param {any} rect @param {number} time seconds
 */
export function drawShore(ctx, lines, rect, time, style = SHORE_STYLE) {
  const swell = 0.5 + 0.5 * Math.sin((time * Math.PI * 2) / style.swellS);
  let any = false;
  for (const f of lines) {
    if (f.cls !== 'coastline') continue;
    const b = f.bbox;
    if (b.maxX + 8 < rect.minX || b.minX - 8 > rect.maxX || b.maxY + 8 < rect.minY || b.minY - 8 > rect.maxY) continue;
    if (!any) {
      any = true;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    const s = shoreOf(f, style);
    ctx.setLineDash(SOLID);
    ctx.strokeStyle = style.wash;
    ctx.lineWidth = style.washM[0] + (style.washM[1] - style.washM[0]) * swell;
    ctx.stroke(s.wash);
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = style.foam;
    ctx.globalAlpha = 0.6 + 0.4 * swell;
    ctx.setLineDash(NEAR_DASH);
    ctx.lineDashOffset = -time * style.drift;
    ctx.stroke(s.near);
    ctx.globalAlpha = 1 - 0.6 * swell;
    ctx.strokeStyle = style.foamFar;
    ctx.lineWidth = 0.35;
    ctx.setLineDash(FAR_DASH);
    ctx.lineDashOffset = time * style.drift * 0.6;
    ctx.stroke(s.far);
    ctx.globalAlpha = 1;
  }
  if (any) {
    ctx.setLineDash(SOLID);
    ctx.lineDashOffset = 0;
    ctx.restore();
  }
}
