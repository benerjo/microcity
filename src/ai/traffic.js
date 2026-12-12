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
 * Civilian traffic: AI cars wandering the road graph around the player. They drive in
 * their lane on the correct side of the road (left in Cyprus), respect one-way streets,
 * slow down for turns, keep their distance to the car in front, and spawn / despawn
 * out of sight in a ring around the player. Physics and walls as for any car.
 *
 * A car follows a short path of lane points (both ends of each road edge, shifted to
 * its lane), extended edge by edge with a random choice at junctions (mostly straight
 * on, never a U-turn unless at a dead end). The path refers to OSM node ids, so the
 * road graph can be rebuilt when chunks load and unload. Buses and trucks (heavy) spawn
 * on main roads only, keep to them at junctions and wear a livery or a body. No DOM.
 */
import { createVehicle, stepVehicle } from '../entities/vehicle-physics.js';
import { resolveVehicleCollisions, boxHitsGrid } from '../world/collision.js';
import { buildRoadGraph, routable } from '../osm/roadgraph.js';
import { driveTowards, lookahead, reverseOut } from './driver.js';
import { sameLevel } from '../world/levels.js';

export const TRAFFIC_CONFIG = {
  maxCars: 14,
  /** Spawn ring around the player (meters): out of sight, but not too far. */
  spawnMinM: 90,
  spawnMaxM: 240,
  despawnM: 320,
  /** Spawn attempts per step while below maxCars. */
  spawnTries: 6,
  /** Road graph rebuilt at most this often when the loaded roads change (seconds). */
  rebuildS: 2,
  /** Cruise speed per road class (m/s); classes missing here get no traffic. */
  cruise: {
    motorway: 27, motorway_link: 16, trunk: 24, trunk_link: 14, primary: 18, primary_link: 12,
    secondary: 16, secondary_link: 11, tertiary: 14, tertiary_link: 10,
    unclassified: 11, residential: 10, road: 10,
  },
  /** Lane center: this fraction of the road width off the middle (two-way roads). */
  laneFraction: 0.25,
  maxLaneOffsetM: 2,
  /** Speed through a turn: lateral acceleration (m/s²) and cut distance (m). */
  turnAccel: 3.5,
  turnCutM: 6,
  minTurnSpeed: 3.5,
  /** Comfortable braking for planning (m/s²). */
  planBrake: 4,
  /** Car following: clear gap kept when stopped (meters, bumper to bumper), time gap (s). */
  stopClearM: 2.2,
  timeGapS: 1.1,
  followRangeM: 30,
  laneHalfM: 1.8,
  /** Junctions: start yielding this far from the center (m), stop this far before it,
   * to any car closer to the center within yieldRadiusM that is not driving away. */
  junctionLookM: 22,
  junctionStopM: 9,
  yieldRadiusM: 16,
  /** Stuck (blocked) this long out of sight: despawn (seconds). */
  stuckDespawnS: 4.5,
  /** Blocked this long in sight (gridlock with the player): back up for backUpS. */
  backUpAfterS: 5,
  backUpS: 1.5,
  hiddenM: 70,
  /** Path points kept ahead of the car. */
  pathAhead: 6,
  /** Vehicle types and weights. */
  types: [['compact', 0.32], ['sedan', 0.22], ['taxi', 0.1], ['van', 0.1], ['micro', 0.08], ['pickup', 0.08], ['suv', 0.06], ['estate', 0.04]],
  colors: ['', 'white', 'black', 'grey', 'blue', 'green'],
  /** Heavy vehicles: share of the spawns on heavy roads, at most maxHeavy at once. */
  heavyShare: 0.16,
  maxHeavy: 3,
  heavyTypes: [['bus', 0.45], ['truck', 0.55]],
  heavyRoads: ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'],
  /** At junctions a heavy vehicle takes a smaller road with this weight factor. */
  heavySideRoad: 0.04,
  /** Looks (render/heavy-sprites.js): bus liveries, truck bodies, cab and box colours. */
  busLiveries: ['town', 'town', 'coast', 'coast', 'intercity', 'village'],
  truckKinds: ['box', 'box', 'tanker', 'tipper', 'flatbed'],
  truckCabs: ['#e9e9e4', '#c8402f', '#2f6fd2', '#e0a92a', '#2f7d4f', '#8b9098'],
  truckBoxes: ['#f1f0ea', '#dcd6c8', '#e9e9e4', '#c9d7e2'],
  /** Regions driving on the left. */
  leftHand: ['cyprus'],
};

/**
 * Lane offset of a road (meters off the center line, towards the driving side).
 * @param {{ width: number, oneway: number }} road
 */
export function laneOffset(road, config = TRAFFIC_CONFIG) {
  if (road.oneway) return 0;
  return Math.min(config.maxLaneOffsetM, (road.width || 7) * config.laneFraction);
}

/**
 * Speed (m/s) to take a turn of `angle` radians between two path segments.
 * @param {number} angle @param {number} cruise
 */
export function turnSpeed(angle, cruise, config = TRAFFIC_CONFIG) {
  const a = Math.abs(angle);
  if (a < 0.15) return cruise;
  const radius = config.turnCutM / Math.tan(Math.min(a, 3) / 2);
  return Math.max(config.minTurnSpeed, Math.min(cruise, Math.sqrt(config.turnAccel * radius)));
}

/**
 * Pick the edge to take at a node, coming from `fromIdx` (-1 if none): never back the
 * way it came unless it is a dead end, roads with traffic preferred, straight on more
 * likely than turns.
 * @param {ReturnType<typeof buildRoadGraph>} graph
 * @param {number} at node index @param {number} fromIdx
 * @param {number} inX @param {number} inY incoming direction (unit)
 * @param {() => number} random in [0, 1)
 * @param {object} [config] @param {boolean} [heavy] a bus or truck: main roads preferred
 * @returns {any | null} graph edge
 */
export function chooseEdge(graph, at, fromIdx, inX, inY, random, config = TRAFFIC_CONFIG, heavy = false) {
  const edges = graph.adj[at];
  let total = 0;
  const weights = [];
  for (const e of edges) {
    let w = 0;
    if (e.to !== fromIdx) {
      const dx = graph.x[e.to] - graph.x[at], dy = graph.y[e.to] - graph.y[at];
      const l = Math.hypot(dx, dy) || 1;
      const straight = (dx * inX + dy * inY) / l; // 1 = straight on
      w = (config.cruise[e.road.cls] ? 1 : 0.02) * (0.25 + Math.max(0, straight) * 1.5);
      if (heavy && !config.heavyRoads.includes(e.road.cls)) w *= config.heavySideRoad;
    }
    weights.push(w);
    total += w;
  }
  if (total <= 0) return edges.find((e) => e.to === fromIdx) || null; // dead end: turn back
  let r = random() * total;
  for (let i = 0; i < edges.length; i++) {
    r -= weights[i];
    if (r <= 0 && weights[i] > 0) return edges[i];
  }
  return edges[edges.length - 1];
}

/**
 * @param {{ region: string, rng: { next: () => number, range: (a: number, b: number) => number },
 *   config?: typeof TRAFFIC_CONFIG }} opts
 */
export function createTraffic({ region, rng, config = TRAFFIC_CONFIG }) {
  /** +1: drive on the right of the road; -1: on the left. */
  const side = config.leftHand.includes(region) ? -1 : 1;
  /** @type {any[]} traffic agents { car, path, i, stuck, cruise } */
  const agents = [];
  const cars = [];
  let graph = null;
  let graphRoads = null;
  let rebuildIn = 0;
  /** Junction nodes (3+ distinct neighbours) of the current graph, by OSM id. */
  const junctions = new Set();
  let degreeOf = null;
  function countDegrees() {
    junctions.clear();
    const nb = new Map();
    for (let i = 0; i < graph.adj.length; i++) {
      for (const e of graph.adj[i]) {
        for (const [a, b] of [[i, e.to], [e.to, i]]) {
          let s = nb.get(a);
          if (!s) nb.set(a, (s = new Set()));
          s.add(b);
        }
      }
    }
    for (const [i, s] of nb) if (s.size >= 3) junctions.add(graph.ids[i]);
    degreeOf = graph;
  }
  const pick = (types) => {
    let r = rng.next();
    for (const [type, w] of types) { if ((r -= w) <= 0) return type; }
    return types[0][0];
  };
  const oneOf = (list) => list[Math.floor(rng.next() * list.length)];
  let heavyCount = 0;

  /** Append the lane points of edge (a -> b along road) to the agent's path. */
  function pushEdge(agent, a, b, road) {
    const ax = graph.x[a], ay = graph.y[a], bx = graph.x[b], by = graph.y[b];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const dx = (bx - ax) / l, dy = (by - ay) / l;
    const off = laneOffset(road, config) * side;
    const cruise = config.cruise[road.cls] || 8;
    const path = agent.path;
    const last = path[path.length - 1];
    const sx = ax - dy * off, sy = ay + dx * off;
    if (!last || Math.hypot(last.x - sx, last.y - sy) > 0.5) path.push({ x: sx, y: sy, v: cruise, osm: -1 });
    path.push({ x: bx - dy * off, y: by + dx * off, v: cruise, osm: graph.ids[b], from: graph.ids[a], dx, dy });
    // Slow down for the turn at the joint with the previous edge.
    if (last && last.dx !== undefined) {
      const turn = Math.acos(Math.max(-1, Math.min(1, last.dx * dx + last.dy * dy)));
      last.v = Math.min(last.v, turnSpeed(turn, Math.min(cruise, last.v), config));
    }
  }

  /** Extend the path to pathAhead points beyond the car's next point. */
  function extend(agent) {
    const path = agent.path;
    while (path.length - agent.i < config.pathAhead) {
      const tail = path[path.length - 1];
      const at = graph.index.get(tail.osm);
      const from = graph.index.get(tail.from);
      if (at === undefined) return false;
      const e = chooseEdge(graph, at, from === undefined ? -1 : from, tail.dx, tail.dy, rng.next, config, agent.heavy);
      if (!e) return false;
      pushEdge(agent, at, e.to, e.road);
    }
    // Drop points well behind the car.
    if (agent.i > 4) { path.splice(0, agent.i - 2); agent.i = 2; }
    return true;
  }

  function trySpawn(roads, grid, px, py, others) {
    const road = roads[Math.floor(rng.next() * roads.length)];
    if (!road || !routable(road) || !config.cruise[road.cls]) return;
    const b = road.bbox;
    const cx = Math.max(b.minX, Math.min(px, b.maxX)), cy = Math.max(b.minY, Math.min(py, b.maxY));
    if (Math.hypot(cx - px, cy - py) > config.spawnMaxM) return;
    const k = Math.floor(rng.next() * (road.nodes.length - 1));
    const forward = road.oneway > 0 || (road.oneway === 0 && rng.next() < 0.5);
    const na = graph.index.get(road.nodes[forward ? k : k + 1]);
    const nb = graph.index.get(road.nodes[forward ? k + 1 : k]);
    if (na === undefined || nb === undefined || na === nb) return;
    const t = rng.range(0.2, 0.8);
    const x = graph.x[na] + (graph.x[nb] - graph.x[na]) * t, y = graph.y[na] + (graph.y[nb] - graph.y[na]) * t;
    const d = Math.hypot(x - px, y - py);
    if (d < config.spawnMinM || d > config.spawnMaxM) return;
    for (const o of others) if (Math.hypot(o.x - x, o.y - y) < 18) return;
    const heavy = traffic.heavy && heavyCount < config.maxHeavy && config.heavyRoads.includes(road.cls) && rng.next() < config.heavyShare;
    const agent = { car: null, path: [], i: 1, stuck: 0, heavy };
    pushEdge(agent, na, nb, road);
    const lane = agent.path[agent.path.length - 1];
    const sx = x - lane.dy * laneOffset(road, config) * side, sy = y + lane.dx * laneOffset(road, config) * side;
    const angle = Math.atan2(lane.dy, lane.dx);
    const type = pick(heavy ? config.heavyTypes : config.types);
    const car = createVehicle(type, sx, sy, angle);
    if (boxHitsGrid(grid, sx, sy, angle, car.halfLength + 0.3, car.halfWidth + 0.3)) return;
    agent.path[0] = { x: sx, y: sy, v: lane.v, osm: -1 };
    if (!extend(agent)) return;
    const speed = Math.min(lane.v, 8);
    car.vx = Math.cos(angle) * speed;
    car.vy = Math.sin(angle) * speed;
    car.speed = speed;
    const color = config.colors[Math.floor(rng.next() * config.colors.length)];
    if (heavy) dress(car);
    else if (color && type !== 'taxi' && type !== 'police') car.color = color;
    if (heavy) heavyCount++;
    car.traffic = true;
    agent.car = car;
    agents.push(agent);
    cars.push(car);
  }

  /** Next path point index: skip points the car has passed. */
  function advance(agent) {
    const p = agent.path, car = agent.car;
    while (agent.i < p.length - 1) {
      const a = p[agent.i - 1] || p[agent.i], b = p[agent.i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const passed = (car.x - b.x) * dx + (car.y - b.y) * dy > 0;
      if (!passed && Math.hypot(car.x - b.x, car.y - b.y) > 2) break;
      agent.i++;
    }
  }

  const tgt = { x: 0, y: 0 };
  /** Point `dist` meters along the path from the car (next point onwards). */
  function lookPoint(agent, dist) {
    const p = agent.path, car = agent.car;
    let x = car.x, y = car.y, left = dist;
    for (let k = agent.i; k < p.length; k++) {
      const l = Math.hypot(p[k].x - x, p[k].y - y);
      if (l >= left) { tgt.x = x + ((p[k].x - x) * left) / l; tgt.y = y + ((p[k].y - y) * left) / l; return tgt; }
      left -= l;
      x = p[k].x; y = p[k].y;
    }
    tgt.x = x; tgt.y = y;
    return tgt;
  }

  /** Speed allowed by the turns ahead (braking curves to each path point). */
  function pathSpeed(agent) {
    const p = agent.path, car = agent.car;
    let v = Infinity, x = car.x, y = car.y, along = 0;
    for (let k = agent.i; k < p.length && along < 80; k++) {
      along += Math.hypot(p[k].x - x, p[k].y - y);
      x = p[k].x; y = p[k].y;
      v = Math.min(v, Math.sqrt(p[k].v * p[k].v + 2 * config.planBrake * along));
    }
    const last = p[p.length - 1];
    if (agent.i >= p.length - 1) v = Math.min(v, Math.sqrt(2 * config.planBrake * Math.hypot(last.x - car.x, last.y - car.y)));
    return Math.min(v, p[Math.min(agent.i, p.length - 1)].v * 1.05 + 2);
  }

  /** Speed allowed by priority at the next junction: the car closest to it goes first. */
  function junctionSpeed(agent, others) {
    const p = agent.path, car = agent.car;
    for (let k = agent.i; k < p.length; k++) {
      const pt = p[k];
      if (pt.osm < 0 || !junctions.has(pt.osm)) continue;
      const at = graph.index.get(pt.osm);
      if (at === undefined) return Infinity;
      const jx = graph.x[at], jy = graph.y[at];
      const mine = Math.hypot(jx - car.x, jy - car.y);
      if (mine > config.junctionLookM) return Infinity;
      if (mine < config.junctionStopM - 2) return Infinity; // committed
      for (const o of others) {
        if (o === car || !sameLevel(o, car)) continue;
        const ox = jx - o.x, oy = jy - o.y;
        const d = Math.hypot(ox, oy);
        if (d > config.yieldRadiusM || d >= mine) continue;
        if (d > 3 && o.vx * ox + o.vy * oy < 0) continue; // leaving the junction
        if (Math.abs(o.speed) < 0.3 && d > config.junctionStopM - 1 && o.traffic) continue; // waiting too
        // Same lane, in front of us: car following handles it.
        const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
        if (Math.cos(o.angle - car.angle) > 0.8 && Math.abs(-(o.x - car.x) * sin + (o.y - car.y) * cos) < 2) continue;
        return Math.sqrt(2 * config.planBrake * Math.max(0, mine - config.junctionStopM));
      }
      return Infinity;
    }
    return Infinity;
  }

  /** Speed allowed by the car in front in our lane. */
  function followSpeed(car, others) {
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    let v = Infinity;
    for (const o of others) {
      if (o === car || !sameLevel(o, car)) continue;
      const dx = o.x - car.x, dy = o.y - car.y;
      const f = dx * cos + dy * sin;
      if (f <= 0 || f > config.followRangeM) continue;
      if (Math.abs(-dx * sin + dy * cos) > config.laneHalfM + o.halfWidth) continue;
      const gap = f - car.halfLength - o.halfLength;
      const along = Math.max(0, o.vx * cos + o.vy * sin);
      v = Math.min(v, Math.max(0, along + (gap - config.stopClearM) / config.timeGapS));
    }
    return v;
  }

  /** A bus livery, or a truck body and colours (render/heavy-sprites.js). */
  function dress(car) {
    if (car.type === 'bus') car.livery = oneOf(config.busLiveries);
    else {
      car.kind = oneOf(config.truckKinds);
      car.cab = oneOf(config.truckCabs);
      car.box = oneOf(config.truckBoxes);
    }
  }

  function remove(k) {
    const a = agents[k];
    if (a.heavy) heavyCount--;
    agents.splice(k, 1);
    cars.splice(cars.indexOf(a.car), 1);
  }

  const traffic = {
    /** Vehicles (for drawing and collisions). */
    cars,
    agents,
    side,
    enabled: true,
    /** Buses and trucks spawn (scenery option); off: the ones on the road drive away. */
    heavy: true,
    /** Off for now regardless of `enabled` (closed-road race). */
    suspended: false,

    /**
     * @param {number} dt
     * @param {{ roads: any[], grid: any, player: { x: number, y: number } | null, others: any[] }} ctx
     *   others: every car (player, rivals, traffic) for car following
     */
    update(dt, { roads, grid, player, others }) {
      if (!player || !this.enabled || this.suspended) { this.clear(); return; }
      rebuildIn -= dt;
      if (roads !== graphRoads && (rebuildIn <= 0 || !graph)) {
        graph = buildRoadGraph(roads);
        graphRoads = roads;
        rebuildIn = config.rebuildS;
      }
      if (!graph) return;
      if (graph !== degreeOf) countDegrees();
      for (let n = 0; agents.length < config.maxCars && n < config.spawnTries; n++) trySpawn(roads, grid, player.x, player.y, others);

      for (let k = agents.length - 1; k >= 0; k--) {
        const agent = agents[k];
        const car = agent.car;
        const far = Math.hypot(car.x - player.x, car.y - player.y);
        const hidden = far > config.hiddenM;
        advance(agent);
        const alive = extend(agent) || agent.i < agent.path.length - 1;
        if (far > config.despawnM || (!alive && hidden) || (agent.stuck > config.stuckDespawnS && hidden)) {
          remove(k);
          continue;
        }
        const target = Math.min(pathSpeed(agent), followSpeed(car, others), junctionSpeed(agent, others));
        const p = lookPoint(agent, lookahead(car.speed));
        if (agent.backUp > 0) {
          agent.backUp -= dt;
          reverseOut(car, 0);
        } else {
          driveTowards(car, p.x, p.y, target);
        }
        agent.stuck = Math.abs(car.speed) < 0.5 ? agent.stuck + dt : 0;
        if (agent.stuck > config.backUpAfterS && !agent.backUp) { agent.backUp = config.backUpS; agent.stuck = 0; }
        if (agent.backUp < 0) agent.backUp = 0;
        stepVehicle(car, dt);
        resolveVehicleCollisions(car, grid);
      }
    },

    clear() {
      agents.length = 0;
      cars.length = 0;
      heavyCount = 0;
    },
  };
  return traffic;
}
