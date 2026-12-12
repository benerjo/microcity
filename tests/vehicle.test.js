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
import { test, assert, assertClose, assertEqual } from './runner.js';
import { createVehicle, stepVehicle, lerpTransform, VEHICLE_TUNING } from '../src/entities/vehicle-physics.js';

const DT = 1 / 60;

function run(car, seconds, controls = {}) {
  Object.assign(car.controls, { throttle: 0, brake: 0, steer: 0, handbrake: false }, controls);
  for (let i = 0; i < Math.round(seconds / DT); i++) stepVehicle(car, DT);
  return car;
}

const speedOf = (car) => Math.hypot(car.vx, car.vy);

test('vehicle: accelerates in a straight line along its heading', () => {
  const car = run(createVehicle('compact', 0, 0, 0), 3, { throttle: 1 });
  assert(car.speed > 15 && car.speed < 30, `speed after 3 s: ${car.speed.toFixed(1)}`);
  assertClose(car.angle, 0, 1e-9);
  assertClose(car.y, 0, 1e-6);
  assert(car.x > 20, 'moved east');
});

test('vehicle: never exceeds its max speed', () => {
  const car = run(createVehicle('compact', 0, 0, 1), 40, { throttle: 1 });
  assert(car.speed <= car.tuning.maxSpeed, `top speed ${car.speed.toFixed(1)}`);
  assert(car.speed > 25, `reaches a decent top speed: ${car.speed.toFixed(1)}`);
});

test('vehicle: coasts to a full stop and stays stopped', () => {
  const car = run(createVehicle('compact', 0, 0, 0), 3, { throttle: 1 });
  run(car, 30);
  assertEqual(car.speed, 0);
  const x = car.x;
  run(car, 1);
  assertEqual(car.x, x, 'no creeping');
});

test('vehicle: braking stops much sooner than coasting', () => {
  function stoppingDistance(controls) {
    const car = run(createVehicle('compact', 0, 0, 0), 3, { throttle: 1 });
    const x0 = car.x;
    Object.assign(car.controls, { throttle: 0, brake: 0 }, controls);
    let steps = 0;
    while (car.speed > 0 && steps++ < 60 * 120) stepVehicle(car, DT);
    return car.x - x0;
  }
  const braking = stoppingDistance({ brake: 1 });
  const coasting = stoppingDistance({});
  assert(braking < 25, `braking distance ${braking.toFixed(1)} m`);
  assert(braking * 4 < coasting, `braking ${braking.toFixed(1)} m vs coasting ${coasting.toFixed(1)} m`);
});

test('vehicle: brake key reverses from standstill, capped', () => {
  const car = run(createVehicle('compact', 0, 0, 0), 10, { brake: 1 });
  assert(car.speed < -3, `reversing at ${car.speed.toFixed(1)}`);
  assert(car.speed >= -car.tuning.maxReverse, 'reverse cap');
  assert(car.x < 0, 'moved backwards');
});

test('vehicle: steering right turns clockwise, left counter-clockwise', () => {
  const r = run(createVehicle('compact', 0, 0, 0), 2, { throttle: 1 });
  const l = run(createVehicle('compact', 0, 0, 0), 2, { throttle: 1 });
  run(r, 1, { throttle: 1, steer: 1 });
  run(l, 1, { throttle: 1, steer: -1 });
  assert(r.angle > 0.3, `right turn angle ${r.angle.toFixed(2)}`);
  assert(l.angle < -0.3, `left turn angle ${l.angle.toFixed(2)}`);
  assert(r.y > 0 && l.y < 0, 'right goes south (y down), left goes north');
});

test('vehicle: no turning in place', () => {
  const car = run(createVehicle('compact', 0, 0, 0), 2, { steer: 1 });
  assertClose(car.angle, 0, 1e-9);
});

test('vehicle: handbrake turn drifts (more slip, more rotation)', () => {
  const grip = run(createVehicle('compact', 0, 0, 0), 3, { throttle: 1 });
  const drift = run(createVehicle('compact', 0, 0, 0), 3, { throttle: 1 });
  let maxSlipGrip = 0;
  let maxSlipDrift = 0;
  for (let i = 0; i < 40; i++) {
    run(grip, DT, { throttle: 1, steer: 1 });
    run(drift, DT, { throttle: 1, steer: 1, handbrake: true });
    maxSlipGrip = Math.max(maxSlipGrip, Math.abs(grip.slip));
    maxSlipDrift = Math.max(maxSlipDrift, Math.abs(drift.slip));
  }
  assert(maxSlipDrift > 2 * maxSlipGrip, `slip drift ${maxSlipDrift.toFixed(2)} vs grip ${maxSlipGrip.toFixed(2)}`);
  assert(drift.angle > grip.angle, 'handbrake rotates the car more');
  assert(speedOf(drift) < speedOf(grip), 'handbrake slows the car');
});

test('vehicle: lerpTransform interpolates between steps', () => {
  const car = run(createVehicle('compact', 0, 0, 0), 1, { throttle: 1 });
  const mid = lerpTransform(car, 0.5);
  assertClose(mid.x, (car.prevX + car.x) / 2, 1e-9);
});

test('vehicle: every type is drivable and the sports car is faster than the van', () => {
  const top = {};
  for (const type of Object.keys(VEHICLE_TUNING)) {
    const car = createVehicle(type, 0, 0, 0);
    car.controls.throttle = 1;
    for (let i = 0; i < 60 * 20; i++) stepVehicle(car, 1 / 60);
    const heavy = type === 'bus' || type === 'truck';
    assert(car.speed > (heavy ? 15 : 20), `${type} reaches speed`);
    top[type] = car.speed;
  }
  assert(top.sports > top.sedan && top.sedan > top.van && top.van > top.bus, JSON.stringify(top));
});
