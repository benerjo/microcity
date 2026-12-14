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
 * The player's career: money, owned cars (with upgrades and damage), properties, race
 * results, saved in localStorage after every change. No DOM.
 *
 * Cars: the one being driven has `garage: null`; the others are parked in a property
 * (`garage: <property id>`), at most `capacity` per property. A car is bought into the
 * garage the player stands in, and switching swaps the driven car with a parked one.
 * Operations return '' or the reason they were refused.
 */
import { CAR_MODELS, UPGRADES, CARS_CONFIG, modelOf, noUpgrades, upgradeCost, sellPrice, repairCost, impactDamage, tuningOf, migrateCar } from './cars.js';
import { SPECIAL_PAINTS } from './makers.js';
import { ECONOMY, prizeFor, fineFor, openTier, raceTier, winBonus, unlockNeed } from './economy.js';
import { raceAllowsModel, raceAllowedMakers, raceCategoryName } from './race-categories.js';
import { propertyOf, PROPERTIES, starterProperties } from './properties.js';
import { medalFor, medalReward } from './medals.js';
import { validCareerSave } from './career-save.js';

export const CAREER_KEY = 'microcity.career.v1';

/** A new career: the starter car, the starting money, the free starter garage. */
export function newCareer() {
  const starter = modelOf(CARS_CONFIG.starterModel);
  return {
    version: 1,
    money: ECONOMY.startMoney,
    cars: [{ id: 1, model: starter.id, upgrades: noUpgrades(), damage: 0, garage: null, wear: CARS_CONFIG.starterWear }],
    nextCarId: 2,
    properties: starterProperties(),
    /** The starter garage was given (careers saved before it existed get it on load). */
    starterGiven: true,
    /** race id -> best finishing position */
    bestPositions: {},
    earned: 0,
    /** Seconds of active play toward the next property rent payout. */
    rentTimeS: 0,
    /** The last stop (the menu's "Continue"): { region, lat, lon, heading, resume }, or
     * null. resume 'home': the session ended racing or wanted, Continue starts at the
     * nearest home instead. */
    lastPlace: null,
    /** The arrival card was shown (a new career shows it before the first drive). */
    introSeen: false,
    /** Whether the first-drive controls hint was shown. */
    driveHintSeen: false,
    /** race id -> best medal (1 gold, 2 silver, 3 bronze); race id -> medal target times */
    medals: {},
    targets: {},
    /** map ("cyprus", "fixture:<name>") -> explored chunks (gameplay/explored.js runs). */
    explored: {},
    /** map -> places found (gameplay/discovery.js ids); map -> exploration steps paid. */
    found: {},
    /** map -> places actually visited (as opposed to revealed remotely). */
    visited: {},
    /** New careers reveal one dealer per city when the island data first loads. */
    initialDealersRevealed: false,
    exploreSteps: {},
    /** Special paints earned (exploration rewards). */
    paints: [],
  };
}

/**
 * @param {{ getItem: (k: string) => string|null, setItem: (k: string, v: string) => void } | null} [storage]
 * @param {import('./properties.js').Property[]} [properties]
 */
/** Price of a car at a dealer: the model (or the used car) and its options. */
export function carPrice(model, opts = {}) {
  return (opts.used ? opts.used.price : model.price) + (opts.livery ? CARS_CONFIG.liveryPrice : 0) + (opts.wheels ? CARS_CONFIG.wheelsPrice : 0);
}

export function createCareer(storage = globalThis.localStorage || null, properties = PROPERTIES) {
  let data = load();

  function load() {
    try {
      const d = JSON.parse(storage?.getItem(CAREER_KEY) || 'null');
      if (validCareerSave(d)) {
        if (!d.starterGiven) {
          for (const id of starterProperties(properties)) if (!d.properties.includes(id)) d.properties.push(id);
          d.starterGiven = true;
        }
        d.medals ??= {};
        d.targets ??= {};
        d.explored ??= {};
        d.introSeen ??= true;
        d.driveHintSeen ??= true;
        d.found ??= {};
        d.visited ??= {};
        d.initialDealersRevealed ??= true;
        d.exploreSteps ??= {};
        d.paints ??= [];
        d.rentTimeS ??= 0;
        if (d.lastPlace) {
          d.lastPlace.heading ??= 0;
          d.lastPlace.resume ??= 'here';
        }
        for (const c of d.cars) migrateCar(c);
        return d;
      }
      if (d !== null) console.warn('Invalid career save; starting a new career');
    } catch (err) {
      console.warn('Could not load career save; starting a new career:', err);
    }
    return newCareer();
  }
  function save() {
    try { storage?.setItem(CAREER_KEY, JSON.stringify(data)); } catch (err) { console.warn('Could not save career:', err); }
  }
  const owned = (pid) => data.properties.includes(pid);
  const carsIn = (pid) => data.cars.filter((c) => c.garage === pid);
  const pay = (amount) => {
    if (data.money < amount) return `Not enough money (${amount - data.money} short)`;
    data.money -= amount;
    return '';
  };

  const career = {
    get money() { return data.money; },
    get cars() { return data.cars; },
    get properties() { return data.properties; },
    get bestPositions() { return data.bestPositions; },
    /** race id -> best medal (1 gold, 2 silver, 3 bronze). */
    get medals() { return data.medals; },
    /** Gold, silver, bronze target times of a race, once known (raced once), or null. */
    targetsOf(id) { return data.targets[id] || null; },
    /** Remember a race's medal targets (computed on its route, medals.js). */
    setTargets(id, targets) {
      if (!targets || String(data.targets[id]) === String(targets)) return;
      data.targets[id] = targets;
      save();
    },
    /**
     * A finish in `time` on `def`: its medal, and the reward when better than before.
     * @returns {{ medal: number, reward: number }}
     */
    awardMedal(def, time) {
      const medal = medalFor(time, data.targets[def.id]);
      const before = data.medals[def.id] || 0;
      const reward = medalReward(def, medal, before);
      if (medal && (!before || medal < before)) data.medals[def.id] = medal;
      data.money += reward;
      data.earned += reward;
      save();
      return { medal, reward };
    },
    /** The last stop ({ region, lat, lon, heading, resume }), or null. */
    get lastPlace() { return data.lastPlace || null; },
    /**
     * Remember the last stop (saved).
     * @param {string} region @param {number} lat @param {number} lon
     * @param {number} [heading] radians @param {'here' | 'home'} [resume]
     */
    setLastPlace(region, lat, lon, heading = 0, resume = 'here') {
      data.lastPlace = {
        region, lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6,
        heading: Math.round(heading * 1000) / 1000, resume,
      };
      save();
    },
    /** Places found on a map (gameplay/discovery.js text), '' when none. */
    foundOf(region) { return data.found[region] || ''; },
    get initialDealersRevealed() { return data.initialDealersRevealed; },
    markInitialDealersRevealed() { data.initialDealersRevealed = true; save(); },
    setFound(region, text) {
      data.found[region] = text;
      save();
    },
    /** Places approached on a map, separate from remotely revealed places. */
    visitedOf(region) { return data.visited[region] || ''; },
    setVisited(region, text) { data.visited[region] = text; save(); },
    /** Exploration reward steps paid on a map. */
    exploreStepsOf(region) { return data.exploreSteps[region] || 0; },
    /**
     * A discovery reward: money (and a special paint).
     * @param {number} money @param {string} [paint] @param {{ region: string, step: number }} [explore]
     */
    reward(money, paint = '', explore = null) {
      data.money += money;
      data.earned += money;
      if (paint && !data.paints.includes(paint)) data.paints.push(paint);
      if (explore) data.exploreSteps[explore.region] = Math.max(this.exploreStepsOf(explore.region), explore.step);
      save();
    },
    /**
     * Accrue rent while driving on a map. Income is paid in fixed intervals and bounded
     * by the island's property count.
     * @param {number} dt @param {number} propertyCount @returns {number} rent paid
     */
    accrueRent(dt, propertyCount) {
      if (propertyCount <= 0 || dt <= 0) return 0;
      data.rentTimeS += dt;
      if (data.rentTimeS < ECONOMY.rentIntervalS) return 0;
      data.rentTimeS %= ECONOMY.rentIntervalS;
      const amount = Math.min(propertyCount, ECONOMY.maxRentProperties) * ECONOMY.rentPerProperty;
      data.money += amount;
      data.earned += amount;
      save();
      return amount;
    },
    /** Pay for a service (a tow): never a debt. @param {number} amount @returns {string} */
    pay(amount) {
      if (amount > data.money) return `Not enough money (${amount} needed)`;
      data.money -= amount;
      save();
      return '';
    },
    /** Special paints earned. */
    get paints() { return data.paints; },
    /** Has the arrival card been shown? */
    get introSeen() { return !!data.introSeen; },
    seeIntro() {
      data.introSeen = true;
      save();
    },
    /** Has the first-drive controls hint been shown? */
    get driveHintSeen() { return !!data.driveHintSeen; },
    seeDriveHint() {
      data.driveHintSeen = true;
      save();
    },
    /** Explored chunks of a map (gameplay/explored.js text), '' when none. */
    exploredOf(region) { return data.explored[region] || ''; },
    /** Remember them; saved with the next save (driving saves every few seconds, `flush`). */
    setExplored(region, text) { data.explored[region] = text; },
    /** The car being driven. */
    get current() { return data.cars.find((c) => c.garage === null); },
    /** Physics of the car being driven (model, upgrades, damage). */
    tuning() { return tuningOf(this.current); },
    owns: owned,
    carsIn,
    /** Free places in a property (0 if not owned). */
    space(pid) {
      const p = propertyOf(pid, properties);
      return p && owned(pid) ? p.capacity - carsIn(pid).length : 0;
    },

    buyProperty(pid) {
      const p = propertyOf(pid, properties);
      if (!p) return 'Unknown property';
      if (owned(pid)) return 'Already yours';
      const why = pay(p.price);
      if (why) return why;
      data.properties.push(pid);
      save();
      return '';
    },

    /**
     * Buy a car, parked in property `pid`: new, or a used lot's (its wear and price).
     * @param {string} modelId @param {string} pid
     * @param {{ paint?: number, livery?: boolean, wheels?: boolean, used?: { wear: number, price: number } }} [opts]
     */
    buyCar(modelId, pid, opts = {}) {
      const m = modelOf(modelId);
      if (this.space(pid) <= 0) return 'No free place in this garage';
      const why = pay(carPrice(m, opts));
      if (why) return why;
      const car = { id: data.nextCarId++, model: m.id, upgrades: noUpgrades(), damage: 0, garage: pid, paint: opts.paint || 0 };
      if (opts.livery) car.livery = true;
      if (opts.wheels) car.wheels = true;
      if (opts.used) { car.wear = opts.used.wear; car.price = opts.used.price; }
      data.cars.push(car);
      save();
      return '';
    },

    /** An owned home with a free place, the nearest first by `order`, or null. @param {(pid: string) => number} [order] */
    freeHome(order = () => 0) {
      const homes = data.properties.filter((pid) => this.space(pid) > 0);
      homes.sort((a, b) => order(a) - order(b));
      return homes[0] || null;
    },

    /** Repaint the car being driven (free): a palette index or an earned special paint. */
    repaint(paint) {
      if (typeof paint === 'string' && (!SPECIAL_PAINTS[paint] || !data.paints.includes(paint))) return 'Not earned yet';
      this.current.paint = paint;
      save();
      return '';
    },

    /** Sell a car parked in a garage (not the one being driven). */
    sellCar(carId) {
      const car = data.cars.find((c) => c.id === carId);
      if (!car) return 'Unknown car';
      if (car.garage === null) return 'You are driving it';
      data.money += sellPrice(car);
      data.cars.splice(data.cars.indexOf(car), 1);
      save();
      return '';
    },

    /** Drive a car parked in `pid`: the current car takes its place. */
    switchTo(carId) {
      const car = data.cars.find((c) => c.id === carId);
      if (!car || car.garage === null) return 'Not in a garage';
      const cur = this.current;
      cur.garage = car.garage;
      car.garage = null;
      save();
      return '';
    },

    /** Next level of an upgrade on the car being driven. */
    upgrade(kind) {
      if (!UPGRADES[kind]) return 'Unknown upgrade';
      const car = this.current;
      const cost = upgradeCost(car.model, car.upgrades[kind] || 0);
      if (cost === null) return 'Already at the top level';
      const why = pay(cost);
      if (why) return why;
      car.upgrades[kind] = (car.upgrades[kind] || 0) + 1;
      save();
      return '';
    },

    /** Repair the car being driven (at a workshop), all of it, or as much as the money pays for. */
    repair() {
      const car = this.current;
      const cost = repairCost(car);
      if (!cost) return 'Nothing to repair';
      if (data.money <= 0) return 'No money for repairs';
      const share = Math.min(1, data.money / cost);
      data.money -= Math.min(cost, data.money);
      car.damage = share >= 1 ? 0 : car.damage * (1 - share);
      save();
      return '';
    },

    /**
     * Broke with one car: a workshop repairs up to CARS_CONFIG.charityRepair of the
     * damage for free (once per session: the caller keeps count).
     * @returns {string} '' when done, else why not
     */
    charityRepair() {
      if (data.money > 0 || data.cars.length > 1) return 'Only when you have no money and one car';
      const car = this.current;
      if (car.damage <= 0) return 'Nothing to repair';
      car.damage = Math.max(0, car.damage - CARS_CONFIG.charityRepair);
      save();
      return '';
    },

    /**
     * Impact on the driven car (m/s). Not saved here: damage is saved with the next
     * change, or by `flush()` (races end, leaving the page).
     * @param {number} speed impact speed (m/s) @param {number} [factor] difficulty multiplier
     * @returns {boolean} the damage changed
     */
    damage(speed, factor = 1) {
      const car = this.current;
      const d = impactDamage(speed, car.model) * factor;
      if (d <= 0) return false;
      car.damage = Math.min(1, car.damage + d);
      return true;
    },
    /** Restore damage on the car that entered the race, and persist it.
     * @param {{ id: number, damage: number }} snapshot */
    restoreDamage({ id, damage }) {
      const car = data.cars.find((c) => c.id === id);
      if (!car) throw new Error(`Race car ${id} is no longer owned`);
      car.damage = damage;
      save();
    },
    flush: save,

    /** Highest race tier open. @param {{ id: string, tier?: number }[]} races */
    openTier(races) {
      return openTier(races, data.bestPositions);
    },

    /** Does the player own a property in the race's town (higher prize money)? */
    homeTown(def) {
      return properties.some((p) => p.town === def.town && p.region === def.region && owned(p.id));
    },

    /** '' or why the race cannot start (locked tier or unsuitable car). */
    canRace(def, races) {
      if (raceTier(def) > this.openTier(races)) {
        return `Locked: podium ${unlockNeed(races, raceTier(def))} tier-${raceTier(def) - 1} races first`;
      }
      if (!raceAllowsModel(def, this.current.model)) {
        return `Requires ${raceCategoryName(def)}. Eligible cars are sold by ${raceAllowedMakers(def).join(', ')} dealers`;
      }
      return '';
    },

    /** Prize for finishing `def` at `position` (more in a town where the player owns a property). */
    prizeFor(def, position) {
      return prizeFor(def, position, this.homeTown(def));
    },

    /** First-win bonus that a finish at `position` would pay now. */
    winBonus(def, position) {
      return winBonus(def, position, data.bestPositions[def.id], this.homeTown(def));
    },

    /**
     * A race was finished at `position` (null: busted): prize money with the first-win
     * bonus, best position.
     * @returns {number} money paid
     */
    finishRace(def, position) {
      const prize = this.prizeFor(def, position) + this.winBonus(def, position);
      data.money += prize;
      data.earned += prize;
      if (position && position < (data.bestPositions[def.id] || Infinity)) data.bestPositions[def.id] = position;
      save();
      return prize;
    },

    /** Busted with `stars` (in a race: `def`): the fine, never more than the money. */
    busted(stars, def = null) {
      const fine = fineFor(stars, { money: data.money, race: def });
      data.money -= fine;
      save();
      return fine;
    },

    /** Start again from scratch. */
    reset() {
      data = newCareer();
      save();
    },
  };
  return career;
}
