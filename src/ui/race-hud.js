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
 * Race HUD (DOM): the race panel (ui/race-panel.js), the next-turn cue
 * (ui/turn-cue.js), a centre banner (countdown, GO, missed checkpoint), a bottom prompt
 * (start a race at its marker), the race keys (bottom right, only at the start of a
 * race) and the results card with its buttons. The DOM is only touched when a text
 * changes.
 */
import { formatTime } from '../gameplay/race.js';
import { raceTitle } from '../gameplay/race-catalog.js';
import { formatMoney as money } from '../gameplay/economy.js';

/** " · you now have $X" after a prize or a fine (the career's balance), or ''. */
const balanceOf = (r) => (typeof r.balance === 'number' ? ` <small class="balance">· you now have ${money(r.balance)}</small>` : '');
import { createRacePanel, ordinal } from './race-panel.js';
import { createTurnCue } from './turn-cue.js';

export const HUD_CONFIG = {
  /** Seconds a split delta stays on the panel. */
  deltaS: 3,
  /** The race keys are shown for this long after the start (race time, s). */
  keysS: 6,
};

/**
 * @param {{ panel: HTMLElement, banner: HTMLElement, prompt: HTMLElement, results: HTMLElement,
 *   turn: HTMLElement, keys: HTMLElement }} els
 * @param {{ raceInfo?: (def: any) => string, hint?: (car: any) => string, locked?: (def: any) => boolean,
 *   keyName?: (action: string) => string }} [extra]
 *   raceInfo: HTML added to a start marker's prompt (category, eligible car, prize, locked);
 *   hint: prompt HTML when no race prompt is shown (e.g. a property marker);
 *   locked: the race cannot be started yet (its prompt does not offer Enter);
 *   keyName: label of the key bound to an action (rebindable keys)
 */
export function createRaceHud(els, { raceInfo = () => '', hint = () => '', locked = () => false, keyName = (a) => a } = {}) {
  const shown = new Map();
  const panel = createRacePanel(els.panel);
  const cue = createTurnCue(els.turn);
  let flashText = '';
  let flashClass = '';
  let flashUntil = 0;
  let delta = null;
  let deltaUntil = 0;
  /** Result buttons: the action asked for by a click (read by race-controls). */
  let onAction = (/** @type {string} */ _name) => {};
  els.results.addEventListener('mousedown', (e) => e.preventDefault()); // never takes the focus
  els.results.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button[data-act]');
    if (b) onAction(/** @type {HTMLElement} */ (b).dataset.act);
  });

  /** Set an element's HTML (hidden when empty), only if it changed. */
  function set(el, html, cls = '') {
    const key = html + '|' + cls;
    if (shown.get(el) === key) return;
    shown.set(el, key);
    el.hidden = !html;
    el.innerHTML = html;
    el.className = cls;
  }

  const button = (act, key, text, primary = false) =>
    `<button type="button" tabindex="-1"${primary ? ' class="primary"' : ''} data-act="${act}"><kbd>${escape(key)}</kbd>${text}</button>`;
  /** Busted or DNF: Enter races again (a tour continues from its save). */
  const actions = (again) => `<div class="actions">${button('again', 'Enter', again, true)}${button('leave', 'Backspace', 'Free drive')}</div>`;
  /** Finished: the next race (back to the menu) first. */
  const finishActions = () => `<div class="actions">${button('menu', 'Enter', 'Next race', true)}`
    + `${button('again', keyName('restart'), 'Race again')}${button('leave', 'Backspace', 'Free drive')}</div>`;

  return {
    /** Show a banner message for a while (e.g. "GO!", "Missed checkpoint"). */
    flash(text, seconds, cls = '', now = performance.now() / 1000) {
      flashText = text;
      flashClass = cls;
      flashUntil = now + seconds;
    },

    /** A split delta against the record (seconds, negative = faster), or null. */
    showDelta(d, now = performance.now() / 1000) {
      delta = d;
      deltaUntil = now + HUD_CONFIG.deltaS;
    },

    /** Called with 'again' or 'leave' when a result button is clicked. @param {(name: string) => void} fn */
    setActionHandler(fn) {
      onAction = fn;
    },

    /** The results card is up (the scene dims behind it). */
    get resultsOpen() {
      return !els.results.hidden;
    },

    /**
     * @param {ReturnType<import('../gameplay/race-session.js').createRaceSession> | null} session
     * @param {any} car
     * @param {number} now seconds
     */
    update(session, car, now) {
      const mode = session ? session.mode : 'free';
      const a = session?.active;
      const race = a?.race;
      const racing = mode === 'racing' && race && race.phase !== 'finished' ? a : null;

      // Banner.
      let banner = '';
      let bannerCls = '';
      if (now < flashUntil) { banner = flashText; bannerCls = flashClass; }
      else if (mode === 'preparing') banner = 'Preparing race…';
      else if (race && race.phase === 'countdown') { banner = String(Math.ceil(race.countdown)); bannerCls = 'count'; }
      set(els.banner, escape(banner), bannerCls);

      panel.update(racing, delta !== null && now < deltaUntil ? delta : null);
      cue.update(racing);

      // Results.
      if (race && race.phase === 'finished' && (a.result?.busted || a.result?.dnf)) {
        const again = a.def.tour ? 'Continue from the last save' : 'Race again';
        const fine = a.result.fine ? `<div class="money minus">Fine ${money(a.result.fine)}${balanceOf(a.result)}</div>` : '';
        const at = a.result.releasedAt ? ` · released at ${escape(a.result.releasedAt)}` : '';
        const what = a.result.dnf ? 'DID NOT FINISH</div><div>Every rival finished long ago' : `BUSTED</div><div>Race lost${at}`;
        set(els.results, `<div class="name">${escape(raceTitle(a.def))}</div><div class="busted">${what}</div>${fine}`
          + standingsTable(a) + actions(again));
      } else if (race && race.phase === 'finished' && a.result) {
        const r = a.result;
        const laps = r.lapTimes.length > 1
          ? `<div class="laps">${r.lapTimes.map((t, i) => `Lap ${i + 1}: ${formatTime(t)}`).join(' · ')}</div>` : '';
        const record = r.isBest
          ? `<div class="record">New record!${r.previous !== null ? ` (was ${formatTime(r.previous)})` : ''}</div>`
          : `<div>Best: ${formatTime(r.previous)}</div>`;
        const place = a.standings.length > 1
          ? `<div class="pos p${Math.min(4, r.position)}">${ordinal(r.position)}<small> of ${a.standings.length}</small></div>` : '';
        const prize = r.prize
          ? `<div class="money">Prize ${money(r.prize)}${r.bonus ? ` <small>(incl. first-win bonus ${money(r.bonus)})</small>` : ''}${balanceOf(r)}</div>` : '';
        const medal = medalLine(r);
        const progress = r.progress ? `<div class="progress${r.unlocked ? ' unlocked' : ''}">${escape(r.progress)}</div>` : '';
        set(els.results, `<div class="name">${escape(raceTitle(a.def))}</div>${place}<div class="time">${formatTime(r.time)}</div>${prize}${medal}${progress}${record}${laps}`
          + standingsTable(a) + finishActions());
      } else set(els.results, '');

      // Prompt (free driving: race and garage markers).
      let prompt = '';
      if (mode === 'free' && session && car) {
        const m = session.markerAt(car);
        if (m && locked(m.def)) {
          prompt = `<b>${escape(m.def.name || m.def.town)}</b>${raceInfo(m.def)}`;
        } else if (m && m.def.tour) prompt = tourPrompt(m.def, session.bestOf(m.def.id), session.tourSave(m.def.id), raceInfo(m.def));
        else if (m) {
          const best = session.bestOf(m.def.id);
          const kind = m.def.mode === 'closed' ? 'closed roads' : 'street race';
          prompt = `<b>${escape(m.def.town)} ${m.def.type}</b> · ${kind}${m.def.laps > 1 ? ` · ${m.def.laps} laps` : ''}`
            + `${best ? ` · best ${formatTime(best.time)}` : ''}${raceInfo(m.def)} — <b>Enter</b> to race`;
        }
        if (!prompt) prompt = hint(car);
      }
      set(els.prompt, prompt);

      // Race keys: during the countdown and the first seconds.
      let keys = '';
      if (racing && (race.phase === 'countdown' || race.time < HUD_CONFIG.keysS)) {
        const k = (name) => `<kbd>${escape(keyName(name))}</kbd>`;
        keys = a.def.tour
          ? `${k('restart')}last checkpoint ${k('recover')}back on the road ${k('leave')}leave (saved)`
          : `${k('restart')}restart ${k('recover')}back on the road ${k('leave')}leave`;
      }
      set(els.keys, keys);
    },
  };
}

/** Meters -> whole kilometers. */
const km = (m) => Math.floor(m / 1000);

/** Start marker prompt of a tour: start, or continue the saved run. */
function tourPrompt(def, best, save, info) {
  const name = `<b>${escape(def.name || def.town)}</b> · street race`;
  const rec = (best ? ` · best ${formatTime(best.time)}` : '') + info;
  if (!save) return `${name}${rec} — <b>Enter</b> to race (progress is saved)`;
  return `${name} · saved at km ${km(save.dist)}, ${formatTime(save.player.race.time)}${rec}`
    + ' — <b>Enter</b> continue · <b>R</b> start over';
}

const MEDAL_NAMES = ['', 'Gold', 'Silver', 'Bronze'];

/** The medal won (with its reward), or the time the next medal needs. */
function medalLine(r) {
  if (!r.targets) return '';
  if (r.medal) {
    const reward = r.reward ? ` · +${money(r.reward)}` : '';
    const next = r.medal > 1 ? ` · ${MEDAL_NAMES[r.medal - 1].toLowerCase()} in ${formatTime(r.targets[r.medal - 2])}` : '';
    return `<div class="medal m${r.medal}"><i></i>${MEDAL_NAMES[r.medal]} medal${reward}${next}</div>`;
  }
  return `<div class="medal"><i></i>Bronze in ${formatTime(r.targets[2])}</div>`;
}

/** Finishing order: finished cars with their time, the others still racing. */
function standingsTable(a) {
  if (a.standings.length < 2) return '';
  const rows = a.standings.map((row, i) => {
    const you = row.who === 'player';
    const rival = you ? null : a.rivals.rivals[row.who];
    const name = you ? 'You' : `<i class="dot ${rival.car.color}"></i>${escape(rival.name)}`;
    const time = row.time !== null ? formatTime(row.time) : you && a.result?.busted ? 'busted' : you && a.result?.dnf ? 'DNF' : 'racing…';
    return `<tr class="${you ? 'you' : ''}"><td>${i + 1}.</td><td>${name}</td><td>${time}</td></tr>`;
  });
  return `<table class="standings">${rows.join('')}</table>`;
}

function escape(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
