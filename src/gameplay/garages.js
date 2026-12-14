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
 * Dealers, workshops and towns of a map (tools/region_garages.py: garages.json,
 * towns.json; fixtures: FIXTURE_GARAGES), turned into the discovery career's places
 * (gameplay/discovery.js) with the homes and the race starts. Pure (no DOM).
 */

import { makerOf } from './makers.js';

/**
 * @typedef {{ id: string, kind: 'dealer' | 'workshop', name: string, town: string, lat: number, lon: number,
 *   entry: [number, number, number], brand?: string, tuning?: boolean, maker?: string, used?: boolean,
 *   hidden?: boolean }} Garage
 *   entry: [lat, lon, heading] on the nearest drivable road (the forecourt); maker: the car
 *   maker a dealer sells (gameplay/makers.js), used: a used lot, hidden: never revealed by
 *   a home bought nearby (Ostro)
 * @typedef {{ name: string, kind: 'city' | 'town' | 'village', lat: number, lon: number }} Town
 */

/** Offline maps: a workshop (a tuning shop), an Aphra dealer and a used lot on the Marais race streets. */
export const FIXTURE_GARAGES = {
  'fixture:paris-small': {
    garages: [
      { id: 'w-fixture', kind: 'workshop', name: 'Workshop', town: 'Marais', lat: 48.85550, lon: 2.36364, entry: [48.85550, 2.36364, 0], tuning: true },
      { id: 'd-fixture', kind: 'dealer', name: 'Car dealer', town: 'Marais', lat: 48.85761, lon: 2.36806, entry: [48.85761, 2.36806, 0], maker: 'aphra' },
      { id: 'd-fixture-used', kind: 'dealer', name: 'Car dealer', town: 'Marais', lat: 48.85566, lon: 2.36607, entry: [48.85566, 2.36607, 0], used: true },
    ],
    towns: [{ name: 'Marais', kind: 'town', lat: 48.8572, lon: 2.3650 }],
  },
};

/** Used lots' colour metadata; makers' dealers use their first palette colour. */
const USED_LOT_COLOUR = '#8d939b';

/** What the player sees of a garage (never the real shop's name or brand). */
export function garageLabel(g) {
  if (g.kind === 'dealer') return g.used ? 'Used cars' : g.maker ? `${makerOf(g.maker).name} dealer` : 'Car dealer';
  return g.tuning ? 'Tuning shop' : 'Workshop';
}

/**
 * Every place of the discovery career on a map, in world meters.
 * @param {{ garages: Garage[], towns: Town[] }} data
 * @param {{ id: string, name: string, town: string, lat: number, lon: number }[]} homes properties of the map
 * @param {{ id: string, town?: string, waypoints: number[][] }[]} races races of the map
 * @param {{ toWorld: (lat: number, lon: number) => { x: number, y: number } }} projection
 * @returns {import('./discovery.js').Place[]}
 */
export function placesOf(data, homes, races, projection) {
  const out = [];
  for (const g of data.garages) {
    const [lat, lon] = g.entry || [g.lat, g.lon];
    const colour = g.maker ? makerOf(g.maker).palette[0] : g.used ? USED_LOT_COLOUR : undefined;
    out.push({ id: `g:${g.id}`, kind: g.kind, ...projection.toWorld(lat, lon), label: garageLabel(g), town: g.town, garage: g,
      ...(colour ? { colour } : {}), ...(g.hidden ? { hidden: true } : {}) });
  }
  for (const h of homes) out.push({ id: `home:${h.id}`, kind: 'home', ...projection.toWorld(h.lat, h.lon), label: h.name, town: h.town, property: h });
  for (const r of races) out.push({ id: `race:${r.id}`, kind: 'race', ...projection.toWorld(r.waypoints[0][0], r.waypoints[0][1]), label: '', town: r.town || '', race: r });
  for (const t of data.towns) {
    if (t.kind === 'village') continue;
    out.push({ id: `town:${t.name}`, kind: 'town', ...projection.toWorld(t.lat, t.lon), label: t.name, town: t.name, city: t.kind === 'city' });
  }
  return out;
}
