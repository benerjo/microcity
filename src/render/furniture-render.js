/*
 * MicroCity: a top-down racing game on the real streets of Cyprus.
 * Copyright (C) 2026 benerjo
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
/**
 * Street furniture seen from above (world/street-layout.js, world/props.js):
 * lamp posts with their arm over the road (outlined so they read at race speed; at night
 * only, the glass lit and a warm halo; a knocked-down lamp lies on the ground), stop signs, traffic lights with an arm over
 * the lane and the light they show now, zebra beacons (black and white posts with a
 * flashing orange globe), flags on their poles (flags-render.js). Each stands on a base
 * plate and casts a long thin shadow away from the light, so it reads as tall and set in
 * the ground. Standing furniture is drawn above cars; fallen lamps are drawn below cars
 * on the same road level, with the camera transform applied (meters).
 */
import { BUILDING_STYLE } from './buildings.js';
import { signalColour } from '../world/street-layout.js';
import { drawFlag } from './flags-render.js';

export const FURNITURE_STYLE = {
  shadow: 'rgba(25, 24, 22, 0.35)',
  /** Shadow length per meter of height (as buildings). */
  shadowPerM: 0.22,
  heights: { lamp: 8, stop_sign: 2.2, signal: 5, beacon: 2.5, flagpole: 8 },
  base: '#5d5f61',
  pole: '#7d8287',
  poleTop: '#b4b9bd',
  lampHead: '#3b3e42',
  lampGlass: '#ffe9a8',
  /** The glass of a lamp by day (switched off). */
  lampGlassOff: '#9a978d',
  /** Lamps: drawn pole radius (the hitbox is smaller: forgiving), outline, halo under the
   * head, a darker and longer shadow, and a minimum pole radius in device pixels. */
  lampPoleR: 0.22,
  lampOutline: '#1c1d1f',
  lampOutlineW: 0.08,
  lampHalo: 'rgba(255, 214, 120, 0.25)',
  lampHaloR: 1.2,
  lampShadow: 'rgba(25, 24, 22, 0.5)',
  lampShadowScale: 1.3,
  lampMinPx: 3,
  fallenPole: '#6a6e72',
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
 * @param {any[]} props every prop (only the street furniture is drawn)
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {number} time seconds (traffic lights, beacons)
 * @param {boolean} lit street lamps switched on (night, daylight.js lightsOn)
 */
export function drawFurniture(ctx, props, rect, time, lit, style = FURNITURE_STYLE) {
  const lx = -BUILDING_STYLE.light.x, ly = -BUILDING_STYLE.light.y;
  const t = ctx.getTransform();
  const minR = style.lampMinPx / (Math.hypot(t.a, t.b) || 1);
  // Shadows first, all of them under every post (a fallen lamp casts none).
  ctx.lineCap = 'round';
  for (const p of props) {
    if (!isFurniture(p) || p.loose || !inRect(p, rect)) continue;
    const lamp = p.cls === 'lamp';
    const d = style.heights[p.cls] * style.shadowPerM * (lamp ? style.lampShadowScale : 1);
    ctx.strokeStyle = lamp ? style.lampShadow : style.shadow;
    ctx.lineWidth = (lamp ? Math.max(style.lampPoleR, minR) : p.halfWidth) * 1.6;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + lx * d, p.y + ly * d);
    ctx.stroke();
  }
  for (const p of props) {
    if (!isFurniture(p) || p.loose || !inRect(p, rect)) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (p.cls === 'lamp') drawLamp(ctx, p, Math.max(style.lampPoleR, minR), lit, style);
    else if (p.cls === 'stop_sign') drawStopSign(ctx, p, style);
    else if (p.cls === 'signal') drawSignal(ctx, p, time, style);
    else if (p.cls === 'flagpole') drawFlag(ctx, p, time);
    else drawBeacon(ctx, p, time, style);
    ctx.restore();
  }
}

/** Draw fallen posts under vehicles on their own road level.
 * @param {CanvasRenderingContext2D} ctx @param {any[]} props
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
 * @param {boolean} high elevated road pass
 */
export function drawFallenFurniture(ctx, props, rect, high, style = FURNITURE_STYLE) {
  for (const p of props) {
    if ((p.cls !== 'lamp' && p.cls !== 'signal') || !p.loose || ((p.level || 0) > 0) !== high || !inRect(p, rect)) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    drawFallenLamp(ctx, p, style);
    ctx.restore();
  }
}

/** Fixed furniture and lamp posts (which break away). */
export const isFurniture = (p) => (p.kind.fixed && !p.kind.power) || p.cls === 'lamp' || p.cls === 'signal';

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

/** Local +x points towards the road (the arm). r: drawn pole radius. */
function drawLamp(ctx, p, r, lit, style) {
  const arm = p.feature.armM || 1.6;
  if (lit) {
    ctx.fillStyle = style.lampHalo;
    ctx.beginPath();
    ctx.arc(arm, 0, style.lampHaloR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = style.lampOutline;
  const o = style.lampOutlineW;
  ctx.fillRect(-r * 2 - o, -r * 2 - o, (r * 2 + o) * 2, (r * 2 + o) * 2);
  ctx.fillStyle = style.base;
  ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  ctx.fillStyle = style.lampOutline;
  ctx.beginPath();
  ctx.arc(0, 0, r + o, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.pole;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.poleTop;
  ctx.beginPath();
  ctx.arc(-r * 0.3, -r * 0.3, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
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
  ctx.fillStyle = lit ? style.lampGlass : style.lampGlassOff;
  ctx.beginPath();
  ctx.ellipse(arm + 0.05, 0, 0.24, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A knocked-down lamp: the pole lying along the way it fell, its head dark. */
function drawFallenLamp(ctx, p, style) {
  ctx.rotate(p.fallAngle ?? p.angle);
  const len = style.heights[p.cls];
  ctx.fillStyle = style.shadow;
  ctx.fillRect(0, -0.05, len, 0.3);
  ctx.strokeStyle = style.lampOutline;
  ctx.lineWidth = 0.26;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.strokeStyle = style.fallenPole;
  ctx.lineWidth = 0.16;
  ctx.stroke();
  ctx.fillStyle = p.cls === 'signal' ? style.signalHead : style.lampHead;
  if (p.cls === 'signal') ctx.fillRect(len - 0.5, -0.2, 1, 0.4);
  else {
    ctx.beginPath();
    ctx.ellipse(len, 0, 0.38, 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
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
