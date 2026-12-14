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
 * What a roof looks like, from the building's OSM tags (osm/classify.js buildingLook):
 * its colour (tagged `roof:colour`, else by type: red tiles on houses and churches,
 * light concrete on flat roofs, metal on warehouses, glass on greenhouses) and its
 * detail: a ridge on pitched roofs (gabled, hipped), a dome on churches and mosques, and
 * the solar water heaters that crowd the flat roofs of Cyprus.
 * The look is computed once per building (cached by render/buildings.js); drawing it
 * costs one small path per building in view.
 */

export const ROOF_STYLE = {
  /** Untagged roofs: light concrete and stone, as before. */
  flat: ['#dfd0b1', '#d4c3a3', '#ead9b8', '#d0c3ac', '#e1caa0', '#d9ccb3', '#e6d5b5', '#c9bda6'],
  tiles: ['#c45b3a', '#b34c31', '#d07045', '#a74730', '#c86644'],
  metal: ['#a6b0b4', '#b7bfc1', '#9da8ad'],
  glass: ['#d8ece3', '#c5e0d4'],
  police: ['#9aaabd'],
  ruins: ['#aa9a7f', '#9d8e74'],
  /** Share of untagged houses (and churches) with a tiled pitched roof. */
  tiledHouses: 0.35,
  /** Share of flat residential roofs with solar water heaters. */
  heaters: 0.65,
  /** Ridges and hips only on roofs filling this share of their oriented box (not L or U shapes). */
  minBoxFill: 0.8,
  ridge: 'rgba(60, 30, 20, 0.55)',
  slopeShade: 'rgba(0, 0, 0, 0.13)',
  dome: '#e1d4b8',
  domeLight: 'rgba(255, 255, 255, 0.35)',
  panel: '#2e4057',
  panelFrame: '#cfd3d6',
  tank: '#ecebe6',
  /** Footprints (m², outer ring) that get details: sheds and malls stay plain. */
  minArea: 35,
  maxArea: 2500,
};

const PITCHED = new Set(['gabled', 'hipped', 'pyramidal', 'half-hipped', 'gambrel', 'mansard', 'saltbox', 'side_hipped']);
const HOUSES = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'villa', 'bungalow', 'farm']);
export const RESIDENTIAL = new Set(['', 'house', 'detached', 'semidetached_house', 'terrace', 'villa', 'bungalow', 'apartments', 'residential', 'dormitory', 'hotel']);
const METAL = new Set(['industrial', 'warehouse', 'factory', 'manufacture', 'hangar', 'storage_tank', 'barn', 'farm_auxiliary', 'carport', 'roof']);

/**
 * @param {any} f building feature ({ id, rings, kind, roof, roofColour, use })
 * @param {number} h stable hash of the id
 * @returns {{ colour: string, tiled: boolean, deco: ''|'ridge'|'hip'|'dome'|'heaters', frame: null | number[],
 *   heaters: Float32Array | null }}
 *   frame = [cx, cy, ux, uy, halfU, halfV] (oriented box along the longest wall);
 *   heaters = centres (x, y) of the solar water heaters, all on the roof
 */
export function roofLook(f, h, style = ROOF_STYLE) {
  const kind = f.kind || '';
  const roof = f.roof || '';
  const r01 = ((h >>> 8) & 1023) / 1024;
  const r02 = ((h >>> 18) & 1023) / 1024;
  const worship = f.use === 'church' || f.use === 'mosque';
  let tiled = PITCHED.has(roof) || ((HOUSES.has(kind) || worship) && !roof && r01 < style.tiledHouses);
  if (roof === 'flat') tiled = false;
  const pick = (list) => list[h % list.length];
  let colour = f.roofColour || '';
  if (!colour) {
    colour = kind === 'greenhouse' ? pick(style.glass)
      : kind === 'ruins' ? pick(style.ruins)
        : f.use === 'police' ? pick(style.police)
          : tiled ? pick(style.tiles)
            : METAL.has(kind) ? pick(style.metal) : pick(style.flat);
  }
  const ring = f.rings[0];
  const area = Math.abs(ringArea(ring));
  let deco = '';
  if (area >= style.minArea && area <= style.maxArea) {
    if (roof === 'dome' || roof === 'onion' || (worship && !roof)) deco = 'dome'; // Orthodox churches: a dome on tiles
    else if (tiled && ring.length <= 14) deco = roof === 'gabled' || roof === 'saltbox' || (!roof && r02 < 0.5) ? 'ridge' : 'hip';
    else if (!tiled && RESIDENTIAL.has(kind) && kind !== 'ruins' && !f.use && r02 < style.heaters) deco = 'heaters';
  }
  const frame = deco ? orientedFrame(ring) : null;
  let heaters = null;
  if (deco === 'heaters') {
    heaters = heaterSpots(f.rings, frame, h);
    if (!heaters.length) deco = '';
  } else if (deco) {
    // Concave footprints (L, U, courtyards): the box centre or a ridge would miss the roof.
    const fill = area / (4 * frame[4] * frame[5]);
    if (!onRoof(f.rings, frame[0], frame[1]) || (deco !== 'dome' && fill < style.minBoxFill)) deco = '';
  }
  return { colour, tiled, deco, frame: deco ? frame : null, heaters: deco === 'heaters' ? heaters : null };
}

/** Heater footprint around its centre (m): along the long axis (tank side included), across. */
const HEATER_HALF = [0.9, 1.1];

/**
 * Solar water heaters in a row along the long axis, on the side picked by bit 3 of the
 * hash (washing-lines.js keeps away from it): one per ~120 m² of roof, at most 4. A
 * heater that would stick out of the roof (concave footprints, courtyards) is dropped.
 * @returns {Float32Array} centres x, y
 */
function heaterSpots(rings, frame, h) {
  const [cx, cy, ux, uy, hu, hv] = frame;
  const n = Math.max(1, Math.min(4, Math.floor((hu * hv * 4) / 120)));
  if (hv * 2 < 3 || hu * 2 < n * 1.6) return new Float32Array(0);
  const vx = -uy, vy = ux;
  const offV = (((h >>> 3) & 1) ? 1 : -1) * Math.max(0, hv - 1.6);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * Math.max(0, 2 * hu - 2.4);
    const px = cx + ux * t + vx * offV, py = cy + uy * t + vy * offV;
    let ok = true;
    for (const su of [-1, 1]) {
      for (const sv of [-1, 1]) {
        const a = su * HEATER_HALF[0], b = sv * HEATER_HALF[1];
        if (!onRoof(rings, px + ux * a + vx * b, py + uy * a + vy * b)) ok = false;
      }
    }
    if (ok) out.push(px, py);
  }
  return new Float32Array(out);
}

/** Inside the outer ring and outside every hole (even-odd over all rings). */
export function onRoof(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0; i + 3 < ring.length; i += 2) {
      const ax = ring[i], ay = ring[i + 1], bx = ring[i + 2], by = ring[i + 3];
      if ((ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
    }
  }
  return inside;
}

/** Signed area of a closed flat ring. */
function ringArea(ring) {
  let a = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) a += ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
  return a / 2;
}

/** Box along the ring's longest edge: [cx, cy, ux, uy, halfU, halfV]. */
export function orientedFrame(ring) {
  let best = 0, ux = 1, uy = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const ex = ring[i + 2] - ring[i], ey = ring[i + 3] - ring[i + 1];
    const l = Math.hypot(ex, ey);
    if (l > best) { best = l; ux = ex / l; uy = ey / l; }
  }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i + 1 < ring.length; i += 2) {
    const u = ring[i] * ux + ring[i + 1] * uy, v = -ring[i] * uy + ring[i + 1] * ux;
    if (u < u0) u0 = u; if (u > u1) u1 = u;
    if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  return [cu * ux - cv * uy, cu * uy + cv * ux, ux, uy, (u1 - u0) / 2, (v1 - v0) / 2];
}

/**
 * Detail on a roof already filled, at its drawn height (roof point = p * k + (ox, oy)).
 * @param {CanvasRenderingContext2D} ctx @param {ReturnType<typeof roofLook>} look
 * @param {number} h id hash (heater layout) @param {number} k @param {number} ox @param {number} oy
 * @param {{ x: number, y: number }} light unit vector the light comes from
 */
export function drawRoofDetail(ctx, look, h, k, ox, oy, light, style = ROOF_STYLE) {
  const [cx0, cy0, ux, uy, hu, hv] = look.frame;
  const cx = cx0 * k + ox, cy = cy0 * k + oy;
  const vx = -uy, vy = ux;
  const U = hu * k, V = hv * k;
  if (look.deco === 'ridge' || look.deco === 'hip') {
    // Ridge along the long axis; hipped roofs stop it short of the ends.
    const inset = look.deco === 'hip' ? Math.min(V, U * 0.8) : 0;
    const ax = cx - ux * (U - inset), ay = cy - uy * (U - inset);
    const bx = cx + ux * (U - inset), by = cy + uy * (U - inset);
    // The slope turned away from the light is darker.
    const side = vx * light.x + vy * light.y > 0 ? -1 : 1;
    ctx.fillStyle = style.slopeShade;
    ctx.beginPath();
    ctx.moveTo(cx - ux * U, cy - uy * U);
    ctx.lineTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx + ux * U, cy + uy * U);
    ctx.lineTo(cx + ux * U + vx * V * side, cy + uy * U + vy * V * side);
    ctx.lineTo(cx - ux * U + vx * V * side, cy - uy * U + vy * V * side);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = style.ridge;
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    if (inset > 0) {
      for (let s = -1; s <= 1; s += 2) {
        ctx.moveTo(ax, ay); ctx.lineTo(cx - ux * U + vx * V * s, cy - uy * U + vy * V * s);
        ctx.moveTo(bx, by); ctx.lineTo(cx + ux * U + vx * V * s, cy + uy * U + vy * V * s);
      }
    }
    ctx.stroke();
  } else if (look.deco === 'dome') {
    const r = Math.min(U, V) * 0.55;
    ctx.fillStyle = style.dome;
    ctx.strokeStyle = style.ridge;
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = style.domeLight;
    ctx.beginPath();
    ctx.arc(cx + light.x * r * 0.35, cy + light.y * r * 0.35, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (look.deco === 'heaters') {
    // Spots laid out by roofLook (heaterSpots), all on the roof.
    const pw = 1 * k, pl = 2 * k, tw = 0.3 * k;
    const spots = look.heaters;
    for (let i = 0; i + 1 < spots.length; i += 2) {
      const px = spots[i] * k + ox, py = spots[i + 1] * k + oy;
      // Panel (dark, framed) with the white tank on its upper edge, facing south.
      ctx.save();
      ctx.translate(px, py);
      ctx.transform(ux, uy, vx, vy, 0, 0);
      ctx.fillStyle = style.panelFrame;
      ctx.fillRect(-pw / 2 - 0.08 * k, -pl / 2 - 0.08 * k, pw + 0.16 * k, pl + 0.16 * k);
      ctx.fillStyle = style.panel;
      ctx.fillRect(-pw / 2, -pl / 2, pw, pl);
      ctx.fillStyle = style.tank;
      ctx.fillRect(-pw / 2 - tw, -pl / 2, tw, pl);
      ctx.restore();
    }
  }
}
