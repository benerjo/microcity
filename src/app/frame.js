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
 * The frame loop's two halves: the fixed simulation step (driving, races, career, road
 * under the car, streaming, pause) and the render (ground tiles, cars, effects, buildings, minimap, HUD,
 * debug text).
 */
import { lerpTransform, resetVehicle } from '../entities/vehicle-physics.js';
import { stepDriving, bustOnPoliceImpact } from '../gameplay/drive-step.js';
import { drawRaisedRoads, STYLE } from '../render/ground.js';
import { drawBuildings } from '../render/buildings.js';
import { placeRoofMarks } from '../render/landmarks-render.js';
import { drawPower, supportKey } from '../render/power-render.js';
import { drawTreeCrowns } from '../render/trees.js';
import { drawProps } from '../render/props-render.js';
import { drawFurniture, drawFallenFurniture } from '../render/furniture-render.js';
import { drawTerraceFloor, drawUmbrellas } from '../render/terraces-render.js';
import { drawBirds } from '../render/birds-render.js';
import { drawShore } from '../render/shore.js';
import { createSurfaceTracker, SURFACES } from '../world/surface.js';
import { createWaterMap, waterRecovery } from '../world/water.js';
import { boxHitsGrid } from '../world/collision.js';
import { drawVehicle } from '../render/sprites.js';
import { drawChunkGrid, drawDebugText, drawCollisionDebug, debugLines } from '../render/debug.js';
import { drawWaypointArrow } from '../render/map-render.js';
import { drawBoats } from '../render/boats-render.js';
import { cachedBoats } from '../world/boats.js';
import { createNight } from '../render/night-render.js';

const NO_CARS = [];
const WATER_RETRY_S = 2;
const WATER_FALLBACK_MAX_M = 150;

/**
 * @param {object} deps
 * @param {any} deps.state @param {{ obstacleBudgetMs: number }} deps.config @param {boolean} deps.debug
 * @param {any} deps.input @param {HTMLCanvasElement} deps.canvas @param {CanvasRenderingContext2D} deps.ctx
 * @param {{ w: number, h: number }} deps.view CSS pixel size of the canvas
 * @param {any} deps.camera @param {any} deps.effects @param {any} deps.audio @param {any} deps.settings
 * @param {any} deps.groundTiles @param {any} deps.minimap @param {HTMLElement} deps.minimapCanvas
 * @param {any} deps.raceControls @param {any} deps.careerControls @param {any} deps.careerWorld @param {any} deps.wantedHud
 * @param {any} deps.freeCamera @param {any} deps.pause @param {any} deps.loader
 * @param {ReturnType<import('../gameplay/road-info.js').createRoadInfo>} deps.roadInfo
 * @param {ReturnType<import('../ui/road-hud.js').createRoadHud>} deps.roadHud
 * @param {ReturnType<import('../ui/map-screen.js').createMapScreen>} deps.mapScreen
 * @param {ReturnType<import('../gameplay/world-map.js').createWaypoint>} deps.waypoint
 * @param {ReturnType<import('../ui/car-hud.js').createCarHud>} deps.carHud
 * @param {HTMLElement} deps.hudLayer @param {HTMLElement} deps.dim
 * @param {ReturnType<import('../ui/arrest-controls.js').createArrestControls>} deps.arrestControls
 * @param {() => any} deps.loop the loop (debug FPS)
 */
export function createFrame(deps) {
  const { state, config, debug, input, canvas, ctx, view, camera, effects, audio, settings, groundTiles,
    minimap, minimapCanvas, raceControls, careerControls, careerWorld, wantedHud, freeCamera, pause, loader, roadInfo, roadHud, mapScreen, waypoint,
    carHud, hudLayer, dim, arrestControls } = deps;
  /** Debug timings (ms, smoothed): where the frame goes. */
  /** Smoothed render costs (ms) shown by the debug overlay; `last`: the last frame's raw
   * costs (ground tiles, what lies between them and the buildings, buildings and roofs). */
  const timing = { update: 0, ground: 0, buildings: 0, hud: 0, frame: 0, last: { ground: 0, middle: 0, buildings: 0, frame: 0 } };
  const smooth = (key, ms) => { timing[key] += (ms - timing[key]) * 0.1; };
  const rect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const pose = { x: 0, y: 0, angle: 0 };
  const playerLook = { braking: false, damage: 0 };
  /** Screen y of the arrow to the next gate: under the next-turn cue (HUD em units). */
  let arrowY = 112;
  let arrowFor = '';
  let overlayShown = false;
  const night = createNight();
  /** Knocked-down power poles this frame: support key -> fall angle (reused). */
  const fallenPoles = new Map();
  /** Lamp heads in view this frame (reused). */
  /** Heads of the lit lamps in view this frame (reused objects, `lampCount` of them). */
  const lampHeads = [];
  const lampPool = [];
  /** Waypoint bearing from the car this step (world-map.js), or null. */
  let toWaypoint = null;
  /** The player's surface and its grip (world/surface.js). */
  const surface = createSurfaceTracker();
  const water = createWaterMap();
  let waterRetry = 0;
  let dryCar = null, hasDry = false;
  const lastDry = { x: 0, y: 0, angle: 0 };
  function dryBox(car, x, y, angle) {
    const hl = car.halfLength + 0.3, hw = car.halfWidth + 0.3;
    const c = Math.cos(angle), s = Math.sin(angle);
    if (water.contains(x, y, false, 0)) return false;
    for (let f = -1; f <= 1; f += 2) for (let side = -1; side <= 1; side += 2) {
      if (water.contains(x + f * hl * c - side * hw * s, y + f * hl * s + side * hw * c, false, 0)) return false;
    }
    return true;
  }
  function recoverWater() {
    const car = state.player;
    if (dryCar !== car) { dryCar = car; hasDry = false; }
    if (!water.contains(car.x, car.y, false, car.level || 0, car.levelRoad)) {
      if (!(car.level || 0) && dryBox(car, car.x, car.y, car.angle)) {
        lastDry.x = car.x; lastDry.y = car.y; lastDry.angle = car.angle; hasDry = true;
      }
      return;
    }
    if (waterRetry > 0) return;
    state.world.flushObstacles();
    const free = (x, y, angle) => {
      const hl = car.halfLength + 0.3, hw = car.halfWidth + 0.3;
      if (boxHitsGrid(state.world.obstacles, x, y, angle, hl, hw)) return false;
      if (!dryBox(car, x, y, angle)) return false;
      for (const other of state.fleet.all) {
        if (other !== car && Math.hypot(other.x - x, other.y - y) < hl + other.halfLength + 0.5) return false;
      }
      return !(state.props?.list || NO_CARS).some((p) => !(p.level || 0) && !(p.loose && p.kind.breakaway) &&
        Math.hypot(p.x - x, p.y - y) < hl + p.halfLength + 0.5);
    };
    const fallback = hasDry && Math.hypot(lastDry.x - car.x, lastDry.y - car.y) <= WATER_FALLBACK_MAX_M ? lastDry : null;
    const spot = waterRecovery(state.world.list('roads'), car.x, car.y, free, fallback);
    if (!spot) {
      raceControls.flash('In water: no safe road nearby', 2, 'warn');
      waterRetry = WATER_RETRY_S;
      return;
    }
    resetVehicle(car, spot.x, spot.y, spot.angle);
    car.level = 0;
    state.fleet.clearAround(spot.x, spot.y);
    raceControls.flash(spot === lastDry ? 'Back on dry ground' : 'Back on the road', 2);
  }
  const lists = { roads: null, areas: null };
  const surfaceLists = () => {
    lists.roads = state.world.list('roads');
    lists.areas = state.world.list('areas');
    return lists;
  };
  /** HUD name of a surface that grips less than asphalt, else ''. */
  const looseSurface = (name) => (SURFACES[name].grip < 0.9 ? name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '');

  /** Busted: the fine is paid, then the car is taken to a police station (ui/arrest-controls.js). */
  function onBusted(stars, active) {
    const fine = careerControls.busted(stars, active);
    arrestControls.start({ fine, raceLost: !!active, x: state.player.x, y: state.player.y });
    return fine;
  }

  function update(dt) {
    const u0 = performance.now();
    // Esc / P: pause (the menu's own key handler closes it while it has the focus).
    if (input.actionPressed('pause') && state.phase !== 'menu' && !careerControls.paused && !mapScreen.open && !arrestControls.active) {
      if (pause.open) pause.close(); else pause.show();
    }
    if (input.actionPressed('map') && state.player && !pause.open && !careerControls.paused && !arrestControls.active) mapScreen.show();
    if (!state.player && arrestControls.active) arrestControls.clear(); // back to the menu
    if (state.phase !== 'menu' && !pause.open && !careerControls.paused && !mapScreen.open) {
      if (debug && input.actionPressed('freeCamera')) state.freeCamera = !state.freeCamera;
      if (state.player) arrestControls.update(dt); // busted: fade, tow, release (M18)
      if (state.player) state.clock.step(dt); // the time of day runs while driving
      if (state.player && !arrestControls.frozen) {
        waterRetry = Math.max(0, waterRetry - dt);
        water.update(state.world.list('areas'), state.world.list('lines'), state.world.list('roads'));
        // Grip of what the wheels are on, before the car moves.
        surface.update(surfaceLists(), state.player, dt);
        state.player.surface = surface.factors;
        const damageBefore = careerControls.damage;
        const impact = stepDriving({ input, car: state.player, dt, races: state.races, fleet: state.fleet, life: state.life,
          props: state.props, birds: settings.scenery.birds ? state.birds : null, scenery: settings.scenery, raceControls, world: state.world, effects, audio,
          locked: arrestControls.locked, water, recoverWater, onBusted, onEscaped: (stars) => careerControls.escaped(stars) });
        if (impact > 0) state.lastImpact = impact;
        careerControls.update(state.races, state.player, dt, impact, (state.life?.wanted.stars || 0) > 0);
        if (!arrestControls.active && damageBefore < 1 && careerControls.damage >= 1) {
          bustOnPoliceImpact(state.life, state.races, raceControls, onBusted, state.fleet.playerHit, impact, damageBefore, careerControls.damage);
        }
        if (!arrestControls.locked) careerWorld.update(state.player, dt); // discovery, workshops, tow (M21)
        roadInfo.update(state.world.list('roads'), state.player, dt);
        toWaypoint = waypoint.from(state.projection, state.player);
        if (toWaypoint?.arrived) raceControls.flash(`Arrived${toWaypoint.label ? `: ${toWaypoint.label}` : ''}`, 2);
      }
      else if (!state.player) { effects.update(null, dt); audio.update(null); }
      if (input.actionPressed('traffic') && state.fleet) {
        raceControls.flash(state.fleet.toggleTraffic() ? 'Traffic on' : 'Traffic off');
      }
      if (input.actionPressed('mute')) settings.setMuted(audio.toggleMute());
      if (state.freeCamera || !state.player) freeCamera.update(dt);
      loader.updateStreaming(dt);
      state.world.flushObstacles(config.obstacleBudgetMs);
    }
    input.endStep();
    if (debug) smooth('update', performance.now() - u0);
  }

  let groundComplete = false;

  function render(alpha, frameDt) {
    const r0 = performance.now();
    // Paused: the simulation does not step, so draw the last state as it is. Interpolating
    // with the still-running loop's alpha would swing moving cars back and forth.
    if (pause.open || careerControls.paused || mapScreen.open) alpha = 1;
    const viewW = view.w;
    const viewH = view.h;
    const dpr = canvas.width / viewW;
    state.renderDpr = dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The ground tiles cover the whole view once complete: no need to fill under them
    // (a full-screen fill is a real cost on large screens).
    if (state.phase === 'menu' || !groundComplete) {
      ctx.fillStyle = state.phase === 'menu' ? '#1b1d22' : STYLE.background;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    if (state.phase === 'menu') { groundComplete = false; return; }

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
    groundComplete = groundTiles.draw(ctx, rect, camera.zoom * dpr);
    const g1 = performance.now();
    // The player's scenery options (pause menu): each part of the world's life on or off.
    const sc = settings.scenery;
    if (sc.surf) drawShore(ctx, state.world.list('lines'), rect, performance.now() / 1000);
    if (sc.boats) drawBoats(ctx, cachedBoats(state.world.list('areas'), state.world.list('lines')), rect, performance.now() / 1000);
    effects.drawSkids(ctx, rect);
    const races = state.races;
    const now = performance.now() / 1000;
    raceControls.drawWorld(ctx, races, rect, now);
    careerWorld.drawWorld(ctx, rect, now);
    const world = state.world;
    if (sc.terraces && state.props) drawTerraceFloor(ctx, state.props.list, rect);
    if (state.props) drawProps(ctx, state.props.list, alpha, rect);
    if (sc.birds && state.birds) drawBirds(ctx, state.birds.birds, alpha, rect, false);
    // Below the decks, the decks of bridges again (over what passes under), on the decks.
    for (let h = 0; h < 2; h++) {
      const high = h === 1;
      if (high) drawRaisedRoads(ctx, state.world.list('roads'), rect);
      if (state.props) drawFallenFurniture(ctx, state.props.list, rect, high);
      state.life?.draw(ctx, alpha, rect, now, high);
      state.fleet?.draw(ctx, races ? races.rivalCars : NO_CARS, alpha, rect, high);
      if (car && (car.level > 0) === high) {
        playerLook.braking = car.controls.brake > 0 && car.speed > 0.5;
        playerLook.damage = careerControls.damage;
        drawVehicle(ctx, pose, car, playerLook);
      }
    }
    if (car) raceControls.drawGridMarker(ctx, races, pose, camera.zoom);
    if (state.props?.moving.length) drawProps(ctx, state.props.moving, alpha, rect, true);
    // Lamp posts and traffic lights stand taller than the cars.
    // Street lamps lit at night only (always off when the day-night cycle is switched off).
    if (state.props) drawFurniture(ctx, state.props.list, rect, now, !!(sc.dayNight && state.clock?.lightsOn));
    effects.drawParticles(ctx);
    const b0 = performance.now();
    // Tree crowns over the cars (their shadows are in the ground tiles), under the buildings.
    drawTreeCrowns(ctx, state.world.list('points'), rect, sc.windTrees ? now : 0);
    if (sc.terraces && state.props) drawUmbrellas(ctx, state.props.list, alpha, rect);
    const buildings = state.world.list('buildings');
    const marks = placeRoofMarks(buildings, careerWorld.discovery.places, state.projection);
    state.buildingsDrawn = drawBuildings(ctx, buildings, rect, camera.x, camera.y, sc.roofDetail, sc.washing, undefined, marks);
    if (sc.powerLines) {
      fallenPoles.clear();
      if (state.props) {
        for (const p of state.props.list) {
          if (p.cls === 'power_pole' && p.loose) fallenPoles.set(supportKey(p.homeX, p.homeY), p.fallAngle ?? p.angle);
        }
      }
      // Cables over the roofs; those of a fallen pole down to its top.
      drawPower(ctx, state.world.list('lines'), rect, camera.x, camera.y, fallenPoles.size ? fallenPoles : null);
    }
    if (sc.dayNight && state.clock) {
      const clock = state.clock;
      lampHeads.length = 0;
      if (clock.lightsOn && state.props) {
        for (const p of state.props.list) {
          if (p.cls !== 'lamp' || p.loose) continue;
          if (p.x < rect.minX - 15 || p.x > rect.maxX + 15 || p.y < rect.minY - 15 || p.y > rect.maxY + 15) continue;
          const arm = p.feature.armM || 1.6;
          const head = lampPool[lampHeads.length] || (lampPool[lampHeads.length] = { x: 0, y: 0 });
          head.x = p.x + Math.cos(p.angle) * arm;
          head.y = p.y + Math.sin(p.angle) * arm;
          lampHeads.push(head);
        }
      }
      night.draw(ctx, clock.darkness, { lamps: lampHeads, cars: state.fleet ? state.fleet.all : NO_CARS,
        rect, now, lightsOn: clock.lightsOn });
    }
    if (sc.birds && state.birds) drawBirds(ctx, state.birds.birds, alpha, rect, true); // over the roofs
    const b1 = performance.now();
    if (debug) {
      drawChunkGrid(ctx, state.chunkStates, state.projection, camera.zoom);
      if (car) drawCollisionDebug(ctx, state.world.obstacles, car, camera.zoom);
    }
    ctx.restore();

    if (car) {
      if (arrowFor !== `${viewW}x${viewH}`) {
        arrowFor = `${viewW}x${viewH}`;
        const style = getComputedStyle(hudLayer);
        arrowY = (parseFloat(style.paddingTop) || 12) + 3.6 * (parseFloat(style.fontSize) || 16) + 24;
      }
      raceControls.drawScreen(ctx, races, pose, viewW, arrowY);
      if (toWaypoint && !toWaypoint.arrived && races?.mode !== 'racing') { // racing: the gate arrow leads
        drawWaypointArrow(ctx, viewW / 2 + (pose.x - camera.x) * camera.zoom, viewH / 2 + (pose.y - camera.y) * camera.zoom,
          Math.atan2(toWaypoint.y - pose.y, toWaypoint.x - pose.x), Math.hypot(toWaypoint.x - pose.x, toWaypoint.y - pose.y));
      }
      minimapCanvas.hidden = false;
      const overlay = raceControls.minimapOverlay(races);
      overlay.police = state.life.police.cars;
      overlay.homes = races?.mode === 'free' ? careerControls.minimapHomes() : null;
      overlay.stations = races?.mode === 'free' ? arrestControls.stations() : null;
      overlay.waypoint = toWaypoint && !toWaypoint.arrived ? toWaypoint : null;
      minimap.draw(state.world, pose.x, pose.y, pose.angle, now, overlay);
    }
    raceControls.updateHud(races, car, now);
    // Money: a toast when it changes; the balance itself only where it can be spent.
    careerControls.updateHud(!!car);
    if (car && !state.freeCamera) careerControls.markSeen(rect, frameDt); // explored places (map screen)
    // Pause, garage, results: dim the scene, hide the prompts.
    const overlay = pause.open || careerControls.paused || raceControls.resultsOpen;
    if (overlay !== overlayShown) {
      overlayShown = overlay;
      dim.hidden = !overlay;
      document.body.classList.toggle('overlay', overlay);
    }
    if (state.life) wantedHud.update(state.life.wanted, now);
    const h1 = performance.now();

    const kmh = car ? Math.round(Math.abs(car.speed) * 3.6) : -1;
    carHud.update(kmh, car ? careerControls.damage : 0);
    const racing = races?.mode === 'racing';
    const closedRace = racing && races.active?.mode === 'closed';
    roadHud.update(car ? roadInfo.info : null, kmh, car ? looseSurface(surface.factors.name) : '', closedRace, racing);

    if (debug) {
      smooth('ground', g1 - g0);
      smooth('buildings', b1 - b0);
      smooth('hud', h1 - b1);
      smooth('frame', h1 - r0);
      const last = timing.last;
      last.ground = g1 - g0;
      last.middle = b0 - g1;
      last.buildings = b1 - b0;
      last.frame = h1 - r0;
      drawDebugText(ctx, debugLines({ state, camera, loop: deps.loop(), groundTiles, timing, car }));
    }
  }

  /** Hide the in-game HUD (back to the start menu: render stops before the HUD). */
  function hideHud() {
    raceControls.updateHud(null, null, performance.now() / 1000);
    careerControls.updateHud(false);
    carHud.update(-1, 0);
    roadHud.update(null, 0);
    dim.hidden = true;
    overlayShown = false;
    document.body.classList.remove('overlay');
    wantedHud.update({ stars: 0, unseen: 0 }, 0);
  }

  return { update, render, hideHud, timing, surface };
}
