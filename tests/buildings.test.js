import { test, assert, assertEqual, assertClose } from './runner.js';
import { roofScale, idHash, ringArea, BUILDING_STYLE } from '../src/render/buildings.js';

test('buildings: roof scale is perspective from the camera height, clamped', () => {
  assertEqual(roofScale(0), 1);
  const H = BUILDING_STYLE.cameraHeight;
  assertClose(roofScale(H / 2), 2, 1e-9);
  assertClose(roofScale(10 * H), 1 / (1 - BUILDING_STYLE.maxHeightRatio), 1e-9, 'clamped');
  assert(roofScale(30) > roofScale(10), 'taller leans more');
});

test('buildings: ring winding sign and stable id hash', () => {
  const cw = new Float32Array([0, 0, 10, 0, 10, 10, 0, 10, 0, 0]); // clockwise on screen (y down)
  assertEqual(ringArea(cw), 100);
  const ccw = new Float32Array([0, 0, 0, 10, 10, 10, 10, 0, 0, 0]);
  assertEqual(ringArea(ccw), -100);
  assertEqual(idHash('w123'), idHash('w123'));
  assert(idHash('w123') !== idHash('w124'), 'different ids differ');
});

test('atlas: parseAtlas validates frames; the shipped atlas has every vehicle type', async () => {
  const { parseAtlas } = await import('../src/render/atlas.js');
  const { VEHICLE_TUNING } = await import('../src/entities/vehicle-physics.js');
  let threw = false;
  try { parseAtlas({ image: 'a.png', frames: { x: { x: 0, y: 0, w: -1, h: 2 } } }); } catch { threw = true; }
  assert(threw, 'negative size rejected');
  const json = parseAtlas(await (await fetch(new URL('../assets/sprites/atlas.json', import.meta.url))).json());
  for (const type of Object.keys(VEHICLE_TUNING)) assert(json.frames[`car.${type}`], `sprite for ${type}`);
  assert(json.frames['tree.0'] && json.frames['tree.1'], 'tree sprites');
});
