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
 * The race card of the start menu (DOM): what a race is, what it pays, the player's
 * record and medal on it, what it unlocks (or what unlocks it), its rivals and a small
 * vector preview of its route, with the Start button. On narrow screens the card is
 * compact and the rivals fold away.
 */
import { formatMoney, ECONOMY } from '../gameplay/economy.js';
import { formatTime } from '../gameplay/race.js';
import { MAP_STYLE } from '../render/map-render.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const km = (m) => (m >= 10000 ? `${Math.round(m / 1000)} km` : `${(m / 1000).toFixed(1)} km`);
const place = (n) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

const STATE_TEXT = { locked: 'Locked', new: 'New', raced: 'Raced', podium: 'Podium', won: 'Won' };
const MEDAL = ['', 'gold', 'silver', 'bronze'];
/** Below this window width the card is compact: rivals folded. */
const COMPACT_W = 1200;

/**
 * Fill the card.
 * @param {HTMLElement} el
 * @param {{ title: string, card: ReturnType<import('../gameplay/race-board.js').raceCard>,
 *   featured: boolean, why: string }} race why: '' or why it cannot start now (fee)
 * @param {() => void} onStart
 */
export function showRaceCard(el, race, onStart) {
  const c = race.card;
  const row = (label, value) => `<div class="row"><span>${label}</span><b>${value}</b></div>`;
  const kind = `${c.mode} · ${c.type}${c.laps > 1 ? ` · ${c.laps} laps` : ''}`;
  const fee = c.fee ? formatMoney(c.fee) + (c.halfFee ? ' <i>(half)</i>' : '') : 'free';
  const medals = c.targets
    ? `<div class="medals">${c.targets.map((t, i) => `<span class="m${i + 1}${c.medal && c.medal <= i + 1 ? ' got' : ''}"><i></i>${formatTime(t)}</span>`).join('')}</div>`
    : '<span class="muted">race once to set them</span>';
  const start = c.locked
    ? '<button type="button" class="start locked" disabled><span class="lock"></span>Locked</button>'
    : race.why ? `<button type="button" class="start" disabled>${esc(race.why)}</button>`
      : '<button type="button" class="start primary">Start race <kbd>Enter</kbd></button>';
  const best = c.bestTime !== null
    ? `${formatTime(c.bestTime)}${c.bestPosition ? ` · best ${place(c.bestPosition)}` : ''}`
    : c.bestPosition ? `best ${place(c.bestPosition)}` : '—';
  el.innerHTML = `
    <div class="head">
      <span class="tier t${c.tier}">Tier ${c.tier}</span>
      <span class="state s-${c.state}">${STATE_TEXT[c.state]}</span>
      ${race.featured ? '<span class="featured">Start here</span>' : ''}
    </div>
    <h2>${esc(race.title)}</h2>
    <div class="kind">${esc(kind)}${c.lengthM ? ` · ${km(c.lengthM)}` : ''}</div>
    <canvas class="preview"></canvas>
    ${c.locked ? `<div class="locked">${esc(c.locked)}</div>` : ''}
    ${row('Entry fee', fee)}
    <div class="prizes">${c.prizes.map((p, i) => `<span><small>${place(i + 1)}</small>${formatMoney(p)}</span>`).join('')}</div>
    ${c.bonus ? row('First win', `<span class="prize">+${formatMoney(c.bonus)} bonus</span>`) : ''}
    ${c.home ? row('Your town', `<span class="prize">+${Math.round((ECONOMY.homeTownPrizeFactor - 1) * 100)} % prizes</span>`) : ''}
    ${row('Your best', best + (c.medal ? ` <span class="medal-tag m${c.medal}">${MEDAL[c.medal]}</span>` : ''))}
    ${row('Medals', medals)}
    <details class="rivals"${window.innerWidth >= COMPACT_W ? ' open' : ''}><summary>Rivals (${c.rivals.length})</summary>
      <ul>${c.rivals.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></details>
    ${c.unlocks ? `<div class="unlocks">${esc(c.unlocks)}</div>` : ''}
    ${start}`;
  el.hidden = false;
  el.querySelector('button.start').addEventListener('click', onStart);
}

/** Draw the eye to the card's "Locked" box (Enter on a locked race). @param {HTMLElement} el */
export function pulseLocked(el) {
  const box = el.querySelector('.locked');
  if (!box) return;
  box.classList.remove('pulse');
  void box.offsetWidth; // restart the animation
  box.classList.add('pulse');
}

/**
 * Route preview: the route's shape scaled into the card's canvas, start marked.
 * @param {HTMLElement} el the card @param {{ points: number[][], loop: boolean } | null} route [lat, lon]
 */
export function drawRoutePreview(el, route) {
  const canvas = /** @type {HTMLCanvasElement | null} */ (el.querySelector('canvas.preview'));
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 280, h = canvas.clientHeight || 110;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!route || route.points.length < 2) {
    ctx.fillStyle = '#6e727c';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Loading the route…', w / 2, h / 2);
    return;
  }
  const lat0 = route.points[0][0];
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xy = route.points.map(([lat, lon]) => [lon * kx, -lat]);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of xy) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const pad = 10;
  const s = Math.min((w - 2 * pad) / Math.max(1e-9, maxX - minX), (h - 2 * pad) / Math.max(1e-9, maxY - minY));
  const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2;
  const at = ([x, y]) => [ox + (x - minX) * s, oy + (y - minY) * s];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  xy.forEach((p, i) => { const [x, y] = at(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  if (route.loop) ctx.closePath();
  ctx.strokeStyle = MAP_STYLE.routeCasing;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = MAP_STYLE.route;
  ctx.lineWidth = 3;
  ctx.stroke();
  const [sx, sy] = at(xy[0]);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#1b1b1b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!route.loop) {
    const [fx, fy] = at(xy[xy.length - 1]);
    ctx.fillStyle = '#1b1b1b';
    ctx.fillRect(fx - 4, fy - 4, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(fx - 4, fy - 4, 4, 4);
    ctx.fillRect(fx, fy, 4, 4);
  }
}
