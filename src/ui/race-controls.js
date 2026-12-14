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
 * Glue between the race session and the player: race keys (Enter at a start marker,
 * R restart, Backspace leave), race events turned into HUD messages, and the race
 * drawing calls of a frame (world layer, direction arrow, minimap overlay, HUD).
 * Tours: Enter at the marker continues the saved run (R there starts a new one); in the
 * race R puts the car back at the last checkpoint, and after being busted Enter
 * continues from the last save.
 */
import { drawMarkers, drawRaceWorld, drawDirectionArrow, drawGridPlayerMarker } from '../render/race-render.js';
import { SESSION_CONFIG } from '../gameplay/race-session.js';

/**
 * @param {{ input: ReturnType<import('../core/input.js').createInput>,
 *   hud: ReturnType<import('./race-hud.js').createRaceHud>,
 *   canEnter?: (def: any) => string, onFinish?: ((active: any) => void) | null,
 *   onMenu?: (() => void) | null, toast?: (text: string, seconds?: number, cls?: string) => void }} deps
 *   canEnter: '' or why the race cannot start now; onFinish: the player finished (or did
 *   not); onMenu: "Next race" on the results card; toast: small notices (ui/toasts.js)
 */
export function createRaceControls({ input, hud, canEnter = () => '', onFinish = null, onMenu = null, toast = null }) {
  /** Race to enter as soon as there is a session and a car (?race=). */
  let pending = null;
  const overlay = { route: null, gate: null, markers: null, cars: null, police: null };
  /** A results card button clicked ('again' | 'leave' | 'menu'), done at the next step. */
  let clicked = '';
  hud.setActionHandler((name) => { clicked = name; });

  /** The race being driven (not finished), or null. */
  const running = (s) => (s?.active?.race && s.active.race.phase !== 'finished' ? s.active : null);

  async function enter(session, def, opts) {
    const err = await session.enter(def, opts);
    if (err && err !== 'cancelled') {
      console.warn(`Race ${def.id}: ${err}`);
      hud.flash(err, 4, 'error');
    }
  }

  function onEvent(ev, s) {
    const race = s.active.race;
    if (ev === 'go') hud.flash('GO!', 0.8, 'go');
    else if (ev === 'missed') hud.flash('Missed checkpoint — go back', 2, 'warn');
    else if (ev === 'off-course') { hud.flash('Off course — return to the route', 2, 'warn'); return; }
    else if (ev === 'dnf') hud.flash('Did not finish', 2.5, 'warn');
    if (ev === 'finish' || ev === 'dnf') onFinish?.(s.active);
    if (ev === 'go' || ev === 'missed' || ev === 'dnf') return;
    const d = s.lastDelta();
    if (d !== null) hud.showDelta(d);
    if (ev === 'lap') hud.flash(race.lap === race.laps ? 'Final lap' : `Lap ${race.lap}/${race.laps}`, 1.5);
  }

  return {
    /** Enter this race once the car is on the map. */
    queue(def) {
      pending = def;
    },

    /**
     * Race keys and the race step: call after the car moved this step.
     * @param {ReturnType<import('../gameplay/race-session.js').createRaceSession> | null} s
     * @param {any} car @param {number} dt
     * @param {any[]} [others] every car on the map (rivals avoid them)
     */
    update(s, car, dt, others) {
      if (!s || !car) return;
      if (pending) {
        // A race asked for in the URL (?race=): same rules as at its marker (tier and
        // eligible car); refused, the player waits on the marker with the reason.
        const def = pending;
        pending = null;
        const why = canEnter(def);
        if (why) hud.flash(why, 3, 'warn');
        else enter(s, def);
        return;
      }
      if (input.actionPressed('recover')) {
        const where = s.recover(car);
        if (where === 'route') hud.flash(`Back on the route · +${SESSION_CONFIG.recoverPenaltyS} s`, 1.5, 'warn');
        else if (where === 'road') hud.flash('Back on the road', 1.2);
      }
      if (s.mode === 'free') {
        const go = input.actionPressed('enter');
        // R at a tour marker with a saved run: start the tour over.
        const fresh = !go && input.actionPressed('restart');
        const m = (go || fresh) && s.markerAt(car);
        if (m && fresh && !(m.def.tour && s.tourSave(m.def.id))) return;
        const why = m ? canEnter(m.def) : '';
        if (why) hud.flash(why, 2.5, 'warn');
        else if (m) enter(s, m.def, { fresh });
      } else if (s.mode === 'preparing') {
        if (input.actionPressed('leave')) s.leave();
      } else {
        const a = s.active;
        const finished = a.race.phase === 'finished';
        const act = finished ? clicked : '';
        clicked = '';
        if (act === 'leave') return s.leave();
        if (act === 'menu' && onMenu) return onMenu();
        if (act === 'again') return a.def.tour && a.result?.busted ? enter(s, a.def) : s.restart();
        if (input.actionPressed('leave')) {
          if (a.def.tour && !finished && a.race.phase === 'running') (toast || hud.flash)('Tour saved', 2);
          return s.leave();
        }
        if (a.def.tour && !finished) {
          if (input.actionPressed('restart') && s.rejoin()) hud.flash('Back at the last checkpoint', 1.5);
        } else if (a.def.tour && a.result?.busted && input.actionPressed('enter')) {
          return enter(s, a.def);
        } else if (finished && !a.result?.busted && !a.result?.dnf && onMenu && input.actionPressed('enter')) {
          return onMenu();
        } else if (input.actionPressed('restart') || (finished && input.actionPressed('enter'))) return s.restart();
        const ev = s.step(car, dt, others);
        if (ev) onEvent(ev, s);
      }
    },

    /** World layer (camera transform applied): start markers, or route and gates. */
    drawWorld(ctx, s, rect, now) {
      if (s?.mode === 'free') drawMarkers(ctx, s.markers, rect, now);
      else if (s?.active?.race) drawRaceWorld(ctx, s.active);
    },

    /** Mark the player's car on the grid during the countdown. */
    drawGridMarker(ctx, s, pose, zoom) {
      if (s?.mode === 'racing' && s.active?.race?.phase === 'countdown') drawGridPlayerMarker(ctx, pose, zoom);
    },

    /** Screen layer (CSS pixels): arrow to the next gate, centred at `y`. */
    drawScreen(ctx, s, pose, viewW, y = 112) {
      const a = running(s);
      if (!a || !pose) return;
      const g = a.checkpoints[a.race.next];
      drawDirectionArrow(ctx, viewW / 2, y, Math.atan2(g.y - pose.y, g.x - pose.x), Math.hypot(g.x - pose.x, g.y - pose.y));
    },

    /** What the minimap shows on top of the map (reused object). */
    minimapOverlay(s) {
      const a = running(s);
      overlay.route = a ? a.route : null;
      overlay.gate = a ? a.checkpoints[a.race.next] : null;
      overlay.markers = s?.mode === 'free' ? s.markers : null;
      overlay.cars = s?.mode === 'racing' ? s.rivalCars : null;
      return overlay;
    },

    /** A small notice under the minimap (e.g. "Traffic off"); the banner without toasts. */
    flash(text, seconds = 1.5, cls = '') {
      if (toast) toast(text, seconds, cls);
      else hud.flash(text, seconds);
    },

    /** The big centre banner: kept for what must not be missed (busted). */
    banner(text, seconds = 2, cls = '') {
      hud.flash(text, seconds, cls);
    },

    updateHud(s, car, now) {
      hud.update(s, car, now);
    },

    /** The results card is up. */
    get resultsOpen() {
      return hud.resultsOpen;
    },

    /** Pause menu actions while racing: restart (or, in a tour, back to the last checkpoint) and leave. */
    restart(s) {
      const a = s?.mode === 'racing' ? s.active : null;
      if (!a) return;
      if (a.def.tour) { if (s.rejoin()) hud.flash('Back at the last checkpoint', 1.5); } else s.restart();
    },
    leave(s) {
      const a = s?.mode === 'racing' ? s.active : null;
      if (!a) return;
      if (a.def.tour && a.race?.phase === 'running') (toast || hud.flash)('Tour saved', 2);
      s.leave();
    },
  };
}
