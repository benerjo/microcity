/**
 * Debug overlay (?debug=1): chunk grid with load state, frame stats.
 */
import { chunkBBox } from '../geo/chunks.js';

const STATE_COLORS = {
  queued: 'rgba(160, 160, 160, 0.8)',
  loading: 'rgba(240, 200, 40, 0.9)',
  loaded: 'rgba(60, 220, 90, 0.8)',
  error: 'rgba(240, 60, 60, 0.9)',
};

/**
 * World-space pass (camera transform applied).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Map<string, string>} chunkStates key -> state
 * @param {{ toWorld: Function }} projection
 * @param {number} zoom
 */
export function drawChunkGrid(ctx, chunkStates, projection, zoom) {
  ctx.lineWidth = 2 / zoom;
  ctx.font = `${12 / zoom}px monospace`;
  for (const [key, state] of chunkStates) {
    const b = chunkBBox(key);
    const nw = projection.toWorld(b.north, b.west);
    const se = projection.toWorld(b.south, b.east);
    ctx.strokeStyle = STATE_COLORS[state] || '#fff';
    ctx.strokeRect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillText(`${key} ${state}`, nw.x + 4 / zoom, nw.y + 14 / zoom);
  }
}

/**
 * Screen-space text block.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string[]} lines
 */
export function drawDebugText(ctx, lines) {
  ctx.font = '12px monospace';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(6, 6, 300, lines.length * 15 + 8);
  ctx.fillStyle = '#7f7';
  lines.forEach((l, i) => ctx.fillText(l, 12, 22 + i * 15));
}

/**
 * World-space pass: the car's collision box and the wall segments near it.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('../world/spatial-hash.js').createSegmentGrid>} grid
 * @param {{ x: number, y: number, angle: number, halfLength: number, halfWidth: number }} car
 * @param {number} zoom
 */
export function drawCollisionDebug(ctx, grid, car, zoom) {
  const r = 30;
  const c = grid.coords;
  ctx.lineWidth = 2 / zoom;
  ctx.strokeStyle = 'rgba(255, 60, 200, 0.9)';
  ctx.beginPath();
  for (const i of grid.query(car.x - r, car.y - r, car.x + r, car.y + r)) {
    ctx.moveTo(c[i * 4], c[i * 4 + 1]);
    ctx.lineTo(c[i * 4 + 2], c[i * 4 + 3]);
  }
  ctx.stroke();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.strokeStyle = 'rgba(0, 255, 255, 0.9)';
  ctx.strokeRect(-car.halfLength, -car.halfWidth, car.halfLength * 2, car.halfWidth * 2);
  ctx.restore();
}
