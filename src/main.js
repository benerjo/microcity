/**
 * Bootstrap: URL params, start menu, chunk loading, debug camera, render loop.
 *
 * URL params: lat, lon (skip menu), fixture=<name> (offline data), debug=1.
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
import { createCamera } from './render/camera.js';
import { drawGround, STYLE } from './render/ground.js';
import { drawChunkGrid, drawDebugText } from './render/debug.js';
import { createGeocoder } from './ui/nominatim.js';
import { createMenu } from './ui/menu.js';

export const CONFIG = {
  loadRadiusM: 400,
  /** Debug camera pan speed in screen pixels per second. */
  panSpeed: 700,
  zoomStep: 1.15,
};

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixtureName = params.get('fixture');

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');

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

async function startAt(lat, lon) {
  const session = ++state.session;
  menu.hide();
  state.phase = 'loading';
  state.projection = createProjection({ lat, lon });
  state.world = createWorld();
  state.chunkStates = new Map();
  camera.x = 0;
  camera.y = 0;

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
    } catch (err) {
      console.error(`Chunk ${key} failed:`, err);
      state.chunkStates.set(key, 'error');
      failed++;
      lastError = err.message;
    }
  }
  state.phase = 'ready';
  setStatus(failed ? `${failed}/${keys.length} map areas failed to load (${lastError})` : '');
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
  e.preventDefault();
  camera.zoomBy(e.deltaY < 0 ? CONFIG.zoomStep : 1 / CONFIG.zoomStep);
}, { passive: false });

function updateDebugCamera(dt) {
  const speed = (CONFIG.panSpeed * dt * (input.anyDown(['ShiftLeft', 'ShiftRight']) ? 3 : 1)) / camera.zoom;
  if (input.anyDown(['ArrowLeft', 'KeyA'])) camera.x -= speed;
  if (input.anyDown(['ArrowRight', 'KeyD'])) camera.x += speed;
  if (input.anyDown(['ArrowUp', 'KeyW'])) camera.y -= speed;
  if (input.anyDown(['ArrowDown', 'KeyS'])) camera.y += speed;
  if (input.anyDown(['Equal', 'NumpadAdd'])) camera.zoomBy(1 + dt * 2);
  if (input.anyDown(['Minus', 'Digit6', 'NumpadSubtract'])) camera.zoomBy(1 / (1 + dt * 2));
}

const rect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

const loop = createLoop({
  update(dt) {
    if (state.phase !== 'menu') updateDebugCamera(dt);
    input.endStep();
  },
  render() {
    const dpr = canvas.width / viewW;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = state.phase === 'menu' ? '#1b1d22' : STYLE.background;
    ctx.fillRect(0, 0, viewW, viewH);
    if (state.phase === 'menu') return;

    ctx.save();
    camera.apply(ctx, viewW, viewH);
    camera.visibleRect(viewW, viewH, 10, rect);
    state.drawn = drawGround(ctx, state.world, rect, { showPois: debug });
    if (debug) drawChunkGrid(ctx, state.chunkStates, state.projection, camera.zoom);
    ctx.restore();

    if (debug) {
      const geo = state.projection.toGeo(camera.x, camera.y);
      drawDebugText(ctx, [
        `FPS ${loop.stats.fps}   drawn ${state.drawn}`,
        `cam ${camera.x.toFixed(0)}, ${camera.y.toFixed(0)} m   zoom ${camera.zoom.toFixed(2)} px/m`,
        `geo ${geo.lat.toFixed(5)}, ${geo.lon.toFixed(5)}`,
        `features ${state.world.byId.size}   chunks ${state.world.chunks.size}/${state.chunkStates.size}`,
      ]);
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
