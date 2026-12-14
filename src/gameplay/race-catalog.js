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
 * Hand-picked races. Only waypoints are stored ([lat, lon], each within ROUTE_CONFIG.snapM
 * of a drivable road): the route between them is computed on the road graph at race
 * time, and the name comes from the OSM roads it uses (race-route.js routeName).
 * `region` matches the map: a static region name, or "fixture:<name>" for test fixtures.
 */
import { hasRaceCategory, raceCategoryName } from './race-categories.js';

/**
 * @typedef {{ id: string, region: string, town: string, type: 'sprint'|'circuit',
 *   mode: 'street'|'closed', laps?: number, rivals?: number, waypoints: [number, number][],
 *   tour?: boolean, name?: string, tier?: number, lengthM?: number, category?: string,
 *   enduranceClass?: string }} RaceDef
 * lengthM: length of a generated race (all laps), known at build time
 * mode: street race (police, traffic, wanted level) or closed roads (barriers, spectators)
 * tier: 1 (default), 2 or 3: prize money and entry fee; a tier is unlocked by podiums
 *   in the tier below (economy.js)
 * tour: a long race whose route is pre-computed (data/regions/<region>/tours/<id>.json);
 *   its progress is saved, so it can be continued later
 */

/** @type {RaceDef[]} */
export const RACES = [
  // Limassol
  { id: 'limassol-seafront', category: 'city-cars', mode: 'street', region: 'cyprus', town: 'Limassol', type: 'sprint',
    waypoints: [[34.67165, 33.04227], [34.67798, 33.05053], [34.68443, 33.06009], [34.68736, 33.06591]] },
  { id: 'limassol-old-town', category: 'city-cars', tier: 2, mode: 'closed', region: 'cyprus', town: 'Limassol', type: 'circuit', laps: 2,
    waypoints: [[34.67900, 33.04105], [34.68674, 33.03747], [34.68505, 33.04413], [34.68115, 33.04340]] },
  // Nicosia
  { id: 'nicosia-walls', category: 'city-cars', mode: 'street', region: 'cyprus', town: 'Nicosia', type: 'sprint',
    waypoints: [[35.17319, 33.35208], [35.16341, 33.35567], [35.16538, 33.36791]] },
  { id: 'nicosia-centre', category: 'light-sports', tier: 2, mode: 'closed', region: 'cyprus', town: 'Nicosia', type: 'circuit', laps: 1,
    waypoints: [[35.16869, 33.36075], [35.16538, 33.36791], [35.16258, 33.37398], [35.17183, 33.37395]] },
  // Larnaca
  { id: 'larnaca-coast', category: 'light-sports', mode: 'closed', region: 'cyprus', town: 'Larnaca', type: 'sprint',
    waypoints: [[34.92825, 33.63693], [34.91764, 33.63784], [34.90924, 33.62942]] },
  { id: 'larnaca-centre', category: 'city-cars', tier: 2, mode: 'street', region: 'cyprus', town: 'Larnaca', type: 'circuit', laps: 1,
    waypoints: [[34.91700, 33.62788], [34.91128, 33.61867], [34.91108, 33.63158]] },
  // Paphos
  { id: 'paphos-europis', category: 'city-cars', mode: 'street', region: 'cyprus', town: 'Paphos', type: 'sprint',
    waypoints: [[34.76080, 32.43613], [34.75606, 32.42479], [34.75548, 32.41875], [34.75606, 32.41564]] },
  { id: 'paphos-tombs', category: 'light-sports', tier: 2, mode: 'closed', region: 'cyprus', town: 'Paphos', type: 'circuit', laps: 1,
    waypoints: [[34.76896, 32.41052], [34.76712, 32.42039], [34.76432, 32.41304]] },
  // Famagusta
  { id: 'famagusta-boulevards', category: 'muscle', tier: 3, mode: 'closed', region: 'cyprus', town: 'Famagusta', type: 'sprint',
    waypoints: [[35.12234, 33.94856], [35.12053, 33.94082], [35.12108, 33.93513], [35.13003, 33.92798]] },
  // Kyrenia
  { id: 'kyrenia-harbour', category: 'light-sports', tier: 3, mode: 'street', region: 'cyprus', town: 'Kyrenia', type: 'sprint',
    waypoints: [[35.33914, 33.32042], [35.33279, 33.31973], [35.33031, 33.32431], [35.33289, 33.33457]] },
  // Tour of the island: ~470 km, routed at build time (tools/tours.json, region_tours.py).
  // Only the start is stored here; it must match the tour's first waypoint.
  { id: 'cyprus-tour', category: 'endurance', enduranceClass: 'grand-tourers', tier: 3, mode: 'street', region: 'cyprus', town: 'Cyprus', type: 'circuit', laps: 1,
    tour: true, name: 'Tour of Cyprus', waypoints: [[34.68919, 33.07119]] },
  // Test fixture (Paris, Marais)
  { id: 'fixture-marais', category: 'city-cars', mode: 'street', region: 'fixture:paris-small', town: 'Marais', type: 'sprint',
    waypoints: [[48.85815, 2.36448], [48.85550, 2.36364], [48.85583, 2.36850], [48.85939, 2.36763]] },
  // Same streets the other way, closed roads (tests barriers and spectators offline).
  { id: 'fixture-marais-closed', category: 'city-cars', mode: 'closed', region: 'fixture:paris-small', town: 'Marais', type: 'sprint',
    waypoints: [[48.85939, 2.36763], [48.85583, 2.36850], [48.85550, 2.36364], [48.85815, 2.36448]] },
];

/**
 * Races of a map.
 * @param {string} region static region name or "fixture:<name>"
 * @param {RaceDef[]} [races]
 * @returns {RaceDef[]}
 */
export function racesFor(region, races = RACES) {
  return races.filter((r) => r.region === region);
}

/**
 * Add the town races generated at build time (tools/region_races.py, races.json) to a
 * map's race list, in place: each one after the last race of its town, the known ids
 * and malformed entries skipped. The list is shared (menu, career, race session), so it
 * is changed, not replaced.
 * @param {RaceDef[]} races the map's races @param {{ races?: any[] }} doc @param {string} region
 * @returns {number} races added
 */
export function addGeneratedRaces(races, doc, region) {
  let added = 0;
  for (const r of doc?.races || []) {
    const ok = r && typeof r.id === 'string' && r.region === region && typeof r.town === 'string'
      && (r.type === 'sprint' || r.type === 'circuit') && (r.mode === 'street' || r.mode === 'closed')
      && hasRaceCategory(r)
      && Array.isArray(r.waypoints) && r.waypoints.length >= (r.type === 'circuit' ? 3 : 2)
      && r.waypoints.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (!ok || races.some((x) => x.id === r.id)) continue;
    const def = {
      id: r.id, region, town: r.town, type: r.type, mode: r.mode, tier: Math.max(1, Math.min(3, r.tier | 0 || 1)),
      category: r.category, ...(r.category === 'endurance' ? { enduranceClass: r.enduranceClass } : {}),
      laps: Math.max(1, r.laps | 0 || 1), waypoints: r.waypoints,
      ...(typeof r.name === 'string' ? { name: r.name } : {}),
      ...(Number.isFinite(r.lengthM) ? { lengthM: r.lengthM } : {}),
    };
    let at = races.length;
    for (let i = races.length - 1; i >= 0; i--) if (races[i].town === r.town) { at = i + 1; break; }
    if (at === races.length) {
      // A new town: before the tours (they close the list).
      const tour = races.findIndex((x) => x.tour);
      if (tour >= 0) at = tour;
    }
    races.splice(at, 0, def);
    added++;
  }
  return added;
}

/**
 * Title of a race before it is routed (start menu): its name, or the town and the rest
 * of its id ("limassol-old-town" -> "Limassol · Old town").
 * @param {RaceDef} def @returns {string}
 */
export function raceTitle(def) {
  if (def.name) return def.name;
  const town = def.town.toLowerCase().replace(/\s+/g, '-');
  const rest = (def.id.startsWith(`${town}-`) ? def.id.slice(town.length + 1) : def.id).replace(/-/g, ' ');
  return `${def.town} · ${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
}

/**
 * Kind of a race in a few words: "Street race · sprint", "Closed roads · circuit, 2 laps".
 * @param {RaceDef} def @returns {string}
 */
export function raceKind(def) {
  const mode = def.mode === 'closed' ? 'Closed roads' : 'Street race';
  const laps = def.type === 'circuit' && (def.laps || 1) > 1 ? `, ${def.laps} laps` : '';
  return `${raceCategoryName(def)} · ${mode} · ${def.tour ? 'island tour, progress saved' : def.type + laps}`;
}
