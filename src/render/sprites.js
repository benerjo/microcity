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
 * Vehicles as vector drawings, in world units (meters) with the camera transform
 * applied. Seen from above, the front points along +x in the car frame. Each vehicle
 * type has its silhouette (cabin position and size, details such as a taxi sign or a
 * police light bar); the body color comes from `vehicle.color`. The player's career cars
 * have their own looks (`vehicle.look`), so a saloon or a van bought at the dealer does
 * not look like the AI traffic. Damage shows as scuffs, a cracked windscreen and a
 * crumpled nose. Buses and trucks are drawn by render/heavy-sprites.js, the extra
 * details of the dealer looks by render/car-details.js. The car makers' models
 * (render/brand-looks.js) add their cues through render/car-brand-details.js and
 * render/car-lamps.js; `vehicle.color` may also be a '#rrggbb' paint.
 */
import { drawHeavy } from './heavy-sprites.js';
import { drawBodyDetails, drawOpenCabin, drawRoofDetails } from './car-details.js';
import { brandLooks } from './brand-looks.js';
import { drawBrandAero, drawBrandBody, drawBrandTop, drawCanopy, traceProfile } from './car-brand-details.js';
import { drawBrandLamps } from './car-lamps.js';
import { roofScale } from './buildings.js';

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
  // Career car looks (gameplay/cars.js CAR_MODELS look).
  hatch: { cabin: [-0.36, 0.12], screen: 0.13, rear: 0.06, front: 0.75, back: 0.35, roofStripe: true },
  saloon: { cabin: [-0.22, 0.12], screen: 0.12, rear: 0.1, front: 0.6, back: 0.55, spoiler: true, chrome: true },
  coupe: { cabin: [-0.18, 0.06], screen: 0.13, rear: 0.07, front: 0.9, back: 0.55, stripes: true, wing: true },
  panel: { cabin: [-0.5, 0.36], screen: 0.08, rear: 0, front: 0.5, back: 0.15, rack: true, sideStripe: true },
  citycar: { cabin: [-0.4, 0.16], screen: 0.14, rear: 0.05, front: 0.75, back: 0.6, roofColor: '#f2efe6' },
  pickup: { cabin: [-0.08, 0.28], screen: 0.08, rear: 0.03, front: 0.55, back: 0.2, bed: [-0.48, -0.1] },
  estate: { cabin: [-0.42, 0.12], screen: 0.12, rear: 0.03, front: 0.6, back: 0.3, rails: true, chrome: true },
  hothatch: { cabin: [-0.36, 0.12], screen: 0.13, rear: 0.06, front: 0.7, back: 0.35, scoop: true, spoiler: true, vents: true },
  suv: { cabin: [-0.42, 0.16], screen: 0.1, rear: 0.03, front: 0.55, back: 0.35, rails: true, spare: true },
  rally: { cabin: [-0.34, 0.12], screen: 0.12, rear: 0.06, front: 0.7, back: 0.4, number: true, wing: true },
  roadster: { cabin: [-0.2, 0.08], screen: 0.05, rear: 0, front: 0.85, back: 0.6, open: true, vents: true },
  muscle: { cabin: [-0.2, 0.04], screen: 0.12, rear: 0.08, front: 0.45, back: 0.4, stripes: true, scoop: true, spoiler: true },
  gt: { cabin: [-0.22, 0.08], screen: 0.13, rear: 0.1, front: 0.9, back: 0.7, chrome: true, vents: true },
  super: { cabin: [-0.06, 0.22], screen: 0.13, rear: 0.05, front: 1, back: 0.6, louvres: true, wing: true, vents: true },
};

// The small cars of the traffic and the car parks look like the dealer's models.
for (const [type, look] of [['micro', 'citycar'], ['pickup', 'pickup'], ['estate', 'estate'], ['suv', 'suv']]) SHAPES[type] = SHAPES[look];
// The makers' models (render/brand-looks.js), drawn with their cues by car-brand-details.js.
Object.assign(SHAPES, brandLooks(SHAPES));

/** Damage marks: from this damage (0..1) on, scuffs; a cracked windscreen; a crumpled nose. */
const DAMAGE = { scuffs: 0.12, crack: 0.4, crumple: 0.7 };
/** Scuff spots on the body, in shares of the length and width (fixed, so they do not flicker). */
const SCUFFS = [[0.42, -0.38], [-0.4, 0.36], [0.15, 0.42], [-0.12, -0.42], [0.36, 0.3], [-0.3, -0.3]];

/** Brake light glow: halo radius (m) and opacity, widest first. */
const BRAKE_GLOW = [[0.55, 0.18], [0.38, 0.3]];
const GLASS = '#22303c';
const GLASS_SHINE = 'rgba(255, 255, 255, 0.18)';
const OUTLINE = 'rgba(0, 0, 0, 0.45)';
const HEX = /^#[0-9a-f]{6}$/i;
/** Dealer options (gameplay/cars.js): rims, livery bands on a dark / light body. */
const RIMS = '#d9dde2';
const LIVERY_LIGHT = 'rgba(245, 245, 240, 0.9)';
const LIVERY_DARK = 'rgba(25, 27, 32, 0.85)';
/** A light body colour (the livery is dark on it), cached. */
const lightness = new Map();
function light(hex) {
  let v = lightness.get(hex);
  if (v === undefined) {
    const n = parseInt(hex.slice(1), 16);
    v = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) > 150;
    lightness.set(hex, v);
  }
  return v;
}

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
 * @param {{ type: string, color?: string, look?: string, tuning: { length: number, width: number } }} vehicle
 * @param {{ braking?: boolean, damage?: number }} [state] damage in [0, 1]
 */
export function drawVehicle(ctx, pose, vehicle, state = {}) {
  const elevation = vehicle.elevation || 0;
  if (elevation > 0) {
    const scale = roofScale(elevation);
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.scale(scale, scale);
    ctx.translate(-pose.x, -pose.y);
    drawVehicleBody(ctx, pose, vehicle, state);
    ctx.restore();
    return;
  }
  drawVehicleBody(ctx, pose, vehicle, state);
}

function drawVehicleBody(ctx, pose, vehicle, state) {
  if (vehicle.type === 'bus' || vehicle.type === 'truck') {
    drawHeavy(ctx, pose, vehicle, state);
    return;
  }
  const L = vehicle.tuning.length;
  const W = vehicle.tuning.width;
  const hl = L / 2;
  const hw = W / 2;
  const shape = SHAPES[vehicle.look] || SHAPES[vehicle.type] || SHAPES.compact;
  // Taxis and police cars keep their livery.
  // The color is a CAR_PAINT name or a '#rrggbb' paint (the makers' palettes).
  const paint = vehicle.type === 'taxi' || vehicle.type === 'police' ? null
    : CAR_PAINT[vehicle.color] || (HEX.test(vehicle.color) ? vehicle.color : null);
  const t = toneOf(paint || CAR_PAINT[TYPE_COLOR[vehicle.type]] || CAR_PAINT.red);

  // Shadow, offset towards the bottom-right of the screen (same light as the buildings).
  ctx.save();
  ctx.translate(pose.x + 0.35, pose.y + 0.45);
  ctx.rotate(pose.angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  traceBody(ctx, shape, L, W);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);

  // Tyres peeking out at the four corners.
  ctx.fillStyle = '#15171a';
  const wx = L * 0.3;
  for (let k = -1; k <= 1; k += 2) {
    ctx.fillRect(k * wx - 0.36, -hw - 0.05, 0.72, 0.3);
    ctx.fillRect(k * wx - 0.36, hw - 0.25, 0.72, 0.3);
  }
  if (vehicle.wheels) {
    // The dealer's wheel style: bright rims at the tyres' outer edge.
    ctx.fillStyle = RIMS;
    for (let k = -1; k <= 1; k += 2) {
      ctx.fillRect(k * wx - 0.2, -hw - 0.05, 0.4, 0.09);
      ctx.fillRect(k * wx - 0.2, hw - 0.04, 0.4, 0.09);
    }
  }

  // Body with an outline; darker hood when the type has one (police).
  ctx.beginPath();
  traceBody(ctx, shape, L, W);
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
  // A shaped body (profile) keeps its paintwork inside the outline.
  if (shape.profile) {
    ctx.save();
    ctx.clip();
  }
  // Light from the top-left: a darker band along the right side.
  ctx.fillStyle = t.shade;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.roundRect(-hl + 0.25, hw - 0.32, L - 0.5, 0.22, 0.1);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (vehicle.livery) {
    // The dealer's livery: two bands along the sides in a contrasting colour.
    ctx.fillStyle = light(t.body) ? LIVERY_DARK : LIVERY_LIGHT;
    ctx.fillRect(-hl + 0.2, -hw + 0.12, L - 0.4, 0.2);
    ctx.fillRect(-hl + 0.2, hw - 0.32, L - 0.4, 0.2);
  }
  if (shape.stripes) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(-hl + 0.1, -0.32, L - 0.2, 0.18);
    ctx.fillRect(-hl + 0.1, 0.14, L - 0.2, 0.18);
  }
  if (shape.sideStripe) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(-hl + 0.3, -hw + 0.08, L - 0.9, 0.14);
    ctx.fillRect(-hl + 0.3, hw - 0.22, L - 0.9, 0.14);
  }
  if (shape.chrome) {
    ctx.fillStyle = 'rgba(230, 236, 240, 0.8)';
    ctx.fillRect(-hl + 0.4, -hw + 0.06, L - 0.8, 0.07);
    ctx.fillRect(-hl + 0.4, hw - 0.13, L - 0.8, 0.07);
  }

  if (shape.brand) drawBrandBody(ctx, shape, t, L, W);
  drawBodyDetails(ctx, shape, t, L, W);
  // Cabin: windscreen, rear window, roof (and side windows as a glass frame).
  const c0 = L * shape.cabin[0];
  const c1 = L * shape.cabin[1];
  const inset = W * 0.1;
  const screen = L * shape.screen;
  const rear = L * shape.rear;
  if (shape.open) drawOpenCabin(ctx, c0, c1, W, shape.seats);
  else if (shape.canopy) drawCanopy(ctx, c0, c1, hw, inset);
  else drawCabin(ctx, t, c0, c1, hw, W, inset, screen, rear);
  drawRoofDetails(ctx, shape, L, W, c0, c1, inset);
  if (shape.brand) drawBrandTop(ctx, shape, t, L, W, c0, c1, inset, screen, rear);
  if (shape.profile) ctx.restore();
  if (shape.roofStripe) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(c0 + rear, -0.12, c1 - c0 - rear - screen, 0.24);
  }
  if (shape.rack) {
    ctx.strokeStyle = 'rgba(30, 32, 36, 0.85)';
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    for (const k of [0.15, 0.4, 0.65]) {
      const x = c0 + (c1 - c0 - screen) * k;
      ctx.moveTo(x, -hw + inset + 0.1);
      ctx.lineTo(x, hw - inset - 0.1);
    }
    ctx.moveTo(c0 + 0.2, -hw + inset + 0.2);
    ctx.lineTo(c1 - screen - 0.2, -hw + inset + 0.2);
    ctx.moveTo(c0 + 0.2, hw - inset - 0.2);
    ctx.lineTo(c1 - screen - 0.2, hw - inset - 0.2);
    ctx.stroke();
  }
  if (shape.spoiler || shape.wing) {
    // Boot spoiler (a lip) or a wing standing out of the body.
    ctx.fillStyle = shape.wing ? '#1d1f24' : t.shade;
    ctx.beginPath();
    ctx.roundRect(-hl + 0.05, shape.wing ? -hw - 0.08 : -hw + 0.25, shape.wing ? 0.32 : 0.2, shape.wing ? W + 0.16 : W - 0.5, 0.06);
    ctx.fill();
  }
  if (shape.brand) drawBrandAero(ctx, shape, t, L, W);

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
  if (!shape.lamps) {
    ctx.fillStyle = '#fbf6d6';
    ctx.beginPath();
    ctx.roundRect(hl - 0.2, -hw + 0.2, 0.16, 0.42, 0.06);
    ctx.roundRect(hl - 0.2, hw - 0.62, 0.16, 0.42, 0.06);
    ctx.fill();
  }
  if (state.braking) {
    // Glow as two soft halos behind the lamps (a shadowBlur costs a blur pass per car,
    // slow in Firefox when many cars brake at once).
    for (const [r, a] of BRAKE_GLOW) {
      ctx.fillStyle = `rgba(255, 40, 20, ${a})`;
      ctx.beginPath();
      ctx.ellipse(-hl + 0.1, -hw + 0.41, r * 0.6, r, 0, 0, Math.PI * 2);
      ctx.moveTo(-hl + 0.1 + r * 0.6, hw - 0.41);
      ctx.ellipse(-hl + 0.1, hw - 0.41, r * 0.6, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (shape.lamps) drawBrandLamps(ctx, shape, L, W, !!state.braking);
  else {
    ctx.fillStyle = state.braking ? '#ff3a24' : '#8a1d14';
    ctx.beginPath();
    ctx.roundRect(-hl + 0.03, -hw + 0.2, 0.15, 0.42, 0.05);
    ctx.roundRect(-hl + 0.03, hw - 0.62, 0.15, 0.42, 0.05);
    ctx.fill();
  }
  if (state.damage > DAMAGE.scuffs) drawDamage(ctx, state.damage, L, W, c1, screen, inset);
  ctx.restore();
}

/** Body outline: a rounded box, or the profile of a shaped look. */
function traceBody(ctx, shape, L, W) {
  if (shape.profile) traceProfile(ctx, shape.profile, L, W);
  else ctx.roundRect(-L / 2, -W / 2, L, W, [shape.back, shape.front, shape.front, shape.back]);
}

/** Closed cabin: glass frame, roof, windscreen reflection. */
function drawCabin(ctx, t, c0, c1, hw, W, inset, screen, rear) {
  ctx.fillStyle = GLASS;
  ctx.beginPath();
  ctx.roundRect(c0, -hw + inset, c1 - c0, W - 2 * inset, 0.3);
  ctx.fill();
  ctx.fillStyle = t.roof;
  ctx.beginPath();
  ctx.roundRect(c0 + rear, -hw + inset + 0.12, c1 - c0 - rear - screen, W - 2 * inset - 0.24, 0.2);
  ctx.fill();
  // Reflection on the windscreen.
  ctx.fillStyle = GLASS_SHINE;
  ctx.fillRect(c1 - screen * 0.75, -hw + inset + 0.15, screen * 0.3, W * 0.35);
}

/** Damage marks in the car frame: more scuffs as damage grows, then glass cracks, then a crumpled nose. */
function drawDamage(ctx, damage, L, W, c1, screen, inset) {
  const hl = L / 2;
  const hw = W / 2;
  const n = Math.min(SCUFFS.length, Math.ceil(((damage - DAMAGE.scuffs) / (1 - DAMAGE.scuffs)) * SCUFFS.length));
  ctx.fillStyle = 'rgba(40, 36, 32, 0.55)';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = SCUFFS[i][0] * L;
    const y = SCUFFS[i][1] * W;
    ctx.moveTo(x + 0.28, y);
    ctx.ellipse(x, y, 0.28, 0.14, 0.5 * i, 0, Math.PI * 2);
  }
  ctx.fill();
  if (damage > DAMAGE.crack) {
    // A star of cracks on the windscreen.
    const cx = c1 - screen * 0.45;
    const cy = -hw + inset + W * 0.32;
    ctx.strokeStyle = 'rgba(235, 240, 245, 0.8)';
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + 0.4;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * screen * 0.45, cy + Math.sin(a) * W * 0.25);
    }
    ctx.stroke();
  }
  if (damage > DAMAGE.crumple) {
    // Crumpled nose: a dark zigzag across the front, a dead headlight.
    ctx.strokeStyle = 'rgba(25, 22, 20, 0.75)';
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    const x0 = hl - 0.55;
    ctx.moveTo(x0, -hw + 0.1);
    for (let i = 1; i <= 6; i++) ctx.lineTo(x0 + (i % 2 ? 0.25 : 0), -hw + 0.1 + ((W - 0.2) * i) / 6);
    ctx.stroke();
    ctx.fillStyle = '#3a3a36';
    ctx.fillRect(hl - 0.2, hw - 0.62, 0.16, 0.42);
  }
}
