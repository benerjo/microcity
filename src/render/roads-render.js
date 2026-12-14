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
 * Roads on the ground tiles (ground.js): sidewalks, footways, casings or bridge parapets,
 * surfaces, lane markings and tunnel walls, layer by layer; raised decks are drawn
 * again over what passes under them (drawRaisedRoads, every frame).
 */

import { offsetPolyline } from '../core/geometry.js';
import { cachedRoadJoins, taperOutline, capped } from '../world/road-joins.js';
import { drawIslands } from './islands-render.js';
import { STYLE } from './ground.js';
import { linePath, visible } from './ground-paths.js';
import { bridgeHeight, bridgeProfiles } from '../world/bridge-profile.js';
import { subPolyline } from '../world/street-geometry.js';

const CASING = 1.2; // meters added around drivable roads
const SIDEWALK = 2;     // meters of sidewalk on each side
const BRIDGE_EDGE = 0.8; // meters of parapet on each side
const MARK_WIDTH = 0.15;
const DASH = [3, 5];    // lane dashes, meters
const TUNNEL_DASH = [2, 2];
const RAMP_BANDS = 10;

/** Cached height bands for deck shading. */
const profileBands = new WeakMap();
function bandsFor(road, profile) {
  let bands = profileBands.get(profile);
  if (bands) return bands;
  bands = [];
  function add(a, b) {
    if (b <= a) return;
    const points = subPolyline(road.points, profile.arcs, a, b);
    const path = new Path2D();
    path.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
    bands.push({ path, height: bridgeHeight(profile, (a + b) / 2) });
  }
  for (let i = 0; i < RAMP_BANDS && profile.start; i++) {
    add(profile.start * i / RAMP_BANDS, profile.start * (i + 1) / RAMP_BANDS);
  }
  add(profile.start, profile.length - profile.end);
  for (let i = 0; i < RAMP_BANDS && profile.end; i++) {
    add(profile.length - profile.end + profile.end * i / RAMP_BANDS,
      profile.length - profile.end + profile.end * (i + 1) / RAMP_BANDS);
  }
  profileBands.set(profile, bands);
  return bands;
}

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
 * Draw roads[i0..i1), all on the same layer: sidewalks, footways,
 * casings, surfaces, markings; tunnels as faint surfaces with dashed walls.
 */
export function drawRoadLayer(ctx, roads, i0, i1, rect) {
  let drawn = 0;
  const layer = roads[i0].layer;
  const elevated = layer > 0;
  const joins = cachedRoadJoins(roads);
  const profiles = elevated ? bridgeProfiles(roads) : null;
  const pad = 2 * SIDEWALK + BRIDGE_EDGE;
  const vis = (f) => visible(f.bbox, rect, f.width + pad);

  ctx.strokeStyle = STYLE.sidewalk;
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.sidewalk || f.tunnel || !vis(f)) continue;
    ctx.lineWidth = f.width + 2 * SIDEWALK;
    ctx.lineCap = capped(f) || f.bridge ? 'butt' : 'round';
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
    ctx.lineCap = f.bridge ? 'butt' : 'round';
    ctx.stroke(linePath(f));
    drawn++;
  }

  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || f.tunnel || !vis(f)) continue;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = f.bridge ? STYLE.bridgeEdge : STYLE.roadCasing;
    ctx.lineWidth = f.width + (f.bridge ? 2 * BRIDGE_EDGE : CASING);
    ctx.lineCap = capped(f) || f.bridge ? 'butt' : 'round';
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
    ctx.lineCap = capped(f) || f.bridge ? 'butt' : 'round';
    ctx.stroke(roadPath(f, joins));
    drawn++;
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = STYLE.road;
  fillJoins(ctx, joins, layer, 0, rect, false);
  if (elevated) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineCap = 'butt';
    for (let i = i0; i < i1; i++) {
      const f = roads[i], profile = profiles.get(f);
      if (!profile || !vis(f)) continue;
      ctx.lineWidth = f.width;
      for (const band of bandsFor(f, profile)) {
        ctx.globalAlpha = band.height;
        ctx.stroke(band.path);
      }
    }
    ctx.restore();
  }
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
