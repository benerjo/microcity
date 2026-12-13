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
 * The island map behind the start menu (canvas): land, coast and main roads of the
 * region (map-render.js), its towns, the player's garages and the races.
 * - Island view: one pill per town with a race (its name and a dot per race, list
 *   order) in place of the town's label; tours as pins.
 * - A race focused: the view zooms (animated) onto its town and route, the town's
 *   races are pins (tier color, state ring, focus ring) laid out in list order, the
 *   other towns stay pills.
 * The view fits into the screen space left free by the menu panels. Pointing at a pin
 * or a pill highlights it.
 */
import { createMapView, decodeOverview, landRects, spreadPins, groupByTown } from '../gameplay/world-map.js';
import { drawMap, MAP_STYLE } from '../render/map-render.js';
import { drawRacePin, drawTownPill } from '../render/map-pins.js';
import { createProjection } from '../geo/projection.js';

export const MENU_MAP = {
  /** Pins closer than this on screen are laid side by side (px). */
  pinGapPx: 30,
  /** A click within this distance of a pin picks it (px). */
  pickPx: 14,
  /** Space kept around the fitted region (px). */
  marginPx: 30,
  /** Zoomed on a town: at least this much ground across (m), this much around the route. */
  townSpanM: 2500,
  townPadM: 250,
  /** Zoom animation (s). */
  zoomS: 0.25,
  /** Pin radius (px) at island scale, and its limits when zoomed in. */
  pinR: 9,
  pinMinR: 8,
  pinMaxR: 14,
};

/**
 * @param {{ canvas: HTMLCanvasElement }} deps
 */
export function createMenuMap({ canvas }) {
  const ctx = canvas.getContext('2d');
  const view = createMapView({ minScale: 1e-5, maxScale: 1, openSpanM: 1000, pickPx: MENU_MAP.pickPx, arriveM: 0 });
  const data = { land: null, sea: [], roads: [], towns: [], pois: [], player: null, waypoint: null, hover: null, cursor: false, route: null };
  /** Every town of the region (the drawn list leaves out those shown as pills). */
  let allTowns = [];
  /** @type {any} */
  let source = null;
  let projection = null;
  /** @type {{ def: any, sx: number, sy: number, px?: number, py?: number, tier: number, state: string, tour: boolean,
   *   focus: boolean, hover: boolean, featured: boolean, medal: number, title: string, x: number, y: number }[]} */
  let pins = [];
  /** @type {{ town: string, pins: any[] }[]} */
  let groups = [];
  /** Pills drawn last frame (picking): town, its pins, screen box. */
  let pills = [];
  let focusDef = null;
  let route = null;
  let overview = false;
  let hoverKey = null;
  const insets = { left: 0, right: 0 };
  let dpr = 1;
  let islandScale = 1;
  let anim = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    view.w = w;
    view.h = h;
  }

  /** The view showing a world box in the free part of the screen. */
  function viewFor(minX, minY, maxX, maxY) {
    const freeW = Math.max(100, view.w - insets.left - insets.right - 2 * MENU_MAP.marginPx);
    const freeH = Math.max(100, view.h - 2 * MENU_MAP.marginPx);
    const scale = Math.min(freeW / Math.max(1, maxX - minX), freeH / Math.max(1, maxY - minY));
    const freeCenter = (insets.left + view.w - insets.right) / 2;
    return { scale, x: (minX + maxX) / 2 - (freeCenter - view.w / 2) / scale, y: (minY + maxY) / 2 };
  }

  /** The whole region (or every race start). */
  function islandView() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const add = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    const b = source?.region?.bbox;
    if (b) {
      const nw = projection.toWorld(b.north, b.west), se = projection.toWorld(b.south, b.east);
      add(nw.x, nw.y);
      add(se.x, se.y);
    } else {
      for (const p of pins) add(p.x, p.y);
      for (const t of allTowns) add(t.x, t.y);
      if (!Number.isFinite(minX)) add(0, 0);
      add(minX - 300, minY - 300);
      add(maxX + 300, maxY + 300);
    }
    return viewFor(minX, minY, maxX, maxY);
  }

  /** The focused race's town: its race starts and the focused route. */
  function townView() {
    const town = groupOf(focusDef);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const add = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    for (const p of town ? town.pins : []) if (!focusDef.tour || p.def === focusDef) add(p.x, p.y);
    const pts = data.route?.points;
    if (pts) for (let i = 0; i < pts.length; i += 2) add(pts[i], pts[i + 1]);
    const pad = MENU_MAP.townPadM;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const half = Math.max(MENU_MAP.townSpanM, maxX - minX + 2 * pad, maxY - minY + 2 * pad) / 2;
    return viewFor(cx - half, cy - half, cx + half, cy + half);
  }

  function groupOf(def) {
    return def ? groups.find((g) => g.pins.some((p) => p.def === def)) || null : null;
  }

  /** Move the view to the island or the focused town (animated unless `now`). */
  function aim(now = false) {
    if (!projection) return;
    const island = islandView();
    islandScale = island.scale;
    const target = focusDef && !overview ? townView() : island;
    if (now || !anim && Math.abs(Math.log(target.scale / view.scale)) < 1e-3 && Math.hypot(target.x - view.x, target.y - view.y) * target.scale < 1) {
      anim = null;
      Object.assign(view, target);
      draw();
      return;
    }
    const from = { scale: view.scale, x: view.x, y: view.y };
    const t0 = performance.now();
    const step = (t) => {
      if (anim !== token) return;
      const k = Math.min(1, (t - t0) / 1000 / MENU_MAP.zoomS);
      const e = k * k * (3 - 2 * k);
      view.scale = Math.exp(Math.log(from.scale) + (Math.log(target.scale) - Math.log(from.scale)) * e);
      // Keep the screen point moving straight: interpolate the center at the scale.
      view.x = from.x + (target.x - from.x) * e;
      view.y = from.y + (target.y - from.y) * e;
      draw();
      if (k < 1) requestAnimationFrame(step); else anim = null;
    };
    const token = {};
    anim = token;
    requestAnimationFrame(step);
  }

  const pt = { x: 0, y: 0 };

  function pinRadius() {
    const r = MENU_MAP.pinR * Math.pow(view.scale / islandScale, 0.15);
    return Math.max(MENU_MAP.pinMinR, Math.min(MENU_MAP.pinMaxR, r));
  }

  function draw() {
    if (!projection) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const focusTown = overview ? null : groupOf(focusDef);
    const pillTowns = new Set(groups.filter((g) => g.town && g !== focusTown).map((g) => g.town));
    data.towns = allTowns.filter((t) => !pillTowns.has(t.label));
    drawMap(ctx, view, data);
    for (const p of pins) {
      view.toScreen(p.x, p.y, pt);
      p.sx = pt.x;
      p.sy = pt.y;
    }
    // Pins: the focused town's and the tours'; the other towns as pills.
    const shown = pins.filter((p) => p.tour || groupOf(p.def) === focusTown);
    spreadPins(shown, MENU_MAP.pinGapPx);
    pills = [];
    for (const g of groups) {
      if (!g.town || g === focusTown) continue;
      const t = allTowns.find((o) => o.label === g.town);
      let x, y;
      if (t) {
        view.toScreen(t.x, t.y, pt);
        x = pt.x;
        y = pt.y - 22;
      } else {
        x = g.pins.reduce((a, p) => a + p.sx, 0) / g.pins.length;
        y = g.pins.reduce((a, p) => a + p.sy, 0) / g.pins.length;
      }
      pills.push({ g, ...drawTownPill(ctx, x, y, g.town, g.pins, hoverKey === g.town) });
    }
    const r = pinRadius();
    for (const p of shown) p.hover = hoverKey === p.def;
    for (const p of shown) if (!p.focus) drawRacePin(ctx, p.px, p.py, p, r);
    for (const p of shown) {
      if (!p.featured) continue;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillStyle = MAP_STYLE.focus;
      ctx.strokeText('Start here', p.px, p.py + r * 2.7);
      ctx.fillText('Start here', p.px, p.py + r * 2.7);
    }
    const f = shown.find((p) => p.focus);
    if (f) drawRacePin(ctx, f.px, f.py, f, r);
  }

  /** What is under a screen point: a pin's race, or a pill (its town's first open race). */
  function hit(sx, sy) {
    let best = null, bestD = MENU_MAP.pickPx;
    for (const p of pins) {
      if (p.px === undefined || !(p.tour || groupOf(p.def) === (overview ? null : groupOf(focusDef)))) continue;
      const d = Math.hypot(p.px - sx, p.py - sy);
      if (d < bestD) { bestD = d; best = { key: p.def, def: p.def }; }
    }
    if (best) return best;
    for (const q of pills) {
      if (sx < q.x0 || sx > q.x1 || sy < q.y0 || sy > q.y1) continue;
      const open = q.g.pins.find((p) => p.state !== 'locked') || q.g.pins[0];
      return { key: q.g.town, def: open.def };
    }
    return null;
  }

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const h = hit(e.clientX - rect.left, e.clientY - rect.top);
    const key = h ? h.key : null;
    canvas.style.cursor = h ? 'pointer' : '';
    if (key === hoverKey) return;
    hoverKey = key;
    canvas.title = h ? (typeof key === 'string' ? key : pins.find((p) => p.def === key)?.title || '') : '';
    draw();
  });
  canvas.addEventListener('mouseleave', () => {
    if (hoverKey === null) return;
    hoverKey = null;
    draw();
  });

  return {
    /** The region: projection, land, towns, and (loaded once) its coast and main roads. */
    setSource(src) {
      if (src === source) return;
      source = src;
      projection = createProjection(src.center);
      data.land = src.region?.rows ? landRects(src.region.rows, projection) : null;
      allTowns = (src.region?.places || []).map((p) => ({ ...projection.toWorld(p.lat, p.lon), label: p.label }));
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

    /**
     * Race pins, in list order.
     * @param {{ def: any, tier: number, state: string, featured: boolean, medal?: number, title?: string }[]} list
     */
    setPins(list) {
      pins = list.map((r) => ({
        def: r.def, tier: r.tier, state: r.state, tour: !!r.def.tour, featured: r.featured, focus: false, hover: false,
        medal: r.medal || 0, title: r.title || '',
        ...projection.toWorld(r.def.waypoints[0][0], r.def.waypoints[0][1]), sx: 0, sy: 0,
      }));
      groups = groupByTown(pins);
      focusDef = null;
      route = null;
    },

    /**
     * Focus a race: its pin ringed, its route drawn, the view on its town.
     * @param {any} def @param {{ points: number[][], loop: boolean } | null} shape [lat, lon] points
     */
    setFocus(def, shape) {
      const moved = def !== focusDef;
      focusDef = def;
      for (const p of pins) p.focus = p.def === def;
      if (!shape || shape.points.length < 2) data.route = null;
      else {
        const pts = new Float32Array(shape.points.length * 2);
        shape.points.forEach(([lat, lon], i) => {
          projection.toWorld(lat, lon, pt);
          pts[i * 2] = pt.x;
          pts[i * 2 + 1] = pt.y;
        });
        data.route = { points: pts, loop: shape.loop };
      }
      if (moved || shape !== route) aim();
      route = shape;
      draw();
    },

    /** Island overview (true) or zoomed on the focused race's town. */
    setOverview(on) {
      overview = on;
      aim();
    },
    get overview() { return overview; },

    /**
     * The player's garages (green houses: races in their town cost half the fee).
     * @param {{ lat: number, lon: number, label: string }[]} list
     */
    setGarages(list) {
      data.pois = list.map((g) => ({ kind: 'garage', mine: true, label: g.label, ...projection.toWorld(g.lat, g.lon) }));
    },

    /** Screen space taken by the menu panels on the left and right (px). */
    layout(left, right) {
      insets.left = left;
      insets.right = right;
      resize();
      aim(true);
    },

    /** The race under a screen point (a pin, or a town pill's first open race), or null. */
    pinAt(sx, sy) {
      return hit(sx, sy)?.def || null;
    },

    draw,
  };
}
