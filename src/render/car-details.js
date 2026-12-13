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
 * Extra details of the dealer car looks (render/sprites.js SHAPES), drawn in the car
 * frame (front along +x, meters) over the body: pickup beds, roof rails, bonnet scoops,
 * rally numbers and roof lamps, the open cabin of a roadster, engine louvres, a spare
 * wheel. Each detail is a flag of the shape.
 */

const DARK = '#1d1f24';
const RAIL = 'rgba(40, 42, 46, 0.85)';
const OUTLINE = 'rgba(0, 0, 0, 0.45)';

/**
 * Details under the cabin (drawn before it): pickup bed, two-tone roof base.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} shape @param {{ body: string, roof: string, shade: string }} t tones
 * @param {number} L @param {number} W
 */
export function drawBodyDetails(ctx, shape, t, L, W) {
  const hl = L / 2, hw = W / 2;
  if (shape.bed) {
    // Open load bed: dark floor with ribs inside the body sides.
    const x0 = L * shape.bed[0], x1 = L * shape.bed[1];
    ctx.fillStyle = '#34373c';
    ctx.fillRect(x0, -hw + 0.18, x1 - x0, W - 0.36);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    for (let y = -hw + 0.45; y < hw - 0.3; y += 0.35) {
      ctx.moveTo(x0 + 0.1, y);
      ctx.lineTo(x1 - 0.1, y);
    }
    ctx.stroke();
    ctx.fillStyle = t.shade;
    ctx.fillRect(x0 - 0.02, -hw + 0.18, 0.12, W - 0.36); // tailgate
  }
  if (shape.scoop) {
    // Bonnet scoop or power bulge in front of the windscreen.
    const x = L * shape.cabin[1] + 0.25;
    ctx.fillStyle = t.shade;
    ctx.beginPath();
    ctx.roundRect(x, -0.28, Math.min(0.9, hl - x - 0.4), 0.56, 0.12);
    ctx.fill();
    ctx.fillStyle = DARK;
    ctx.fillRect(x + 0.05, -0.18, 0.12, 0.36);
  }
  if (shape.louvres) {
    // Mid engine: slats on the cover behind the cabin.
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.7)';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    const x0 = -hl + 0.55, x1 = L * shape.cabin[0] - 0.1;
    for (let x = x0; x < x1; x += 0.2) {
      ctx.moveTo(x, -0.45);
      ctx.lineTo(x, 0.45);
    }
    ctx.stroke();
  }
  if (shape.vents) {
    // Side vents behind the front wheels.
    ctx.fillStyle = DARK;
    ctx.fillRect(L * 0.18, -hw + 0.05, 0.45, 0.1);
    ctx.fillRect(L * 0.18, hw - 0.15, 0.45, 0.1);
  }
}

/**
 * The open cabin of a roadster: two seats and a windscreen frame, no roof.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} c0 @param {number} c1 cabin rear and front (m) @param {number} W
 * @param {string} [seats] seat colour (tan leather by default)
 */
export function drawOpenCabin(ctx, c0, c1, W, seats = '#8a5a3c') {
  const hw = W / 2;
  ctx.fillStyle = '#2a2622';
  ctx.beginPath();
  ctx.roundRect(c0, -hw + 0.22, c1 - c0, W - 0.44, 0.3);
  ctx.fill();
  ctx.fillStyle = seats;
  for (const y of [-0.38, 0.38]) {
    ctx.beginPath();
    ctx.roundRect(c0 + 0.15, y - 0.24, 0.55, 0.48, 0.12);
    ctx.fill();
  }
  ctx.fillStyle = '#22303c';
  ctx.fillRect(c1 - 0.14, -hw + 0.22, 0.14, W - 0.44);
  ctx.strokeStyle = 'rgba(210, 214, 220, 0.9)';
  ctx.lineWidth = 0.05;
  ctx.strokeRect(c1 - 0.14, -hw + 0.22, 0.14, W - 0.44);
  // Roll hoops behind the seats.
  ctx.fillStyle = '#3a3d42';
  ctx.fillRect(c0 + 0.02, -0.62, 0.1, 0.48);
  ctx.fillRect(c0 + 0.02, 0.14, 0.1, 0.48);
}

/**
 * Details over the cabin: roof rails, rally number and lamp pod, two-tone roof, spare wheel.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} shape @param {number} L @param {number} W
 * @param {number} c0 @param {number} c1 cabin rear and front (m) @param {number} inset
 */
export function drawRoofDetails(ctx, shape, L, W, c0, c1, inset) {
  const hl = L / 2, hw = W / 2;
  if (shape.roofColor) {
    ctx.fillStyle = shape.roofColor;
    ctx.beginPath();
    ctx.roundRect(c0 + L * shape.rear, -hw + inset + 0.12, c1 - c0 - L * (shape.rear + shape.screen), W - 2 * inset - 0.24, 0.2);
    ctx.fill();
  }
  if (shape.rails) {
    ctx.fillStyle = RAIL;
    ctx.fillRect(c0 + 0.15, -hw + inset + 0.04, c1 - c0 - 0.5, 0.1);
    ctx.fillRect(c0 + 0.15, hw - inset - 0.14, c1 - c0 - 0.5, 0.1);
  }
  if (shape.number) {
    // White race number roundel on the roof, light pod on the bonnet.
    const x = (c0 + c1) / 2 - L * 0.03;
    ctx.fillStyle = '#f4f2ea';
    ctx.beginPath();
    ctx.arc(x, 0, 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = DARK;
    ctx.font = 'bold 0.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', x, 0.02);
    ctx.fillStyle = '#fbf6d6';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.04;
    for (const y of [-0.5, -0.17, 0.17, 0.5]) {
      ctx.beginPath();
      ctx.arc(hl - 0.75, y, 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (shape.spare) {
    // Spare wheel on the tailgate.
    ctx.fillStyle = '#15171a';
    ctx.beginPath();
    ctx.ellipse(-hl - 0.05, 0, 0.16, 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
