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
import { arcLengths } from './street-geometry.js';

export const BRIDGE_PROFILE = {
  /** Estimated visual deck height per OSM layer, not a surveyed elevation (m). */
  heightM: 3,
  /** Maximum length of a ramp along the way (m). */
  rampM: 12,
};

const cache = new WeakMap();
function smooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

/**
 * Profiles for elevated ways. Same-level ways sharing a node form one deck: their
 * shared ends do not descend. Other ends rise from ground to a level middle section.
 * @param {any[]} roads
 * @returns {Map<any, { arcs: Float32Array, length: number, start: number, end: number, startHeight: number, endHeight: number }>}
 */
export function bridgeProfiles(roads) {
  let profiles = cache.get(roads);
  if (profiles) return profiles;
  profiles = new Map();
  const nodes = new Map();
  for (const road of roads) {
    const level = road.layer || (road.bridge ? 1 : 0);
    if (level <= 0 || road.tunnel || !road.nodes) continue;
    for (const node of road.nodes) {
      let byLevel = nodes.get(node);
      if (!byLevel) nodes.set(node, (byLevel = new Map()));
      let ways = byLevel.get(level);
      if (!ways) byLevel.set(level, (ways = new Set()));
      ways.add(road);
    }
  }
  for (const road of roads) {
    const level = road.layer || (road.bridge ? 1 : 0);
    if (level <= 0 || road.tunnel || road.points.length < 4) continue;
    const arcs = arcLengths(road.points);
    const length = arcs[arcs.length - 1];
    if (!length) continue;
    const n = road.nodes;
    const baseAt = (node) => {
      const byLevel = nodes.get(node);
      if (!byLevel) return 0;
      if ((byLevel.get(level)?.size || 0) > 1 || (n.length > 1 && n[0] === n[n.length - 1])) return 1;
      let lower = 0;
      for (const [otherLevel, ways] of byLevel) {
        if (otherLevel === level || !ways.size) continue;
        if (otherLevel > level) return 1;
        lower = Math.max(lower, otherLevel);
      }
      return lower / level;
    };
    const startHeight = n?.length ? baseAt(n[0]) : 0;
    const endHeight = n?.length ? baseAt(n[n.length - 1]) : 0;
    const starts = startHeight < 1;
    const ends = endHeight < 1;
    const ramp = Math.min(BRIDGE_PROFILE.rampM, length / (starts && ends ? 3 : 2));
    profiles.set(road, { arcs, length, start: starts ? ramp : 0, end: ends ? ramp : 0, startHeight, endHeight });
  }
  cache.set(roads, profiles);
  return profiles;
}

/**
 * Height as a fraction of the deck height at an arc distance.
 * @param {{ length: number, start: number, end: number, startHeight: number, endHeight: number }} profile
 * @param {number} distance meters from the first point
 * @returns {number}
 */
export function bridgeHeight(profile, distance) {
  const up = profile.start ? profile.startHeight + (1 - profile.startHeight) * smooth(distance / profile.start) : 1;
  const down = profile.end ? profile.endHeight + (1 - profile.endHeight) * smooth((profile.length - distance) / profile.end) : 1;
  return Math.min(up, down);
}
