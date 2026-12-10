/**
 * Vehicles as vector drawings, in world units (meters) with the camera transform
 * applied. Seen from above, the front points along +x in the car frame. Each vehicle
 * type has its silhouette (cabin position and size, details such as a taxi sign or a
 * police light bar); the body color comes from `vehicle.color`.
 */

/** Body colors by name (rivals and traffic pick a name; the player is red). */
export const CAR_PAINT = {
  red: '#d23b2f',
  blue: '#2f6fd2',
  green: '#2f9e57',
  purple: '#7b45c4',
  black: '#2b2e35',
  white: '#e9e9e4',
  grey: '#8b9098',
  yellow: '#f0c02a',
};

/** Default color per vehicle type. */
const TYPE_COLOR = { compact: 'red', sedan: 'red', sports: 'red', van: 'white', taxi: 'yellow', police: 'white' };

/**
 * Silhouette per vehicle type, in shares of the length (x, from the rear -0.5 to the
 * front 0.5) and of the width: cabin from `cabin[0]` to `cabin[1]`, windscreen and rear
 * window depths, corner radii (front, rear) in meters.
 */
const SHAPES = {
  compact: { cabin: [-0.3, 0.14], screen: 0.12, rear: 0.08, front: 0.7, back: 0.45 },
  sedan: { cabin: [-0.24, 0.12], screen: 0.12, rear: 0.09, front: 0.65, back: 0.45 },
  sports: { cabin: [-0.2, 0.06], screen: 0.12, rear: 0.07, front: 0.8, back: 0.5, stripes: true },
  van: { cabin: [-0.5, 0.36], screen: 0.08, rear: 0, front: 0.45, back: 0.15 },
  taxi: { cabin: [-0.24, 0.12], screen: 0.12, rear: 0.09, front: 0.65, back: 0.45, sign: true },
  police: { cabin: [-0.24, 0.12], screen: 0.12, rear: 0.09, front: 0.65, back: 0.45, lightBar: true, hood: '#23262c' },
};

const GLASS = '#22303c';
const GLASS_SHINE = 'rgba(255, 255, 255, 0.18)';
const OUTLINE = 'rgba(0, 0, 0, 0.45)';

/** Lighter and darker tones of a body color, cached. */
const tones = new Map();
function toneOf(hex) {
  let t = tones.get(hex);
  if (!t) {
    t = { body: hex, roof: mix(hex, 255, 0.18), shade: mix(hex, 0, 0.22) };
    tones.set(hex, t);
  }
  return t;
}
function mix(hex, to, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/**
 * Draw a vehicle (shadow, wheels, body, cabin, lights).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, angle: number }} pose interpolated pose
 * @param {{ type: string, color?: string, tuning: { length: number, width: number } }} vehicle
 * @param {{ braking?: boolean }} [state]
 */
export function drawVehicle(ctx, pose, vehicle, state = {}) {
  const L = vehicle.tuning.length;
  const W = vehicle.tuning.width;
  const hl = L / 2;
  const hw = W / 2;
  const shape = SHAPES[vehicle.type] || SHAPES.compact;
  // Taxis and police cars keep their livery.
  const paint = vehicle.type === 'taxi' || vehicle.type === 'police' ? null : CAR_PAINT[vehicle.color];
  const t = toneOf(paint || CAR_PAINT[TYPE_COLOR[vehicle.type]] || CAR_PAINT.red);

  // Shadow, offset towards the bottom-right of the screen (same light as the buildings).
  ctx.save();
  ctx.translate(pose.x + 0.35, pose.y + 0.45);
  ctx.rotate(pose.angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, L, W, [shape.back, shape.front, shape.front, shape.back]);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);

  // Tyres peeking out at the four corners.
  ctx.fillStyle = '#15171a';
  const wx = L * 0.3;
  for (const x of [-wx, wx]) {
    ctx.fillRect(x - 0.36, -hw - 0.05, 0.72, 0.3);
    ctx.fillRect(x - 0.36, hw - 0.25, 0.72, 0.3);
  }

  // Body with an outline; darker hood when the type has one (police).
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, L, W, [shape.back, shape.front, shape.front, shape.back]);
  ctx.fillStyle = t.body;
  ctx.fill();
  ctx.lineWidth = 0.08;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  if (shape.hood) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shape.hood;
    ctx.fillRect(L * shape.cabin[1], -hw, hl, W);
    ctx.fillRect(-hl, -hw, hl + L * shape.cabin[0], W);
    ctx.restore();
  }
  // Light from the top-left: a darker band along the right side.
  ctx.fillStyle = t.shade;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.roundRect(-hl + 0.25, hw - 0.32, L - 0.5, 0.22, 0.1);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (shape.stripes) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(-hl + 0.1, -0.32, L - 0.2, 0.18);
    ctx.fillRect(-hl + 0.1, 0.14, L - 0.2, 0.18);
  }

  // Cabin: windscreen, rear window, roof (and side windows as a glass frame).
  const c0 = L * shape.cabin[0];
  const c1 = L * shape.cabin[1];
  const inset = W * 0.1;
  ctx.fillStyle = GLASS;
  ctx.beginPath();
  ctx.roundRect(c0, -hw + inset, c1 - c0, W - 2 * inset, 0.3);
  ctx.fill();
  const screen = L * shape.screen;
  const rear = L * shape.rear;
  ctx.fillStyle = t.roof;
  ctx.beginPath();
  ctx.roundRect(c0 + rear, -hw + inset + 0.12, c1 - c0 - rear - screen, W - 2 * inset - 0.24, 0.2);
  ctx.fill();
  // Reflection on the windscreen.
  ctx.fillStyle = GLASS_SHINE;
  ctx.fillRect(c1 - screen * 0.75, -hw + inset + 0.15, screen * 0.3, W * 0.35);

  if (shape.sign) {
    ctx.fillStyle = '#fff6c8';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.roundRect(-0.15 * L, -0.42, 0.18, 0.84, 0.06);
    ctx.fill();
    ctx.stroke();
  }
  if (shape.lightBar) {
    ctx.fillStyle = '#d8262a';
    ctx.fillRect(-0.12 * L, -0.65, 0.22, 0.62);
    ctx.fillStyle = '#2a55e0';
    ctx.fillRect(-0.12 * L, 0.03, 0.22, 0.62);
  }

  // Headlights and tail lights.
  ctx.fillStyle = '#fbf6d6';
  ctx.beginPath();
  ctx.roundRect(hl - 0.2, -hw + 0.2, 0.16, 0.42, 0.06);
  ctx.roundRect(hl - 0.2, hw - 0.62, 0.16, 0.42, 0.06);
  ctx.fill();
  if (state.braking) {
    ctx.shadowColor = 'rgba(255, 40, 20, 0.9)';
    ctx.shadowBlur = 6;
  }
  ctx.fillStyle = state.braking ? '#ff3a24' : '#8a1d14';
  ctx.beginPath();
  ctx.roundRect(-hl + 0.03, -hw + 0.2, 0.15, 0.42, 0.05);
  ctx.roundRect(-hl + 0.03, hw - 0.62, 0.15, 0.42, 0.05);
  ctx.fill();
  ctx.restore();
}
