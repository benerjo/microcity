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
 * levels overlap, an entity follows the way best aligned with its heading, with a bonus
 * for the way it was on and for a way joined to it at a node near by (the road it
 * drives along, not one it crosses or one beside it below). Ways end at their end node,
 * where a ramp joins its deck, so a car changes level there; a car on the road below a
 * bridge stays below, a car on the bridge stays on it, even a flyover right above a
 * parallel road. Without the way it was on, its own level gets the bonus.
 */
import { motorRoadClass } from '../osm/classify.js';
import { BRIDGE_PROFILE, bridgeHeight, bridgeProfiles } from './bridge-profile.js';

export const LEVELS_CONFIG = {
  cellM: 32,
  /** A way is under an entity within half its width + this (m). */
  marginM: 1.2,
  /** Pedestrians also walk the sidewalks: + this beside drivable ways (m). */
  sidewalkM: 2.5,
  /** Past its end node a way still counts this far (m). */
  endM: 0.5,
  /** Bonus (cos) of the way the entity was on, or a way joined to it (its own level
   * when that way is not known). */
  keepAlign: 0.25,
  /** A way is joined to the previous one at a shared end node within this distance (m). */
  joinM: 25,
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
  let profiles = new Map();

  const key = (cx, cy) => cx * 65536 + cy;

  /** Does `road` share an end node of `prev` lying within joinM of (x, y)? */
  function joined(road, prev, x, y) {
    const n = prev.nodes, p = prev.points;
    if (!n || !road.nodes || n.length < 2) return false;
    for (let end = 0; end < 2; end++) {
      const k = end ? n.length - 1 : 0;
      if (Math.abs(p[2 * k] - x) > config.joinM || Math.abs(p[2 * k + 1] - y) > config.joinM) continue;
      if (road.nodes.includes(n[k])) return true;
    }
    return false;
  }

  /** Index the ways of the cells that hold at least one way off level 0. */
  function build(roads) {
    builtFrom = roads;
    cells = new Map();
    profiles = bridgeProfiles(roads);
    const C = config.cellM;
    const each = (road, fn) => {
      const p = road.points, r = (road.width || 6) / 2 + config.marginM + config.sidewalkM;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const x0 = Math.floor((Math.min(p[i], p[i + 2]) - r) / C), x1 = Math.floor((Math.max(p[i], p[i + 2]) + r) / C);
        const y0 = Math.floor((Math.min(p[i + 1], p[i + 3]) - r) / C), y1 = Math.floor((Math.max(p[i + 1], p[i + 3]) + r) / C);
        for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) fn(key(cx, cy), i, cx, cy);
      }
    };
    // The cells of the decks and one more all round: an entity knows the way it is on
    // before it reaches a deck.
    const raisedCells = new Set();
    for (const road of roads) {
      if (roadLevel(road) === 0) continue;
      each(road, (k, i, cx, cy) => {
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) raisedCells.add(key(cx + a, cy + b));
      });
    }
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
     * drives along, not the one it crosses over or under), the way it was on (`prev`)
     * and the ways joined to it first; without `prev`, its own level wins ties. The way
     * chosen is left in `lastRoad` (null off the raised places).
     * @param {boolean} [walking] pedestrian: walkable ways and sidewalks; else drivable ways
     * @param {any} [prev] the way the entity was on (the last `lastRoad`)
     * @returns {number}
     */
    levelAt(x, y, current = 0, walking = false, angle = 0, prev = null) {
      this.lastRoad = null;
      this.lastElevation = 0;
      if (!anyRaised) return 0;
      const list = cells.get(key(Math.floor(x / config.cellM), Math.floor(y / config.cellM)));
      if (!list) return 0;
      const hx = Math.cos(angle), hy = Math.sin(angle);
      let best = 0, bestScore = -1, bestRoad = null, bestIndex = 0, bestAlong = 0, raisedUnder = false;
      for (let k = 0; k < list.length; k += 2) {
        const road = list[k], i = list[k + 1];
        if (!walking && !road.drivable && !motorRoadClass(road.cls)) continue;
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
        if (lv !== 0) raisedUnder = true;
        let score = Math.abs(dx * hx + dy * hy) / len;
        if (prev ? road === prev || joined(road, prev, x, y) : lv === current) score += config.keepAlign;
        if (score > bestScore) {
          bestScore = score; best = lv; bestRoad = road; bestIndex = i; bestAlong = t;
        }
      }
      // Off the decks: ground (the way is kept). Else the best scored way.
      this.lastRoad = bestRoad;
      const profile = profiles.get(bestRoad);
      if (raisedUnder && best > 0 && profile) {
        this.lastElevation = BRIDGE_PROFILE.heightM * best *
          bridgeHeight(profile, profile.arcs[bestIndex / 2] + bestAlong);
      }
      return raisedUnder ? best : 0;
    },

    /** The way chosen by the last levelAt (null: far from any deck, or off every way). */
    lastRoad: null,
    /** Estimated visual height in meters, from the last levelAt. */
    lastElevation: 0,

    /**
     * Set `level` on every entity of the lists (cars, or pedestrians with walking).
     * @param {Iterable<any>} list
     */
    assign(list, walking = false) {
      for (const e of list) {
        e.level = this.levelAt(e.x, e.y, e.level || 0, walking, e.angle || 0, e.levelRoad || null);
        e.levelRoad = this.lastRoad;
        e.elevation = this.lastElevation;
      }
    },
  };
}

/** Same deck? (entities without a level are on the ground) */
export function sameLevel(a, b) {
  return (a.level || 0) === (b.level || 0);
}
