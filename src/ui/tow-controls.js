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
 * The tow (G, M21): in free driving, not wanted, the car is taken to the nearest found
 * workshop or owned home for a fee (gameplay/arrest.js towFee: base + per km, capped).
 * After an arrest, a toast offers it for a few seconds.
 */
import { towFee, ARREST_CONFIG } from '../gameplay/arrest.js';
import { formatMoney } from '../gameplay/economy.js';

/**
 * @param {{ state: any, loader: any, career: any,
 *   discovery: ReturnType<import('./discovery-controls.js').createDiscoveryControls>,
 *   toast: (text: string, s?: number, cls?: string) => void, config?: typeof ARREST_CONFIG }} deps
 */
export function createTowControls({ state, loader, career, discovery, toast, config = ARREST_CONFIG }) {
  let towing = false;

  /** Where the tow goes and its fee, or why there is none. */
  function plan() {
    const car = state.player;
    if (!car || !state.projection) return { why: 'No car' };
    if (state.races?.mode === 'racing') return { why: 'No tow during a race' };
    if (state.life?.wanted.stars) return { why: 'No tow with the police after you' };
    const s = discovery.serviceNear(car.x, car.y);
    if (!s) return { why: 'No workshop or home found yet' };
    if (s.d < 30) return { why: `You are at ${s.place.label}` };
    return { place: s.place, fee: towFee(s.d, config) };
  }

  return {
    /** Released after an arrest: say the tow is there, when it is affordable. */
    offer() {
      const p = plan();
      if (p.place && career.money >= p.fee) toast(`Press G: tow to ${p.place.label} · ${formatMoney(p.fee)}`, config.towOfferS);
    },

    /** G pressed: pay and tow the car. */
    async request() {
      if (towing) return;
      const p = plan();
      if (!p.place) { toast(p.why, 2, 'bad'); return; }
      const why = career.pay(p.fee);
      if (why) { toast(why, 2, 'bad'); return; }
      towing = true;
      try {
        const g = state.projection.toGeo(p.place.x, p.place.y);
        const fail = await loader.travel(g.lat, g.lon, { maxRoadM: 250, status: 'Towing…' });
        if (fail) {
          career.pay(-p.fee); // refunded
          toast(`No tow: ${fail}`, 3, 'bad');
        } else {
          toast(`Towed to ${p.place.label} · ${formatMoney(p.fee)}`, 3, 'good');
        }
      } finally {
        towing = false;
      }
    },
  };
}
