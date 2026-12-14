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
 * car stops: a dealer's forecourt flags (in its maker's colour once the makers are in,
 * else a colour of its own), a workshop's wrench pad on the road (orange at a tuning
 * shop), a home's "for sale" board, or a green house for a home the player owns.
 */
import { insideRings } from '../world/scenery.js';

export const LANDMARKS = {
  /** Dealer flag colours when the dealer has no maker colour. */
  flagColours: ['#d8343f', '#2f6fd6', '#f0b429', '#2fa86b', '#8a4fd8'],
  padM: 4.2,
  workshop: '#24486e',
  tuning: '#c8641e',
  saleBoard: '#c23b2e',
  home: '#50c878',
  roofMatchM: 15,
  roofMarkM: 3,
  roofColours: { police: '#315b9c', workshop: '#24486e', dealer: '#b84036', home: '#36895a' },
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

/** @param {string} id */
function hash(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function flags(ctx, x, y, angle, colour, t) {
  // Three poles across the forecourt, each with a pennant waving in the breeze.
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let i = -1; i <= 1; i++) {
    const px = x - s * i * 3, py = y + c * i * 3;
    ctx.fillStyle = '#d9d9d9';
    ctx.beginPath();
    ctx.arc(px, py, 0.18, 0, Math.PI * 2);
    ctx.fill();
    const wave = Math.sin(t * 4 + i) * 0.35;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 2.2, py - 0.5 + wave);
    ctx.lineTo(px + 0.1, py - 1.1);
    ctx.closePath();
    ctx.fill();
  }
}

function wrenchPad(ctx, x, y, angle, tuning) {
  const h = LANDMARKS.padM / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = tuning ? LANDMARKS.tuning : LANDMARKS.workshop;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.roundRect(-h, -h, 2 * h, 2 * h, 0.6);
  ctx.fill();
  ctx.globalAlpha = 1;
  // The wrench: a handle and an open jaw.
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = '#f2f2f2';
  ctx.lineWidth = 0.45;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 1.2);
  ctx.lineTo(0, -0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -0.9, 0.6, Math.PI * 0.25, Math.PI * 1.75, true);
  ctx.stroke();
  ctx.restore();
}

function saleBoard(ctx, x, y) {
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(x - 0.1, y - 0.2, 0.2, 0.9);
  ctx.fillStyle = LANDMARKS.saleBoard;
  ctx.fillRect(x - 1.2, y - 1.1, 2.4, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 0.95, y - 0.75, 1.9, 0.3);
}

function house(ctx, x, y) {
  ctx.fillStyle = 'rgba(80, 200, 120, 0.25)';
  ctx.strokeStyle = LANDMARKS.home;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = LANDMARKS.home;
  ctx.fillRect(x - 1.6, y - 0.6, 3.2, 2.4);
  ctx.beginPath();
  ctx.moveTo(x - 2.2, y - 0.5);
  ctx.lineTo(x, y - 2.6);
  ctx.lineTo(x + 2.2, y - 0.5);
  ctx.closePath();
  ctx.fill();
}

/**
 * @param {CanvasRenderingContext2D} ctx camera transform applied
 * @param {import('../gameplay/discovery.js').Place[]} places
 * @param {(propertyId: string) => boolean} owns
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {number} t seconds (the flags wave)
 */
export function drawLandmarks(ctx, places, owns, rect, t) {
  const m = 8;
  for (const p of places) {
    if (p.kind === 'town' || p.kind === 'race') continue;
    if (p.x < rect.minX - m || p.x > rect.maxX + m || p.y < rect.minY - m || p.y > rect.maxY + m) continue;
    if (p.kind === 'home') {
      if (owns(p.property.id)) house(ctx, p.x, p.y);
      else saleBoard(ctx, p.x, p.y);
    } else if (p.kind === 'workshop') {
      wrenchPad(ctx, p.x, p.y, p.garage?.entry?.[2] || 0, !!p.garage?.tuning);
    } else if (p.kind === 'dealer') {
      const colour = p.colour || LANDMARKS.flagColours[hash(p.id) % LANDMARKS.flagColours.length];
      flags(ctx, p.x, p.y, p.garage?.entry?.[2] || 0, colour, t);
    }
  }
}
