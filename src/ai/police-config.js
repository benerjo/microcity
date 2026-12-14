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
/** Police tuning and route helpers (police.js). Pure, no DOM. */

export const POLICE_CONFIG = {
  /** Light bar: red / blue cycles per second, each car off by up to this share (and
   * started at a random point of its cycle), so several cars never flash in step. */
  lightHz: 3,
  lightHzSpread: 0.12,
  /** Police cars around the player by stars (0-5). */
  counts: [2, 3, 4, 5, 6, 7],
  spawnMinM: 150,
  spawnMaxM: 320,
  despawnM: 480,
  /** Out of sight beyond this: extra cars despawn (m). */
  hiddenM: 120,
  /** Sight: distance (m), checked this often (s). */
  sightM: 90,
  sightEveryS: 0.2,
  patrolSpeed: 11,
  patrolAccel: 3.5,
  chaseSpeed: 34,
  chaseAccel: 8,
  planBrake: 8,
  /** Close and in sight: drive straight at the player, aiming this far ahead (s). */
  directM: 45,
  ramLeadS: 0.5,
  /** Close pursuit aims at the player's rear quarter with a limited speed advantage. */
  contactM: 12,
  pushAdvantageMS: 2.5,
  pushSideM: 0.9,
  pushBehindM: 1.6,
  chaseAdvantageMS: 8,
  chaseMinMS: 14,
  replanS: 1,
  /** Busted: player slower than bustSpeed within bustM of a police car for bustS. */
  bustM: 7,
  bustSpeed: 1.5,
  bustS: 2.5,
  /** Roadblocks: from this many stars, every everyS, this far ahead of a moving player. */
  roadblockStars: 4,
  roadblockEveryS: 20,
  roadblockAheadM: 160,
  roadblockClearM: 260,
  stuckS: 1.2,
  /** Stuck this many times in a row out of sight: removed (a new car spawns elsewhere). */
  stuckRespawn: 3,
  reverseS: 1.2,
  rebuildS: 2,
};

/**
 * Aim for a rear quarter and continue pushing at a controlled speed. Stop close to an
 * already-stationary player so the normal arrest can proceed.
 * @param {any} car @param {any} player @param {number} distance
 * @param {{x:number,y:number,speed:number}} out @param {typeof POLICE_CONFIG} [config]
 */
export function policePursuitTarget(car, player, distance, out, config = POLICE_CONFIG) {
  const fx = Math.cos(player.angle), fy = Math.sin(player.angle);
  const side = (car.x - player.x) * -fy + (car.y - player.y) * fx;
  const sign = side === 0 ? (car.lightPhase < 0.5 ? -1 : 1) : Math.sign(side);
  out.x = player.x + player.vx * config.ramLeadS - fx * config.pushBehindM - fy * sign * config.pushSideM;
  out.y = player.y + player.vy * config.ramLeadS - fy * config.pushBehindM + fx * sign * config.pushSideM;
  const speed = Math.abs(player.speed);
  out.speed = speed < config.bustSpeed && distance < config.bustM
    ? 0
    : Math.min(config.chaseSpeed, distance < config.contactM
      ? speed + config.pushAdvantageMS
      : Math.max(speed + config.chaseAdvantageMS, config.chaseMinMS));
  return out;
}

/**
 * Node reached by driving from `start` along the edges most aligned with (dirX, dirY)
 * for at least `distM` meters, with the direction of the last edge.
 * @returns {{ node: number, dx: number, dy: number, road: any } | null}
 */
export function nodeAhead(graph, start, dirX, dirY, distM) {
  let at = start, from = -1, along = 0, last = null;
  for (let n = 0; n < 200 && along < distM; n++) {
    let best = null, bestDot = -0.3;
    for (const e of graph.adj[at]) {
      if (e.to === from) continue;
      const dx = graph.x[e.to] - graph.x[at], dy = graph.y[e.to] - graph.y[at];
      const l = Math.hypot(dx, dy) || 1;
      const dot = (dx * dirX + dy * dirY) / l;
      if (dot > bestDot) { bestDot = dot; best = e; }
    }
    if (!best) return null;
    const dx = graph.x[best.to] - graph.x[at], dy = graph.y[best.to] - graph.y[at];
    const l = Math.hypot(dx, dy) || 1;
    dirX = dx / l; dirY = dy / l;
    along += l;
    from = at;
    at = best.to;
    last = { node: at, dx: dirX, dy: dirY, road: best.road };
  }
  return along >= distM ? last : null;
}
