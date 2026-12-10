/** Shared test fixtures for street AI: a square street grid. */

/**
 * n x n street grid, `block` meters apart; node id = row * 10 + col.
 * @returns {any[]} roads
 */
export function gridRoads({ n = 5, block = 200, props = {} } = {}) {
  const roads = [];
  const mk = (id, ids) => {
    const points = new Float32Array(ids.flatMap((k) => [(k % 10) * block, Math.floor(k / 10) * block]));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
      minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1]);
    }
    return { id, name: id, cls: 'residential', width: 8, drivable: true, sidewalk: true, oneway: 0, layer: 0, tunnel: false, nodes: ids, points, bbox: { minX, minY, maxX, maxY }, ...props };
  };
  const idx = [...Array(n).keys()];
  for (let r = 0; r < n; r++) roads.push(mk(`r${r}`, idx.map((c) => r * 10 + c)));
  for (let c = 0; c < n; c++) roads.push(mk(`c${c}`, idx.map((r) => r * 10 + c)));
  return roads;
}

/** A car-like object at rest. */
export function still(x, y, angle = 0) {
  return { x, y, prevX: x, prevY: y, angle, vx: 0, vy: 0, speed: 0, halfLength: 2.15, halfWidth: 0.9 };
}
