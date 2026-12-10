/**
 * The frame loop's two halves: the fixed simulation step (driving, races, career,
 * streaming, pause) and the render (ground tiles, cars, effects, buildings, minimap, HUD,
 * debug text).
 */
import { lerpTransform } from '../entities/vehicle-physics.js';
import { stepDriving } from '../gameplay/drive-step.js';
import { drawRaisedRoads, STYLE } from '../render/ground.js';
import { drawBuildings } from '../render/buildings.js';
import { drawVehicle } from '../render/sprites.js';
import { drawChunkGrid, drawDebugText, drawCollisionDebug, debugLines } from '../render/debug.js';

const NO_CARS = [];

/**
 * @param {object} deps
 * @param {any} deps.state @param {{ obstacleBudgetMs: number }} deps.config @param {boolean} deps.debug
 * @param {any} deps.input @param {HTMLCanvasElement} deps.canvas @param {CanvasRenderingContext2D} deps.ctx
 * @param {{ w: number, h: number }} deps.view CSS pixel size of the canvas
 * @param {any} deps.camera @param {any} deps.effects @param {any} deps.audio @param {any} deps.settings
 * @param {any} deps.groundTiles @param {any} deps.minimap @param {HTMLElement} deps.minimapCanvas
 * @param {any} deps.raceControls @param {any} deps.careerControls @param {any} deps.wantedHud
 * @param {any} deps.freeCamera @param {any} deps.pause @param {any} deps.loader
 * @param {HTMLElement} deps.speedo @param {() => any} deps.loop the loop (debug FPS)
 */
export function createFrame(deps) {
  const { state, config, debug, input, canvas, ctx, view, camera, effects, audio, settings, groundTiles,
    minimap, minimapCanvas, raceControls, careerControls, wantedHud, freeCamera, pause, loader, speedo } = deps;
  /** Debug timings (ms, smoothed): where the frame goes. */
  const timing = { update: 0, ground: 0, buildings: 0, hud: 0, frame: 0 };
  const smooth = (key, ms) => { timing[key] += (ms - timing[key]) * 0.1; };
  const rect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const pose = { x: 0, y: 0, angle: 0 };
  const playerLook = { braking: false, damage: 0 };
  let shownSpeed = -1;

  function update(dt) {
    const u0 = performance.now();
    // Esc / P: pause (the menu's own key handler closes it while it has the focus).
    if (input.actionPressed('pause') && state.phase !== 'menu' && !careerControls.paused) {
      if (pause.open) pause.close(); else pause.show();
    }
    if (state.phase !== 'menu' && !pause.open && !careerControls.paused) {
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
      if (input.actionPressed('mute')) settings.setMuted(audio.toggleMute());
      if (state.freeCamera || !state.player) freeCamera.update(dt);
      loader.updateStreaming(dt);
      state.world.flushObstacles(config.obstacleBudgetMs);
    }
    input.endStep();
    if (debug) smooth('update', performance.now() - u0);
  }

  function render(alpha, frameDt) {
    const r0 = performance.now();
    const viewW = view.w;
    const viewH = view.h;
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
        playerLook.braking = car.controls.brake > 0 && car.speed > 0.5;
        playerLook.damage = careerControls.damage;
        drawVehicle(ctx, pose, car, playerLook);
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
      overlay.homes = races?.mode === 'free' ? careerControls.minimapHomes() : null;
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
      drawDebugText(ctx, debugLines({ state, camera, loop: deps.loop(), groundTiles, timing, car }));
    }
  }

  /** Hide the in-game HUD (back to the start menu: render stops before the HUD). */
  function hideHud() {
    raceControls.updateHud(null, null, performance.now() / 1000);
    careerControls.updateHud(false);
    speedo.hidden = true;
    shownSpeed = -1;
    wantedHud.update({ stars: 0, unseen: 0 }, 0);
  }

  return { update, render, hideHud, timing };
}
