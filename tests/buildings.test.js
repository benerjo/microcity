import { test, assert, assertEqual, assertClose } from './runner.js';
import { roofScale, idHash, ringArea, BUILDING_STYLE } from '../src/render/buildings.js';

test('buildings: roof scale is perspective from the camera height, clamped', () => {
  assertEqual(roofScale(0), 1);
  const H = BUILDING_STYLE.cameraHeight;
  const cap = BUILDING_STYLE.heightCap;
  assertClose(roofScale(10), H / (H - cap * Math.tanh(10 / cap)), 1e-9);
  assert(roofScale(10) > H / (H - 10) - 0.01, 'low buildings keep about their height');
  assert(roofScale(170) < H / (H - cap) + 1e-9, 'towers stay under the cap');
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

test('vehicles: every vehicle type and paint draws without error, finite path', async () => {
  const { drawVehicle, CAR_PAINT } = await import('../src/render/sprites.js');
  const { VEHICLE_TUNING } = await import('../src/entities/vehicle-physics.js');
  const ctx = document.createElement('canvas').getContext('2d');
  for (const type of Object.keys(VEHICLE_TUNING)) {
    for (const color of [undefined, ...Object.keys(CAR_PAINT)]) {
      drawVehicle(ctx, { x: 10, y: 5, angle: 0.7 }, { type, color, tuning: VEHICLE_TUNING[type] }, { braking: true });
    }
  }
  assertEqual(ctx.getTransform().a, 1, 'transform restored');
  assertEqual(ctx.shadowBlur, 0, 'glow not left on');
});
