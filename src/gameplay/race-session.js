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
 *
 * Tours (`def.tour`, e.g. the island tour) load a route pre-computed at build time instead
 * of routing their waypoints, pin only the chunks around the start (the rest streams in
 * around the car as in free driving), and save their progress at every checkpoint and
 * when the player leaves (tour-save.js): entering the tour again continues from there.
 */
import { buildRoadGraph } from '../osm/roadgraph.js';
import { buildRaceRoute, placeCheckpoints, pointAt, routeName, routeFromTour, nearestOnRoute } from './race-route.js';
import { createRace, stepRace } from './race.js';
import { chunkIndex, chunkKey } from '../geo/chunks.js';
import { METERS_PER_DEGREE } from '../geo/projection.js';
import { createRivals, stepRivals, gridSlots, slotFree, standings, raceProgress, rivalCount } from '../ai/rivals.js';
import { VEHICLE_TUNING } from '../entities/vehicle-physics.js';
import { closeRoads } from './closed-roads.js';
import { boxHitsGrid } from '../world/collision.js';
import { findRoadSpawn } from '../world/spawn.js';
import { routeTurns } from './route-turns.js';
import { trackProgress } from './race-gaps.js';
import { snapshotTour, restoreRace } from './tour-save.js';
import { shortcutTest } from './race-shortcuts.js';
import { rosterFor } from '../ai/rival-roster.js';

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
  /** Rivals in every race (tests); null: the race's own count (ai/rivals.js rivalCount). */
  rivals: null,
  /** Back on the road in a race: put this far behind the nearest route point (m), with
   * this time penalty (s). */
  recoverBackM: 4,
  recoverPenaltyS: 3,
  /** Every rival finished this long ago (s of race time): the player did not finish. */
  dnfAfterS: 45,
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
 *   projection: { toWorld: (lat: number, lon: number) => { x: number, y: number },
 *     toGeo: (x: number, y: number) => { lat: number, lon: number } },
 *   world: { list: (g: string) => any[], flushObstacles: (ms?: number) => number, obstacles: any },
 *   streamer: { pin: (keys: string[]) => Promise<void>, unpin: () => void },
 *   records: ReturnType<import('./records.js').createRecords>,
 *   placeCar: (x: number, y: number, angle: number) => void,
 *   vehicleType?: string | (() => string), the player's car type (rivals drive the same)
 *   loadTour?: (id: string) => Promise<any>, a tour's pre-computed route (static region)
 *   tourSaves?: ReturnType<import('./tour-save.js').createTourSaves>,
 *   config?: typeof SESSION_CONFIG,
 * }} deps
 */
export function createRaceSession({
  races, projection, world, streamer, records, placeCar, vehicleType = 'compact',
  loadTour = null, tourSaves = null, config = SESSION_CONFIG,
}) {
  const markers = races.map((def) => {
    const p = projection.toWorld(def.waypoints[0][0], def.waypoints[0][1]);
    return { def, x: p.x, y: p.y };
  });
  let token = 0;
  let rivalCars = NONE;
  /** The player's car, as last given to step() (saved when leaving a tour). */
  let playerCar = null;
  const toGeo = (x, y) => projection.toGeo(x, y);
  const typeNow = () => (typeof vehicleType === 'function' ? vehicleType() : vehicleType);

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

    /** Saved progress of a tour, or null. @param {string} id */
    tourSave(id) {
      return tourSaves?.get(id) || null;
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
     * A tour with saved progress continues from it, unless `fresh`.
     * @param {import('./race-catalog.js').RaceDef} def
     * @param {{ fresh?: boolean }} [opts]
     * @returns {Promise<string>} '' or an error message
     */
    async enter(def, { fresh = false } = {}) {
      const mine = ++token;
      this.mode = 'preparing';
      this.error = '';
      this.active = {
        def, name: def.town, mode: def.mode || 'street', route: null, checkpoints: [], race: null, start: null,
        best: records.get(def.id), result: null, rivals: null, standings: [], position: 1, barriers: [], spectators: [],
        /** Turns of the route (route-turns.js); the player's distance along it (race-gaps.js). */
        turns: [], lapDist: 0, dist: 0,
      };
      const a = this.active;
      let graph = null;
      let save = null;
      if (def.tour) {
        if (!loadTour) return this.fail('Race unavailable: no tour data here', mine);
        let doc;
        try { doc = await loadTour(def.id); } catch (err) { return this.fail(`Race unavailable: ${err.message}`, mine); }
        if (mine !== token) return 'cancelled';
        a.route = routeFromTour(doc, (lat, lon) => projection.toWorld(lat, lon));
        a.name = def.name || doc.name;
        if (fresh) tourSaves?.clear(def.id);
        save = fresh ? null : tourSaves?.get(def.id) || null;
        // Only the area where the car starts is loaded now; the rest streams in.
        const geo = save ? save.player.car : (({ x, y }) => projection.toGeo(x, y))(pointAt(a.route, 0));
        await streamer.pin(corridorChunks([[geo.lat, geo.lon]], config.corridorMarginM));
        if (mine !== token) return 'cancelled';
      } else {
        const keys = corridorChunks(def.waypoints, config.corridorMarginM);
        if (keys.length > config.maxCorridorChunks) return this.fail('Race area too large', mine);
        await streamer.pin(keys);
        if (mine !== token) return 'cancelled';
        graph = buildRoadGraph(world.list('roads'));
        const waypoints = def.waypoints.map(([lat, lon]) => projection.toWorld(lat, lon));
        const { route, error } = buildRaceRoute(graph, waypoints, { loop: def.type === 'circuit' });
        if (error) return this.fail(`Race unavailable: ${error}`, mine);
        a.route = route;
        a.name = routeName(route, def.town);
      }
      const route = a.route;
      // Gates against shortcuts: any street, either way (not for tours: no graph).
      const anyWay = graph ? buildRoadGraph(world.list('roads'), undefined, { undirected: true }) : null;
      a.checkpoints = placeCheckpoints(route, undefined, anyWay ? shortcutTest(anyWay, route, graph.ids) : null);
      a.turns = routeTurns(route);
      a.start = pointAt(route, 0);
      world.flushObstacles(); // walls around the start must exist before the car lands
      if (a.mode === 'closed' && graph && world.obstacles) {
        const free = (x, y) => !boxHitsGrid(world.obstacles, x, y, 0, 0.3, 0.3);
        const closed = closeRoads(graph, route, a.checkpoints, free);
        a.barriers = closed.barriers;
        a.spectators = closed.spectators;
        for (const b of a.barriers) world.obstacles.addPolyline(BARRIERS, b);
      }
      this.mode = 'racing';
      if (save) this.resume(save);
      else this.restart();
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

    /** Back to the start line and the countdown (a tour's saved progress is dropped). */
    restart() {
      const a = this.active;
      if (this.mode !== 'racing' || !a) return;
      if (a.def.tour) tourSaves?.clear(a.def.id);
      const laps = a.def.type === 'circuit' ? a.def.laps || 1 : 1;
      a.race = createRace({ checkpoints: a.checkpoints, laps });
      a.result = null;
      const count = a.def.rivals ?? config.rivals ?? rivalCount(a.def);
      const vehicle = typeNow();
      const tuning = VEHICLE_TUNING[vehicle] || VEHICLE_TUNING.compact;
      const slots = gridSlots(a.route, count + 1, world.obstacles ? slotFree(world.obstacles, tuning) : undefined);
      const mine = slots[slots.length - 1]; // the player starts at the back
      a.rivals = count > 0
        ? createRivals({ route: a.route, checkpoints: a.checkpoints, laps, vehicleType: vehicle, tier: a.def.tier || 1, slots: slots.slice(0, count),
          drivers: rosterFor(a.def, count) })
        : null;
      rivalCars = a.rivals ? a.rivals.rivals.map((r) => r.car) : NONE;
      a.standings = [];
      a.position = count + 1;
      placeCar(mine.x, mine.y, mine.angle);
    },

    /**
     * Continue a tour from its saved progress: race states, cars where they were, a new
     * countdown.
     * @param {import('./tour-save.js').TourSave} save
     */
    resume(save) {
      const a = this.active;
      const laps = a.def.type === 'circuit' ? a.def.laps || 1 : 1;
      a.race = restoreRace(createRace({ checkpoints: a.checkpoints, laps }), save.player.race);
      a.result = null;
      a.rivals = save.rivals.length
        ? createRivals({
          route: a.route, checkpoints: a.checkpoints, laps, vehicleType: typeNow(), tier: a.def.tier || 1,
          drivers: rosterFor(a.def, save.rivals.length),
          slots: save.rivals.map((r) => ({ ...this.worldPose(r.car), dist: r.dist })),
        })
        : null;
      if (a.rivals) {
        a.rivals.rivals.forEach((r, i) => {
          restoreRace(r.race, save.rivals[i].race);
          if (save.rivals[i].gone || r.race.phase === 'finished') r.car.gone = true;
        });
      }
      rivalCars = a.rivals ? a.rivals.rivals.map((r) => r.car).filter((c) => !c.gone) : NONE;
      a.standings = [];
      a.position = 1;
      const c = this.worldPose(save.player.car);
      placeCar(c.x, c.y, c.angle);
    },

    /** @param {{ lat: number, lon: number, angle: number }} pose saved car @returns world pose */
    worldPose({ lat, lon, angle }) {
      const p = projection.toWorld(lat, lon);
      return { x: p.x, y: p.y, angle };
    },

    /**
     * Tours: back on the road at the last checkpoint passed (stuck, lost), the clock
     * running on. @returns {boolean} done
     */
    rejoin() {
      const a = this.active;
      if (this.mode !== 'racing' || !a?.race || a.race.phase !== 'running') return false;
      const d = a.race.next > 0 ? a.checkpoints[a.race.next - 1].dist : 0;
      const p = pointAt(a.route, d);
      placeCar(p.x, p.y, Math.atan2(p.dirY, p.dirX));
      return true;
    },

    /**
     * Stuck or lost: put the car back on the road. In a race, on the route near where it
     * is (between the last and the next checkpoint) with a time penalty; driving freely,
     * on the nearest road.
     * @returns {'' | 'route' | 'road'} where the car went ('' if not now)
     */
    recover(car) {
      const a = this.active;
      if (this.mode === 'racing' && a?.race) {
        if (a.race.phase !== 'running') return '';
        const from = a.race.next > 0 ? a.checkpoints[a.race.next - 1].dist : 0;
        let to = a.checkpoints[a.race.next].dist;
        if (to <= from) to = a.route.length;
        const d = nearestOnRoute(a.route, car.x, car.y, from, to);
        const p = pointAt(a.route, Math.max(from, d - config.recoverBackM));
        placeCar(p.x, p.y, Math.atan2(p.dirY, p.dirX));
        a.race.time += config.recoverPenaltyS;
        return 'route';
      }
      if (this.mode !== 'free') return '';
      const tuning = VEHICLE_TUNING[typeNow()] || VEHICLE_TUNING.compact;
      const s = findRoadSpawn(world.list('roads'), car.x, car.y, world.obstacles ? slotFree(world.obstacles, tuning) : () => true);
      if (!s) return '';
      // Keep the way the car was facing along the road when the road allows both.
      const back = Math.cos(car.angle - s.angle) < 0;
      placeCar(s.x, s.y, back ? s.angle + Math.PI : s.angle);
      return 'road';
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
      const a = this.active;
      if (this.mode === 'racing' && a?.def.tour && a.race && a.race.phase === 'running' && playerCar) {
        tourSaves?.put(a.def.id, snapshotTour(a, playerCar, toGeo));
      }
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
      playerCar = car;
      const ev = stepRace(a.race, car.prevX, car.prevY, car.x, car.y, dt);
      trackProgress(a, car.x, car.y);
      if (a.rivals) {
        stepRivals(a.rivals, {
          dt, frozen, grid: world.obstacles, others, player: car,
          playerProgress: raceProgress(a.race, car.x, car.y),
        });
      }
      // Far behind once every rival finished: the race ends without the player.
      if (a.rivals && a.race.phase === 'running' && a.rivals.rivals.every((r) => r.race.phase === 'finished')) {
        a.race.rivalsDoneAt ??= a.race.time;
        if (a.race.time - a.race.rivalsDoneAt >= config.dnfAfterS) {
          a.race.phase = 'finished';
          a.race.dnf = true;
          a.result = { dnf: true, time: a.race.time, lapTimes: [], isBest: false, previous: a.best ? a.best.time : null, position: null };
          a.standings = standings({ race: a.race, x: car.x, y: car.y }, a.rivals);
          a.position = a.standings.length;
          return 'dnf';
        }
      }
      a.standings = standings({ race: a.race, x: car.x, y: car.y }, a.rivals);
      if (a.rivals && rivalCars.some((c) => c.gone)) rivalCars = rivalCars.filter((c) => !c.gone);
      a.position = a.standings.findIndex((row) => row.who === 'player') + 1;
      if (a.def.tour && (ev === 'checkpoint' || ev === 'lap')) tourSaves?.put(a.def.id, snapshotTour(a, car, toGeo));
      if (ev === 'finish') {
        if (a.def.tour) tourSaves?.clear(a.def.id);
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
