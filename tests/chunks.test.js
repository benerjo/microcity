import { test, assert, assertEqual } from './runner.js';
import { CHUNK_DEG, chunkIndex, chunkKey, parseChunkKey, chunkBBox, chunksAround } from '../src/geo/chunks.js';

test('chunks: key round trip', () => {
  const { iy, ix } = chunkIndex(48.8556, 2.3655);
  assertEqual(chunkKey(iy, ix), '9771_473');
  const p = parseChunkKey('9771_473');
  assertEqual(p.iy, 9771);
  assertEqual(p.ix, 473);
});

test('chunks: negative coordinates floor down', () => {
  const { iy, ix } = chunkIndex(-33.8688, -0.0001);
  assertEqual(ix, -1);
  assert(iy < 0);
});

test('chunks: bbox contains the point and has the right size', () => {
  const lat = 45.764, lon = 4.8357;
  const { iy, ix } = chunkIndex(lat, lon);
  const b = chunkBBox(chunkKey(iy, ix));
  assert(b.south <= lat && lat < b.north, 'lat inside');
  assert(b.west <= lon && lon < b.east, 'lon inside');
  assert(Math.abs(b.north - b.south - CHUNK_DEG) < 1e-9, 'height');
});

test('chunks: around with radius 0 is the containing chunk', () => {
  const keys = chunksAround(48.8556, 2.3655, 0);
  assertEqual(keys.length, 1);
  assertEqual(keys[0], '9771_473');
});

test('chunks: around is sorted nearest first and covers the radius', () => {
  const keys = chunksAround(48.8556, 2.3655, 400);
  assertEqual(keys[0], '9771_473');
  assert(keys.length >= 4 && keys.length <= 12, `count ${keys.length}`);
  assert(keys.includes('9771_472'), 'west neighbor (400 m away is past the border)');
  assertEqual(new Set(keys).size, keys.length, 'unique');
});
