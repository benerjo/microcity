/**
 * Static ground layer: areas, water, roads, barriers, building shadows, trees, drawn
 * with a cached Path2D per feature. Rendered into tiles by ground-tiles.js.
 * Must be called with the camera transform applied (units = meters).
 */

import { BUILDING_STYLE, idHash } from './buildings.js';
import { drawSprite } from './atlas.js';
import { offsetPolyline } from '../core/geometry.js';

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
    water: '#3b6a94',
    sea: '#356592',
  },
  waterway: '#3b6a94',
  roadCasing: '#2c2c2e',
  sidewalk: '#9a948a',
  bridgeEdge: '#8d8a84',
  marking: 'rgba(236, 234, 222, 0.75)',
  tunnelEdge: 'rgba(30, 30, 32, 0.6)',
  road: '#4b4b4f',
  majorRoad: '#545459',
  path: '#a39882',
  rail: '#3d3533',
  barrier: '#2a2622',
  treeRow: 'rgba(48, 90, 40, 0.8)',
  building: '#b0a593',
  buildingEdge: '#6d655a',
  tree: 'rgba(48, 92, 42, 0.85)',
  poi: '#e0b040',
};

/** Areas are drawn in this order (later on top). */
const AREA_ORDER = ['sea', 'landuse', 'grass', 'forest', 'park', 'pitch', 'sand', 'parking', 'pedestrian', 'water'];
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const CASING = 1.2; // meters added around drivable roads
const SHADOW_STEPS = [0.5, 1];
const TREE_SIZE = 5.5; // crown diameter, meters
const TREE_SPRITES = ['tree.0', 'tree.1'];
const SIDEWALK = 2;     // meters of sidewalk on each side
const BRIDGE_EDGE = 0.8; // meters of parapet on each side
const MARK_WIDTH = 0.15;
const DASH = [3, 5];    // lane dashes, meters
const TUNNEL_DASH = [2, 2];

/** @type {WeakMap<object, Path2D>} lane markings per road (offset polylines) */
const markings = new WeakMap();

/** Lane separators: dashed lines between lanes, a center line on two-way roads. */
function markingsPath(f) {
  let p = markings.get(f);
  if (!p) {
    p = new Path2D();
    const lanes = f.lanes;
    const laneW = f.width / lanes;
    for (let k = 1; k < lanes; k++) {
      const pts = offsetPolyline(f.points, -f.width / 2 + k * laneW);
      p.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
    }
    markings.set(f, p);
  }
  return p;
}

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
  const elevated = roads[i0].layer > 0;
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
    ctx.stroke(linePath(f));
  }

  ctx.strokeStyle = STYLE.path;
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
    ctx.stroke(linePath(f));
  }
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || !vis(f)) continue;
    ctx.globalAlpha = f.tunnel ? 0.25 : 1;
    ctx.strokeStyle = MAJOR.has(f.cls) ? STYLE.majorRoad : STYLE.road;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }
  ctx.globalAlpha = 1;

  ctx.lineCap = 'butt';
  ctx.strokeStyle = STYLE.marking;
  ctx.lineWidth = MARK_WIDTH;
  ctx.setLineDash(DASH);
  for (let i = i0; i < i1; i++) {
    const f = roads[i];
    if (!f.drivable || f.tunnel || f.lanes < 2 || f.width < 5 || !vis(f)) continue;
    ctx.stroke(markingsPath(f));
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
 * @param {{ showPois?: boolean, atlas?: any }} [opts]
 * @returns {number} number of features drawn
 */
export function drawGround(ctx, world, rect, opts = {}) {
  let drawn = 0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const areas = world.list('areas');
  for (const cls of AREA_ORDER) {
    ctx.fillStyle = STYLE.areas[cls];
    for (const f of areas) {
      if (f.cls !== cls || !visible(f.bbox, rect)) continue;
      ctx.fill(ringsPath(f), 'evenodd');
      drawn++;
    }
  }

  const lines = world.list('lines');
  ctx.strokeStyle = STYLE.waterway;
  for (const f of lines) {
    if (f.cls !== 'waterway' || !visible(f.bbox, rect, f.width)) continue;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }

  // Roads layer by layer (lists are sorted by layer): bridges and footbridges are drawn
  // with their shadow over what passes below them.
  const roads = world.list('roads');
  for (let i = 0; i < roads.length;) {
    const layer = roads[i].layer;
    let j = i;
    while (j < roads.length && roads[j].layer === layer) j++;
    drawn += drawRoadLayer(ctx, roads, i, j, rect);
    i = j;
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);

  for (const f of lines) {
    if (f.cls === 'waterway' || f.cls === 'coastline' || !visible(f.bbox, rect, f.width)) continue;
    ctx.strokeStyle = f.cls === 'rail' ? STYLE.rail : f.cls === 'tree_row' ? STYLE.treeRow : STYLE.barrier;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }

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

  const points = world.list('points');
  const atlas = opts.atlas;
  const inView = (f, pad) => f.x >= rect.minX - pad && f.x <= rect.maxX + pad && f.y >= rect.minY - pad && f.y <= rect.maxY + pad;
  if (atlas) {
    for (const f of points) {
      if (f.cls !== 'tree' || !inView(f, TREE_SIZE)) continue;
      drawSprite(ctx, atlas, TREE_SPRITES[idHash(f.id) % TREE_SPRITES.length], f.x, f.y, 0, TREE_SIZE, TREE_SIZE);
      drawn++;
    }
  } else {
    ctx.fillStyle = STYLE.tree;
    ctx.beginPath();
    for (const f of points) {
      if (f.cls !== 'tree' || !inView(f, 3)) continue;
      ctx.moveTo(f.x + 2.5, f.y);
      ctx.arc(f.x, f.y, 2.5, 0, Math.PI * 2);
      drawn++;
    }
    ctx.fill();
  }

  if (opts.showPois) {
    ctx.fillStyle = STYLE.poi;
    for (const f of points) {
      if (f.cls !== 'poi' || f.x < rect.minX - 1 || f.x > rect.maxX + 1 || f.y < rect.minY - 1 || f.y > rect.maxY + 1) continue;
      ctx.fillRect(f.x - 1, f.y - 1, 2, 2);
    }
  }

  return drawn;
}
