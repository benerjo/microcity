/**
 * Bootstrap: URL params, start menu, chunk loading, player car, camera, render loop.
 *
 * URL params: lat, lon (skip menu), fixture=<name> (offline data instead of the region),
 * region=<name> (another region of data/regions/), vehicle=<type>, race=<id> (start at a race
 * and enter it), traffic=0 (no civilian traffic; T toggles it), debug=1.
 * Debug: C toggles a free camera (arrows/WASD to pan, wheel or +/- to zoom).
 */
import { createLoop } from './core/loop.js';
import { createInput } from './core/input.js';
import { createProjection } from './geo/projection.js';
import { createFixtureSource, createStaticSource, loadFixture } from './osm/source.js';
import { createParser } from './osm/parser-client.js';
import { createWorld } from './world/world.js';
import { createStreamer, STREAM_CONFIG } from './world/streamer.js';
import { boxHitsGrid } from './world/collision.js';
import { findRoadSpawn } from './world/spawn.js';
import { createVehicle, lerpTransform, resetVehicle, VEHICLE_TUNING } from './entities/vehicle-physics.js';
import { createFleet } from './ai/fleet.js';
import { createStreetLife } from './gameplay/street-life.js';
import { stepDriving } from './gameplay/drive-step.js';
import { createWantedHud } from './ui/wanted-hud.js';
import { createCamera } from './render/camera.js';
import { drawGround, drawRaisedRoads, STYLE } from './render/ground.js';
import { createGroundTiles } from './render/ground-tiles.js';
import { drawBuildings } from './render/buildings.js';
import { createEffects } from './render/effects.js';
import { createMinimap } from './render/minimap.js';
import { createCarAudio } from './audio/engine-audio.js';
import { chunkBBox } from './geo/chunks.js';
import { drawVehicle } from './render/sprites.js';
import { drawChunkGrid, drawDebugText, drawCollisionDebug, debugLines } from './render/debug.js';
import { createGeocoder } from './ui/nominatim.js';
import { createMenu } from './ui/menu.js';
import { createRaceHud } from './ui/race-hud.js';
import { racesFor, raceTitle, raceKind } from './gameplay/race-catalog.js';
import { formatTime } from './gameplay/race.js';
import { createRaceSession } from './gameplay/race-session.js';
import { createRecords } from './gameplay/records.js';
import { createTourSaves } from './gameplay/tour-save.js';
import { createRaceControls } from './ui/race-controls.js';
import { createFreeCamera } from './ui/free-camera.js';
import { createCareer } from './gameplay/career.js';
import { propertiesFor } from './gameplay/properties.js';
import { createCareerControls } from './ui/career-controls.js';

export const CONFIG = {
  /** Seconds between two streaming checks (chunks to load/unload). */
  streamIntervalS: 0.5,
  /** Max milliseconds of collision-geometry work per simulation step. */
  obstacleBudgetMs: 3,
  playerVehicle: 'compact',
  /** The map: a static region under data/regions/ (tools/fetch_region.py). */
  region: 'cyprus',
  /** Render resolution cap (device pixels per CSS pixel): beyond 1.5 the vector drawing
   * gains little and fill cost grows with the square (a 2× screen = 4× the pixels). */
  maxPixelRatio: 1.5,
};

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixtureName = params.get('fixture');
const regionName = params.get('region') || CONFIG.region;
/** ?vehicle=<type> overrides the career car (testing a vehicle type). */
const vehicleParam = VEHICLE_TUNING[params.get('vehicle')] ? params.get('vehicle') : '';
const trafficOn = params.get('traffic') !== '0';
const NO_CARS = [];
/** Races of this map: catalog entries of the region, or of the fixture. */
const races = racesFor(fixtureName ? `fixture:${fixtureName}` : regionName);
const records = createRecords();
const tourSaves = createTourSaves();
const mapKey = fixtureName ? `fixture:${fixtureName}` : regionName;
/** A fixture plays a throw-away career (tests and playtests leave the real one alone). */
const career = createCareer(fixtureName ? null : undefined);

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const speedo = document.getElementById('speedo');
const streaming = document.getElementById('streaming');
const minimapCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('minimap'));
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, CONFIG.maxPixelRatio);
minimapCanvas.width = minimapCanvas.height = Math.round(180 * pixelRatio());

let viewW = 0;
let viewH = 0;
function resize() {
  const dpr = pixelRatio();
  viewW = canvas.clientWidth;
  viewH = canvas.clientHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener('resize', resize);
resize();

const input = createInput();
const wantedHud = createWantedHud(document.getElementById('wanted'));
const careerControls = createCareerControls({
  career,
  properties: propertiesFor(mapKey),
  races,
  input,
  flash: (text, s) => raceControls.flash(text, s),
  moneyEl: document.getElementById('money'),
  garageEl: document.getElementById('garage'),
  onCarChanged: (what) => {
    const car = state.player;
    if (!car || vehicleParam) return;
    const v = careerControls.vehicle();
    if (what === 'tuning' && v.type === car.type) Object.assign(car.tuning, v.tuning);
    else state.player = createVehicle(v.type, car.x, car.y, car.angle, v.tuning);
  },
});
const raceControls = createRaceControls({
  input,
  canEnter: (def) => (def.mode === 'closed' && state.life?.wanted.stars > 0 ? 'Lose the police first' : careerControls.canRace(def)),
  hud: createRaceHud({
    panel: document.getElementById('race-panel'),
    banner: document.getElementById('race-banner'),
    prompt: document.getElementById('race-prompt'),
    results: document.getElementById('race-results'),
  }, { raceInfo: (def) => careerControls.raceInfo(def), hint: (car) => careerControls.hint(car) }),
});
const camera = createCamera();
const effects = createEffects();
const minimap = createMinimap(minimapCanvas);
const audio = createCarAudio();
// Browsers only allow audio after a user gesture: start on the first key press.
window.addEventListener('keydown', () => audio.start(), { once: true });
document.addEventListener('visibilitychange', () => audio.setPaused(document.hidden));
const groundTiles = createGroundTiles({
  background: STYLE.background,
  drawWorld: (c, r) => { state.drawn = drawGround(c, state.world, r, { showPois: debug }); },
});

/** Map data changed in a chunk: re-render the ground tiles over it. */
function invalidateChunk(key) {
  const b = chunkBBox(key);
  const nw = state.projection.toWorld(b.north, b.west);
  const se = state.projection.toWorld(b.south, b.east);
  const m = 30; // line widths and round caps spill over the chunk edge
  groundTiles.invalidate({ minX: nw.x - m, minY: nw.y - m, maxX: se.x + m, maxY: se.y + m });
  minimap.invalidate();
}

const state = {
  /** @type {'menu'|'loading'|'ready'} */
  phase: 'menu',
  projection: null,
  world: createWorld(),
  /** @type {ReadonlyMap<string, string>} chunk key -> loading | loaded | error */
  chunkStates: new Map(),
  /** @type {ReturnType<typeof createStreamer> | null} */
  streamer: null,
  parser: null,
  streamTimer: 0,
  /** @type {ReturnType<typeof createVehicle> | null} */
  player: null,
  freeCamera: false,
  lastImpact: 0,
  drawn: 0,
  session: 0,
  /** @type {ReturnType<typeof createRaceSession> | null} */
  races: null,
  /** @type {ReturnType<typeof createFleet> | null} AI cars: traffic, collisions */
  fleet: null,
  /** @type {ReturnType<typeof createStreetLife> | null} pedestrians, police, wanted */
  life: null,
};

function setStatus(text) {
  hud.hidden = !text;
  hud.textContent = text;
}

let sourcePromise = null;
/** Bounds of the region, for the address search (set once region.json is read). */
let regionBounds = null;
function getSource() {
  sourcePromise ||= (async () => {
    if (fixtureName) return createFixtureSource(await loadFixture(fixtureName));
    return createStaticSource(regionName);
  })();
  return sourcePromise;
}

/** Put the player's car on the nearest free road to the origin. */
function trySpawnPlayer() {
  if (state.player) return;
  state.world.flushObstacles();
  const v = vehicleParam ? { type: vehicleParam, tuning: { ...VEHICLE_TUNING[vehicleParam] } } : careerControls.vehicle();
  const t = v.tuning;
  const obstacles = state.world.obstacles;
  const spot = findRoadSpawn(state.world.list('roads'), 0, 0,
    (x, y, a) => !boxHitsGrid(obstacles, x, y, a, t.length / 2 + 0.3, t.width / 2 + 0.3));
  if (!spot) return;
  state.player = createVehicle(v.type, spot.x, spot.y, spot.angle, t);
  camera.snapTo(spot.x, spot.y, viewH);
}

async function startAt(lat, lon) {
  const session = ++state.session;
  menu.hide();
  setStatus('Loading map…');
  state.phase = 'loading';
  state.projection = createProjection({ lat, lon });
  careerControls.setProjection(state.projection);
  state.world = createWorld({ deferObstacles: true });
  state.player = null;
  state.streamer?.unpin();
  state.streamer = null;
  state.races = null;
  state.fleet?.clear();
  state.fleet = createFleet({ region: fixtureName ? `fixture:${fixtureName}` : regionName, traffic: trafficOn });
  state.life?.clear();
  state.life = createStreetLife({ side: state.fleet.traffic.side });
  state.parser?.dispose();
  state.parser = null;
  groundTiles.clear();
  effects.clear();
  minimap.reset();
  minimapCanvas.hidden = true;
  camera.snapTo(0, 0, viewH);

  const source = await getSource();
  if (session !== state.session) return;
  if (source.contains && !source.contains(lat, lon)) {
    setStatus('');
    state.phase = 'menu';
    showMenu(source, `This place is outside ${source.region.title || source.region.name}.`);
    return;
  }
  const parser = (state.parser = createParser({ lat, lon }));
  let lastError = '';
  let startKey = '';
  const spawnWhenReady = () => {
    if (state.player) return;
    trySpawnPlayer();
    if (!state.player) return;
    state.firstPlayableMs = Math.round(performance.now() - state.loadStartedAt);
    state.phase = 'ready';
    setStatus('');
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
    onUnloaded: invalidateChunk,
    onFailed: (key, err) => {
      console.error(`Chunk ${key} failed:`, err);
      lastError = err.message;
    },
  });
  state.streamer = streamer;
  state.chunkStates = streamer.states;
  state.races = createRaceSession({
    races,
    projection: state.projection,
    world: state.world,
    streamer,
    records,
    vehicleType: () => state.player?.type || CONFIG.playerVehicle,
    loadTour: source.loadTour ? (id) => source.loadTour(id) : null,
    tourSaves,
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
  await initial;
  if (session !== state.session) return;
  state.loadedMs = Math.round(performance.now() - state.loadStartedAt);
  spawnWhenReady(); // start chunk failed or had no road: use whatever loaded
  state.phase = 'ready';
  const failed = [...streamer.states.values()].filter((s) => s === 'error').length;
  if (failed) setStatus(`${failed}/${streamer.states.size} map areas failed to load (${lastError})`);
  else if (!state.player) setStatus('No drivable road found here. Try another place.');
}

/** Load chunks around the player (or the camera) and ahead of it, unload far ones. */
function updateStreaming(dt) {
  const s = state.streamer;
  if (!s || (state.streamTimer -= dt) > 0) return;
  state.streamTimer = CONFIG.streamIntervalS;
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
  streaming.hidden = !state.player || pending === 0;
  if (!streaming.hidden) streaming.textContent = `Loading map (${pending})…`;
}

const menu = createMenu({
  form: /** @type {HTMLFormElement} */ (document.getElementById('menu')),
  geocoder: createGeocoder({ bounds: () => regionBounds }),
  onPick(place) {
    const url = new URL(location.href);
    url.searchParams.set('lat', place.lat.toFixed(6));
    url.searchParams.set('lon', place.lon.toFixed(6));
    history.replaceState(null, '', url);
    startAt(place.lat, place.lon);
  },
});

const freeCamera = createFreeCamera({ canvas, camera, input, active: () => state.freeCamera || !state.player });

/** Debug timings (ms, smoothed): where the frame goes. */
const timing = { update: 0, ground: 0, buildings: 0, hud: 0, frame: 0 };
const smooth = (key, ms) => { timing[key] += (ms - timing[key]) * 0.1; };
const rect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
const pose = { x: 0, y: 0, angle: 0 };
let shownSpeed = -1;

const loop = createLoop({
  update(dt) {
    const u0 = performance.now();
    if (state.phase !== 'menu' && !careerControls.paused) {
      if (debug && input.actionPressed('freeCamera')) state.freeCamera = !state.freeCamera;
      if (state.player) {
        const impact = stepDriving({ input, car: state.player, dt, races: state.races, fleet: state.fleet, life: state.life,
          raceControls, world: state.world, effects, audio, onBusted: (stars, active) => careerControls.busted(stars, active) });
        if (impact > 0) state.lastImpact = impact;
        careerControls.update(state.races, state.player, dt, impact);
      }
      else { effects.update(null, dt); audio.update(null); }
      if (input.actionPressed('traffic') && state.fleet) {
        raceControls.flash(state.fleet.toggleTraffic() ? 'Traffic on' : 'Traffic off');
      }
      if (input.actionPressed('mute')) audio.toggleMute();
      if (state.freeCamera || !state.player) freeCamera.update(dt);
      updateStreaming(dt);
      state.world.flushObstacles(CONFIG.obstacleBudgetMs);
    }
    input.endStep();
    if (debug) smooth('update', performance.now() - u0);
  },
  render(alpha, frameDt) {
    const r0 = performance.now();
    const dpr = canvas.width / viewW;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = state.phase === 'menu' ? '#1b1d22' : STYLE.background;
    ctx.fillRect(0, 0, viewW, viewH);
    if (state.phase === 'menu') return;

    const car = state.player;
    if (car) {
      lerpTransform(car, alpha, pose);
      if (!state.freeCamera) camera.follow(pose.x, pose.y, car.vx, car.vy, viewH, frameDt);
    }

    ctx.save();
    // Screen shake: offset the view, not the camera state (it keeps following smoothly).
    ctx.translate(-effects.shake.x * camera.zoom, -effects.shake.y * camera.zoom);
    camera.apply(ctx, viewW, viewH);
    camera.visibleRect(viewW, viewH, 10, rect);
    const g0 = performance.now();
    groundTiles.draw(ctx, rect, camera.zoom * dpr);
    const g1 = performance.now();
    effects.drawSkids(ctx, rect);
    const races = state.races;
    const now = performance.now() / 1000;
    raceControls.drawWorld(ctx, races, rect, now);
    if (races?.mode === 'free') careerControls.drawWorld(ctx, rect);
    // Below the decks, the decks of bridges again (over what passes under), on the decks.
    for (const high of [false, true]) {
      if (high) drawRaisedRoads(ctx, state.world.list('roads'), rect);
      state.life?.draw(ctx, alpha, rect, now, high);
      state.fleet?.draw(ctx, races ? races.rivalCars : NO_CARS, alpha, rect, high);
      if (car && (car.level > 0) === high) {
        drawVehicle(ctx, pose, car, { braking: car.controls.brake > 0 && car.speed > 0.5 });
      }
    }
    effects.drawParticles(ctx);
    const b0 = performance.now();
    state.buildingsDrawn = drawBuildings(ctx, state.world.list('buildings'), rect, camera.x, camera.y);
    const b1 = performance.now();
    if (debug) {
      drawChunkGrid(ctx, state.chunkStates, state.projection, camera.zoom);
      if (car) drawCollisionDebug(ctx, state.world.obstacles, car, camera.zoom);
    }
    ctx.restore();

    if (car) {
      raceControls.drawScreen(ctx, races, pose, viewW);
      minimapCanvas.hidden = false;
      const overlay = raceControls.minimapOverlay(races);
      overlay.police = state.life.police.cars;
      minimap.draw(state.world, pose.x, pose.y, pose.angle, now, overlay);
    }
    raceControls.updateHud(races, car, now);
    careerControls.updateHud(!!car);
    if (state.life) wantedHud.update(state.life.wanted, now);
    const h1 = performance.now();

    const kmh = car ? Math.round(Math.abs(car.speed) * 3.6) : -1;
    if (kmh !== shownSpeed) {
      shownSpeed = kmh;
      speedo.hidden = kmh < 0;
      speedo.textContent = `${kmh} km/h`;
    }

    if (debug) {
      smooth('ground', g1 - g0);
      smooth('buildings', b1 - b0);
      smooth('hud', h1 - b1);
      smooth('frame', h1 - r0);
      const lines = debugLines({ state, camera, loop, groundTiles, timing, car });
      drawDebugText(ctx, lines);
    }
  },
});
loop.start();

if (debug) {
  window.__game = {
    state,
    camera,
    loop,
    input,
    groundTiles,
    effects,
    minimap,
    audio,
    config: CONFIG,
    timing,
    get world() { return state.world; },
    get player() { return state.player; },
    get races() { return state.races; },
    get life() { return state.life; },
    records,
    career,
    careerControls,
    startAt,
  };
}

(async function boot() {
  const lat = parseFloat(params.get('lat'));
  const lon = parseFloat(params.get('lon'));
  const raceDef = races.find((r) => r.id === params.get('race'));
  if (raceDef) {
    raceControls.queue(raceDef);
    return startAt(raceDef.waypoints[0][0], raceDef.waypoints[0][1]);
  }
  if (Number.isFinite(lat) && Number.isFinite(lon)) return startAt(lat, lon);
  let source;
  try {
    source = await getSource();
  } catch (err) {
    setStatus(`Cannot load map data: ${err.message}`);
    return;
  }
  if (fixtureName) return startAt(source.center.lat, source.center.lon);
  showMenu(source);
})();

/** Start menu for a static region: quick-start places and an address search bounded to it. */
function showMenu(source, note) {
  regionBounds = source.region.bbox;
  menu.setPlaces([...careerControls.homes(), ...(source.region.places || [{ label: 'Start', ...source.center }])]);
  menu.setRaces(races.map((def) => {
    const best = records.get(def.id);
    return {
      title: raceTitle(def),
      detail: `${raceKind(def)} · ${careerControls.menuInfo(def)}` + (best ? ` · best ${formatTime(best.time)}` : ''),
      // The game starts on the race's start marker (the first waypoint, on a road):
      // the player only has to press Enter.
      onPick: () => menu.pick({ lat: def.waypoints[0][0], lon: def.waypoints[0][1], label: raceTitle(def) }),
    };
  }));
  menu.show(note);
}
