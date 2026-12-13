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
 * Medals: gold, silver and bronze target times per race, a reason to race a won race
 * again. The targets come from the race's real route: the ideal time of the car of its
 * tier (economy.js ECONOMY.tierCar) driven on the AI's corner model (ai/driver.js
 * speedProfile), times a factor per medal, slower where the tier's rivals are slower
 * (RIVAL_CONFIG.tierSkill): gold is about the best rival's time. A better medal pays a one-off reward.
 * Tours have no medals. Pure (no DOM).
 */
import { speedProfile, profileSpeedAt } from '../ai/driver.js';
import { tuningOf, noUpgrades } from './cars.js';
import { ECONOMY, raceTier } from './economy.js';
import { RIVAL_CONFIG } from '../ai/rivals.js';

export const MEDALS = {
  /** Target = ideal time × factor ÷ the tier's rival skill (index 0 = gold, 1 = silver,
   * 2 = bronze). The best rival finishes about 1.3 × the ideal time (the audit found
   * gold, then 1.1, about 20 % faster than the best rival): gold means beating it. */
  factors: [1.3, 1.42, 1.58],
  names: ['gold', 'silver', 'bronze'],
  /** One-off reward of a medal (× the tier's prize factor), paid when first reached. */
  rewards: [2000, 1000, 500],
  /** Lateral acceleration in corners at grip 10 (m/s², as the AI's), braking share. */
  latAccel: 9,
  brakeShare: 0.8,
  /** Integration step (m). */
  stepM: 2,
};

/**
 * Ideal time (s) of a car on a route from a standing start: the corner speed profile,
 * accelerating as the car can between corners.
 * @param {any} route race-route.js route (cum, loop) @param {number} laps
 * @param {{ maxSpeed: number, accel: number, brake: number, grip: number }} t car tuning
 */
export function idealTime(route, laps, t, config = MEDALS) {
  const brake = t.brake * config.brakeShare;
  const profile = speedProfile(route, { latAccel: (config.latAccel * t.grip) / 10, brake, maxSpeed: t.maxSpeed });
  const total = route.length * (route.loop ? laps : 1);
  let v = 0, time = 0;
  for (let d = 0; d < total; d += config.stepM) {
    const ds = Math.min(config.stepM, total - d);
    const at = route.loop ? (d + ds) % route.length : Math.min(route.length, d + ds);
    const a = t.accel * Math.max(0, 1 - v / t.maxSpeed);
    const next = Math.max(1, Math.min(profileSpeedAt(route, profile, at, brake), Math.sqrt(v * v + 2 * a * ds)));
    time += (2 * ds) / (v + next);
    v = next;
  }
  return time;
}

/**
 * Gold, silver and bronze target times of a race (seconds, rounded to 0.1), or null for a tour.
 * @param {{ tier?: number, tour?: boolean }} def @param {any} route @param {number} laps
 * @returns {number[] | null}
 */
export function medalTargets(def, route, laps, config = MEDALS) {
  if (def.tour || !route || !route.length) return null;
  const model = ECONOMY.tierCar[raceTier(def)] || 'aphra-strada';
  const ideal = idealTime(route, laps, tuningOf({ model, upgrades: noUpgrades(), damage: 0 }), config)
    / (RIVAL_CONFIG.tierSkill[raceTier(def)] || 1);
  return config.factors.map((f) => Math.round(ideal * f * 10) / 10);
}

/**
 * Medal of a finishing time: 1 gold, 2 silver, 3 bronze, 0 none.
 * @param {number} time @param {number[] | null | undefined} targets
 */
export function medalFor(time, targets) {
  if (!targets) return 0;
  const i = targets.findIndex((t) => time <= t);
  return i < 0 ? 0 : i + 1;
}

/**
 * Reward for reaching `medal` on a race where the best medal so far is `before` (0: none):
 * the rewards of every medal level newly reached.
 * @param {{ tier?: number }} def @param {number} medal @param {number} [before]
 */
export function medalReward(def, medal, before = 0, config = MEDALS) {
  if (!medal || (before && before <= medal)) return 0;
  let sum = 0;
  for (let m = medal; m <= 3 && (!before || m < before); m++) sum += config.rewards[m - 1];
  return Math.round((sum * ECONOMY.tierFactor[raceTier(def)]) / 50) * 50;
}
