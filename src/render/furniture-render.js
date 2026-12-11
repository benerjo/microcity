/**
 * Fixed street furniture seen from above (world/street-layout.js, world/props.js):
 * lamp posts with their arm over the road, stop signs, traffic lights with an arm over
 * the lane and the light they show now, zebra beacons (black and white posts with a
 * flashing orange globe). Each stands on a base plate and casts a long thin shadow away
 * from the light, so it reads as tall and set in the ground. Drawn above the cars (they
 * are taller), with the camera transform applied (meters).
 */
import { BUILDING_STYLE } from './buildings.js';
import { signalColour } from '../world/street-layout.js';

export const FURNITURE_STYLE = {
  shadow: 'rgba(25, 24, 22, 0.35)',
  /** Shadow length per meter of height (as buildings). */
  shadowPerM: 0.22,
  heights: { lamp: 8, stop_sign: 2.2, signal: 5, beacon: 2.5 },
  base: '#5d5f61',
  pole: '#7d8287',
  poleTop: '#b4b9bd',
  lampHead: '#3b3e42',
  lampGlass: '#f4efd2',
  signRed: '#c8202a',
  signWhite: '#f2f2f2',
  signalHead: '#1d1f22',
  lights: { red: '#ff3b30', amber: '#ffb020', green: '#36d46b' },
  dimLight: '#3a3c3f',
  beaconOrange: '#ff9d1e',
  beaconOff: '#9a6a2c',
};

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {any[]} props every prop (only the fixed ones are drawn)
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {number} time seconds (traffic lights, beacons)
 */
export function drawFurniture(ctx, props, rect, time, style = FURNITURE_STYLE) {
  const lx = -BUILDING_STYLE.light.x, ly = -BUILDING_STYLE.light.y;
  // Shadows first, all of them under every post.
  ctx.strokeStyle = style.shadow;
  ctx.lineCap = 'round';
  for (const p of props) {
    if (!p.kind.fixed || !inRect(p, rect)) continue;
    const d = style.heights[p.cls] * style.shadowPerM;
    ctx.lineWidth = p.halfWidth * 1.6;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + lx * d, p.y + ly * d);
    ctx.stroke();
  }
  for (const p of props) {
    if (!p.kind.fixed || !inRect(p, rect)) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (p.cls === 'lamp') drawLamp(ctx, p, style);
    else if (p.cls === 'stop_sign') drawStopSign(ctx, p, style);
    else if (p.cls === 'signal') drawSignal(ctx, p, time, style);
    else drawBeacon(ctx, p, time, style);
    ctx.restore();
  }
}

const inRect = (p, r) => p.x > r.minX - 6 && p.x < r.maxX + 6 && p.y > r.minY - 6 && p.y < r.maxY + 6;

/** Square base plate and round pole. */
function post(ctx, r, style) {
  ctx.fillStyle = style.base;
  ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
  ctx.fillStyle = style.pole;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.poleTop;
  ctx.beginPath();
  ctx.arc(-r * 0.3, -r * 0.3, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

/** Local +x points towards the road (the arm). */
function drawLamp(ctx, p, style) {
  const arm = p.feature.armM || 1.6;
  post(ctx, p.halfWidth, style);
  ctx.strokeStyle = style.pole;
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(arm, 0);
  ctx.stroke();
  ctx.fillStyle = style.lampHead;
  ctx.beginPath();
  ctx.ellipse(arm, 0, 0.38, 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.lampGlass;
  ctx.beginPath();
  ctx.ellipse(arm + 0.05, 0, 0.24, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Local +x is the traffic's direction: the sign faces the oncoming driver. */
function drawStopSign(ctx, p, style) {
  post(ctx, 0.06, style);
  ctx.save();
  ctx.translate(-0.12, 0);
  const R = 0.5;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
  }
  ctx.closePath();
  ctx.fillStyle = style.signWhite;
  ctx.fill();
  ctx.scale(0.8, 0.8);
  ctx.fillStyle = style.signRed;
  ctx.fill();
  ctx.restore();
}

/** Local +x is the traffic's direction; the pole stands on the driver's left, its arm
 * reaches over the lane (local +y, the driver's right), heads facing the driver. */
function drawSignal(ctx, p, time, style) {
  const arm = p.feature.armM || 2;
  post(ctx, p.halfWidth, style);
  ctx.strokeStyle = style.pole;
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, arm);
  ctx.stroke();
  const colour = signalColour(p.feature, time);
  for (const at of [0, arm]) {
    ctx.fillStyle = style.signalHead;
    ctx.fillRect(-0.2, at - 0.5, 0.4, 1);
    let k = 0;
    for (const c of ['red', 'amber', 'green']) {
      ctx.fillStyle = c === colour ? style.lights[c] : style.dimLight;
      ctx.beginPath();
      ctx.arc(0, at - 0.3 + k * 0.3, 0.12, 0, Math.PI * 2);
      ctx.fill();
      k++;
    }
  }
  // Glow of the lit lamp, seen from far.
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = style.lights[colour];
  ctx.beginPath();
  ctx.arc(0, arm, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBeacon(ctx, p, time, style) {
  const r = p.halfWidth;
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = style.signWhite;
  ctx.lineWidth = r * 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  ctx.stroke();
  const on = Math.floor(time * 1.5 + p.variant) % 2 === 0;
  ctx.fillStyle = on ? style.beaconOrange : style.beaconOff;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
  if (on) {
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
