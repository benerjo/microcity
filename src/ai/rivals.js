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
 * Race rivals: AI cars driving the race route on a racing line, braking for corners
 * (speed profile), overtaking slower cars, with rubber banding towards the player.
 * Each rival has its own race state (race.js), so checkpoints, laps and finishing work
 * exactly as for the player. A few seconds after finishing, a rival leaves the map
 * (`car.gone`): it stays in the standings only. Pure (no DOM): the session steps them every fixed step.
 */
import { createVehicle, stepVehicle, resetVehicle } from '../entities/vehicle-physics.js';
import { resolveVehicleCollisions, boxHitsGrid } from '../world/collision.js';
import { createRace, stepRace, passGate } from '../gameplay/race.js';
import { pointAt } from '../gameplay/race-route.js';
import {
  speedProfile, racingLine, projectOnRoute, routeDistance, profileSpeedAt, offsetPointAt,
  valueAt, lookahead, driveTowards, reverseOut,
} from './driver.js';
import { sameLevel } from '../world/levels.js';

export const RIVAL_CONFIG = {
  count: 3,
  /** Rivals per race tier (index = tier); a race definition can override with `rivals`. */
  tierCount: [3, 3, 4, 4],
  /** Skill of each rival (index 0 first): scales cornering grip and top speed. */
  skills: [0.97, 0.92, 0.87],
  /** Skill multiplier per race tier (index = tier, gameplay/economy.js raceTier): easy
   * first races, harder ones once the player has a faster, upgraded car. */
  tierSkill: [1, 0.95, 1, 1.03],
  /** Rubber band boost per tier (rivals far behind catch up harder in late tiers). */
  tierBoost: [0.1, 0.08, 0.1, 0.13],
  /** Body colors (render/sprites.js CAR_PAINT), by rival index. */
  colors: ['blue', 'green', 'purple', 'black'],
  /** Lateral acceleration the AI dares in corners at skill 1 (m/s²). */
  latAccel: 9,
  /** Braking the AI plans with (m/s², below the car's real brakes). */
  planBrake: 9,
  /** Rubber band: gap to the player (meters, + = rival behind) giving full effect. */
  bandRangeM: 250,
  /** Max boost when far behind / max slowdown when far ahead (fraction of speed). */
  bandBoost: 0.1,
  bandSlow: 0.12,
  /** Max slowdown when far ahead, per tier: late tiers wait less for the player. */
  tierBandSlow: [0.12, 0.12, 0.07, 0.03],
  /** Corner speed follows the car's grip: sqrt(grip / gripRef) (a van corners slower
   * than a coupé). */
  gripRef: 10,
  /** Lateral spread of the rivals around the racing line (meters). */
  laneSpreadM: 0.8,
  /** Overtaking: look this far ahead for a slower car in the way (meters). */
  passLookM: 16,
  /** Side step when passing (meters), limited by the road width. */
  passOffsetM: 2.4,
  /** Starting grid: rows this far apart (meters), columns this far off center. */
  gridRowM: 7.5,
  gridColM: 1.7,
  /** Stuck: slower than this (m/s) for stuckS -> reverse for reverseS. */
  stuckSpeed: 1,
  stuckS: 1.2,
  reverseS: 1.1,
  /** Off the route by more than this (meters) or stuck this long, and far from the
   * player: put back on the route. */
  lostM: 30,
  lostS: 8,
  respawnAwayM: 70,
  /** After the finish: cruise on at this speed (m/s) for this long, then leave the map
   * (stopped on the line, a rival would block the others). */
  coolDownSpeed: 8,
  coolDownS: 4,
  /** A gate missed off the line (pushed wide in a corner): counted once the rival is
   * this far past it along the route (the AI never drives back), up to missedGateMaxM. */
  missedGateM: 25,
  missedGateMaxM: 200,
};

/**
 * Rivals in a race: its own `rivals`, else the count of its tier.
 * @param {{ rivals?: number, tier?: number }} def
 */
export function rivalCount(def, config = RIVAL_CONFIG) {
  if (def.rivals != null) return def.rivals;
  const t = Math.max(0, Math.min(config.tierCount.length - 1, def.tier || 1));
  return config.tierCount[t];
}

/**
 * Start grid slots behind the start line, front row first. Slot positions follow the
 * route backwards on a loop, and the start direction backwards on a sprint. A slot whose
 * car box would hit a wall moves to the center, then further back.
 * @param {any} route
 * @param {number} count
 * @param {(x: number, y: number, angle: number) => boolean} isFree
 * @returns {{ x: number, y: number, angle: number }[]}
 */
export function gridSlots(route, count, isFree = () => true, config = RIVAL_CONFIG) {
  const start = pointAt(route, 0);
  const angle = Math.atan2(start.dirY, start.dirX);
  const width = route.widths[0] || 7;
  const col = width >= 5.5 ? Math.min(config.gridColM, width / 2 - 1.1) : 0;
  const slots = [];
  const at = (back, lateral) => {
    let x, y, dirX, dirY;
    if (route.loop) {
      const p = pointAt(route, route.length - back);
      ({ x, y, dirX, dirY } = p);
      if (back === 0) ({ dirX, dirY } = start);
    } else {
      x = start.x - start.dirX * back;
      y = start.y - start.dirY * back;
      dirX = start.dirX;
      dirY = start.dirY;
    }
    return { x: x - dirY * lateral, y: y + dirX * lateral, angle: Math.atan2(dirY, dirX) };
  };
  const taken = (s) => slots.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 4.5);
  const lanes = col ? [-col, col, 0] : [0];
  for (let row = 0; slots.length < count && row < 12; row++) {
    for (const lateral of lanes) {
      if (slots.length >= count) break;
      const s = at(row * config.gridRowM, lateral);
      if (isFree(s.x, s.y, s.angle) && !taken(s)) slots.push(s);
    }
  }
  while (slots.length < count) slots.push({ ...at(0, 0), angle }); // nothing free: stack
  return slots;
}

/**
 * Race progress for ranking: checkpoints passed, then closeness to the next one.
 * @param {ReturnType<typeof createRace>} race
 * @param {number} x @param {number} y car position
 */
export function raceProgress(race, x, y) {
  const passed = race.splits.length;
  if (race.busted || race.dnf) return -1e9;
  if (race.phase === 'finished') return 1e9 - race.time;
  const g = race.checkpoints[race.next];
  return passed * 1e5 - Math.hypot(g.x - x, g.y - y);
}

/**
 * @param {{ route: any, checkpoints: any[], laps: number, vehicleType: string, tier?: number,
 *   slots: { x: number, y: number, angle: number, dist?: number }[], config?: typeof RIVAL_CONFIG }} opts
 *   slots: one per rival (the player's slot excluded); dist: distance along the route
 *   when known (a resumed tour), else found near the start
 * @param {{ name: string, type: string, look: string, skill: number }[]} [opts.drivers] named
 *   drivers (ai/rival-roster.js), one per slot: their car and skill; without them every
 *   rival drives `vehicleType` with the default skills
 */
export function createRivals({ route, checkpoints, laps, vehicleType, slots, tier = 1, drivers = null, config = RIVAL_CONFIG }) {
  const rivals = [];
  const t = Math.max(0, Math.min(config.tierSkill.length - 1, tier | 0));
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const d = drivers && drivers[i];
    const car = createVehicle(d ? d.type : vehicleType, s.x, s.y, s.angle);
    const skill = Math.min(1.05, (d ? d.skill : config.skills[i % config.skills.length]) * config.tierSkill[t]);
    car.tuning = { ...car.tuning }; // own copy: rubber banding changes it
    car.color = d?.color || config.colors[i % config.colors.length];
    if (d) car.look = d.look;
    rivals.push({
      index: i,
      name: d ? d.name : `Rival ${i + 1}`,
      model: d ? d.modelName : '',
      car,
      skill,
      corner: Math.sqrt(car.tuning.grip / config.gripRef),
      baseMaxSpeed: car.tuning.maxSpeed,
      baseAccel: car.tuning.accel,
      race: createRace({ checkpoints, laps }),
      dist: s.dist ?? projectOnRoute(route, s.x, s.y, 0, 80, 30),
      lane: ((i % 3) - 1) * config.laneSpreadM,
      pass: 0,
      stuck: 0,
      reverse: 0,
      lost: 0,
    });
  }
  const limits = { latAccel: config.latAccel, brake: config.planBrake, maxSpeed: 60 };
  return {
    rivals,
    route,
    /** Mean distance between two checkpoints (rubber band gap estimate). */
    gateGap: route.length / Math.max(1, checkpoints.length),
    /** Rubber band boost of this race's tier. */
    boost: config.tierBoost[t] ?? config.bandBoost,
    /** Rubber band slowdown of this race's tier. */
    slow: config.tierBandSlow[t] ?? config.bandSlow,
    profile: speedProfile(route, limits),
    line: racingLine(route),
    config,
  };
}

const target = { x: 0, y: 0, dirX: 1, dirY: 0 };

/**
 * One fixed step of every rival: race state, driving, physics, walls.
 * @param {ReturnType<typeof createRivals>} field
 * @param {{ dt: number, frozen: boolean, grid: any, others: any[],
 *   player: { x: number, y: number } | null, playerProgress: number, speedFactor?: number }} ctx
 *   others: every car (player, rivals, traffic) for overtaking decisions
 * @returns {number} rivals that finished during this step
 */
export function stepRivals(field, { dt, frozen, grid, others, player, playerProgress, speedFactor = 1 }) {
  const { route, profile, line, config } = field;
  let finished = 0;
  for (const r of field.rivals) {
    const car = r.car;
    const race = r.race;
    if (frozen) {
      resetVehicle(car, car.x, car.y, car.angle);
      if (race.phase === 'countdown') stepRace(race, car.x, car.y, car.x, car.y, dt);
      continue;
    }
    r.dist = projectOnRoute(route, car.x, car.y, r.dist);
    const d = routeDistance(route, r.dist);

    if (car.gone) continue;
    if (race.phase === 'finished') {
      r.coolDown = (r.coolDown || 0) + dt;
      if (r.coolDown > config.coolDownS) { car.gone = true; continue; }
      driveTowards(car, ...aheadPoint(route, d, line, r, car), config.coolDownSpeed);
    } else {
      // Rubber band on the gap to the player (positive: rival behind).
      const gap = player ? Math.max(-1, Math.min(1, gapMeters(playerProgress, raceProgress(race, car.x, car.y), field.gateGap) / config.bandRangeM)) : 0;
      const band = gap > 0 ? 1 + field.boost * gap : 1 + field.slow * gap;
      car.tuning.maxSpeed = r.baseMaxSpeed * (0.9 + 0.1 * r.skill) * band * speedFactor;
      car.tuning.accel = r.baseAccel * band;
      const look = lookahead(car.speed);
      const ahead = routeDistance(route, r.dist + look);
      // Speed: the profile here and at the lookahead point (grip scaled by skill and car).
      const grip = Math.sqrt(r.skill * band) * r.corner;
      let speed = Math.min(profileSpeedAt(route, profile, d, config.planBrake), profileSpeedAt(route, profile, ahead, config.planBrake)) * grip;
      if (!route.loop && race.next === race.checkpoints.length - 1 && route.length - d < 30) speed = Math.max(speed, 10);
      speed *= speedFactor;
      // Overtaking: a slower car ahead on our line -> step aside, or follow it.
      const blocker = carAhead(car, others, config.passLookM);
      if (blocker) {
        const side = sideOf(car, blocker);
        const w = route.widths[Math.min(segIndexAt(route, d), route.widths.length - 1)] || 7;
        const room = Math.max(0, w / 2 - 1.2);
        const want = Math.max(-room, Math.min(room, (side > 0 ? -1 : 1) * config.passOffsetM));
        r.pass += (want - r.pass) * Math.min(1, dt * 2);
        if (Math.abs(sideOffset(car, blocker)) < 2.1 && blocker.speed < speed) speed = Math.min(speed, blocker.speed + 2);
      } else {
        r.pass *= Math.max(0, 1 - dt * 0.8);
      }
      // Racing line, plus this rival's lane on straights, plus the passing side step.
      const lineOff = valueAt(route, line, ahead);
      const offset = lineOff + r.lane * Math.max(0, 1 - Math.abs(lineOff) / 2) + r.pass;
      offsetPointAt(route, ahead, offset, target);
      driveTowards(car, target.x, target.y, speed);
      unstick(r, car, dt, config);
    }
    stepVehicle(car, dt);
    resolveVehicleCollisions(car, grid);
    if (race.phase !== 'finished') {
      let ev = stepRace(race, car.prevX, car.prevY, car.x, car.y, dt);
      if (ev !== 'finish' && race.phase === 'running' && pastGate(route, race, d, config)) ev = passGate(race);
      if (ev === 'finish') finished++;
    }
    recover(r, route, player, dt, config);
  }
  return finished;
}

/** The rival at route distance `d` is well past its next gate (it went by off the gate). */
function pastGate(route, race, d, config) {
  let ahead = d - race.checkpoints[race.next].dist;
  if (route.loop) ahead = ((ahead % route.length) + route.length) % route.length;
  return ahead > config.missedGateM && ahead < config.missedGateMaxM;
}

function aheadPoint(route, d, line, r, car) {
  offsetPointAt(route, routeDistance(route, r.dist + lookahead(car.speed)), valueAt(route, line, d), target);
  return [target.x, target.y];
}

/** Route segment index at distance d. */
function segIndexAt(route, d) {
  const cum = route.cum;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
  return lo;
}

/** Approximate gap in meters between two raceProgress values (a ahead: positive). */
export function gapMeters(a, b, gateGap) {
  const ca = Math.floor((a + 5e4) / 1e5), cb = Math.floor((b + 5e4) / 1e5);
  return (ca - cb) * gateGap + ((a - ca * 1e5) - (b - cb * 1e5));
}

/** Nearest car in front within `range` meters and roughly in our lane, or null. */
function carAhead(car, others, range) {
  const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
  let best = null, bestD = range;
  for (const o of others) {
    if (o === car || !sameLevel(o, car)) continue;
    const dx = o.x - car.x, dy = o.y - car.y;
    const f = dx * cos + dy * sin;
    if (f <= 0 || f >= bestD) continue;
    const s = -dx * sin + dy * cos;
    if (Math.abs(s) > 3.2) continue;
    if (o.speed > car.speed + 1 && Math.cos(o.angle - car.angle) > 0.7) continue; // pulling away
    best = o;
    bestD = f;
  }
  return best;
}

/** Lateral position of `o` in car's frame (+ = right). */
function sideOffset(car, o) {
  return -(o.x - car.x) * Math.sin(car.angle) + (o.y - car.y) * Math.cos(car.angle);
}
const sideOf = (car, o) => Math.sign(sideOffset(car, o)) || 1;

/** Stuck against something: reverse a little with the wheels turned. */
function unstick(r, car, dt, config) {
  if (r.reverse > 0) {
    r.reverse -= dt;
    reverseOut(car, -Math.sign(car.controls.steer || 1));
    return;
  }
  if (Math.abs(car.speed) < config.stuckSpeed && car.controls.throttle > 0) {
    r.stuck += dt;
    if (r.stuck > config.stuckS) { r.stuck = 0; r.reverse = config.reverseS; }
  } else r.stuck = 0;
}

/** Far off the route or stuck for long, out of the player's sight: back on the route. */
function recover(r, route, player, dt, config) {
  const car = r.car;
  if (r.race.phase === 'finished') return;
  const p = offsetPointAt(route, routeDistance(route, r.dist), 0, target);
  const off = Math.hypot(p.x - car.x, p.y - car.y);
  const slow = Math.abs(car.speed) < config.stuckSpeed;
  r.lost = off > config.lostM || slow ? r.lost + dt : 0;
  const away = !player || Math.hypot(player.x - car.x, player.y - car.y) > config.respawnAwayM;
  if (r.lost > (off > config.lostM ? 2 : config.lostS) && away) {
    resetVehicle(car, p.x, p.y, Math.atan2(p.dirY, p.dirX));
    r.lost = 0;
    r.reverse = 0;
  }
}

/**
 * Finishing order and live positions: player and rivals sorted by progress.
 * @param {{ race: any, x: number, y: number }} player
 * @param {ReturnType<typeof createRivals> | null} field
 * @returns {{ who: 'player' | number, progress: number, time: number | null }[]}
 */
export function standings(player, field) {
  const rows = [{ who: 'player', progress: raceProgress(player.race, player.x, player.y), time: player.race.phase === 'finished' && !player.race.busted && !player.race.dnf ? player.race.time : null }];
  for (const r of field ? field.rivals : []) {
    rows.push({ who: r.index, progress: raceProgress(r.race, r.car.x, r.car.y), time: r.race.phase === 'finished' ? r.race.time : null });
  }
  rows.sort((a, b) => b.progress - a.progress);
  return rows;
}

/** Wall test for grid slots. */
export function slotFree(grid, tuning) {
  return (x, y, a) => !boxHitsGrid(grid, x, y, a, tuning.length / 2 + 0.2, tuning.width / 2 + 0.2);
}
