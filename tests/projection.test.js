import { test, assertClose } from './runner.js';
import { createProjection, METERS_PER_DEGREE } from '../src/geo/projection.js';

test('projection: origin maps to (0, 0)', () => {
  const p = createProjection({ lat: 48.8584, lon: 2.2945 });
  const { x, y } = p.toWorld(48.8584, 2.2945);
  assertClose(x, 0);
  assertClose(y, 0);
});

test('projection: north is negative y', () => {
  const p = createProjection({ lat: 0, lon: 0 });
  const { y } = p.toWorld(0.001, 0);
  assertClose(y, -0.001 * METERS_PER_DEGREE, 1e-6);
});

test('projection: east distance shrinks with cos(lat)', () => {
  const p = createProjection({ lat: 60, lon: 10 });
  const { x } = p.toWorld(60, 10.001);
  assertClose(x, 0.001 * METERS_PER_DEGREE * 0.5, 1e-6);
});

test('projection: toGeo is the inverse of toWorld', () => {
  const p = createProjection({ lat: 45.764, lon: 4.8357 });
  const w = p.toWorld(45.77, 4.84);
  const g = p.toGeo(w.x, w.y);
  assertClose(g.lat, 45.77, 1e-9);
  assertClose(g.lon, 4.84, 1e-9);
});
