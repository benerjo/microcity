import { test, assert, assertEqual, assertClose } from './runner.js';
import { CAR_MODELS, UPGRADES, tuningOf, noUpgrades, upgradeCost, carValue, sellPrice, repairCost, impactDamage, CARS_CONFIG, modelOf } from '../src/gameplay/cars.js';
import { prizeFor, entryFee, fineFor, openTier, formatMoney, ECONOMY, winBonus, typicalRepair } from '../src/gameplay/economy.js';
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
  const car = { model: 'hatch', upgrades: noUpgrades(), damage: 0 };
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
  assertEqual(upgradeCost('hatch', 0), 600, 'floor for a cheap car');
  assertEqual(upgradeCost('coupe', 2), Math.round((38000 * 0.45) / 100) * 100);
  assertEqual(upgradeCost('hatch', CARS_CONFIG.upgradeMax), null);
  const car = { model: 'saloon', upgrades: { ...noUpgrades(), brakes: 2 }, damage: 0 };
  assertEqual(carValue(car), 14000 + upgradeCost('saloon', 0) + upgradeCost('saloon', 1));
  assertEqual(sellPrice(car), Math.round((carValue(car) * 0.6) / 100) * 100);
  assertEqual(repairCost(car), 0);
  car.damage = 0.5;
  assert(repairCost(car) > 0 && sellPrice(car) < Math.round((carValue(car) * 0.6) / 100) * 100, 'damage costs');
  assertEqual(impactDamage(3), 0, 'small knocks are free');
  assert(impactDamage(20) > impactDamage(10), 'harder hits, more damage');
});

test('economy: prizes by tier and position, fees, fines, money format', () => {
  assertEqual(prizeFor({ tier: 1 }, 1), ECONOMY.prizes[0]);
  assertEqual(prizeFor({}, 4), ECONOMY.prizes[3], 'tier 1 by default');
  assertEqual(prizeFor({ tier: 1 }, 5), 0, 'no prize past the list');
  assertEqual(prizeFor({ tier: 1 }, null), 0, 'busted');
  assert(prizeFor({ tier: 3 }, 1) > prizeFor({ tier: 2 }, 1) && prizeFor({ tier: 2 }, 1) > prizeFor({ tier: 1 }, 1));
  assert(prizeFor({ tier: 3, tour: true }, 1) > prizeFor({ tier: 3 }, 1) * 3, 'tours pay more');
  assertEqual(entryFee({ tier: 1 }), 0);
  assert(entryFee({ tier: 3 }) > entryFee({ tier: 2 }));
  assertEqual(fineFor(0), ECONOMY.finePerStar);
  assertEqual(fineFor(3), 3 * ECONOMY.finePerStar);
  assertEqual(fineFor(5, { race: { tier: 1 } }), prizeFor({ tier: 1 }, 1) / 2, 'in a race: at most half the first prize');
  assertEqual(fineFor(5, { money: 750 }), 750, 'never more than the money');
  assertEqual(fineFor(2, { money: -100 }), 0, 'no fine into debt');
  assertEqual(formatMoney(1234567), '$1,234,567');
  assertEqual(formatMoney(-300), '-$300');
});

test('economy: tiers open with podiums in the tier below', () => {
  const races = racesFor('cyprus');
  assertEqual(openTier(races, {}), 1);
  const t1 = races.filter((r) => (r.tier || 1) === 1).map((r) => r.id);
  const t2 = races.filter((r) => r.tier === 2).map((r) => r.id);
  assert(t1.length >= 2 && t2.length >= 2 && races.some((r) => r.tier === 3), 'three tiers on Cyprus');
  assertEqual(openTier(races, { [t1[0]]: 1, [t1[1]]: 4 }), 1, 'a 4th place is no podium');
  assertEqual(openTier(races, { [t1[0]]: 1, [t1[1]]: 3 }), 2);
  assertEqual(openTier(races, { [t1[0]]: 1, [t1[1]]: 3, [t2[0]]: 2, [t2[1]]: 1 }), 3);
  assertEqual(openTier(racesFor('fixture:paris-small'), {}), 1, 'one tier only');
});

test('properties: each map has some, each region property has a unique id', () => {
  assertEqual(new Set(PROPERTIES.map((p) => p.id)).size, PROPERTIES.length);
  assert(propertiesFor('cyprus').length >= 6);
  assertEqual(propertiesFor('fixture:paris-small').length, 1);
  for (const p of PROPERTIES) assert(p.capacity >= 1 && (p.price > 0 || p.starter), p.id);
});

test('career: buy a garage, buy and switch cars, upgrade, repair, sell; saved', () => {
  const store = memStorage();
  const c = createCareer(store);
  assertEqual(c.money, ECONOMY.startMoney);
  assertEqual(c.current.model, 'hatch', 'the cheapest model to start');
  assertEqual(c.buyProperty('famagusta-lockup').startsWith('Not enough money'), true);
  c.finishRace({ tier: 3, tour: true, id: 'cyprus-tour' }, 1); // a big prize
  assertEqual(c.buyProperty('famagusta-lockup'), '');
  assertEqual(c.buyProperty('famagusta-lockup'), 'Already yours');
  assertEqual(c.space('famagusta-lockup'), 2);
  assertEqual(c.buyCar('saloon', 'famagusta-lockup'), '');
  assertEqual(c.space('famagusta-lockup'), 1);
  const saloon = c.cars.find((car) => car.model === 'saloon');
  assertEqual(c.switchTo(saloon.id), '');
  assertEqual(c.current.model, 'saloon');
  assertEqual(c.carsIn('famagusta-lockup')[0].model, 'hatch', 'the hatchback parked instead');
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
  const hatch = c.carsIn('famagusta-lockup')[0];
  const m = c.money;
  assertEqual(c.sellCar(hatch.id), '');
  assertEqual(c.money, m + sellPrice(hatch));
  // Reloaded from the storage.
  const again = createCareer(store);
  assertEqual(again.current.model, 'saloon');
  assertEqual(again.current.upgrades.engine, 1);
  assertEqual(again.properties.join(), 'limassol-starter,famagusta-lockup');
  assertEqual(again.money, c.money);
  assert(store.mem.has(CAREER_KEY));
});

test('career: races pay prizes and fees, keep the best position; fines; locked tiers', () => {
  const c = createCareer(memStorage());
  const races = RACES.filter((r) => r.region === 'cyprus');
  const t1 = races.filter((r) => (r.tier || 1) === 1);
  const t2 = races.find((r) => r.tier === 2);
  assert(c.canRace(t2, races).startsWith('Locked'), 'tier 2 locked');
  assertEqual(c.canRace(t1[0], races), '');
  assertEqual(c.finishRace(t1[0], 2), ECONOMY.prizes[1]);
  assertEqual(c.finishRace(t1[0], 3), ECONOMY.prizes[2]);
  assertEqual(c.bestPositions[t1[0].id], 2, 'best position kept');
  c.finishRace(t1[1], 1);
  assertEqual(c.canRace(t2, races), '', 'tier 2 open');
  const m = c.money;
  // The starter garage is in Limassol: its races cost half the fee.
  assertEqual(c.homeTown(t2), t2.town === 'Limassol');
  assertEqual(c.payEntry(t2), entryFee(t2, c.homeTown(t2)));
  assertEqual(c.money, m - entryFee(t2, c.homeTown(t2)));
  assertEqual(c.finishRace(t2, null), 0, 'busted: no prize');
  const m2 = c.money;
  assertEqual(c.busted(2), 2 * ECONOMY.finePerStar);
  assertEqual(c.money, m2 - 2 * ECONOMY.finePerStar);
});

test('career: a broken save starts a new career', () => {
  const store = memStorage();
  store.setItem(CAREER_KEY, '{"version":1,"cars":[]}');
  assertEqual(createCareer(store).money, newCareer().money);
  store.setItem(CAREER_KEY, 'not json');
  assertEqual(createCareer(store).cars.length, 1);
});

test('career: a wrecked starter car can be repaired, partly when money is short', () => {
  const store = memStorage();
  const c = createCareer(store);
  c.damage(100);
  assertEqual(c.current.damage, 1);
  assertEqual(repairCost(c.current), Math.round(modelOf('hatch').price * CARS_CONFIG.repairShare / 10) * 10, 'no floor: a share of the price');
  assertEqual(c.roadsideRepairCost, Math.round(repairCost(c.current) * CARS_CONFIG.roadsideMarkup));
  // Money left after a bad race: not enough for the whole roadside repair.
  const short = c.roadsideRepairCost / 2;
  c.busted(5);
  c.busted(5);
  assertEqual(c.money, 0, 'the fine took everything, no debt');
  assertEqual(c.repair(CARS_CONFIG.roadsideMarkup), 'No money for repairs');
  c.finishRace({ tier: 1 }, 4); // $250
  assertEqual(c.repair(CARS_CONFIG.roadsideMarkup), '');
  assertEqual(c.money, 0);
  assert(c.current.damage > 0 && c.current.damage < 1, `partly repaired: ${c.current.damage}`);
  assert(short > 0);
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
  assertEqual(c.space('limassol-starter'), 1, 'room for a second car');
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

test('economy: first win bonus once, podium pays a typical repair, half fee in a home town', () => {
  const t1 = { id: 'x', tier: 1 };
  assertEqual(winBonus(t1, 1, undefined), prizeFor(t1, 1));
  assertEqual(winBonus(t1, 1, 2), prizeFor(t1, 1), 'won before? no: a 2nd place before');
  assertEqual(winBonus(t1, 1, 1), 0, 'already won');
  assertEqual(winBonus(t1, 2, undefined), 0);
  const t3 = { tier: 3 };
  assert(prizeFor(t3, 3) >= typicalRepair(t3), `tier 3 podium ${prizeFor(t3, 3)} pays its repair ${typicalRepair(t3)}`);
  assertEqual(prizeFor(t3, 4), Math.round((ECONOMY.prizes[3] * ECONOMY.tierFactor[3]) / 50) * 50, 'not past the podium');
  assertEqual(entryFee({ tier: 3 }, true), entryFee({ tier: 3 }) / 2);
  const c = createCareer(memStorage());
  const race = { id: 'fixture-marais', region: 'fixture:paris-small', town: 'Marais', tier: 1 };
  const before = c.money;
  assertEqual(c.finishRace(race, 1), 2 * prizeFor(race, 1), 'first win: double');
  assertEqual(c.finishRace(race, 1), prizeFor(race, 1), 'then the normal prize');
  assertEqual(c.money, before + 3 * prizeFor(race, 1));
});

test('cars: a used saloon is a cheap first purchase, a bit slower than new; the starter stays the hatchback', () => {
  const used = modelOf('used-saloon');
  assert(used.price <= 3000 && used.price >= 2000);
  const t = tuningOf({ model: 'used-saloon', upgrades: noUpgrades(), damage: 0 });
  assertClose(t.maxSpeed, VEHICLE_TUNING.sedan.maxSpeed * used.wear, 1e-9);
  assert(t.maxSpeed > VEHICLE_TUNING.compact.maxSpeed, 'still faster than the starter');
  assertEqual(newCareer().cars[0].model, 'hatch');
});
