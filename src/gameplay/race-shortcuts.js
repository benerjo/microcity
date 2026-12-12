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
 * Shortcuts between race gates: the route follows one-way streets and prefers main
 * roads, but the player may drive any street either way. Between two gates, a road path
 * much shorter than the route (e.g. turning back at the start instead of going round
 * the block) is a shortcut; race-route.js `placeCheckpoints` then adds gates on the
 * route there until none is left. Pure (no DOM).
 */
import { nearestNode, createHeap } from '../osm/roadgraph.js';
import { pointAt } from './race-route.js';

export const SHORTCUT_CONFIG = {
  /** A road path shorter than this share of the route between two gates... */
  ratio: 0.7,
  /** ...and saving at least this much (meters) is a shortcut. */
  minSavedM: 80,
  /** Route points snap to the road graph within this distance (meters). */
  snapM: 40,
  /** A road node this close to a gate reaches it (another street passing by the gate
   * without a junction with the route; meters, plus the straight distance). */
  reachM: 30,
};

/**
 * Shortest road length from any source to any target, ignoring one-way rules (the graph
 * should be built with `undirected: true`); Infinity when longer than `maxLen`.
 * @param {ReturnType<import('../osm/roadgraph.js').buildRoadGraph>} graph
 * @param {[number, number][]} sources [node, distance already covered]
 * @param {[number, number][]} targets [node, distance still to cover from it]
 * @param {number} maxLen
 */
export function roadDistance(graph, sources, targets, maxLen) {
  const dist = new Map();
  const heap = createHeap();
  for (const [n, d] of sources) {
    if (n < 0 || d >= (dist.get(n) ?? Infinity)) continue;
    dist.set(n, d);
    heap.push(n, d);
  }
  const extra = new Map();
  for (const [n, d] of targets) if (n >= 0) extra.set(n, Math.min(d, extra.get(n) ?? Infinity));
  let best = Infinity;
  while (heap.size) {
    const cur = heap.pop();
    const d = dist.get(cur);
    if (d >= best || d > maxLen) break;
    const e0 = extra.get(cur);
    if (e0 !== undefined) best = Math.min(best, d + e0);
    for (const e of graph.adj[cur]) {
      const nd = d + e.len;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        heap.push(e.to, nd);
      }
    }
  }
  return best <= maxLen ? best : Infinity;
}

/**
 * A test for `placeCheckpoints`: is there a shortcut between route distances d0 and d1?
 * @param {any} graph undirected road graph
 * @param {any} route with `nodes` (indices in the graph it was routed on)
 * @param {string[] | number[]} [ids] OSM node id of each node of the routing graph (its
 *   `ids`): the route's nodes are found in `graph` by id; else the nearest graph node
 * @returns {(d0: number, d1: number) => boolean}
 */
export function shortcutTest(graph, route, ids = null, config = SHORTCUT_CONFIG) {
  const cum = route.cum;
  const nodeOf = (i) => {
    const n = ids && route.nodes ? graph.index.get(ids[route.nodes[i]]) : undefined;
    return n !== undefined ? n : nearestNode(graph, route.points[2 * i], route.points[2 * i + 1], config.snapM);
  };
  /** Ways to the route point at distance d: the two route vertices around it (along the
   * route) and every road node near it (straight). */
  const ends = (d) => {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const out = [[nodeOf(lo), Math.max(0, d - cum[lo])], [nodeOf(hi), Math.max(0, cum[hi] - d)]];
    const p = pointAt(route, d);
    const r2 = config.reachM * config.reachM;
    for (let i = 0; i < graph.x.length; i++) {
      const dx = graph.x[i] - p.x, dy = graph.y[i] - p.y;
      if (dx * dx + dy * dy < r2) out.push([i, Math.hypot(dx, dy)]);
    }
    return out;
  };
  return (d0, d1) => {
    const along = d1 - d0;
    const road = roadDistance(graph, ends(d0), ends(d1), along * config.ratio);
    return road < along * config.ratio && along - road >= config.minSavedM;
  };
}
