import { test, assert, assertEqual } from './runner.js';
import { raceState, raceCard, unlockText, unlocksText, featuredRace, firstFocus, approxLength, tourShape } from '../src/gameplay/race-board.js';
import { prizeFor, entryFee } from '../src/gameplay/economy.js';

const races = [
  { id: 'a', tier: 1, type: 'sprint', mode: 'street', waypoints: [[34.67, 33.04], [34.68, 33.05]] },
  { id: 'b', tier: 1, type: 'circuit', laps: 2, mode: 'closed', waypoints: [[35.17, 33.35], [35.16, 33.36], [35.17, 33.37]] },
  { id: 'c', tier: 2, type: 'sprint', mode: 'street', waypoints: [[34.9, 33.6], [34.91, 33.62]] },
  { id: 't', tier: 3, type: 'circuit', mode: 'street', tour: true, waypoints: [[34.69, 33.07]] },
];
const ctx = (bestPositions = {}, records = {}) => ({
  bestPositions,
  openTier: Object.values(bestPositions).filter((p) => p <= 3).length >= 2 ? 2 : 1,
  fee: entryFee, prize: prizeFor, best: (id) => records[id] || null,
});

test('race board: states from the best positions, locked above the open tier', () => {
  const c = ctx({ a: 1, b: 5 });
  assertEqual(raceState(races[0], c), 'won');
  assertEqual(raceState(races[1], c), 'raced');
  assertEqual(raceState(races[2], c), 'locked');
  assertEqual(raceState(races[0], ctx()), 'new');
  assertEqual(raceState(races[0], ctx({ a: 3 })), 'podium');
  assertEqual(raceState(races[0], ctx({}, { a: { time: 60 } })), 'raced', 'a record but no finish: raced (busted, DNF)');
});

test('race board: unlock progress and what a podium counts toward', () => {
  const c = ctx({ a: 2 });
  assertEqual(unlockText(races[2], races, c), 'Podium 2 tier-1 races to unlock (1/2)');
  assertEqual(unlockText(races[3], races, c), 'Unlock tier 2 first');
  assertEqual(unlocksText(races[1], races, c), 'A podium here counts toward tier 2 (1/2)');
  assertEqual(unlocksText(races[0], races, ctx({ a: 1, b: 2 })), 'Tier 2 is open');
});

test('race board: card with length, prizes, rivals, best; first launch and first focus', () => {
  const card = raceCard(races[1], races, ctx({}, { b: { time: 95 } }));
  assertEqual(card.laps, 2);
  assertEqual(card.prizes.join(), [1, 2, 3].map((p) => prizeFor(races[1], p)).join());
  assertEqual(card.rivals.length, 3);
  assertEqual(card.bestTime, 95);
  assert(card.lengthM > 2 * 2000, `two laps of a ~2.5 km loop: ${card.lengthM}`);
  assertEqual(approxLength(races[3]), null, 'a tour stores only its start');
  assertEqual(raceCard(races[2], races, ctx()).locked, 'Podium 2 tier-1 races to unlock (0/2)');
  const home = [35.17, 33.36];
  assertEqual(featuredRace(races, ctx(), home).id, 'b', 'closest tier-1 start to the home');
  assertEqual(featuredRace(races, ctx({ a: 4 }), home), null, 'not after the first race');
  assertEqual(firstFocus(races, ctx({ a: 4 }), null).id, 'b', 'first open race not raced yet');
});

test('race board: a tour shape decodes its delta-coded route, one point in n and the last', () => {
  const shape = tourShape({ p: [34000000, 33000000, 10, 20, 10, 20, 10, 20] }, 2);
  assertEqual(shape.points.length, 3);
  assertEqual(shape.points[2][0], 34.00003);
  assertEqual(shape.points[1][1], 33.00004);
});
