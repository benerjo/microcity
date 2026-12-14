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
import { raceAllowedCars, raceAllowedMakers, raceAllowsModel, raceCategoryName } from './race-categories.js';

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
 *   targets?: (def: any) => (number[] | null), playerModel?: string }} BoardContext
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
    category: raceCategoryName(def),
    allowedCars: raceAllowedCars(def).map((car) => car.name),
    allowedMakers: raceAllowedMakers(def),
    eligible: ctx.playerModel ? raceAllowsModel(def, ctx.playerModel) : null,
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
