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
 * World state: loaded chunks and their features, de-duplicated by OSM id
 * (a way crossing a chunk border is delivered by both chunks), plus the grid of
 * static obstacle segments used by collision.
 *
 * Obstacle segments are built by a work queue: with `deferObstacles`, addChunk only
 * queues the work and the game drains it with flushObstacles(budgetMs) a few ms per
 * frame (a large river rebuilt after a bridge arrives takes several ms).
 */
import { createSegmentGrid } from './spatial-hash.js';
import { solidKind, opens, solidPolylines, carve } from './obstacles.js';

export const GROUPS = ['areas', 'roads', 'lines', 'buildings', 'points'];
/** @type {('building'|'water'|'barrier')[]} */
const KINDS = ['building', 'water', 'barrier'];

/** @param {{ deferObstacles?: boolean }} [opts] */
export function createWorld({ deferObstacles = false } = {}) {
  /** @type {Map<string, { group: string, feature: any, chunks: Set<string> }>} */
  const byId = new Map();
  /** @type {Map<string, string[]>} chunk key -> feature ids */
  const chunks = new Map();
  const lists = {};
  let dirty = true;
  const obstacles = createSegmentGrid();
  /** Solid features by kind: id -> feature (see obstacles.js). */
  const solids = { building: new Map(), water: new Map(), barrier: new Map() };
  /** Roads that can open solids: passages (buildings), bridges and drivable roads. */
  const openers = new Set();
  /** @type {({ kind: string, f: any } | { roads: any[] })[]} */
  const queue = [];
  let queueHead = 0;
  /** Solids waiting in the queue for a build (a check task skips them). */
  const queued = new Set();
  let byKindCache = null;

  /** (Re)build the collision segments of a solid feature, with openings cut by roads. */
  function buildObstacles(kind, f, byKind) {
    // Buildings at layer 0 (nearly all) only need the short list; others check every road.
    const pool = kind === 'building' && (f.layer || 0) !== 0 ? byKind.buildingAll : byKind[kind];
    const roads = pool.filter((r) => opens(kind, r, f));
    obstacles.removeOwner(f.id);
    for (const line of solidPolylines(f)) {
      for (const piece of carve(line, roads, f.bbox)) obstacles.addPolyline(f.id, piece);
    }
  }

  /** Current opener roads per solid kind. */
  function openersByKind() {
    const out = { building: [], water: [], barrier: [], buildingAll: [] };
    for (const r of openers) {
      for (const kind of KINDS) if (opens(kind, r)) out[kind].push(r);
      if (r.drivable && r.layer >= 0) out.buildingAll.push(r);
    }
    return out;
  }

  const bboxOverlap = (a, b, pad) =>
    a.maxX + pad >= b.minX && a.minX - pad <= b.maxX && a.maxY + pad >= b.minY && a.minY - pad <= b.maxY;

  const alive = (f) => byId.get(f.id)?.feature === f;

  function queueBuild(kind, f) {
    if (queued.has(f)) return;
    queued.add(f);
    queue.push({ kind, f });
  }

  /** Roads that arrived after a solid they cross (other chunk): rebuild that solid. */
  function checkNewOpeners(newOpeners) {
    for (const kind of KINDS) {
      const strict = newOpeners.filter((r) => opens(kind, r) && alive(r));
      const loose = kind === 'building' ? newOpeners.filter((r) => r.drivable && r.layer >= 0 && alive(r)) : strict;
      if (!loose.length) continue;
      for (const f of solids[kind].values()) {
        if (queued.has(f)) continue;
        const roads = kind === 'building' && (f.layer || 0) !== 0 ? loose : strict;
        const near = roads.filter((r) => opens(kind, r, f) && bboxOverlap(r.bbox, f.bbox, r.width));
        // Only rebuild if a new road really crosses it (river bboxes span kilometers).
        if (near.length && solidPolylines(f).some((l) => carve(l, near, f.bbox)[0] !== l)) queueBuild(kind, f);
      }
    }
  }

  /**
   * Run queued obstacle work until done or the time budget is spent.
   * @param {number} [budgetMs] @returns {number} tasks left
   */
  function flushObstacles(budgetMs = Infinity) {
    const end = performance.now() + budgetMs;
    while (queueHead < queue.length) {
      const task = queue[queueHead++];
      if ('roads' in task) checkNewOpeners(task.roads);
      else {
        queued.delete(task.f);
        if (alive(task.f)) buildObstacles(task.kind, task.f, (byKindCache ||= openersByKind()));
      }
      if (performance.now() > end) break;
    }
    if (queueHead >= queue.length) { queue.length = 0; queueHead = 0; }
    return queue.length - queueHead;
  }

  function rebuild() {
    for (const g of GROUPS) lists[g] = [];
    for (const entry of byId.values()) lists[entry.group].push(entry.feature);
    // Draw order inside groups: lower layer first, then minor roads under major ones.
    lists.roads.sort((a, b) => a.layer - b.layer || a.width - b.width);
    lists.buildings.sort((a, b) => a.layer - b.layer);
    lists.areas.sort((a, b) => a.layer - b.layer);
    dirty = false;
  }

  return {
    chunks,
    byId,
    /** Static collision segments: buildings, water edges, barriers (see obstacles.js). */
    obstacles,
    flushObstacles,
    /** Obstacle tasks still queued. */
    get pendingObstacles() { return queue.length - queueHead; },

    /** @param {string} key @param {ReturnType<import('../osm/parser.js').parseOsm>} parsed */
    addChunk(key, parsed) {
      if (chunks.has(key)) return;
      const ids = [];
      const newSolids = [];
      const newOpeners = [];
      for (const g of GROUPS) {
        for (const f of parsed[g]) {
          ids.push(f.id);
          const entry = byId.get(f.id);
          if (entry) { entry.chunks.add(key); continue; }
          byId.set(f.id, { group: g, feature: f, chunks: new Set([key]) });
          const kind = solidKind(g, f);
          if (kind) { solids[kind].set(f.id, f); newSolids.push(kind, f); }
          if (g === 'roads' && (f.passage || f.bridge || f.drivable)) { openers.add(f); newOpeners.push(f); }
        }
      }
      if (newOpeners.length) byKindCache = null;
      for (let i = 0; i < newSolids.length; i += 2) queueBuild(newSolids[i], newSolids[i + 1]);
      if (newOpeners.length) queue.push({ roads: newOpeners });
      chunks.set(key, ids);
      dirty = true;
      if (!deferObstacles) flushObstacles();
    },

    /** @param {string} key */
    removeChunk(key) {
      const ids = chunks.get(key);
      if (!ids) return;
      for (const id of ids) {
        const entry = byId.get(id);
        if (!entry) continue;
        entry.chunks.delete(key);
        if (entry.chunks.size === 0) {
          byId.delete(id);
          obstacles.removeOwner(id);
          const f = entry.feature;
          if (openers.delete(f)) byKindCache = null;
          const kind = solidKind(entry.group, f);
          if (kind) solids[kind].delete(id);
        }
      }
      chunks.delete(key);
      dirty = true;
    },

    /** @param {'areas'|'roads'|'lines'|'buildings'|'points'} group @returns {any[]} */
    list(group) {
      if (dirty) rebuild();
      return lists[group];
    },
  };
}
