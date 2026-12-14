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
 * Race gaps for the HUD: time to the car ahead and behind (taken at the last checkpoint
 * both cars passed, like split times on TV) and each car's share of the race done (the
 * progress bar). Pure (no DOM).
 */
import { nearestOnRoute } from './race-route.js';

/**
 * Seconds `back` was behind `front` at the latest checkpoint both passed, or null.
 * @param {{ splits: number[] }} front @param {{ splits: number[] }} back race states
 */
export function splitGap(front, back) {
  const k = Math.min(front.splits.length, back.splits.length) - 1;
  if (k < 0) return null;
  return back.splits[k] - front.splits[k];
}

/**
 * Gaps of the player to the cars just ahead and just behind in the standings.
 * @param {{ who: 'player' | number }[]} standings rivals.js standings, best first
 * @param {{ splits: number[] }} player the player's race
 * @param {{ rivals: { race: { splits: number[] } }[] } | null} field
 * @returns {{ ahead: number | null, behind: number | null }}
 */
export function playerGaps(standings, player, field, out = { ahead: null, behind: null }) {
  out.ahead = null;
  out.behind = null;
  const i = standings.findIndex((r) => r.who === 'player');
  if (i < 0 || !field) return out;
  const raceOf = (row) => field.rivals[/** @type {number} */ (row.who)].race;
  if (i > 0) out.ahead = splitGap(raceOf(standings[i - 1]), player);
  if (i + 1 < standings.length) out.behind = splitGap(player, raceOf(standings[i + 1]));
  return out;
}

/**
 * Share of the race done, 0..1.
 * @param {number} dist distance driven along the route, all laps (m)
 * @param {{ length: number }} route @param {number} laps
 */
export function raceShare(dist, route, laps) {
  return Math.max(0, Math.min(1, dist / (route.length * Math.max(1, laps))));
}

/**
 * The player's place along the route, kept on the active race: `lapDist` (this lap, m,
 * for the next-turn cue) and `dist` (all laps, for the progress bar). Searched between
 * the last checkpoint passed and the next one, so a route crossing itself is no trap.
 * @param {{ route: any, checkpoints: { dist: number }[], race: any, lapDist?: number, dist?: number }} a
 * @param {number} x @param {number} y
 */
export function trackProgress(a, x, y) {
  const r = a.race, len = a.route.length;
  if (r.phase === 'finished') {
    a.lapDist = len;
    a.dist = len * r.laps;
    a.distanceFromRoute = 0;
    return;
  }
  const cps = a.checkpoints;
  const from = r.next > 0 ? cps[r.next - 1].dist : 0;
  let to = cps[r.next].dist;
  if (to <= from) to = len;
  a.lapDist = nearestOnRoute(a.route, x, y, from, to, a);
  a.distanceFromRoute = a.distance;
  a.dist = (r.lap - 1) * len + a.lapDist;
}
