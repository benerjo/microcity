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
 * Car models of the dealer, upgrades and damage: what a car the player owns costs and
 * how it drives. Pure (no DOM, no storage).
 *
 * An owned car: { id, model, upgrades: { engine, gearbox, tyres, brakes, weight }, damage }
 * with upgrade levels 0..UPGRADE_MAX and damage in [0, 1].
 */
import { VEHICLE_TUNING } from '../entities/vehicle-physics.js';

/**
 * @typedef {{ id: string, name: string, type: keyof typeof VEHICLE_TUNING, look: string, price: number,
 *   wear?: number, damageFactor?: number }} CarModel
 * type: physics (vehicle-physics.js VEHICLE_TUNING); look: silhouette (render/sprites.js SHAPES)
 * wear: a used car: top speed and acceleration × wear (a tired engine), cheap to buy
 * damageFactor: impacts do this share of the usual damage (a sturdy van)
 */

/** @type {CarModel[]} */
export const CAR_MODELS = [
  { id: 'hatch', name: 'Hatchback', type: 'compact', look: 'hatch', price: 4000 },
  // Each step of the ladder is about 4-8 % faster for about twice the price; used cars
  // sit between the new ones. The van is slow but cheap and takes half the damage.
  { id: 'van', name: 'Panel van', type: 'van', look: 'panel', price: 2500, damageFactor: 0.5 },
  { id: 'used-saloon', name: 'Used saloon', type: 'sedan', look: 'saloon', price: 5000, wear: 0.97 },
  { id: 'saloon', name: 'Saloon', type: 'sedan', look: 'saloon', price: 15000 },
  { id: 'used-coupe', name: 'Used sports coupé', type: 'sports', look: 'coupe', price: 22000, wear: 0.9 },
  { id: 'coupe', name: 'Sports coupé', type: 'sports', look: 'coupe', price: 38000 },
  // More choice at every step: a city car below the hatchback, sturdy pickups and SUVs,
  // driver's cars (rally, roadster) next to the coupé, then muscle, GT and supercar.
  { id: 'citycar', name: 'City car', type: 'micro', look: 'citycar', price: 1800 },
  { id: 'pickup', name: 'Pickup', type: 'pickup', look: 'pickup', price: 6500, damageFactor: 0.6 },
  { id: 'estate', name: 'Estate', type: 'estate', look: 'estate', price: 9000 },
  { id: 'hothatch', name: 'Hot hatch', type: 'hothatch', look: 'hothatch', price: 19000 },
  { id: 'suv', name: 'SUV', type: 'suv', look: 'suv', price: 24000, damageFactor: 0.7 },
  { id: 'rally', name: 'Rally car', type: 'rally', look: 'rally', price: 30000 },
  { id: 'roadster', name: 'Roadster', type: 'roadster', look: 'roadster', price: 33000 },
  { id: 'muscle', name: 'Muscle car', type: 'muscle', look: 'muscle', price: 48000 },
  { id: 'gt', name: 'Grand tourer', type: 'gt', look: 'gt', price: 72000 },
  { id: 'super', name: 'Supercar', type: 'super', look: 'super', price: 125000 },
];

/** Upgrade kinds: tuning multipliers per level (1 + value × level). */
export const UPGRADES = {
  engine: { name: 'Engine', maxSpeed: 0.04, accel: 0.07 },
  gearbox: { name: 'Gearbox', maxSpeed: 0.02, accel: 0.05 },
  tyres: { name: 'Tyres', grip: 0.08, handbrakeGrip: 0.05 },
  brakes: { name: 'Brakes', brake: 0.1 },
  weight: { name: 'Weight reduction', accel: 0.03, brake: 0.03, grip: 0.02 },
};

export const CARS_CONFIG = {
  /** The car of a new career. */
  starterModel: 'hatch',
  /** ...an old one: top speed and acceleration × this (a tired engine). */
  starterWear: 0.95,
  upgradeMax: 3,
  /** Cost of upgrade level 1, 2, 3 as a share of the model price, plus a floor. */
  upgradeShare: [0.1, 0.2, 0.35],
  upgradeMin: [400, 900, 1800],
  /** A car sells for this share of what was paid for it (model and upgrades). */
  sellShare: 0.6,
  /** Damage: impacts above this speed (m/s) damage the car, damage per m/s above it. */
  damageFromMS: 4,
  damagePerMS: 0.008,
  /** Fully damaged: top speed and acceleration lose this share. */
  damageSlowdown: 0.3,
  /** Workshop repair: this share of the model price × the damage, at least repairMin
   * (a fully wrecked hatchback: $400). */
  repairShare: 0.1,
  repairMin: 150,
  /** Broke with one car: a workshop repairs this much damage for free, once a session. */
  charityRepair: 0.5,
};

/** @param {string} id @returns {CarModel} */
export function modelOf(id) {
  const m = CAR_MODELS.find((c) => c.id === id);
  if (!m) throw new Error(`Unknown car model "${id}"`);
  return m;
}

/** No upgrades. */
export function noUpgrades() {
  return { engine: 0, gearbox: 0, tyres: 0, brakes: 0, weight: 0 };
}

/**
 * Tuning of an owned car: its model's physics with the upgrades and damage applied.
 * @param {{ model: string, upgrades: Record<string, number>, damage: number }} car
 * @returns {typeof VEHICLE_TUNING.compact}
 */
export function tuningOf(car) {
  const base = VEHICLE_TUNING[modelOf(car.model).type];
  const t = { ...base };
  for (const [kind, spec] of Object.entries(UPGRADES)) {
    const level = car.upgrades[kind] || 0;
    for (const [field, per] of Object.entries(spec)) {
      if (field !== 'name') t[field] *= 1 + per * level;
    }
  }
  const wear = car.wear || modelOf(car.model).wear || 1;
  t.maxSpeed *= wear;
  t.accel *= wear;
  const slow = 1 - CARS_CONFIG.damageSlowdown * Math.min(1, Math.max(0, car.damage));
  t.maxSpeed *= slow;
  t.accel *= slow;
  return t;
}

/**
 * Price of the next level of an upgrade, or null at the maximum.
 * @param {string} model @param {number} level current level
 */
export function upgradeCost(model, level) {
  if (level >= CARS_CONFIG.upgradeMax) return null;
  const price = modelOf(model).price;
  return Math.max(CARS_CONFIG.upgradeMin[level], roundTo(price * CARS_CONFIG.upgradeShare[level], 100));
}

/** What the car was paid: model price and every upgrade level bought. */
export function carValue(car) {
  let v = modelOf(car.model).price;
  for (const kind of Object.keys(UPGRADES)) {
    for (let l = 0; l < (car.upgrades[kind] || 0); l++) v += upgradeCost(car.model, l);
  }
  return v;
}

/** Selling price (repairs are deducted). */
export function sellPrice(car) {
  return Math.max(0, roundTo(carValue(car) * CARS_CONFIG.sellShare, 100) - repairCost(car));
}

/** Cost to repair all the damage of a car. */
export function repairCost(car) {
  if (car.damage <= 0) return 0;
  const full = modelOf(car.model).price * CARS_CONFIG.repairShare;
  return Math.max(CARS_CONFIG.repairMin, roundTo(full * Math.min(1, car.damage), 10));
}

/** Damage done by an impact of `speed` m/s (on a car of `model`, when given). */
export function impactDamage(speed, model = null) {
  const f = model ? modelOf(model).damageFactor ?? 1 : 1;
  return Math.max(0, speed - CARS_CONFIG.damageFromMS) * CARS_CONFIG.damagePerMS * f;
}

function roundTo(v, step) {
  return Math.round(v / step) * step;
}
