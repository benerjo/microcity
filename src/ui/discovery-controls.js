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
 * The discovery career in the running game (M21): the map's places (gameplay/garages.js
 * placesOf) found by driving near them (gameplay/discovery.js), a toast for each, the
 * first visit of a town and the share of the island explored paid, the map around a
 * home revealed when it is bought (and around the starter home at the first drive).
 */
import { createDiscovery, initialCityDealers, townReward, exploredRewards, nearestService, DISCOVERY } from '../gameplay/discovery.js';
import { placesOf } from '../gameplay/garages.js';
import { formatMoney } from '../gameplay/economy.js';

export const DISCOVERY_UI = {
  /** Faster than this (m/s) the car is on an open road: places are found farther. */
  openRoadSpeed: 20,
  /** The explored share is checked this often (s). */
  exploreEveryS: 2,
  /** Stop within this distance of a forecourt (m), below this speed (m/s). */
  forecourtM: 10,
  forecourtMaxSpeed: 9,
};

/**
 * @param {{ career: any, careerControls: any, region: string, races: any[],
 *   properties: import('../gameplay/properties.js').Property[],
 *   raceTitle: (def: any) => string, flash: (text: string, s?: number, cls?: string) => void }} deps
 */
export function createDiscoveryControls({ career, careerControls, region, races, properties, raceTitle, flash }) {
  /** @type {ReturnType<typeof createDiscovery> | null} */
  let disc = null;
  /** @type {import('../gameplay/discovery.js').Place[]} */
  let places = [];
  let projection = null;
  let landChunks = 0;
  let checkIn = 0;
  let exploreIn = 0;

  function save() {
    const text = disc?.take();
    if (text !== null && text !== undefined) career.setFound(region, text);
    const visited = disc?.takeVisited();
    if (visited !== null && visited !== undefined) career.setVisited(region, visited);
  }

  /** Found within `radius` of a place, and the map around it explored. */
  function revealAround(x, y) {
    if (!disc || !projection) return [];
    const found = disc.reveal(x, y, DISCOVERY.revealM);
    const r = DISCOVERY.revealM;
    const nw = projection.toGeo(x - r, y - r), se = projection.toGeo(x + r, y + r);
    const ex = careerControls.explored;
    if (ex.markRect(se.lat, nw.lon, nw.lat, se.lon)) career.setExplored(region, ex.take());
    save();
    return found;
  }

  /** Homes owned but never revealed (the starter home of a new career): the places around. */
  function revealOwned() {
    for (const p of places) {
      if (p.kind !== 'home' || !career.owns(p.property.id) || disc.has(p.id)) continue;
      revealAround(p.x, p.y);
      save();
    }
  }

  function what(p) {
    if (p.kind === 'race') return `race ${raceTitle(p.race)}`;
    if (p.kind === 'police') return p.label;
    if (p.kind === 'home') return `${p.label}, ${p.town} · for sale ${formatMoney(p.property.price)}`;
    return `${p.label}, ${p.town}`;
  }

  return {
    /**
     * A new game session: load the map's garages and towns, rebuild the places.
     * @param {any} proj @param {any} source
     */
    setSession(proj, source) {
      projection = proj;
      disc = null;
      places = [];
      landChunks = source?.landChunks || 0;
      Promise.all([
        Promise.resolve(source?.loadGarages ? source.loadGarages() : { garages: [], towns: [] })
          .catch((err) => { console.warn('Garages unavailable:', err); return { garages: [], towns: [] }; }),
        Promise.resolve(source?.loadStations ? source.loadStations() : [])
          .catch((err) => { console.warn('Police stations unavailable:', err); return []; }),
      ]).then(([data, stations]) => {
        if (projection !== proj) return;
        places = placesOf(data, properties.filter((p) => p.region === region), races, proj);
        for (const [lat, lon, name] of stations) {
          places.push({ id: `police:${lat}:${lon}`, kind: 'police', label: name, ...proj.toWorld(lat, lon) });
        }
        disc = createDiscovery(places, career.foundOf(region), DISCOVERY, career.visitedOf(region));
        if (region === 'cyprus' && !career.initialDealersRevealed) {
          const cities = source?.region?.places || [];
          const dealers = initialCityDealers(places, cities.map((p) => proj.toWorld(p.lat, p.lon)));
          if (cities.length === 6 && dealers.length === cities.length) {
            for (const dealer of dealers) disc.revealPlace(dealer);
            save();
            career.markInitialDealersRevealed();
          } else {
            console.warn('Cannot reveal the initial city dealers: incomplete city or dealer data');
          }
        }
        revealOwned();
      });
    },

    /** Every simulation step while driving freely. @param {any} car @param {number} dt */
    update(car, dt) {
      if (!disc || !car) return;
      if ((checkIn -= dt) <= 0) {
        checkIn = DISCOVERY.checkEveryS;
        for (const p of disc.near(car.x, car.y, Math.abs(car.speed) > DISCOVERY_UI.openRoadSpeed)) {
          if (p.kind === 'town') {
            const money = townReward(p);
            career.reward(money);
            flash(`Welcome to ${p.label} · first visit +${formatMoney(money)}`, 4, 'good');
          } else {
            flash(`Discovered: ${what(p)}`, 4);
          }
        }
        save();
      }
      if ((exploreIn -= dt) <= 0 && landChunks) {
        exploreIn = DISCOVERY_UI.exploreEveryS;
        const share = careerControls.explored.keys.size / landChunks;
        for (const r of exploredRewards(share, career.exploreStepsOf(region))) {
          career.reward(r.money, r.paint, { region, step: r.step });
          flash(`Island ${Math.round(r.share * 100)} % explored: +${formatMoney(r.money)} and the ${r.paint} paint`, 5, 'good');
        }
      }
    },

    /** A home was bought: the map and the places around it are revealed. */
    homeBought(property) {
      const p = places.find((q) => q.id === `home:${property.id}`);
      if (!p) return;
      const n = revealAround(p.x, p.y).length;
      if (n) flash(`${n} place${n > 1 ? 's' : ''} around ${property.name} added to the map`, 4);
    },

    /** Has a place been found? @param {string} id */
    has: (id) => !!disc?.has(id),
    visited: (id) => !!disc?.visited(id),
    /** Every place of the map (found or not). */
    get places() { return places; },

    /** The explored share of the island (0..1). */
    get exploredShare() { return landChunks ? careerControls.explored.keys.size / landChunks : 0; },

    /** The tow's destination: the nearest found workshop or owned home. */
    serviceNear(x, y) {
      return nearestService(places, (p) => (p.kind === 'workshop' && !!disc?.has(p.id)) || (p.kind === 'home' && career.owns(p.property.id)), x, y);
    },

    /** The found workshop (or dealer: kind) whose forecourt the car is stopped on, or null. */
    workshopAt(car, kind = 'workshop') {
      if (!disc || !car || Math.abs(car.speed) > DISCOVERY_UI.forecourtMaxSpeed) return null;
      const r = DISCOVERY_UI.forecourtM;
      for (const p of places) {
        if (p.kind !== kind || !disc.has(p.id)) continue;
        if (Math.abs(p.x - car.x) < r && Math.abs(p.y - car.y) < r && Math.hypot(p.x - car.x, p.y - car.y) < r) return p;
      }
      return null;
    },

    /**
     * The map screen's points of interest: the places found (dealers, workshops,
     * races, homes for sale; owned homes always), and "?" towns with something left.
     */
    mapPois() {
      const out = [];
      if (!disc) return out;
      const left = new Set();
      for (const p of places) if (p.kind !== 'town' && p.kind !== 'police' && !disc.has(p.id) && p.town) left.add(p.town);
      for (const p of places) {
        if (p.kind === 'police') continue;
        if (p.kind === 'town') {
          if (left.has(p.label)) out.push({ kind: 'unknown', x: p.x, y: p.y, label: `${p.label}: something left to find`, detail: '' });
          continue;
        }
        const mine = p.kind === 'home' && career.owns(p.property.id);
        if (!mine && !disc.has(p.id)) continue;
        out.push({ ...p, mine, visited: mine || disc.visited(p.id), id: p.id });
      }
      return out;
    },

    /** Found / total per kind, for the map's list ("Dealers 1/7"). */
    counts() {
      const c = {};
      for (const p of places) {
        if (p.kind === 'town' || p.kind === 'police') continue;
        const k = (c[p.kind] ||= { found: 0, total: 0 });
        k.total++;
        if (disc?.has(p.id) || (p.kind === 'home' && career.owns(p.property.id))) k.found++;
      }
      return c;
    },
  };
}
