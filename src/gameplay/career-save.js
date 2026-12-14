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
import { CAR_MODELS, CARS_CONFIG, UPGRADES } from './cars.js';
import { LEGACY_MODELS, SPECIAL_PAINTS } from './makers.js';

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonnegative = (v) => Number.isFinite(v) && v >= 0;
const integer = (v) => Number.isSafeInteger(v) && v >= 0;
const optional = (v, valid) => v === undefined || valid(v);
const dictionary = (v, valid) => object(v) && Object.values(v).every(valid);
const strings = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');

function validCar(c) {
  if (!object(c) || !integer(c.id) || c.id === 0 || typeof c.model !== 'string'
    || (!CAR_MODELS.some((m) => m.id === c.model) && !Object.hasOwn(LEGACY_MODELS, c.model))
    || !dictionary(c.upgrades, (v) => integer(v) && v <= CARS_CONFIG.upgradeMax)
    || !Object.keys(c.upgrades).every((key) => Object.hasOwn(UPGRADES, key))
    || !nonnegative(c.damage) || c.damage > 1 || !(c.garage === null || typeof c.garage === 'string')
    || !optional(c.wear, (v) => Number.isFinite(v) && v > 0 && v <= 1)
    || !optional(c.price, nonnegative)
    || !optional(c.livery, (v) => typeof v === 'boolean')
    || !optional(c.wheels, (v) => typeof v === 'boolean')
    || !optional(c.paint, (v) => (integer(v) && v < 6) || (typeof v === 'string' && Object.hasOwn(SPECIAL_PAINTS, v)))) return false;
  return true;
}

/**
 * Validate every career field consumed by the game. Later optional fields may be absent
 * from old version-1 saves and are initialized by the career loader.
 * @param {unknown} data @returns {boolean}
 */
export function validCareerSave(data) {
  const d = data;
  if (!object(d) || d.version !== 1 || !nonnegative(d.money) || !nonnegative(d.earned)
    || !Array.isArray(d.cars) || !d.cars.length || !d.cars.every(validCar)
    || d.cars.filter((c) => c.garage === null).length !== 1
    || new Set(d.cars.map((c) => c.id)).size !== d.cars.length
    || !integer(d.nextCarId) || d.cars.some((c) => c.id >= d.nextCarId)
    || !strings(d.properties) || new Set(d.properties).size !== d.properties.length
    || d.cars.some((c) => c.garage !== null && !d.properties.includes(c.garage))
    || !dictionary(d.bestPositions, (v) => integer(v) && v > 0)) return false;
  if (!optional(d.starterGiven, (v) => typeof v === 'boolean')
    || !optional(d.introSeen, (v) => typeof v === 'boolean')
    || !optional(d.driveHintSeen, (v) => typeof v === 'boolean')
    || !optional(d.initialDealersRevealed, (v) => typeof v === 'boolean')
    || !optional(d.rentTimeS, nonnegative)
    || !optional(d.medals, (v) => dictionary(v, (m) => integer(m) && m >= 1 && m <= 3))
    || !optional(d.targets, (v) => dictionary(v, (t) => Array.isArray(t) && t.length === 3 && t.every(nonnegative)))
    || !optional(d.explored, (v) => dictionary(v, (s) => typeof s === 'string'))
    || !optional(d.found, (v) => dictionary(v, (s) => typeof s === 'string'))
    || !optional(d.visited, (v) => dictionary(v, (s) => typeof s === 'string'))
    || !optional(d.exploreSteps, (v) => dictionary(v, integer))
    || !optional(d.paints, (v) => strings(v) && v.every((s) => Object.hasOwn(SPECIAL_PAINTS, s)))) return false;
  return d.lastPlace === undefined || d.lastPlace === null || (object(d.lastPlace)
    && typeof d.lastPlace.region === 'string' && Number.isFinite(d.lastPlace.lat) && Math.abs(d.lastPlace.lat) <= 90
    && Number.isFinite(d.lastPlace.lon) && Math.abs(d.lastPlace.lon) <= 180
    && optional(d.lastPlace.heading, Number.isFinite)
    && optional(d.lastPlace.resume, (v) => ['home', 'here'].includes(v)));
}
