import { test, assert, assertEqual } from './runner.js';
import { createRenderScale, RENDER_SCALE_CONFIG } from '../src/core/render-scale.js';

/** Feed `seconds` of frames of `ms` each; returns how many times the scale changed. */
function feed(rs, ms, seconds) {
  let changes = 0;
  for (let t = 0; t < seconds; t += ms / 1000) if (rs.update(ms / 1000)) changes++;
  return changes;
}

test('render scale: stays at 1 while frames keep the refresh rate (60 Hz or 30 Hz)', () => {
  const a = createRenderScale();
  feed(a, 16.7, 10);
  assertEqual(a.scale, 1);
  const b = createRenderScale();
  feed(b, 33.3, 10);
  assertEqual(b.scale, 1, 'a 30 Hz display is not a slow GPU');
});

test('render scale: lowers when frames come late, never below min', () => {
  const rs = createRenderScale();
  feed(rs, 16.7, 2); // the display runs at 60 Hz
  assert(feed(rs, 50, 2) >= 1, 'scaled down');
  assert(rs.scale < 1);
  feed(rs, 50, 30);
  assertEqual(rs.scale, RENDER_SCALE_CONFIG.min);
});

test('render scale: rises again with room, not above the scale that was too slow', () => {
  const rs = createRenderScale();
  feed(rs, 16.7, 2);
  feed(rs, 40, 1.05);
  const low = rs.scale;
  assert(low < 1);
  feed(rs, 16.7, 20);
  assert(rs.scale > low && rs.scale < 1, `rises, but stays under the scale that was too slow: ${rs.scale}`);
  feed(rs, 16.7, 30);
  assertEqual(rs.scale, 1, 'back to full resolution once the ceiling expires');
  assertEqual(rs.update(5), false, 'a pause is not measured');
});
