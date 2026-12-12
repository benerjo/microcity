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
 * Name signs on the roofs of named shops, hotels, churches, police stations and the
 * like (buildings with a `use` and a `name`, osm/classify.js buildingLook), scenery option
 * `signs`. A plate with the name, centred on the building, never wider than it; only
 * when the camera is close enough to read them. Drawn above the buildings.
 */

export const SIGN_STYLE = {
  plate: 'rgba(28, 30, 36, 0.82)',
  text: '#f3efe4',
  /** Per use: the plate's colour (else `plate`). */
  plates: { church: 'rgba(110, 70, 30, 0.85)', mosque: 'rgba(40, 90, 70, 0.85)', police: 'rgba(40, 70, 140, 0.9)', hotel: 'rgba(90, 40, 80, 0.85)' },
  /** Letter height (m) and the camera zoom (px/m) below which signs are not drawn. */
  fontM: 1.6,
  minZoom: 5,
  /** Buildings smaller than this across (m) get no sign. */
  minSizeM: 8,
  maxChars: 28,
  font: '600 1px system-ui, sans-serif',
};

/** Centroid and size of a building, once. */
const frames = new WeakMap();
function frameOf(b) {
  let f = frames.get(b);
  if (!f) {
    const r = b.rings[0];
    let x = 0, y = 0;
    const n = r.length / 2;
    for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; }
    const bb = b.bbox;
    f = { x: x / n, y: y / n, size: Math.min(bb.maxX - bb.minX, bb.maxY - bb.minY) };
    frames.set(b, f);
  }
  return f;
}

/** Text widths at a 1 m font, by text. */
const widths = new Map();

/**
 * @param {CanvasRenderingContext2D} ctx (camera transform applied)
 * @param {any[]} buildings @param {any} rect visible world rect @param {number} zoom px/m
 * @returns {number} signs drawn
 */
export function drawSigns(ctx, buildings, rect, zoom, S = SIGN_STYLE) {
  if (zoom < S.minZoom) return 0;
  let drawn = 0;
  const h = S.fontM;
  ctx.font = S.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of buildings) {
    if (!b.name || !b.use || (b.layer || 0) < 0) continue;
    const bb = b.bbox;
    if (bb.maxX < rect.minX || bb.minX > rect.maxX || bb.maxY < rect.minY || bb.minY > rect.maxY) continue;
    const f = frameOf(b);
    if (f.size < S.minSizeM) continue;
    const text = b.name.length > S.maxChars ? `${b.name.slice(0, S.maxChars - 1)}…` : b.name;
    let w1 = widths.get(text);
    if (w1 === undefined) { w1 = ctx.measureText(text).width; widths.set(text, w1); }
    // Shrink long names to the building.
    const scale = Math.min(h, (f.size * 0.9 - h * 0.6) / Math.max(w1, 0.1));
    if (scale < h * 0.5) continue;
    const w = w1 * scale;
    ctx.fillStyle = S.plates[b.use] || S.plate;
    ctx.beginPath();
    ctx.roundRect(f.x - w / 2 - scale * 0.35, f.y - scale * 0.7, w + scale * 0.7, scale * 1.4, scale * 0.3);
    ctx.fill();
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(scale, scale);
    ctx.fillStyle = S.text;
    ctx.fillText(text, 0, 0.05);
    ctx.restore();
    drawn++;
  }
  return drawn;
}
