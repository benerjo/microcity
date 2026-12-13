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
 * Uniform grid of static line segments (building edges, later walls/water).
 * Each segment belongs to an owner (feature id) so a feature's segments can be
 * removed when its last chunk unloads. Slots of removed segments are reused.
 */

export const GRID_CONFIG = { cellSize: 16 };

/** Cell keys wrap every 32768 cells (524 km at 16 m): a key stays a small integer (no
 * boxed number per lookup), and cells that far apart never meet on the island. */
const WRAP = 0x7fff;

/** @param {number} [cellSize] */
export function createSegmentGrid(cellSize = GRID_CONFIG.cellSize) {
  /** Flat x1, y1, x2, y2 per segment. */
  const coords = [];
  const alive = [];
  const stamps = [];
  const free = [];
  /** @type {Map<number, number[]>} */
  const cells = new Map();
  /** @type {Map<string, number[]>} */
  const owners = new Map();
  let stamp = 0;
  let count = 0;

  const cellOf = (v) => Math.floor(v / cellSize);
  const keyOf = (cx, cy) => (cx & WRAP) * 32768 + (cy & WRAP);

  function forCells(i, fn) {
    const x1 = coords[i * 4], y1 = coords[i * 4 + 1], x2 = coords[i * 4 + 2], y2 = coords[i * 4 + 3];
    const cx0 = cellOf(Math.min(x1, x2)), cx1 = cellOf(Math.max(x1, x2));
    const cy0 = cellOf(Math.min(y1, y2)), cy1 = cellOf(Math.max(y1, y2));
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) fn(keyOf(cx, cy));
  }

  function addSegment(owner, x1, y1, x2, y2) {
    if (x1 === x2 && y1 === y2) return -1;
    const i = free.length ? free.pop() : alive.length;
    coords[i * 4] = x1;
    coords[i * 4 + 1] = y1;
    coords[i * 4 + 2] = x2;
    coords[i * 4 + 3] = y2;
    alive[i] = true;
    stamps[i] = 0;
    forCells(i, (k) => {
      let list = cells.get(k);
      if (!list) cells.set(k, (list = []));
      list.push(i);
    });
    let own = owners.get(owner);
    if (!own) owners.set(owner, (own = []));
    own.push(i);
    count++;
    return i;
  }

  return {
    coords,
    /** Number of live segments. */
    get size() { return count; },

    addSegment,

    /** Add every edge of a flat polyline [x0, y0, x1, y1, ...]. */
    addPolyline(owner, pts) {
      for (let j = 0; j + 3 < pts.length; j += 2) addSegment(owner, pts[j], pts[j + 1], pts[j + 2], pts[j + 3]);
    },

    /** @param {string} owner */
    removeOwner(owner) {
      const own = owners.get(owner);
      if (!own) return;
      for (const i of own) {
        forCells(i, (k) => {
          const list = cells.get(k);
          const at = list.indexOf(i);
          if (at >= 0) list.splice(at, 1);
          if (!list.length) cells.delete(k);
        });
        alive[i] = false;
        free.push(i);
        count--;
      }
      owners.delete(owner);
    },

    /**
     * Indices of live segments in cells overlapping the rectangle (each once).
     * @param {number[]} [out] reused output array
     */
    query(minX, minY, maxX, maxY, out = []) {
      out.length = 0;
      stamp++;
      const cx0 = cellOf(minX), cx1 = cellOf(maxX), cy0 = cellOf(minY), cy1 = cellOf(maxY);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const list = cells.get(keyOf(cx, cy));
          if (!list) continue;
          for (const i of list) {
            if (stamps[i] === stamp) continue;
            stamps[i] = stamp;
            out.push(i);
          }
        }
      }
      return out;
    },
  };
}
