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
 * Minimap, north up, on its own small canvas. The map (water, parks, buildings, roads) is
 * rendered at low resolution into a cache canvas covering `cacheM` around a center, and
 * re-rendered only when the player gets near its edge or the map changed (throttled).
 * Each frame blits the cache and draws the player arrow.
 */
import { drawPoliceBadge } from './map-render.js';

export const MINIMAP_CONFIG = {
  /** Meters shown across the minimap. */
  viewM: 500,
  /** Meters covered by the cache canvas (re-centered when the view nears its edge). */
  cacheM: 1400,
  /** Map changes are redrawn at most this often (seconds). */
  redrawEveryS: 1,
  minRoadPx: 1.4,
  /** Race start markers farther than this (meters) get no rim indicator. */
  markerRangeM: 3000,
  colors: {
    background: '#5f5b54',
    water: '#3b6a94',
    green: '#5d7f47',
    building: '#8a8174',
    road: '#d8d4cc',
    majorRoad: '#f0d890',
    player: '#ff4030',
    route: '#ffd640',
    marker: '#ff9a1f',
    waypoint: '#ff4fd8',
    /** Property markers: for sale, owned. */
    home: '#4696ff',
    myHome: '#50c878',
    /** Rival dots by car color. */
    rivals: { blue: '#5a9cff', green: '#58d070', purple: '#b585ff', black: '#d8d8d8' },
    frame: 'rgba(0, 0, 0, 0.55)',
  },
};

const GREEN = new Set(['grass', 'park', 'forest', 'pitch']);
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']);

/**
 * Is the view square (center x, y, half size h) still inside the cache square?
 * @returns {boolean}
 */
export function cacheCovers(cacheX, cacheY, cacheHalf, x, y, h) {
  return Math.abs(x - cacheX) + h <= cacheHalf && Math.abs(y - cacheY) + h <= cacheHalf;
}

/**
 * @param {HTMLCanvasElement} canvas the visible minimap canvas
 * @param {{ createCanvas?: (w: number, h: number) => any, config?: typeof MINIMAP_CONFIG }} [opts]
 */
export function createMinimap(canvas, { createCanvas = defaultCanvas, config = MINIMAP_CONFIG } = {}) {
  const C = config;
  let cache = null;
  let cacheX = 0, cacheY = 0, scale = 1; // px per meter in the cache
  let dirty = true;
  let lastDraw = -Infinity;
  const stats = { redraws: 0 };

  function renderCache(world, x, y) {
    const px = canvas.width;
    scale = px / C.viewM;
    const size = Math.ceil(C.cacheM * scale);
    if (!cache || cache.width !== size) cache = createCanvas(size, size);
    const ctx = cache.getContext('2d');
    cacheX = x; cacheY = y;
    const half = C.cacheM / 2;
    const minX = x - half, minY = y - half, maxX = x + half, maxY = y + half;
    const inside = (b) => b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.colors.background;
    ctx.fillRect(0, 0, size, size);
    ctx.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);
    for (const f of world.list('areas')) {
      const color = f.cls === 'water' || f.cls === 'sea' ? C.colors.water : GREEN.has(f.cls) ? C.colors.green : null;
      if (!color || !inside(f.bbox)) continue;
      ctx.fillStyle = color;
      fillRings(ctx, f.rings);
    }
    ctx.fillStyle = C.colors.building;
    for (const f of world.list('buildings')) if (inside(f.bbox)) fillRings(ctx, f.rings);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const f of world.list('roads')) {
      if (!f.drivable || f.tunnel || !inside(f.bbox)) continue;
      ctx.strokeStyle = MAJOR.has(f.cls) ? C.colors.majorRoad : C.colors.road;
      ctx.lineWidth = Math.max(f.width, C.minRoadPx / scale);
      const p = f.points;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.stroke();
    }
    dirty = false;
    stats.redraws++;
  }

  return {
    stats,
    /** The map changed (chunk loaded/unloaded): redraw soon. */
    invalidate() { dirty = true; },
    reset() { dirty = true; cache = null; },

    /**
     * @param {any} world
     * @param {number} x @param {number} y player position (meters)
     * @param {number} angle player heading (radians)
     * @param {number} now seconds
     * @param {{ route?: any, gate?: { x: number, y: number }, markers?: { x: number, y: number }[],
     *   cars?: { x: number, y: number, color?: string }[], police?: { x: number, y: number, siren?: boolean }[],
     *   homes?: { x: number, y: number, mine?: boolean }[], waypoint?: { x: number, y: number } | null }} [overlay]
     *   race route and next gate, or race start markers (off-view ones point from the rim);
     *   homes: properties (houses in view; owned ones also point from the rim);
     *   stations: police stations (badges in view only)
     */
    draw(world, x, y, angle, now, overlay) {
      const half = C.viewM / 2;
      // The canvas was resized (HUD scale): the cached map has the old scale.
      if (cache && Math.abs(scale - canvas.width / C.viewM) > 1e-9) cache = null;
      const moved = !cache || !cacheCovers(cacheX, cacheY, C.cacheM / 2, x, y, half * Math.SQRT2);
      if (moved || (dirty && now - lastDraw >= C.redrawEveryS)) {
        renderCache(world, x, y);
        lastDraw = now;
      }
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2);
      ctx.clip();
      const cacheHalfPx = (C.cacheM / 2) * scale;
      ctx.drawImage(cache, w / 2 - cacheHalfPx - (x - cacheX) * scale, h / 2 - cacheHalfPx - (y - cacheY) * scale);
      if (overlay) drawOverlay(ctx, overlay, x, y, scale, w, h, C, now);
      ctx.restore();
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.colors.frame;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2);
      ctx.stroke();
      // Player arrow.
      const s = w / 30;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle);
      ctx.fillStyle = C.colors.player;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(1.6 * s, 0);
      ctx.lineTo(-1.1 * s, 1.1 * s);
      ctx.lineTo(-0.5 * s, 0);
      ctx.lineTo(-1.1 * s, -1.1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}

/** Race route, next gate and start markers, in minimap pixels around the player. */
function drawOverlay(ctx, overlay, x, y, scale, w, h, C, now) {
  const sx = (wx) => w / 2 + (wx - x) * scale;
  const sy = (wy) => h / 2 + (wy - y) * scale;
  const r = overlay.route;
  if (r) {
    const p = r.points;
    ctx.strokeStyle = C.colors.route;
    ctx.lineWidth = Math.max(2, w / 70);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    // Only the segments near the view (a tour's route spans the whole island).
    const reach = Math.max(w, h) / scale;
    let pen = false;
    for (let i = 2; i < p.length; i += 2) {
      const near = Math.max(Math.abs(p[i] - x), Math.abs(p[i + 1] - y)) < reach
        || Math.max(Math.abs(p[i - 2] - x), Math.abs(p[i - 1] - y)) < reach;
      if (!near) { pen = false; continue; }
      if (!pen) ctx.moveTo(sx(p[i - 2]), sy(p[i - 1]));
      ctx.lineTo(sx(p[i]), sy(p[i + 1]));
      pen = true;
    }
    ctx.stroke();
  }
  if (overlay.gate) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx(overlay.gate.x), sy(overlay.gate.y), w / 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  const rim = w / 2 - w / 25;
  for (const st of overlay.stations || []) {
    const mx = sx(st.x) - w / 2, my = sy(st.y) - h / 2;
    if (Math.hypot(mx, my) <= rim) drawPoliceBadge(ctx, w / 2 + mx, h / 2 + my, w / 14);
  }
  for (const m of overlay.homes || []) {
    let mx = sx(m.x) - w / 2, my = sy(m.y) - h / 2;
    const d = Math.hypot(mx, my);
    if (d > rim && (!m.mine || Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) > C.markerRangeM)) continue;
    if (d > rim) { mx *= rim / d; my *= rim / d; }
    drawHouse(ctx, w / 2 + mx, h / 2 + my, w / 26, m.mine ? C.colors.myHome : C.colors.home);
  }
  if (overlay.waypoint) {
    // The player's waypoint: a diamond, pinned to the rim when out of view.
    let mx = sx(overlay.waypoint.x) - w / 2, my = sy(overlay.waypoint.y) - h / 2;
    const d = Math.hypot(mx, my);
    if (d > rim) { mx *= rim / d; my *= rim / d; }
    const s = w / 22, cx = w / 2 + mx, cy = h / 2 + my;
    ctx.fillStyle = C.colors.waypoint;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Police in view: flashing red / blue squares.
  const flash = Math.floor(now * 4) % 2 === 0;
  for (const car of overlay.police || []) {
    const mx = sx(car.x) - w / 2, my = sy(car.y) - h / 2;
    if (Math.hypot(mx, my) > rim) continue;
    const s = w / 30;
    ctx.fillStyle = car.siren ? (flash ? '#ff3a30' : '#3a6aff') : '#e8e8ff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.fillRect(w / 2 + mx - s / 2, h / 2 + my - s / 2, s, s);
    ctx.strokeRect(w / 2 + mx - s / 2, h / 2 + my - s / 2, s, s);
  }
  // Rivals: dots, pinned to the rim when out of view.
  for (const car of overlay.cars || []) {
    let mx = sx(car.x) - w / 2, my = sy(car.y) - h / 2;
    const d = Math.hypot(mx, my);
    if (d > rim) { mx *= rim / d; my *= rim / d; }
    ctx.fillStyle = C.colors.rivals[car.color] || '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(w / 2 + mx, h / 2 + my, w / 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const m of overlay.markers || []) {
    if (Math.abs(m.x - x) > C.markerRangeM || Math.abs(m.y - y) > C.markerRangeM) continue;
    let mx = sx(m.x) - w / 2, my = sy(m.y) - h / 2;
    const d = Math.hypot(mx, my);
    ctx.fillStyle = C.colors.marker;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (d <= rim) {
      ctx.arc(w / 2 + mx, h / 2 + my, w / 32, 0, Math.PI * 2);
    } else {
      // Off view: a small triangle on the rim pointing at it.
      const ux = mx / d, uy = my / d, s = w / 28;
      mx = w / 2 + ux * rim; my = h / 2 + uy * rim;
      ctx.moveTo(mx + ux * s, my + uy * s);
      ctx.lineTo(mx - uy * s * 0.7 - ux * s * 0.5, my + ux * s * 0.7 - uy * s * 0.5);
      ctx.lineTo(mx + uy * s * 0.7 - ux * s * 0.5, my - ux * s * 0.7 - uy * s * 0.5);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }
}

/** A small house (walls and roof) centered on x, y, s wide. */
function drawHouse(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y + s * 0.5);
  ctx.lineTo(x - s * 0.5, y - s * 0.05);
  ctx.lineTo(x - s * 0.7, y - s * 0.05);
  ctx.lineTo(x, y - s * 0.65);
  ctx.lineTo(x + s * 0.7, y - s * 0.05);
  ctx.lineTo(x + s * 0.5, y - s * 0.05);
  ctx.lineTo(x + s * 0.5, y + s * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function fillRings(ctx, rings) {
  ctx.beginPath();
  for (const r of rings) {
    ctx.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
    ctx.closePath();
  }
  ctx.fill('evenodd');
}

function defaultCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
