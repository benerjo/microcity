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
 * Buses and trucks of the traffic as vector drawings seen from above (front along +x,
 * meters, camera transform applied). A bus wears one of the island liveries
 * (`vehicle.livery`): town buses in green or orange, white intercity coaches with a blue
 * band, and the painted village bus with luggage on its roof rack. A truck has a cab and
 * a body (`vehicle.kind`): box, tanker, tipper full of gravel, or flatbed with pallets.
 */

/** Bus liveries: roof, band along the sides, front and rear caps. */
export const BUS_LIVERIES = {
  town: { roof: '#e9ece6', band: '#2f8f55', cap: '#2f8f55' },
  coast: { roof: '#eeeae2', band: '#e07a2a', cap: '#e07a2a' },
  intercity: { roof: '#f1f1ee', band: '#2a5fa8', cap: '#c8ccd2' },
  village: { roof: '#efe2b8', band: '#c0392b', cap: '#2a6fb0', rack: true, stripes: ['#c0392b', '#2a6fb0', '#e0a92a'] },
};

/** Truck colours when the vehicle has none (ai/traffic.js picks them). */
const TRUCK_DEFAULT = { cab: '#e9e9e4', box: '#f1f0ea', band: '#c8402f', tipper: '#e0a92a' };

const GLASS = '#22303c';
const OUTLINE = 'rgba(0, 0, 0, 0.5)';
const TYRE = '#15171a';

function shadow(ctx, pose, L, W) {
  ctx.save();
  ctx.translate(pose.x + 0.45, pose.y + 0.6);
  ctx.rotate(pose.angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 0.4);
  ctx.fill();
  ctx.restore();
}

function lights(ctx, L, W, braking) {
  const hl = L / 2, hw = W / 2;
  ctx.fillStyle = '#fbf6d6';
  ctx.fillRect(hl - 0.14, -hw + 0.2, 0.12, 0.45);
  ctx.fillRect(hl - 0.14, hw - 0.65, 0.12, 0.45);
  ctx.fillStyle = braking ? '#ff3a24' : '#8a1d14';
  ctx.fillRect(-hl + 0.02, -hw + 0.15, 0.12, 0.4);
  ctx.fillRect(-hl + 0.02, hw - 0.55, 0.12, 0.4);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, angle: number }} pose
 * @param {{ type: string, livery?: string, kind?: string, cab?: string, box?: string,
 *   tuning: { length: number, width: number } }} v
 * @param {{ braking?: boolean }} state
 */
export function drawHeavy(ctx, pose, v, state) {
  const L = v.tuning.length, W = v.tuning.width;
  shadow(ctx, pose, L, W);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  if (v.type === 'bus') drawBus(ctx, L, W, BUS_LIVERIES[v.livery] || BUS_LIVERIES.town);
  else drawTruck(ctx, L, W, v);
  lights(ctx, L, W, state.braking);
  ctx.restore();
}

function drawBus(ctx, L, W, liv) {
  const hl = L / 2, hw = W / 2;
  ctx.fillStyle = TYRE;
  for (const x of [L * 0.3, -L * 0.25]) {
    ctx.fillRect(x - 0.5, -hw - 0.06, 1, 0.3);
    ctx.fillRect(x - 0.5, hw - 0.24, 1, 0.3);
  }
  // Body in the band colour, seen at the edges; windows; roof on top.
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, L, W, 0.45);
  ctx.fillStyle = liv.band;
  ctx.fill();
  ctx.lineWidth = 0.08;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = GLASS;
  ctx.fillRect(-hl + 0.6, -hw + 0.1, L - 1.5, 0.22);
  ctx.fillRect(-hl + 0.6, hw - 0.32, L - 1.5, 0.22);
  ctx.beginPath();
  ctx.roundRect(hl - 0.75, -hw + 0.12, 0.6, W - 0.24, 0.2); // windscreen
  ctx.fill();
  ctx.fillStyle = liv.roof;
  ctx.beginPath();
  ctx.roundRect(-hl + 0.25, -hw + 0.34, L - 1.05, W - 0.68, 0.3);
  ctx.fill();
  ctx.fillStyle = liv.cap;
  ctx.beginPath();
  ctx.roundRect(-hl + 0.25, -hw + 0.34, 0.55, W - 0.68, [0.3, 0, 0, 0.3]);
  ctx.fill();
  if (liv.stripes) {
    // Painted village bus: three bands across the roof, a rack with bags and crates.
    liv.stripes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(-hl + 1.1 + i * 0.35, -hw + 0.34, 0.22, W - 0.68);
      ctx.fillRect(hl - 1.9 - i * 0.35, -hw + 0.34, 0.22, W - 0.68);
    });
    ctx.strokeStyle = 'rgba(40, 32, 24, 0.85)';
    ctx.lineWidth = 0.08;
    ctx.strokeRect(-hl + 2.4, -hw + 0.5, L - 5.2, W - 1);
    const bags = ['#7a5232', '#3f6f8f', '#b08a4a', '#6b4a7a', '#4a7a4a'];
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = bags[i];
      ctx.fillRect(-hl + 2.6 + i * 1.15, -0.45 + (i % 2) * 0.2, 0.85, 0.7);
    }
  } else {
    // Air conditioning on the roof, two escape hatches.
    ctx.fillStyle = '#c9ccd0';
    ctx.beginPath();
    ctx.roundRect(-L * 0.12, -0.75, L * 0.3, 1.5, 0.25);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(L * 0.27, -0.4, 0.8, 0.8);
    ctx.fillRect(-L * 0.33, -0.4, 0.8, 0.8);
  }
  // Mirrors.
  ctx.fillStyle = '#26282c';
  ctx.fillRect(hl - 0.5, -hw - 0.3, 0.12, 0.3);
  ctx.fillRect(hl - 0.5, hw, 0.12, 0.3);
}

function drawTruck(ctx, L, W, v) {
  const hl = L / 2, hw = W / 2;
  const cabL = 2.2;
  const bx0 = -hl, bx1 = hl - cabL - 0.25;
  ctx.fillStyle = TYRE;
  for (const x of [hl - 1.3, -hl + 1.2, -hl + 2.4]) {
    ctx.fillRect(x - 0.5, -hw - 0.06, 1, 0.3);
    ctx.fillRect(x - 0.5, hw - 0.24, 1, 0.3);
  }
  // Chassis between cab and body.
  ctx.fillStyle = '#2a2c30';
  ctx.fillRect(bx1 - 0.1, -hw + 0.4, 0.5, W - 0.8);
  // Cab: body colour, windscreen, roof with a deflector.
  ctx.beginPath();
  ctx.roundRect(hl - cabL, -hw, cabL, W, [0.15, 0.4, 0.4, 0.15]);
  ctx.fillStyle = v.cab || TRUCK_DEFAULT.cab;
  ctx.fill();
  ctx.lineWidth = 0.08;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.fillStyle = GLASS;
  ctx.beginPath();
  ctx.roundRect(hl - 0.6, -hw + 0.12, 0.45, W - 0.24, 0.15);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(hl - cabL + 0.25, -hw + 0.3, cabL - 1, W - 0.6);
  ctx.fillStyle = '#26282c';
  ctx.fillRect(hl - 0.7, -hw - 0.28, 0.12, 0.28);
  ctx.fillRect(hl - 0.7, hw, 0.12, 0.28);

  const kind = v.kind || 'box';
  const len = bx1 - bx0;
  if (kind === 'box') {
    ctx.fillStyle = v.box || TRUCK_DEFAULT.box;
    ctx.beginPath();
    ctx.roundRect(bx0, -hw, len, W, 0.12);
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let x = bx0 + 0.8; x < bx1 - 0.3; x += 0.8) {
      ctx.moveTo(x, -hw + 0.1);
      ctx.lineTo(x, hw - 0.1);
    }
    ctx.stroke();
    ctx.fillStyle = v.cab || TRUCK_DEFAULT.band;
    ctx.fillRect(bx0 + 0.3, -hw + 0.05, len - 0.6, 0.18);
    ctx.fillRect(bx0 + 0.3, hw - 0.23, len - 0.6, 0.18);
  } else if (kind === 'tanker') {
    // Polished cylinder: light along the top, a walkway, round ends.
    const g = ctx.createLinearGradient(0, -hw, 0, hw);
    g.addColorStop(0, '#9aa0a8');
    g.addColorStop(0.35, '#f2f4f6');
    g.addColorStop(1, '#7d838b');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(bx0 + 0.1, -hw + 0.1, len - 0.2, W - 0.2, hw - 0.1);
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.fillStyle = '#5b6068';
    ctx.fillRect(bx0 + 0.8, -0.18, len - 1.6, 0.36);
    for (let x = bx0 + 1.2; x < bx1 - 0.6; x += 1.5) {
      ctx.beginPath();
      ctx.arc(x, 0, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'tipper') {
    ctx.fillStyle = v.cab || TRUCK_DEFAULT.tipper;
    ctx.fillRect(bx0, -hw, len, W);
    ctx.strokeStyle = OUTLINE;
    ctx.strokeRect(bx0, -hw, len, W);
    // Gravel heap: a lighter mound with speckles.
    ctx.fillStyle = '#b9ad98';
    ctx.beginPath();
    ctx.ellipse(bx0 + len / 2, 0, len / 2 - 0.25, hw - 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90, 80, 64, 0.5)';
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, r = (i % 5) / 5;
      ctx.fillRect(bx0 + len / 2 + Math.cos(a) * r * (len / 2 - 0.6), Math.sin(a) * r * (hw - 0.5), 0.12, 0.12);
    }
  } else {
    // Flatbed: planks, pallets of blocks under straps.
    ctx.fillStyle = '#7a5a3c';
    ctx.fillRect(bx0, -hw, len, W);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 0.05;
    ctx.strokeRect(bx0, -hw, len, W);
    for (let x = bx0 + 0.25; x + 1.1 < bx1; x += 1.35) {
      ctx.fillStyle = '#c9c4ba';
      ctx.fillRect(x, -hw + 0.2, 1.1, W - 0.4);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(x, -0.04, 1.1, 0.08);
      ctx.fillStyle = '#d8762a';
      ctx.fillRect(x + 0.48, -hw + 0.12, 0.12, W - 0.24);
    }
  }
}
