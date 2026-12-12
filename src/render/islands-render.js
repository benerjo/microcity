/**
 * Roundabout islands (world/road-joins.js `islands`), drawn by the ground over the ring's
 * inner edge: a light kerb, then grass, or the white painted dome of a mini roundabout.
 */

export const ISLAND_STYLE = {
  kerb: '#bdb6a8',
  mini: '#dcd9d0',
};

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, r: number, mini: boolean, outline: Float32Array, inner: Float32Array }[]} islands
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {string} grass colour of the grass inside
 */
export function drawIslands(ctx, islands, rect, grass, style = ISLAND_STYLE) {
  for (const k of islands) {
    const m = k.r + 20; // an oval reaches beyond its mean radius
    if (k.x + m < rect.minX || k.x - m > rect.maxX || k.y + m < rect.minY || k.y - m > rect.maxY) continue;
    ctx.fillStyle = style.kerb;
    fillOutline(ctx, k.outline);
    ctx.fillStyle = k.mini ? style.mini : grass;
    fillOutline(ctx, k.inner);
  }
}

function fillOutline(ctx, o) {
  ctx.beginPath();
  ctx.moveTo(o[0], o[1]);
  for (let i = 2; i < o.length; i += 2) ctx.lineTo(o[i], o[i + 1]);
  ctx.closePath();
  ctx.fill();
}
