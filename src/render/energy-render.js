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
 * Energy on the ground (baked into the ground tiles, scenery option `energy`):
 * - substations (`power=substation`): a gravel yard inside a fence, with rows of
 *   transformers and their bays;
 * - solar farms (`power=generator|plant`, solar): rows of dark blue panels running east
 *   to west (they face south), with a gap between rows; only whole panels, never one
 *   cut by the farm's edge.
 * Seeded by the OSM id: the same yard always looks the same.
 */
import { hashId } from '../world/props.js';
import { insideRings } from '../world/scenery.js';

export const ENERGY_STYLE = {
  gravel: '#8f8b82',
  fence: '#3a3833',
  fenceDash: [1.2, 0.6],
  transformer: '#9aa3a8',
  transformerEdge: '#4a5054',
  /** Transformers (m): size, spacing; a yard keeps this margin inside the fence. */
  boxM: 3,
  boxGapM: 4.5,
  marginM: 4,
  panel: '#22324c',
  panelLight: 'rgba(160, 190, 230, 0.35)',
  panelGround: '#7d7a6c',
  /** Panel rows (m): depth, period (row + gap), panel width along the row. */
  rowM: 2.4,
  periodM: 4.2,
  panelM: 2,
  /** Gap between two panels of a row (m). */
  panelGapM: 0.15,
};

function visible(b, rect, m = 0) {
  return b.maxX >= rect.minX - m && b.minX <= rect.maxX + m && b.maxY >= rect.minY - m && b.minY <= rect.maxY + m;
}

function ringsPath(f) {
  const p = new Path2D();
  for (const r of f.rings) {
    p.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]);
    p.closePath();
  }
  return p;
}

/** @type {WeakMap<object, Path2D>} */
const paths = new WeakMap();
const pathOf = (f) => {
  let p = paths.get(f);
  if (!p) { p = ringsPath(f); paths.set(f, p); }
  return p;
};

/**
 * @param {CanvasRenderingContext2D} ctx @param {any[]} areas
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {typeof ENERGY_STYLE} [S]
 * @returns {number} features drawn
 */
export function drawEnergy(ctx, areas, rect, S = ENERGY_STYLE) {
  let drawn = 0;
  for (const f of areas) {
    if ((f.cls !== 'substation' && f.cls !== 'solar') || !visible(f.bbox, rect)) continue;
    const p = pathOf(f);
    if (f.cls === 'substation') {
      ctx.save();
      ctx.clip(p, 'evenodd');
      drawYard(ctx, f, p, S);
      ctx.restore();
    } else {
      drawPanels(ctx, f, p, S, rect); // whole panels only, inside the farm: no clip
    }
    if (f.cls === 'substation') {
      ctx.strokeStyle = S.fence;
      ctx.lineWidth = 0.25;
      ctx.setLineDash(S.fenceDash);
      ctx.stroke(p);
      ctx.setLineDash([]);
    }
    drawn++;
  }
  return drawn;
}

function drawYard(ctx, f, p, S) {
  ctx.fillStyle = S.gravel;
  ctx.fill(p, 'evenodd');
  const b = f.bbox;
  const h = hashId(f.id);
  const step = S.boxM + S.boxGapM;
  const x0 = b.minX + S.marginM + ((h % 7) / 7) * S.boxGapM;
  const y0 = b.minY + S.marginM + (((h >>> 3) % 5) / 5) * S.boxGapM;
  ctx.lineWidth = 0.2;
  for (let y = y0; y + S.boxM <= b.maxY - S.marginM; y += step) {
    for (let x = x0; x + S.boxM <= b.maxX - S.marginM; x += step) {
      // Some bays empty: busbars and gantries only.
      if (((hashId(`${f.id}:${Math.round(x)}:${Math.round(y)}`) >>> 2) % 4) === 0) continue;
      ctx.fillStyle = S.transformer;
      ctx.strokeStyle = S.transformerEdge;
      ctx.fillRect(x, y, S.boxM, S.boxM);
      ctx.strokeRect(x, y, S.boxM, S.boxM);
      // Cooling fins.
      ctx.beginPath();
      for (let k = 1; k < 4; k++) { ctx.moveTo(x + (k * S.boxM) / 4, y + 0.4); ctx.lineTo(x + (k * S.boxM) / 4, y + S.boxM - 0.4); }
      ctx.stroke();
    }
  }
}

/**
 * The panels of a farm, whole ones only: a grid of rows running east to west (period
 * `periodM`, depth `rowM`), each row cut into `panelM` panels with a small gap; a panel
 * is kept when its four corners are inside the farm. Computed once per farm.
 * @returns {Float32Array} x, y of each panel's top-left corner
 */
export function solarPanels(f, S = ENERGY_STYLE) {
  let panels = panelCache.get(f);
  if (panels) return panels;
  const b = f.bbox;
  const out = [];
  const w = S.panelM - S.panelGapM;
  for (let y = b.minY + (S.periodM - S.rowM) / 2; y + S.rowM <= b.maxY; y += S.periodM) {
    for (let x = b.minX + S.panelGapM / 2; x + w <= b.maxX; x += S.panelM) {
      if (insideRings(f.rings, x, y) && insideRings(f.rings, x + w, y)
        && insideRings(f.rings, x, y + S.rowM) && insideRings(f.rings, x + w, y + S.rowM)) out.push(x, y);
    }
  }
  panels = new Float32Array(out);
  panelCache.set(f, panels);
  return panels;
}

/** @type {WeakMap<object, Float32Array>} */
const panelCache = new WeakMap();

function drawPanels(ctx, f, p, S, rect) {
  ctx.fillStyle = S.panelGround;
  ctx.fill(p, 'evenodd');
  const panels = solarPanels(f, S);
  const w = S.panelM - S.panelGapM, h = S.rowM;
  // Only the panels in the tile (farms can be hundreds of meters wide).
  ctx.fillStyle = S.panel;
  ctx.beginPath();
  for (let i = 0; i < panels.length; i += 2) {
    const x = panels[i], y = panels[i + 1];
    if (x > rect.maxX || x + w < rect.minX || y > rect.maxY || y + h < rect.minY) continue;
    ctx.rect(x, y, w, h);
  }
  ctx.fill();
  // The sky's reflection along each panel's upper edge.
  ctx.strokeStyle = S.panelLight;
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  for (let i = 0; i < panels.length; i += 2) {
    const x = panels[i], y = panels[i + 1];
    if (x > rect.maxX || x + w < rect.minX || y > rect.maxY || y + h < rect.minY) continue;
    ctx.moveTo(x + 0.1, y + 0.25);
    ctx.lineTo(x + w - 0.1, y + 0.25);
  }
  ctx.stroke();
}
