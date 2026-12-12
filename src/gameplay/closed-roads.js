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
 * Closed-road races: barriers across every side street leaving the route (no shortcuts),
 * spectator spots behind short barriers along the road at each checkpoint. Pure (no DOM).
 */

export const CLOSED_CONFIG = {
  /** Side-street barrier: this far from the junction (m), as wide as the street + margin. */
  sideBarrierM: 7,
  sideMarginM: 1.5,
  /** At least this far beyond the race road's edge (m); closer barriers are dropped. */
  clearM: 2.5,
  /** Spectators: per side and checkpoint, spread over this length (m), this far outside
   * the road edge (m); their barrier runs along the edge, a bit closer. */
  spectatorsPerSide: 4,
  spreadM: 14,
  spectatorOffsetM: 1.9,
  edgeBarrierOffsetM: 0.8,
};

/**
 * @param {ReturnType<import('../osm/roadgraph.js').buildRoadGraph>} graph
 * @param {any} route race route with `nodes` (graph node per vertex)
 * @param {{ dist: number, x: number, y: number, dirX: number, dirY: number, halfWidth: number }[]} checkpoints
 * @param {(x: number, y: number) => boolean} [isFree] spot not inside a wall
 * @returns {{ barriers: number[][], spectators: { x: number, y: number, angle: number }[] }}
 *   barriers: segments [x1, y1, x2, y2]
 */
export function closeRoads(graph, route, checkpoints, isFree = () => true, config = CLOSED_CONFIG) {
  const onRoute = new Set(route.nodes);
  // Neighbours both ways (one-way side streets can lead into the route).
  const neighbours = new Map();
  const link = (a, b, road) => {
    if (!onRoute.has(a)) return;
    let m = neighbours.get(a);
    if (!m) neighbours.set(a, (m = new Map()));
    m.set(b, road);
  };
  for (let i = 0; i < graph.adj.length; i++) {
    for (const e of graph.adj[i]) { link(i, e.to, e.road); link(e.to, i, e.road); }
  }
  // Keep open the street behind the start (the grid stands there) and the one straight
  // after the finish (run-off).
  const nodes = route.nodes, last = nodes.length - 1;
  const keep = new Set();
  const straightOn = (at, prev, sign) => {
    const ux = (graph.x[at] - graph.x[prev]) * sign, uy = (graph.y[at] - graph.y[prev]) * sign;
    const ul = Math.hypot(ux, uy) || 1;
    let best = -1, bestDot = 0.7;
    for (const [to] of neighbours.get(at) || []) {
      const dx = graph.x[to] - graph.x[at], dy = graph.y[to] - graph.y[at];
      const dot = (dx * ux + dy * uy) / ul / (Math.hypot(dx, dy) || 1);
      if (dot > bestDot) { bestDot = dot; best = to; }
    }
    if (best >= 0) keep.add(`${at}>${best}`);
  };
  if (last > 0 && nodes[0] !== nodes[last]) {
    straightOn(nodes[0], nodes[1], 1); // behind the start: away from the second node
    straightOn(nodes[last], nodes[last - 1], 1); // after the finish
  }
  const barriers = [];
  const done = new Set();
  for (const n of route.nodes) {
    if (done.has(n)) continue;
    done.add(n);
    const m = neighbours.get(n) || [];
    let routeHalf = 0;
    for (const [to, road] of m) if (onRoute.has(to)) routeHalf = Math.max(routeHalf, (road.width || 7) / 2);
    for (const [to, road] of m) {
      if (onRoute.has(to) || keep.has(`${n}>${to}`)) continue;
      const dx = graph.x[to] - graph.x[n], dy = graph.y[to] - graph.y[n];
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l, uy = dy / l;
      // Clear of the race road, even past the end of a very short side segment.
      const at = Math.max(config.sideBarrierM, routeHalf + config.clearM);
      const cx = graph.x[n] + ux * at, cy = graph.y[n] + uy * at;
      const half = (road.width || 6) / 2 + config.sideMarginM;
      const b = [cx - uy * half, cy + ux * half, cx + uy * half, cy - ux * half];
      if (!crossesRoute(route, b, routeHalf + 0.5)) barriers.push(b);
    }
  }

  const spectators = [];
  for (const g of checkpoints) {
    const roadHalf = g.halfWidth - 3; // gates are road half-width + 3 m (race-route.js)
    for (const s of [-1, 1]) {
      const nx = -g.dirY * s, ny = g.dirX * s; // towards this side of the road
      const e = roadHalf + config.edgeBarrierOffsetM;
      const piece = config.spreadM / config.spectatorsPerSide / 2 + 0.1;
      // One barrier piece per spectator; pieces that would reach the race road (the
      // other leg of a corner) are left out with their spectator.
      for (let k = 0; k < config.spectatorsPerSide; k++) {
        const along = -config.spreadM / 2 + (config.spreadM * (k + 0.5)) / config.spectatorsPerSide;
        const bx = g.x + nx * e + g.dirX * along, by = g.y + ny * e + g.dirY * along;
        const bar = [bx - g.dirX * piece, by - g.dirY * piece, bx + g.dirX * piece, by + g.dirY * piece];
        if (crossesRoute(route, bar, roadHalf + 0.3)) continue;
        const off = roadHalf + config.spectatorOffsetM + (k % 2) * 0.6;
        const x = g.x + nx * off + g.dirX * along, y = g.y + ny * off + g.dirY * along;
        if (!isFree(x, y)) continue;
        barriers.push(bar);
        spectators.push({ x, y, angle: Math.atan2(-ny, -nx) });
      }
    }
  }
  return { barriers, spectators };
}

/** Squared distance from (px, py) to segment a-b. */
function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  const x = ax + dx * t - px, y = ay + dy * t - py;
  return x * x + y * y;
}

/** True if barrier b (ends and middle) comes within `clear` of the route centerline. */
export function crossesRoute(route, b, clear) {
  const p = route.points;
  const c2 = clear * clear;
  const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (segDist2(b[0], b[1], p[i], p[i + 1], p[i + 2], p[i + 3]) < c2
      || segDist2(b[2], b[3], p[i], p[i + 1], p[i + 2], p[i + 3]) < c2
      || segDist2(mx, my, p[i], p[i + 1], p[i + 2], p[i + 3]) < c2) return true;
  }
  return false;
}
