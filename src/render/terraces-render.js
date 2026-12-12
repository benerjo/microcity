/**
 * Café terraces (world/scenery.js) seen from above: round tables with their chairs on
 * the pavement (drawn under the cars), and the umbrellas over some of them (drawn above
 * the cars, under the buildings), with their shadow on the ground. Camera transform
 * applied (meters). Decoration only: nothing here collides.
 */

export const TERRACE_STYLE = {
  tableR: 0.42,
  chair: '#5a5148',
  chairEdge: 'rgba(0, 0, 0, 0.35)',
  umbrellaR: 1.35,
  umbrellaShade: 'rgba(0, 0, 0, 0.18)',
  umbrellaRib: 'rgba(0, 0, 0, 0.22)',
  umbrellaShadow: 'rgba(0, 0, 0, 0.2)',
  shadowOffset: { x: 0.6, y: 0.8 },
};

const inRect = (t, r, pad) => t.x > r.minX - pad && t.x < r.maxX + pad && t.y > r.minY - pad && t.y < r.maxY + pad;

/**
 * Tables, chairs and the umbrellas' shadows.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} list terraces @param {any} rect
 */
export function drawTerraceFloor(ctx, list, rect, style = TERRACE_STYLE) {
  const o = style.shadowOffset;
  ctx.fillStyle = style.umbrellaShadow;
  ctx.beginPath();
  for (const t of list) {
    if (!t.umbrella || !inRect(t, rect, 3)) continue;
    ctx.moveTo(t.x + o.x + style.umbrellaR, t.y + o.y);
    ctx.arc(t.x + o.x, t.y + o.y, style.umbrellaR, 0, Math.PI * 2);
  }
  ctx.fill();
  for (const t of list) {
    if (!inRect(t, rect, 2)) continue;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ctx.fillStyle = style.chair;
    ctx.strokeStyle = style.chairEdge;
    ctx.lineWidth = 0.04;
    for (const [cx, cy] of [[0, -0.68], [0, 0.68], [-0.68, 0], [0.68, 0]]) {
      ctx.beginPath();
      ctx.roundRect(cx - 0.21, cy - 0.21, 0.42, 0.42, 0.08);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = t.table;
    ctx.beginPath();
    ctx.arc(0, 0, style.tableR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Umbrellas: eight panels in the terrace's colour, every other one shaded, ribs and a
 * finial.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} list terraces @param {any} rect
 */
export function drawUmbrellas(ctx, list, rect, style = TERRACE_STYLE) {
  const R = style.umbrellaR;
  for (const t of list) {
    if (!t.umbrella || !inRect(t, rect, 2)) continue;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle + Math.PI / 8);
    ctx.fillStyle = t.umbrella;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) ctx.lineTo(Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = style.umbrellaShade;
    ctx.beginPath();
    for (let k = 0; k < 8; k += 2) {
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
      ctx.lineTo(Math.cos(((k + 1) * Math.PI) / 4) * R, Math.sin(((k + 1) * Math.PI) / 4) * R);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = style.umbrellaRib;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos((k * Math.PI) / 4) * R, Math.sin((k * Math.PI) / 4) * R);
    }
    ctx.stroke();
    ctx.fillStyle = '#e6e1d6';
    ctx.beginPath();
    ctx.arc(0, 0, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
