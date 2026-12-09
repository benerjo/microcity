/**
 * Procedural placeholder sprites, drawn in world units (meters) with the camera
 * transform applied. The sprite atlas (M4) will replace these behind the same API.
 */

export const CAR_COLORS = {
  player: { body: '#d23b2f', roof: '#b02a22', glass: '#24323f' },
};

/**
 * Draw a car centred at (x, y), heading `angle` (0 = east), length along the heading.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, angle: number }} pose
 * @param {{ length: number, width: number }} size
 * @param {{ body: string, roof: string, glass: string }} colors
 * @param {{ braking?: boolean }} [state]
 */
export function drawCar(ctx, pose, size, colors, state = {}) {
  const L = size.length;
  const W = size.width;
  const hl = L / 2;
  const hw = W / 2;
  // Shadow, offset towards the bottom-right of the screen.
  ctx.save();
  ctx.translate(pose.x + 0.35, pose.y + 0.45);
  ctx.rotate(pose.angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, L, W, 0.5);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);

  // Body.
  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, L, W, 0.55);
  ctx.fill();

  // Windscreen, roof, rear window.
  ctx.fillStyle = colors.glass;
  ctx.beginPath();
  ctx.roundRect(L * 0.08, -hw + 0.18, L * 0.2, W - 0.36, 0.2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-L * 0.36, -hw + 0.22, L * 0.12, W - 0.44, 0.15);
  ctx.fill();
  ctx.fillStyle = colors.roof;
  ctx.fillRect(-L * 0.24, -hw + 0.2, L * 0.32, W - 0.4);

  // Lights.
  ctx.fillStyle = '#f4f0c8';
  ctx.fillRect(hl - 0.2, -hw + 0.15, 0.18, 0.4);
  ctx.fillRect(hl - 0.2, hw - 0.55, 0.18, 0.4);
  ctx.fillStyle = state.braking ? '#ff3020' : '#7a1810';
  ctx.fillRect(-hl + 0.02, -hw + 0.15, 0.16, 0.4);
  ctx.fillRect(-hl + 0.02, hw - 0.55, 0.16, 0.4);

  ctx.restore();
}
