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
 * The discovery career (M21): the places of the map (homes, dealers, workshops, race
 * starts, towns) are found by driving near them. What was found is saved in the career
 * per map; a town's first visit and the share of the island explored pay rewards.
 * Pure (no DOM): positions in world meters.
 */

export const DISCOVERY = {
  /** A place is found within this distance of the car (m)... */
  reachM: 80,
  /** Race flags are deliberately discovered closer than shops or homes. */
  raceReachM: 60,
  /** ...or this one on open roads (trunk, primary, motorway: driven fast). */
  openRoadReachM: 150,
  /** Entering a town (within this distance of its node, m) is its first visit. */
  townReachM: { city: 2000, town: 1000 },
  /** First visit of a town pays this; a district capital (place=city) more. */
  townReward: 250,
  cityReward: 500,
  /** Share of the land explored -> reward, and a special paint at each step. */
  exploredSteps: [[0.1, 1000, 'Explorer bronze'], [0.25, 2500, 'Explorer silver'], [0.5, 5000, 'Explorer gold'], [0.75, 10000, 'Island chrome']],
  /** Buying a home reveals the map and the places within this distance (m). */
  revealM: 1500,
  /** Checked this often while driving (s). */
  checkEveryS: 0.25,
  /** Maximum distance of an initial dealer from its city center (m). */
  cityDealerReachM: 6000,
};

/**
 * @typedef {{ id: string, kind: 'home' | 'dealer' | 'workshop' | 'race' | 'town' | 'police', x: number, y: number,
 *   label: string, town?: string, city?: boolean, hidden?: boolean, colour?: string }} Place
 *   id: unique on the map ("home:<property id>", "race:<race id>", "g:<garage id>",
 *   "town:<name>"); city: a town that is a district capital; hidden: only found by
 *   driving past (never revealed); colour: a dealer's maker colour
 */

/** Saved text <-> set of ids ("id1|id2|..."). */
export function decodeFound(text) {
  return new Set(text ? text.split('|').filter(Boolean) : []);
}
/** @param {Set<string>} ids */
export function encodeFound(ids) {
  return [...ids].sort().join('|');
}

/**
 * Select the nearest distinct non-hidden dealer to each city center.
 * @param {Place[]} places @param {{ x: number, y: number }[]} cities
 * @returns {Place[]}
 */
export function initialCityDealers(places, cities) {
  const selected = [];
  for (const city of cities) {
    let best = null, bestD = Infinity;
    for (const p of places) {
      if (p.kind !== 'dealer' || p.hidden || selected.includes(p)) continue;
      const d = Math.hypot(p.x - city.x, p.y - city.y);
      if (d <= DISCOVERY.cityDealerReachM && (d < bestD || (d === bestD && p.id < best.id))) { best = p; bestD = d; }
    }
    if (best) selected.push(best);
  }
  return selected;
}

/**
 * @param {Place[]} places @param {string} [saved] the career's text for this map
 * @param {typeof DISCOVERY} [config]
 * @param {string} [savedVisits] places actually approached
 */
export function createDiscovery(places, saved = '', config = DISCOVERY, savedVisits = '') {
  const found = decodeFound(saved);
  const visited = decodeFound(savedVisits);
  let dirty = false;
  let visitsDirty = false;
  const reach = (p, open) => (p.kind === 'town'
    ? (p.city ? config.townReachM.city : config.townReachM.town)
    : p.kind === 'race' ? config.raceReachM
      : open ? config.openRoadReachM : config.reachM);

  return {
    places,
    /** @param {string} id */
    has: (id) => found.has(id),
    /** @param {string} id */
    visited: (id) => visited.has(id),
    get count() { return found.size; },
    /** Reveal one known place without revealing its neighbours. @param {Place} place */
    revealPlace(place) {
      if (!places.includes(place) || place.hidden || found.has(place.id)) return false;
      found.add(place.id);
      dirty = true;
      return true;
    },
    /**
     * Places newly within reach of a point.
     * @param {number} x @param {number} y @param {boolean} [openRoad] the car is on an open road
     * @returns {Place[]}
     */
    near(x, y, openRoad = false) {
      let out = null;
      for (const p of places) {
        const r = reach(p, openRoad);
        const dx = p.x - x, dy = p.y - y;
        if (dx * dx + dy * dy > r * r) continue;
        if (p.kind !== 'town' && !visited.has(p.id)) {
          visited.add(p.id);
          visitsDirty = true;
        }
        if (p.kind === 'police') continue;
        if (found.has(p.id)) continue;
        found.add(p.id);
        dirty = true;
        (out ||= []).push(p);
      }
      return out || [];
    },
    /**
     * Every place within `radius` of a point is found (a home bought), except towns
     * and dealers, which are found by driving.
     * @returns {Place[]} the new ones
     */
    reveal(x, y, radius) {
      const out = [];
      for (const p of places) {
        if (found.has(p.id) || p.kind === 'town' || p.kind === 'police' || p.kind === 'dealer' || p.hidden) continue;
        if (Math.hypot(p.x - x, p.y - y) > radius) continue;
        found.add(p.id);
        dirty = true;
        out.push(p);
      }
      return out;
    },
    /** The text to save when something changed, else null. */
    take() {
      if (!dirty) return null;
      dirty = false;
      return encodeFound(found);
    },
    /** Visited places to save when changed, else null. */
    takeVisited() {
      if (!visitsDirty) return null;
      visitsDirty = false;
      return encodeFound(visited);
    },
  };
}

/**
 * Reward of a town's first visit. @param {Place} p
 */
export function townReward(p, config = DISCOVERY) {
  return p.city ? config.cityReward : config.townReward;
}

/**
 * Exploration steps newly reached: those with a share at most `share`, after the
 * `paid` first ones.
 * @param {number} share explored land share 0..1 @param {number} paid steps already paid
 * @returns {{ step: number, share: number, money: number, paint: string }[]}
 */
export function exploredRewards(share, paid, config = DISCOVERY) {
  const out = [];
  for (let i = paid; i < config.exploredSteps.length; i++) {
    const [s, money, paint] = config.exploredSteps[i];
    if (share < s) break;
    out.push({ step: i + 1, share: s, money, paint });
  }
  return out;
}

/**
 * The tow's destination: the nearest found workshop or owned home to a point.
 * @param {Place[]} places @param {(p: Place) => boolean} usable found workshop or owned home
 * @param {number} x @param {number} y
 * @returns {{ place: Place, d: number } | null}
 */
export function nearestService(places, usable, x, y) {
  let best = null;
  for (const p of places) {
    if (!usable(p)) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (!best || d < best.d) best = { place: p, d };
  }
  return best;
}
