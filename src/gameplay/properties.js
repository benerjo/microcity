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
 * Properties for sale around the island. Each one is a garage holding `capacity` cars
 * and a home base: the start menu offers to start there, and stopping on its marker
 * opens the garage screen (switch, sell, repair and upgrade cars, buy new ones).
 * Positions are on a drivable road (the car stops on the marker).
 */

/**
 * @typedef {{ id: string, region: string, town: string, name: string, lat: number, lon: number,
 *   price: number, capacity: number, starter?: boolean }} Property
 *   starter: given to every career (a place to keep a second car and to repair)
 */

/** @type {Property[]} */
export const PROPERTIES = [
  { id: 'limassol-starter', region: 'cyprus', town: 'Limassol', name: 'Starter lock-up', lat: 34.67198, lon: 33.04062, price: 0, capacity: 1, starter: true },
  // Cheapest where the tier-1 races are (a home town: half fees, more prize money).
  { id: 'larnaca-garage', region: 'cyprus', town: 'Larnaca', name: 'Stasinou garage', lat: 34.91700, lon: 33.63592, price: 8000, capacity: 2 },
  { id: 'paphos-workshop', region: 'cyprus', town: 'Paphos', name: 'Workshop', lat: 34.75697, lon: 32.41306, price: 10000, capacity: 2 },
  { id: 'famagusta-lockup', region: 'cyprus', town: 'Famagusta', name: 'Old town lock-up', lat: 35.12511, lon: 33.94109, price: 15000, capacity: 3 },
  { id: 'nicosia-garage', region: 'cyprus', town: 'Nicosia', name: 'Tylliria Square garage', lat: 35.17267, lon: 33.36497, price: 18000, capacity: 3 },
  { id: 'kyrenia-garage', region: 'cyprus', town: 'Kyrenia', name: 'Harbour garage', lat: 35.34000, lon: 33.31909, price: 20000, capacity: 4 },
  { id: 'limassol-villa', region: 'cyprus', town: 'Limassol', name: 'Seaside villa', lat: 34.67498, lon: 33.04416, price: 34000, capacity: 5 },
  // Test fixture (Paris, Marais)
  { id: 'fixture-garage', region: 'fixture:paris-small', town: 'Marais', name: 'Marais garage', lat: 48.85583, lon: 2.36850, price: 3000, capacity: 2 },
];

/**
 * Properties of a map.
 * @param {string} region static region name or "fixture:<name>"
 * @param {Property[]} [list]
 */
export function propertiesFor(region, list = PROPERTIES) {
  return list.filter((p) => p.region === region);
}

/** @param {string} id @param {Property[]} [list] @returns {Property | null} */
export function propertyOf(id, list = PROPERTIES) {
  return list.find((p) => p.id === id) || null;
}

/** Ids of the properties every career gets for free. @param {Property[]} [list] */
export function starterProperties(list = PROPERTIES) {
  return list.filter((p) => p.starter).map((p) => p.id);
}
