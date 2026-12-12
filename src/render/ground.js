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
 * Static ground layer: areas (textured: ground-detail.js), water, roads (with manholes and
 * patches), barriers, building shadows, tree shadows, drawn
 * with a cached Path2D per feature. Rendered into tiles by ground-tiles.js.
 * Must be called with the camera transform applied (units = meters).
 */

import { BUILDING_STYLE } from './buildings.js';
import { drawTreeShadows } from './trees.js';
import { offsetPolyline } from '../core/geometry.js';
import { cachedStreetLayout } from '../world/street-layout.js';
import { cachedRoadJoins, taperOutline, capped } from '../world/road-joins.js';
import { drawIslands } from './islands-render.js';
import { drawMarkings } from './markings-render.js';
import { drawRoadDetail, drawAreaTexture, drawBays } from './ground-detail.js';
import { cachedScenery, SCENERY_CONFIG } from '../world/scenery.js';
import { drawPowerShadows } from './power-render.js';
import { drawEnergy } from './energy-render.js';
import { drawPiers } from './boats-render.js';

export const STYLE = {
  background: '#77736b',
  areas: {
    landuse: '#6f6b63',
    grass: '#6c8f4e',
    park: '#5f8a48',
    pitch: '#4f8f55',
    forest: '#3f6b38',
    sand: '#c9b27c',
    parking: '#666569',
    pedestrian: '#8d877c',
    marketplace: '#958e82',
    water: '#3b6a94',
    sea: '#356592',
  },
  waterway: '#3b6a94',
  roadCasing: '#2c2c2e',
  sidewalk: '#9a948a',
  bridgeEdge: '#8d8a84',
  marking: 'rgba(236, 234, 222, 0.75)',
  tunnelEdge: 'rgba(30, 30, 32, 0.6)',
  /** One asphalt for every class: two greys met in seams and round patches at junctions
   * (the class shows in width, kerb lines and markings; the minimap colours it). */
  road: '#4d4d52',
  path: '#a39882',
  rail: '#3d3533',
  barrier: '#2a2622',
  /** Walls and fences are solid: a light core inside a dark edge reads on any ground. */
  barrierCore: { wall: '#d2c8b4', fence: '#c9c4b8', hedge: '#4f7f3c' },
  treeRow: 'rgba(48, 90, 40, 0.8)',
  building: '#b0a593',
  buildingEdge: '#6d655a',
  poi: '#e0b040',
};

/** Areas are drawn in this order (later on top). */
const AREA_ORDER = ['sea', 'landuse', 'grass', 'forest', 'park', 'pitch', 'sand', 'parking', 'pedestrian', 'marketplace', 'water'];
const CASING = 1.2; // meters added around drivable roads
const SHADOW_STEPS = [0.5, 1];
const SIDEWALK = 2;     // meters of sidewalk on each side
const BRIDGE_EDGE = 0.8; // meters of parapet on each side
const MARK_WIDTH = 0.15;
const DASH = [3, 5];    // lane dashes, meters
const TUNNEL_DASH = [2, 2];
/** Solid barriers: core at least this wide (m), edge this much wider (m), and never
 * thinner on screen than these device pixels (they block the car: they must show). */
const BARRIER = { minCoreM: 0.4, edgeM: 0.25, minCorePx: 2, minEdgePx: 1.5 };

/** @type {WeakMap<object, Path2D>} lane markings per road (offset polylines) */
const markings = new WeakMap();

/** @type {WeakMap<Float32Array[], Path2D>} */
const markingPaths = new WeakMap();

/** Lane separators (cut at junctions, road-joins.js) as one path. @param {Float32Array[]} lines */
function markingsPath(lines) {
  let p = markingPaths.get(lines);
  if (!p) {
    p = new Path2D();
    for (const pts of lines) {
      p.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    }
    markingPaths.set(lines, p);
  }
  return p;
}

/** @type {WeakMap<object, Map<number, Path2D>>} taper outlines per pad */
const taperPaths = new WeakMap();

function taperPath(t, pad) {
  let m = taperPaths.get(t);
  if (!m) taperPaths.set(t, (m = new Map()));
  let p = m.get(pad);
  if (!p) {
    p = new Path2D();
    const o = taperOutline(t, pad);
    p.moveTo(o[0], o[1]);
    for (let i = 2; i < o.length; i += 2) p.lineTo(o[i], o[i + 1]);
    p.closePath();
    m.set(pad, p);
  }
  return p;
}

/**
 * Joins of this layer grown by pad (road-joins.js): tapers where the width changes and,
 * on the ground, the end discs of the roads stroked with flat ends.
 */
function fillJoins(ctx, joins, layer, pad, rect, onlySidewalk) {
  for (const t of joins.tapers) {
    if (t.layer !== layer || (onlySidewalk && !t.sidewalk) || !visible(t.bbox, rect, 10)) continue;
    ctx.fill(taperPath(t, pad));
  }
  if (layer !== 0) return;
  ctx.beginPath();
  for (const c of joins.caps) {
    const r = c.r + pad;
    if ((onlySidewalk && !c.sidewalk) || c.x + r < rect.minX || c.x - r > rect.maxX || c.y + r < rect.minY || c.y - r > rect.maxY) continue;
    ctx.moveTo(c.x + r, c.y);
    ctx.arc(c.x, c.y, r, 0, 2 * Math.PI);
  }
  ctx.fill();
}

/** A way's stroke: its own polyline, or the one short of its narrowed ends (road-joins.js). */
function roadPath(f, joins) {
  const t = joins.trimmed.get(f);
  if (!t) return linePath(f);
  let p = trimmedPaths.get(t);
  if (!p) {
    p = new Path2D();
    p.moveTo(t[0], t[1]);
    for (let i = 2; i < t.length; i += 2) p.lineTo(t[i], t[i + 1]);
    trimmedPaths.set(t, p);
  }
  return p;
}
/** @type {WeakMap<Float32Array, Path2D>} */
const trimmedPaths = new WeakMap();

/** Tunnel walls: both edges of the road, dashed. */
function edgesPath(f) {
  let p = markings.get(f);
  if (!p) {
    p = new Path2D();
    for (const side of [-1, 1]) {
      const pts = offsetPolyline(f.points, (side * f.width) / 2);
      p.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    }
    markings.set(f, p);
  }
  return p;
}

/**
 * Draw roads[i0..i1), all on the same layer: bridge shadows, sidewalks, footways,
 * casings, surfaces, markings; tunnels as faint surfaces with dashed walls.
 */
function drawRoadLayer(ctx, roads, i0, i1, rect) {
  let drawn = 0;
  const layer = roads[i0].layer;
  const elevated = layer > 0;
  const joins = cachedRoadJoins(roads);
  const pad = 2 * SIDEWALK + BRIDGE_EDGE;
  const vis = (f) => visible(f.bbox, rect, f.width + pad);

  if (elevated) {
    const S = BUILDING_STYLE;
    ctx.save();
    ctx.translate(-S.light.x * 2.5, -S.light.y * 2.5);
    ctx.strokeStyle = S.shadow;
    for (let i = i0; i < i1; i++) {
      const f = roads[i];
      if (f.tunnel || !vis(f)) continue;
      ctx.lineWidth = f.width + (f.drivable ? 2 * BRIDGE_EDGE : 0);
      ctx.stroke(linePath(f));
    }
    ctx.restore();
  }

  ctx.strokeStyle = STYLE.sidewalk;
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.sidewalk || f.tunnel || !vis(f)) continue;
    ctx.lineWidth = f.width + 2 * SIDEWALK;
    ctx.lineCap = capped(f) ? 'butt' : 'round';
    ctx.stroke(roadPath(f, joins));
  }
  ctx.fillStyle = STYLE.sidewalk;
  fillJoins(ctx, joins, layer, SIDEWALK, rect, true);

  ctx.strokeStyle = STYLE.path;
  ctx.lineCap = 'round';
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (f.drivable || !vis(f)) continue;
    ctx.globalAlpha = f.tunnel ? 0.3 : 1;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }

  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || f.tunnel || !vis(f)) continue;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = f.bridge ? STYLE.bridgeEdge : STYLE.roadCasing;
    ctx.lineWidth = f.width + (f.bridge ? 2 * BRIDGE_EDGE : CASING);
    ctx.lineCap = capped(f) ? 'butt' : 'round';
    ctx.stroke(roadPath(f, joins));
  }
  ctx.fillStyle = STYLE.roadCasing;
  fillJoins(ctx, joins, layer, CASING / 2, rect, false);
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || !vis(f)) continue;
    ctx.globalAlpha = f.tunnel ? 0.25 : 1;
    ctx.strokeStyle = STYLE.road;
    ctx.lineWidth = f.width;
    ctx.lineCap = capped(f) ? 'butt' : 'round';
    ctx.stroke(roadPath(f, joins));
    drawn++;
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = STYLE.road;
  fillJoins(ctx, joins, layer, 0, rect, false);
  if (layer === 0) drawIslands(ctx, joins.islands, rect, STYLE.areas.grass);

  ctx.lineCap = 'butt';
  ctx.strokeStyle = STYLE.marking;
  ctx.lineWidth = MARK_WIDTH;
  ctx.setLineDash(DASH);
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || f.tunnel || f.lanes < 2 || f.width < 5 || !vis(f)) continue;
    const lines = joins.markings.get(f);
    if (lines && lines.length) ctx.stroke(markingsPath(lines));
  }
  ctx.strokeStyle = STYLE.tunnelEdge;
  ctx.lineWidth = 0.4;
  ctx.setLineDash(TUNNEL_DASH);
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || !f.tunnel || !vis(f)) continue;
    ctx.stroke(edgesPath(f));
  }
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  return drawn;
}

/**
 * Draw again the raised ways (layer > 0: bridges, footbridges) in view, over what
 * passes below them (cars under an overpass are drawn before the decks).
 * @param {CanvasRenderingContext2D} ctx
 * @param {any[]} roads world roads, sorted by layer
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @returns {boolean} something was drawn
 */
export function drawRaisedRoads(ctx, roads, rect) {
  let i = roads.length;
  while (i > 0 && roads[i - 1].layer > 0) i--;
  let any = false;
  for (let k = i; k < roads.length && !any; k++) any = visible(roads[k].bbox, rect, roads[k].width + 6);
  if (!any) return false;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let j = i; j < roads.length;) {
    const layer = roads[j].layer;
    let e = j;
    while (e < roads.length && roads[e].layer === layer) e++;
    drawRoadLayer(ctx, roads, j, e, rect);
    j = e;
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  return true;
}

/** @type {WeakMap<object, Path2D>} */
const paths = new WeakMap();

function ringsPath(f) {
  let p = paths.get(f);
  if (!p) {
    p = new Path2D();
    for (const ring of f.rings) {
      p.moveTo(ring[0], ring[1]);
      for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i], ring[i + 1]);
      p.closePath();
    }
    paths.set(f, p);
  }
  return p;
}

function linePath(f) {
  let p = paths.get(f);
  if (!p) {
    p = new Path2D();
    const pts = f.points;
    p.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    paths.set(f, p);
  }
  return p;
}

const visible = (b, r, pad = 0) =>
  b.maxX + pad >= r.minX && b.minX - pad <= r.maxX && b.maxY + pad >= r.minY && b.minY - pad <= r.maxY;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('../world/world.js').createWorld>} world
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
 * @param {{ showPois?: boolean, scenery?: Record<string, boolean> }} [opts] scenery: the
 *   player's options (ui/settings.js), streetDetail, powerLines and energy are baked here
 * @returns {number} number of features drawn
 */
export function drawGround(ctx, world, rect, opts = {}) {
  let drawn = 0;
  const detail = opts.scenery?.streetDetail !== false;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const areas = world.list('areas');
  for (const cls of AREA_ORDER) {
    for (const f of areas) {
      if (f.cls !== cls || !visible(f.bbox, rect)) continue;
      ctx.fillStyle = STYLE.areas[cls];
      const p = ringsPath(f);
      ctx.fill(p, 'evenodd');
      if (detail) drawAreaTexture(ctx, cls, p); // grass tufts, sand ripples (ground-detail.js)
      drawn++;
    }
  }

  // Substation yards and solar farms (energy-render.js).
  if (opts.scenery?.energy !== false) drawn += drawEnergy(ctx, areas, rect);

  // Car park bays (world/scenery.js), on the car park areas.
  const bays = cachedScenery(world.list('points'), world.list('roads'), areas, world.list('buildings'), world.list('lines')).bays;
  if (detail && bays.length) drawBays(ctx, bays, rect, SCENERY_CONFIG.bayW, SCENERY_CONFIG.bayD);

  const lines = world.list('lines');
  ctx.strokeStyle = STYLE.waterway;
  for (const f of lines) {
    if (f.cls !== 'waterway' || !visible(f.bbox, rect, f.width)) continue;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }
  // Piers and breakwaters over the water (boats-render.js).
  drawn += drawPiers(ctx, lines, areas, rect);

  // Roads layer by layer (lists are sorted by layer): bridges and footbridges are drawn
  // with their shadow over what passes below them.
  const roads = world.list('roads');
  for (let i = 0; i < roads.length;) {
    const layer = roads[i].layer;
    let j = i;
    while (j < roads.length && roads[j].layer === layer) j++;
    drawn += drawRoadLayer(ctx, roads, i, j, rect);
    // Manholes, patches and cracks, then crossings, stop lines and kerb lines on the
    // ground-level roads.
    if (layer === 0 && detail) drawRoadDetail(ctx, roads, rect);
    if (layer === 0) drawMarkings(ctx, cachedStreetLayout(world.list('points'), roads), rect, undefined, opts.scenery?.streetDetail !== false);
    i = j;
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);

  for (const f of lines) {
    if (f.cls === 'waterway' || f.cls === 'coastline' || f.cls === 'barrier' || f.cls === 'power' || f.cls === 'pier' || !visible(f.bbox, rect, f.width)) continue;
    ctx.strokeStyle = f.cls === 'rail' ? STYLE.rail : f.cls === 'tree_row' ? STYLE.treeRow : STYLE.barrier;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }

  if (opts.scenery?.powerLines !== false) drawPowerShadows(ctx, lines, rect);

  // Buildings themselves are drawn above vehicles (buildings.js); the ground only gets
  // their shadow, cast away from the light, longer for taller buildings.
  const S = BUILDING_STYLE;
  ctx.fillStyle = S.shadow;
  for (const f of world.list('buildings')) {
    if ((f.layer || 0) < 0 || !visible(f.bbox, rect, S.maxShadowM)) continue;
    const d = Math.min(f.height * S.shadowPerM, S.maxShadowM);
    const p = ringsPath(f);
    // Footprint swept along the shadow direction (two steps are enough at this length).
    for (const t of SHADOW_STEPS) {
      ctx.save();
      ctx.translate(-S.light.x * d * t, -S.light.y * d * t);
      ctx.fill(p, 'evenodd');
      ctx.restore();
    }
    drawn++;
  }

  drawn += drawBarriers(ctx, lines, rect); // above the building shadows that run along them

  const points = world.list('points');
  drawn += drawTreeShadows(ctx, points, rect); // crowns: trees.js, above the cars

  if (opts.showPois) {
    ctx.fillStyle = STYLE.poi;
    for (const f of points) {
      if (f.cls !== 'poi' || f.x < rect.minX - 1 || f.x > rect.maxX + 1 || f.y < rect.minY - 1 || f.y > rect.maxY + 1) continue;
      ctx.fillRect(f.x - 1, f.y - 1, 2, 2);
    }
  }

  return drawn;
}

/**
 * Walls, fences and hedges: solid for the car, so drawn to be seen (a light core in a
 * dark edge, a minimum on-screen width), above the building shadows.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} lines @param {any} rect
 * @returns {number} features drawn
 */
function drawBarriers(ctx, lines, rect) {
  const pxPerM = Math.hypot(ctx.getTransform().a, ctx.getTransform().b) || 1;
  const core = (f) => Math.max(f.width, BARRIER.minCoreM, BARRIER.minCorePx / pxPerM);
  let drawn = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const f of lines) {
      if (f.cls !== 'barrier' || !visible(f.bbox, rect, f.width + 1)) continue;
      const c = core(f);
      if (pass === 0) {
        ctx.strokeStyle = STYLE.barrier;
        ctx.lineWidth = c + Math.max(BARRIER.edgeM, BARRIER.minEdgePx / pxPerM);
      } else {
        ctx.strokeStyle = f.kind === 'hedge' ? STYLE.barrierCore.hedge
          : f.kind === 'fence' || f.kind === 'guard_rail' ? STYLE.barrierCore.fence : STYLE.barrierCore.wall;
        ctx.lineWidth = c;
        drawn++;
      }
      ctx.stroke(linePath(f));
    }
  }
  return drawn;
}
