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
 * Levels: which deck a car or a pedestrian is on where ways overlap (a bridge over a
 * road, a footbridge, a tunnel). The map is flat, so `level` is what keeps a car on an
 * overpass from hitting, braking for or knocking down what passes below. Pure (no DOM).
 *
 * Rule: off the raised ways everything is on the ground (0). Where ways of different
 * levels overlap, an entity follows the way best aligned with its heading, keeping its
 * level when a way of that level is about as well aligned. Ways end at their end node,
 * where a ramp joins its deck, so a car changes level there; a car on the road below a
 * bridge (crossing it) stays below, a car on the bridge stays on it.
 */

export const LEVELS_CONFIG = {
  cellM: 32,
  /** A way is under an entity within half its width + this (m). */
  marginM: 1.2,
  /** Pedestrians also walk the sidewalks: + this beside drivable ways (m). */
  sidewalkM: 2.5,
  /** Past its end node a way still counts this far (m). */
  endM: 0.5,
  /** The current level is kept unless another way is this much better aligned (cos). */
  keepAlign: 0.25,
};

/** Level of a way: its layer, else 1 for a bridge, -1 for a tunnel, else 0. */
export function roadLevel(road) {
  if (road.layer) return road.layer;
  return road.bridge ? 1 : road.tunnel ? -1 : 0;
}

/**
 * @param {typeof LEVELS_CONFIG} [config]
 */
export function createLevels(config = LEVELS_CONFIG) {
  /** cell key -> [road, segment index, ...] of every way in a cell with a raised way. */
  let cells = new Map();
  let builtFrom = null;
  /** Is there any way not at level 0? (Nothing to do otherwise.) */
  let anyRaised = false;

  const key = (cx, cy) => cx * 65536 + cy;

  /** Index the ways of the cells that hold at least one way off level 0. */
  function build(roads) {
    builtFrom = roads;
    cells = new Map();
    const raisedCells = new Set();
    const C = config.cellM;
    const each = (road, fn) => {
      const p = road.points, r = (road.width || 6) / 2 + config.marginM + config.sidewalkM;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const x0 = Math.floor((Math.min(p[i], p[i + 2]) - r) / C), x1 = Math.floor((Math.max(p[i], p[i + 2]) + r) / C);
        const y0 = Math.floor((Math.min(p[i + 1], p[i + 3]) - r) / C), y1 = Math.floor((Math.max(p[i + 1], p[i + 3]) + r) / C);
        for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) fn(key(cx, cy), i);
      }
    };
    for (const road of roads) if (roadLevel(road) !== 0) each(road, (k) => raisedCells.add(k));
    anyRaised = raisedCells.size > 0;
    if (!anyRaised) return;
    for (const road of roads) {
      each(road, (k, i) => {
        if (!raisedCells.has(k)) return;
        let list = cells.get(k);
        if (!list) cells.set(k, (list = []));
        list.push(road, i);
      });
    }
  }

  return {
    /** Rebuild the index when the road list changed (same array = no work). */
    update(roads) {
      if (roads !== builtFrom) build(roads);
    },

    /**
     * Level at (x, y) for an entity at `current` heading along `angle`.
     * Among the ways under it, the one best aligned with its heading wins (the road it
     * drives along, not the one it crosses over or under); its own level wins ties.
     * @param {boolean} [walking] pedestrian: walkable ways and sidewalks; else drivable ways
     * @returns {number}
     */
    levelAt(x, y, current = 0, walking = false, angle = 0) {
      if (!anyRaised) return 0;
      const list = cells.get(key(Math.floor(x / config.cellM), Math.floor(y / config.cellM)));
      if (!list) return 0;
      const hx = Math.cos(angle), hy = Math.sin(angle);
      let best = 0, bestAlign = -1, mineAlign = -1, raisedUnder = false;
      for (let k = 0; k < list.length; k += 2) {
        const road = list[k], i = list[k + 1];
        if (!walking && !road.drivable) continue;
        const p = road.points;
        const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
        const len = Math.hypot(dx, dy) || 1;
        const along = ((x - ax) * dx + (y - ay) * dy) / len;
        // A way stops at its end node (where the next way, maybe a deck, begins).
        if ((along < -config.endM && i === 0) || (along > len + config.endM && i + 4 >= p.length)) continue;
        const t = Math.max(0, Math.min(len, along));
        const d = Math.hypot(ax + (dx * t) / len - x, ay + (dy * t) / len - y);
        const reach = (road.width || 6) / 2 + config.marginM + (walking && road.drivable ? config.sidewalkM : 0);
        if (d > reach) continue;
        const lv = roadLevel(road);
        const align = Math.abs(dx * hx + dy * hy) / len;
        if (lv !== 0) raisedUnder = true;
        if (lv === current) mineAlign = Math.max(mineAlign, align);
        if (align > bestAlign) { bestAlign = align; best = lv; }
      }
      // Off every way: ground. Else the best aligned way, ours when about as good.
      if (!raisedUnder) return 0;
      if (mineAlign >= 0 && mineAlign >= bestAlign - config.keepAlign) return current;
      return best;
    },

    /**
     * Set `level` on every entity of the lists (cars, or pedestrians with walking).
     * @param {Iterable<any>} list
     */
    assign(list, walking = false) {
      for (const e of list) e.level = this.levelAt(e.x, e.y, e.level || 0, walking, e.angle || 0);
    },
  };
}

/** Same deck? (entities without a level are on the ground) */
export function sameLevel(a, b) {
  return (a.level || 0) === (b.level || 0);
}
