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
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let vf = car.vx * cos + car.vy * sin;
  let vr = -car.vx * sin + car.vy * cos;

  // Longitudinal: engine / brakes / reverse.
  let a = 0;
  if (c.throttle > 0) {
    a += vf < -0.5 ? t.brake * c.throttle : t.accel * c.throttle * Math.max(0, 1 - vf / t.maxSpeed);
  }
  if (c.brake > 0) {
    a -= vf > 0.5 ? t.brake * c.brake : t.reverseAccel * c.brake * Math.max(0, 1 + vf / t.maxReverse);
  }
  vf += a * s.traction * dt;

  // Resistances never reverse the direction of travel.
  const resist = (t.airDrag * vf * vf + t.rolling + s.rolling + (c.handbrake ? t.handbrakeDecel : 0)) * dt;
  vf = Math.abs(vf) <= resist ? 0 : vf - Math.sign(vf) * resist;

  // Lateral grip.
  vr *= Math.exp(-(c.handbrake ? t.handbrakeGrip : t.grip) * s.grip * dt);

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
