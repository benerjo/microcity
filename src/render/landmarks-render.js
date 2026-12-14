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
 * Landmarks of the discovery career (M21), drawn in world meters on the ground where a
 * car stops: race-style circles with icons for dealers, workshops, homes and police.
 */
import { insideRings } from '../world/scenery.js';
import { MAP_STYLE } from './map-render.js';
import { drawMarkerCircle, RACE_STYLE } from './race-render.js';

export const LANDMARKS = {
  workshop: '#24486e',
  tuning: '#c8641e',
  saleBoard: '#c23b2e',
  home: '#50c878',
  roofMatchM: 15,
  roofMarkM: 3,
  roofColours: { police: '#315b9c', workshop: '#24486e', dealer: MAP_STYLE.dealer, home: '#36895a' },
  roofLetters: { police: 'P', workshop: 'W', dealer: 'D', home: 'H' },
};

let marksBuildings = null, marksPlaces = null, marksProjection = null;
let cachedMarks = new Map();

/** Match interactive places to nearby building footprints, cached while the world is unchanged.
 * @param {any[]} buildings @param {import('../gameplay/discovery.js').Place[]} places
 * @param {{ toWorld: (lat: number, lon: number) => { x: number, y: number } }} projection
 * @returns {Map<any, { kind: string, x: number, y: number }>}
 */
export function placeRoofMarks(buildings, places, projection) {
  if (buildings === marksBuildings && places === marksPlaces && projection === marksProjection) return cachedMarks;
  marksBuildings = buildings; marksPlaces = places; marksProjection = projection;
  cachedMarks = new Map();
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const b of buildings) {
    bounds.minX = Math.min(bounds.minX, b.bbox.minX);
    bounds.minY = Math.min(bounds.minY, b.bbox.minY);
    bounds.maxX = Math.max(bounds.maxX, b.bbox.maxX);
    bounds.maxY = Math.max(bounds.maxY, b.bbox.maxY);
  }
  for (const p of places) {
    if (!['police', 'home', 'dealer', 'workshop'].includes(p.kind)) continue;
    const loc = p.garage ? projection.toWorld(p.garage.lat, p.garage.lon) : p;
    if (loc.x < bounds.minX - LANDMARKS.roofMatchM || loc.x > bounds.maxX + LANDMARKS.roofMatchM ||
        loc.y < bounds.minY - LANDMARKS.roofMatchM || loc.y > bounds.maxY + LANDMARKS.roofMatchM) continue;
    let best = null, bestD = LANDMARKS.roofMatchM;
    for (const b of buildings) {
      if ((b.layer || 0) < 0) continue;
      const box = b.bbox;
      const dx = Math.max(box.minX - loc.x, 0, loc.x - box.maxX);
      const dy = Math.max(box.minY - loc.y, 0, loc.y - box.maxY);
      const d = Math.hypot(dx, dy);
      if (d > bestD) continue;
      const inside = insideRings(b.rings, loc.x, loc.y);
      const x = inside ? loc.x : (box.minX + box.maxX) / 2;
      const y = inside ? loc.y : (box.minY + box.maxY) / 2;
      if (!inside && !insideRings(b.rings, x, y)) continue;
      best = { building: b, x, y }; bestD = d;
      if (inside) break;
    }
    if (best && !cachedMarks.has(best.building)) {
      cachedMarks.set(best.building, { kind: p.kind, x: best.x, y: best.y });
    }
  }
  return cachedMarks;
}

/** Draw a place badge clipped to the already constructed roof path.
 * @param {CanvasRenderingContext2D} ctx @param {{kind: string, x: number, y: number}} mark
 * @param {number} k @param {number} ox @param {number} oy
 */
export function drawRoofMark(ctx, mark, k, ox, oy) {
  const x = mark.x * k + ox, y = mark.y * k + oy;
  ctx.save();
  ctx.clip('evenodd');
  ctx.fillStyle = LANDMARKS.roofColours[mark.kind];
  ctx.beginPath();
  ctx.arc(x, y, LANDMARKS.roofMarkM * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${LANDMARKS.roofMarkM * 1.3 * k}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(LANDMARKS.roofLetters[mark.kind], x, y);
  ctx.restore();
}

function wrench(ctx) {
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = '#f2f2f2';
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2.5);
  ctx.lineTo(0, -0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -1.5, 1.1, Math.PI * 0.25, Math.PI * 1.75, true);
  ctx.stroke();
}

function carIcon(ctx) {
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(-2, -3, 4, 6, 0.8);
  ctx.fill();
  ctx.fillStyle = '#29333b';
  ctx.fillRect(-1.5, -1.7, 3, 1.5);
  ctx.fillRect(-1.5, 1, 3, 0.8);
}

function houseIcon(ctx) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(-2, -0.5, 4, 3.5);
  ctx.beginPath();
  ctx.moveTo(-2.8, -0.5);
  ctx.lineTo(0, -3);
  ctx.lineTo(2.8, -0.5);
  ctx.closePath();
  ctx.fill();
}

function policeIcon(ctx) {
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(-2.5, -3);
  ctx.lineTo(2.5, -3);
  ctx.lineTo(2, 1.5);
  ctx.lineTo(0, 3.2);
  ctx.lineTo(-2, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = LANDMARKS.roofColours.police;
  ctx.font = 'bold 4px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', 0, -0.2);
}

/**
 * @param {CanvasRenderingContext2D} ctx camera transform applied
 * @param {import('../gameplay/discovery.js').Place[]} places
 * @param {(propertyId: string) => boolean} owns
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {number} [t] animation time in seconds
 */
export function drawLandmarks(ctx, places, owns, rect, t = 0) {
  const m = RACE_STYLE.markerRadius;
  for (const p of places) {
    if (p.kind === 'town' || p.kind === 'race') continue;
    if (p.x < rect.minX - m || p.x > rect.maxX + m || p.y < rect.minY - m || p.y > rect.maxY + m) continue;
    let colour;
    if (p.kind === 'home') colour = owns(p.property.id) ? LANDMARKS.home : LANDMARKS.saleBoard;
    else if (p.kind === 'workshop') colour = p.garage?.tuning ? LANDMARKS.tuning : LANDMARKS.workshop;
    else if (p.kind === 'dealer') colour = MAP_STYLE.dealer;
    else if (p.kind === 'police') colour = LANDMARKS.roofColours.police;
    else continue;
    drawMarkerCircle(ctx, p.x, p.y, colour, t);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'home') houseIcon(ctx);
    else if (p.kind === 'workshop') wrench(ctx);
    else if (p.kind === 'dealer') carIcon(ctx);
    else policeIcon(ctx);
    ctx.restore();
  }
}
