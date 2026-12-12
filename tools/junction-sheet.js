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
 * Junction contact sheet (dev tool, see junction-sheet.html): picks random chunks of the
 * Cyprus region (seeded), loads each with its 8 neighbours into a fresh world, finds the
 * junctions (3+ arms, street-layout.js nodeIndex) and the roundabouts (closed one-way
 * rings) and draws each with the game's ground renderer. window.__sheet lists them.
 */
import { createStaticSource } from '../src/osm/source.js';
import { parseOsm } from '../src/osm/parser.js';
import { createProjection } from '../src/geo/projection.js';
import { chunkBBox, chunkKey, parseChunkKey } from '../src/geo/chunks.js';
import { createWorld } from '../src/world/world.js';
import { nodeIndex } from '../src/world/street-layout.js';
import { drawGround } from '../src/render/ground.js';
import { defaultScenery } from '../src/ui/settings.js';
import { createRng } from '../src/core/rng.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 1);
const COUNT = Number(params.get('count') || 500);
const SIZE = Number(params.get('size') || 150);
const METRES = Number(params.get('m') || 70);
const PER_AREA = Number(params.get('per') || 6);
/** ?only=roundabouts: skip plain junctions. */
const ONLY = params.get('only') || '';
const status = document.getElementById('status');
const grid = document.getElementById('grid');
const scenery = defaultScenery();
const sheet = (window.__sheet = []);

const source = await createStaticSource('cyprus', { baseUrl: new URL('../', location.href).href });
const rows = source.region.rows;
const rowKeys = Object.keys(rows).map(Number);
const rng = createRng(SEED);

function randomChunk() {
  const iy = rowKeys[Math.floor(rng.next() * rowKeys.length)];
  const spans = rows[iy];
  const [a, b] = spans[Math.floor(rng.next() * spans.length)];
  return chunkKey(iy, a + Math.floor(rng.next() * (b - a + 1)));
}

function load(keys) {
  const out = new Map();
  return source.loadChunks(keys, (k, raw) => out.set(k, raw), () => {}).then(() => out);
}

/** Roundabouts: the `roundabout` ways grouped by shared nodes (OSM often splits a ring). */
function roundabouts(roads) {
  const ring = roads.filter((r) => r.roundabout && r.nodes);
  const parent = ring.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const byNode = new Map();
  ring.forEach((r, i) => {
    for (const n of r.nodes) {
      const j = byNode.get(n);
      if (j === undefined) byNode.set(n, i); else parent[find(i)] = find(j);
    }
  });
  const groups = new Map();
  ring.forEach((r, i) => {
    const g = find(i);
    const b = groups.get(g) || { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity, ways: [] };
    b.minX = Math.min(b.minX, r.bbox.minX); b.minY = Math.min(b.minY, r.bbox.minY);
    b.maxX = Math.max(b.maxX, r.bbox.maxX); b.maxY = Math.max(b.maxY, r.bbox.maxY);
    b.ways.push(r);
    groups.set(g, b);
  });
  const out = [];
  for (const b of groups.values()) {
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
    if (span > 200) continue;
    out.push({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, span, road: b.ways[0], ways: b.ways.length });
  }
  return out;
}

function thumb(world, projection, x, y, metres, label, info) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c9bfa8';
  ctx.fillRect(0, 0, SIZE, SIZE);
  const k = SIZE / metres;
  ctx.setTransform(k, 0, 0, k, SIZE / 2 - x * k, SIZE / 2 - y * k);
  const h = metres / 2;
  drawGround(ctx, world, { minX: x - h, minY: y - h, maxX: x + h, maxY: y + h }, { scenery });
  const fig = document.createElement('figure');
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.append(canvas, cap);
  grid.append(fig);
  const g = projection.toGeo(x, y);
  sheet.push({ n: sheet.length, label, lat: +g.lat.toFixed(6), lon: +g.lon.toFixed(6), ...info });
}

// ?lat=&lon=: one view of that place (size and m apply); else the sheet.
if (params.has('lat')) await singleView();
else await sheetOfJunctions();

async function singleView() {
  const lat = Number(params.get('lat')), lon = Number(params.get('lon'));
  const iy = Math.floor(lat / 0.005), ix = Math.floor(lon / 0.005);
  const projection = createProjection({ lat, lon });
  const keys = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) keys.push(chunkKey(iy + dy, ix + dx));
  const raws = await load(keys);
  const world = createWorld();
  for (const [k, raw] of raws) world.addChunk(k, parseOsm(raw, projection));
  window.__world = world;
  thumb(world, projection, 0, 0, METRES, 'view', { kind: 'view' });
  document.title = 'done 1';
}

async function sheetOfJunctions() {
  let tries = 0;
  while (sheet.length < COUNT && tries < (ONLY ? 20000 : 4000)) {
    tries++;
    const key = randomChunk();
    const { iy, ix } = parseChunkKey(key);
    const bb = chunkBBox(key);
    const projection = createProjection({ lat: (bb.south + bb.north) / 2, lon: (bb.west + bb.east) / 2 });
    // Peek at the centre chunk first: most of the island has no junction at all.
    const centre = await load([key]);
    if (!centre.get(key)) continue;
    const quick = parseOsm(centre.get(key), projection);
    if (quick.roads.filter((r) => r.drivable).length < 6) continue;
    if (ONLY === 'roundabouts' && !quick.roads.some((r) => r.roundabout)) continue;
    const keys = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) keys.push(chunkKey(iy + dy, ix + dx));
    const raws = await load(keys);
    const world = createWorld();
    for (const [k, raw] of raws) if (raw) world.addChunk(k, parseOsm(raw, projection));
    const roads = world.list('roads');
    // The centre chunk only (0.005 deg: ~556 m north-south).
    const halfY = 0.0025 * 111320, halfX = halfY * Math.cos((bb.south * Math.PI) / 180);
    const inCentre = (x, y) => Math.abs(x) < halfX && Math.abs(y) < halfY;
    const picked = [];
    const far = (x, y) => picked.every((p) => Math.hypot(p.x - x, p.y - y) > 45);
    for (const ra of roundabouts(roads)) {
      if (!inCentre(ra.x, ra.y) || !far(ra.x, ra.y) || picked.length >= PER_AREA) continue;
      picked.push(ra);
      thumb(world, projection, ra.x, ra.y, Math.max(METRES, ra.span + 45), `${sheet.length} R`, { kind: 'roundabout', span: Math.round(ra.span), id: ra.road.id, ways: ra.ways });
    }
    const nodes = [...nodeIndex(roads)].filter(([, e]) => e.arms >= 3);
    // Shuffle (seeded) and keep a few spread-out junctions.
    for (let i = nodes.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [nodes[i], nodes[j]] = [nodes[j], nodes[i]];
    }
    for (const [id, e] of nodes) {
      if (ONLY === 'roundabouts') break;
      if (picked.length >= PER_AREA || sheet.length >= COUNT) break;
      const a = e.at[0];
      const x = a.road.points[2 * a.i], y = a.road.points[2 * a.i + 1];
      if (!inCentre(x, y) || !far(x, y)) continue;
      picked.push({ x, y });
      thumb(world, projection, x, y, METRES, `${sheet.length}`, {
        kind: 'junction', node: id, arms: e.arms,
        roads: e.at.map((t) => `${t.road.cls}/${t.road.width}${t.road.oneway ? '>' : ''}`).join(' '),
      });
    }
    status.textContent = `${sheet.length} / ${COUNT} (chunks tried: ${tries})`;
  }
  status.textContent = `${sheet.length} junctions (${sheet.filter((s) => s.kind === 'roundabout').length} roundabouts), ${tries} chunks tried`;
  document.title = `done ${sheet.length}`;
}
