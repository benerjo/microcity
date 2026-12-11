import { test, assert, assertEqual } from './runner.js';
import { roadJoins, taperOutline, JOIN_CONFIG } from '../src/world/road-joins.js';

/** A road through the given [nodeId, x, y] vertices. */
function road(cls, width, lanes, verts, extra = {}) {
  const points = new Float32Array(verts.flatMap(([, x, y]) => [x, y]));
  return {
    id: `w${cls}${verts[0][0]}`, cls, width, lanes, drivable: true, oneway: 0, layer: 0, tunnel: false,
    bridge: false, sidewalk: true, nodes: verts.map((v) => v[0]), points, ...extra,
  };
}

test('road joins: lane markings stop at a junction, beyond the crossing road', () => {
  // Main road along x (8 m, 2 lanes) crossed at x = 0 by a 10 m road.
  const main = road('primary', 8, 2, [[1, -60, 0], [2, 0, 0], [3, 60, 0]]);
  const cross = road('primary', 10, 2, [[4, 0, -60], [2, 0, 0], [5, 0, 60]]);
  const { markings } = roadJoins([main, cross]);
  const lines = markings.get(main);
  assertEqual(lines.length, 2, 'one centre line on each side of the junction');
  const xs = lines.flatMap((l) => [l[0], l[l.length - 2]]).map(Math.abs).sort((a, b) => a - b);
  const clear = 5 + JOIN_CONFIG.markingClearM;
  assert(Math.abs(xs[0] - clear) < 1e-3 && Math.abs(xs[1] - clear) < 1e-3, `ends ${clear} m from the centre: ${xs}`);
  const plain = roadJoins([main]).markings.get(main);
  assertEqual(plain.length, 1, 'no junction: one line end to end');
});

test('road joins: a taper where a way continues into a narrower one', () => {
  const wide = road('primary', 10, 3, [[1, -50, 0], [2, 0, 0]]);
  const narrow = road('primary', 7, 2, [[2, 0, 0], [3, 50, 0]]);
  const { tapers } = roadJoins([wide, narrow]);
  assertEqual(tapers.length, 1);
  const t = tapers[0];
  assertEqual(t.points[0], 0, 'starts at the node');
  assert(Math.abs(t.half[0] - 5) < 1e-6 && Math.abs(t.half[t.half.length - 1] - 3.5) < 1e-6, 'from wide to narrow');
  const len = t.points[t.points.length - 2];
  assert(len >= JOIN_CONFIG.taperMinM && len <= JOIN_CONFIG.taperMaxM, `length ${len}`);
  const o = taperOutline(t, 0.5);
  assertEqual(o.length, 2 * t.points.length, 'both sides');
  assert(Math.abs(Math.abs(o[1]) - 5.5) < 1e-6, 'grown by the pad');
  // Same width: no taper. Straight through a junction: still one.
  assertEqual(roadJoins([wide, road('primary', 10, 3, [[2, 0, 0], [3, 50, 0]])]).tapers.length, 0);
  const side = road('residential', 6, 2, [[2, 0, 0], [9, 0, 40]]);
  assertEqual(roadJoins([wide, narrow, side]).tapers.length, 1, 'the side road is not a continuation');
});

test('road joins: end caps never wider than the road they join; dead ends get their own width', () => {
  // A 7 m side street ending on a 6.4 m road at node 2; the far end is a dead end.
  const main = road('secondary', 6.4, 2, [[1, -40, 0], [2, 0, 0], [3, 40, 0]]);
  const side = road('residential', 7, 2, [[2, 0, 0], [4, 0, 30]]);
  const { caps } = roadJoins([main, side]);
  const at = (x, y) => caps.filter((c) => c.x === x && c.y === y).map((c) => c.r);
  assertEqual(at(0, 0).join(), '3.2', 'the side street ends within the main road');
  assertEqual(at(0, 30).join(), '3.5', 'dead end: full round end');
  assertEqual(at(-40, 0).join(), '3.2');
  const bridge = road('secondary', 6.4, 2, [[7, 0, 50], [8, 0, 90]], { layer: 1, bridge: true });
  assert(!roadJoins([bridge]).caps.length, 'bridges keep their round line caps');
});
