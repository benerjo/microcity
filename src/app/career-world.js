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
 * The discovery career's parts in the running game (M21), wired together: discovery
 * (ui/discovery-controls.js), workshops, dealers (M22), the tow, and the landmarks drawn
 * on the ground.
 */
import { createDiscoveryControls } from '../ui/discovery-controls.js';
import { createWorkshopControls } from '../ui/workshop-controls.js';
import { createTowControls } from '../ui/tow-controls.js';
import { createDealerControls } from '../ui/dealer-controls.js';
import { drawLandmarks } from '../render/landmarks-render.js';

/**
 * @param {{ state: any, career: any, careerControls: any, input: any, loader: any,
 *   races: any[], properties: any[], region: string, raceTitle: (def: any) => string,
 *   flash: (text: string, s?: number, cls?: string) => void, shop: any,
 *   onCarChanged: (what: 'switch' | 'tuning') => void }} deps
 */
export function createCareerWorld({ state, career, careerControls, input, loader, races, properties, region, raceTitle, flash, shop, onCarChanged }) {
  const discovery = createDiscoveryControls({ career, careerControls, region, races, properties, raceTitle, flash });
  const workshops = createWorkshopControls({ shop, career, discovery, input, onCarChanged });
  const dealers = createDealerControls({ shop, career, discovery, input, properties });
  const tow = createTowControls({ state, loader, career, discovery, toast: flash });
  const owns = (id) => career.owns(id);

  return {
    discovery,
    tow,
    /** A new game session (loader.startAt): the places of the map. */
    newSession(projection, source) {
      discovery.setSession(projection, source);
      workshops.newSession();
      dealers.newSession(Date.now() / 1000); // the used lots' stock changes every session
    },
    /** Every simulation step while a car is driven (not paused). */
    update(car, dt) {
      if (input.actionPressed('tow')) tow.request();
      if (state.races?.mode && state.races.mode !== 'free') return;
      discovery.update(car, dt);
      workshops.update(car);
      dealers.update(car);
    },
    /** The prompt on a forecourt, or ''. */
    hint: (car) => workshops.hint(car) || dealers.hint(car),
    /** The landmarks (camera transform applied). */
    drawWorld(ctx, rect, t) {
      drawLandmarks(ctx, discovery.places, owns, rect, t);
    },
  };
}
