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
import { modelOf } from './cars.js';
import { makerOf } from './makers.js';

/** Fixed model classes used by race entry rules and rival rosters. */
export const RACE_CLASSES = {
  'city-cars': {
    name: 'City cars',
    models: ['aphra-pulce', 'elaia-kokki', 'aphra-strada', 'elaia-lumo', 'aphra-sprint', 'halcyon-zefiro'],
  },
  'light-sports': {
    name: 'Light sports',
    models: ['aphra-sprint', 'halcyon-zefiro', 'halcyon-brisa', 'halcyon-vela', 'halcyon-piuma', 'aetos-ala', 'elaia-lumo'],
  },
  '4x4': {
    name: '4x4',
    models: ['karavi-petra', 'karavi-mulo', 'karavi-atlas', 'karavi-skiron', 'karavi-evo'],
  },
  muscle: {
    name: 'Muscle',
    models: ['talos-arges', 'talos-brontes', 'talos-steropes'],
  },
  'grand-tourers': {
    name: 'Grand tourers',
    models: ['meridian-viaggio', 'meridian-corsa', 'meridian-imperio', 'meridian-orizzonte', 'elaia-aura'],
  },
  supercars: {
    name: 'Supercars',
    models: ['aetos-ala', 'aetos-aquila', 'aetos-aquila-r', 'elaia-astrapi', 'ostro-libeccio', 'ostro-tramontana'],
  },
};

export const RACE_TARGETS = {
  'city-cars': 14,
  'light-sports': 14,
  '4x4': 12,
  muscle: 8,
  'grand-tourers': 10,
  supercars: 10,
  endurance: 12,
};

/** @param {unknown} def */
export function hasRaceCategory(def) {
  if (!def || typeof def !== 'object') return false;
  const race = /** @type {{ category?: string, enduranceClass?: string }} */ (def);
  if (race.category === 'endurance') return !!RACE_CLASSES[race.enduranceClass];
  return !!RACE_CLASSES[race.category || 'city-cars'];
}

/**
 * Category display name. Endurance races also name the car class they use.
 * @param {{ category?: string, enduranceClass?: string }} def
 */
export function raceCategoryName(def) {
  if (!hasRaceCategory(def)) throw new Error('Race has an unknown car category');
  if (def.category === 'endurance') return `Endurance · ${RACE_CLASSES[def.enduranceClass].name}`;
  return RACE_CLASSES[def.category || 'city-cars'].name;
}

/** @param {{ category?: string, enduranceClass?: string }} def */
export function raceModelIds(def) {
  if (!hasRaceCategory(def)) throw new Error('Race has an unknown car category');
  const id = def.category === 'endurance' ? def.enduranceClass : def.category || 'city-cars';
  return RACE_CLASSES[id].models;
}

/**
 * @param {{ category?: string, enduranceClass?: string }} def
 * @param {string} modelId
 */
export function raceAllowsModel(def, modelId) {
  return raceModelIds(def).includes(modelId);
}

/** Models and makers eligible to enter a race. @param {{ category?: string, enduranceClass?: string }} def */
export function raceAllowedCars(def) {
  return raceModelIds(def).map((id) => modelOf(id));
}

/** Maker names selling cars eligible for a race. @param {{ category?: string, enduranceClass?: string }} def */
export function raceAllowedMakers(def) {
  const makers = [];
  for (const id of raceModelIds(def)) {
    const maker = modelOf(id).maker;
    if (!makers.includes(maker)) makers.push(maker);
  }
  return makers.map((id) => makerOf(id).name);
}
