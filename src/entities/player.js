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
export function stepPlayer(input, car, dt, grid, frozen) {
  const c = car.controls;
  c.throttle = input.action('accelerate') ? 1 : 0;
  c.brake = input.action('brake') ? 1 : 0;
  c.steer = (input.action('right') ? 1 : 0) - (input.action('left') ? 1 : 0);
  c.handbrake = input.action('handbrake');
  if (frozen) {
    resetVehicle(car, car.x, car.y, car.angle);
    return 0;
  }
  stepVehicle(car, dt);
  return resolveVehicleCollisions(car, grid);
}
