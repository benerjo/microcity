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
 * Bootstrap: URL params, the modules wired together, start menu, pause menu, the loop.
 * Loading a place lives in app/loader.js, the simulation step and the render in
 * app/frame.js.
 *
 * URL params: lat, lon (skip menu), hour (game clock start, e.g. 21.5), fixture=<name> (offline data instead of the region),
 * region=<name> (another region of data/regions/), vehicle=<type>, race=<id> (start at a race
 * and enter it), traffic=0 (no civilian traffic; T toggles it), debug=1.
 * Debug: C toggles a free camera (arrows/WASD to pan, wheel or +/- to zoom).
 */
import { createClock } from './gameplay/daylight.js';
import { createRenderScale } from './core/render-scale.js';
import { createLoop } from './core/loop.js';
import { createInput, BINDINGS, keyLabel } from './core/input.js';
import { createCarHud } from './ui/car-hud.js';
import { VEHICLE_TUNING } from './entities/vehicle-physics.js';
import { createWantedHud } from './ui/wanted-hud.js';
import { createRoadHud } from './ui/road-hud.js';
import { createRoadInfo } from './gameplay/road-info.js';
import { createCamera } from './render/camera.js';
import { drawGround, STYLE } from './render/ground.js';
import { createGroundTiles } from './render/ground-tiles.js';
import { createEffects } from './render/effects.js';
import { createMinimap } from './render/minimap.js';
import { createCarAudio } from './audio/engine-audio.js';
import { createMenu } from './ui/menu.js';
import { createRaceHud } from './ui/race-hud.js';
import { racesFor, raceTitle, raceKind } from './gameplay/race-catalog.js';
import { createRecords } from './gameplay/records.js';
import { createTourSaves } from './gameplay/tour-save.js';
import { createRaceControls } from './ui/race-controls.js';
import { raceLog, formatRaceLog } from './gameplay/race-log.js';
import { createFreeCamera } from './ui/free-camera.js';
import { createCareer } from './gameplay/career.js';
import { propertiesFor } from './gameplay/properties.js';
import { formatMoney } from './gameplay/economy.js';
import { createCareerControls } from './ui/career-controls.js';
import { createSettings, SCENERY_OPTIONS } from './ui/settings.js';
import { createToasts } from './ui/toasts.js';
import { createArrestControls } from './ui/arrest-controls.js';
import { travelRefusal } from './gameplay/explored.js';
import { createPauseMenu } from './ui/pause-menu.js';
import { createLoader } from './app/loader.js';
import { createFrame } from './app/frame.js';
import { exposeDebug } from './app/debug-hooks.js';
import { createStartMenuFlow } from './app/start-menu.js';
import { createCareerWorld } from './app/career-world.js';
import { createShopScreen } from './ui/shop-screen.js';
import { createMapScreen } from './ui/map-screen.js';
import { formatGeo } from './geo/projection.js';
import { createWaypoint } from './gameplay/world-map.js';
import { createWorld } from './world/world.js';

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
  /** Minimap size limits (CSS px); between them, 22% of the screen's short side. */
  minimapPx: [110, 230],
  /** Money granted by the debug-only pause menu. */
  debugMoney: 10000,
  /** Maximum distance from a debug GPS target to a safe road (m). */
  debugGpsRoadM: 30,
};

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixtureName = params.get('fixture');
const regionName = params.get('region') || CONFIG.region;
const mapKey = fixtureName ? `fixture:${fixtureName}` : regionName;
/** Races of this map: catalog entries of the region, or of the fixture. */
const races = racesFor(mapKey);
// Fixtures (tests, playtests) keep their records and career in memory only.
const records = createRecords(fixtureName ? null : undefined);
/** A fixture plays a throw-away career and settings (tests and playtests leave the real ones alone). */
const career = createCareer(fixtureName ? null : undefined);
const settings = createSettings(fixtureName ? null : undefined);

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = canvas.getContext('2d', { alpha: false });
const hud = document.getElementById('hud');
const minimapCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('minimap'));
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, CONFIG.maxPixelRatio);

/** Canvas size in CSS pixels. */
const view = { w: 0, h: 0 };
/** Lowers the resolution when the GPU cannot keep up (core/render-scale.js). */
const renderScale = createRenderScale();
function resize() {
  const dpr = pixelRatio() * renderScale.scale;
  view.w = canvas.clientWidth;
  view.h = canvas.clientHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  // Minimap: 22% of the short side of the screen, within limits (HUD scale).
  const mini = Math.round(Math.max(CONFIG.minimapPx[0], Math.min(CONFIG.minimapPx[1], 0.22 * Math.min(view.w, view.h))));
  minimapCanvas.style.width = minimapCanvas.style.height = `${mini}px`;
  const px = Math.round(mini * pixelRatio());
  if (minimapCanvas.width !== px) minimapCanvas.width = minimapCanvas.height = px;
}
window.addEventListener('resize', resize);
resize();

// The game clock (day and night); ?hour=21.5 starts it at that time.
const startHour = Number.parseFloat(params.get('hour') ?? '');
const state = {
  clock: createClock({ hour: Number.isFinite(startHour) ? startHour : undefined }),
  /** @type {'menu'|'loading'|'ready'} */
  phase: 'menu',
  projection: null,
  world: createWorld(),
  /** @type {ReadonlyMap<string, string>} chunk key -> loading | loaded | error */
  chunkStates: new Map(),
  streamer: null,
  parser: null,
  streamTimer: 0,
  /** Player vehicle (entities/vehicle-physics.js), with `look` (render/sprites.js). */
  player: null,
  freeCamera: false,
  lastImpact: 0,
  drawn: 0,
  session: 0,
  /** Race session (gameplay/race-session.js). */
  races: null,
  /** AI cars: traffic, collisions (ai/fleet.js). */
  fleet: null,
  /** Pedestrians, police, wanted (gameplay/street-life.js). */
  life: null,
};

/** Key bindings the input reads: the defaults with the player's changes (pause menu). */
const bindings = settings.applyBindings(BINDINGS);
const input = createInput(window, bindings);
const wantedHud = createWantedHud(document.getElementById('wanted'));
// The shop screens (home garage, workshop) share one shell; the game pauses while open.
const shop = createShopScreen({ el: document.getElementById('garage'), money: () => career.money });
const careerControls = createCareerControls({
  career,
  properties: propertiesFor(mapKey),
  races,
  input,
  flash: (text, s, cls) => raceControls.flash(text, s, cls),
  shop,
  onCarChanged: (what) => loader.replaceCar(what),
  region: mapKey,
  damageFactor: () => settings.difficulty.damage,
  onHomeBought: (p) => careerWorld.discovery.homeBought(p),
});
const toasts = createToasts(document.getElementById('toasts'));
const raceControls = createRaceControls({
  input,
  toast: (text, s, cls) => toasts.show(text, s, cls),
  canEnter: (def) => (def.mode === 'closed' && state.life?.wanted.stars > 0 ? 'Lose the police first' : careerControls.canRace(def)),
  hud: createRaceHud({
    panel: document.getElementById('race-panel'),
    banner: document.getElementById('race-banner'),
    prompt: document.getElementById('race-prompt'),
    results: document.getElementById('race-results'),
    turn: document.getElementById('turn-cue'),
    keys: document.getElementById('race-keys'),
  }, {
    keyName: (action) => keyLabel(bindings[action]?.[0] || ''),
    raceInfo: (def) => careerControls.raceInfo(def),
    hint: (car) => careerControls.hint(car) || careerWorld.hint(car),
    locked: (def) => careerControls.canRace(def).startsWith('Locked'),
  }),
  // Debug: rival tuning numbers in the console (gameplay/race-log.js).
  onFinish: debug ? (a) => console.info(formatRaceLog(raceLog(a))) : null,
  // "Next race" on the results card: back to the start screen.
  onMenu() {
    careerControls.saveStop();
    loader.stop();
    frame.hideHud();
  },
});
const camera = createCamera();
/** The player's zoom settings, on the camera (pause menu). */
function applyZoom() {
  camera.zoomRest = settings.zoomRest;
  camera.zoomFast = settings.zoomFast;
}
applyZoom();
const effects = createEffects();
const minimap = createMinimap(minimapCanvas);
const audio = createCarAudio();
audio.setVolume(settings.volume);
audio.setMuted(settings.muted);
// Browsers only allow audio after a user gesture: start on the first key press.
window.addEventListener('keydown', () => audio.start(), { once: true });
document.addEventListener('visibilitychange', () => audio.setPaused(document.hidden || pause.open));
const groundTiles = createGroundTiles({
  background: STYLE.background,
  drawWorld: (c, r) => { state.drawn = drawGround(c, state.world, r, { showPois: debug, scenery: settings.scenery }); },
});

const loader = createLoader({
  state,
  onSession: (projection, source) => careerWorld.newSession(projection, source),
  config: CONFIG,
  map: { fixtureName, regionName, trafficOn: params.get('traffic') !== '0', races, records,
    tourSaves: createTourSaves(), vehicleParam: VEHICLE_TUNING[params.get('vehicle')] ? params.get('vehicle') : '' },
  careerControls,
  raceDifficulty: () => settings.difficulty.rivalSpeed,
  snapshotDamage: () => ({ id: career.current.id, damage: career.current.damage }),
  restoreDamage: (snapshot) => { career.restoreDamage(snapshot); loader.replaceCar('tuning'); },
  camera,
  groundTiles,
  effects,
  minimap,
  ui: {
    minimapCanvas,
    streaming: document.getElementById('streaming'),
    setStatus(text) {
      hud.hidden = !text;
      hud.textContent = text;
    },
    hideMenu: () => menu.hide(),
    showMenu: (source, note) => startMenu.show(source, note),
    loadFailed,
    parserDegraded: () => toasts.show('Map worker unavailable: loading may be slower', 8),
    viewH: () => view.h,
  },
});

const startMenu = createStartMenuFlow({ career, careerControls, menu: () => menu });
const menu = createMenu({
  el: document.getElementById('menu'),
  /** Start driving at a place (Continue, a home); a reload comes back to this screen. */
  onPick: (place) => loader.startAt(place.lat, place.lon, place.heading ?? null),
  onIntroSeen: () => career.seeIntro(),
  onOptions: () => pause.showSettings(() => /** @type {HTMLElement | null} */ (document.querySelector('#menu [data-key="options"]'))?.focus()),
  onNewCareer() {
    career.reset();
    loader.getSource().then((source) => { if (state.phase === 'menu') startMenu.show(source); });
  },
});

const pause = createPauseMenu({
  el: document.getElementById('pause'),
  settings,
  audio,
  onQuit() {
    careerControls.saveStop();
    loader.stop();
    frame.hideHud();
  },
  bindings,
  defaults: BINDINGS,
  onZoom: applyZoom,
  // Street detail and power line shadows are baked in the ground tiles: redraw them.
  onScenery(key) {
    if (SCENERY_OPTIONS.find((o) => o.key === key)?.ground) groundTiles.clear();
  },
  onMap: () => { if (state.player) mapScreen.show(); },
  travelGps: debug ? async (lat, lon, cancelled) => {
    const why = travelRefusal({ racing: state.races?.mode === 'racing', stars: state.life?.wanted.stars || 0 });
    if (why) return why;
    const source = loader.source;
    if (!source || (source.contains && !source.contains(lat, lon)) ||
        (source.kind === 'fixture' && !source.containsChunk(lat, lon))) return 'Coordinates are outside the available map.';
    const failure = await loader.travel(lat, lon, { maxRoadM: CONFIG.debugGpsRoadM, includeRestricted: true, cancelled });
    if (!failure && !cancelled()) toasts.show('Arrived near GPS coordinates', 2);
    return failure;
  } : null,
  cheats: debug ? [
    { key: 'cheat-money', label: `Add ${formatMoney(CONFIG.debugMoney)} (saved)`, run: () => {
      career.reward(CONFIG.debugMoney);
      return `Added ${formatMoney(CONFIG.debugMoney)} to this career.`;
    } },
    { key: 'cheat-repair', label: 'Repair current car (saved)', run: () => {
      career.restoreDamage({ id: career.current.id, damage: 0 });
      loader.replaceCar('tuning');
      return 'Current car repaired.';
    } },
    { key: 'cheat-police', label: 'Clear wanted level and police', run: () => {
      state.life.release(0);
      return 'Wanted level and police cleared.';
    } },
    { key: 'cheat-noon', label: 'Set time to noon', run: () => { state.clock.hour = 12; return 'Time set to 12:00.'; } },
    { key: 'cheat-night', label: 'Set time to midnight', run: () => { state.clock.hour = 0; return 'Time set to 00:00.'; } },
  ] : null,
  position() {
    if (!state.player || !state.projection) return '';
    const g = state.projection.toGeo(state.player.x, state.player.y);
    return `You are at ${formatGeo(g.lat, g.lon)}`;
  },

  race: {
    /** 'race', 'tour' or '' (not racing): which race actions the menu offers. */
    kind: () => (state.races?.mode === 'racing' && state.races.active?.race?.phase !== 'finished'
      ? (state.races.active.def.tour ? 'tour' : 'race') : ''),
    restart: () => raceControls.restart(state.races),
    leave: () => raceControls.leave(state.races),
  },
});

const waypoint = createWaypoint();
const careerWorld = createCareerWorld({ state, career, careerControls, input, loader, races, properties: propertiesFor(mapKey),
  region: mapKey, raceTitle, flash: (text, s, cls) => raceControls.flash(text, s, cls), shop, onCarChanged: (what) => loader.replaceCar(what) });
// Busted: taken to the nearest police station (M18).
const arrestControls = createArrestControls({ el: document.getElementById('arrest'), state, loader, careerControls, career,
  toast: (t, s, c) => toasts.show(t, s, c), onReleased: () => careerWorld.tow.offer() });
const mapScreen = createMapScreen({
  el: document.getElementById('map-screen'),
  waypoint,
  context: () => ({ source: loader.source, projection: state.projection, player: state.player, roads: state.world.list('roads'),
    route: state.races?.mode === 'racing' ? state.races.active?.route : null }),
  // The discovery log: only what the player has found (M21), and the police stations.
  pois: () => [
    ...careerWorld.discovery.mapPois().map((p) => {
      if (p.kind === 'race') {
        const def = p.race;
        return { kind: def.tour ? 'tour' : 'race', x: p.x, y: p.y, visited: p.visited, label: raceTitle(def),
          detail: `${raceKind(def)} · ${careerControls.menuInfo(def)}`, locked: careerControls.canRace(def).startsWith('Locked') };
      }
      if (p.kind === 'home') {
        const h = p.property;
        return { kind: 'garage', mine: p.mine, visited: p.visited, x: p.x, y: p.y, label: h.name,
          detail: p.mine ? `your home · ${career.carsIn(h.id).length}/${h.capacity} cars` : `${h.town} · for sale ${formatMoney(h.price)} · ${h.capacity} cars` };
      }
      if (p.kind === 'workshop') return { kind: 'workshop', tuning: !!p.garage?.tuning, visited: p.visited, x: p.x, y: p.y, label: `${p.label}, ${p.town}`, detail: p.garage?.tuning ? 'repairs and upgrades' : 'repairs' };
      if (p.kind === 'dealer') return { kind: 'dealer', visited: p.visited, x: p.x, y: p.y, label: `${p.label}, ${p.town}`, detail: 'new cars' };
      return { kind: p.kind, x: p.x, y: p.y, label: p.label, detail: p.detail || '' };
    }),
    ...arrestControls.stations().map((st) => ({ kind: 'police', x: st.x, y: st.y, visited: careerWorld.discovery.visited(st.id), label: st.name, detail: 'Police station' })),
  ],
  // Fast travel to visited places, free, not while racing or wanted.
  explored: () => careerControls.explored,
  travel: {
    check: () => travelRefusal({ racing: state.races?.mode === 'racing', stars: state.life?.wanted.stars || 0 }),
    async go(lat, lon) {
      const why = await loader.travel(lat, lon, { groundOnly: true });
      if (!why) toasts.show('Arrived', 2);
      return why;
    },
  },
  counts: () => careerWorld.discovery.counts(),
});
// A click on the minimap opens the map screen (M from the keyboard).
minimapCanvas.addEventListener('click', () => { if (state.player && !pause.open && !careerControls.paused) mapScreen.show(); });

const freeCamera = createFreeCamera({ canvas, camera, input, active: () => state.freeCamera || !state.player });

const frame = createFrame({
  state, config: CONFIG, debug, input, canvas, ctx, view, camera, effects, audio, settings, groundTiles,
  minimap, minimapCanvas, raceControls, careerControls, careerWorld, wantedHud, freeCamera, pause, loader, mapScreen, waypoint,
  roadInfo: createRoadInfo(), roadHud: createRoadHud(document.getElementById('road')),
  carHud: createCarHud(document.getElementById('car-hud')),
  hudLayer: document.getElementById('hud-layer'), dim: document.getElementById('dim'),
  arrestControls,
  loop: () => loop,
});
const loop = createLoop({
  update: frame.update,
  render: (alpha, frameDt) => {
    if (renderScale.update(frameDt)) resize();
    frame.render(alpha, frameDt);
  },
});
loop.start();

if (debug) {
  exposeDebug({ state, frame, loader, renderScale, camera, loop, input, groundTiles, effects, minimap, audio,
    config: CONFIG, records, career, careerControls, settings, pause, mapScreen, waypoint });
}

(async function boot() {
  const lat = parseFloat(params.get('lat'));
  const lon = parseFloat(params.get('lon'));
  // A generated town race is known once the region's races.json is read.
  if (params.has('race') && !races.some((r) => r.id === params.get('race'))) await loader.getSource().catch(() => null);
  const raceDef = races.find((r) => r.id === params.get('race'));
  if (raceDef) {
    raceControls.queue(raceDef);
    return loader.startAt(raceDef.waypoints[0][0], raceDef.waypoints[0][1]);
  }
  if (Number.isFinite(lat) && Number.isFinite(lon)) return loader.startAt(lat, lon);
  let source;
  try {
    source = await loader.getSource();
  } catch (err) {
    loadFailed(err);
    return;
  }
  if (fixtureName) return loader.startAt(source.center.lat, source.center.lon);
  startMenu.show(source);
})();

/** No map (offline, data not built, server down): say so; Enter tries again. */
function loadFailed(err) {
  const why = navigator.onLine === false ? 'you are offline' : err.message;
  hud.hidden = false;
  hud.textContent = `Cannot load the map (${why}). Press Enter to try again.`;
  window.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') location.reload(); });
}
