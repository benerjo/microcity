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
import { createSettings, defaultSettings, SETTINGS_KEY, DIFFICULTIES } from '../src/ui/settings.js';
import { buildRoadGraph } from '../src/osm/roadgraph.js';
import { buildRaceRoute, placeCheckpoints } from '../src/gameplay/race-route.js';
import { createRivals, stepRivals, gridSlots, RIVAL_CONFIG } from '../src/ai/rivals.js';
import { CAR_MODELS } from '../src/gameplay/cars.js';
import { createSegmentGrid } from '../src/world/spatial-hash.js';
import { createCareer } from '../src/gameplay/career.js';
import { upgradeDescription } from '../src/ui/workshop-controls.js';

const memStorage = () => {
  const mem = new Map();
  return { mem, getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
};

test('settings: defaults, volume steps and clamping, saved and restored', () => {
  const storage = memStorage();
  const s = createSettings(storage);
  assertEqual(s.volume, defaultSettings().volume);
  assertEqual(s.muted, false);
  assertClose(s.setVolume(0.33), 0.3, 1e-9);
  assertEqual(s.setVolume(1.4), 1);
  assertEqual(s.setVolume(-1), 0);
  s.setVolume(0.6);
  s.setMuted(true);
  const again = createSettings(storage);
  assertClose(again.volume, 0.6, 1e-9);
  assertEqual(again.muted, true);
});

test('settings: camera zoom factors clamped to the range and step, saved and restored', () => {
  const storage = memStorage();
  const a = createSettings(storage);
  assertEqual(a.zoomRest, 1);
  assertEqual(a.zoomFast, 1);
  assertEqual(a.setZoom('zoomRest', 1.34), 1.3);
  assertEqual(a.setZoom('zoomFast', 9), 2.5, 'max');
  assertEqual(a.setZoom('zoomFast', 0.62), 0.6);
  assertEqual(a.setZoom('zoomFast', 0.1), 0.5, 'min');
  const b = createSettings(storage);
  assertEqual(b.zoomRest, 1.3);
  assertEqual(b.zoomFast, 0.5);
  storage.setItem(SETTINGS_KEY, JSON.stringify({ zoomRest: 'far', zoomFast: 40 }));
  const c = createSettings(storage);
  assertEqual(c.zoomRest, 1, 'not a number: default');
  assertEqual(c.zoomFast, 2.5, 'out of range: clamped');
});

test('settings: corrupt or missing storage falls back to the defaults', () => {
  const storage = memStorage();
  storage.setItem(SETTINGS_KEY, '{not json');
  assertEqual(createSettings(storage).volume, defaultSettings().volume);
  storage.setItem(SETTINGS_KEY, JSON.stringify({ volume: 'loud', muted: 3 }));
  const s = createSettings(storage);
  assertEqual(s.volume, defaultSettings().volume);
  assertEqual(s.muted, false);
  const none = createSettings(null);
  none.setVolume(0.2); // nothing to save to: no error
  assertClose(none.volume, 0.2, 1e-9);
});

test('settings: difficulty defaults to Normal and persists across sessions', () => {
  const storage = memStorage();
  const s = createSettings(storage);
  assertEqual(s.difficulty.id, 'normal');
  s.setDifficulty('hard');
  assertEqual(createSettings(storage).difficulty.id, 'hard');
  storage.setItem(SETTINGS_KEY, JSON.stringify({ difficulty: 'invalid' }));
  assertEqual(createSettings(storage).difficulty.id, 'normal');
});

test('difficulty: rivals travel farther and impacts damage more at higher levels', () => {
  const route = straightRoute();
  const checkpoints = placeCheckpoints(route);
  const distances = [];
  const damages = [];
  for (const difficulty of DIFFICULTIES) {
    const field = createRivals({ route, checkpoints, laps: 1, vehicleType: 'compact', slots: gridSlots(route, 1) });
    const r = field.rivals[0];
    r.race.phase = 'running';
    const grid = createSegmentGrid();
    for (let i = 0; i < 1200; i++) {
      stepRivals(field, { dt: 1 / 60, frozen: false, grid, others: [], player: null, playerProgress: 0, speedFactor: difficulty.rivalSpeed });
    }
    distances.push(r.car.x);
    const career = createCareer(null);
    career.damage(20, difficulty.damage);
    damages.push(career.current.damage);
  }
  assert(distances[0] < distances[1] && distances[1] < distances[2], `rival distances ${distances}`);
  assert(damages[0] < damages[1] && damages[1] < damages[2], `damage ${damages}`);
  const original = createCareer(null);
  original.damage(20);
  assertClose(damages[2], original.current.damage, 1e-9, 'Hard retains the original damage');
});

test('workshop: upgrades show the next level and its total effect', () => {
  const engine = upgradeDescription('engine', 1);
  assert(engine.includes('Next level 2/3') && engine.includes('top speed +8%') && engine.includes('acceleration +14%'));
  assert(upgradeDescription('brakes', 3).includes('Max level 3/3: braking +30%'));
});

test('settings: key bindings saved as differences from the defaults', () => {
  const storage = memStorage();
  const defaults = { accelerate: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'] };
  const s = createSettings(storage);
  const live = s.applyBindings(defaults);
  assertEqual(live.accelerate.join(), 'ArrowUp,KeyW');
  live.accelerate = ['KeyI', 'KeyW'];
  s.saveBindings(live, defaults);
  assertEqual(JSON.parse(storage.getItem(SETTINGS_KEY)).keys.brake, undefined, 'only changes saved');
  const again = createSettings(storage).applyBindings(defaults, live);
  assertEqual(again, live, 'written into the same object');
  assertEqual(again.accelerate.join(), 'KeyI,KeyW');
  storage.setItem(SETTINGS_KEY, JSON.stringify({ keys: { brake: [3], accelerate: 'x' } }));
  assertEqual(createSettings(storage).applyBindings(defaults).brake.join(), 'ArrowDown,KeyS', 'bad entries ignored');
});

/** A straight 800 m road, for a rival field. */
function straightRoute() {
  const road = {
    id: 'r', name: 'Straight', cls: 'primary', width: 10, drivable: true, oneway: 0, layer: 0, tunnel: false,
    nodes: [1, 2, 3], points: new Float32Array([0, 0, 400, 0, 800, 0]),
  };
  const { route } = buildRaceRoute(buildRoadGraph([road]), [{ x: 0, y: 0 }, { x: 800, y: 0 }]);
  return route;
}

test('rivals: later race tiers have more skilled rivals and a stronger rubber band', () => {
  const route = straightRoute();
  const checkpoints = placeCheckpoints(route);
  const field = (tier) => createRivals({ route, checkpoints, laps: 1, vehicleType: 'compact', tier, slots: gridSlots(route, 3) });
  const easy = field(1);
  const hard = field(3);
  for (let i = 0; i < 3; i++) assert(hard.rivals[i].skill > easy.rivals[i].skill, `rival ${i}`);
  assert(hard.boost > easy.boost, 'rubber band');
  assertEqual(field(9).boost, RIVAL_CONFIG.tierBoost[RIVAL_CONFIG.tierBoost.length - 1], 'tier clamped');
});

test('vehicles: career looks and damage marks draw without error', async () => {
  const { drawVehicle } = await import('../src/render/sprites.js');
  const { VEHICLE_TUNING } = await import('../src/entities/vehicle-physics.js');
  const ctx = document.createElement('canvas').getContext('2d');
  for (const m of CAR_MODELS) {
    assert(m.look, `${m.id} has a look`);
    for (const damage of [0, 0.3, 0.6, 1]) {
      drawVehicle(ctx, { x: 0, y: 0, angle: 1 }, { type: m.type, look: m.look, tuning: VEHICLE_TUNING[m.type] }, { damage });
    }
  }
  assertEqual(ctx.getTransform().a, 1, 'transform restored');
});
