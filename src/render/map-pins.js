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
/** Race pins and town pills of the start menu map (ui/menu-map.js), in MAP_STYLE colours. */

import { MAP_STYLE } from './map-render.js';

/**
 * A race pin of the start menu: a disc of its tier's color with a chequered flag; a gold
 * ring when won, a silver one for a podium, a white dot on a race never driven; a hollow
 * grey ring when locked; a medal badge (gold, silver, bronze); a thick yellow ring when
 * focused.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ tier: number, state: string, tour?: boolean, focus?: boolean, hover?: boolean, medal?: number }} pin
 * @param {number} [r] radius (px)
 */
export function drawRacePin(ctx, x, y, pin, r = 9) {
  const S = MAP_STYLE;
  ctx.save();
  ctx.translate(x, y);
  const k = (r / 9) * (pin.focus ? 1.3 : pin.hover ? 1.15 : 1);
  ctx.scale(k, k);
  if (pin.state === 'locked') {
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = S.raceLocked;
    ctx.stroke();
  } else {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#1b1b1b';
    ctx.fillStyle = pin.tour ? S.tour : S.tiers[pin.tier] || S.race;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1b1b1b';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) ctx.fillRect(-4 + i * 3, -4 + j * 3, 3, 3);
    ctx.fillRect(-5, -4, 1.2, 10);
  }
  if (pin.state === 'won' || pin.state === 'podium') {
    ctx.strokeStyle = pin.state === 'won' ? S.won : S.podium;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (pin.state === 'new') {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(7, -7, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (pin.medal) {
    ctx.fillStyle = S.medals[pin.medal];
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(8, 8, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (pin.focus) {
    ctx.strokeStyle = S.focus;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A town of the start menu at island scale: a pill with the town's name and one dot per
 * race (list order): tier color, hollow grey when locked, a gold or silver ring when won
 * or on the podium. Returns the pill's box (screen px) for picking.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x @param {number} y center
 * @param {string} label
 * @param {{ tier: number, state: string, tour?: boolean }[]} pins
 * @param {boolean} [hover]
 * @returns {{ x0: number, y0: number, x1: number, y1: number }}
 */
export function drawTownPill(ctx, x, y, label, pins, hover = false) {
  const S = MAP_STYLE;
  ctx.save();
  ctx.font = 'bold 13px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  const dot = 12;
  const w = tw + 18 + pins.length * dot;
  const h = 22;
  const x0 = x - w / 2, y0 = y - h / 2;
  ctx.fillStyle = hover ? 'rgba(40, 44, 54, 0.95)' : 'rgba(20, 22, 28, 0.85)';
  ctx.strokeStyle = hover ? S.focus : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x0 + 9, y + 0.5);
  pins.forEach((p, i) => {
    const cx = x0 + 12 + tw + i * dot + dot / 2 - 3, cy = y;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    if (p.state === 'locked') {
      ctx.strokeStyle = S.raceLocked;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = p.tour ? S.tour : S.tiers[p.tier] || S.race;
      ctx.fill();
      if (p.state === 'won' || p.state === 'podium') {
        ctx.strokeStyle = p.state === 'won' ? S.won : S.podium;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
  ctx.restore();
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}
