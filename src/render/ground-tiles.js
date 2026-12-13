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
 * Ground layer cache: the static map (areas, roads, barriers, buildings, trees) is
 * pre-rendered into fixed world tiles at a power-of-two scale (level of detail), and
 * each frame only blits the visible tiles. Tiles are rendered within a time budget per
 * frame: missing visible tiles first, then stale ones, then a ring around the view
 * (ready before the camera gets there). A visible tile still missing is replaced by a
 * cached tile of the next coarser or finer scale, else left as background: never a
 * vector pass over the screen (tens of ms on a large screen).
 * Tiles overlapping a chunk that loads or unloads become stale: still shown until
 * rendered again. The scale keeps its level of detail until the zoom moves clearly away
 * (no flip-flop when the camera zooms with speed).
 * A rendered tile is frozen into an ImageBitmap (`transferToImageBitmap`), which is what
 * each frame draws: Firefox sends the pixels of a canvas source to the GPU again on every
 * drawImage, even unchanged, and its accelerated canvas then falls back to software for
 * good (Mozilla bug 2097484: 27 ms of ground per frame at 1080p, 15 FPS); an ImageBitmap
 * stays on the GPU. The canvas goes back to the spares for the next tile.
 */

export const TILE_CONFIG = {
  /** Tile bitmap size in device pixels (plus a 1 px overlap border, see below). */
  tilePx: 512,
  /** Least recently used tiles beyond this are dropped (~1 MB each)... */
  maxTiles: 48,
  /** ...but always keep this many times the tiles visible in a frame (big screens). */
  keepVisibleTimes: 2,
  /** Tile renders allowed per frame: at least one, more while within budgetMs. */
  rendersPerFrame: 6,
  budgetMs: 5,
  /** Tiles rendered ahead around the visible ones (once those are done). */
  prefetchRing: 1,
  /** A tile is never drawn more than 2^upscaleMax bigger than its resolution (×1.19:
   * an upscaled bitmap looks blurred); the finer level is taken before that. */
  upscaleMax: 0.25,
  /** Back to a coarser level only once the current one is this far (in powers of two)
   * past the point where the coarser one would be chosen (no flip-flop while zooming). */
  lodHysteresis: 0.2,
  /** LOD scales (device px per meter) are powers of two in this range. */
  minScale: 0.5,
  maxScale: 32,
};

/**
 * Power-of-two scale for the screen scale, leaning to the finer one: tiles are drawn at
 * most 2^upscaleMax bigger than their resolution (sharp), at most 2^(1 - upscaleMax)
 * smaller (always rounding up would render and blit up to 4 times the pixels).
 * @param {number} devicePxPerM @returns {number}
 */
export function lodScale(devicePxPerM, cfg = TILE_CONFIG) {
  const s = 2 ** Math.ceil(Math.log2(Math.max(devicePxPerM, 1e-6)) - cfg.upscaleMax);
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
/**
 * Map key of a tile: a small integer (a string key built every frame per tile was
 * garbage). The scale is a power of two (2^-8 to 2^7), the tile indices wrap every 8192
 * tiles (16 km at the finest scale, far more than the few dozen tiles kept).
 * @param {number} scale @param {number} tx @param {number} ty @returns {number}
 */
export function tileKey(scale, tx, ty) {
  return ((Math.round(Math.log2(scale)) + 8) & 15) * 67108864 + (tx & 8191) * 8192 + (ty & 8191);
}

export function createGroundTiles({ drawWorld, background, createCanvas = defaultCanvas, config = TILE_CONFIG }) {
  /** @type {Map<number, { image: any, scale: number, x: number, y: number, sizeM: number, used: number }>} */
  const tiles = new Map();
  /** Canvases to render tiles into, reused (allocation is the slow part). */
  const spare = [];

  /** Freeze a rendered canvas into the image drawn every frame (see the header). */
  function freeze(canvas) {
    if (typeof canvas.transferToImageBitmap !== 'function') return canvas; // the canvas itself
    const image = canvas.transferToImageBitmap();
    spare.push(canvas);
    return image;
  }

  /** A tile image is no longer used: free its bitmap, or keep its canvas for reuse. */
  function release(image) {
    if (typeof image.close === 'function') image.close();
    else spare.push(image);
  }
  let frame = 0;
  let maxTiles = config.maxTiles;
  const tileRect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const stats = { tiles: 0, rendered: 0, fallback: false };

  let currentScale = 0;

  function pickScale(devicePxPerM) {
    if (currentScale) {
      const ideal = Math.log2(Math.max(devicePxPerM, 1e-6));
      const cur = Math.log2(currentScale);
      const clampedIdeal = Math.min(Math.log2(config.maxScale), Math.max(Math.log2(config.minScale), ideal));
      // Too coarse (blurred): change at once. Finer than needed: keep it a little longer.
      const blur = clampedIdeal - cur;
      if (blur <= config.upscaleMax && -blur < 1 - config.upscaleMax + config.lodHysteresis) return currentScale;
    }
    currentScale = lodScale(devicePxPerM, config);
    return currentScale;
  }

  /** A missing tile: the part of a cached coarser tile over it, else finer tiles. */
  function substitute(ctx, scale, tx, ty, sizeM) {
    const wx = tx * sizeM, wy = ty * sizeM;
    const parent = tiles.get(tileKey(scale / 2, Math.floor(tx / 2), Math.floor(ty / 2)));
    if (parent) {
      parent.used = frame;
      const k = parent.scale;
      ctx.drawImage(parent.image, (wx - parent.x) * k, (wy - parent.y) * k, sizeM * k, sizeM * k, wx, wy, sizeM, sizeM);
      return;
    }
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const c = tiles.get(tileKey(scale * 2, 2 * tx + dx, 2 * ty + dy));
        if (!c) continue;
        c.used = frame;
        ctx.drawImage(c.image, c.x, c.y, c.sizeM, c.sizeM);
      }
    }
  }

  function render(key, scale, tx, ty, sizeM, old) {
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
    if (old) release(old.image);
    tiles.set(key, { image: freeze(canvas), scale, x: tileRect.minX, y: tileRect.minY, sizeM: sizeM + 2 * border, used: frame, stale: false });
  }

  /** Over the limit: drop the least recently used tiles (rare: only after a move). */
  function evict() {
    while (tiles.size > maxTiles) {
      let oldKey = -1, oldUsed = Infinity;
      for (const [k, t] of tiles) if (t.used < oldUsed) { oldUsed = t.used; oldKey = k; }
      if (oldKey < 0 || oldUsed === frame) break; // never drop what this frame shows
      release(tiles.get(oldKey).image);
      tiles.delete(oldKey);
    }
  }

  return {
    stats,

    /**
     * Draw the ground for the visible rect. The world transform must be applied.
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
     * @param {number} devicePxPerM current screen scale
     * @returns {boolean} false if some visible tile was missing or stale
     */
    draw(ctx, rect, devicePxPerM) {
      frame++;
      const scale = pickScale(devicePxPerM);
      const sizeM = config.tilePx / scale;
      const tx0 = Math.floor(rect.minX / sizeM), ty0 = Math.floor(rect.minY / sizeM);
      const tx1 = Math.floor(rect.maxX / sizeM), ty1 = Math.floor(rect.maxY / sizeM);
      const ring = config.prefetchRing;
      maxTiles = Math.max(config.maxTiles,
        (tx1 - tx0 + 1 + 2 * ring) * (ty1 - ty0 + 1 + 2 * ring) * config.keepVisibleTimes);
      const end = now() + config.budgetMs;
      let rendered = 0;
      // Pass 0: visible tiles missing; 1: visible but stale; 2: the ring around.
      passes: for (let pass = 0; pass < 3; pass++) {
        const r = pass === 2 ? ring : 0;
        for (let ty = ty0 - r; ty <= ty1 + r; ty++) {
          for (let tx = tx0 - r; tx <= tx1 + r; tx++) {
            if (pass === 2 && tx >= tx0 && tx <= tx1 && ty >= ty0 && ty <= ty1) continue;
            const key = tileKey(scale, tx, ty);
            const t = tiles.get(key);
            if (t) t.used = frame;
            if (pass === 1 ? !(t && t.stale) : t) continue;
            if (rendered >= config.rendersPerFrame || (rendered > 0 && now() >= end)) break passes;
            rendered++;
            render(key, scale, tx, ty, sizeM, t);
          }
        }
      }
      stats.rendered = rendered;
      let complete = true;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const t = tiles.get(tileKey(scale, tx, ty));
          if (t) {
            ctx.drawImage(t.image, t.x, t.y, t.sizeM, t.sizeM);
            if (t.stale) complete = false;
            continue;
          }
          complete = false;
          substitute(ctx, scale, tx, ty, sizeM);
        }
      }
      stats.fallback = !complete;
      evict();
      stats.tiles = tiles.size;
      return complete;
    },

    /** Map data changed over a world rect: its tiles are stale (shown until redrawn). */
    invalidate(rect) {
      for (const t of tiles.values()) {
        if (t.x <= rect.maxX && t.x + t.sizeM >= rect.minX && t.y <= rect.maxY && t.y + t.sizeM >= rect.minY) {
          t.stale = true;
        }
      }
    },

    clear() {
      for (const t of tiles.values()) if (typeof t.image.close === 'function') t.image.close();
      tiles.clear();
      spare.length = 0;
      currentScale = 0;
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
