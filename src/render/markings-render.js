/**
 * Road markings of world/street-layout.js, drawn into the ground tiles over the roads:
 * kerb lines (double or single yellow, white motorway edges), zebra crossings (stripes
 * along the road, stud lines for signal crossings), stop lines with "STOP" painted long
 * for the approaching driver, give-way double dashed lines and triangles, signal lines.
 * Camera transform applied (meters).
 */

export const MARKING_STYLE = {
  white: 'rgba(238, 236, 226, 0.88)',
  yellow: 'rgba(232, 188, 52, 0.9)',
  kerbWidth: 0.12,
  stopWidth: 0.3,
  giveWayWidth: 0.15,
  giveWayDash: [0.6, 0.3],
  signalWidth: 0.2,
  studDash: [0.3, 0.3],
  /** "STOP": letter height across, stretched along the road (m). */
  textSize: 1,
  textStretch: 3.2,
  font: 'bold 10px sans-serif',
};

const near = (m, r, pad) => m.x > r.minX - pad && m.x < r.maxX + pad && m.y > r.minY - pad && m.y < r.maxY + pad;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('../world/street-layout.js').streetLayout>} layout
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 */
export function drawMarkings(ctx, layout, rect, style = MARKING_STYLE) {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.lineWidth = style.kerbWidth;
  for (const k of layout.kerbs) {
    const p = k.points, b = k.bbox;
    if (b.maxX < rect.minX || b.minX > rect.maxX || b.maxY < rect.minY || b.minY > rect.maxY) continue;
    ctx.strokeStyle = k.colour === 'white' ? style.white : style.yellow;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  }

  ctx.fillStyle = style.white;
  ctx.strokeStyle = style.white;
  for (const z of layout.zebras) {
    if (!near(z, rect, 12)) continue;
    frame(ctx, z);
    const h = z.half - 0.2, d = z.depth / 2, st = z.stripe;
    // Stripes run along the road, laid side by side across it.
    for (let y = -h; y < h; y += 2 * st) ctx.fillRect(-d, y, 2 * d, Math.min(st, h - y));
    if (z.kind === 'signals') {
      ctx.lineWidth = style.signalWidth;
      ctx.setLineDash(style.studDash);
      for (const e of [-1, 1]) line(ctx, e * (d + 0.4), -h, e * (d + 0.4), h);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  for (const l of layout.lines) {
    if (!near(l, rect, 12)) continue;
    frame(ctx, l);
    if (l.kind === 'giveway') {
      ctx.lineWidth = style.giveWayWidth;
      ctx.setLineDash(style.giveWayDash);
      line(ctx, 0, l.from, 0, l.to);
      line(ctx, -0.35, l.from, -0.35, l.to);
      ctx.setLineDash([]);
    } else {
      ctx.lineWidth = l.kind === 'stop' ? style.stopWidth : style.signalWidth;
      line(ctx, 0, l.from, 0, l.to);
    }
    ctx.restore();
  }

  ctx.font = style.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const t of layout.texts) {
    if (!near(t, rect, 12)) continue;
    // Read by the approaching driver: letters stand along the travel direction.
    frame(ctx, t);
    ctx.rotate(Math.PI / 2);
    ctx.scale(style.textSize / 10, (style.textSize * style.textStretch) / 10);
    ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }

  for (const t of layout.triangles) {
    if (!near(t, rect, 12)) continue;
    frame(ctx, t);
    // Apex towards the approaching driver.
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(0, -0.6);
    ctx.lineTo(0, 0.6);
    ctx.closePath();
    ctx.lineWidth = 0.15;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Local frame of a marking: +x along the travel (or road) direction, +y the driver's
 * right. Undone by ctx.restore(). */
function frame(ctx, m) {
  ctx.save();
  ctx.transform(m.dx, m.dy, -m.dy, m.dx, m.x, m.y);
}

function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
