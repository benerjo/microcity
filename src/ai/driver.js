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
 * AI driving: low-level control shared by race rivals and civilian traffic, plus route
 * analysis for racing (speed profile, racing line, projection). Pure (no DOM).
 *
 * Steering is pure pursuit: aim at a point `lookahead` meters ahead and turn the wheels
 * by the angle that arcs the car onto it. Speed is a target: throttle below it, brake
 * above it. The speed profile caps the speed at each route vertex from the corner radius
 * (lateral grip) and from the braking distance to the next slower vertex.
 *
 * Route format (race-route.js): { points: [x0, y0, ...], cum: distance at each vertex,
 * widths: road width per segment, length, loop }.
 */

export const DRIVER_CONFIG = {
  /** Pure pursuit lookahead = base + perSpeed × speed (meters). */
  lookBaseM: 4,
  lookPerSpeed: 0.35,
  /** Corner radius estimate: the corner is cut over at most this distance (meters). */
  cornerCutM: 9,
  /** Racing line: distance over which an apex offset spreads (meters). */
  lineSpreadM: 30,
  /** Keep this much room between the car's center and the road edge (meters). */
  edgeMarginM: 1.4,
  /** Below target - this: full throttle; above target + brakeHyst: brake (m/s). */
  throttleBand: 0.6,
  brakeHyst: 0.8,
};

/** Wrapped (loop) or clamped (sprint) distance along a route. */
export function routeDistance(route, d) {
  if (route.loop) return ((d % route.length) + route.length) % route.length;
  return Math.max(0, Math.min(route.length, d));
}

/**
 * Index of the segment containing distance d (already wrapped / clamped).
 * @returns {number} segment index i (between vertices i and i + 1)
 */
export function segmentAt(route, d) {
  const cum = route.cum;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid; else hi = mid;
  }
  return lo;
}

/**
 * Closest point of the route to (x, y), searched in [hint - back, hint + ahead] only
 * (a route can pass near itself). Distances are unwrapped: on a loop the result can be
 * below 0 or above the length, staying continuous with the hint.
 * @returns {number} distance along the route, or the hint if nothing is in the window
 */
export function projectOnRoute(route, x, y, hint, back = 30, ahead = 60) {
  const p = route.points, cum = route.cum, L = route.length;
  const n = cum.length;
  let best = hint, bestD = Infinity;
  const shifts = route.loop ? 3 : 1;
  for (let s = 0; s < shifts; s++) {
    const shift = route.loop ? (s - 1) * L + Math.floor(hint / L) * L : 0;
    const from = hint - back - shift;
    if (from > L || hint + ahead - shift < 0) continue;
    // Start at the window (long routes: a tour has thousands of segments).
    for (let i = Math.max(0, segmentAt(route, Math.max(0, from)) - 1); i + 1 < n; i++) {
      const s0 = cum[i] + shift, s1 = cum[i + 1] + shift;
      if (s0 > hint + ahead) break;
      if (s1 < hint - back || s0 > hint + ahead || s1 - s0 < 1e-6) continue;
      const ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * i + 2], by = p[2 * i + 3];
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
      const qx = ax + dx * t - x, qy = ay + dy * t - y;
      const d2 = qx * qx + qy * qy;
      if (d2 < bestD) { bestD = d2; best = s0 + (s1 - s0) * t; }
    }
  }
  return best;
}

/** Heading change (radians, signed: + = right turn on screen) at route vertex i. */
export function signedTurnAt(route, i) {
  const p = route.points;
  const n = route.cum.length;
  const prev = i > 0 ? i - 1 : route.loop ? n - 2 : -1;
  const next = i < n - 1 ? i + 1 : route.loop ? 1 : -1;
  if (prev < 0 || next < 0) return 0;
  const ax = p[2 * i] - p[2 * prev], ay = p[2 * i + 1] - p[2 * prev + 1];
  const bx = p[2 * next] - p[2 * i], by = p[2 * next + 1] - p[2 * i + 1];
  if (!(ax || ay) || !(bx || by)) return 0;
  return Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
}

/** Length of the route segment ending at vertex i (wrapping on loops), 0 if none. */
function segBefore(route, i) {
  if (i > 0) return route.cum[i] - route.cum[i - 1];
  const n = route.cum.length;
  return route.loop ? route.cum[n - 1] - route.cum[n - 2] : 0;
}
function segAfter(route, i) {
  const n = route.cum.length;
  if (i < n - 1) return route.cum[i + 1] - route.cum[i];
  return route.loop ? route.cum[1] - route.cum[0] : 0;
}

/**
 * Maximum speed at each route vertex (m/s): corner radius from the turn angle, capped
 * by lateral grip (v = √(a·r)), then lowered so the car can brake in time for every
 * slower vertex ahead (v² = v_next² + 2·b·distance).
 * @param {any} route
 * @param {{ latAccel: number, brake: number, maxSpeed: number }} limits m/s², m/s², m/s
 * @returns {Float32Array}
 */
export function speedProfile(route, { latAccel, brake, maxSpeed }, config = DRIVER_CONFIG) {
  const n = route.cum.length;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const turn = Math.abs(signedTurnAt(route, i));
    if (turn < 0.02) { v[i] = maxSpeed; continue; }
    const cut = Math.min(config.cornerCutM, segBefore(route, i) / 2 || config.cornerCutM, segAfter(route, i) / 2 || config.cornerCutM);
    const radius = Math.max(cut, 1) / Math.tan(Math.min(turn, 3) / 2);
    v[i] = Math.min(maxSpeed, Math.sqrt(latAccel * radius));
  }
  if (!route.loop) v[n - 1] = Math.min(v[n - 1], maxSpeed);
  // Braking: backwards (twice around on a loop so the start sees the end).
  const passes = route.loop ? 2 : 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let i = n - 2; i >= 0; i--) {
      const next = v[i + 1];
      const lim = Math.sqrt(next * next + 2 * brake * (route.cum[i + 1] - route.cum[i]));
      if (lim < v[i]) v[i] = lim;
    }
    if (route.loop) v[n - 1] = v[0] = Math.min(v[0], v[n - 1]);
  }
  return v;
}

/**
 * Speed allowed at distance d: braking curve towards the end vertex of its segment.
 * @param {any} route @param {Float32Array} profile @param {number} d wrapped / clamped
 */
export function profileSpeedAt(route, profile, d, brake) {
  const i = segmentAt(route, d);
  const j = Math.min(i + 1, route.cum.length - 1);
  const rest = route.cum[j] - d;
  const vEnd = profile[j];
  return Math.sqrt(vEnd * vEnd + 2 * brake * Math.max(0, rest));
}

/**
 * Racing line as a lateral offset per vertex (meters, + = right of the driving
 * direction): towards the inside of each corner, spread along the route so the car
 * enters wide-ish and cuts the apex, kept inside the road.
 * @returns {Float32Array}
 */
export function racingLine(route, config = DRIVER_CONFIG) {
  const n = route.cum.length;
  const apex = new Float32Array(n);
  const room = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const w = route.widths[Math.min(i, route.widths.length - 1)] || 7;
    room[i] = Math.max(0, w / 2 - config.edgeMarginM);
    const turn = signedTurnAt(route, i);
    apex[i] = Math.sign(turn) * room[i] * Math.min(1, Math.abs(turn) / 0.8);
  }
  const out = new Float32Array(n);
  const R = config.lineSpreadM;
  for (let i = 0; i < n; i++) {
    if (!apex[i]) continue;
    for (let j = i; j >= 0 && route.cum[i] - route.cum[j] < R; j--) {
      out[j] += apex[i] * (1 - (route.cum[i] - route.cum[j]) / R);
    }
    for (let j = i + 1; j < n && route.cum[j] - route.cum[i] < R; j++) {
      out[j] += apex[i] * (1 - (route.cum[j] - route.cum[i]) / R);
    }
  }
  for (let i = 0; i < n; i++) out[i] = Math.max(-room[i], Math.min(room[i], out[i]));
  return out;
}

/**
 * Point on the route at distance d, shifted sideways by `offset` (+ = right).
 * @param {{ x: number, y: number, dirX: number, dirY: number }} out
 */
export function offsetPointAt(route, d, offset, out) {
  const p = route.points, cum = route.cum;
  const i = segmentAt(route, d);
  let j = Math.min(i + 1, cum.length - 1);
  while (j < cum.length - 1 && cum[j] - cum[i] < 1e-6) j++;
  const len = cum[j] - cum[i] || 1;
  const t = Math.max(0, Math.min(1, (d - cum[i]) / len));
  const ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * j], by = p[2 * j + 1];
  const l = Math.hypot(bx - ax, by - ay) || 1;
  out.dirX = (bx - ax) / l;
  out.dirY = (by - ay) / l;
  out.x = ax + (bx - ax) * t - out.dirY * offset;
  out.y = ay + (by - ay) * t + out.dirX * offset;
  return out;
}

/** Interpolated per-vertex value (racing line offset) at distance d. */
export function valueAt(route, values, d) {
  const i = segmentAt(route, d);
  const j = Math.min(i + 1, route.cum.length - 1);
  const len = route.cum[j] - route.cum[i];
  const t = len > 1e-6 ? (d - route.cum[i]) / len : 0;
  return values[i] + (values[j] - values[i]) * Math.max(0, Math.min(1, t));
}

/** Pure pursuit lookahead distance for a speed. */
export function lookahead(speed, config = DRIVER_CONFIG) {
  return config.lookBaseM + config.lookPerSpeed * Math.abs(speed);
}

/**
 * Set the car's steering towards a target point (pure pursuit) and its throttle /
 * brake towards a target speed. Reversing: aim with the rear (steering inverted).
 * @param {ReturnType<import('../entities/vehicle-physics.js').createVehicle>} car
 * @param {number} tx @param {number} ty target point
 * @param {number} targetSpeed m/s (0 = stop)
 */
export function driveTowards(car, tx, ty, targetSpeed, config = DRIVER_CONFIG) {
  const t = car.tuning;
  const c = car.controls;
  const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
  const dx = tx - car.x, dy = ty - car.y;
  const fwd = dx * cos + dy * sin;
  const side = -dx * sin + dy * cos; // + = target on the right
  const dist = Math.hypot(dx, dy) || 1;
  // Curvature of the arc through the target: 2·sin(alpha) / distance.
  const curvature = (2 * side) / (dist * dist);
  const wheel = Math.atan(curvature * t.wheelBase);
  const maxWheel = t.maxSteer / (1 + Math.abs(car.speed) / t.steerFalloff);
  c.steer = Math.max(-1, Math.min(1, wheel / maxWheel));
  if (fwd < 0 && Math.abs(side) < dist * 0.5) c.steer = side >= 0 ? 1 : -1; // target behind: full lock
  c.handbrake = false;
  const v = car.speed;
  if (v < targetSpeed - config.throttleBand) {
    c.throttle = 1;
    c.brake = 0;
  } else if (v > targetSpeed + config.brakeHyst) {
    c.throttle = 0;
    c.brake = Math.min(1, (v - targetSpeed) / 4 + 0.2);
  } else {
    // Hold: enough throttle to beat drag and rolling resistance.
    c.throttle = targetSpeed > 0.5 ? Math.min(1, (t.rolling + t.airDrag * v * v) / t.accel + 0.05) : 0;
    c.brake = targetSpeed <= 0.5 && v > 0.1 ? 0.5 : 0;
  }
}

/** Reverse out of a stuck spot, steering the other way. */
export function reverseOut(car, steerSign) {
  const c = car.controls;
  c.throttle = 0;
  c.brake = 1;
  c.handbrake = false;
  c.steer = steerSign;
}

/*
 * Paths of points { x, y, v } (v: speed limit at the point), followed point by point:
 * used by the police (A* paths on the road graph).
 */

/**
 * Index of the next point to drive to: skips the points the car has passed.
 * @param {{ x: number, y: number }[]} path @param {number} i @returns {number}
 */
export function advancePath(path, i, x, y) {
  while (i < path.length - 1) {
    const a = path[i - 1] || path[i], b = path[i];
    const passed = (x - b.x) * (b.x - a.x) + (y - b.y) * (b.y - a.y) > 0;
    if (!passed && Math.hypot(x - b.x, y - b.y) > 2.5) break;
    i++;
  }
  return i;
}

/** Point `dist` meters along the path from (x, y) through points i, i+1... */
export function pathLookPoint(path, i, x, y, dist, out) {
  let left = dist;
  for (let k = i; k < path.length; k++) {
    const l = Math.hypot(path[k].x - x, path[k].y - y);
    if (l >= left && l > 1e-9) { out.x = x + ((path[k].x - x) * left) / l; out.y = y + ((path[k].y - y) * left) / l; return out; }
    left -= l;
    x = path[k].x; y = path[k].y;
  }
  out.x = x; out.y = y;
  return out;
}

/**
 * Speed allowed by the point limits ahead (braking curves).
 * @param {number} brake planning deceleration (m/s²)
 */
export function pathSpeed(path, i, x, y, brake, horizonM = 120) {
  let v = Infinity, along = 0;
  for (let k = i; k < path.length && along < horizonM; k++) {
    along += Math.hypot(path[k].x - x, path[k].y - y);
    x = path[k].x; y = path[k].y;
    v = Math.min(v, Math.sqrt(path[k].v * path[k].v + 2 * brake * along));
  }
  return v;
}

/**
 * Speed limits at path points from the turn angle between their segments.
 * @param {{ x: number, y: number, v: number }[]} path
 * @param {number} cruise @param {number} latAccel @param {number} [cutM]
 */
export function limitTurns(path, cruise, latAccel, cutM = 7) {
  for (let k = 0; k < path.length; k++) {
    path[k].v = cruise;
    if (k === 0 || k === path.length - 1) continue;
    const ax = path[k].x - path[k - 1].x, ay = path[k].y - path[k - 1].y;
    const bx = path[k + 1].x - path[k].x, by = path[k + 1].y - path[k].y;
    const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
    if (turn < 0.15) continue;
    const r = cutM / Math.tan(Math.min(turn, 3) / 2);
    path[k].v = Math.max(4, Math.min(cruise, Math.sqrt(latAccel * r)));
  }
  return path;
}
