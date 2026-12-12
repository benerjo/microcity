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
 * Flags on their poles (OSM `man_made=flagpole`, prop `flagpole`, scenery option
 * `flags`), seen from above: the pole's cap and the flag streaming downwind, waving.
 * Its design from the OSM flag tags (classify.js `flagKind`): Cyprus, Greece, Turkey,
 * the north, the EU, or a plain seeded colour. Called by furniture-render.js in the
 * pole's frame (camera transform applied, meters).
 */

export const FLAG_STYLE = {
  /** Wind direction (rad, the island's sea breeze from the south-west) and the flag (m). */
  wind: -0.5,
  length: 2.4,
  height: 1.6,
  /** Waves: travelling along the flag (rad/s), amplitude (m), wavelength (m). */
  waveSpeed: 5,
  amp: 0.16,
  waveM: 1.4,
  slices: 8,
  pole: '#c9ccd0',
  plain: ['#2f5d8a', '#a63a2e', '#3f7a4a', '#d8b13a', '#e8e4da'],
};

const DESIGNS = {
  cyprus: { ground: '#f4f2ec', emblem: '#d57800', leaves: '#4e5b31' },
  greece: { ground: '#0d5eaf', stripe: '#f4f2ec' },
  turkey: { ground: '#e30a17', emblem: '#f4f2ec' },
  trnc: { ground: '#f4f2ec', stripe: '#e30a17', emblem: '#e30a17' },
  eu: { ground: '#003399', emblem: '#ffcc00' },
};

/**
 * @param {CanvasRenderingContext2D} ctx in the pole's frame, rotated by `angle`
 * @param {{ angle: number, variant: number, feature: { flag?: string } }} p
 * @param {number} time seconds
 */
export function drawFlag(ctx, p, time, style = FLAG_STYLE) {
  ctx.rotate(style.wind - p.angle);
  const L = style.length, H = style.height, n = style.slices;
  const phase = time * style.waveSpeed + (p.variant % 100);
  const k = (Math.PI * 2) / style.waveM;
  // The flag's cloth: its two long edges displaced by the same travelling wave (growing
  // away from the pole).
  const wave = (x) => Math.sin(x * k - phase) * style.amp * (x / L);
  const cloth = new Path2D();
  cloth.moveTo(0, -H / 2);
  for (let i = 1; i <= n; i++) { const x = (i / n) * L; cloth.lineTo(x, -H / 2 + wave(x)); }
  for (let i = n; i >= 0; i--) { const x = (i / n) * L; cloth.lineTo(x, H / 2 + wave(x)); }
  cloth.closePath();
  ctx.save();
  ctx.translate(0.4, 0.5);
  ctx.fillStyle = 'rgba(20, 20, 20, 0.2)';
  ctx.fill(cloth);
  ctx.restore();
  ctx.save();
  ctx.clip(cloth);
  const d = DESIGNS[p.feature.flag || ''];
  ctx.fillStyle = d ? d.ground : style.plain[p.variant % style.plain.length];
  ctx.fillRect(0, -H, L + 0.4, H * 2);
  if (p.feature.flag === 'greece') {
    ctx.fillStyle = d.stripe;
    for (let s = 1; s < 9; s += 2) ctx.fillRect(0, -H / 2 + (s * H) / 9, L + 0.4, H / 9);
    ctx.fillStyle = d.ground;
    ctx.fillRect(0, -H / 2, L * 0.37, (H * 5) / 9);
    ctx.fillStyle = d.stripe;
    ctx.fillRect(L * 0.15, -H / 2, L * 0.07, (H * 5) / 9);
    ctx.fillRect(0, -H / 2 + (H * 2) / 9, L * 0.37, H / 9);
  } else if (p.feature.flag === 'cyprus') {
    ctx.fillStyle = d.emblem; // the island, roughly
    ctx.beginPath();
    ctx.ellipse(L * 0.5, -H * 0.08, L * 0.22, H * 0.12, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = d.leaves;
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.arc(L * 0.5, -H * 0.15, H * 0.3, 0.5, Math.PI - 0.5);
    ctx.stroke();
  } else if (p.feature.flag === 'turkey' || p.feature.flag === 'trnc') {
    if (p.feature.flag === 'trnc') {
      ctx.fillStyle = d.stripe;
      ctx.fillRect(0, -H / 2 + H * 0.08, L + 0.4, H * 0.1);
      ctx.fillRect(0, H / 2 - H * 0.18, L + 0.4, H * 0.1);
    }
    ctx.fillStyle = d.emblem;
    ctx.beginPath();
    ctx.arc(L * 0.38, 0, H * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = d.ground;
    ctx.beginPath();
    ctx.arc(L * 0.43, 0, H * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = d.emblem;
    ctx.beginPath();
    ctx.arc(L * 0.6, 0, H * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.feature.flag === 'eu') {
    ctx.fillStyle = d.emblem;
    for (let s = 0; s < 12; s++) {
      const a = (s * Math.PI) / 6;
      ctx.fillRect(L * 0.5 + Math.cos(a) * H * 0.3 - 0.04, Math.sin(a) * H * 0.3 - 0.04, 0.08, 0.08);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 0.03;
  ctx.stroke(cloth);
  // The pole's cap.
  ctx.fillStyle = style.pole;
  ctx.beginPath();
  ctx.arc(0, 0, 0.16, 0, Math.PI * 2);
  ctx.fill();
}
