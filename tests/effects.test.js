import { test, assert, assertEqual } from './runner.js';
import { createEffects, EFFECTS_CONFIG } from '../src/render/effects.js';
import { createVehicle, stepVehicle } from '../src/entities/vehicle-physics.js';
import { createRng } from '../src/core/rng.js';

const DT = 1 / 60;

test('rng: seeded sequences repeat and stay in [0, 1)', () => {
  const a = createRng(42), b = createRng(42);
  for (let i = 0; i < 100; i++) {
    const v = a.next();
    assertEqual(v, b.next());
    assert(v >= 0 && v < 1, `in range: ${v}`);
  }
  assert(createRng(1).next() !== createRng(2).next(), 'seeds differ');
});

test('effects: straight driving leaves no marks, a handbrake turn does', () => {
  const fx = createEffects();
  const car = createVehicle('compact', 0, 0, 0);
  car.controls.throttle = 1;
  for (let i = 0; i < 180; i++) { stepVehicle(car, DT); fx.update(car, DT); }
  assertEqual(fx.skidCount, 0, 'no marks going straight');
  car.controls.throttle = 0;
  car.controls.handbrake = true;
  car.controls.steer = 1;
  for (let i = 0; i < 60; i++) { stepVehicle(car, DT); fx.update(car, DT); }
  assert(fx.skidCount > 10, `marks while drifting: ${fx.skidCount}`);
  assert(fx.live().smoke > 0, 'tire smoke');
});

test('effects: impacts throw sparks and shake the camera, both decay', () => {
  const fx = createEffects();
  const car = createVehicle('compact', 0, 0, 0);
  fx.update(car, DT, 12, { x: 2, y: 0, nx: -1, ny: 0 });
  assert(fx.live().sparks > 10, 'sparks');
  assert(fx.shake.amount > 0.3, `shake ${fx.shake.amount}`);
  fx.update(car, DT, 1, { x: 2, y: 0, nx: -1, ny: 0 });
  const after = fx.live().sparks;
  for (let i = 0; i < 60; i++) fx.update(car, DT);
  assertEqual(fx.live().sparks, 0, 'sparks gone');
  assert(fx.shake.amount < 0.01, 'shake gone');
  assert(after > 0, 'small impacts add no sparks but keep existing ones');
});

test('effects: skid buffer is bounded', () => {
  const cfg = { ...EFFECTS_CONFIG, skid: { ...EFFECTS_CONFIG.skid, max: 50 } };
  const fx = createEffects(cfg);
  const car = createVehicle('compact', 0, 0, 0);
  car.vx = 20; car.speed = 20; car.slip = 5; car.controls.handbrake = true;
  for (let i = 0; i < 600; i++) { car.x += 0.5; fx.update(car, DT); }
  assertEqual(fx.skidCount, 50);
});
