/**
 * Flat map rendering (M1): draws world features directly each frame with a
 * cached Path2D per feature. M3 replaces this with per-chunk pre-rendered layers.
 * Must be called with the camera transform applied (units = meters).
 */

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
  },
  waterway: '#3b6a94',
  roadCasing: '#2c2c2e',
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
const AREA_ORDER = ['landuse', 'grass', 'forest', 'park', 'pitch', 'sand', 'parking', 'pedestrian', 'water'];
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const CASING = 1.2; // meters added around drivable roads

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
 * @param {{ showPois?: boolean }} [opts]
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

  const roads = world.list('roads');
  ctx.strokeStyle = STYLE.path;
  for (const f of roads) {
    if (f.drivable || !visible(f.bbox, rect, f.width)) continue;
    ctx.globalAlpha = f.tunnel ? 0.35 : 1;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }
  ctx.strokeStyle = STYLE.roadCasing;
  for (const f of roads) {
    if (!f.drivable || !visible(f.bbox, rect, f.width)) continue;
    ctx.globalAlpha = f.tunnel ? 0.35 : 1;
    ctx.lineWidth = f.width + CASING;
    ctx.stroke(linePath(f));
  }
  for (const f of roads) {
    if (!f.drivable || !visible(f.bbox, rect, f.width)) continue;
    ctx.globalAlpha = f.tunnel ? 0.35 : 1;
    ctx.strokeStyle = MAJOR.has(f.cls) ? STYLE.majorRoad : STYLE.road;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }
  ctx.globalAlpha = 1;

  for (const f of lines) {
    if (f.cls === 'waterway' || !visible(f.bbox, rect, f.width)) continue;
    ctx.strokeStyle = f.cls === 'rail' ? STYLE.rail : f.cls === 'tree_row' ? STYLE.treeRow : STYLE.barrier;
    ctx.lineWidth = f.width;
    ctx.stroke(linePath(f));
    drawn++;
  }

  ctx.fillStyle = STYLE.building;
  ctx.strokeStyle = STYLE.buildingEdge;
  ctx.lineWidth = 0.4;
  for (const f of world.list('buildings')) {
    if (!visible(f.bbox, rect)) continue;
    const p = ringsPath(f);
    ctx.fill(p, 'evenodd');
    ctx.stroke(p);
    drawn++;
  }

  const points = world.list('points');
  ctx.fillStyle = STYLE.tree;
  ctx.beginPath();
  for (const f of points) {
    if (f.cls !== 'tree' || f.x < rect.minX || f.x > rect.maxX || f.y < rect.minY || f.y > rect.maxY) continue;
    ctx.moveTo(f.x + 2.5, f.y);
    ctx.arc(f.x, f.y, 2.5, 0, Math.PI * 2);
    drawn++;
  }
  ctx.fill();

  if (opts.showPois) {
    ctx.fillStyle = STYLE.poi;
    for (const f of points) {
      if (f.cls !== 'poi' || f.x < rect.minX || f.x > rect.maxX || f.y < rect.minY || f.y > rect.maxY) continue;
      ctx.fillRect(f.x - 1, f.y - 1, 2, 2);
    }
  }

  return drawn;
}
