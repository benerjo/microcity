/**
 * Trees seen from above. The shadows lie on the ground (drawn into the cached ground
 * tiles); the crowns stand above the cars (drawn every frame after the vehicles, before
 * the buildings), so a car passes under a tree instead of over it.
 *
 * A crown = five lobes around a center disc (an irregular, leafy outline) with a darker
 * rim, one of two greens and a highlight towards the light; size, green and lobe angle
 * come from the tree's id. The tree list is rebuilt only when the world's point list
 * changes; each pass is one path, without allocations per frame.
 */
import { idHash } from './buildings.js';

/** Crown radius range (meters), colors, shadow offset (same light as the buildings). */
export const TREE = {
  radius: [2.2, 3.1],
  greens: ['#3f7a37', '#4f8a3c'],
  dark: 'rgba(30, 62, 30, 0.9)',
  light: 'rgba(140, 190, 100, 0.45)',
  shadow: 'rgba(0, 0, 0, 0.22)',
  shadowOffset: { x: 0.9, y: 1.1 },
};

/** Per tree: x, y, radius, green index, lobe angle. */
const STRIDE = 5;
let cachedFrom = null;
let data = new Float32Array(0);
let count = 0;
/** Indices of the trees in view this frame (reused). */
let visible = new Int32Array(0);

/** The trees of the world's point list (rebuilt when the list changes). */
function treesOf(points) {
  if (points === cachedFrom) return;
  cachedFrom = points;
  let n = 0;
  for (const f of points) if (f.cls === 'tree') n++;
  if (data.length < n * STRIDE) {
    data = new Float32Array(n * STRIDE);
    visible = new Int32Array(n);
  }
  count = 0;
  for (const f of points) {
    if (f.cls !== 'tree') continue;
    const h = idHash(f.id);
    const o = count++ * STRIDE;
    data[o] = f.x;
    data[o + 1] = f.y;
    data[o + 2] = TREE.radius[0] + ((h % 97) / 96) * (TREE.radius[1] - TREE.radius[0]);
    data[o + 3] = (h >> 7) % TREE.greens.length;
    data[o + 4] = ((h >> 9) % 360) * (Math.PI / 180);
  }
}

/** Trees within the rect (indices into `visible`); returns how many. */
function cull(rect) {
  const pad = TREE.radius[1] + 2;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const x = data[i * STRIDE], y = data[i * STRIDE + 1];
    if (x >= rect.minX - pad && x <= rect.maxX + pad && y >= rect.minY - pad && y <= rect.maxY + pad) visible[n++] = i;
  }
  return n;
}

/** Add the lobes of tree i to the current path. */
function lobes(ctx, i, scale, dx, dy) {
  const o = i * STRIDE;
  const x = data[o] + dx, y = data[o + 1] + dy, rr = data[o + 2] * scale, turn = data[o + 4];
  ctx.moveTo(x + rr * 0.62, y);
  ctx.arc(x, y, rr * 0.62, 0, Math.PI * 2);
  for (let k = 0; k < 5; k++) {
    const a = turn + (k * Math.PI * 2) / 5;
    const cx = x + Math.cos(a) * rr * 0.45;
    const cy = y + Math.sin(a) * rr * 0.45;
    ctx.moveTo(cx + rr * 0.5, cy);
    ctx.arc(cx, cy, rr * 0.5, 0, Math.PI * 2);
  }
}

function fillPass(ctx, n, style, scale, dx, dy, green = -1) {
  ctx.beginPath();
  for (let j = 0; j < n; j++) {
    const i = visible[j];
    if (green < 0 || data[i * STRIDE + 3] === green) lobes(ctx, i, scale, dx, dy);
  }
  ctx.fillStyle = style;
  ctx.fill('nonzero');
}

/**
 * Tree shadows on the ground (ground tiles).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} points world points @param {any} rect
 * @returns {number} trees drawn
 */
export function drawTreeShadows(ctx, points, rect) {
  treesOf(points);
  const n = cull(rect);
  if (n) fillPass(ctx, n, TREE.shadow, 1, TREE.shadowOffset.x, TREE.shadowOffset.y);
  return n;
}

/**
 * Tree crowns, above the cars (every frame).
 * @param {CanvasRenderingContext2D} ctx @param {any[]} points world points @param {any} rect
 * @returns {number} trees drawn
 */
export function drawTreeCrowns(ctx, points, rect) {
  treesOf(points);
  const n = cull(rect);
  if (!n) return 0;
  fillPass(ctx, n, TREE.dark, 1.06, 0, 0);
  for (let g = 0; g < TREE.greens.length; g++) fillPass(ctx, n, TREE.greens[g], 0.96, 0, 0, g);
  fillPass(ctx, n, TREE.light, 0.5, -0.35, -0.45);
  return n;
}
