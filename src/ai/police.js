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
 * Police: patrol cars wander the road graph; with a wanted level they chase the player
 * along A* paths (to the player when seen, to the last known position otherwise), drive
 * straight at the player when close and in sight (ramming, boxing in), and set up
 * roadblocks ahead at 4-5 stars. Sight = distance + line of sight through buildings.
 * Busted: stopped next to a police car for a while. No DOM.
 */
import { createVehicle, stepVehicle, lerpTransform } from '../entities/vehicle-physics.js';
import { resolveVehicleCollisions, boxHitsGrid, segmentBlocked } from '../world/collision.js';
import { buildRoadGraph, findRoute, nearestNode } from '../osm/roadgraph.js';
import { driveTowards, lookahead, reverseOut, advancePath, pathLookPoint, pathSpeed, limitTurns } from './driver.js';
import { laneOffset } from './traffic.js';
import { drawVehicle } from '../render/sprites.js';
import { sameLevel } from '../world/levels.js';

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

/**
 * @param {{ rng: { next: () => number }, side: number, config?: typeof POLICE_CONFIG }} opts
 *   side: +1 right-hand traffic, -1 left-hand (patrols keep their lane)
 */
export function createPolice({ rng, side, config = POLICE_CONFIG }) {
  const agents = [];
  const cars = [];
  /** Patrols follow the one-way rules; a chase ignores them (same node indices). */
  let graph = null, chaseGraph = null, graphRoads = null, rebuildIn = 0;
  const graphFor = (chasing) => (chasing ? chaseGraph : graph);
  let sightIn = 0, bustT = 0, roadblockIn = config.roadblockEveryS;
  const look = { x: 0, y: 0 };
  const pose = { x: 0, y: 0, angle: 0 };
  const state = { seen: false, busted: false, nearestChase: Infinity };
  const start = { from: -1, back: -1 };

  function add(car, agent) {
    car.police = true;
    car.lightHz = config.lightHz * (1 + (rng.next() * 2 - 1) * config.lightHzSpread);
    car.lightPhase = rng.next();
    agent.car = car;
    agents.push(agent);
    cars.push(car);
  }
  function remove(k) {
    const a = agents[k];
    agents.splice(k, 1);
    cars.splice(cars.indexOf(a.car), 1);
  }

  /**
   * Where a path starts: the car is projected on the nearest road segment; the path
   * starts at the end of that segment the car is heading to, and may not turn back to
   * the other end first (no U-turn in narrow streets).
   */
  function startNode(car, graph) {
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    let bestD = 30 * 30;
    start.from = start.back = -1;
    for (let a = 0; a < graph.adj.length; a++) {
      const ax = graph.x[a], ay = graph.y[a];
      if (Math.abs(ax - car.x) > 400 || Math.abs(ay - car.y) > 400) continue;
      for (const e of graph.adj[a]) {
        const dx = graph.x[e.to] - ax, dy = graph.y[e.to] - ay;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((car.x - ax) * dx + (car.y - ay) * dy) / l2));
        const px = ax + dx * t - car.x, py = ay + dy * t - car.y;
        const d = px * px + py * py;
        if (d >= bestD) continue;
        bestD = d;
        const forward = dx * cos + dy * sin >= 0;
        start.from = forward ? e.to : a;
        start.back = forward ? a : e.to;
      }
    }
    if (start.from < 0) start.from = nearestNode(graph, car.x, car.y, 60);
    return start;
  }

  /** A* path from the car to a point, as lane points with speed limits. */
  function plan(agent, tx, ty, chasing) {
    const car = agent.car;
    const g = graphFor(chasing);
    const { from, back } = startNode(car, g);
    const to = nearestNode(g, tx, ty, 120);
    // Never start with a U-turn (narrow streets): only if there is no other way.
    const route = from >= 0 && to >= 0 ? findRoute(g, from, to, back) || findRoute(g, from, to) : null;
    agent.path.length = 0;
    agent.i = 1;
    agent.replan = config.replanS;
    if (!route) return false;
    agent.path.push({ x: car.x, y: car.y, v: 0 });
    const nodes = route.nodes, last = nodes.length - 1;
    for (let k = 0; k <= last; k++) {
      const n = nodes[k];
      const e = route.edges[Math.min(k, route.edges.length - 1)];
      // Patrols keep their lane (offset along the edge leaving this node); a chase takes
      // the middle of the road.
      const off = !chasing && e ? laneOffset(e.road) * side : 0;
      // A one-node route (already at the target) has no edge: no lane offset.
      const a = k < last ? n : nodes[Math.max(0, k - 1)], b = k < last ? nodes[k + 1] : n;
      const dx = graph.x[b] - graph.x[a], dy = graph.y[b] - graph.y[a], l = Math.hypot(dx, dy) || 1;
      agent.path.push({ x: graph.x[n] - (dy / l) * off, y: graph.y[n] + (dx / l) * off, v: 0 });
    }
    if (chasing) agent.path.push({ x: tx, y: ty, v: 0 });
    limitTurns(agent.path, chasing ? config.chaseSpeed : config.patrolSpeed, chasing ? config.chaseAccel : config.patrolAccel);
    return true;
  }

  function randomTarget(agent, px, py) {
    for (let n = 0; n < 20; n++) {
      const k = Math.floor(rng.next() * graph.x.length);
      const d = Math.hypot(graph.x[k] - px, graph.y[k] - py);
      if (d < 400 && graph.adj[k].length && plan(agent, graph.x[k], graph.y[k], false)) return;
    }
  }

  function trySpawn(px, py, grid, chasing) {
    const k = Math.floor(rng.next() * graph.x.length);
    const e = graph.adj[k] && graph.adj[k][0];
    if (!e) return;
    const x = graph.x[k], y = graph.y[k];
    const d = Math.hypot(x - px, y - py);
    if (d < config.spawnMinM || d > config.spawnMaxM) return;
    const angle = Math.atan2(graph.y[e.to] - y, graph.x[e.to] - x);
    const car = createVehicle('police', x, y, angle);
    if (boxHitsGrid(grid, x, y, angle, car.halfLength + 0.3, car.halfWidth + 0.3)) return;
    for (const c of cars) if (Math.hypot(c.x - x, c.y - y) < 20) return;
    const agent = { car: null, mode: chasing ? 'chase' : 'patrol', path: [], i: 1, replan: 0, sees: false, stuck: 0, reverse: 0, stuckCount: 0 };
    add(car, agent);
    if (!chasing) randomTarget(agent, px, py);
  }

  function placeRoadblock(player, grid) {
    const v = Math.hypot(player.vx, player.vy);
    if (v < 8) return;
    const start = nearestNode(graph, player.x, player.y, 40);
    if (start < 0) return;
    const ahead = nodeAhead(chaseGraph, start, player.vx / v, player.vy / v, config.roadblockAheadM);
    if (!ahead) return;
    const x = graph.x[ahead.node], y = graph.y[ahead.node];
    const half = Math.max(2, (ahead.road.width || 7) / 4);
    for (const s of [-1, 1]) {
      const cx = x - ahead.dy * half * s, cy = y + ahead.dx * half * s;
      const angle = Math.atan2(ahead.dy, ahead.dx) + (Math.PI / 2) * s * 0.8;
      const car = createVehicle('police', cx, cy, angle);
      if (boxHitsGrid(grid, cx, cy, angle, car.halfLength, car.halfWidth)) continue;
      add(car, { car: null, mode: 'block', path: [], i: 0, replan: 0, sees: false, stuck: 0, reverse: 0, stuckCount: 0 });
    }
  }

  function drive(agent, dt, player, wanted, others) {
    const car = agent.car;
    const c = car.controls;
    if (agent.mode === 'block') {
      c.throttle = 0; c.brake = 1; c.steer = 0; c.handbrake = true;
      return;
    }
    if (agent.reverse > 0) {
      agent.reverse -= dt;
      reverseOut(car, -Math.sign(c.steer || 1));
      return;
    }
    const chasing = agent.mode === 'chase';
    const d = Math.hypot(player.x - car.x, player.y - car.y);
    if (chasing && agent.sees && d < config.directM) {
      // Close and in sight: straight at the player (ram), matching speed when alongside.
      const tx = player.x + player.vx * config.ramLeadS, ty = player.y + player.vy * config.ramLeadS;
      const ps = Math.abs(player.speed);
      driveTowards(car, tx, ty, d < 12 ? ps + 3 : Math.max(ps + 8, 14));
      agent.replan = 0;
    } else {
      agent.replan -= dt;
      const tx = wanted.unseen < 1 ? player.x : wanted.lastX;
      const ty = wanted.unseen < 1 ? player.y : wanted.lastY;
      if (chasing && agent.replan <= 0) plan(agent, tx, ty, true);
      if (!agent.path.length || agent.i >= agent.path.length - 1) {
        if (chasing) plan(agent, tx, ty, true); else randomTarget(agent, player.x, player.y);
      }
      if (agent.path.length < 2) { driveTowards(car, car.x, car.y, 0); return; }
      agent.i = advancePath(agent.path, agent.i, car.x, car.y);
      pathLookPoint(agent.path, agent.i, car.x, car.y, lookahead(car.speed), look);
      let speed = pathSpeed(agent.path, agent.i, car.x, car.y, config.planBrake);
      if (!chasing) speed = Math.min(speed, followGap(car, others));
      driveTowards(car, look.x, look.y, speed);
    }
    agent.stuck = Math.abs(car.speed) < 1 && c.throttle > 0 ? agent.stuck + dt : 0;
    if (agent.stuck > config.stuckS) { agent.stuck = 0; agent.reverse = config.reverseS; agent.stuckCount++; }
    else if (Math.abs(car.speed) > 6) agent.stuckCount = 0;
  }

  /** Patrol car following: slow down behind a car in front. */
  function followGap(car, others) {
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    let v = Infinity;
    for (const o of others) {
      if (o === car || !sameLevel(o, car)) continue;
      const dx = o.x - car.x, dy = o.y - car.y;
      const f = dx * cos + dy * sin;
      if (f <= 0 || f > 25 || Math.abs(-dx * sin + dy * cos) > 2.4) continue;
      v = Math.min(v, Math.max(0, (f - 7) / 1.1));
    }
    return v;
  }

  return {
    cars,
    agents,
    state,

    /**
     * @param {number} dt
     * @param {{ roads: any[], grid: any, player: any, wanted: ReturnType<import('../gameplay/wanted.js').createWanted>,
     *   enabled: boolean, others: any[], canBust?: boolean }} ctx enabled: false in
     *   closed-road races; canBust: false during a grace time (just after a race finish)
     * @returns {{ seen: boolean, busted: boolean, nearestChase: number }}
     */
    step(dt, { roads, grid, player, wanted, enabled, others, canBust = true }) {
      state.busted = false;
      if (!player) { this.clear(); return state; }
      rebuildIn -= dt;
      if (roads !== graphRoads && (rebuildIn <= 0 || !graph)) {
        graph = buildRoadGraph(roads);
        chaseGraph = buildRoadGraph(roads, undefined, { undirected: true });
        graphRoads = roads;
        rebuildIn = config.rebuildS;
      }
      if (!graph || !graph.x.length) return state;
      const stars = wanted.stars;
      const target = enabled ? config.counts[stars] : 0;

      // Sight.
      sightIn -= dt;
      if (sightIn <= 0) {
        sightIn = config.sightEveryS;
        state.seen = false;
        for (const a of agents) {
          const c = a.car;
          const d = Math.hypot(player.x - c.x, player.y - c.y);
          a.sees = d < config.sightM && !segmentBlocked(grid, c.x, c.y, player.x, player.y);
          if (a.sees) state.seen = true;
        }
      }

      // Spawn, despawn, modes.
      let mobile = 0;
      for (const a of agents) if (a.mode !== 'block') mobile++;
      for (let n = 0; mobile + n < target && n < 4; n++) trySpawn(player.x, player.y, grid, stars > 0);
      let extra = mobile - target;
      state.nearestChase = Infinity;
      for (let k = agents.length - 1; k >= 0; k--) {
        const a = agents[k];
        const d = Math.hypot(player.x - a.car.x, player.y - a.car.y);
        const block = a.mode === 'block';
        if (d > config.despawnM || (block && (stars < config.roadblockStars || d > config.roadblockClearM) && d > config.hiddenM)
          || (!block && extra > 0 && d > config.hiddenM && !a.sees) || (!enabled && d > 40)
          || (a.stuckCount >= config.stuckRespawn && d > config.hiddenM && !a.sees)) {
          if (!block && extra > 0) extra--;
          remove(k);
          continue;
        }
        if (!block) a.mode = stars > 0 ? 'chase' : 'patrol';
        if (stars > 0 && a.mode !== 'patrol') state.nearestChase = Math.min(state.nearestChase, d);
      }
      if (enabled && stars >= config.roadblockStars) {
        roadblockIn -= dt;
        if (roadblockIn <= 0) { roadblockIn = config.roadblockEveryS; placeRoadblock(player, grid); }
      }

      for (const a of agents) {
        drive(a, dt, player, wanted, others);
        stepVehicle(a.car, dt);
        resolveVehicleCollisions(a.car, grid);
        a.car.siren = stars > 0;
      }

      // Busted: stopped next to a police car.
      let near = false;
      for (const c of cars) if (sameLevel(c, player) && Math.hypot(c.x - player.x, c.y - player.y) < config.bustM) { near = true; break; }
      if (canBust && stars > 0 && near && Math.abs(player.speed) < config.bustSpeed) bustT += dt;
      else bustT = Math.max(0, bustT - dt);
      if (bustT >= config.bustS) { bustT = 0; state.busted = true; }
      return state;
    },

    /** Seconds held still next to the police (busted at bustS). */
    get bustProgress() {
      return bustT / config.bustS;
    },

    /** Police cars leave (after busted or escaped): keep them only out of the way. */
    standDown() {
      for (let k = agents.length - 1; k >= 0; k--) if (agents[k].mode === 'block') remove(k);
      for (const a of agents) { a.mode = 'patrol'; a.path.length = 0; }
    },

    /** Draw the police cars in view with their light bars. */
    draw(ctx, alpha, rect, now, high = false) {
      for (const car of cars) {
        if ((car.level > 0) !== high) continue;
        if (car.x < rect.minX - 5 || car.x > rect.maxX + 5 || car.y < rect.minY - 5 || car.y > rect.maxY + 5) continue;
        lerpTransform(car, alpha, pose);
        drawVehicle(ctx, pose, car, { braking: car.controls.brake > 0 && car.speed > 0.5 });
        if (car.siren) drawLights(ctx, pose, (now * car.lightHz + car.lightPhase) % 1 < 0.5);
      }
    },

    clear() {
      agents.length = 0;
      cars.length = 0;
      bustT = 0;
    },
  };
}

/** Flashing red / blue glow on the roof. */
/** Light bar glow: red when `on`, else blue. */
function drawLights(ctx, pose, on) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.globalCompositeOperation = 'lighter';
  for (const [y, color, lit] of [[-0.45, '255, 40, 40', on], [0.45, '50, 90, 255', !on]]) {
    if (!lit) continue;
    const g = ctx.createRadialGradient(-0.2, y, 0, -0.2, y, 3);
    g.addColorStop(0, `rgba(${color}, 0.85)`);
    g.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-3.2, y - 3, 6, 6);
  }
  ctx.restore();
}
