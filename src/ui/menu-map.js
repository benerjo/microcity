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
 * The island map behind the start menu (canvas, dimmed by styles.css): land, coast and
 * main roads of the region (map-render.js), its towns and the player's homes. The view
 * fits the region into the screen space left free by the menu panel.
 */
import { createMapView, decodeOverview, landRects } from '../gameplay/world-map.js';
import { drawMap } from '../render/map-render.js';
import { createProjection } from '../geo/projection.js';

export const MENU_MAP = {
  /** Space kept around the fitted region (px). */
  marginPx: 30,
};

/**
 * @param {{ canvas: HTMLCanvasElement }} deps
 */
export function createMenuMap({ canvas }) {
  const ctx = canvas.getContext('2d');
  const view = createMapView({ minScale: 1e-5, maxScale: 1, openSpanM: 1000, pickPx: 14, arriveM: 0 });
  const data = { land: null, sea: [], roads: [], towns: [], pois: [], player: null, waypoint: null, hover: null, cursor: false, route: null };
  /** @type {any} */
  let source = null;
  let projection = null;
  let insetLeft = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    view.w = w;
    view.h = h;
  }

  /** The whole region in the free part of the screen. */
  function fit() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const add = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    const b = source?.region?.bbox;
    if (b) {
      const nw = projection.toWorld(b.north, b.west), se = projection.toWorld(b.south, b.east);
      add(nw.x, nw.y);
      add(se.x, se.y);
    } else {
      add(0, 0);
      for (const t of data.towns) add(t.x, t.y);
      for (const p of data.pois) add(p.x, p.y);
      minX -= 1000; minY -= 1000; maxX += 1000; maxY += 1000;
    }
    const freeW = Math.max(100, view.w - insetLeft - 2 * MENU_MAP.marginPx);
    const freeH = Math.max(100, view.h - 2 * MENU_MAP.marginPx);
    view.scale = Math.min(freeW / Math.max(1, maxX - minX), freeH / Math.max(1, maxY - minY));
    view.x = (minX + maxX) / 2 - ((insetLeft + view.w) / 2 - view.w / 2) / view.scale;
    view.y = (minY + maxY) / 2;
  }

  function draw() {
    if (!projection) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap(ctx, view, data);
  }

  return {
    /** The region: projection, land, towns, and (loaded once) its coast and main roads. */
    setSource(src) {
      if (src === source) return;
      source = src;
      projection = createProjection(src.center);
      data.land = src.region?.rows ? landRects(src.region.rows, projection) : null;
      data.towns = (src.region?.places || []).map((p) => ({ ...projection.toWorld(p.lat, p.lon), label: p.label }));
      data.roads = [];
      data.sea = [];
      src.loadOverview?.().then((doc) => {
        if (source !== src) return;
        const o = decodeOverview(doc, projection);
        data.roads = o.roads;
        data.sea = o.sea;
        draw();
      }, (err) => console.warn('Menu map: no overview:', err.message));
    },

    /** The player's homes (green houses). @param {{ lat: number, lon: number, label: string }[]} list */
    setHomes(list) {
      data.pois = list.map((g) => ({ kind: 'garage', mine: true, label: g.label, ...projection.toWorld(g.lat, g.lon) }));
    },

    /** Screen width taken by the menu panel on the left (px). */
    layout(left) {
      insetLeft = left;
      resize();
      if (!projection) return;
      fit();
      draw();
    },
  };
}
