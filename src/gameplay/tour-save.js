/**
 * Saved progress of tours (long races played over several sessions), in localStorage:
 * the race state of the player and of each rival, and where their cars were, taken
 * when a checkpoint is passed and when the player leaves the race. One JSON object for
 * all tours. The storage is injectable for tests; storage errors are ignored. Pure.
 */

export const TOUR_SAVE_KEY = 'microcity.tours.v1';

/** Race fields that are saved (race.js createRace; checkpoints and config are not). */
const RACE_FIELDS = ['phase', 'time', 'lap', 'next', 'splits', 'lapTimes', 'lapStart'];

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
    all = JSON.parse(storage?.getItem(TOUR_SAVE_KEY) || '{}') || {};
  } catch { all = {}; }
  const write = () => {
    try { storage?.setItem(TOUR_SAVE_KEY, JSON.stringify(all)); } catch { /* not saved */ }
  };

  return {
    /** @param {string} id @returns {TourSave | null} */
    get(id) {
      const s = all[id];
      return s && s.version === 1 && s.player && Number.isFinite(s.player.car?.lat) ? s : null;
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
