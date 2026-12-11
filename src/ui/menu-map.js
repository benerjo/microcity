/**
 * The island map behind the start menu (canvas): land, coast and main roads of the
 * region (map-render.js), its towns, the player's garages, a pin per race (tier color, state ring, focus ring)
 * and the route of the focused race. The view fits the region into the screen space
 * left free by the menu panels.
 */
import { createMapView, decodeOverview, landRects, spreadPins } from '../gameplay/world-map.js';
import { drawMap, drawRacePin, MAP_STYLE } from '../render/map-render.js';
import { createProjection } from '../geo/projection.js';

export const MENU_MAP = {
  /** Pins closer than this on screen are laid side by side (px). */
  pinGapPx: 24,
  /** A click within this distance of a pin picks it (px). */
  pickPx: 14,
  /** Space kept around the fitted region (px). */
  marginPx: 30,
};

/**
 * @param {{ canvas: HTMLCanvasElement }} deps
 */
export function createMenuMap({ canvas }) {
  const ctx = canvas.getContext('2d');
  const view = createMapView({ minScale: 1e-5, maxScale: 1, openSpanM: 1000, pickPx: MENU_MAP.pickPx, arriveM: 0 });
  const data = { land: null, sea: [], roads: [], towns: [], pois: [], player: null, waypoint: null, hover: null, cursor: false, route: null };
  /** @type {any} */
  let source = null;
  let projection = null;
  /** @type {{ def: any, sx: number, sy: number, px?: number, py?: number, tier: number, state: string, tour: boolean, focus: boolean, featured: boolean, x: number, y: number }[]} */
  let pins = [];
  const insets = { left: 0, right: 0 };
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    view.w = w;
    view.h = h;
  }

  /** Fit the region (or the race starts) into the free part of the screen. */
  function fit() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const add = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
    const b = source?.region?.bbox;
    if (b) {
      const nw = projection.toWorld(b.north, b.west), se = projection.toWorld(b.south, b.east);
      add(nw.x, nw.y);
      add(se.x, se.y);
    } else {
      for (const p of pins) add(p.x, p.y);
      for (const t of data.towns) add(t.x, t.y);
      if (!Number.isFinite(minX)) add(0, 0);
      add(minX - 300, minY - 300);
      add(maxX + 300, maxY + 300);
    }
    const freeW = Math.max(100, view.w - insets.left - insets.right - 2 * MENU_MAP.marginPx);
    const freeH = Math.max(100, view.h - 2 * MENU_MAP.marginPx);
    view.scale = Math.min(freeW / Math.max(1, maxX - minX), freeH / Math.max(1, maxY - minY));
    const freeCenter = (insets.left + view.w - insets.right) / 2;
    view.x = (minX + maxX) / 2 - (freeCenter - view.w / 2) / view.scale;
    view.y = (minY + maxY) / 2;
  }

  const pt = { x: 0, y: 0 };

  function draw() {
    if (!projection) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap(ctx, view, data);
    for (const p of pins) {
      view.toScreen(p.x, p.y, pt);
      p.sx = pt.x;
      p.sy = pt.y;
    }
    spreadPins(pins, MENU_MAP.pinGapPx);
    for (const p of pins) if (!p.focus) drawRacePin(ctx, p.px, p.py, p);
    for (const p of pins) {
      if (!p.featured) continue;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillStyle = MAP_STYLE.focus;
      ctx.strokeText('Start here', p.px, p.py + 24);
      ctx.fillText('Start here', p.px, p.py + 24);
    }
    const f = pins.find((p) => p.focus);
    if (f) drawRacePin(ctx, f.px, f.py, f);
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

    /**
     * Race pins. @param {{ def: any, tier: number, state: string, featured: boolean }[]} list
     */
    setPins(list) {
      pins = list.map((r) => ({
        def: r.def, tier: r.tier, state: r.state, tour: !!r.def.tour, featured: r.featured, focus: false,
        ...projection.toWorld(r.def.waypoints[0][0], r.def.waypoints[0][1]), sx: 0, sy: 0,
      }));
    },

    /**
     * Focus a race: its pin ringed, its route drawn.
     * @param {any} def @param {{ points: number[][], loop: boolean } | null} route [lat, lon] points
     */
    setFocus(def, route) {
      for (const p of pins) p.focus = p.def === def;
      if (!route || route.points.length < 2) data.route = null;
      else {
        const pts = new Float32Array(route.points.length * 2);
        route.points.forEach(([lat, lon], i) => {
          projection.toWorld(lat, lon, pt);
          pts[i * 2] = pt.x;
          pts[i * 2 + 1] = pt.y;
        });
        data.route = { points: pts, loop: route.loop };
      }
      draw();
    },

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
      fit();
      draw();
    },

    /** The race whose pin is under a screen point, or null. */
    pinAt(sx, sy) {
      let best = null, bestD = MENU_MAP.pickPx;
      for (const p of pins) {
        const d = Math.hypot((p.px ?? p.sx) - sx, (p.py ?? p.sy) - sy);
        if (d < bestD) { bestD = d; best = p.def; }
      }
      return best;
    },

    draw,
  };
}
