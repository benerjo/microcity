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
 * Race visuals on the main canvas: start markers, the route ahead, checkpoint gates (world
 * space, camera transform applied) and the direction arrow to the next gate (screen space).
 */
import { pointAt } from '../gameplay/race-route.js';

export const RACE_STYLE = {
  markerRadius: 9,
  marker: '#ff9a1f',
  route: 'rgba(255, 214, 64, 0.8)',
  routeWidth: 2,
  gate: '#ffd640',
  gateNext: 'rgba(255, 214, 64, 0.35)',
  post: '#f4f4f4',
  arrow: '#ffd640',
};

const pa = { x: 0, y: 0, dirX: 1, dirY: 0, seg: 0 };

/**
 * Draw the shared pulsing destination circle.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y
 * @param {string} colour @param {number} t seconds
 */
export function drawMarkerCircle(ctx, x, y, colour, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.save();
  const alpha = ctx.globalAlpha;
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(x, y, RACE_STYLE.markerRadius, 0, Math.PI * 2);
  ctx.globalAlpha *= 0.18 + 0.12 * pulse;
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.stroke();
  ctx.restore();
}

/**
 * Start markers: a pulsing ring with a chequered flag.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number }[]} markers
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
 * @param {number} t seconds (animation)
 */
export function drawMarkers(ctx, markers, rect, t) {
  const R = RACE_STYLE.markerRadius;
  for (const m of markers) {
    if (m.x + R < rect.minX || m.x - R > rect.maxX || m.y + R < rect.minY || m.y - R > rect.maxY) continue;
    drawMarkerCircle(ctx, m.x, m.y, RACE_STYLE.marker, t);
    // Flag: pole + 3 x 2 chequered cloth.
    ctx.fillStyle = '#222';
    ctx.fillRect(m.x - 1.6, m.y - 3, 0.3, 5.5);
    const s = 0.9;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
        ctx.fillRect(m.x - 1.3 + i * s, m.y - 3 + j * s, s, s);
      }
    }
  }
}

/**
 * The route between two distances, as a dashed line on the road.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} route
 * @param {number} from @param {number} to meters along the route
 */
export function drawRouteSection(ctx, route, from, to) {
  if (to <= from) return;
  const { points: p, cum } = route;
  ctx.strokeStyle = RACE_STYLE.route;
  ctx.lineWidth = RACE_STYLE.routeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  pointAt(route, from, pa);
  ctx.moveTo(pa.x, pa.y);
  for (let i = pa.seg + 1; i < cum.length && cum[i] < to; i++) ctx.lineTo(p[2 * i], p[2 * i + 1]);
  pointAt(route, to, pa);
  ctx.lineTo(pa.x, pa.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.lineWidth = 1.4;
  for (let d = from + 16; d < to - 4; d += 34) {
    pointAt(route, d, pa);
    const nx = -pa.dirY, ny = pa.dirX;
    const tipX = pa.x + pa.dirX * 2.2, tipY = pa.y + pa.dirY * 2.2;
    const backX = pa.x - pa.dirX * 2, backY = pa.y - pa.dirY * 2;
    ctx.beginPath();
    ctx.moveTo(backX + nx * 1.5, backY + ny * 1.5);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(backX - nx * 1.5, backY - ny * 1.5);
    ctx.strokeStyle = 'rgba(22, 24, 28, 0.9)';
    ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(255, 226, 112, 0.98)';
    ctx.stroke();
    ctx.lineWidth = 1.4;
  }
}

/**
 * A checkpoint gate across the road: two posts and a banner (chequered for the finish).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, dirX: number, dirY: number, halfWidth: number }} g
 * @param {{ next?: boolean, finish?: boolean }} kind
 */
export function drawGate(ctx, g, { next = false, finish = false } = {}) {
  const nx = -g.dirY, ny = g.dirX;
  const ax = g.x + nx * g.halfWidth, ay = g.y + ny * g.halfWidth;
  const bx = g.x - nx * g.halfWidth, by = g.y - ny * g.halfWidth;
  ctx.lineCap = 'butt';
  if (finish && next) {
    const n = Math.max(4, Math.round(g.halfWidth));
    ctx.lineWidth = 1.4;
    for (let i = 0; i < n; i++) {
      ctx.strokeStyle = i % 2 ? '#111' : '#fff';
      ctx.beginPath();
      ctx.moveTo(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n);
      ctx.lineTo(ax + ((bx - ax) * (i + 1)) / n, ay + ((by - ay) * (i + 1)) / n);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = next ? RACE_STYLE.gate : RACE_STYLE.gateNext;
    ctx.lineWidth = next ? 1.2 : 0.8;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.fillStyle = next ? RACE_STYLE.post : 'rgba(244, 244, 244, 0.5)';
  for (const [x, y] of [[ax, ay], [bx, by]]) {
    ctx.beginPath();
    ctx.arc(x, y, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Everything of a running race in world space: the route from the last gate passed to the
 * one after next, and those two gates.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ route: any, checkpoints: any[], race: any }} active
 */
export function drawRaceWorld(ctx, active) {
  if (active.barriers?.length) drawBarriers(ctx, active.barriers);
  const { route, checkpoints: cps, race } = active;
  if (!race || race.phase === 'finished') return;
  const i = race.next;
  const from = i > 0 ? cps[i - 1].dist : 0;
  const after = i + 1 < cps.length ? i + 1 : -1;
  drawRouteSection(ctx, route, from, after >= 0 ? cps[after].dist : cps[i].dist);
  const lastLap = race.lap >= race.laps;
  if (after >= 0) drawGate(ctx, cps[after], { finish: lastLap && after === cps.length - 1 });
  drawGate(ctx, cps[i], { next: true, finish: lastLap && i === cps.length - 1 });
}

/**
 * Closed-road barriers: red and white striped segments [x1, y1, x2, y2].
 * @param {CanvasRenderingContext2D} ctx
 * @param {number[][]} barriers
 */
export function drawBarriers(ctx, barriers) {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (const b of barriers) { ctx.moveTo(b[0], b[1]); ctx.lineTo(b[2], b[3]); }
  ctx.lineWidth = 0.75;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.stroke();
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = '#f4f4f0';
  ctx.stroke();
  ctx.setLineDash([0.8, 0.8]);
  ctx.strokeStyle = '#d8312a';
  ctx.stroke();
  ctx.restore();
}

/**
 * Arrow at the top of the screen pointing at a world target, with its distance.
 * @param {CanvasRenderingContext2D} ctx in CSS pixels
 * @param {number} cx @param {number} cy arrow center on screen
 * @param {number} angle world direction (camera is north up, so screen = world)
 * @param {number} distM
 */
export function drawDirectionArrow(ctx, cx, cy, angle, distM) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = RACE_STYLE.arrow;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-12, 14);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-12, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.lineWidth = 3;
  const label = distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${Math.round(distM / 10) * 10} m`;
  ctx.strokeText(label, 0, 38);
  ctx.fillText(label, 0, 38);
  ctx.restore();
}

/** A fixed-size label identifying the player's car during the starting countdown. */
export function drawGridPlayerMarker(ctx, pose, zoom) {
  const scale = 1 / Math.max(0.01, zoom);
  ctx.save();
  ctx.strokeStyle = 'rgba(10, 12, 16, 0.9)';
  ctx.lineWidth = 2.5 * scale;
  ctx.beginPath();
  ctx.arc(pose.x, pose.y, 3.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd640';
  ctx.lineWidth = 1.4 * scale;
  ctx.beginPath();
  ctx.arc(pose.x, pose.y, 3.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `bold ${11 * scale}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3 * scale;
  ctx.strokeStyle = 'rgba(10, 12, 16, 0.95)';
  ctx.strokeText('YOU', pose.x, pose.y - 12 * scale);
  ctx.fillStyle = '#fff';
  ctx.fillText('YOU', pose.x, pose.y - 12 * scale);
  ctx.restore();
}
