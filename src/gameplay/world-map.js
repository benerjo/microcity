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
 * The map screen's data and math, in world meters: the region's main roads
 * (overview.json, tools/region_overview.py) and land (region.json rows), the view
 * (center, scale, pan, zoom, screen <-> world), picking the point of interest under the
 * cursor, and the waypoint the player sets (straight-line bearing and distance, not a
 * route). Pure (no DOM).
 */
import { CHUNK_DEG } from '../geo/chunks.js';

export const WORLD_MAP_CONFIG = {
  /** Zoom limits (pixels per meter): from the whole island to a few streets. */
  minScale: 0.004,
  maxScale: 0.5,
  /** Opening view: this many meters across the screen's short side (the streets
   * around the car, not the island). */
  openSpanM: 3000,
  /** A point of interest is picked within this many pixels of the cursor. */
  pickPx: 16,
  /** The waypoint is reached within this distance (m) and cleared. */
  arriveM: 25,
};

/** Points [lat0, lon0, dlat, dlon, ...] (1e-5 degrees) from index `from` -> world meters. */
function decodePoints(r, from, projection) {
  const n = (r.length - from) / 2;
  const points = new Float32Array(n * 2);
  let lat = 0, lon = 0;
  for (let i = 0; i < n; i++) {
    lat += r[from + i * 2];
    lon += r[from + 1 + i * 2];
    const p = projection.toWorld(lat / 1e5, lon / 1e5);
    points[i * 2] = p.x;
    points[i * 2 + 1] = p.y;
  }
  return points;
}

/**
 * Overview in world meters: main roads, and the sea rings of the coastal chunks.
 * @param {{ classes: string[], roads: number[][], sea?: number[][] }} doc overview.json
 * @param {{ toWorld: (lat: number, lon: number) => { x: number, y: number } }} projection
 * @returns {{ roads: { cls: string, rank: number, points: Float32Array }[], sea: Float32Array[] }}
 *   rank: index in doc.classes (0 = motorway); sea: rings, filled even-odd over the land
 */
export function decodeOverview(doc, projection) {
  const roads = (doc.roads || []).map((r) => ({ cls: doc.classes[r[0]], rank: r[0], points: decodePoints(r, 1, projection) }));
  const sea = (doc.sea || []).map((r) => decodePoints(r, 0, projection));
  return { roads, sea };
}

/**
 * Land as rectangles in world meters, one per run of land chunks in a row (region.json
 * `rows`: { iy: [[ixFirst, ixLast], ...] }).
 * @returns {Float32Array} x, y, w, h per rectangle
 */
export function landRects(rows, projection, chunkDeg = CHUNK_DEG) {
  const out = [];
  for (const [iyKey, runs] of Object.entries(rows || {})) {
    const iy = Number(iyKey);
    for (const [first, last] of runs) {
      const nw = projection.toWorld((iy + 1) * chunkDeg, first * chunkDeg);
      const se = projection.toWorld(iy * chunkDeg, (last + 1) * chunkDeg);
      out.push(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
    }
  }
  return new Float32Array(out);
}

/**
 * A pannable, zoomable view of the map.
 * @param {typeof WORLD_MAP_CONFIG} [config]
 */
export function createMapView(config = WORLD_MAP_CONFIG) {
  const clampScale = (s) => Math.max(config.minScale, Math.min(config.maxScale, s));
  return {
    /** World point at the screen center (meters). */
    x: 0,
    y: 0,
    /** Pixels per meter. */
    scale: 0.15,
    /** Screen size (CSS pixels). */
    w: 1,
    h: 1,
    /** @param {number} x @param {number} y center @param {number} w @param {number} h screen size */
    open(x, y, w, h) {
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.scale = Math.max(config.minScale, Math.min(config.maxScale, Math.min(w, h) / config.openSpanM));
    },
    /** Screen pixel of a world point. */
    toScreen(wx, wy, out = { x: 0, y: 0 }) {
      out.x = this.w / 2 + (wx - this.x) * this.scale;
      out.y = this.h / 2 + (wy - this.y) * this.scale;
      return out;
    },
    /** World point of a screen pixel. */
    toWorld(sx, sy, out = { x: 0, y: 0 }) {
      out.x = this.x + (sx - this.w / 2) / this.scale;
      out.y = this.y + (sy - this.h / 2) / this.scale;
      return out;
    },
    /** Move the view by screen pixels. */
    pan(dxPx, dyPx) {
      this.x += dxPx / this.scale;
      this.y += dyPx / this.scale;
    },
    /** Zoom by a factor, keeping the world point under screen pixel (sx, sy) in place. */
    zoomAt(factor, sx = this.w / 2, sy = this.h / 2) {
      const before = this.toWorld(sx, sy);
      this.scale = clampScale(this.scale * factor);
      const after = this.toWorld(sx, sy);
      this.x += before.x - after.x;
      this.y += before.y - after.y;
    },
    /** World rectangle in view (for culling). */
    rect(out = { minX: 0, minY: 0, maxX: 0, maxY: 0 }) {
      out.minX = this.x - this.w / 2 / this.scale;
      out.maxX = this.x + this.w / 2 / this.scale;
      out.minY = this.y - this.h / 2 / this.scale;
      out.maxY = this.y + this.h / 2 / this.scale;
      return out;
    },
  };
}

/**
 * Pins too close to read on screen (races of one town on the island map) side by side:
 * pins within `gapPx` of a group join it, and each group is laid out in a row centered
 * on its mean position, in the pins' order (the menu list's). Sets `px`, `py` (screen
 * pixels) on every pin.
 * @param {{ sx: number, sy: number, px?: number, py?: number }[]} pins sx, sy: true position
 * @param {number} gapPx
 */
export function spreadPins(pins, gapPx) {
  /** @type {{ x: number, y: number, pins: any[] }[]} */
  const groups = [];
  for (const p of pins) {
    const g = groups.find((q) => q.pins.some((o) => Math.hypot(o.sx - p.sx, o.sy - p.sy) < gapPx));
    if (g) g.pins.push(p); else groups.push({ x: 0, y: 0, pins: [p] });
  }
  for (const g of groups) {
    const n = g.pins.length;
    g.x = g.pins.reduce((a, p) => a + p.sx, 0) / n;
    g.y = g.pins.reduce((a, p) => a + p.sy, 0) / n;
    g.pins.forEach((p, i) => {
      p.px = g.x + (i - (n - 1) / 2) * gapPx;
      p.py = g.y;
    });
  }
  return pins;
}

/**
 * The point of interest closest to a screen pixel, within `pickPx`.
 * @template {{ x: number, y: number }} P
 * @param {P[]} pois @param {ReturnType<typeof createMapView>} view
 * @returns {P | null}
 */
export function pickPoi(pois, view, sx, sy, config = WORLD_MAP_CONFIG) {
  let best = null, bestD = config.pickPx;
  const p = { x: 0, y: 0 };
  for (const poi of pois) {
    view.toScreen(poi.x, poi.y, p);
    const d = Math.hypot(p.x - sx, p.y - sy);
    if (d <= bestD) { best = poi; bestD = d; }
  }
  return best;
}

/**
 * Straight-line direction and distance from a point to a target.
 * @returns {{ angle: number, dist: number }} angle in radians (0 = east, y down)
 */
export function bearingTo(x, y, tx, ty) {
  return { angle: Math.atan2(ty - y, tx - x), dist: Math.hypot(tx - x, ty - y) };
}

/**
 * The player's waypoint, kept in latitude / longitude so it survives a new game start
 * (each start has its own projection).
 */
export function createWaypoint(config = WORLD_MAP_CONFIG) {
  /** @type {{ lat: number, lon: number, label: string } | null} */
  let target = null;
  /** Result of from(), reused. */
  const info = { angle: 0, dist: 0, arrived: false, x: 0, y: 0, label: '' };
  return {
    get target() { return target; },
    /** @param {number} lat @param {number} lon @param {string} [label] */
    set(lat, lon, label = '') { target = { lat, lon, label }; },
    clear() { target = null; },
    /**
     * Bearing and distance from the car (the same object every call), or null without a
     * waypoint. Clears it on arrival (`arrived` is then true once).
     * @param {{ toWorld: (lat: number, lon: number) => { x: number, y: number } }} projection
     * @param {{ x: number, y: number }} car
     */
    from(projection, car) {
      if (!target || !projection || !car) return null;
      const p = projection.toWorld(target.lat, target.lon);
      info.x = p.x;
      info.y = p.y;
      info.angle = Math.atan2(p.y - car.y, p.x - car.x);
      info.dist = Math.hypot(p.x - car.x, p.y - car.y);
      info.label = target.label;
      info.arrived = info.dist <= config.arriveM;
      if (info.arrived) target = null;
      return info;
    },
  };
}

/**
 * Pins grouped by town (in first-seen order, pins in their order). Tours stand alone.
 * @template {{ def: { town?: string, tour?: boolean } }} P
 * @param {P[]} pins @returns {{ town: string, pins: P[] }[]}
 */
export function groupByTown(pins) {
  const groups = [];
  for (const p of pins) {
    const town = p.def.tour ? '' : p.def.town || '';
    let g = town ? groups.find((q) => q.town === town) : null;
    if (!g) groups.push((g = { town, pins: [] }));
    g.pins.push(p);
  }
  return groups;
}
