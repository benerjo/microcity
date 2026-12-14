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
 * Pedestrians: walk the footways and the sidewalks of streets, cross streets at
 * junctions (waiting for a gap in the traffic), run away from fast cars nearby, and are
 * knocked down when a car hits them. Spawn / despawn out of sight around the player.
 * Spectators of a closed-road race stand still at given spots. No DOM.
 *
 * Paths are lane points like traffic (ai/traffic.js): a sidewalk point is the street's
 * center line shifted by half its width + 1 m to the pedestrian's side (relative to its
 * walking direction, fixed per pedestrian); footways are walked in the middle. At a
 * junction of streets a sidewalk stops at the block corner (set back from the node by
 * the widest street there), so going from one corner to the next is a street crossing
 * (a gap longer than crossingM).
 */
import { buildRoadGraph, walkable } from '../osm/roadgraph.js';
import { boxHitsGrid } from '../world/collision.js';
import { roadLevel, sameLevel } from '../world/levels.js';

export const PEDESTRIAN_CONFIG = {
  maxPeds: 36,
  spawnMinM: 60,
  spawnMaxM: 160,
  despawnM: 220,
  spawnTries: 8,
  rebuildS: 2,
  /** Walking speed range (m/s), running when fleeing. */
  walkMin: 1.1,
  walkMax: 1.6,
  runSpeed: 4.6,
  /** Sidewalk center: this far outside the carriageway edge (m). */
  sidewalkM: 1,
  /** A gap longer than this between two ways is a street crossing (m). */
  crossingM: 3,
  /** Crossing: wait while a car faster than gapSpeed would reach the crossing within gapS. */
  gapS: 2.5,
  gapSpeed: 2,
  maxWaitS: 8,
  /** Flee from cars faster than fleeSpeed within fleeM (heading roughly at them). */
  fleeSpeed: 8,
  fleeM: 14,
  fleeS: 2,
  /** Horn reactions are limited to this distance and duration. */
  hornM: 30,
  hornS: 2,
  /** Replan a walk after it has been blocked for this long. */
  waterBlockedS: 2,
  /** Knocked down by cars faster than hitSpeed (m/s); slides, lies down for downS. */
  hitSpeed: 1.5,
  knockback: 1.25,
  downS: 4,
  slideDecel: 7,
  radius: 0.3,
  shirts: ['#c84a3c', '#3c6fc8', '#e0b030', '#4a9a5a', '#e8e8e8', '#7a4ab0', '#303035', '#e07aa0'],
  hair: ['#2a1c12', '#5a3a20', '#141414', '#b08a50', '#8a8a8a'],
};

/**
 * @param {{ rng: { next: () => number, range: (a: number, b: number) => number },
 *   config?: typeof PEDESTRIAN_CONFIG }} opts
 */
export function createPedestrians({ rng, config = PEDESTRIAN_CONFIG }) {
  /** @type {any[]} */
  const peds = [];
  const spectators = [];
  let graph = null;
  let graphRoads = null;
  let rebuildIn = 0;
  /** Per walk graph node: how far sidewalks stop before it (block corner), meters. */
  let setback = null;
  const events = [];
  const pick = (list) => list[Math.floor(rng.next() * list.length)];

  function makePed(x, y, angle, state) {
    return {
      x, y, prevX: x, prevY: y, angle, vx: 0, vy: 0, speed: 0, yawRate: 0,
      halfLength: config.radius, halfWidth: config.radius,
      state, t: 0, phase: rng.next() * 6, walk: rng.range(config.walkMin, config.walkMax),
      path: [], i: 0, side: rng.next() < 0.5 ? 1 : -1, onRoad: false,
      shirt: pick(config.shirts), hair: pick(config.hair), pedestrian: true,
    };
  }

  /** Sidewalk set-back at junctions where several streets meet. */
  function computeSetbacks() {
    setback = new Float32Array(graph.x.length);
    for (let n = 0; n < graph.adj.length; n++) {
      const edges = graph.adj[n];
      if (edges.length < 3) continue;
      let w = 0;
      for (const e of edges) if (e.road.drivable) w = Math.max(w, (e.road.width || 7) / 2 + config.sidewalkM + 0.5);
      setback[n] = w;
    }
  }

  /** Lane point of edge a -> b at its start (atStart) or end, on the ped's side. */
  function edgePoint(ped, a, b, road, atStart) {
    const ax = graph.x[a], ay = graph.y[a], bx = graph.x[b], by = graph.y[b];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const dx = (bx - ax) / l, dy = (by - ay) / l;
    const off = road.drivable ? ped.side * ((road.width || 7) / 2 + config.sidewalkM) : 0;
    const back = Math.min(setback[atStart ? a : b], l * 0.45) * (atStart ? 1 : -1);
    const x = (atStart ? ax : bx) + dx * back, y = (atStart ? ay : by) + dy * back;
    return { x: x - dy * off, y: y + dx * off, node: b, from: a, dx, dy, cross: false };
  }

  function pushEdge(ped, a, b, road) {
    const start = edgePoint(ped, a, b, road, true);
    const last = ped.path[ped.path.length - 1];
    if (last) start.cross = Math.hypot(start.x - last.x, start.y - last.y) > config.crossingM;
    if (!last || Math.hypot(start.x - last.x, start.y - last.y) > 0.3) ped.path.push(start);
    ped.path.push(edgePoint(ped, a, b, road, false));
  }

  function extend(ped) {
    while (ped.path.length - ped.i < 4) {
      const tail = ped.path[ped.path.length - 1];
      const edges = graph.adj[tail.node];
      if (!edges || !edges.length) return false;
      const options = edges.filter((e) => e.to !== tail.from);
      const e = options.length ? pick(options) : edges[0];
      pushEdge(ped, tail.node, e.to, e.road);
    }
    if (ped.i > 4) { ped.path.splice(0, ped.i - 2); ped.i = 2; }
    return true;
  }

  /** Start walking from the walk graph node nearest to the pedestrian (after fleeing). */
  function repath(ped) {
    let best = -1, bd = 40 * 40;
    for (let k = 0; k < graph.x.length; k++) {
      const dx = graph.x[k] - ped.x, dy = graph.y[k] - ped.y;
      const d = dx * dx + dy * dy;
      if (d < bd && graph.adj[k].length) { bd = d; best = k; }
    }
    ped.path.length = 0;
    ped.i = 0;
    if (best < 0) return false;
    const e = pick(graph.adj[best]);
    pushEdge(ped, best, e.to, e.road);
    return extend(ped);
  }

  function trySpawn(px, py, grid, water) {
    const a = Math.floor(rng.next() * graph.x.length);
    const edges = graph.adj[a];
    if (!edges || !edges.length) return;
    const d = Math.hypot(graph.x[a] - px, graph.y[a] - py);
    if (d < config.spawnMinM || d > config.spawnMaxM) return;
    const e = pick(edges);
    const ped = makePed(0, 0, 0, 'walk');
    pushEdge(ped, a, e.to, e.road);
    const p0 = ped.path[0], p1 = ped.path[1];
    const t = rng.next();
    ped.x = ped.prevX = p0.x + (p1.x - p0.x) * t;
    ped.y = ped.prevY = p0.y + (p1.y - p0.y) * t;
    ped.angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    ped.level = roadLevel(e.road);
    ped.i = 1;
    if (Math.hypot(ped.x - px, ped.y - py) < config.spawnMinM) return;
    if (boxHitsGrid(grid, ped.x, ped.y, 0, config.radius, config.radius)) return;
    if (water?.contains(ped.x, ped.y, true, ped.level, e.road)) return;
    if (!extend(ped)) return;
    peds.push(ped);
  }

  /** Is a car about to drive through the segment a -> b (crossing)? */
  function trafficComing(ped, ax, ay, bx, by, cars) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    for (const c of cars) {
      if (Math.abs(c.speed) < config.gapSpeed || !sameLevel(c, ped)) continue;
      const dx = mx - c.x, dy = my - c.y;
      const d = Math.hypot(dx, dy);
      if (d > Math.abs(c.speed) * config.gapS + 8) continue;
      if (c.vx * dx + c.vy * dy > 0 || d < 6) return true;
    }
    return false;
  }

  /** Move by (dx, dy) unless that walks into a wall. */
  function moveBy(ped, dx, dy, grid, water) {
    const nx = ped.x + dx, ny = ped.y + dy;
    if (!water?.contains(nx, ny, true, ped.level || 0, ped.levelRoad) && !boxHitsGrid(grid, nx, ny, 0, config.radius * 0.8, config.radius * 0.8)) { ped.x = nx; ped.y = ny; return true; }
    return false;
  }

  function stepWalk(ped, dt, cars, grid, water) {
    const p = ped.path;
    if (ped.i >= p.length) return;
    let target = p[ped.i];
    if (Math.hypot(target.x - ped.x, target.y - ped.y) < 0.4) {
      ped.i++;
      extend(ped);
      if (ped.i >= p.length) return;
      target = p[ped.i];
    }
    ped.onRoad = target.cross;
    if (target.cross && ped.state === 'walk' && !ped.crossing) {
      const prev = p[ped.i - 1] || target;
      if (ped.t < config.maxWaitS && trafficComing(ped, prev.x, prev.y, target.x, target.y, cars)) {
        ped.t += dt; // waiting at the kerb
        ped.speed = 0;
        ped.onRoad = false;
        return;
      }
      ped.crossing = true;
      ped.t = 0;
    }
    if (!target.cross) ped.crossing = false;
    const dx = target.x - ped.x, dy = target.y - ped.y;
    const d = Math.hypot(dx, dy) || 1;
    const v = ped.crossing ? ped.walk * 1.3 : ped.walk;
    const step = Math.min(d, v * dt);
    if (!moveBy(ped, (dx / d) * step, (dy / d) * step, grid, water)) {
      ped.blocked = (ped.blocked || 0) + dt;
      ped.speed = 0;
      if (ped.blocked >= config.waterBlockedS) {
        ped.blocked = 0;
        if (!repath(ped)) ped.gone = true;
      }
      return;
    }
    ped.blocked = 0;
    ped.angle = Math.atan2(dy, dx);
    ped.speed = v;
    ped.vx = (dx / d) * v;
    ped.vy = (dy / d) * v;
  }

  /** A fast car heading at the pedestrian nearby, or null. */
  function threat(ped, cars) {
    for (const c of cars) {
      if (Math.abs(c.speed) < config.fleeSpeed || !sameLevel(c, ped)) continue;
      const dx = ped.x - c.x, dy = ped.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d > config.fleeM) continue;
      if ((c.vx * dx + c.vy * dy) / (d * Math.hypot(c.vx, c.vy)) > 0.5) return c;
    }
    return null;
  }

  /** Car overlapping the pedestrian (in the car's frame), or null. */
  function hitBy(ped, cars) {
    for (const c of cars) {
      if (c.pedestrian || !sameLevel(c, ped)) continue;
      const dx = ped.x - c.x, dy = ped.y - c.y;
      const r = c.halfLength + config.radius;
      if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
      const cos = Math.cos(c.angle), sin = Math.sin(c.angle);
      const f = dx * cos + dy * sin, s = -dx * sin + dy * cos;
      if (Math.abs(f) < c.halfLength + config.radius && Math.abs(s) < c.halfWidth + config.radius) return c;
    }
    return null;
  }

  function stepPed(ped, dt, cars, grid, water) {
    ped.prevX = ped.x;
    ped.prevY = ped.y;
    ped.phase += dt * (ped.speed * 5 + (ped.state === 'watch' ? 6 : 0));
    const car = ped.state === 'down' ? null : hitBy(ped, cars);
    if (car) {
      const v = Math.hypot(car.vx, car.vy);
      if (v > config.hitSpeed) {
        ped.state = 'down';
        ped.t = 0;
        ped.vx = car.vx * config.knockback;
        ped.vy = car.vy * config.knockback;
        ped.yawRate = (rng.next() - 0.5) * 12;
        ped.onRoad = false;
        car.vx *= 0.96;
        car.vy *= 0.96;
        events.push({ ped, car, speed: v });
        return;
      }
      // Slow car: push the pedestrian aside.
      const dx = ped.x - car.x, dy = ped.y - car.y, d = Math.hypot(dx, dy) || 1;
      moveBy(ped, (dx / d) * 0.1, (dy / d) * 0.1, grid, water);
    }
    if (ped.state === 'down') {
      ped.t += dt;
      const v = Math.hypot(ped.vx, ped.vy);
      const nv = Math.max(0, v - config.slideDecel * dt);
      if (v > 0) { ped.vx *= nv / v; ped.vy *= nv / v; }
      if (!moveBy(ped, ped.vx * dt, ped.vy * dt, grid, water)) { ped.vx = ped.vy = 0; }
      ped.angle += ped.yawRate * dt;
      ped.yawRate *= Math.exp(-3 * dt);
      ped.speed = 0;
      if (ped.t > config.downS) { ped.state = 'flee'; ped.t = config.fleeS; ped.fleeX = Math.cos(ped.angle); ped.fleeY = Math.sin(ped.angle); }
      return;
    }
    if (ped.state === 'watch') { ped.speed = 0; return; }
    const c = threat(ped, cars);
    if (c && ped.state !== 'flee') {
      // Run sideways, away from the car's path.
      const vl = Math.hypot(c.vx, c.vy) || 1;
      const nx = -c.vy / vl, ny = c.vx / vl;
      const sgn = (ped.x - c.x) * nx + (ped.y - c.y) * ny >= 0 ? 1 : -1;
      ped.state = 'flee';
      ped.t = config.fleeS;
      ped.fleeX = nx * sgn;
      ped.fleeY = ny * sgn;
    }
    if (ped.state === 'flee') {
      ped.t -= dt;
      ped.speed = config.runSpeed;
      ped.angle = Math.atan2(ped.fleeY, ped.fleeX);
      ped.vx = ped.fleeX * config.runSpeed;
      ped.vy = ped.fleeY * config.runSpeed;
      if (!moveBy(ped, ped.vx * dt, ped.vy * dt, grid, water)) {
        const fx = ped.fleeX; // blocked by a wall: turn 90°
        ped.fleeX = -ped.fleeY;
        ped.fleeY = fx;
      }
      ped.onRoad = true; // off the sidewalk graph: cars must watch out
      if (ped.t <= 0) { ped.state = 'walk'; ped.t = 0; ped.crossing = false; repath(ped); }
      return;
    }
    stepWalk(ped, dt, cars, grid, water);
  }

  return {
    peds,
    spectators,

    /** Make nearby walking pedestrians run away from a horn.
     * @param {{ x: number, y: number, angle: number, level?: number }} car */
    honk(car) {
      for (const ped of peds) {
        if (ped.state === 'down' || ped.state === 'watch' || !sameLevel(car, ped)) continue;
        const dx = ped.x - car.x, dy = ped.y - car.y;
        const d = Math.hypot(dx, dy);
        if (d > config.hornM) continue;
        ped.state = 'flee';
        ped.t = config.hornS;
        ped.fleeX = d > 0.01 ? dx / d : Math.cos(car.angle);
        ped.fleeY = d > 0.01 ? dy / d : Math.sin(car.angle);
      }
    },

    /**
     * @param {number} dt
     * @param {{ roads: any[], grid: any, player: { x: number, y: number } | null, cars: any[],
     *   ambient: boolean, water?: ReturnType<import('../world/water.js').createWaterMap> }} ctx
     *   ambient: walking pedestrians wanted (not in a closed race)
     * @returns {{ ped: any, car: any, speed: number }[]} hits this step (reused array)
     */
    step(dt, { roads, grid, player, cars, ambient = true, water = null }) {
      events.length = 0;
      if (!player) { peds.length = 0; return events; }
      rebuildIn -= dt;
      if (roads !== graphRoads && (rebuildIn <= 0 || !graph)) {
        graph = buildRoadGraph(roads, undefined, { accept: walkable, undirected: true });
        graphRoads = roads;
        rebuildIn = config.rebuildS;
        computeSetbacks();
        for (const ped of peds) if (ped.state === 'walk' && !repath(ped)) ped.gone = true;
      }
      if (!graph) return events;
      if (ambient && graph.x.length) {
        for (let n = 0; peds.length < config.maxPeds && n < config.spawnTries; n++) trySpawn(player.x, player.y, grid, water);
      }
      for (let k = peds.length - 1; k >= 0; k--) {
        const ped = peds[k];
        const far = Math.hypot(ped.x - player.x, ped.y - player.y);
        if (ped.gone || water?.contains(ped.x, ped.y, true, ped.level || 0, ped.levelRoad) || far > config.despawnM || (!ambient && far > 60)) { peds.splice(k, 1); continue; }
        stepPed(ped, dt, cars, grid, water);
      }
      for (let k = spectators.length - 1; k >= 0; k--) {
        const ped = spectators[k];
        if (water?.contains(ped.x, ped.y, true, ped.level || 0, ped.levelRoad)) spectators.splice(k, 1);
        else stepPed(ped, dt, cars, grid, water);
      }
      return events;
    },

    /**
     * Spectators standing at spots, facing a direction (closed-road race); [] removes them.
     * @param {{ x: number, y: number, angle: number }[]} spots
     */
    setSpectators(spots) {
      spectators.length = 0;
      for (const s of spots) spectators.push(makePed(s.x, s.y, s.angle, 'watch'));
    },

    /** Pedestrians on the carriageway (crossing, fleeing): obstacles for AI drivers. */
    onRoad(out) {
      out.length = 0;
      for (const ped of peds) if (ped.onRoad && ped.state !== 'down') out.push(ped);
      return out;
    },

    clear() {
      peds.length = 0;
      spectators.length = 0;
    },
  };
}
