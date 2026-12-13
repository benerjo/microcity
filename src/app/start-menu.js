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
 * The start menu's content (ui/menu.js shows it): the race board with the career's
 * medals, fees and prizes, the featured and focused race, the career line, the places.
 */
import { raceTitle, raceKind } from '../gameplay/race-catalog.js';
import { raceCard, featuredRace, firstFocus, nextRace, tourShape } from '../gameplay/race-board.js';
import { starterProperties, propertyOf } from '../gameplay/properties.js';
import { modelOf } from '../gameplay/cars.js';
import { formatMoney, entryFee } from '../gameplay/economy.js';

/**
 * @param {{ races: any[], records: any, career: any, careerControls: any, mapKey: string,
 *   loader: any, menu: () => any }} deps menu: the start menu (created after this)
 */
export function createStartMenuFlow({ races, records, career, careerControls, mapKey, loader, menu }) {
  /** Bounds of the region, for the address search (set once region.json is read). */
  let regionBounds = null;
  /** The race left with "Next race" (the menu focuses the one after it). */
  let lastRaced = null;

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
  function show(source, note) {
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
    menu().show({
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

  return {
    show,
    routeOf,
    bounds: () => regionBounds,
    /** @param {any} def the race just left (null: none) */
    setLastRaced(def) { lastRaced = def; },
  };
}
