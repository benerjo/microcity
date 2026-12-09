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
