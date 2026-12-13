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
 * Debug mode (`?debug=1`): the live game exposed as `window.__game` for automated checks
 * from the browser (tests, playtests, tools/render-bench.html, tools/heap_sample.py).
 */
import { raceLog, formatRaceLog } from '../gameplay/race-log.js';

/**
 * @param {Record<string, any>} d the game's parts (main.js)
 */
export function exposeDebug(d) {
  const { state, frame, loader } = d;
  window.__game = {
    state,
    renderScale: d.renderScale,
    camera: d.camera,
    loop: d.loop,
    input: d.input,
    groundTiles: d.groundTiles,
    effects: d.effects,
    minimap: d.minimap,
    audio: d.audio,
    config: d.config,
    timing: frame.timing,
    surface: frame.surface,
    get world() { return state.world; },
    get player() { return state.player; },
    get races() { return state.races; },
    get life() { return state.life; },
    /** Times and gaps of the race in progress (or just finished). */
    raceLog: () => (state.races?.active?.race ? formatRaceLog(raceLog(state.races.active)) : ''),
    records: d.records,
    career: d.career,
    careerControls: d.careerControls,
    settings: d.settings,
    pause: d.pause,
    mapScreen: d.mapScreen,
    waypoint: d.waypoint,
    startAt: loader.startAt,
    stop: loader.stop,
  };
}
