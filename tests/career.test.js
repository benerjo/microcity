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
import { test, assert, assertEqual, assertClose } from './runner.js';
import { CAR_MODELS, UPGRADES, tuningOf, noUpgrades, upgradeCost, carValue, sellPrice, repairCost, impactDamage, CARS_CONFIG, modelOf, migrateCar, usedStock } from '../src/gameplay/cars.js';
import { makerOf, paintHex, SPECIAL_PAINTS } from '../src/gameplay/makers.js';
import { prizeFor, escapeReward, fineFor, openTier, formatMoney, ECONOMY, winBonus, typicalRepair, unlockNeed } from '../src/gameplay/economy.js';
import { createCareer, newCareer, CAREER_KEY } from '../src/gameplay/career.js';
import { PROPERTIES, propertiesFor } from '../src/gameplay/properties.js';
import { VEHICLE_TUNING } from '../src/entities/vehicle-physics.js';
import { RACES, racesFor } from '../src/gameplay/race-catalog.js';

const memStorage = () => {
  const mem = new Map();
  return { mem, getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
};

test('cars: every model has a vehicle type; upgrades and damage change the tuning', () => {
  for (const m of CAR_MODELS) assert(VEHICLE_TUNING[m.type], m.id);
  assertEqual(new Set(CAR_MODELS.map((m) => m.id)).size, CAR_MODELS.length, 'unique ids');
  const top = (id) => tuningOf({ model: id, upgrades: noUpgrades(), damage: 0 }).maxSpeed;
  const fastest = CAR_MODELS.reduce((a, m) => (top(m.id) > top(a.id) ? m : a));
  assertEqual(fastest.id, 'ostro-tramontana', 'the most expensive car is the fastest');
  assert(top('aphra-pulce') < top('aphra-strada') && top('meridian-orizzonte') > top('halcyon-vela'), 'city car below the hatchback, GT above the coupé');
  const car = { model: 'aphra-strada', upgrades: noUpgrades(), damage: 0 };
  const base = tuningOf(car);
  assertEqual(base.maxSpeed, VEHICLE_TUNING.compact.maxSpeed);
  car.upgrades.engine = 2;
  car.upgrades.tyres = 3;
  const up = tuningOf(car);
  assertClose(up.maxSpeed, base.maxSpeed * (1 + 2 * UPGRADES.engine.maxSpeed), 1e-9);
  assertClose(up.grip, base.grip * (1 + 3 * UPGRADES.tyres.grip), 1e-9);
  assertEqual(up.length, base.length, 'size unchanged');
  car.damage = 1;
  assertClose(tuningOf(car).maxSpeed, up.maxSpeed * (1 - CARS_CONFIG.damageSlowdown), 1e-9);
  assertEqual(VEHICLE_TUNING.compact.maxSpeed, base.maxSpeed, 'base tuning not modified');
});

test('cars: prices of upgrades, selling and repairs', () => {
  assertEqual(upgradeCost('hatch', 0), CARS_CONFIG.upgradeMin[0], 'floor for a cheap car (an old id still works)');
  assertEqual(upgradeCost('halcyon-vela', 2), Math.round((40000 * CARS_CONFIG.upgradeShare[2]) / 100) * 100);
  assert(upgradeCost('hatch', 0) <= ECONOMY.prizes[2], 'a first upgrade costs about a tier-1 podium');
  assertEqual(upgradeCost('hatch', CARS_CONFIG.upgradeMax), null);
  const car = { model: 'saloon', upgrades: { ...noUpgrades(), brakes: 2 }, damage: 0 };
  assertEqual(carValue(car), modelOf('saloon').price + upgradeCost('saloon', 0) + upgradeCost('saloon', 1));
  assertEqual(sellPrice(car), Math.round((carValue(car) * 0.6) / 100) * 100);
  assertEqual(repairCost(car), 0);
  car.damage = 0.5;
  assert(repairCost(car) > 0 && sellPrice(car) < Math.round((carValue(car) * 0.6) / 100) * 100, 'damage costs');
  assertEqual(impactDamage(3), 0, 'small knocks are free');
  assertClose(impactDamage(20, 'van'), impactDamage(20) * modelOf('van').damageFactor, 1e-12, 'a van takes less damage');
  assert(impactDamage(20) > impactDamage(10), 'harder hits, more damage');
});

test('economy: prizes by tier and position, fines, rent, money format', () => {
  assertEqual(prizeFor({ tier: 1 }, 1), ECONOMY.prizes[0]);
  assertEqual(prizeFor({}, 4), ECONOMY.prizes[3], 'tier 1 by default');
  assertEqual(prizeFor({ tier: 1 }, ECONOMY.prizes.length + 1), 0, 'no prize past the list');
  assertEqual(prizeFor({ tier: 1 }, 1, true), Math.round((ECONOMY.prizes[0] * ECONOMY.homeTownPrizeFactor) / 50) * 50, 'more in a home town');
  assertEqual(prizeFor({ tier: 1 }, null), 0, 'busted');
  assert(prizeFor({ tier: 3 }, 1) > prizeFor({ tier: 2 }, 1) && prizeFor({ tier: 2 }, 1) > prizeFor({ tier: 1 }, 1));
  assert(prizeFor({ tier: 3, tour: true }, 1) > prizeFor({ tier: 3 }, 1) * 3, 'tours pay more');
  assertEqual(fineFor(0), ECONOMY.finePerStar);
  assertEqual(fineFor(3), 3 * ECONOMY.finePerStar);
  assertEqual(fineFor(5, { race: { tier: 1 } }), prizeFor({ tier: 1 }, 1) / 2, 'in a race: at most half the first prize');
  assertEqual(fineFor(5, { money: 750 }), 750, 'never more than the money');
  assertEqual(fineFor(2, { money: -100 }), 0, 'no fine into debt');
  assertEqual(escapeReward(3), 3 * ECONOMY.escapeRewardPerStar);
  assertEqual(escapeReward(99), ECONOMY.escapeMaxStars * ECONOMY.escapeRewardPerStar, 'escape reward is bounded');
  assertEqual(formatMoney(1234567), '$1,234,567');
  assertEqual(formatMoney(-300), '-$300');
});

test('economy: tiers open with podiums in the tier below', () => {
  const races = racesFor('cyprus');
  assertEqual(openTier(races, {}), 1);
  const t1 = races.filter((r) => (r.tier || 1) === 1).map((r) => r.id);
  const t2 = races.filter((r) => r.tier === 2).map((r) => r.id);
  assert(t1.length >= 2 && t2.length >= 2 && races.some((r) => r.tier === 3), 'three tiers on Cyprus');
  assertEqual(unlockNeed(races, 2), 3);
  assertEqual(unlockNeed(races, 3), 4);
  assertEqual(openTier(races, { [t1[0]]: 1, [t1[1]]: 3, [t1[2]]: 4 }), 1, 'a 4th place is no podium');
  const three = { [t1[0]]: 1, [t1[1]]: 3, [t1[2]]: 2 };
  assertEqual(openTier(races, three), 2);
  assertEqual(openTier(races, { ...three, [t2[0]]: 2, [t2[1]]: 1, [t2[2]]: 3 }), 2, 'three tier-2 podiums are not enough');
  assertEqual(openTier(races, { ...three, [t2[0]]: 2, [t2[1]]: 1, [t2[2]]: 3, [t2[3]]: 3 }), 3);
  assertEqual(unlockNeed([{ tier: 1 }, { tier: 2 }], 2), 1, 'never more than the races of the tier');
  assertEqual(openTier(racesFor('fixture:paris-small'), {}), 1, 'one tier only');
});

test('properties: each map has some, each region property has a unique id', () => {
  assertEqual(new Set(PROPERTIES.map((p) => p.id)).size, PROPERTIES.length);
  assert(propertiesFor('cyprus').length >= 6);
  assertEqual(propertiesFor('fixture:paris-small').length, 1);
  for (const p of PROPERTIES) assert(p.capacity >= 1 && (p.price > 0 || p.starter), p.id);
});

test('career: property rent is paid on intervals, capped by the island, and saved', () => {
  const store = memStorage();
  const c = createCareer(store);
  assertEqual(c.accrueRent(ECONOMY.rentIntervalS - 1, 1), 0);
  assertEqual(c.accrueRent(1, 1), ECONOMY.rentPerProperty);
  assertEqual(c.money, ECONOMY.startMoney + ECONOMY.rentPerProperty);
  const resumed = createCareer(store);
  assertEqual(resumed.accrueRent(ECONOMY.rentIntervalS, 99), ECONOMY.maxRentProperties * ECONOMY.rentPerProperty);
  assertEqual(resumed.money, ECONOMY.startMoney + (1 + ECONOMY.maxRentProperties) * ECONOMY.rentPerProperty);
});

test('career: buy a garage, buy and switch cars, upgrade, repair, sell; saved', () => {
  const store = memStorage();
  const c = createCareer(store);
  assertEqual(c.money, ECONOMY.startMoney);
  assertEqual(c.current.model, 'aphra-strada', 'the starter car');
  assertEqual(c.buyProperty('larnaca-garage').startsWith('Not enough money'), true);
  c.finishRace({ tier: 3, tour: true, id: 'cyprus-tour' }, 1); // a big prize
  assertEqual(c.buyProperty('larnaca-garage'), '');
  assertEqual(c.buyProperty('larnaca-garage'), 'Already yours');
  assertEqual(c.space('larnaca-garage'), 2);
  assertEqual(c.buyCar('meridian-corsa', 'larnaca-garage'), '');
  assertEqual(c.space('larnaca-garage'), 1);
  const saloon = c.cars.find((car) => car.model === 'meridian-corsa');
  assertEqual(c.switchTo(saloon.id), '');
  assertEqual(c.current.model, 'meridian-corsa');
  assertEqual(c.carsIn('larnaca-garage')[0].model, 'aphra-strada', 'the hatchback parked instead');
  assertEqual(c.sellCar(c.current.id), 'You are driving it');
  const before = c.money;
  assertEqual(c.upgrade('engine'), '');
  assertEqual(c.current.upgrades.engine, 1);
  assertEqual(c.money, before - upgradeCost('saloon', 0));
  assert(c.tuning().maxSpeed > VEHICLE_TUNING.sedan.maxSpeed);
  assertEqual(c.repair(), 'Nothing to repair');
  assert(c.damage(30));
  assert(!c.damage(2), 'small knock: no damage');
  assert(c.current.damage > 0);
  assertEqual(c.repair(), '');
  assertEqual(c.current.damage, 0);
  const hatch = c.carsIn('larnaca-garage')[0];
  const m = c.money;
  assertEqual(c.sellCar(hatch.id), '');
  assertEqual(c.money, m + sellPrice(hatch));
  // Reloaded from the storage.
  const again = createCareer(store);
  assertEqual(again.current.model, 'meridian-corsa');
  assertEqual(again.current.upgrades.engine, 1);
  assertEqual(again.properties.join(), 'limassol-starter,larnaca-garage');
  assertEqual(again.money, c.money);
  assert(store.mem.has(CAREER_KEY));
});

test('career: races pay prizes, keep the best position; fines; locked tiers', () => {
  const c = createCareer(memStorage());
  const races = RACES.filter((r) => r.region === 'cyprus');
  const t1 = races.filter((r) => (r.tier || 1) === 1);
  const t2 = races.find((r) => r.tier === 2);
  assert(c.canRace(t2, races).startsWith('Locked'), 'tier 2 locked');
  assertEqual(c.canRace(t1[0], races), '');
  assertEqual(c.finishRace(t1[0], 2), prizeFor(t1[0], 2, c.homeTown(t1[0])));
  assertEqual(c.finishRace(t1[0], 3), prizeFor(t1[0], 3, c.homeTown(t1[0])));
  assertEqual(c.bestPositions[t1[0].id], 2, 'best position kept');
  c.finishRace(t1[1], 1);
  assert(c.canRace(t2, races).startsWith('Locked: podium 3'), 'two podiums are not enough');
  c.finishRace(t1[2], 3);
  assertEqual(c.canRace(t2, races), '', 'tier 2 open');
  assertEqual(c.homeTown(t2), t2.town === 'Limassol');
  const m = c.money;
  assertEqual(c.canRace(t2, races), '');
  assertEqual(c.money, m, 'starting a race costs nothing');
  assertEqual(c.finishRace(t2, null), 0, 'busted: no prize');
  const m2 = c.money;
  assertEqual(c.busted(2), 2 * ECONOMY.finePerStar);
  assertEqual(c.money, m2 - 2 * ECONOMY.finePerStar);
});

test('career: first-win bonus includes the owned-town prize increase only once', () => {
  const c = createCareer(memStorage());
  const home = { id: 'home-win', tier: 1, town: 'Limassol', region: 'cyprus' };
  const away = { id: 'away-win', tier: 1, town: 'Larnaca', region: 'cyprus' };
  assertEqual(c.winBonus(home, 1), winBonus(home, 1, undefined, true));
  assert(c.winBonus(home, 1) > c.winBonus(away, 1));
  const expected = c.prizeFor(home, 1) + c.winBonus(home, 1);
  assertEqual(c.finishRace(home, 1), expected);
  assertEqual(c.winBonus(home, 1), 0);
  assertEqual(c.finishRace(home, 1), c.prizeFor(home, 1));
});

test('career: an unsuitable car cannot enter a category race', () => {
  const c = createCareer(memStorage());
  const race = { id: 'offroad', category: '4x4', tier: 1, town: 'Nicosia', region: 'cyprus' };
  assertEqual(c.canRace(race, [race]), 'Requires 4x4. Eligible cars are sold by Karavi dealers');
  c.current.model = 'karavi-petra';
  assertEqual(c.canRace(race, [race]), '');
});

test('career: a broken save starts a new career', () => {
  const store = memStorage();
  store.setItem(CAREER_KEY, '{"version":1,"cars":[]}');
  assertEqual(createCareer(store).money, newCareer().money);
  store.setItem(CAREER_KEY, 'not json');
  assertEqual(createCareer(store).cars.length, 1);
});

test('career: malformed nested saved fields are rejected before use', () => {
  const store = memStorage();
  for (const corrupt of [
    (d) => { d.properties = null; },
    (d) => { d.cars[0].model = 'unknown'; },
    (d) => { d.cars[0].upgrades.engine = 'fast'; },
    (d) => { d.found.cyprus = {}; },
    (d) => { d.targets.test = [10, 'bad', 30]; },
    (d) => { d.lastPlace = { region: 'cyprus', lat: 34, lon: 'bad' }; },
  ]) {
    const save = newCareer();
    save.money = 12345;
    corrupt(save);
    store.setItem(CAREER_KEY, JSON.stringify(save));
    assertEqual(createCareer(store).money, ECONOMY.startMoney);
  }
});

test('career: legacy last stop without heading or resume is preserved', () => {
  const store = memStorage();
  const old = newCareer();
  old.money = 12345;
  old.cars[0].model = 'hatch';
  old.lastPlace = { region: 'cyprus', lat: 34.7, lon: 33 };
  delete old.initialDealersRevealed;
  store.setItem(CAREER_KEY, JSON.stringify(old));
  const c = createCareer(store);
  assertEqual(c.money, 12345);
  assertEqual(c.current.model, 'aphra-strada');
  assertEqual(c.lastPlace.heading, 0);
  assertEqual(c.lastPlace.resume, 'here');
  assert(c.initialDealersRevealed, 'existing careers are not treated as new');
});

test('career: a wrecked starter car is repaired at a workshop, partly when money is short; broke, half for free', () => {
  const store = memStorage();
  const c = createCareer(store);
  c.damage(200);
  assertEqual(c.current.damage, 1);
  assertEqual(repairCost(c.current), Math.round(modelOf(c.current.model).price * CARS_CONFIG.repairShare / 10) * 10, 'a share of the price');
  c.current.damage = 0.05;
  assertEqual(repairCost(c.current), CARS_CONFIG.repairMin, 'at least the minimum');
  c.current.damage = 1;
  c.busted(5);
  c.busted(5);
  assertEqual(c.money, 0, 'the fine took everything, no debt');
  assertEqual(c.repair(), 'No money for repairs');
  assertEqual(c.charityRepair(), '', 'broke with one car: a free repair');
  assertClose(c.current.damage, 1 - CARS_CONFIG.charityRepair, 1e-9);
  c.finishRace({ tier: 1 }, 5); // $400
  assert(c.charityRepair() !== '', 'not with money');
  assertEqual(c.repair(), '');
  assert(c.current.damage < 1 - CARS_CONFIG.charityRepair, `repaired: ${c.current.damage}`);
});

test('career: every career owns the starter garage, old saves get it on load', () => {
  assertEqual(createCareer(memStorage()).properties.join(), 'limassol-starter');
  const store = memStorage();
  const old = newCareer();
  delete old.starterGiven;
  old.properties = ['kyrenia-garage'];
  store.setItem(CAREER_KEY, JSON.stringify(old));
  const c = createCareer(store);
  assertEqual(c.properties.join(), 'kyrenia-garage,limassol-starter');
  assertEqual(c.space('limassol-starter'), 2, 'room for two more cars');
});

test('career: the last place driven is saved for "Continue"', () => {
  const store = memStorage();
  const c = createCareer(store);
  assertEqual(c.lastPlace, null);
  c.setLastPlace('cyprus', 34.6751234567, 33.0441);
  const again = createCareer(store).lastPlace;
  assertEqual(again.region, 'cyprus');
  assertClose(again.lat, 34.675123, 1e-9);
});

test('economy: first win bonus once, podium pays a typical repair, home-town prize', () => {
  const t1 = { id: 'x', tier: 1 };
  const bonus = Math.round((prizeFor(t1, 1) * (ECONOMY.firstWinFactor - 1)) / 50) * 50;
  assert(bonus > 0);
  assertEqual(winBonus(t1, 1, undefined), bonus);
  assertEqual(winBonus(t1, 1, 2), bonus, 'won before? no: a 2nd place before');
  assertEqual(winBonus(t1, 1, 1), 0, 'already won');
  assertEqual(winBonus(t1, 2, undefined), 0);
  const t3 = { tier: 3 };
  assert(prizeFor(t3, 3) >= typicalRepair(t3), `tier 3 podium ${prizeFor(t3, 3)} pays its repair ${typicalRepair(t3)}`);
  assertEqual(prizeFor(t3, 4), Math.round((ECONOMY.prizes[3] * ECONOMY.tierFactor[3]) / 50) * 50, 'not past the podium');
  const c = createCareer(memStorage());
  const race = { id: 'fixture-marais', region: 'fixture:paris-small', town: 'Marais', tier: 1 };
  const before = c.money;
  assertEqual(c.finishRace(race, 1), prizeFor(race, 1) + bonus, 'first win: with the bonus');
  assertEqual(c.finishRace(race, 1), prizeFor(race, 1), 'then the normal prize');
  assertEqual(c.money, before + 2 * prizeFor(race, 1) + bonus);
  const home = { id: 'y', region: 'cyprus', town: 'Limassol', tier: 1 };
  assertEqual(c.prizeFor(home, 2), prizeFor(home, 2, true), 'the starter garage makes Limassol a home town');
  assert(c.prizeFor(home, 2) > prizeFor(home, 2));
});

test('cars: the makers\' models, old saves mapped, used lots worn and cheaper', () => {
  for (const m of CAR_MODELS) assertEqual(makerOf(m.maker).palette.length, 6, m.id);
  assertEqual(CAR_MODELS.length, 29);
  assertEqual(newCareer().cars[0].model, 'aphra-strada');
  const old = migrateCar({ model: 'used-saloon', upgrades: noUpgrades(), damage: 0 });
  assertEqual(old.model, 'meridian-corsa');
  assertEqual(old.wear, 0.97);
  assertClose(tuningOf(old).maxSpeed, VEHICLE_TUNING.sedan.maxSpeed * 0.97, 1e-9);
  assertEqual(carValue(old), 5000, 'what was paid');
  const stock = usedStock('lot', 7);
  assertEqual(stock.length, CARS_CONFIG.usedStock);
  assertEqual(JSON.stringify(usedStock('lot', 7)), JSON.stringify(stock), 'the same stock all session');
  for (const c of stock) {
    const m = modelOf(c.model);
    assert(c.price < m.price * 0.66 && c.wear >= 0.9 && c.wear <= 0.97 && m.maker !== 'ostro', c.model);
  }
  assert(modelOf('van').price < modelOf('hatch').price, 'the van is the cheap one');
  assertEqual(paintHex(modelOf('aphra-strada'), 2), '#3aa0a8');
  assertEqual(paintHex(modelOf('aphra-strada'), 'Explorer gold'), SPECIAL_PAINTS['Explorer gold']);
});

test('career: buying with options, a used car, repainting', () => {
  const c = createCareer(memStorage());
  c.finishRace({ tier: 1 }, 1);
  const before = c.money;
  assertEqual(c.buyCar('aphra-pulce', 'limassol-starter', { paint: 3, livery: true }), '');
  assertEqual(before - c.money, 1600 + CARS_CONFIG.liveryPrice);
  const car = c.cars.find((k) => k.model === 'aphra-pulce');
  assert(car.paint === 3 && car.livery && !car.wheels);
  assertEqual(c.freeHome(), 'limassol-starter', 'one place left');
  assertEqual(c.buyCar('aphra-furgo', 'limassol-starter', { used: { wear: 0.92, price: 1200 } }), '');
  assertEqual(c.freeHome(), null, 'full');
  assertEqual(c.cars.at(-1).price, 1200);
  assertEqual(c.repaint('Explorer gold'), 'Not earned yet');
  c.reward(0, 'Explorer gold');
  assertEqual(c.repaint('Explorer gold'), '');
  assertEqual(c.current.paint, 'Explorer gold');
});

test('career: five tier-1 races at mixed positions leave more money than at the start', () => {
  const def = { id: 'sim', tier: 1, town: 'Nowhere', region: 'test' };
  for (const positions of [[4, 2, 5, 3, 1], [5, 5, 4, 5, 4]]) {
    const c = createCareer(null);
    const start = c.money;
    assertEqual(start, 1000, 'a new career has $1,000');
    assertEqual(c.canRace(def, [def]), '', 'race entry is free');
    for (const p of positions) {
      c.finishRace(def, p);
      c.current.damage = 0.5; // half wrecked every race
      c.repair();
    }
    assert(c.money > start, `${positions}: ${c.money} > ${start}`);
  }
});

test('career: the starter car is an old worn one, the starter home holds two cars', () => {
  const c = createCareer(null);
  assertEqual(c.current.wear, CARS_CONFIG.starterWear);
  const fresh = tuningOf({ model: c.current.model, upgrades: noUpgrades(), damage: 0 });
  assertClose(c.tuning().maxSpeed, fresh.maxSpeed * CARS_CONFIG.starterWear, 1e-9);
  assertEqual(PROPERTIES.find((p) => p.starter).capacity, 2);
});
