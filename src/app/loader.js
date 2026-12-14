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
 * Game sessions: the map source, starting a game at a place (world, chunk streamer,
 * parser, race session, traffic and street life, then the player's car once the start
 * chunk is in), streaming chunks around the car, and stopping back to the start menu.
 */
import { FIXTURE_STATIONS } from '../gameplay/arrest.js';
import { FIXTURE_GARAGES } from '../gameplay/garages.js';
import { createProjection } from '../geo/projection.js';
import { createFixtureSource, createStaticSource, loadFixture } from '../osm/source.js';
import { createParser } from '../osm/parser-client.js';
import { createWorld } from '../world/world.js';
import { createStreamer, STREAM_CONFIG } from '../world/streamer.js';
import { boxHitsGrid } from '../world/collision.js';
import { findRoadSpawn } from '../world/spawn.js';
import { roadLevel } from '../world/levels.js';
import { createVehicle, resetVehicle, VEHICLE_TUNING } from '../entities/vehicle-physics.js';
import { createFleet } from '../ai/fleet.js';
import { createStreetLife } from '../gameplay/street-life.js';
import { createProps } from '../world/props.js';
import { createBirds } from '../world/birds.js';
import { createRaceSession, corridorChunks } from '../gameplay/race-session.js';
import { chunkBBox } from '../geo/chunks.js';
import { addGeneratedRaces } from '../gameplay/race-catalog.js';

/**
 * @param {object} deps
 * @param {any} deps.state shared game state (main.js)
 * @param {{ streamIntervalS: number, playerVehicle: string }} deps.config
 * @param {{ fixtureName: string | null, regionName: string, trafficOn: boolean, races: any[],
 *   records: any, tourSaves: any, vehicleParam: string }} deps.map
 * @param {any} deps.careerControls @param {any} deps.camera @param {any} deps.groundTiles
 * @param {any} deps.effects @param {any} deps.minimap
 * @param {() => number} [deps.raceDifficulty] rival speed multiplier
 * @param {() => any} [deps.snapshotDamage] race-entry damage snapshot
 * @param {(snapshot: any) => void} [deps.restoreDamage] restore it on restart
 * @param {{ minimapCanvas: HTMLElement, streaming: HTMLElement, setStatus: (text: string) => void,
 *   hideMenu: () => void, showMenu: (source: any, note?: string) => void, viewH: () => number,
 *   loadFailed: (err: Error) => void, parserDegraded: () => void }} deps.ui
 */
/** Travel from the map screen: area kept around the target (m), farthest landing road (m). */
export const TRAVEL = {
  marginM: 250,
  maxRoadM: 250,
};

export function createLoader({ state, config, map, careerControls, camera, groundTiles, effects, minimap, ui, raceDifficulty = () => 1, snapshotDamage = () => null, restoreDamage = () => {}, onSession = () => {} }) {
  let sourcePromise = null;
  /** The map source once loaded (the map screen reads its region and overview). */
  let source = null;

  function getSource() {
    sourcePromise ||= (async () => {
      const src = map.fixtureName
        ? createFixtureSource(await loadFixture(map.fixtureName), FIXTURE_STATIONS[`fixture:${map.fixtureName}`] || [],
          FIXTURE_GARAGES[`fixture:${map.fixtureName}`])
        : await createStaticSource(map.regionName);
      if (src.loadRaces) {
        try {
          addGeneratedRaces(map.races, await src.loadRaces(), map.regionName);
        } catch (err) {
          console.warn('Town races unavailable:', err.message);
        }
      }
      source = src;
      return source;
    })();
    return sourcePromise;
  }

  /** Map data changed in a chunk: re-render the ground tiles over it. */
  function invalidateChunk(key) {
    const b = chunkBBox(key);
    const nw = state.projection.toWorld(b.north, b.west);
    const se = state.projection.toWorld(b.south, b.east);
    const m = 30; // line widths and round caps spill over the chunk edge
    groundTiles.invalidate({ minX: nw.x - m, minY: nw.y - m, maxX: se.x + m, maxY: se.y + m });
    minimap.invalidate();
  }

  /** Look, paint and options of the player's car (an Elaia whines instead of roaring). */
  function dress(car, v) {
    car.look = v.look;
    car.color = v.color || 'red';
    car.livery = !!v.livery;
    car.wheels = !!v.wheels;
    car.electric = !!v.electric;
  }

  /** The car to drive: ?vehicle= (tests) or the career's current car. */
  function playerVehicle() {
    const p = map.vehicleParam;
    return p ? { type: p, look: '', tuning: { ...VEHICLE_TUNING[p] } } : careerControls.vehicle();
  }

  /**
   * A new car for the player where the old one is (the career car changed), or the same
   * car retuned (damage, upgrades).
   * @param {'switch' | 'tuning'} what
   */
  function replaceCar(what) {
    const car = state.player;
    if (!car || map.vehicleParam) return;
    const v = careerControls.vehicle();
    if (what === 'tuning' && v.type === car.type) Object.assign(car.tuning, v.tuning);
    else state.player = createVehicle(v.type, car.x, car.y, car.angle, v.tuning);
    dress(state.player, v);
  }

  /** Heading (radians) the car should face at the start, or null (along the road). */
  let startHeading = null;

  /** Put the player's car on the nearest free road to the origin. */
  function trySpawnPlayer() {
    if (state.player) return;
    state.world.flushObstacles();
    const v = playerVehicle();
    const t = v.tuning;
    const obstacles = state.world.obstacles;
    const spot = findRoadSpawn(state.world.list('roads'), 0, 0,
      (x, y, a) => !boxHitsGrid(obstacles, x, y, a, t.length / 2 + 0.3, t.width / 2 + 0.3));
    if (!spot) return;
    let angle = spot.angle;
    if (startHeading !== null && !spot.oneway && Math.cos(startHeading - angle) < 0) angle += Math.PI;
    state.player = createVehicle(v.type, spot.x, spot.y, angle, t);
    dress(state.player, v);
    camera.snapTo(spot.x, spot.y, ui.viewH());
  }

  /** Drop the current game (map, cars, races): before a new start or back to the menu. */
  function teardown() {
    state.races?.leave();
    state.player = null;
    state.streamer?.unpin();
    state.streamer = null;
    state.races = null;
    state.fleet?.clear();
    state.life?.clear();
    state.props?.clear();
    state.birds?.clear();
    state.parser?.dispose();
    state.parser = null;
    groundTiles.clear();
    effects.clear();
    minimap.reset();
    ui.minimapCanvas.hidden = true;
    ui.streaming.hidden = true;
  }

  /**
   * Start a game at a place.
   * @param {number} lat @param {number} lon
   * @param {number | null} [heading] radians: the car faces this way (two-way roads)
   */
  async function startAt(lat, lon, heading = null) {
    const session = ++state.session;
    startHeading = Number.isFinite(heading) ? heading : null;
    ui.hideMenu();
    ui.setStatus('Loading map…');
    teardown();
    state.phase = 'loading';
    state.projection = createProjection({ lat, lon });
    careerControls.setProjection(state.projection);
    state.world = createWorld({ deferObstacles: true });
    const mapKey = map.fixtureName ? `fixture:${map.fixtureName}` : map.regionName;
    state.fleet = createFleet({ region: mapKey, traffic: map.trafficOn });
    state.life = createStreetLife({ side: state.fleet.traffic.side });
    state.props = createProps();
    state.birds = createBirds();
    camera.snapTo(0, 0, ui.viewH());

    let source;
    try {
      source = await getSource();
    } catch (err) {
      if (session === state.session) ui.loadFailed(err);
      return;
    }
    if (session !== state.session) return;
    if (source.contains && !source.contains(lat, lon)) {
      ui.setStatus('');
      state.phase = 'menu';
      ui.showMenu(source, `This place is outside ${source.region.title || source.region.name}.`);
      return;
    }
    onSession(state.projection, source);
    const parser = (state.parser = createParser({ lat, lon }, { onDegraded: () => ui.parserDegraded() }));
    let lastError = '';
    let startKey = '';
    const spawnWhenReady = () => {
      if (state.player) return;
      trySpawnPlayer();
      if (!state.player) return;
      state.firstPlayableMs = Math.round(performance.now() - state.loadStartedAt);
      state.phase = 'ready';
      ui.setStatus('');
    };
    const streamer = createStreamer({
      source,
      parse: (raw) => parser.parse(raw),
      world: state.world,
      // Spawn only once the chunk around the start point is in, otherwise the nearest
      // road in another chunk could be hundreds of meters away.
      onLoaded: (key) => {
        invalidateChunk(key);
        if (key === startKey) spawnWhenReady();
      },
      onUnloaded: (key) => {
        invalidateChunk(key);
        // Props lying in the unloaded chunk go back to their place, or are forgotten.
        const b = chunkBBox(key);
        const nw = state.projection.toWorld(b.north, b.west);
        const se = state.projection.toWorld(b.south, b.east);
        const world = state.world;
        state.props?.unloadArea({ minX: nw.x, minY: nw.y, maxX: se.x, maxY: se.y }, (id) => world.byId.has(id));
      },
      onFailed: (key, err) => {
        console.error(`Chunk ${key} failed:`, err);
        lastError = err.message;
      },
    });
    state.streamer = streamer;
    state.chunkStates = streamer.states;
    state.races = createRaceSession({
      races: map.races,
      projection: state.projection,
      world: state.world,
      streamer,
      records: map.records,
      rivalSpeed: raceDifficulty,
      snapshotDamage,
      restoreDamage,
      vehicleType: () => state.player?.type || config.playerVehicle,
      loadTour: source.loadTour ? (id) => source.loadTour(id) : null,
      tourSaves: map.tourSaves,
      placeCar(x, y, angle) {
        resetVehicle(state.player, x, y, angle);
        state.fleet.clearAround(x, y);
        camera.x = x;
        camera.y = y;
      },
    });
    state.loadStartedAt = performance.now();
    const initial = streamer.update(lat, lon, lat, lon);
    startKey = streamer.states.keys().next().value;
    const initialKeys = [...streamer.states.keys()];
    await initial;
    if (session !== state.session) return;
    await streamer.settled(initialKeys);
    if (session !== state.session) return;
    state.loadedMs = Math.round(performance.now() - state.loadStartedAt);
    spawnWhenReady(); // start chunk failed or had no road: use whatever loaded
    state.phase = 'ready';
    const failed = [...streamer.states.values()].filter((s) => s === 'error').length;
    if (failed) ui.setStatus(`${failed}/${streamer.states.size} map areas failed to load (${lastError})`);
    else if (!state.player) ui.setStatus('No drivable road found here. Try another place.');
  }

  /**
   * Move the car to a place on the map (map screen, an explored place): its area is
   * loaded and kept while the car lands on the nearest free road, facing along it.
   * The session (traffic, police, races) stays; the cars around are cleared.
   * @param {number} lat @param {number} lon
   * @param {{ maxRoadM?: number, groundOnly?: boolean, includeRestricted?: boolean, face?: { x: number, y: number },
   *   cancelled?: () => boolean, status?: string }} [opts] face: turn the car towards this
   *   world point when the road is two-way; cancelled: checked once the area is in (no move)
   * @returns {Promise<string>} '' when done, else why not
   */
  async function travel(lat, lon, { maxRoadM = TRAVEL.maxRoadM, groundOnly = false, includeRestricted = false, face = null, cancelled = null, status = 'Travelling…' } = {}) {
    const s = state.streamer;
    const car = state.player;
    if (!s || !car) return 'No game running';
    const session = state.session;
    if (status) ui.setStatus(status);
    try {
      await s.pin(corridorChunks([[lat, lon]], TRAVEL.marginM));
      if (session !== state.session || cancelled?.()) return 'Cancelled';
      state.world.flushObstacles();
      const p = state.projection.toWorld(lat, lon);
      const t = car.tuning;
      const obstacles = state.world.obstacles;
      // Not on a parked car (police cars wait in front of the stations).
      const props = state.props?.list || [];
      const clearOfProps = (x, y) => !props.some((q) => q.cls === 'parked' && Math.hypot(q.x - x, q.y - y) < t.length / 2 + q.halfLength + 0.5);
      const spot = findRoadSpawn(state.world.list('roads'), p.x, p.y,
        (x, y, a) => Math.hypot(x - p.x, y - p.y) <= maxRoadM && clearOfProps(x, y)
          && !boxHitsGrid(obstacles, x, y, a, t.length / 2 + 0.3, t.width / 2 + 0.3), { groundOnly, includeRestricted });
      if (!spot) return 'No road to land on there';
      let angle = spot.angle;
      if (face && !spot.oneway && Math.cos(Math.atan2(face.y - spot.y, face.x - spot.x) - angle) < 0) angle += Math.PI;
      resetVehicle(car, spot.x, spot.y, angle);
      car.level = roadLevel(spot.road);
      car.levelRoad = spot.road;
      state.fleet.clearAround(spot.x, spot.y);
      camera.snapTo(spot.x, spot.y, ui.viewH());
      state.streamTimer = 0; // load around the new place at the next step
      return '';
    } finally {
      if (session === state.session) {
        s.unpin();
        ui.setStatus('');
      }
    }
  }

  /** Back to the start menu (pause menu): the game is dropped, the career kept. */
  async function stop() {
    state.session++;
    teardown();
    state.phase = 'menu';
    ui.setStatus('');
    const url = new URL(location.href);
    for (const k of ['lat', 'lon', 'race']) url.searchParams.delete(k);
    history.replaceState(null, '', url);
    ui.showMenu(await getSource());
  }

  /** Load chunks around the player (or the camera) and ahead of it, unload far ones. */
  function updateStreaming(dt) {
    const s = state.streamer;
    if (!s || (state.streamTimer -= dt) > 0) return;
    state.streamTimer = config.streamIntervalS;
    const car = state.player;
    const x = car && !state.freeCamera ? car.x : camera.x;
    const y = car && !state.freeCamera ? car.y : camera.y;
    let ax = x;
    let ay = y;
    if (car && !state.freeCamera) {
      ax += car.vx * STREAM_CONFIG.aheadS;
      ay += car.vy * STREAM_CONFIG.aheadS;
      const d = Math.hypot(ax - x, ay - y);
      if (d > STREAM_CONFIG.maxAheadM) {
        ax = x + ((ax - x) * STREAM_CONFIG.maxAheadM) / d;
        ay = y + ((ay - y) * STREAM_CONFIG.maxAheadM) / d;
      }
    }
    const here = state.projection.toGeo(x, y);
    const ahead = state.projection.toGeo(ax, ay);
    s.update(here.lat, here.lon, ahead.lat, ahead.lon);
    const pending = s.pending;
    const failed = s.failed;
    // Streaming is normally invisible: say so only when it keeps the player waiting.
    state.pendingS = pending ? (state.pendingS || 0) + config.streamIntervalS : 0;
    ui.streaming.hidden = !state.player || (failed === 0 && state.pendingS < STREAM_CONFIG.showAfterS);
    if (!ui.streaming.hidden) {
      ui.streaming.textContent = pending ? `Loading map (${pending})…` : `Map area unavailable (${failed}), retrying…`;
    }
  }

  return { getSource, startAt, stop, travel, updateStreaming, replaceCar, get source() { return source; } };
}
