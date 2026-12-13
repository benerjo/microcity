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
 * Every AI car on the map: civilian traffic, the rivals of the current race and the
 * police. Steps the traffic, resolves the collisions between all cars (player included)
 * and draws traffic and rivals. Rivals are stepped by the race session, the police by
 * street-life.js. `others` (cars + pedestrians on the carriageway) is what AI drivers
 * watch out for.
 */
import { createTraffic } from './traffic.js';
import { createRng } from '../core/rng.js';
import { resolveAllPairs, CAR_IMPACT } from '../world/vehicle-contacts.js';
import { lerpTransform } from '../entities/vehicle-physics.js';
import { drawVehicle } from '../render/sprites.js';
import { createLevels } from '../world/levels.js';

const NONE = Object.freeze([]);

export const FLEET_CONFIG = {
  /** Traffic cars this close to a race start grid are removed when it lines up (m). */
  clearGridM: 45,
  trafficSeed: 20261210,
};

/**
 * @param {{ region: string, traffic?: boolean, config?: typeof FLEET_CONFIG }} opts
 */
export function createFleet({ region, traffic: trafficOn = true, config = FLEET_CONFIG }) {
  const traffic = createTraffic({ region, rng: createRng(config.trafficSeed) });
  /** Which deck each car is on (bridges over roads): set every step. */
  const levels = createLevels();
  traffic.enabled = trafficOn;
  /** Player, rivals, police, traffic: rebuilt every step (reused array). */
  const all = [];
  /** The cars plus the pedestrians on the road. */
  const others = [];
  /** Strongest hit the player took from another car this step, where, and from whom. */
  const playerHit = { strength: 0, x: 0, y: 0, nx: 0, ny: 0, other: null };
  const pose = { x: 0, y: 0, angle: 0 };

  /**
   * Collect every car (and the pedestrians on the road into `others`).
   * @returns {any[]} others
   */
  function gather(player, rivals, police = NONE, peds = NONE) {
    all.length = 0;
    if (player) all.push(player);
    for (const c of rivals) all.push(c);
    for (const c of police) all.push(c);
    for (const c of traffic.cars) all.push(c);
    others.length = 0;
    for (const c of all) others.push(c);
    for (const p of peds) others.push(p);
    return others;
  }

  /** The look of the car being drawn (reused). */
  const look = { braking: false };
  function drawList(ctx, list, alpha, rect, high) {
    for (const car of list) {
      if ((car.level > 0) !== high) continue;
      if (car.x < rect.minX - 5 || car.x > rect.maxX + 5 || car.y < rect.minY - 5 || car.y > rect.maxY + 5) continue;
      lerpTransform(car, alpha, pose);
      look.braking = car.controls.brake > 0 && car.speed > 0.5;
      drawVehicle(ctx, pose, car, look);
    }
  }

  return {
    traffic,
    levels,
    all,
    others,
    playerHit,

    /** Every car, for AI decisions (call before stepping the race). */
    gather,

    /**
     * Step the traffic, then collide every pair of cars.
     * @param {number} dt
     * @param {{ player: any, rivals: any[], police: any[], peds: any[], roads: any[], grid: any }} ctx
     *   peds: pedestrians on the road
     */
    step(dt, { player, rivals, police = NONE, peds = NONE, roads, grid }) {
      traffic.update(dt, { roads, grid, player, others: gather(player, rivals, police, peds) });
      gather(player, rivals, police, peds);
      levels.update(roads);
      levels.assign(all); // after every car moved, before car-to-car contacts
      playerHit.strength = 0;
      playerHit.other = null;
      resolveAllPairs(all, (a, b, strength) => {
        if ((a !== player && b !== player) || strength <= playerHit.strength) return;
        playerHit.other = a === player ? b : a;
        playerHit.strength = strength;
        playerHit.x = CAR_IMPACT.x;
        playerHit.y = CAR_IMPACT.y;
        playerHit.nx = CAR_IMPACT.nx;
        playerHit.ny = CAR_IMPACT.ny;
      });
    },

    /** Traffic off / on (T key). */
    toggleTraffic() {
      traffic.enabled = !traffic.enabled;
      return traffic.enabled;
    },

    /** Clear the traffic around a race start grid. */
    clearAround(x, y) {
      for (let k = traffic.agents.length - 1; k >= 0; k--) {
        const c = traffic.agents[k].car;
        if (Math.hypot(c.x - x, c.y - y) < config.clearGridM) {
          traffic.agents.splice(k, 1);
          traffic.cars.splice(traffic.cars.indexOf(c), 1);
        }
      }
    },

    /**
     * Draw the AI cars in view (camera transform applied).
     * @param {CanvasRenderingContext2D} ctx
     * @param {any[]} rivals @param {number} alpha interpolation
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect
     */
    /** high: draw the cars on raised decks (else the others), see levels.js. */
    draw(ctx, rivals, alpha, rect, high = false) {
      drawList(ctx, traffic.cars, alpha, rect, high);
      drawList(ctx, rivals, alpha, rect, high);
    },

    clear() {
      traffic.clear();
      all.length = 0;
    },
  };
}
