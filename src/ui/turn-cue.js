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
 * Next-turn cue (DOM, top centre while racing): a bent arrow drawn as SVG with the
 * turn's own angle, the distance to it and its kind (sharp, hairpin). Shown when the
 * next turn is close enough to matter; ringed when it is very close.
 */
import { nextTurn, turnKind } from '../gameplay/route-turns.js';

export const CUE_CONFIG = {
  /** Shown from this far before a turn (m). */
  showM: 250,
  /** Ringed (brake now) from this distance (m). */
  nearM: 60,
  /** Distances are rounded to this step (m). */
  stepM: 10,
};

/** SVG of an arrow going up, then turning by `angle` (radians, positive = right). */
export function turnArrowSvg(angle) {
  const a = Math.max(-2.9, Math.min(2.9, angle));
  const len = 11;
  const ex = Math.sin(a) * len, ey = -Math.cos(a) * len;
  // Arrow head at the end, pointing along the new heading.
  const hx = Math.sin(a), hy = -Math.cos(a), px = -hy, py = hx;
  const tip = [ex + hx * 5, ey + hy * 5];
  const l = [ex + px * 4.5, ey + py * 4.5];
  const r = [ex - px * 4.5, ey - py * 4.5];
  const f = (n) => n.toFixed(1);
  return `<svg viewBox="-16 -16 32 32" aria-hidden="true">`
    + `<path d="M 0 14 L 0 0 L ${f(ex)} ${f(ey)}" fill="none" stroke="#000" stroke-opacity="0.6" stroke-width="7" stroke-linejoin="round"/>`
    + `<path d="M 0 14 L 0 0 L ${f(ex)} ${f(ey)}" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>`
    + `<path d="M ${f(tip[0])} ${f(tip[1])} L ${f(l[0])} ${f(l[1])} L ${f(r[0])} ${f(r[1])} Z" fill="currentColor" stroke="#000" stroke-opacity="0.6"/>`
    + '</svg>';
}

/** @param {HTMLElement} el @param {typeof CUE_CONFIG} [config] */
export function createTurnCue(el, config = CUE_CONFIG) {
  let shown = '';
  return {
    /** @param {any} a the active race (race-session.js), or null */
    update(a) {
      let key = '';
      let next = null;
      if (a && a.race && a.race.phase === 'running' && a.turns?.length) {
        next = nextTurn(a.turns, a.lapDist || 0, a.route);
        if (next && next.ahead > config.showM) next = null;
        // Final lap: no turn of a lap that will not be driven.
        if (next && a.race.lap >= a.race.laps && next.turn.dist < (a.lapDist || 0) - 5) next = null;
      }
      if (next) key = `${next.turn.dist}|${Math.round(next.ahead / config.stepM)}`;
      if (key === shown) return;
      shown = key;
      el.hidden = !next;
      if (!next) return;
      const kind = turnKind(next.turn.angle);
      const [grade] = kind.split('-');
      el.className = `${grade === 'sharp' || grade === 'hairpin' ? grade : ''}${next.ahead < config.nearM ? ' near' : ''}`;
      const words = { sharp: 'Sharp', hairpin: 'Hairpin' };
      el.innerHTML = turnArrowSvg(next.turn.angle)
        + `<div><div class="dist">${Math.round(next.ahead / config.stepM) * config.stepM} m</div>`
        + `<div class="kind">${words[grade] ? `${words[grade]} ` : ''}${next.turn.angle > 0 ? 'right' : 'left'}</div></div>`;
    },
  };
}
