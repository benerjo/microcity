/**
 * Minimap, north up, on its own small canvas. The map (water, parks, buildings, roads) is
 * rendered at low resolution into a cache canvas covering `cacheM` around a center, and
 * re-rendered only when the player gets near its edge or the map changed (throttled).
 * Each frame blits the cache and draws the player arrow.
 */

export const MINIMAP_CONFIG = {
  /** Meters shown across the minimap. */
  viewM: 500,
  /** Meters covered by the cache canvas (re-centered when the view nears its edge). */
  cacheM: 1400,
  /** Map changes are redrawn at most this often (seconds). */
  redrawEveryS: 1,
  minRoadPx: 1.4,
  colors: {
    background: '#5f5b54',
    water: '#3b6a94',
    green: '#5d7f47',
    building: '#8a8174',
    road: '#d8d4cc',
    majorRoad: '#f0d890',
    player: '#ff4030',
    frame: 'rgba(0, 0, 0, 0.55)',
  },
};

const GREEN = new Set(['grass', 'park', 'forest', 'pitch']);
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']);

/**
 * Is the view square (center x, y, half size h) still inside the cache square?
 * @returns {boolean}
 */
export function cacheCovers(cacheX, cacheY, cacheHalf, x, y, h) {
  return Math.abs(x - cacheX) + h <= cacheHalf && Math.abs(y - cacheY) + h <= cacheHalf;
}

/**
 * @param {HTMLCanvasElement} canvas the visible minimap canvas
 * @param {{ createCanvas?: (w: number, h: number) => any, config?: typeof MINIMAP_CONFIG }} [opts]
 */
export function createMinimap(canvas, { createCanvas = defaultCanvas, config = MINIMAP_CONFIG } = {}) {
  const C = config;
  let cache = null;
  let cacheX = 0, cacheY = 0, scale = 1; // px per meter in the cache
  let dirty = true;
  let lastDraw = -Infinity;
  const stats = { redraws: 0 };

  function renderCache(world, x, y) {
    const px = canvas.width;
    scale = px / C.viewM;
    const size = Math.ceil(C.cacheM * scale);
    if (!cache || cache.width !== size) cache = createCanvas(size, size);
    const ctx = cache.getContext('2d');
    cacheX = x; cacheY = y;
    const half = C.cacheM / 2;
    const minX = x - half, minY = y - half, maxX = x + half, maxY = y + half;
    const inside = (b) => b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.colors.background;
    ctx.fillRect(0, 0, size, size);
    ctx.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);
    for (const f of world.list('areas')) {
      const color = f.cls === 'water' || f.cls === 'sea' ? C.colors.water : GREEN.has(f.cls) ? C.colors.green : null;
      if (!color || !inside(f.bbox)) continue;
      ctx.fillStyle = color;
      fillRings(ctx, f.rings);
    }
    ctx.fillStyle = C.colors.building;
    for (const f of world.list('buildings')) if (inside(f.bbox)) fillRings(ctx, f.rings);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const f of world.list('roads')) {
      if (!f.drivable || f.tunnel || !inside(f.bbox)) continue;
      ctx.strokeStyle = MAJOR.has(f.cls) ? C.colors.majorRoad : C.colors.road;
      ctx.lineWidth = Math.max(f.width, C.minRoadPx / scale);
      const p = f.points;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.stroke();
    }
    dirty = false;
    stats.redraws++;
  }

  return {
    stats,
    /** The map changed (chunk loaded/unloaded): redraw soon. */
    invalidate() { dirty = true; },
    reset() { dirty = true; cache = null; },

    /**
     * @param {any} world
     * @param {number} x @param {number} y player position (meters)
     * @param {number} angle player heading (radians)
     * @param {number} now seconds
     */
    draw(world, x, y, angle, now) {
      const half = C.viewM / 2;
      const moved = !cache || !cacheCovers(cacheX, cacheY, C.cacheM / 2, x, y, half * Math.SQRT2);
      if (moved || (dirty && now - lastDraw >= C.redrawEveryS)) {
        renderCache(world, x, y);
        lastDraw = now;
      }
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2);
      ctx.clip();
      const cacheHalfPx = (C.cacheM / 2) * scale;
      ctx.drawImage(cache, w / 2 - cacheHalfPx - (x - cacheX) * scale, h / 2 - cacheHalfPx - (y - cacheY) * scale);
      ctx.restore();
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.colors.frame;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2);
      ctx.stroke();
      // Player arrow.
      const s = w / 30;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle);
      ctx.fillStyle = C.colors.player;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(1.6 * s, 0);
      ctx.lineTo(-1.1 * s, 1.1 * s);
      ctx.lineTo(-0.5 * s, 0);
      ctx.lineTo(-1.1 * s, -1.1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}

function fillRings(ctx, rings) {
  ctx.beginPath();
  for (const r of rings) {
    ctx.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]);
    ctx.closePath();
  }
  ctx.fill('evenodd');
}

function defaultCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
