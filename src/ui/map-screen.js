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
 * Map screen (DOM + canvas): a light map of the region with its points of interest
 * (races, tours, garages: for sale, or yours with the dealer inside), where the player
 * sets a waypoint; the game then shows the straight-line direction to it. Opened with M
 * or a click on the minimap; the game is paused while it is open.
 *
 * Places never seen are under a fog. Fast travel (T) goes to visited places and owned
 * homes, free: the car lands on a nearby road (not while racing or wanted).
 *
 * Keyboard: arrows / WASD move the map (Shift: faster), + / - zoom, Enter sets the
 * waypoint at the crosshair (snapped to a point of interest near it), T travels there
 * (Enter confirms, Esc cancels), Delete clears the waypoint, C centers on the car, M or
 * Esc closes. Mouse: click sets the waypoint, wheel zooms, drag moves the map.
 */
import { formatGeo } from '../geo/projection.js';
import { createMapView, decodeOverview, landRects, pickPoi, WORLD_MAP_CONFIG } from '../gameplay/world-map.js';
import { chunkBBox, parseChunkKey, chunkKey } from '../geo/chunks.js';
import { drawMap, MAP_STYLE } from '../render/map-render.js';
import { createMapList } from './map-list.js';
import { createMapFilter } from '../gameplay/map-filter.js';

export const MAP_SCREEN = {
  /** Keyboard pan per key press (px), ×3 with Shift. */
  panPx: 90,
  zoomStep: 1.4,
  /** A press-and-move beyond this (px) is a drag, not a click. */
  dragPx: 5,
};

const HELP = '<b>Arrows</b> move · <b>+ / −</b> zoom · <b>Enter</b> or click: marker · '
  + '<b>Delete</b> / <b>Backspace</b> clear marker · <b>T</b> travel to a visited place · '
  + '<b>F</b> filter · <b>L</b> places &amp; travel · <b>C</b> my car · <b>M</b> / <b>Esc</b> close';

/**
 * @param {{ el: HTMLElement, waypoint: ReturnType<import('../gameplay/world-map.js').createWaypoint>,
 *   context: () => { source: any, projection: any, player: any, roads: any[] },
 *   pois: (projection: any) => any[], onClose?: () => void,
 *   explored?: () => ({ keys: Set<string>, has: (lat: number, lon: number) => boolean } | null),
 *   travel?: { check: () => string, go: (lat: number, lon: number) => Promise<string> } }} deps
 *   context: the running game; pois: points of interest in world meters
 *   ({ kind: 'race' | 'tour' | 'garage' | 'police', x, y, label, detail, locked?, mine? });
 *   explored: the places seen (gameplay/explored.js); travel: check gives '' or why
 *   travelling is not possible now, go moves the car ('' or why it failed);
 *   counts: found / total places per
 *   kind (the discovery log, ui/map-list.js)
 */
export function createMapScreen({ el, waypoint, context, pois, onClose = () => {}, explored = () => null, travel = null, counts = () => ({}) }) {
  const canvas = document.createElement('canvas');
  const info = document.createElement('div');
  info.className = 'info';
  const help = document.createElement('div');
  help.className = 'help';
  help.innerHTML = HELP;
  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'Map';
  const legend = document.createElement('div');
  legend.className = 'legend';
  const S = MAP_STYLE;
  /** Legend entries: [test on every POI, colour, label, filter group]; only those present
   * show. An entry with a group is a toggle: a click shows or hides its group. */
  const LEGEND = [
    [() => true, S.player, 'You', ''],
    [(p) => p.kind === 'race' && !p.locked, S.race, 'Race', 'race'],
    [(p) => p.kind === 'race' && p.locked, S.raceLocked, 'Race (locked)', 'race'],
    [(p) => p.kind === 'tour', S.tour, 'Tour', 'race'],
    [(p) => p.kind === 'garage' && !p.mine, S.garage, 'Home for sale', 'home'],
    [(p) => p.kind === 'garage' && p.mine, S.myGarage, 'Your home', 'home'],
    [(p) => p.kind === 'dealer', S.dealer, 'Car dealer', 'dealer'],
    [(p) => p.kind === 'workshop' && !p.tuning, S.workshop, 'Workshop', 'workshop'],
    [(p) => p.kind === 'workshop' && p.tuning, S.tuning, 'Tuning shop', 'workshop'],
    [(p) => p.kind === 'police', S.police, 'Police station', 'police'],
    [(p) => p.kind === 'unknown', S.unknown, 'Places left (?)', 'unknown'],
  ];
  function updateLegend() {
    const rows = LEGEND.filter(([test, , , group]) => !group || allPois.some(test));
    legend.innerHTML = rows.map(([, c, label, group]) => (group
      ? `<div class="toggle${filter.isShown(group) ? '' : ' off'}" data-group="${group}"><i style="background:${c}"></i>${label}</div>`
      : `<div><i style="background:${c}"></i>${label}</div>`)).join('')
      + (data.waypoint ? `<div><i style="background:${S.waypoint}"></i>Marker</div>` : '')
      + (data.route ? `<div><i class="line" style="background:${S.route}"></i>Race route</div>` : '')
      + (data.seen ? '<div><i style="background:#6d7178"></i>Not explored yet</div>' : '')
      + '<div class="hint"><b>F</b> or click: filter</div>';
  }
  // Which kinds of places are drawn (gameplay/map-filter.js); kept while the game runs.
  const filter = createMapFilter();
  /** Every POI; data.pois holds those the filter shows. */
  let allPois = [];
  function applyFilter() {
    data.pois = allPois.filter((p) => filter.shows(p));
    if (data.hover && !data.pois.includes(data.hover)) data.hover = null;
    title.textContent = `${data.route ? 'Map · race route' : 'Map'}${filter.label ? ` · ${filter.label}` : ''}`;
  }
  /** The filter changed: redraw, the list follows a single kind. */
  function filtered(fromList = false) {
    applyFilter();
    if (!fromList) list.setFilter(filter.mode);
    draw();
  }
  legend.addEventListener('click', (e) => {
    const row = /** @type {HTMLElement} */ (e.target).closest?.('[data-group]');
    if (!row) return;
    filter.toggle(row.dataset.group);
    filtered();
  });
  // The discovery log: Enter on a place sets the marker there and centres the map on it.
  const list = createMapList({
    onFilter(key) {
      filter.only(key === 'all' ? null : key);
      filtered(true);
    },
    onPick(poi) {
      const geo = game.projection.toGeo(poi.x, poi.y);
      waypoint.set(geo.lat, geo.lon, poi.label);
      view.x = poi.x;
      view.y = poi.y;
      draw();
    },
    onTravel: travel ? (poi) => {
      list.toggle();
      askTravel(poi);
      draw();
    } : null,
  });
  el.append(canvas, title, legend, info, help, list.el);
  el.tabIndex = 0;
  const ctx = canvas.getContext('2d');
  const view = createMapView();

  let open = false;
  let overviewDoc = null;
  let overviewLoading = null;
  let decodedFor = null;
  const data = { land: null, sea: [], roads: [], towns: [], pois: [], player: null, waypoint: null, hover: null, cursor: true, route: null, seen: null };
  let game = null;
  let drag = null;
  /** A travel waiting for Enter ({ lat, lon, label }), its refusal or progress text. */
  let confirm = null;
  let travelNote = '';
  let travelling = false;

  /** Explored chunks as world rectangles, merged along each row: [x, y, w, h, ...]. */
  function seenRects(projection) {
    const ex = explored();
    if (!ex) return null;
    const rows = new Map();
    for (const k of ex.keys) {
      const { iy, ix } = parseChunkKey(k);
      if (!rows.has(iy)) rows.set(iy, []);
      rows.get(iy).push(ix);
    }
    const out = [];
    for (const [iy, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i++) {
        let j = i;
        while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
        const a = chunkBBox(chunkKey(iy, xs[i])), b = chunkBBox(chunkKey(iy, xs[j]));
        const nw = projection.toWorld(a.north, a.west), se = projection.toWorld(b.south, b.east);
        out.push(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
        i = j;
      }
    }
    return out;
  }

  /** Main roads and coast: the region's overview, or (fixtures) the loaded streets. */
  function decode(projection) {
    if (overviewDoc) {
      const o = decodeOverview(overviewDoc, projection);
      data.roads = o.roads;
      data.sea = o.sea;
      return;
    }
    const rank = { motorway: 0, trunk: 1, primary: 2, secondary: 3 };
    data.roads = (game.roads || []).filter((r) => r.drivable).map((r) => ({ rank: rank[r.cls] ?? 3, points: r.points }));
    data.sea = [];
  }

  function prepare() {
    game = context();
    const { source, projection, player } = game;
    if (decodedFor !== projection || !overviewDoc) {
      decodedFor = projection;
      data.land = source?.region?.rows ? landRects(source.region.rows, projection) : null;
      data.towns = (source?.region?.places || []).map((p) => ({ ...projection.toWorld(p.lat, p.lon), label: p.label }));
      decode(projection);
    }
    allPois = pois(projection);
    applyFilter();
    list.set(allPois, counts());
    data.player = player ? { x: player.x, y: player.y, angle: player.angle } : null;
    data.route = game.route || null;
    data.seen = seenRects(projection);
    if (!overviewDoc && !overviewLoading && source?.loadOverview) {
      overviewLoading = source.loadOverview().then((doc) => {
        overviewDoc = doc;
        decodedFor = null;
        if (open) { prepare(); draw(); }
      }, (err) => console.warn('Map overview unavailable:', err.message));
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = el.clientWidth, h = el.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    view.w = w;
    view.h = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);

  function draw() {
    if (!open) return;
    const t = waypoint.target;
    data.waypoint = t ? game.projection.toWorld(t.lat, t.lon) : null;
    drawMap(ctx, view, data);
    updateLegend();
    const lines = [];
    if (confirm) {
      lines.push(`Travel to <b>${esc(confirm.label)}</b>? <b>Enter</b> travel · <b>Esc</b> cancel`);
    } else if (travelNote) {
      lines.push(esc(travelNote));
    }
    if (data.hover) lines.push(`<b>${esc(data.hover.label)}</b> · ${esc(data.hover.detail)}`);
    if (t && data.player && !confirm) {
      const d = Math.hypot(data.waypoint.x - data.player.x, data.waypoint.y - data.player.y);
      if (d >= 25) lines.push(`Marker: ${esc(t.label || 'set')} · ${km(d)} as the crow flies`);
    }
    if (data.player) {
      const g = game.projection.toGeo(data.player.x, data.player.y);
      lines.push(`You are at ${formatGeo(g.lat, g.lon)}`);
    }
    if (!overviewDoc && overviewLoading) lines.push('Loading the island map…');
    info.innerHTML = lines.join('<br>');
    info.hidden = !lines.length;
  }

  /** Waypoint at a screen point, snapped to a point of interest near it. */
  function setWaypointAt(sx, sy) {
    const poi = pickPoi(data.pois, view, sx, sy, WORLD_MAP_CONFIG);
    const w = poi || view.toWorld(sx, sy);
    const geo = game.projection.toGeo(w.x, w.y);
    waypoint.set(geo.lat, geo.lon, poi ? poi.label : '');
    data.hover = poi;
    draw();
  }

  function hoverAt(sx, sy) {
    const poi = pickPoi(data.pois, view, sx, sy, WORLD_MAP_CONFIG);
    if (poi !== data.hover) { data.hover = poi; return true; }
    return false;
  }

  /** Where T travels: a POI at the marker, else one under the crosshair. */
  function travelTarget() {
    const t = waypoint.target;
    const w = t ? game.projection.toWorld(t.lat, t.lon) : null;
    const marked = w && allPois.find((p) => p.label === t.label && Math.hypot(p.x - w.x, p.y - w.y) < 1);
    const poi = marked || pickPoi(data.pois, view, view.w / 2, view.h / 2, WORLD_MAP_CONFIG);
    if (!poi?.visited) return null;
    return { ...game.projection.toGeo(poi.x, poi.y), label: poi.label };
  }

  function askTravel(selected = null) {
    if (!travel || travelling) return;
    confirm = null;
    travelNote = travel.check();
    if (travelNote) return;
    confirm = selected
      ? (selected.visited ? { ...game.projection.toGeo(selected.x, selected.y), label: selected.label } : null)
      : travelTarget();
    if (!confirm) travelNote = selected
      ? `${selected.label} is not available for fast travel. Visit it first.`
      : 'Choose a visited place or an owned home for fast travel. Press L for the places list.';
  }

  async function doTravel() {
    const target = confirm;
    confirm = null;
    travelling = true;
    travelNote = `Travelling to ${target.label}…`;
    draw();
    let why;
    try {
      why = await travel.go(target.lat, target.lon);
    } catch (err) {
      console.error('Fast travel failed:', err);
      why = 'Fast travel failed: could not load the destination.';
    }
    travelling = false;
    travelNote = why;
    if (!why) close();
    else draw();
  }

  function clearMarker() {
    travelNote = waypoint.target ? 'Marker cleared.' : 'No marker to clear.';
    waypoint.clear();
  }

  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // not a game key while the map is open
    if (confirm && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape')) {
      e.preventDefault();
      if (e.code === 'Escape') { confirm = null; draw(); } else doTravel();
      return;
    }
    travelNote = '';
    if (list.key(e.code)) { e.preventDefault(); return; }
    if (e.code === 'KeyL') { e.preventDefault(); list.toggle(); return; }
    const step = MAP_SCREEN.panPx * (e.shiftKey ? 3 : 1);
    const keys = {
      ArrowLeft: () => view.pan(-step, 0), KeyA: () => view.pan(-step, 0),
      ArrowRight: () => view.pan(step, 0), KeyD: () => view.pan(step, 0),
      ArrowUp: () => view.pan(0, -step), KeyW: () => view.pan(0, -step),
      ArrowDown: () => view.pan(0, step), KeyS: () => view.pan(0, step),
      Equal: () => view.zoomAt(MAP_SCREEN.zoomStep), NumpadAdd: () => view.zoomAt(MAP_SCREEN.zoomStep),
      Minus: () => view.zoomAt(1 / MAP_SCREEN.zoomStep), Digit6: () => view.zoomAt(1 / MAP_SCREEN.zoomStep),
      NumpadSubtract: () => view.zoomAt(1 / MAP_SCREEN.zoomStep),
      Enter: () => setWaypointAt(view.w / 2, view.h / 2), NumpadEnter: () => setWaypointAt(view.w / 2, view.h / 2),
      Delete: clearMarker, Backspace: clearMarker,
      KeyC: () => { if (data.player) { view.x = data.player.x; view.y = data.player.y; } },
      KeyT: () => askTravel(),
      KeyF: () => { filter.cycle(); filtered(); },
      KeyM: close, Escape: close,
    };
    const fn = keys[e.code];
    if (!fn) return;
    e.preventDefault();
    fn();
    if (!open) return;
    data.cursor = true;
    hoverAt(view.w / 2, view.h / 2);
    draw();
  });

  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.moved || Math.hypot(dx, dy) > MAP_SCREEN.dragPx) {
        drag.moved = true;
        view.pan(-dx, -dy);
        drag.x = e.clientX;
        drag.y = e.clientY;
        draw();
      }
      return;
    }
    data.cursor = false;
    if (hoverAt(e.clientX - r.left, e.clientY - r.top)) draw();
  });
  canvas.addEventListener('pointerup', (e) => {
    const r = canvas.getBoundingClientRect();
    if (drag && !drag.moved) setWaypointAt(e.clientX - r.left, e.clientY - r.top);
    drag = null;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    view.zoomAt(e.deltaY < 0 ? MAP_SCREEN.zoomStep : 1 / MAP_SCREEN.zoomStep, e.clientX - r.left, e.clientY - r.top);
    draw();
  }, { passive: false });
  window.addEventListener('resize', () => { if (open) { resize(); draw(); } });

  function close() {
    if (!open || travelling) return;
    open = false;
    if (list.active) list.toggle();
    confirm = null;
    travelNote = '';
    el.hidden = true;
    onClose();
  }

  return {
    get open() { return open; },
    show() {
      if (open) return;
      game = context();
      if (!game.projection) return;
      open = true;
      el.hidden = false;
      resize();
      prepare();
      const p = data.player || { x: 0, y: 0 };
      view.open(p.x, p.y, view.w, view.h);
      applyFilter();
      data.hover = null;
      data.cursor = true;
      el.focus();
      draw();
    },
    close,
  };
}
