/**
 * Module worker running parseOsm off the main thread.
 * In:  { id, raw, origin: { lat, lon } }
 * Out: { id, parsed } with every Float32Array buffer transferred, or { id, error }.
 */
import { parseOsm } from './parser.js';
import { createProjection } from '../geo/projection.js';
import { GROUPS } from '../world/world.js';

self.onmessage = (e) => {
  const { id, raw, origin } = e.data;
  try {
    const parsed = parseOsm(raw, createProjection(origin));
    self.postMessage({ id, parsed }, transferables(parsed));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};

/** Buffers of all geometry arrays, so they move to the main thread without copying. */
export function transferables(parsed) {
  const list = new Set(); // a buffer listed twice would throw DataCloneError
  for (const g of GROUPS) {
    for (const f of parsed[g]) {
      if (f.points) list.add(f.points.buffer);
      if (f.rings) for (const r of f.rings) list.add(r.buffer);
    }
  }
  return [...list];
}
