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
 * The player's car in a fixed step: keyboard to controls, physics, walls. Held still on
 * the start line while a race is frozen (engine revving, no movement).
 */
import { stepVehicle, resetVehicle } from './vehicle-physics.js';
import { resolveVehicleCollisions } from '../world/collision.js';

/**
 * @param {ReturnType<import('../core/input.js').createInput>} input
 * @param {ReturnType<import('./vehicle-physics.js').createVehicle>} car
 * @param {number} dt
 * @param {any} grid static obstacles
 * @param {boolean} frozen
 * @returns {number} wall impact strength (m/s), 0 if none (point in collision.js IMPACT)
 */
export function stepPlayer(input, car, dt, grid, frozen, locked = false) {
  const c = car.controls;
  c.throttle = input.action('accelerate') ? 1 : 0;
  c.brake = input.action('brake') ? 1 : 0;
  c.steer = (input.action('right') ? 1 : 0) - (input.action('left') ? 1 : 0);
  c.handbrake = input.action('handbrake');
  if (locked) { // arrested: the car brakes to a stop, the keys do nothing
    c.throttle = 0;
    c.brake = 1;
    c.steer = 0;
    c.handbrake = false;
  }
  if (frozen) {
    resetVehicle(car, car.x, car.y, car.angle);
    return 0;
  }
  stepVehicle(car, dt);
  return resolveVehicleCollisions(car, grid);
}
