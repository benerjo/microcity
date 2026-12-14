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
 * Saved progress of tours (long races played over several sessions), in localStorage:
 * the race state of the player and of each rival, and where their cars were, taken
 * when a checkpoint is passed and when the player leaves the race. One JSON object for
 * all tours. The storage is injectable for tests. Pure.
 */

export const TOUR_SAVE_KEY = 'microcity.tours.v1';

/** Race fields that are saved (race.js createRace; checkpoints and config are not). */
const RACE_FIELDS = ['phase', 'time', 'lap', 'next', 'splits', 'lapTimes', 'lapStart'];

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonnegative = (v) => Number.isFinite(v) && v >= 0;
const times = (v) => Array.isArray(v) && v.every(nonnegative);
const raceValid = (r) => object(r) && ['countdown', 'running', 'finished'].includes(r.phase)
  && nonnegative(r.time) && Number.isSafeInteger(r.lap) && r.lap >= 1
  && Number.isSafeInteger(r.next) && r.next >= 0 && times(r.splits) && times(r.lapTimes)
  && nonnegative(r.lapStart);
const poseValid = (p) => object(p) && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90
  && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180 && Number.isFinite(p.angle);
const driverValid = (p) => object(p) && raceValid(p.race) && poseValid(p.car);

/** @param {unknown} save @returns {boolean} */
export function validTourSave(save) {
  const s = save;
  return object(s) && s.version === 1 && nonnegative(s.dist) && nonnegative(s.savedAt)
    && driverValid(s.player) && Array.isArray(s.rivals) && s.rivals.every((r) =>
      driverValid(r) && Number.isFinite(r.dist) && typeof r.gone === 'boolean');
}

/**
 * Car positions are saved as latitude / longitude: world meters depend on where the
 * game session started.
 * @typedef {{ lat: number, lon: number, angle: number }} CarPose
 * @typedef {{ time: number, lap: number, next: number, splits: number[], lapTimes: number[],
 *   lapStart: number, phase: string }} RaceState
 * @typedef {{ version: 1, dist: number, savedAt: number, player: { race: RaceState, car: CarPose },
 *   rivals: { race: RaceState, car: CarPose, dist: number, gone: boolean }[] }} TourSave
 */

/** @param {any} race @returns {RaceState} */
export function raceState(race) {
  const out = {};
  for (const k of RACE_FIELDS) out[k] = Array.isArray(race[k]) ? race[k].slice() : race[k];
  return /** @type {RaceState} */ (out);
}

/**
 * Put a saved state into a race made by createRace (same checkpoints). A race saved
 * before the start resumes at the start; a running one resumes with a new countdown.
 * @param {any} race @param {RaceState} saved
 */
export function restoreRace(race, saved) {
  for (const k of RACE_FIELDS) {
    if (k === 'phase') continue;
    if (saved[k] !== undefined) race[k] = Array.isArray(saved[k]) ? saved[k].slice() : saved[k];
  }
  race.next = Math.max(0, Math.min(race.next, race.checkpoints.length - 1));
  race.lap = Math.max(1, Math.min(race.lap, race.laps));
  if (saved.phase === 'finished') { race.phase = 'finished'; race.countdown = 0; }
  return race;
}

/**
 * Snapshot of a running tour.
 * @param {{ race: any, checkpoints: { dist: number }[], rivals: any }} active
 * @param {{ x: number, y: number, angle: number }} car the player's car
 * @param {(x: number, y: number) => { lat: number, lon: number }} toGeo
 * @param {number} [now] ms timestamp
 * @returns {TourSave}
 */
export function snapshotTour(active, car, toGeo, now = Date.now()) {
  const race = active.race;
  const last = race.next > 0 ? active.checkpoints[race.next - 1].dist : 0;
  const pose = (c) => {
    const g = toGeo(c.x, c.y);
    return { lat: g.lat, lon: g.lon, angle: c.angle };
  };
  return {
    version: 1,
    dist: last,
    savedAt: now,
    player: { race: raceState(race), car: pose(car) },
    rivals: (active.rivals ? active.rivals.rivals : []).map((r) => ({
      race: raceState(r.race),
      car: pose(r.car),
      dist: r.dist,
      gone: !!r.car.gone,
    })),
  };
}

/**
 * @param {{ getItem: (k: string) => string|null, setItem: (k: string, v: string) => void } | null} [storage]
 */
export function createTourSaves(storage = globalThis.localStorage || null) {
  let all = {};
  try {
    const saved = JSON.parse(storage?.getItem(TOUR_SAVE_KEY) || '{}');
    if (object(saved)) all = saved;
    else console.warn('Invalid tour save collection');
  } catch (err) { console.warn('Could not load tour saves:', err); }
  const write = () => {
    try { storage?.setItem(TOUR_SAVE_KEY, JSON.stringify(all)); } catch (err) { console.warn('Could not save tour progress:', err); }
  };

  return {
    /** @param {string} id @returns {TourSave | null} */
    get(id) {
      const s = all[id];
      if (s === undefined) return null;
      if (validTourSave(s)) return s;
      console.warn(`Invalid tour save for "${id}"`);
      return null;
    },
    /** @param {string} id @param {TourSave} save */
    put(id, save) {
      all[id] = save;
      write();
    },
    /** @param {string} id */
    clear(id) {
      if (!(id in all)) return;
      delete all[id];
      write();
    },
  };
}
