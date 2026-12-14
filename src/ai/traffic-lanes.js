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
/** Traffic tuning and the lane rules of the traffic AI (traffic.js): lane offset, turn
 * speed and the choice of the next edge at a junction. Pure, no DOM. */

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
  /** Keep the corner speed until this far along the outgoing edge (m). */
  turnExitM: 7,
  turnMinRad: 0.3,
  turnBrakeBufferM: 6,
  turnMiterMaxM: 12,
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
