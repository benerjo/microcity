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
 * Arcade vehicle physics ("bicycle" model with lateral grip).
 *
 * Velocity is split into forward (vf) and lateral (vr) components in the car frame.
 * Engine, brakes and drag act on vf; grip damps vr every step (low grip while
 * handbraking -> drift). Yaw rate comes from speed and steering angle and is
 * smoothed, so impacts can add spin that then decays.
 *
 * Conventions: angle 0 = east, positive = clockwise on screen (y points south).
 * Steering input +1 = right.
 */

const COMPACT = {
  length: 4.3,
  width: 1.85,
  wheelBase: 2.6,
  maxSpeed: 42,          // m/s, engine stops pushing here (~150 km/h)
  maxReverse: 9,         // m/s
  accel: 9,              // m/s² at standstill
  brake: 16,             // m/s²
  reverseAccel: 5,       // m/s²
  rolling: 0.6,          // m/s², rolling resistance
  airDrag: 0.0028,       // 1/m, deceleration = airDrag * v²
  grip: 10,              // 1/s, lateral velocity damping
  handbrakeGrip: 1.1,    // 1/s while handbraking
  handbrakeDecel: 5,     // m/s² while handbraking
  maxSteer: 0.6,         // rad at standstill
  steerFalloff: 16,      // m/s at which steering is halved
  steerRate: 4,          // rad/s, how fast the wheels turn
  yawResponse: 12,       // 1/s, how fast the yaw rate follows the steering
  handbrakeYaw: 1.6,     // yaw multiplier while handbraking
  restitution: 0.25,     // bounce on walls
  wallFriction: 0.35,    // tangential speed lost per unit of impact
  impactSpin: 0.08,      // spin added by off-center impacts
};

const SEDAN = { ...COMPACT, length: 4.7, width: 1.9, wheelBase: 2.8, maxSpeed: 48, accel: 9.8, grip: 10.5 };

/** Per vehicle type; types other than compact override the compact values. */
export const VEHICLE_TUNING = {
  compact: COMPACT,
  sedan: SEDAN,
  sports: { ...COMPACT, length: 4.4, width: 1.9, wheelBase: 2.6, maxSpeed: 58, accel: 12, brake: 19, grip: 12, steerFalloff: 20 },
  van: { ...COMPACT, length: 5.2, width: 2.1, wheelBase: 3.2, maxSpeed: 36, accel: 6, brake: 12, grip: 8, maxSteer: 0.55, restitution: 0.15, impactSpin: 0.05 },
  taxi: SEDAN,
  police: { ...SEDAN, maxSpeed: 52, accel: 10.5, grip: 10.5 },
  // Dealer cars (gameplay/cars.js CAR_MODELS) and the small cars of the traffic.
  micro: { ...COMPACT, length: 3.6, width: 1.65, wheelBase: 2.3, maxSpeed: 38, accel: 8, grip: 10.5, maxSteer: 0.65 },
  pickup: { ...COMPACT, length: 5.3, width: 1.95, wheelBase: 3.1, maxSpeed: 40, accel: 7.5, brake: 13, grip: 8.5, restitution: 0.18, impactSpin: 0.06 },
  estate: { ...SEDAN, length: 4.8, maxSpeed: 46, accel: 9.4 },
  hothatch: { ...COMPACT, length: 4.2, maxSpeed: 50, accel: 11, brake: 18, grip: 11.5, steerFalloff: 18 },
  suv: { ...SEDAN, length: 4.8, width: 2, wheelBase: 2.85, maxSpeed: 47, accel: 9.5, brake: 15, grip: 9.5, restitution: 0.2 },
  rally: { ...COMPACT, length: 4.3, width: 1.85, maxSpeed: 53, accel: 11.5, brake: 18, grip: 11, handbrakeGrip: 1.5, handbrakeYaw: 1.9, steerFalloff: 19 },
  roadster: { ...COMPACT, length: 4, width: 1.75, wheelBase: 2.4, maxSpeed: 54, accel: 11, brake: 19, grip: 12.5, steerFalloff: 20 },
  muscle: { ...SEDAN, length: 4.9, width: 1.95, wheelBase: 2.9, maxSpeed: 61, accel: 12.5, brake: 16, grip: 9.5, handbrakeGrip: 0.9, steerFalloff: 19 },
  gt: { ...SEDAN, length: 4.7, width: 1.95, maxSpeed: 63, accel: 13, brake: 20, grip: 12.5, steerFalloff: 21 },
  super: { ...COMPACT, length: 4.5, width: 2, wheelBase: 2.7, maxSpeed: 68, accel: 15, brake: 22, grip: 14, steerFalloff: 23 },
  // The makers' new models (M22, docs/CARS.md "New handling types").
  warmhatch: { ...COMPACT, maxSpeed: 46, accel: 10, brake: 16, grip: 11, steerFalloff: 17 },
  jeep: { ...COMPACT, length: 3.9, width: 1.8, wheelBase: 2.35, maxSpeed: 37, accel: 8, grip: 9.5, offroad: 0.6, restitution: 0.18 },
  rallyevo: { ...COMPACT, length: 4.35, width: 1.95, maxSpeed: 58, accel: 13.5, brake: 19, grip: 12.5, handbrakeGrip: 1.4, handbrakeYaw: 1.9, steerFalloff: 20, offroad: 0.3 },
  luxury: { ...SEDAN, length: 5.1, width: 1.95, wheelBase: 3.1, maxSpeed: 57, accel: 11, brake: 17, grip: 10.5, restitution: 0.18, impactSpin: 0.05 },
  track: { ...COMPACT, length: 3.9, width: 1.8, wheelBase: 2.35, maxSpeed: 60, accel: 13, brake: 22, grip: 14, steerFalloff: 22 },
  pony: { ...SEDAN, length: 4.6, width: 1.85, wheelBase: 2.75, maxSpeed: 49, accel: 10.5, brake: 16, grip: 9.5, handbrakeGrip: 0.8, steerFalloff: 18 },
  supersaloon: { ...SEDAN, length: 5, width: 1.95, wheelBase: 3, maxSpeed: 64, accel: 14, brake: 18, grip: 11, handbrakeGrip: 0.9, steerFalloff: 20 },
  berlinetta: { ...SEDAN, length: 4.5, width: 1.95, wheelBase: 2.7, maxSpeed: 64, accel: 13.5, brake: 21, grip: 13.5, steerFalloff: 22 },
  superR: { ...COMPACT, length: 4.6, width: 2, wheelBase: 2.7, maxSpeed: 72, accel: 16, brake: 23, grip: 15, steerFalloff: 24 },
  evmicro: { ...COMPACT, length: 3.4, width: 1.6, wheelBase: 2.2, maxSpeed: 36, accel: 10, grip: 10.5, maxSteer: 0.65, accelFade: 0.6 },
  ev: { ...COMPACT, length: 4.2, maxSpeed: 47, accel: 11.5, grip: 10.5, accelFade: 0.7 },
  evsport: { ...SEDAN, maxSpeed: 55, accel: 14, grip: 11.5, steerFalloff: 19, accelFade: 0.7 },
  evperf: { ...COMPACT, length: 4.6, width: 1.95, wheelBase: 2.7, maxSpeed: 62, accel: 16, brake: 19, grip: 12.5, steerFalloff: 20, accelFade: 0.7 },
  hyper: { ...COMPACT, length: 4.6, width: 2.05, wheelBase: 2.75, maxSpeed: 76, accel: 17, brake: 24, grip: 15.5, steerFalloff: 23 },
  hyperX: { ...COMPACT, length: 4.8, width: 2.05, wheelBase: 2.8, maxSpeed: 82, accel: 18.5, brake: 25, grip: 16, steerFalloff: 24 },
  // Heavy traffic: slow, heavy (mass is the footprint, world/vehicle-contacts.js), wide turns.
  bus: { ...COMPACT, length: 12, width: 2.55, wheelBase: 6.2, maxSpeed: 26, accel: 4.5, rolling: 0.35, airDrag: 0.0016, brake: 8, grip: 7, maxSteer: 0.6, steerFalloff: 10, restitution: 0.1, impactSpin: 0.02 },
  truck: { ...COMPACT, length: 8.5, width: 2.5, wheelBase: 4.8, maxSpeed: 27, accel: 5, rolling: 0.35, airDrag: 0.0016, brake: 8.5, grip: 7, maxSteer: 0.6, steerFalloff: 10, restitution: 0.1, impactSpin: 0.02 },
};

/**
 * @param {keyof typeof VEHICLE_TUNING} type
 * @param {number} x @param {number} y @param {number} angle
 * @param {typeof COMPACT} [tuning] own physics (the player's car: upgrades, damage)
 */
export function createVehicle(type, x, y, angle, tuning = VEHICLE_TUNING[type]) {
  if (!tuning) throw new Error(`Unknown vehicle type "${type}"`);
  return {
    type,
    tuning,
    halfLength: tuning.length / 2,
    halfWidth: tuning.width / 2,
    x, y, angle,
    prevX: x, prevY: y, prevAngle: angle,
    vx: 0, vy: 0,
    yawRate: 0,
    steer: 0,
    /** Signed forward speed (m/s), negative when reversing. */
    speed: 0,
    /** Lateral (sideways) speed in m/s; large values mean drifting. */
    slip: 0,
    controls: { throttle: 0, brake: 0, steer: 0, handbrake: false },
  };
}

/** Reference surface: no change to the tuning. */
const ASPHALT = Object.freeze({ grip: 1, traction: 1, rolling: 0 });

/**
 * Advance one fixed step. Does not handle collisions.
 * @param {ReturnType<typeof createVehicle>} car
 * @param {number} dt seconds
 */
export function stepVehicle(car, dt) {
  const t = car.tuning;
  const c = car.controls;
  // What the wheels are on (world/surface.js): grip, traction, extra rolling resistance.
  const s = car.surface || ASPHALT;
  // offroad (a 4x4, a rally car): this share of a loose surface's grip and traction loss is
  // ignored.
  const off = t.offroad || 0;
  const sGrip = s.grip + (1 - s.grip) * off;
  const sTraction = s.traction + (1 - s.traction) * off;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let vf = car.vx * cos + car.vy * sin;
  let vr = -car.vx * sin + car.vy * cos;

  // Longitudinal: engine / brakes / reverse.
  let a = 0;
  if (c.throttle > 0) {
    // accelFade < 1 (electric cars): the push stays strong up to the top speed.
    a += vf < -0.5 ? t.brake * c.throttle
      : vf >= t.maxSpeed ? 0 : t.accel * c.throttle * Math.max(0, 1 - (t.accelFade ?? 1) * vf / t.maxSpeed);
  }
  if (c.brake > 0) {
    a -= vf > 0.5 ? t.brake * c.brake : t.reverseAccel * c.brake * Math.max(0, 1 + vf / t.maxReverse);
  }
  vf += a * sTraction * dt;

  // Resistances never reverse the direction of travel.
  const resist = (t.airDrag * vf * vf + t.rolling + s.rolling + (c.handbrake ? t.handbrakeDecel : 0)) * dt;
  vf = Math.abs(vf) <= resist ? 0 : vf - Math.sign(vf) * resist;

  // Lateral grip.
  vr *= Math.exp(-(c.handbrake ? t.handbrakeGrip : t.grip) * sGrip * dt);

  // Steering: less wheel angle at speed, wheels turn at a finite rate.
  const target = c.steer * t.maxSteer / (1 + Math.abs(vf) / t.steerFalloff);
  const maxDelta = t.steerRate * dt;
  car.steer += Math.max(-maxDelta, Math.min(maxDelta, target - car.steer));

  const yawTarget = (vf * Math.tan(car.steer) / t.wheelBase) * (c.handbrake ? t.handbrakeYaw : 1);
  car.yawRate += (yawTarget - car.yawRate) * (1 - Math.exp(-t.yawResponse * dt));

  car.prevX = car.x;
  car.prevY = car.y;
  car.prevAngle = car.angle;

  car.vx = cos * vf - sin * vr;
  car.vy = sin * vf + cos * vr;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.angle += car.yawRate * dt;
  car.speed = vf;
  car.slip = vr;
}

/**
 * Put a car somewhere at rest (race start line, restart).
 * @param {ReturnType<typeof createVehicle>} car
 * @param {number} x @param {number} y @param {number} angle
 */
export function resetVehicle(car, x, y, angle) {
  car.x = car.prevX = x;
  car.y = car.prevY = y;
  car.angle = car.prevAngle = angle;
  car.vx = car.vy = car.yawRate = car.steer = car.speed = car.slip = 0;
}

/** Interpolated render transform. alpha in [0, 1). */
export function lerpTransform(car, alpha, out = { x: 0, y: 0, angle: 0 }) {
  out.x = car.prevX + (car.x - car.prevX) * alpha;
  out.y = car.prevY + (car.y - car.prevY) * alpha;
  out.angle = car.prevAngle + (car.angle - car.prevAngle) * alpha;
  return out;
}
