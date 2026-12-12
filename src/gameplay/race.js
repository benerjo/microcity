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
 * Race state: countdown, timer, checkpoints passed in order, laps, splits. Pure (no DOM):
 * the game feeds it the car's previous and current positions every fixed step.
 *
 * A checkpoint counts when the car's motion segment crosses its gate (a line across
 * the road) or comes within the gate's half-width of its center (a car cutting a
 * corner next to a gate still gets it). Only the next checkpoint counts; crossing a later one (not the finish)
 * reports a missed checkpoint, so the player drives back.
 */

export const RACE_CONFIG = {
  countdownS: 3,
  /** A missed-checkpoint warning for the same gate is not repeated within this time. */
  missedRepeatS: 4,
  /** Gates after the next one checked for a missed checkpoint (a tour has ~1000). */
  missedLookahead: 40,
};

/**
 * @param {{ checkpoints: { x: number, y: number, dirX: number, dirY: number, halfWidth: number }[], laps?: number }} def
 * @param {typeof RACE_CONFIG} [config]
 */
export function createRace({ checkpoints, laps = 1 }, config = RACE_CONFIG) {
  return {
    checkpoints,
    laps,
    config,
    /** @type {'countdown'|'running'|'finished'} */
    phase: 'countdown',
    /** Seconds left before the start (counts down to 0). */
    countdown: config.countdownS,
    /** Race time since the start, seconds. */
    time: 0,
    /** Current lap, 1-based. */
    lap: 1,
    /** Index of the checkpoint to cross next. */
    next: 0,
    /** Race time at each checkpoint crossed, all laps in order. */
    splits: [],
    lapTimes: [],
    lapStart: 0,
    lastMissed: -1,
    lastMissedAt: -Infinity,
  };
}

/** Checkpoints crossed over the whole race. */
export function totalCheckpoints(race) {
  return race.checkpoints.length * race.laps;
}

/**
 * Advance one step.
 * @param {ReturnType<typeof createRace>} race
 * @param {number} px @param {number} py car position at the previous step
 * @param {number} x @param {number} y car position now
 * @param {number} dt seconds
 * @returns {null | 'go' | 'checkpoint' | 'lap' | 'finish' | 'missed'} what happened
 */
export function stepRace(race, px, py, x, y, dt) {
  if (race.phase === 'finished') return null;
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown > 0) return null;
    race.countdown = 0;
    race.phase = 'running';
    return 'go';
  }
  race.time += dt;
  const cps = race.checkpoints;
  if (passesGate(cps[race.next], px, py, x, y)) return passGate(race);
  const lastJ = Math.min(cps.length - 1, race.next + 1 + race.config.missedLookahead);
  for (let j = race.next + 1; j < lastJ; j++) {
    if (!crossesGate(cps[j], px, py, x, y)) continue;
    if (j === race.lastMissed && race.time - race.lastMissedAt < race.config.missedRepeatS) return null;
    race.lastMissed = j;
    race.lastMissedAt = race.time;
    return 'missed';
  }
  return null;
}

/**
 * The next checkpoint counts as passed (crossed, or credited to an AI driver that went
 * past it off its line): split time, then the next gate, a new lap or the finish.
 * @param {ReturnType<typeof createRace>} race
 * @returns {'checkpoint' | 'lap' | 'finish'}
 */
export function passGate(race) {
  const cps = race.checkpoints;
  race.splits.push(race.time);
  if (race.next < cps.length - 1) {
    race.next++;
    return 'checkpoint';
  }
  race.lapTimes.push(race.time - race.lapStart);
  race.lapStart = race.time;
  if (race.lap >= race.laps) {
    race.phase = 'finished';
    return 'finish';
  }
  race.lap++;
  race.next = 0;
  return 'lap';
}

/**
 * Does the motion (px, py) -> (x, y) cross the gate line or pass near its center?
 * @param {{ x: number, y: number, dirX: number, dirY: number, halfWidth: number }} g
 */
export function passesGate(g, px, py, x, y) {
  if (crossesGate(g, px, py, x, y)) return true;
  const dx = x - px, dy = y - py;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((g.x - px) * dx + (g.y - py) * dy) / len2)) : 0;
  return Math.hypot(px + dx * t - g.x, py + dy * t - g.y) <= g.halfWidth;
}

/**
 * Does the segment (px, py) -> (x, y) cross the gate line?
 * @param {{ x: number, y: number, dirX: number, dirY: number, halfWidth: number }} g
 */
export function crossesGate(g, px, py, x, y) {
  // Gate line: center ± halfWidth along the road normal (-dirY, dirX).
  const nx = -g.dirY, ny = g.dirX;
  // Signed distances of both points along the road direction: they must straddle 0.
  const a = (px - g.x) * g.dirX + (py - g.y) * g.dirY;
  const b = (x - g.x) * g.dirX + (y - g.y) * g.dirY;
  if ((a > 0 && b > 0) || (a < 0 && b < 0) || a === b) return false;
  const t = a / (a - b);
  const cx = px + (x - px) * t, cy = py + (y - py) * t;
  const lateral = (cx - g.x) * nx + (cy - g.y) * ny;
  return Math.abs(lateral) <= g.halfWidth;
}

/**
 * Format seconds as m:ss.t (e.g. 83.42 -> "1:23.4"), h:mm:ss.t from an hour.
 * @param {number} s
 */
export function formatTime(s) {
  const t = Math.max(0, Math.floor(s * 10 + 1e-6));
  const m = Math.floor(t / 600);
  const sec = `${String(Math.floor((t % 600) / 10)).padStart(2, '0')}.${t % 10}`;
  if (m < 60) return `${m}:${sec}`;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${sec}`;
}
