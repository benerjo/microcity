/**
 * Bootstrap: URL params, start menu, chunk loading, player car, camera, render loop.
 *
 * URL params: lat, lon (skip menu), fixture=<name> (offline data), debug=1.
 * Debug: C toggles a free camera (arrows/WASD to pan, wheel or +/- to zoom).
 */
import { createLoop } from './core/loop.js';
import { createInput } from './core/input.js';
import { createProjection } from './geo/projection.js';
import { chunksAround } from './geo/chunks.js';
import { createOverpassClient } from './osm/overpass.js';
import { openCache } from './osm/cache.js';
import { createLiveSource, createFixtureSource, loadFixture } from './osm/source.js';
import { parseOsm } from './osm/parser.js';
import { createWorld } from './world/world.js';
import { boxHitsGrid, resolveVehicleCollisions } from './world/collision.js';
import { findRoadSpawn } from './world/spawn.js';
import { createVehicle, stepVehicle, lerpTransform, VEHICLE_TUNING } from './entities/vehicle-physics.js';
import { createCamera } from './render/camera.js';
import { drawGround, STYLE } from './render/ground.js';
import { drawCar, CAR_COLORS } from './render/sprites.js';
import { drawChunkGrid, drawDebugText, drawCollisionDebug } from './render/debug.js';
import { createGeocoder } from './ui/nominatim.js';
import { createMenu } from './ui/menu.js';

export const CONFIG = {
  loadRadiusM: 400,
  playerVehicle: 'compact',
  /** Free camera pan speed in screen pixels per second. */
  panSpeed: 700,
  zoomStep: 1.15,
};

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixtureName = params.get('fixture');

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const speedo = document.getElementById('speedo');

let viewW = 0;
let viewH = 0;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  viewW = canvas.clientWidth;
  viewH = canvas.clientHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener('resize', resize);
resize();

const input = createInput();
const camera = createCamera();

const state = {
  /** @type {'menu'|'loading'|'ready'} */
  phase: 'menu',
  projection: null,
  world: createWorld(),
  /** @type {Map<string, string>} chunk key -> queued | loading | loaded | error */
  chunkStates: new Map(),
  source: null,
  /** @type {ReturnType<typeof createVehicle> | null} */
  player: null,
  freeCamera: false,
  lastImpact: 0,
  drawn: 0,
  session: 0,
};

function setStatus(text) {
  hud.hidden = !text;
  hud.textContent = text;
}

let sourcePromise = null;
function getSource() {
  sourcePromise ||= (async () => {
    if (fixtureName) return createFixtureSource(await loadFixture(fixtureName));
    const cache = await openCache().catch((err) => {
      console.warn('IndexedDB cache unavailable, map data will not be cached:', err);
      return null;
    });
    return createLiveSource({ overpass: createOverpassClient(), cache });
  })();
  return sourcePromise;
}

/** Put the player's car on the nearest free road to the origin. */
function trySpawnPlayer() {
  if (state.player) return;
  const t = VEHICLE_TUNING[CONFIG.playerVehicle];
  const obstacles = state.world.obstacles;
  const spot = findRoadSpawn(state.world.list('roads'), 0, 0,
    (x, y, a) => !boxHitsGrid(obstacles, x, y, a, t.length / 2 + 0.3, t.width / 2 + 0.3));
  if (!spot) return;
  state.player = createVehicle(CONFIG.playerVehicle, spot.x, spot.y, spot.angle);
  camera.snapTo(spot.x, spot.y, viewH);
}

async function startAt(lat, lon) {
  const session = ++state.session;
  menu.hide();
  state.phase = 'loading';
  state.projection = createProjection({ lat, lon });
  state.world = createWorld();
  state.chunkStates = new Map();
  state.player = null;
  camera.snapTo(0, 0, viewH);

  const source = (state.source = await getSource());
  const keys = chunksAround(lat, lon, CONFIG.loadRadiusM);
  for (const key of keys) state.chunkStates.set(key, 'queued');

  let failed = 0;
  let lastError = '';
  for (let i = 0; i < keys.length; i++) {
    if (session !== state.session) return;
    const key = keys[i];
    state.chunkStates.set(key, 'loading');
    setStatus(`Loading map ${i + 1}/${keys.length}…`);
    try {
      const raw = await source.loadChunk(key);
      if (session !== state.session) return;
      state.world.addChunk(key, parseOsm(raw, state.projection));
      state.chunkStates.set(key, 'loaded');
      trySpawnPlayer();
    } catch (err) {
      console.error(`Chunk ${key} failed:`, err);
      state.chunkStates.set(key, 'error');
      failed++;
      lastError = err.message;
    }
  }
  state.phase = 'ready';
  if (failed) setStatus(`${failed}/${keys.length} map areas failed to load (${lastError})`);
  else if (!state.player) setStatus('No drivable road found here. Try another place.');
  else setStatus('');
}

const menu = createMenu({
  form: /** @type {HTMLFormElement} */ (document.getElementById('menu')),
  geocoder: createGeocoder(),
  onPick(place) {
    const url = new URL(location.href);
    url.searchParams.set('lat', place.lat.toFixed(6));
    url.searchParams.set('lon', place.lon.toFixed(6));
    history.replaceState(null, '', url);
    startAt(place.lat, place.lon);
  },
});

canvas.addEventListener('wheel', (e) => {
  if (!state.freeCamera && state.player) return;
  e.preventDefault();
  camera.zoomBy(e.deltaY < 0 ? CONFIG.zoomStep : 1 / CONFIG.zoomStep);
}, { passive: false });

function updateFreeCamera(dt) {
  const speed = (CONFIG.panSpeed * dt * (input.action('fast') ? 3 : 1)) / camera.zoom;
  if (input.action('left')) camera.x -= speed;
  if (input.action('right')) camera.x += speed;
  if (input.action('accelerate')) camera.y -= speed;
  if (input.action('brake')) camera.y += speed;
  if (input.action('zoomIn')) camera.zoomBy(1 + dt * 2);
  if (input.action('zoomOut')) camera.zoomBy(1 / (1 + dt * 2));
}

function updatePlayer(car, dt) {
  const c = car.controls;
  c.throttle = input.action('accelerate') ? 1 : 0;
  c.brake = input.action('brake') ? 1 : 0;
  c.steer = (input.action('right') ? 1 : 0) - (input.action('left') ? 1 : 0);
  c.handbrake = input.action('handbrake');
  stepVehicle(car, dt);
  const impact = resolveVehicleCollisions(car, state.world.obstacles);
  if (impact > 0) state.lastImpact = impact;
}

const rect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
const pose = { x: 0, y: 0, angle: 0 };
let shownSpeed = -1;

const loop = createLoop({
  update(dt) {
    if (state.phase !== 'menu') {
      if (debug && input.actionPressed('freeCamera')) state.freeCamera = !state.freeCamera;
      if (state.player) updatePlayer(state.player, dt);
      if (state.freeCamera || !state.player) updateFreeCamera(dt);
    }
    input.endStep();
  },
  render(alpha, frameDt) {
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
    camera.apply(ctx, viewW, viewH);
    camera.visibleRect(viewW, viewH, 10, rect);
    state.drawn = drawGround(ctx, state.world, rect, { showPois: debug });
    if (car) {
      drawCar(ctx, pose, car.tuning, CAR_COLORS.player, { braking: car.controls.brake > 0 && car.speed > 0.5 });
    }
    if (debug) {
      drawChunkGrid(ctx, state.chunkStates, state.projection, camera.zoom);
      if (car) drawCollisionDebug(ctx, state.world.obstacles, car, camera.zoom);
    }
    ctx.restore();

    const kmh = car ? Math.round(Math.abs(car.speed) * 3.6) : -1;
    if (kmh !== shownSpeed) {
      shownSpeed = kmh;
      speedo.hidden = kmh < 0;
      speedo.textContent = `${kmh} km/h`;
    }

    if (debug) {
      const geo = state.projection.toGeo(camera.x, camera.y);
      const lines = [
        `FPS ${loop.stats.fps}   drawn ${state.drawn}`,
        `cam ${camera.x.toFixed(0)}, ${camera.y.toFixed(0)} m   zoom ${camera.zoom.toFixed(2)} px/m${state.freeCamera ? '  FREE (C)' : ''}`,
        `geo ${geo.lat.toFixed(5)}, ${geo.lon.toFixed(5)}`,
        `features ${state.world.byId.size}   chunks ${state.world.chunks.size}/${state.chunkStates.size}   walls ${state.world.obstacles.size}`,
      ];
      if (car) {
        lines.push(`speed ${car.speed.toFixed(1)} m/s  slip ${car.slip.toFixed(1)}  yaw ${car.yawRate.toFixed(2)}  impact ${state.lastImpact.toFixed(1)}`);
      }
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
    config: CONFIG,
    get world() { return state.world; },
    get player() { return state.player; },
    startAt,
  };
}

(async function boot() {
  const lat = parseFloat(params.get('lat'));
  const lon = parseFloat(params.get('lon'));
  if (Number.isFinite(lat) && Number.isFinite(lon)) return startAt(lat, lon);
  if (fixtureName) {
    try {
      const { center } = await getSource();
      return startAt(center.lat, center.lon);
    } catch (err) {
      setStatus(`Cannot load fixture: ${err.message}`);
      return;
    }
  }
  menu.show();
})();
