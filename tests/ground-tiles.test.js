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
import { test, assert, assertEqual } from './runner.js';
import { lodScale, tileRange, createGroundTiles, TILE_CONFIG } from '../src/render/ground-tiles.js';

test('ground tiles: LOD scale is a power of two, never upscaled more than ×1.19, clamped', () => {
  assertEqual(lodScale(9), 8, '×1.125');
  assertEqual(lodScale(10), 16, '×1.25 would blur: the finer level');
  assertEqual(lodScale(12), 16);
  assertEqual(lodScale(16), 16);
  assertEqual(lodScale(0.55), 0.5);
  assertEqual(lodScale(0.7), 1);
  assertEqual(lodScale(0.01), TILE_CONFIG.minScale);
  assertEqual(lodScale(500), TILE_CONFIG.maxScale);
});

test('ground tiles: tileRange covers the rect, negative coordinates included', () => {
  const r = tileRange({ minX: -10, minY: 5, maxX: 70, maxY: 31 }, 32);
  assertEqual([r.tx0, r.ty0, r.tx1, r.ty1].join(), '-1,0,2,0');
});

/** Fake 2D context recording drawImage calls. */
function fakeCtx() {
  const nop = () => {};
  return { images: 0, drawImage() { this.images++; }, save: nop, restore: nop, beginPath: nop, rect: nop, clip: nop, fillRect: nop };
}

test('ground tiles: renders a few tiles per frame, then cached; never a vector pass', () => {
  const calls = [];
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 2, budgetMs: 1e9, maxTiles: 100, prefetchRing: 0 };
  const tiles = createGroundTiles({ background: '#000', config, drawWorld: (c, r) => calls.push({ ...r }) });
  const rect = { minX: 0, minY: 0, maxX: 15, maxY: 7 }; // scale 8 -> tiles of 8 m: 2 x 1
  assertEqual(tiles.draw(fakeCtx(), rect, 8), true, '2 tiles fit the budget');
  assertEqual(calls.length, 2);
  const ctx = fakeCtx();
  calls.length = 0;
  assertEqual(tiles.draw(ctx, rect, 8), true);
  assertEqual(calls.length, 0, 'cached: no world drawing');
  assertEqual(ctx.images, 2);

  const wide = { minX: 0, minY: 0, maxX: 31, maxY: 15 }; // 4 x 2 tiles, 6 missing
  calls.length = 0;
  assertEqual(tiles.draw(fakeCtx(), wide, 8), false, 'missing tiles');
  assertEqual(calls.length, 2, 'only the 2 tile renders of the budget');
  tiles.draw(fakeCtx(), wide, 8);
  assertEqual(tiles.draw(fakeCtx(), wide, 8), true, 'complete after 3 frames');

  tiles.invalidate({ minX: 20, minY: 0, maxX: 22, maxY: 1 });
  calls.length = 0;
  const shown = fakeCtx();
  assertEqual(tiles.draw(shown, wide, 8), true, 'stale tile rendered again in the frame');
  assertEqual(calls.length, 1, 'only the invalidated tile is rendered again');
  assert(calls[0].minX < 16 + 0.2 && calls[0].maxX > 24 - 0.2, 'tile 2 with its border');
  assertEqual(shown.images, 8);
});

test('ground tiles: a stale tile stays on screen until its turn', () => {
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 1, budgetMs: 1e9, maxTiles: 100, prefetchRing: 0 };
  const tiles = createGroundTiles({ background: '#000', config, drawWorld: () => {} });
  const rect = { minX: 0, minY: 0, maxX: 15, maxY: 7 };
  tiles.draw(fakeCtx(), rect, 8);
  tiles.draw(fakeCtx(), rect, 8);
  tiles.invalidate(rect);
  const ctx = fakeCtx();
  assertEqual(tiles.draw(ctx, rect, 8), false, 'one of the two still stale');
  assertEqual(ctx.images, 2, 'both drawn');
});

test('ground tiles: missing tiles borrow a cached coarser tile; LOD keeps its scale near the midpoint', () => {
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 1, budgetMs: 1e9, maxTiles: 100, prefetchRing: 0 };
  const tiles = createGroundTiles({ background: '#000', config, drawWorld: () => {} });
  tiles.draw(fakeCtx(), { minX: 0, minY: 0, maxX: 15, maxY: 15 }, 4); // scale 4: one 16 m tile
  // Zoom in clearly: scale 8, 2 x 2 tiles of 8 m, one rendered, three borrowed.
  const ctx = fakeCtx();
  assertEqual(tiles.draw(ctx, { minX: 0, minY: 0, maxX: 15, maxY: 15 }, 8), false);
  assertEqual(ctx.images, 4, '1 own tile + 3 parts of the coarser one');
  // 5.9 px/m is past the 4/8 midpoint (5.66) but within the hysteresis: still scale 8.
  const near = fakeCtx();
  tiles.draw(near, { minX: 0, minY: 0, maxX: 15, maxY: 15 }, 5.9);
  assertEqual(tiles.stats.rendered, 1, 'keeps rendering scale-8 tiles');
});

test('ground tiles: least recently used tiles are evicted', () => {
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 100, budgetMs: 1e9, maxTiles: 4, keepVisibleTimes: 1, prefetchRing: 0 };
  const tiles = createGroundTiles({ background: '#000', config, drawWorld: () => {} });
  tiles.draw(fakeCtx(), { minX: 0, minY: 0, maxX: 31, maxY: 7 }, 8); // 4 tiles
  tiles.draw(fakeCtx(), { minX: 100, minY: 0, maxX: 107, maxY: 7 }, 8); // 1 more
  assertEqual(tiles.stats.tiles, 4);
});

test('ground tiles: drawn as frozen bitmaps; canvases reused, replaced and evicted bitmaps freed', () => {
  let made = 0, closed = 0;
  const createCanvas = () => {
    made++;
    return {
      getContext: () => ({ setTransform() {}, fillRect() {} }),
      transferToImageBitmap: () => ({ bitmap: true, close() { closed++; } }),
    };
  };
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 100, budgetMs: 1e9, maxTiles: 4, keepVisibleTimes: 1, prefetchRing: 0 };
  const tiles = createGroundTiles({ background: '#000', config, drawWorld: () => {}, createCanvas });
  const drawn = [];
  const ctx = { ...fakeCtx(), drawImage(img) { drawn.push(img); } };
  tiles.draw(ctx, { minX: 0, minY: 0, maxX: 31, maxY: 7 }, 8); // 4 tiles
  assertEqual(made, 1, 'one canvas renders every tile');
  assert(drawn.length === 4 && drawn.every((d) => d.bitmap), 'the frame draws bitmaps');
  tiles.invalidate({ minX: 0, minY: 0, maxX: 1, maxY: 1 });
  tiles.draw(ctx, { minX: 0, minY: 0, maxX: 31, maxY: 7 }, 8);
  assertEqual(closed, 1, 'the stale tile bitmap is freed once rendered again');
  tiles.draw(ctx, { minX: 96, minY: 0, maxX: 103, maxY: 7 }, 8); // 1 new tile
  assertEqual(closed, 2, 'evicted bitmap freed');
  assertEqual(made, 1);
  tiles.clear();
  assertEqual(closed, 6, 'clear frees them all');
});
