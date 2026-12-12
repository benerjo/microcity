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
import { createGeocoder } from './ui/nominatim.js';
import { createMenu } from './ui/menu.js';
import { createRaceHud } from './ui/race-hud.js';
import { racesFor, raceTitle, raceKind } from './gameplay/race-catalog.js';
import { raceCard, featuredRace, firstFocus, nextRace, tourShape } from './gameplay/race-board.js';
import { createRecords } from './gameplay/records.js';
import { createTourSaves } from './gameplay/tour-save.js';
import { createRaceControls } from './ui/race-controls.js';
import { raceLog, formatRaceLog } from './gameplay/race-log.js';
import { createFreeCamera } from './ui/free-camera.js';
import { createCareer } from './gameplay/career.js';
import { propertiesFor, starterProperties, propertyOf } from './gameplay/properties.js';
import { modelOf, CARS_CONFIG } from './gameplay/cars.js';
import { formatMoney, entryFee } from './gameplay/economy.js';
import { createCareerControls } from './ui/career-controls.js';
import { createSettings, SCENERY_OPTIONS } from './ui/settings.js';
import { createToasts } from './ui/toasts.js';
import { createArrestControls } from './ui/arrest-controls.js';
import { travelRefusal } from './gameplay/explored.js';
import { createPauseMenu } from './ui/pause-menu.js';
import { createLoader } from './app/loader.js';
import { createFrame } from './app/frame.js';
import { createMapScreen } from './ui/map-screen.js';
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
};

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixtureName = params.get('fixture');
const regionName = params.get('region') || CONFIG.region;
const mapKey = fixtureName ? `fixture:${fixtureName}` : regionName;
/** Races of this map: catalog entries of the region, or of the fixture. */
const races = racesFor(mapKey);
const records = createRecords();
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
const careerControls = createCareerControls({
  career,
  properties: propertiesFor(mapKey),
  races,
  input,
  flash: (text, s, cls) => raceControls.flash(text, s, cls),
  garageEl: document.getElementById('garage'),
  onCarChanged: (what) => loader.replaceCar(what),
  region: mapKey,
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
    hint: (car) => careerControls.hint(car),
    locked: (def) => careerControls.canRace(def).startsWith('Locked'),
  }),
  // Debug: rival tuning numbers in the console (gameplay/race-log.js).
  onFinish: debug ? (a) => console.info(formatRaceLog(raceLog(a))) : null,
  // "Next race" on the results card: back to the menu, the next race focused.
  onMenu() {
    lastRaced = state.races?.active?.def || null;
    loader.stop();
    frame.hideHud();
  },
});
/** The race left with "Next race" (the menu focuses the one after it). */
let lastRaced = null;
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
  config: CONFIG,
  map: { fixtureName, regionName, trafficOn: params.get('traffic') !== '0', races, records,
    tourSaves: createTourSaves(), vehicleParam: VEHICLE_TUNING[params.get('vehicle')] ? params.get('vehicle') : '' },
  careerControls,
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
    showMenu,
    loadFailed,
    viewH: () => view.h,
  },
});

/** Bounds of the region, for the address search (set once region.json is read). */
let regionBounds = null;
/** Start the game at a place (the URL keeps it: a reload starts there again). */
function startAtPlace(place) {
  const url = new URL(location.href);
  url.searchParams.set('lat', place.lat.toFixed(6));
  url.searchParams.set('lon', place.lon.toFixed(6));
  history.replaceState(null, '', url);
  loader.startAt(place.lat, place.lon);
}
const menu = createMenu({
  el: document.getElementById('menu'),
  geocoder: createGeocoder({ bounds: () => regionBounds }),
  onPick: startAtPlace,
  /** A race from the menu: the game starts on its start marker and enters it. */
  onStart(def) {
    raceControls.queue(def);
    startAtPlace({ lat: def.waypoints[0][0], lon: def.waypoints[0][1], label: raceTitle(def) });
  },
  routeOf,
  onOptions: () => pause.showSettings(() => document.getElementById('options')?.focus()),
  onNewCareer() {
    career.reset();
    loader.getSource().then((source) => { if (state.phase === 'menu') showMenu(source); });
  },
});

const pause = createPauseMenu({
  el: document.getElementById('pause'),
  settings,
  audio,
  onQuit() {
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

  race: {
    /** 'race', 'tour' or '' (not racing): which race actions the menu offers. */
    kind: () => (state.races?.mode === 'racing' && state.races.active?.race?.phase !== 'finished'
      ? (state.races.active.def.tour ? 'tour' : 'race') : ''),
    restart: () => raceControls.restart(state.races),
    leave: () => raceControls.leave(state.races),
  },
  roadside: {
    /** Cost of a roadside repair, or 0 (no damage, or not now). */
    cost: () => (state.player && state.races?.mode === 'free' ? career.roadsideRepairCost : 0),
    money: () => career.money,
    run() {
      const why = career.repair(CARS_CONFIG.roadsideMarkup);
      if (!why) loader.replaceCar('tuning');
      return why;
    },
  },
});

const waypoint = createWaypoint();
// Busted: taken to the nearest police station (M18).
const arrestControls = createArrestControls({ el: document.getElementById('arrest'), state, loader, careerControls, career,
  toast: (t, s, c) => toasts.show(t, s, c), dismiss: (t) => toasts.dismiss(t) });
const mapScreen = createMapScreen({
  el: document.getElementById('map-screen'),
  waypoint,
  context: () => ({ source: loader.source, projection: state.projection, player: state.player, roads: state.world.list('roads'),
    route: state.races?.mode === 'racing' ? state.races.active?.route : null }),
  pois: (projection) => [
    ...races.map((def) => ({
      kind: def.tour ? 'tour' : 'race',
      ...projection.toWorld(def.waypoints[0][0], def.waypoints[0][1]),
      label: raceTitle(def),
      detail: `${raceKind(def)} · ${careerControls.menuInfo(def)}`,
      locked: careerControls.canRace(def).startsWith('Locked'),
    })),
    ...careerControls.mapPois(),
    ...arrestControls.stations().map((st) => ({ kind: 'police', x: st.x, y: st.y, label: st.name, detail: 'Police station' })),
  ],
  // Travel to explored places (gameplay/explored.js), not while racing or wanted.
  explored: () => careerControls.explored,
  travel: {
    check: () => travelRefusal({ racing: state.races?.mode === 'racing', stars: state.life?.wanted.stars || 0 }),
    async go(lat, lon) {
      const why = await loader.travel(lat, lon);
      if (!why) toasts.show('Arrived', 2);
      return why;
    },
  },
});
// A click on the minimap opens the map screen (M from the keyboard).
minimapCanvas.addEventListener('click', () => { if (state.player && !pause.open && !careerControls.paused) mapScreen.show(); });

const freeCamera = createFreeCamera({ canvas, camera, input, active: () => state.freeCamera || !state.player });

const frame = createFrame({
  state, config: CONFIG, debug, input, canvas, ctx, view, camera, effects, audio, settings, groundTiles,
  minimap, minimapCanvas, raceControls, careerControls, wantedHud, freeCamera, pause, loader, mapScreen, waypoint,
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
  window.__game = {
    state,
    renderScale,
    camera,
    loop,
    input,
    groundTiles,
    effects,
    minimap,
    audio,
    config: CONFIG,
    timing: frame.timing,
    surface: frame.surface,
    get world() { return state.world; },
    get player() { return state.player; },
    get races() { return state.races; },
    get life() { return state.life; },
    /** Times and gaps of the race in progress (or just finished). */
    raceLog: () => (state.races?.active?.race ? formatRaceLog(raceLog(state.races.active)) : ''),
    records,
    career,
    careerControls,
    settings,
    pause,
    mapScreen,
    waypoint,
    startAt: loader.startAt,
    stop: loader.stop,
  };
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
  showMenu(source);
})();

/** No map (offline, data not built, server down): say so; Enter tries again. */
function loadFailed(err) {
  const why = navigator.onLine === false ? 'you are offline' : err.message;
  hud.hidden = false;
  hud.textContent = `Cannot load the map (${why}). Press Enter to try again.`;
  window.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') location.reload(); });
}

/** What the race board needs to know of the career (gameplay/race-board.js). */
function boardContext() {
  return {
    bestPositions: career.bestPositions,
    openTier: career.openTier(races),
    fee: (def) => career.feeFor(def),
    halfFee: (def) => career.homeTown(def) && entryFee(def) > 0,
    home: (def) => career.homeTown(def),
    medal: (def) => career.medals[def.id] || 0,
    targets: (def) => career.targetsOf(def.id),
    bonus: (def) => career.winBonus(def, 1),
    prize: (def, p) => career.prizeFor(def, p),
    best: (id) => records.get(id),
  };
}

/**
 * A race's shape for the menu: its waypoints, or (tours) its pre-computed route.
 * @returns {Promise<{ points: number[][], loop: boolean } | null>}
 */
async function routeOf(def) {
  if (!def.tour) return { points: def.waypoints, loop: def.type === 'circuit' };
  const source = await loader.getSource();
  if (!source.loadTour) return null;
  return tourShape(await source.loadTour(def.id));
}

/** Start menu: the races on the island map, Continue, free roam places, the career. */
function showMenu(source, note) {
  regionBounds = source.region?.bbox ?? null;
  const ctx = boardContext();
  const home = propertyOf(starterProperties().find((id) => propertyOf(id)?.region === mapKey) || '');
  const featured = featuredRace(races, ctx, home ? [home.lat, home.lon] : null);
  const items = races.map((def) => {
    const card = raceCard(def, races, ctx);
    const why = card.locked ? '' : careerControls.canRace(def);
    return { def, title: raceTitle(def), kind: `Tier ${card.tier} · ${raceKind(def)}`, card, featured: def === featured, why };
  });
  const garages = career.properties.length;
  const medals = Object.values(career.medals);
  const medalText = ['gold', 'silver', 'bronze']
    .map((name, i) => [medals.filter((m) => m === i + 1).length, name]).filter(([n]) => n)
    .map(([n, name]) => ` · ${n} ${name}`).join('');
  menu.show({
    source,
    races: items,
    focus: lastRaced ? nextRace(races, ctx, lastRaced) : firstFocus(races, ctx, featured),
    places: source.region?.places || [{ label: 'Start', ...source.center }],
    homes: careerControls.homes(),
    continueAt: careerControls.continueAt(),
    career: `${formatMoney(career.money)} · ${career.cars.length} car${career.cars.length > 1 ? 's' : ''}`
      + ` · ${modelOf(career.current.model).name} · ${garages} garage${garages === 1 ? '' : 's'}${medalText}`,
    note,
  });
}
