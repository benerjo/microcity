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
 * Race panel (DOM, top left): race name and mode, the position as the hero ("2nd /4"),
 * the time, the split gaps to the cars ahead and behind, a progress bar (checkpoint
 * ticks, rivals as dots, the player), lap and best time, the split delta to the record.
 * Built once per race; afterwards only texts and dot positions change, and only when
 * they do.
 */
import { raceTitle } from '../gameplay/race-catalog.js';
import { formatTime } from '../gameplay/race.js';
import { playerGaps, raceShare } from '../gameplay/race-gaps.js';

const NO_GAPS = { ahead: null, behind: null };

/** @param {HTMLElement} el */
export function createRacePanel(el) {
  let built = null;
  let parts = null;
  const cache = new Map();
  const gaps = { ahead: null, behind: null };

  const div = (cls, parent = el) => {
    const d = document.createElement('div');
    d.className = cls;
    parent.append(d);
    return d;
  };
  /** Set a part's HTML only when it changed. */
  const put = (node, html) => {
    if (cache.get(node) === html) return;
    cache.set(node, html);
    node.innerHTML = html;
  };
  const left = (node, share) => {
    const v = `${(share * 100).toFixed(1)}%`;
    if (node.style.left !== v) node.style.left = v;
  };

  /** Build the panel for a race: its parts and the progress bar's ticks and dots. */
  function build(a) {
    built = a;
    cache.clear();
    el.replaceChildren();
    const name = div('name');
    name.textContent = raceTitle(a.def);
    name.title = a.name; // the streets it runs on
    // Closed roads only, as a small tag: a street race is the usual case.
    if (a.mode === 'closed') div('mode').textContent = 'Closed roads';
    const bar = document.createElement('div');
    bar.className = 'progress';
    const done = div('done', bar);
    const laps = a.race.laps;
    for (let lap = 0; lap < laps; lap++) {
      for (const g of a.checkpoints) {
        const share = (lap * a.route.length + g.dist) / (laps * a.route.length);
        if (share > 0.999) continue;
        left(div('tick', bar), share);
      }
    }
    const rivals = (a.rivals ? a.rivals.rivals : []).map((r) => div(`car ${r.car.color}`, bar));
    const you = div('car you', bar);
    parts = {
      pos: div('pos'), time: div('time'), gaps: div('gaps num'),
      bar, done, rivals, you, info: div('info'), delta: div('delta'),
    };
    el.insertBefore(bar, parts.info);
  }

  const gap = (s) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(1)}`;

  return {
    /**
     * @param {any} a the active race (race-session.js), or null to hide
     * @param {number | null} delta split delta to the record (s), or null
     */
    update(a, delta) {
      if (!a || !a.race || a.race.phase === 'finished') {
        if (!el.hidden) el.hidden = true;
        built = null;
        return;
      }
      if (built !== a || parts.rivals.length !== (a.rivals ? a.rivals.rivals.length : 0)) build(a);
      if (el.hidden) el.hidden = false;
      const race = a.race;
      const field = a.standings.length;
      put(parts.pos, field > 1 ? `${ordinal(a.position)}<span> /${field}</span>` : '');
      put(parts.time, formatTime(race.time));
      const g = field > 1 ? playerGaps(a.standings, race, a.rivals, gaps) : NO_GAPS;
      put(parts.gaps, (g.ahead !== null ? `<span class="ahead">▲ ${gap(g.ahead)}</span>` : '')
        + (g.behind !== null ? `<span class="behind">▼ ${gap(g.behind)}</span>` : ''));
      const share = raceShare(a.dist || 0, a.route, race.laps);
      left(parts.you, share);
      const w = `${(share * 100).toFixed(1)}%`;
      if (parts.done.style.width !== w) parts.done.style.width = w;
      if (a.rivals) {
        a.rivals.rivals.forEach((r, i) => {
          left(parts.rivals[i], r.race.phase === 'finished' ? 1 : raceShare(r.dist, a.route, race.laps));
        });
      }
      const info = [];
      if (race.laps > 1) info.push(`Lap ${race.lap}/${race.laps}`);
      if (a.def.tour) info.push(`${Math.floor((a.dist || 0) / 1000)} / ${Math.floor(a.route.length / 1000)} km`);
      if (a.best) info.push(`Best ${formatTime(a.best.time)}`);
      put(parts.info, info.join(' · '));
      put(parts.delta, delta === null ? ''
        : `<span class="delta ${delta < 0 ? 'ahead' : 'behind'}">${delta < 0 ? '−' : '+'}${Math.abs(delta).toFixed(1)} s</span>`);
    },
  };
}

/** 1 -> "1st", 2 -> "2nd"... */
export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `${n}${s}`;
}
