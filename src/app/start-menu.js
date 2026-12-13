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
 * The start screen's content (ui/menu.js shows it): where Continue goes (the last stop,
 * or the nearest home after a race or a chase) with the place and the car, the homes,
 * whether the arrival card is due, the career line.
 */
import { modelOf } from '../gameplay/cars.js';
import { formatMoney } from '../gameplay/economy.js';

/**
 * @param {{ career: any, careerControls: any, menu: () => any }} deps menu: the start
 *   screen (created after this)
 */
export function createStartMenuFlow({ career, careerControls, menu }) {
  /** "near Limassol": the closest town of the region to a place. */
  function nearTown(source, lat, lon) {
    const places = source.region?.places || [];
    const kx = Math.cos((lat * Math.PI) / 180);
    let best = null, bestD = Infinity;
    for (const p of places) {
      const d = Math.hypot((p.lon - lon) * kx, p.lat - lat);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best ? `near ${best.label}` : '';
  }

  /** The start screen. @param {any} source map source @param {string} [note] */
  function show(source, note) {
    const at = careerControls.continueAt();
    const car = modelOf(career.current.model).name;
    const place = !at ? '' : at.label || nearTown(source, at.lat, at.lon);
    const garages = career.properties.length;
    const medals = Object.values(career.medals);
    const medalText = ['gold', 'silver', 'bronze']
      .map((name, i) => [medals.filter((m) => m === i + 1).length, name]).filter(([n]) => n)
      .map(([n, name]) => ` · ${n} ${name}`).join('');
    menu().show({
      source,
      continueAt: at,
      continueText: [place, car].filter(Boolean).join(' · '),
      homes: careerControls.homes(),
      intro: !career.introSeen,
      career: `${formatMoney(career.money)} · ${career.cars.length} car${career.cars.length > 1 ? 's' : ''}`
        + ` · ${garages} home${garages === 1 ? '' : 's'}${medalText}`,
      note,
    });
  }

  return { show };
}
