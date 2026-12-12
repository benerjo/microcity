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
 * The race board of the start menu: each race's state for the player (locked, new,
 * raced, podium, won), why a locked race is locked, its card (length, kind, laps,
 * rivals, fee, prizes, best time and position, what it unlocks), the race to start
 * from on a first launch and the race the menu focuses first. Pure (no DOM).
 */
import { ECONOMY, raceTier, unlockNeed } from './economy.js';
import { rosterFor, driverLabel } from '../ai/rival-roster.js';
import { rivalCount } from '../ai/rivals.js';

export const BOARD_CONFIG = {
  /** Roads wind: a route is about this much longer than its waypoints in straight lines. */
  windFactor: 1.3,
};

const M_PER_DEG = 111320;

/** Straight-line meters between two [lat, lon] points. */
function meters(a, b) {
  const kx = M_PER_DEG * Math.cos(((a[0] + b[0]) / 2) * Math.PI / 180);
  return Math.hypot((b[1] - a[1]) * kx, (b[0] - a[0]) * M_PER_DEG);
}

/**
 * Approximate race length in meters from its waypoints (a circuit closes its loop and
 * counts its laps), or null when unknown (a tour stores only its start).
 * @param {import('./race-catalog.js').RaceDef} def
 */
export function approxLength(def, config = BOARD_CONFIG) {
  if (def.lengthM) return def.lengthM;
  const w = def.waypoints;
  if (!w || w.length < 2) return null;
  let d = 0;
  for (let i = 1; i < w.length; i++) d += meters(w[i - 1], w[i]);
  if (def.type === 'circuit') d = (d + meters(w[w.length - 1], w[0])) * (def.laps || 1);
  return d * config.windFactor;
}

/**
 * @typedef {{ bestPositions: Record<string, number>, openTier: number,
 *   fee: (def: any) => number, prize: (def: any, position: number) => number,
 *   best: (id: string) => ({ time: number } | null), halfFee?: (def: any) => boolean,
 *   bonus?: (def: any) => number, home?: (def: any) => boolean, medal?: (def: any) => number,
 *   targets?: (def: any) => (number[] | null) }} BoardContext
 *   fee: entry fee for this player (discounts included); halfFee: the fee is lowered (an
 *   owned property in the race's town); bonus: what a first win would add; home: the
 *   player owns a property in its town; medal: best medal (1 gold .. 3 bronze, 0 none);
 *   targets: gold, silver, bronze times once known
 */

/**
 * State of a race for the player.
 * @param {any} def @param {BoardContext} ctx
 * @returns {'locked'|'new'|'raced'|'podium'|'won'}
 */
export function raceState(def, ctx) {
  if (raceTier(def) > ctx.openTier) return 'locked';
  const pos = ctx.bestPositions[def.id];
  if (!pos && !ctx.best(def.id)) return 'new';
  if (pos === 1) return 'won';
  if (pos && pos <= ECONOMY.podium) return 'podium';
  return 'raced';
}

/** Podiums on different races of a tier. */
function podiumsIn(races, tier, bestPositions) {
  return races.filter((r) => raceTier(r) === tier && (bestPositions[r.id] || Infinity) <= ECONOMY.podium).length;
}

/**
 * Why a locked race is locked, with the progress: "Podium 2 tier-1 races to unlock (1/2)".
 * @param {any} def @param {any[]} races @param {BoardContext} ctx
 */
export function unlockText(def, races, ctx) {
  const below = raceTier(def) - 1;
  const need = unlockNeed(races, below + 1);
  const have = Math.min(need, podiumsIn(races, below, ctx.bestPositions));
  if (below > ctx.openTier) return `Unlock tier ${below} first`;
  return `Podium ${need} tier-${below} races to unlock (${have}/${need})`;
}

/**
 * What a podium on this race opens: "A podium here counts toward tier 2 (1/2)", or ''.
 * @param {any} def @param {any[]} races @param {BoardContext} ctx
 */
export function unlocksText(def, races, ctx) {
  const tier = raceTier(def);
  if (!races.some((r) => raceTier(r) === tier + 1)) return '';
  const need = unlockNeed(races, tier + 1);
  const have = Math.min(need, podiumsIn(races, tier, ctx.bestPositions));
  if (have >= need) return `Tier ${tier + 1} is open`;
  return `A podium here counts toward tier ${tier + 1} (${have}/${need})`;
}

/**
 * Everything the race card shows.
 * @param {any} def @param {any[]} races @param {BoardContext} ctx
 */
export function raceCard(def, races, ctx) {
  const state = raceState(def, ctx);
  const best = ctx.best(def.id);
  const rivals = rivalCount(def);
  return {
    state,
    tier: raceTier(def),
    lengthM: approxLength(def),
    mode: def.mode === 'closed' ? 'Closed roads' : 'Street race',
    type: def.tour ? 'island tour, progress saved' : def.type,
    laps: def.type === 'circuit' ? def.laps || 1 : 0,
    rivals: rosterFor(def, rivals).map(driverLabel),
    fee: ctx.fee(def),
    halfFee: !!(ctx.halfFee && ctx.halfFee(def)),
    prizes: [1, 2, 3].map((p) => ctx.prize(def, p)),
    bonus: ctx.bonus ? ctx.bonus(def) : 0,
    home: !!(ctx.home && ctx.home(def)),
    medal: ctx.medal ? ctx.medal(def) : 0,
    targets: ctx.targets ? ctx.targets(def) : null,
    bestTime: best ? best.time : null,
    bestPosition: ctx.bestPositions[def.id] || null,
    locked: state === 'locked' ? unlockText(def, races, ctx) : '',
    unlocks: state === 'locked' ? '' : unlocksText(def, races, ctx),
  };
}

/**
 * The race to suggest on a first launch (nothing raced yet): the tier-1 race starting
 * closest to `home` ([lat, lon], the starter garage), or null once the player has raced.
 * @param {any[]} races @param {BoardContext} ctx @param {[number, number] | null} home
 */
export function featuredRace(races, ctx, home) {
  if (Object.keys(ctx.bestPositions).length || races.some((r) => ctx.best(r.id))) return null;
  const tier1 = races.filter((r) => raceTier(r) === 1 && !r.tour);
  // A first race on closed roads: no police, no traffic.
  const closed = tier1.filter((r) => r.mode === 'closed');
  const open = closed.length ? closed : tier1;
  if (!open.length) return null;
  if (!home) return open[0];
  return open.reduce((a, b) => (meters(home, b.waypoints[0]) < meters(home, a.waypoints[0]) ? b : a));
}

/**
 * The race the menu focuses first: the featured one, else the first open race not yet
 * raced, else the first open race.
 * @param {any[]} races @param {BoardContext} ctx @param {any} featured
 */
export function firstFocus(races, ctx, featured) {
  if (featured) return featured;
  const open = races.filter((r) => raceState(r, ctx) !== 'locked');
  return open.find((r) => raceState(r, ctx) === 'new') || open[0] || null;
}

/**
 * The race to focus after racing `after`: the next open race in list order that is not
 * won yet (new ones first), else the first focus.
 * @param {any[]} races @param {BoardContext} ctx @param {any} after
 */
export function nextRace(races, ctx, after) {
  const i = races.indexOf(after);
  if (i < 0) return firstFocus(races, ctx, null);
  const order = [...races.slice(i + 1), ...races.slice(0, i + 1)].filter((r) => raceState(r, ctx) !== 'locked');
  return order.find((r) => raceState(r, ctx) === 'new') || order.find((r) => raceState(r, ctx) !== 'won') || after;
}

/**
 * A tour's shape from its pre-computed route (tools/region_tours.py: `p` = [lat, lon, ...]
 * in 1e-6 degrees, delta-coded), one point in `every`.
 * @param {{ p: number[] }} doc @returns {{ points: number[][], loop: boolean }}
 */
export function tourShape(doc, every = 8) {
  const points = [];
  let lat = 0, lon = 0;
  const n = doc.p.length / 2;
  for (let i = 0; i < n; i++) {
    lat += doc.p[i * 2];
    lon += doc.p[i * 2 + 1];
    if (i % every === 0 || i === n - 1) points.push([lat / 1e6, lon / 1e6]);
  }
  return { points, loop: true };
}
