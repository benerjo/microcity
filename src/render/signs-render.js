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
 *
 * Each plate is drawn once into a small canvas at about its screen size (a power of two
 * of pixels per letter height, so zooming redraws it rarely and it never looks blurred)
 * and then copied: Firefox re-rasterises text drawn through a scaled transform every
 * frame, which cost it ~10 FPS in town centres full of named shops.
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
  font: (px) => `600 ${px}px system-ui, sans-serif`,
  /** Cached plates: pixels per letter height between these, and how many kept. */
  minPx: 8,
  maxPx: 128,
  cacheSize: 400,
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
/** Plate canvases by pixels per letter height, use and text. */
const plates = new Map();

/** Width of the text at a 1 m font (measured at 100 px: tiny fonts round badly). */
function widthOf(ctx, text, S) {
  let w = widths.get(text);
  if (w === undefined) {
    ctx.font = S.font(100);
    w = ctx.measureText(text).width / 100;
    widths.set(text, w);
  }
  return w;
}

/** The plate of a sign at `px` pixels per letter height, drawn once. */
function plateOf(text, use, w1, px, S) {
  const key = `${px}|${use}|${text}`;
  let c = plates.get(key);
  if (c) return c;
  if (plates.size >= S.cacheSize) plates.clear();
  const pw = w1 + 0.7, ph = 1.4;
  c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  c.width = Math.ceil(pw * px);
  c.height = Math.ceil(ph * px);
  const g = c.getContext('2d');
  g.scale(c.width / pw, c.height / ph);
  g.fillStyle = S.plates[use] || S.plate;
  g.beginPath();
  g.roundRect(0, 0, pw, ph, 0.3);
  g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.font = S.font(px);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = S.text;
  g.fillText(text, c.width / 2, c.height / 2 + px * 0.05);
  plates.set(key, c);
  return c;
}

/**
 * @param {CanvasRenderingContext2D} ctx (camera transform applied)
 * @param {any[]} buildings @param {any} rect visible world rect @param {number} zoom px/m
 * @returns {number} signs drawn
 */
export function drawSigns(ctx, buildings, rect, zoom, S = SIGN_STYLE) {
  if (zoom < S.minZoom) return 0;
  let drawn = 0;
  const h = S.fontM;
  // Device pixels per metre (camera zoom times the render scale).
  const m = ctx.getTransform();
  const pxPerM = Math.hypot(m.a, m.b);
  for (const b of buildings) {
    if (!b.name || !b.use || (b.layer || 0) < 0) continue;
    const bb = b.bbox;
    if (bb.maxX < rect.minX || bb.minX > rect.maxX || bb.maxY < rect.minY || bb.minY > rect.maxY) continue;
    const f = frameOf(b);
    if (f.size < S.minSizeM) continue;
    const text = b.name.length > S.maxChars ? `${b.name.slice(0, S.maxChars - 1)}…` : b.name;
    const w1 = widthOf(ctx, text, S);
    // Shrink long names to the building.
    const scale = Math.min(h, (f.size * 0.9 - h * 0.6) / Math.max(w1, 0.1));
    if (scale < h * 0.5) continue;
    const want = scale * pxPerM;
    const px = Math.min(S.maxPx, Math.max(S.minPx, 2 ** Math.ceil(Math.log2(want))));
    const plate = plateOf(text, b.use, w1, px, S);
    const w = (w1 + 0.7) * scale;
    ctx.drawImage(plate, f.x - w / 2, f.y - scale * 0.7, w, scale * 1.4);
    drawn++;
  }
  return drawn;
}
