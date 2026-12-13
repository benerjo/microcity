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
 * Car models (the makers' catalogue, gameplay/makers.js), upgrades, damage, used cars:
 * what a car the player owns costs and how it drives. Pure (no DOM, no storage).
 *
 * An owned car: { id, model, upgrades: { engine, gearbox, tyres, brakes, weight }, damage,
 * garage, paint?, livery?, wheels?, wear?, price? } with upgrade levels 0..UPGRADE_MAX and
 * damage in [0, 1]; paint: an index in the maker's palette or a special paint's name;
 * livery / wheels: the cosmetic options; wear and price: a used car (its tired engine and
 * what was paid for it).
 */
import { VEHICLE_TUNING } from '../entities/vehicle-physics.js';
import { MAKER_MODELS, LEGACY_MODELS } from './makers.js';
import { createRng } from '../core/rng.js';

/**
 * @typedef {import('./makers.js').MakerModel & { wear?: number }} CarModel
 * type: physics (vehicle-physics.js VEHICLE_TUNING); look: silhouette (render/sprites.js SHAPES)
 * damageFactor: impacts do this share of the usual damage (a sturdy van)
 */

/** @type {CarModel[]} */
export const CAR_MODELS = MAKER_MODELS;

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
  starterModel: 'aphra-strada',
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
  /** Cosmetic options at the dealer: a stripe or two-tone livery, a wheel style. */
  liveryPrice: 300,
  wheelsPrice: 200,
  /** Used lots: cars in stock, the price limit of their models, wear and price share
   * (the more worn, the cheaper). */
  usedStock: 3,
  usedMaxPrice: 60000,
  usedWear: [0.9, 0.97],
  usedShare: [0.45, 0.65],
};

/** @param {string} id a model id (or an old one, gameplay/makers.js LEGACY_MODELS) @returns {CarModel} */
export function modelOf(id) {
  const m = CAR_MODELS.find((c) => c.id === (LEGACY_MODELS[id]?.[0] || id));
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

/** What the car was paid: its price (a used car: what it cost) and every upgrade level bought. */
export function carValue(car) {
  let v = car.price ?? modelOf(car.model).price;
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

/**
 * The stock of a used lot this session: pre-owned cars of the makers (not the exotic
 * ones), worn and cheap.
 * @param {string} lotId @param {number} seed changes every session
 * @returns {{ model: string, wear: number, price: number }[]}
 */
export function usedStock(lotId, seed, config = CARS_CONFIG) {
  let h = seed >>> 0;
  for (let i = 0; i < lotId.length; i++) h = Math.imul(h ^ lotId.charCodeAt(i), 16777619);
  const rng = createRng(h);
  const pool = CAR_MODELS.filter((m) => m.price <= config.usedMaxPrice && m.maker !== 'ostro' && m.maker !== 'aetos');
  const out = [];
  while (out.length < config.usedStock && out.length < pool.length) {
    const m = pool[Math.floor(rng.next() * pool.length)];
    if (out.some((c) => c.model === m.id)) continue;
    const k = rng.next();
    const [w0, w1] = config.usedWear;
    const [s0, s1] = config.usedShare;
    out.push({ model: m.id, wear: Math.round((w0 + (w1 - w0) * k) * 100) / 100, price: roundTo(m.price * (s0 + (s1 - s0) * k), 100) });
  }
  return out.sort((a, b) => a.price - b.price);
}

/** An old save's car on the makers' models (gameplay/makers.js LEGACY_MODELS), in place. */
export function migrateCar(car) {
  const old = LEGACY_MODELS[car.model];
  if (!old) return car;
  car.model = old[0];
  if (old[1]) car.wear ??= old[1];
  if (old[2]) car.price ??= old[2];
  return car;
}

function roundTo(v, step) {
  return Math.round(v / step) * step;
}
