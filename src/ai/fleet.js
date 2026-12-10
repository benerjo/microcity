/**
 * Every AI car on the map: civilian traffic and the rivals of the current race. Steps
 * the traffic, resolves the collisions between all cars (player included) and draws
 * the AI cars. The rivals themselves are stepped by the race session.
 */
import { createTraffic } from './traffic.js';
import { createRng } from '../core/rng.js';
import { resolveAllPairs, CAR_IMPACT } from '../world/vehicle-contacts.js';
import { lerpTransform } from '../entities/vehicle-physics.js';
import { drawVehicle } from '../render/sprites.js';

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
  traffic.enabled = trafficOn;
  /** Player, rivals, traffic: rebuilt every step (reused array). */
  const all = [];
  /** Strongest hit the player took from another car this step, and where. */
  const playerHit = { strength: 0, x: 0, y: 0, nx: 0, ny: 0 };
  const pose = { x: 0, y: 0, angle: 0 };

  function gather(player, rivals) {
    all.length = 0;
    if (player) all.push(player);
    for (const c of rivals) all.push(c);
    for (const c of traffic.cars) all.push(c);
    return all;
  }

  return {
    traffic,
    all,
    playerHit,

    /** Every car, for AI decisions (call before stepping the race). */
    gather,

    /**
     * Step the traffic, then collide every pair of cars.
     * @param {number} dt
     * @param {{ player: any, rivals: any[], roads: any[], grid: any }} ctx
     */
    step(dt, { player, rivals, roads, grid }) {
      traffic.update(dt, { roads, grid, player, others: gather(player, rivals) });
      gather(player, rivals);
      playerHit.strength = 0;
      resolveAllPairs(all, (car, strength) => {
        if (car !== player || strength <= playerHit.strength) return;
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
    draw(ctx, rivals, alpha, rect, atlas) {
      for (const list of [traffic.cars, rivals]) {
        for (const car of list) {
          if (car.x < rect.minX - 5 || car.x > rect.maxX + 5 || car.y < rect.minY - 5 || car.y > rect.maxY + 5) continue;
          lerpTransform(car, alpha, pose);
          drawVehicle(ctx, pose, car, atlas, { braking: car.controls.brake > 0 && car.speed > 0.5 });
        }
      }
    },

    clear() {
      traffic.clear();
      all.length = 0;
    },
  };
}
