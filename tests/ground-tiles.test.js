import { test, assert, assertEqual } from './runner.js';
import { lodScale, tileRange, createGroundTiles, TILE_CONFIG } from '../src/render/ground-tiles.js';

test('ground tiles: LOD scale is the nearest power of two (log scale), clamped', () => {
  assertEqual(lodScale(9), 8);
  assertEqual(lodScale(12), 16);
  assertEqual(lodScale(16), 16);
  assertEqual(lodScale(0.7), 0.5);
  assertEqual(lodScale(0.75), 1);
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

test('ground tiles: renders a few tiles per frame, vectors until complete, then cached', () => {
  const calls = [];
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 2, budgetMs: 1e9, maxTiles: 100 };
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
  assertEqual(calls.length, 3, '2 tile renders + one vector pass for the tiles still missing');
  assert(calls[2].minY >= 8 - 1e-9, 'vector pass limited to the missing row (y >= 8)');
  tiles.draw(fakeCtx(), wide, 8);
  assertEqual(tiles.draw(fakeCtx(), wide, 8), true, 'complete after 3 frames');

  tiles.invalidate({ minX: 20, minY: 0, maxX: 22, maxY: 1 });
  calls.length = 0;
  tiles.draw(fakeCtx(), wide, 8);
  assertEqual(calls.length, 1, 'only the invalidated tile is rendered again');
  assert(calls[0].minX < 16 + 0.2 && calls[0].maxX > 24 - 0.2, 'tile 2 with its border');
});

test('ground tiles: least recently used tiles are evicted', () => {
  const config = { ...TILE_CONFIG, tilePx: 64, rendersPerFrame: 100, budgetMs: 1e9, maxTiles: 4, keepVisibleTimes: 1 };
  const tiles = createGroundTiles({ background: '#000', config, drawWorld: () => {} });
  tiles.draw(fakeCtx(), { minX: 0, minY: 0, maxX: 31, maxY: 7 }, 8); // 4 tiles
  tiles.draw(fakeCtx(), { minX: 100, minY: 0, maxX: 107, maxY: 7 }, 8); // 1 more
  assertEqual(tiles.stats.tiles, 4);
});
