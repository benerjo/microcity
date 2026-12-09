import { test, assertEqual, assertClose } from './runner.js';
import { offsetPolyline } from '../src/core/geometry.js';

test('geometry: offsetPolyline on a straight line', () => {
  // Going east, "right" on screen (y down) is south: +y.
  const o = offsetPolyline([0, 0, 10, 0], 2);
  assertEqual(Array.from(o).join(), '0,2,10,2');
});

test('geometry: offsetPolyline keeps the distance at a right-angle corner (miter)', () => {
  const o = offsetPolyline([0, 0, 10, 0, 10, 10], -1); // left side = outside of the turn
  assertClose(o[2], 11, 1e-5);
  assertClose(o[3], -1, 1e-5);
  assertClose(o[4], 11, 1e-5);
  assertClose(o[5], 10, 1e-5);
});

test('geometry: offsetPolyline limits the miter on hairpins', () => {
  const o = offsetPolyline([0, 0, 10, 0, 0, 0.01], 1, 3);
  const d = Math.hypot(o[2] - 10, o[3]);
  assertClose(d, 3, 1e-3);
});
