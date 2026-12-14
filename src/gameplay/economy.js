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
 * Race money and progression: prizes, police fines, rent and the race tiers unlocked by
 * podiums. Pure (no DOM, no storage).
 */
import { modelOf, CARS_CONFIG } from './cars.js';

export const ECONOMY = {
  /** Money at the start of a new career. */
  startMoney: 1000,
  /** Prize by finishing position (1st, 2nd...) for a tier-1 race; none past the list. */
  prizes: [2000, 1300, 900, 600, 400],
  /** Prize multipliers per tier (index = tier). */
  tierFactor: [0, 1, 2.4, 5],
  /** Tours are long: their prizes are multiplied again. */
  tourFactor: 6,
  /** Tier n is open after podiums (top 3) on this many different races of tier n - 1
   * (index = tier opened; at most the number of races of that tier). */
  unlockPodiums: [0, 0, 3, 4],
  podium: 3,
  /** The first win of a race pays this many times its prize (the bonus is paid once). */
  firstWinFactor: 1.5,
  /** A podium pays at least the repair of this much damage on the car of its tier
   * (finishing on the podium of a hard race never leaves the player poorer). */
  podiumRepairDamage: 0.4,
  tierCar: ['aphra-strada', 'aphra-strada', 'meridian-corsa', 'halcyon-vela'],
  /** ...and pay this much more prize money. */
  homeTownPrizeFactor: 1.25,
  /** Busted: fine per wanted star (at least one star's worth)... */
  finePerStar: 400,
  /** ...at most this share of the race's first prize when busted in a race... */
  fineShareOfPrize: 0.5,
  /** ...and never more than the money the player has. */
  /** A property pays this much rent after this many seconds of active play. */
  rentIntervalS: 600,
  rentPerProperty: 50,
  /** The island has at most seven rentable properties, bounding income to $350 per interval. */
  maxRentProperties: 7,
  /** A successful escape pays this much per wanted star cleared. */
  escapeRewardPerStar: 150,
  escapeMaxStars: 5,
};

/** @param {{ tier?: number }} def @returns {number} */
export function raceTier(def) {
  return def.tier || 1;
}

/** Bounded reward for escaping with a wanted level. @param {number} stars */
export function escapeReward(stars) {
  return Math.min(ECONOMY.escapeMaxStars, Math.max(0, Math.round(stars))) * ECONOMY.escapeRewardPerStar;
}

/**
 * Prize money for finishing at `position` (1-based); 0 when busted or past the prizes.
 * Alone on the road (no rivals): the winner's prize.
 * @param {{ tier?: number, tour?: boolean }} def
 * @param {number | null} position
 * @param {boolean} [homeTown] the player owns a property in the race's town
 */
export function prizeFor(def, position, homeTown = false) {
  if (!position) return 0;
  const base = ECONOMY.prizes[position - 1] || 0;
  const f = ECONOMY.tierFactor[raceTier(def)] * (def.tour ? ECONOMY.tourFactor : 1)
    * (homeTown ? ECONOMY.homeTownPrizeFactor : 1);
  const prize = Math.round((base * f) / 50) * 50;
  return position <= ECONOMY.podium ? Math.max(prize, typicalRepair(def)) : prize;
}

/**
 * Repair of a typical podium's damage on the car of the race's tier (rounded up to 50).
 * @param {{ tier?: number }} def
 */
export function typicalRepair(def) {
  const model = modelOf(ECONOMY.tierCar[raceTier(def)] || 'aphra-strada');
  return Math.ceil((model.price * CARS_CONFIG.repairShare * ECONOMY.podiumRepairDamage) / 50) * 50;
}

/**
 * One-off bonus of a first win: paid when `position` is 1 and the race was never won.
 * @param {{ tier?: number, tour?: boolean }} def @param {number | null} position
 * @param {number | undefined} bestBefore best position before this race
 * @param {boolean} [homeTown] the player owns a property in the race's town
 */
export function winBonus(def, position, bestBefore, homeTown = false) {
  if (position !== 1 || bestBefore === 1) return 0;
  return Math.round((prizeFor(def, 1, homeTown) * (ECONOMY.firstWinFactor - 1)) / 50) * 50;
}

/**
 * Fine when busted with `stars` wanted stars: capped by the race's prize when it
 * happens in a race, and by the money the player has (a fine never leaves a debt).
 * @param {number} stars
 * @param {{ money?: number, race?: { tier?: number, tour?: boolean } | null }} [ctx]
 */
export function fineFor(stars, { money = Infinity, race = null } = {}) {
  let fine = ECONOMY.finePerStar * Math.max(1, Math.round(stars));
  if (race) fine = Math.min(fine, Math.round((prizeFor(race, 1) * ECONOMY.fineShareOfPrize) / 50) * 50);
  return Math.max(0, Math.min(fine, Math.floor(money)));
}

/**
 * Podiums needed on different races of tier `tier - 1` to open `tier`.
 * @param {{ tier?: number }[]} races catalog of the map @param {number} tier
 */
export function unlockNeed(races, tier) {
  const u = ECONOMY.unlockPodiums;
  const need = u[Math.min(tier, u.length - 1)];
  return Math.min(need, races.filter((r) => raceTier(r) === tier - 1).length);
}

/**
 * Highest tier open: tier n + 1 opens once the player made the podium on
 * `unlockNeed(races, n + 1)` different races of tier n.
 * @param {{ tier?: number, id: string }[]} races catalog of the map
 * @param {Record<string, number>} bestPositions race id -> best finishing position
 */
export function openTier(races, bestPositions) {
  let tier = 1;
  for (;;) {
    const ofTier = races.filter((r) => raceTier(r) === tier);
    const podiums = ofTier.filter((r) => (bestPositions[r.id] || Infinity) <= ECONOMY.podium).length;
    const above = races.some((r) => raceTier(r) > tier);
    if (!above || podiums < unlockNeed(races, tier + 1)) return tier;
    tier++;
  }
}

/** "$12,400" (negative: "-$300"). */
export function formatMoney(v) {
  const s = Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${v < 0 ? '-' : ''}$${s}`;
}
