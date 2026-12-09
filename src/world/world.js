/**
 * World state: loaded chunks and their features, de-duplicated by OSM id
 * (a way crossing a chunk border is delivered by both chunks), plus the grid of
 * static obstacle segments used by collision.
 */
import { createSegmentGrid } from './spatial-hash.js';

export const GROUPS = ['areas', 'roads', 'lines', 'buildings', 'points'];

export function createWorld() {
  /** @type {Map<string, { group: string, feature: any, chunks: Set<string> }>} */
  const byId = new Map();
  /** @type {Map<string, string[]>} chunk key -> feature ids */
  const chunks = new Map();
  const lists = {};
  let dirty = true;
  const obstacles = createSegmentGrid();

  function addObstacles(group, f) {
    if (group === 'buildings') for (const ring of f.rings) obstacles.addPolyline(f.id, ring);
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
    /** Static collision segments (building outlines). */
    obstacles,

    /** @param {string} key @param {ReturnType<import('../osm/parser.js').parseOsm>} parsed */
    addChunk(key, parsed) {
      if (chunks.has(key)) return;
      const ids = [];
      for (const g of GROUPS) {
        for (const f of parsed[g]) {
          ids.push(f.id);
          const entry = byId.get(f.id);
          if (entry) entry.chunks.add(key);
          else {
            byId.set(f.id, { group: g, feature: f, chunks: new Set([key]) });
            addObstacles(g, f);
          }
        }
      }
      chunks.set(key, ids);
      dirty = true;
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
