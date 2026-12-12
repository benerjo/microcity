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
 * Road graph for routing: every OSM node of a drivable way is a graph node, every way
 * segment an edge (both directions unless oneway). Ways from different chunks join on
 * their shared OSM node ids, so building from the world's de-duplicated road list
 * merges the chunks. Pure (no DOM).
 *
 * Edge cost = length × a factor by road class, so routes prefer real roads over service
 * lanes, tracks and pedestrian streets. The A* heuristic is the straight-line distance
 * (every factor is ≥ 1, so it stays admissible).
 */

export const ROADGRAPH_CONFIG = {
  /** Cost factor per highway class (missing = 1). */
  costFactor: {
    residential: 1.15, unclassified: 1.15, road: 1.15, living_street: 2,
    service: 3, track: 4, pedestrian: 4,
  },
};

/**
 * Roads usable by routing: drivable, at ground level or above (tunnels and underground
 * ways often run under buildings, which stay solid in the game).
 * @param {any} road
 */
export function routable(road) {
  return road.drivable && !road.tunnel && (road.layer || 0) >= 0 && road.nodes && road.nodes.length >= 2;
}

/**
 * Ways pedestrians walk: footways, paths, pedestrian streets, and drivable streets with
 * a sidewalk (on the sidewalk). Not underground, not motorways.
 * @param {any} road
 */
export function walkable(road) {
  if (road.tunnel || (road.layer || 0) < 0 || !road.nodes || road.nodes.length < 2) return false;
  if (road.drivable) return !!road.sidewalk;
  return WALK_CLASSES.has(road.cls);
}
const WALK_CLASSES = new Set(['footway', 'path', 'pedestrian', 'steps', 'living_street', 'corridor', 'cycleway']);

/**
 * @param {Iterable<any>} roads road features ({ id, cls, width, oneway, name, points, nodes })
 * @param {typeof ROADGRAPH_CONFIG} [config]
 * @param {{ accept?: (road: any) => boolean, undirected?: boolean }} [opts] which ways
 *   (default: routable for cars) and whether to ignore oneway (pedestrians)
 */
export function buildRoadGraph(roads, config = ROADGRAPH_CONFIG, { accept = routable, undirected = false } = {}) {
  /** OSM node id -> graph node index */
  const index = new Map();
  const xs = [];
  const ys = [];
  /** graph node index -> OSM node id */
  const ids = [];
  /** @type {{ to: number, len: number, cost: number, road: any }[][]} */
  const adj = [];

  const nodeOf = (osmId, x, y) => {
    let i = index.get(osmId);
    if (i === undefined) {
      i = xs.length;
      index.set(osmId, i);
      ids.push(osmId);
      xs.push(x);
      ys.push(y);
      adj.push([]);
    }
    return i;
  };

  for (const road of roads) {
    if (!accept(road)) continue;
    const p = road.points;
    const factor = config.costFactor[road.cls] || 1;
    let prev = nodeOf(road.nodes[0], p[0], p[1]);
    for (let k = 1; k < road.nodes.length; k++) {
      const cur = nodeOf(road.nodes[k], p[2 * k], p[2 * k + 1]);
      if (cur === prev) continue;
      const len = Math.hypot(xs[cur] - xs[prev], ys[cur] - ys[prev]);
      const cost = len * factor;
      if (undirected || road.oneway >= 0) adj[prev].push({ to: cur, len, cost, road });
      if (undirected || road.oneway <= 0) adj[cur].push({ to: prev, len, cost, road });
      prev = cur;
    }
  }
  return { index, ids, x: xs, y: ys, adj, get size() { return xs.length; } };
}

/**
 * Closest graph node to a point that has at least one outgoing edge.
 * @param {ReturnType<typeof buildRoadGraph>} graph
 * @param {number} x @param {number} y
 * @param {number} [maxDist] meters
 * @returns {number} node index or -1
 */
export function nearestNode(graph, x, y, maxDist = Infinity) {
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let i = 0; i < graph.x.length; i++) {
    if (!graph.adj[i].length) continue;
    const dx = graph.x[i] - x, dy = graph.y[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * A* shortest (lowest cost) path.
 * @param {ReturnType<typeof buildRoadGraph>} graph
 * @param {number} from @param {number} to node indices
 * @param {number} [notFirst] node the path must not go to first (no U-turn when
 *   continuing a route that arrived from it)
 * @returns {{ nodes: number[], edges: any[], length: number } | null}
 */
export function findRoute(graph, from, to, notFirst = -1) {
  if (from < 0 || to < 0) return null;
  const n = graph.x.length;
  const g = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const cameEdge = new Array(n);
  const closed = new Uint8Array(n);
  const heap = createHeap();
  const tx = graph.x[to], ty = graph.y[to];
  const h = (i) => Math.hypot(graph.x[i] - tx, graph.y[i] - ty);
  g[from] = 0;
  heap.push(from, h(from));
  while (heap.size) {
    const cur = heap.pop();
    if (cur === to) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    for (const e of graph.adj[cur]) {
      if (cur === from && e.to === notFirst) continue;
      const ng = g[cur] + e.cost;
      if (ng < g[e.to]) {
        g[e.to] = ng;
        came[e.to] = cur;
        cameEdge[e.to] = e;
        heap.push(e.to, ng + h(e.to));
      }
    }
  }
  if (from !== to && came[to] < 0) return null;
  const nodes = [to];
  const edges = [];
  let length = 0;
  for (let i = to; i !== from; i = came[i]) {
    edges.push(cameEdge[i]);
    length += cameEdge[i].len;
    nodes.push(came[i]);
  }
  nodes.reverse();
  edges.reverse();
  return { nodes, edges, length };
}

/** Binary min-heap of (item, priority), duplicates allowed (lazy deletion). */
export function createHeap() {
  const items = [];
  const prios = [];
  return {
    get size() { return items.length; },
    push(item, prio) {
      let i = items.length;
      items.push(item);
      prios.push(prio);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (prios[parent] <= prio) break;
        items[i] = items[parent];
        prios[i] = prios[parent];
        i = parent;
      }
      items[i] = item;
      prios[i] = prio;
    },
    pop() {
      const top = items[0];
      const lastItem = items.pop();
      const lastPrio = prios.pop();
      const n = items.length;
      if (n) {
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          if (l >= n) break;
          const r = l + 1;
          const c = r < n && prios[r] < prios[l] ? r : l;
          if (prios[c] >= lastPrio) break;
          items[i] = items[c];
          prios[i] = prios[c];
          i = c;
        }
        items[i] = lastItem;
        prios[i] = lastPrio;
      }
      return top;
    },
  };
}
