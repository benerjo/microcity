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
 * Turns of a race route, for the HUD's next-turn cue and the chevrons painted at sharp
 * corners: where the route changes heading by more than a threshold over a short
 * stretch. Pure (no DOM). Angles: positive = right turn (world y points south, angles
 * grow clockwise on screen).
 */
import { pointAt } from './race-route.js';

export const TURNS_CONFIG = {
  /** Heading measured over this distance before and after a point (m). */
  windowM: 12,
  /** Smaller heading changes are bends, not turns (radians, ~30°). */
  minAngle: 0.52,
  /** Sharp turn (~75°) and hairpin (~140°) from these angles. */
  sharpAngle: 1.3,
  hairpinAngle: 2.45,
  /** Candidate points closer than this belong to the same turn (m). */
  mergeM: 25,
};

/**
 * @typedef {{ dist: number, angle: number }} Turn dist: along the route (m), angle: radians
 */

/**
 * @param {any} route race-route.js route
 * @param {typeof TURNS_CONFIG} [config]
 * @returns {Turn[]} in route order
 */
export function routeTurns(route, config = TURNS_CONFIG) {
  const { cum, points: p } = route;
  const n = cum.length;
  const a = { x: 0, y: 0, dirX: 1, dirY: 0, seg: 0 };
  const b = { x: 0, y: 0, dirX: 1, dirY: 0, seg: 0 };
  const c = { x: 0, y: 0, dirX: 1, dirY: 0, seg: 0 };
  const w = config.windowM;
  const wrap = (d) => {
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  };
  // Heading change at each vertex (between its two segments; 0 at the ends).
  const bend = new Float64Array(n);
  let prev = NaN;
  for (let i = 0; i + 1 < n; i++) {
    if (cum[i + 1] - cum[i] < 1e-6) continue;
    const h = Math.atan2(p[2 * i + 3] - p[2 * i + 1], p[2 * i + 2] - p[2 * i]);
    if (!Number.isNaN(prev)) bend[i] = wrap(h - prev);
    prev = h;
  }
  // Turn candidates: vertices where the heading over the window changes enough; close
  // ones of the same side form one turn.
  const groups = [];
  for (let i = 1; i + 1 < n; i++) {
    const d = cum[i];
    if (d < w || d > route.length - w) continue;
    pointAt(route, d - w, a);
    pointAt(route, d, b);
    pointAt(route, d + w, c);
    const delta = wrap(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
    if (Math.abs(delta) < config.minAngle) continue;
    const g = groups[groups.length - 1];
    if (g && d - g.last <= config.mergeM && Math.sign(delta) === g.side) {
      if (Math.abs(delta) > g.peak) { g.peak = Math.abs(delta); g.dist = d; }
      g.last = d;
    } else groups.push({ first: d, last: d, dist: d, peak: Math.abs(delta), side: Math.sign(delta) });
  }
  // A turn's angle: all the heading change around it (a hairpin of two close corners
  // adds up to 180°).
  // (Groups and vertices are both in route order: one pass.)
  let i = 1;
  return groups.map((g) => {
    while (i + 1 < n && cum[i] < g.first - w) i++;
    let angle = 0;
    for (let j = i; j + 1 < n && cum[j] <= g.last + w; j++) angle += bend[j];
    return { dist: g.dist, angle };
  });
}

/**
 * The next turn at or after `dist` (a turn stays "next" until 5 m past it), and how far
 * ahead it is. On a loop, after the last turn comes the first one of the next lap.
 * @param {Turn[]} turns @param {number} dist distance along the route (one lap)
 * @param {{ length: number, loop: boolean }} route
 * @returns {{ turn: Turn, ahead: number } | null}
 */
export function nextTurn(turns, dist, route) {
  for (const t of turns) if (t.dist > dist - 5) return { turn: t, ahead: Math.max(0, t.dist - dist) };
  if (route.loop && turns.length) return { turn: turns[0], ahead: turns[0].dist + route.length - dist };
  return null;
}

/**
 * Kind of turn: 'left' | 'right', 'sharp-left'... 'hairpin-right'.
 * @param {number} angle @param {typeof TURNS_CONFIG} [config]
 */
export function turnKind(angle, config = TURNS_CONFIG) {
  const side = angle > 0 ? 'right' : 'left';
  const a = Math.abs(angle);
  if (a >= config.hairpinAngle) return `hairpin-${side}`;
  if (a >= config.sharpAngle) return `sharp-${side}`;
  return side;
}
