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
 * Raw OSM JSON (Overpass formats) -> MicroCity features in world meters. Accepts both output
 * styles: `out body; >; out skel` (ways reference separate node elements) and
 * `out geom` (ways and relation members carry their own coordinates). Pure (no DOM) so it
 * can move to a Web Worker in M3.
 *
 * Output groups:
 *   roads:     { id, cls, width, drivable, oneway, roundabout, layer, bridge, tunnel, passage, lanes, sidewalk, maxspeed, surface, lit, name, points, nodes, bbox }
 *   buildings: { id, height, layer, rings, bbox }       rings[0] = outer, rest = holes
 *   areas:     { id, cls, layer, surface, rings, bbox }
 *   lines:     { id, cls, width, points, nodes, bbox, ... }
 *   points:    { id, cls, x, y, kind?, name? } (cls 'tree', 'poi', or a street prop:
 *              'bench' with colour, material, backrest, armrest, seats, direction;
 *              'bin' with colour, material; 'bollard' with colour, material, bollard)
 * points/rings are Float32Array [x0, y0, x1, y1, ...]; rings are closed
 * (first point repeated last). Feature ids: "n123", "w123", "r123", "r123#2".
 * Road `nodes` are OSM node ids, plus negative synthetic ids for the vertices added
 * along roundabout rings (roundabouts.js).
 */
import { classify } from './classify.js';
import { smoothRoundabouts } from './roundabouts.js';
import { chunkBBox } from '../geo/chunks.js';

/**
 * Static region chunk (tools/region_extract.py, format 2) -> Overpass "out body" JSON.
 * Compact form: `n` node id deltas, `p` [dlat, dlon, ...] in 1e-7 deg from the chunk's
 * south-west corner, `t` {local index: tags}, `w` [[id, tags|0, [local indices]]],
 * `r` [[id, tags, [[type, ref, role]]]], `s` sea rings (evenodd) in the same units.
 * @param {any} doc
 * @returns {{ elements: any[], sea?: number[][] }} sea rings as [lat, lon, ...]
 */
export function expandChunk(doc) {
  const box = chunkBBox(doc.key);
  const lat0 = Math.round(box.south * 1e7), lon0 = Math.round(box.west * 1e7);
  const elements = [];
  const ids = [];
  let id = 0;
  const n = doc.n || [], p = doc.p || [], tags = doc.t || {};
  for (let i = 0; i < n.length; i++) {
    id += n[i];
    ids.push(id);
    const e = { type: 'node', id, lat: (lat0 + p[2 * i]) / 1e7, lon: (lon0 + p[2 * i + 1]) / 1e7 };
    if (tags[i]) e.tags = tags[i];
    elements.push(e);
  }
  for (const [wid, wtags, refs] of doc.w || []) {
    const e = { type: 'way', id: wid, nodes: refs.map((k) => ids[k]) };
    if (wtags) e.tags = wtags;
    elements.push(e);
  }
  for (const [rid, rtags, members] of doc.r || []) {
    elements.push({ type: 'relation', id: rid, tags: rtags, members: members.map(([type, ref, role]) => ({ type, ref, role })) });
  }
  const out = { elements };
  if (doc.s) out.sea = doc.s.map((ring) => ring.map((v, i) => (i % 2 ? lon0 + v : lat0 + v) / 1e7));
  if (doc.key) out.key = doc.key;
  return out;
}

/**
 * @param {{ elements: any[] }} raw
 * @param {{ toWorld: (lat: number, lon: number, out?: {x:number,y:number}) => {x:number,y:number} }} projection
 */
export function parseOsm(raw, projection) {
  if (raw.v === 2) raw = expandChunk(raw);
  const out = { roads: [], buildings: [], areas: [], lines: [], points: [] };
  /** Node elements (tagged nodes become points). */
  const nodes = new Map();
  /** Node id -> { lat, lon } from node elements and from way geometries. */
  const coords = new Map();
  const ways = new Map();
  const relations = [];
  const tmp = { x: 0, y: 0 };

  for (const e of raw.elements || []) {
    if (e.type === 'node') {
      nodes.set(e.id, e);
      coords.set(e.id, e);
    } else if (e.type === 'way') {
      ways.set(e.id, e);
      if (e.geometry && e.nodes) {
        for (let i = 0; i < e.nodes.length; i++) if (e.geometry[i]) coords.set(e.nodes[i], e.geometry[i]);
      }
    } else if (e.type === 'relation') relations.push(e);
  }

  // `out geom` relation members have coordinates but no node ids: give each distinct
  // coordinate a synthetic negative id so rings can be stitched by shared endpoints.
  const synthetic = new Map();
  function geometryIds(geometry) {
    const ids = [];
    for (const g of geometry) {
      if (!g) return null;
      const key = `${g.lat},${g.lon}`;
      let id = synthetic.get(key);
      if (id === undefined) {
        id = -(synthetic.size + 1);
        synthetic.set(key, id);
        coords.set(id, g);
      }
      ids.push(id);
    }
    return ids;
  }

  /** node ids -> Float32Array, or null if any node is missing */
  function project(ids) {
    const arr = new Float32Array(ids.length * 2);
    for (let i = 0; i < ids.length; i++) {
      const n = coords.get(ids[i]);
      if (!n) return null;
      projection.toWorld(n.lat, n.lon, tmp);
      arr[i * 2] = tmp.x;
      arr[i * 2 + 1] = tmp.y;
    }
    return arr;
  }

  for (const n of nodes.values()) {
    const c = classify(n.tags, 'node');
    if (!c) continue;
    projection.toWorld(n.lat, n.lon, tmp);
    out.points.push({ id: `n${n.id}`, ...stripGroup(c), x: tmp.x, y: tmp.y });
  }

  for (const w of ways.values()) {
    const c = classify(w.tags, 'way');
    if (!c || !w.nodes || w.nodes.length < 2) continue;
    const id = `w${w.id}`;
    const pts = project(w.nodes);
    if (!pts) continue;
    if (c.group === 'road') {
      out.roads.push({ id, ...stripGroup(c), points: pts, nodes: w.nodes, bbox: bboxOf(pts) });
    } else if (c.group === 'line') {
      out.lines.push({ id, ...stripGroup(c), points: pts, nodes: w.nodes, bbox: bboxOf(pts) });
    } else if (isClosed(w.nodes)) {
      const target = c.group === 'building' ? out.buildings : out.areas;
      target.push({ id, ...stripGroup(c), rings: [pts], bbox: bboxOf(pts) });
    }
  }

  for (const r of relations) {
    const c = classify(r.tags, 'relation');
    if (!c || (c.group !== 'building' && c.group !== 'area')) continue;
    const outerLists = [];
    const innerLists = [];
    for (const m of r.members || []) {
      if (m.type !== 'way') continue;
      const w = ways.get(m.ref);
      const ids = w && w.nodes && !w.geometry ? w.nodes : m.geometry ? geometryIds(m.geometry) : w && w.nodes;
      if (!ids) continue;
      (m.role === 'inner' ? innerLists : outerLists).push(ids);
    }
    const polygons = buildPolygons(assembleRings(outerLists), assembleRings(innerLists), project);
    const target = c.group === 'building' ? out.buildings : out.areas;
    polygons.forEach((rings, i) => {
      target.push({ id: i === 0 ? `r${r.id}` : `r${r.id}#${i}`, ...stripGroup(c), rings, bbox: bboxOf(rings[0]) });
    });
  }

  // Sea of a static region chunk: rectangle + land inside it, filled evenodd.
  if (raw.sea && raw.sea.length) {
    const rings = raw.sea.map((ring) => {
      const arr = new Float32Array(ring.length);
      for (let i = 0; i < ring.length; i += 2) {
        projection.toWorld(ring[i], ring[i + 1], tmp);
        arr[i] = tmp.x;
        arr[i + 1] = tmp.y;
      }
      return arr;
    });
    out.areas.push({ id: `sea:${raw.key}`, cls: 'sea', layer: 0, rings, bbox: bboxOf(rings[0]) });
  }

  // Roundabout rings resampled along their circle (roundabouts.js).
  smoothRoundabouts(out.roads);
  return out;
}

function stripGroup(c) {
  const { group, ...rest } = c;
  return rest;
}

function isClosed(ids) {
  return ids.length >= 4 && ids[0] === ids[ids.length - 1];
}

/**
 * Stitch way node-id lists into closed rings, reversing ways as needed.
 * Unclosable fragments are dropped.
 * @param {number[][]} lists
 * @returns {number[][]}
 */
export function assembleRings(lists) {
  const pool = lists.filter((l) => l.length >= 2).map((l) => l.slice());
  const rings = [];
  while (pool.length) {
    let cur = pool.pop();
    while (cur[0] !== cur[cur.length - 1]) {
      const last = cur[cur.length - 1];
      let idx = -1;
      let next = null;
      for (let i = 0; i < pool.length; i++) {
        const w = pool[i];
        if (w[0] === last) { next = w.slice(1); idx = i; break; }
        if (w[w.length - 1] === last) { next = w.slice(0, -1).reverse(); idx = i; break; }
      }
      if (idx < 0) break;
      pool.splice(idx, 1);
      cur = cur.concat(next);
    }
    if (isClosed(cur)) rings.push(cur);
  }
  return rings;
}

/** Group outer and inner rings into polygons: [[outer, ...holes], ...]. */
function buildPolygons(outerIds, innerIds, project) {
  const outers = outerIds.map(project).filter(Boolean);
  const polygons = outers.map((o) => [o]);
  for (const ids of innerIds) {
    const inner = project(ids);
    if (!inner) continue;
    const owner = polygons.find((p) => pointInRing(inner[0], inner[1], p[0]));
    if (owner) owner.push(inner);
  }
  return polygons;
}

/** Even-odd point-in-polygon test on a flat ring. */
export function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** @param {Float32Array} pts @returns {{ minX: number, minY: number, maxX: number, maxY: number }} */
export function bboxOf(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = pts[i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}
