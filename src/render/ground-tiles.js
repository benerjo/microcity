/**
 * Ground layer cache: the static map (areas, roads, barriers, buildings, trees) is
 * pre-rendered into fixed world tiles at a power-of-two scale (level of detail), and
 * each frame only blits the visible tiles. Tiles are rendered within a time budget per
 * frame; a visible tile still missing is drawn as vectors clipped to its square (only
 * that tile, not the whole screen).
 * Tiles overlapping a chunk that loads or unloads are invalidated.
 */

export const TILE_CONFIG = {
  /** Tile bitmap size in device pixels (plus a 1 px overlap border, see below). */
  tilePx: 512,
  /** Least recently used tiles beyond this are dropped (~1 MB each)... */
  maxTiles: 48,
  /** ...but always keep this many times the tiles visible in a frame (big screens). */
  keepVisibleTimes: 2,
  /** Tile renders allowed per frame: at least one, more while within budgetMs. */
  rendersPerFrame: 3,
  budgetMs: 4,
  /** LOD scales (device px per meter) are powers of two in this range. */
  minScale: 0.5,
  maxScale: 32,
};

/**
 * Nearest power-of-two scale to the screen scale (in log terms): tiles are drawn at most
 * √2 bigger than their resolution, and at most √2 smaller (rounding up would render and
 * blit up to 4 times the pixels).
 * @param {number} devicePxPerM @returns {number}
 */
export function lodScale(devicePxPerM, cfg = TILE_CONFIG) {
  const s = 2 ** Math.round(Math.log2(Math.max(devicePxPerM, 1e-6)));
  return Math.min(cfg.maxScale, Math.max(cfg.minScale, s));
}

/**
 * Tile index range covering a world rect.
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {number} sizeM tile size in meters
 */
export function tileRange(rect, sizeM) {
  return {
    tx0: Math.floor(rect.minX / sizeM),
    ty0: Math.floor(rect.minY / sizeM),
    tx1: Math.floor(rect.maxX / sizeM),
    ty1: Math.floor(rect.maxY / sizeM),
  };
}

/**
 * @param {{
 *   drawWorld: (ctx: CanvasRenderingContext2D, rect: { minX: number, minY: number, maxX: number, maxY: number }) => void,
 *   background: string,
 *   createCanvas?: (w: number, h: number) => HTMLCanvasElement | OffscreenCanvas,
 * }} deps drawWorld draws the static map in world units (transform already applied)
 */
export function createGroundTiles({ drawWorld, background, createCanvas = defaultCanvas, config = TILE_CONFIG }) {
  /** @type {Map<string, { canvas: any, scale: number, x: number, y: number, sizeM: number, used: number }>} */
  const tiles = new Map();
  /** Released canvases, reused for new tiles (allocation is the slow part). */
  const spare = [];
  let frame = 0;
  let maxTiles = config.maxTiles;
  const tileRect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const stats = { tiles: 0, rendered: 0, fallback: false };

  function render(key, scale, tx, ty, sizeM) {
    const px = config.tilePx + 2; // 1 px border on each side overlaps neighbors: no seams
    const canvas = spare.pop() || createCanvas(px, px);
    const ctx = canvas.getContext('2d');
    const border = 1 / scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, px, px);
    ctx.setTransform(scale, 0, 0, scale, -(tx * sizeM - border) * scale, -(ty * sizeM - border) * scale);
    tileRect.minX = tx * sizeM - border;
    tileRect.minY = ty * sizeM - border;
    tileRect.maxX = (tx + 1) * sizeM + border;
    tileRect.maxY = (ty + 1) * sizeM + border;
    drawWorld(ctx, tileRect);
    tiles.set(key, { canvas, scale, x: tileRect.minX, y: tileRect.minY, sizeM: sizeM + 2 * border, used: frame });
  }

  function evict() {
    if (tiles.size <= maxTiles) return;
    const byAge = [...tiles].sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; tiles.size > maxTiles && i < byAge.length; i++) {
      if (byAge[i][1].used === frame) break; // never drop what this frame shows
      tiles.delete(byAge[i][0]);
      spare.push(byAge[i][1].canvas);
    }
  }

  return {
    stats,

    /**
     * Draw the ground for the visible rect. The world transform must be applied.
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
     * @param {number} devicePxPerM current screen scale
     * @returns {boolean} false if some tile was missing and vectors were drawn instead
     */
    draw(ctx, rect, devicePxPerM) {
      frame++;
      const scale = lodScale(devicePxPerM, config);
      const sizeM = config.tilePx / scale;
      const { tx0, ty0, tx1, ty1 } = tileRange(rect, sizeM);
      maxTiles = Math.max(config.maxTiles, (tx1 - tx0 + 1) * (ty1 - ty0 + 1) * config.keepVisibleTimes);
      const end = now() + config.budgetMs;
      let rendered = 0;
      let complete = true;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const key = `${scale}:${tx}:${ty}`;
          const tile = tiles.get(key);
          if (tile) {
            tile.used = frame;
          } else if (rendered < config.rendersPerFrame && (rendered === 0 || now() < end)) {
            rendered++;
            render(key, scale, tx, ty, sizeM);
          } else {
            complete = false;
          }
        }
      }
      stats.rendered = rendered;
      stats.fallback = !complete;
      // Missing tiles: one vector pass over their bounding box, clipped to their squares.
      let mx0 = Infinity, my0 = Infinity, mx1 = -Infinity, my1 = -Infinity;
      if (!complete) {
        ctx.save();
        ctx.beginPath();
      }
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const t = tiles.get(`${scale}:${tx}:${ty}`);
          if (t) {
            ctx.drawImage(t.canvas, t.x, t.y, t.sizeM, t.sizeM);
            continue;
          }
          ctx.rect(tx * sizeM, ty * sizeM, sizeM, sizeM);
          mx0 = Math.min(mx0, tx * sizeM);
          my0 = Math.min(my0, ty * sizeM);
          mx1 = Math.max(mx1, (tx + 1) * sizeM);
          my1 = Math.max(my1, (ty + 1) * sizeM);
        }
      }
      if (!complete) {
        ctx.clip();
        tileRect.minX = Math.max(mx0, rect.minX);
        tileRect.minY = Math.max(my0, rect.minY);
        tileRect.maxX = Math.min(mx1, rect.maxX);
        tileRect.maxY = Math.min(my1, rect.maxY);
        ctx.fillStyle = background;
        ctx.fillRect(tileRect.minX, tileRect.minY, tileRect.maxX - tileRect.minX, tileRect.maxY - tileRect.minY);
        drawWorld(ctx, tileRect);
        ctx.restore();
      }
      evict();
      stats.tiles = tiles.size;
      return complete;
    },

    /** Drop tiles overlapping a world rect (map data changed there). */
    invalidate(rect) {
      for (const [key, t] of tiles) {
        if (t.x <= rect.maxX && t.x + t.sizeM >= rect.minX && t.y <= rect.maxY && t.y + t.sizeM >= rect.minY) {
          tiles.delete(key);
          spare.push(t.canvas);
        }
      }
      spare.length = Math.min(spare.length, 8);
    },

    clear() {
      tiles.clear();
      spare.length = 0;
    },
  };
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function defaultCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
