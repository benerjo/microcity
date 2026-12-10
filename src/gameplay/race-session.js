/**
 * Races in the running game: start markers, preparing a race (load the chunks around
 * its waypoints, build the road graph, route it), running it, results and records.
 * No DOM: the game reads `mode`, `active` and the returned events to draw and react.
 *
 * Modes: free (driving around, markers shown) → preparing (chunks loading, car held)
 * → racing (countdown, running, finished) → free again on leave().
 *
 * Rivals (ai/rivals.js) line up on the start grid with the player (at the back) and are
 * stepped with the race; `active.standings` ranks everyone live.
 *
 * Race modes (`def.mode`): street (default; the game adds police, traffic, a wanted
 * level) or closed: barriers across the side streets (solid, in world.obstacles) and
 * spectator spots along the route (closed-roads.js).
 */
import { buildRoadGraph } from '../osm/roadgraph.js';
import { buildRaceRoute, placeCheckpoints, pointAt, routeName } from './race-route.js';
import { createRace, stepRace } from './race.js';
import { chunkIndex, chunkKey } from '../geo/chunks.js';
import { METERS_PER_DEGREE } from '../geo/projection.js';
import { createRivals, stepRivals, gridSlots, slotFree, standings, raceProgress, RIVAL_CONFIG } from '../ai/rivals.js';
import { VEHICLE_TUNING } from '../entities/vehicle-physics.js';
import { closeRoads } from './closed-roads.js';
import { boxHitsGrid } from '../world/collision.js';

/** Owner id of the closed-road barriers in the obstacle grid. */
const BARRIERS = 'race:barriers';

const NONE = Object.freeze([]);

export const SESSION_CONFIG = {
  /** Drive within this distance of a start marker to be offered the race (meters). */
  markerRadiusM: 12,
  /** ...at most this fast (m/s). */
  markerMaxSpeed: 9,
  /** Chunks loaded around the waypoints' bounding box before routing (meters). */
  corridorMarginM: 400,
  maxCorridorChunks: 160,
  /** Rivals per race (a race definition can override with `rivals`). */
  rivals: RIVAL_CONFIG.count,
};

/**
 * Chunk keys covering the waypoints' bounding box grown by marginM.
 * @param {[number, number][]} waypoints [lat, lon]
 * @param {number} marginM
 * @returns {string[]}
 */
export function corridorChunks(waypoints, marginM) {
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  for (const [lat, lon] of waypoints) {
    s = Math.min(s, lat); n = Math.max(n, lat);
    w = Math.min(w, lon); e = Math.max(e, lon);
  }
  const dLat = marginM / METERS_PER_DEGREE;
  const dLon = marginM / (METERS_PER_DEGREE * Math.cos((((s + n) / 2) * Math.PI) / 180));
  const a = chunkIndex(s - dLat, w - dLon);
  const b = chunkIndex(n + dLat, e + dLon);
  const keys = [];
  for (let iy = a.iy; iy <= b.iy; iy++) for (let ix = a.ix; ix <= b.ix; ix++) keys.push(chunkKey(iy, ix));
  return keys;
}

/**
 * @param {{
 *   races: import('./race-catalog.js').RaceDef[],
 *   projection: { toWorld: (lat: number, lon: number) => { x: number, y: number } },
 *   world: { list: (g: string) => any[], flushObstacles: (ms?: number) => number, obstacles: any },
 *   streamer: { pin: (keys: string[]) => Promise<void>, unpin: () => void },
 *   records: ReturnType<import('./records.js').createRecords>,
 *   placeCar: (x: number, y: number, angle: number) => void,
 *   vehicleType?: string, the player's car type (rivals drive the same)
 *   config?: typeof SESSION_CONFIG,
 * }} deps
 */
export function createRaceSession({ races, projection, world, streamer, records, placeCar, vehicleType = 'compact', config = SESSION_CONFIG }) {
  const markers = races.map((def) => {
    const p = projection.toWorld(def.waypoints[0][0], def.waypoints[0][1]);
    return { def, x: p.x, y: p.y };
  });
  let token = 0;
  let rivalCars = NONE;

  const session = {
    markers,
    /** @type {'free'|'preparing'|'racing'} */
    mode: 'free',
    /** The race being prepared or run. */
    active: null,
    /** Last preparation error, for the HUD. */
    error: '',

    /** @param {string} id */
    bestOf(id) {
      return records.get(id);
    },

    /** Car held still: preparing, or the countdown. */
    get frozen() {
      return this.mode === 'preparing' || (this.mode === 'racing' && this.active.race.phase === 'countdown');
    },

    /**
     * Start marker the car is stopped on, if any.
     * @param {{ x: number, y: number, speed: number }} car
     */
    markerAt(car) {
      if (this.mode !== 'free' || Math.abs(car.speed) > config.markerMaxSpeed) return null;
      for (const m of markers) {
        if (Math.hypot(m.x - car.x, m.y - car.y) <= config.markerRadiusM) return m;
      }
      return null;
    },

    /**
     * Prepare and start a race: load its area, route it, put the car on the start line.
     * @param {import('./race-catalog.js').RaceDef} def
     * @returns {Promise<string>} '' or an error message
     */
    async enter(def) {
      const mine = ++token;
      this.mode = 'preparing';
      this.error = '';
      this.active = {
        def, name: def.town, mode: def.mode || 'street', route: null, checkpoints: [], race: null, start: null,
        best: records.get(def.id), result: null, rivals: null, standings: [], position: 1, barriers: [], spectators: [],
      };
      const keys = corridorChunks(def.waypoints, config.corridorMarginM);
      if (keys.length > config.maxCorridorChunks) return this.fail('Race area too large', mine);
      await streamer.pin(keys);
      if (mine !== token) return 'cancelled';
      const graph = buildRoadGraph(world.list('roads'));
      const waypoints = def.waypoints.map(([lat, lon]) => projection.toWorld(lat, lon));
      const { route, error } = buildRaceRoute(graph, waypoints, { loop: def.type === 'circuit' });
      if (error) return this.fail(`Race unavailable: ${error}`, mine);
      const a = this.active;
      a.route = route;
      a.checkpoints = placeCheckpoints(route);
      a.name = routeName(route, def.town);
      a.start = pointAt(route, 0);
      world.flushObstacles(); // walls around the start must exist before the car lands
      if (a.mode === 'closed' && world.obstacles) {
        const free = (x, y) => !boxHitsGrid(world.obstacles, x, y, 0, 0.3, 0.3);
        const closed = closeRoads(graph, route, a.checkpoints, free);
        a.barriers = closed.barriers;
        a.spectators = closed.spectators;
        for (const b of a.barriers) world.obstacles.addPolyline(BARRIERS, b);
      }
      this.mode = 'racing';
      this.restart();
      return '';
    },

    fail(message, mine) {
      if (mine !== token) return 'cancelled';
      streamer.unpin();
      world.obstacles?.removeOwner(BARRIERS);
      this.mode = 'free';
      this.active = null;
      this.error = message;
      return message;
    },

    /** Back to the start line and the countdown. */
    restart() {
      const a = this.active;
      if (this.mode !== 'racing' || !a) return;
      const laps = a.def.type === 'circuit' ? a.def.laps || 1 : 1;
      a.race = createRace({ checkpoints: a.checkpoints, laps });
      a.result = null;
      const count = a.def.rivals ?? config.rivals;
      const tuning = VEHICLE_TUNING[vehicleType] || VEHICLE_TUNING.compact;
      const slots = gridSlots(a.route, count + 1, world.obstacles ? slotFree(world.obstacles, tuning) : undefined);
      const mine = slots[slots.length - 1]; // the player starts at the back
      a.rivals = count > 0
        ? createRivals({ route: a.route, checkpoints: a.checkpoints, laps, vehicleType, slots: slots.slice(0, count) })
        : null;
      rivalCars = a.rivals ? a.rivals.rivals.map((r) => r.car) : NONE;
      a.standings = [];
      a.position = count + 1;
      placeCar(mine.x, mine.y, mine.angle);
    },

    /** Caught by the police: the race is lost (no record, no position). */
    bust() {
      const a = this.active;
      if (this.mode !== 'racing' || !a.race || a.race.phase === 'finished') return false;
      a.race.phase = 'finished';
      a.race.busted = true;
      a.result = { busted: true, time: a.race.time, lapTimes: [], isBest: false, previous: a.best ? a.best.time : null, position: null };
      return true;
    },

    /** Rival cars of the current race (empty if none; same array until restart). */
    get rivalCars() {
      return this.mode === 'racing' ? rivalCars : NONE;
    },

    /** Stop racing (or preparing), back to free driving. */
    leave() {
      token++;
      streamer.unpin();
      world.obstacles?.removeOwner(BARRIERS);
      this.mode = 'free';
      this.active = null;
    },

    /**
     * One fixed step of the race: the player's race state (from the car's previous and
     * current position), the rivals (they keep racing after the player finished), the
     * standings.
     * @param {{ prevX: number, prevY: number, x: number, y: number }} car player
     * @param {number} dt
     * @param {any[]} [others] every car on the map (rivals avoid them)
     * @returns {null | 'go' | 'checkpoint' | 'lap' | 'finish' | 'missed'}
     */
    step(car, dt, others = []) {
      if (this.mode !== 'racing') return null;
      const a = this.active;
      const frozen = this.frozen;
      const ev = stepRace(a.race, car.prevX, car.prevY, car.x, car.y, dt);
      if (a.rivals) {
        stepRivals(a.rivals, {
          dt, frozen, grid: world.obstacles, others, player: car,
          playerProgress: raceProgress(a.race, car.x, car.y),
        });
      }
      a.standings = standings({ race: a.race, x: car.x, y: car.y }, a.rivals);
      if (a.rivals && rivalCars.some((c) => c.gone)) rivalCars = rivalCars.filter((c) => !c.gone);
      a.position = a.standings.findIndex((row) => row.who === 'player') + 1;
      if (ev === 'finish') {
        const r = a.race;
        const { isBest, previous } = records.submit(a.def.id, { time: r.time, splits: r.splits, lapTimes: r.lapTimes });
        a.result = { time: r.time, lapTimes: r.lapTimes.slice(), isBest, previous, position: a.position };
        a.best = records.get(a.def.id);
      }
      return ev;
    },


    /** Split time minus the record's at the last checkpoint crossed, or null. */
    lastDelta() {
      const a = this.active;
      if (!a || !a.race || !a.best) return null;
      const i = a.race.splits.length - 1;
      if (i < 0 || a.best.splits.length !== a.race.checkpoints.length * a.race.laps) return null;
      return a.race.splits[i] - a.best.splits[i];
    },
  };
  return session;
}
