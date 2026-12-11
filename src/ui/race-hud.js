/**
 * Race HUD (DOM): the race panel (name, time, lap, checkpoint, split delta), a center
 * banner (countdown, GO, missed checkpoint), a bottom prompt (start a race, keys) and the
 * results panel. The DOM is only touched when a text changes.
 */
import { formatTime, totalCheckpoints } from '../gameplay/race.js';
import { formatMoney as money } from '../gameplay/economy.js';

export const HUD_CONFIG = {
  /** Seconds a split delta stays on the panel. */
  deltaS: 3,
};

/**
 * @param {{ panel: HTMLElement, banner: HTMLElement, prompt: HTMLElement, results: HTMLElement }} els
 * @param {{ raceInfo?: (def: any) => string, hint?: (car: any) => string, locked?: (def: any) => boolean }} [extra]
 *   raceInfo: HTML added to a start marker's prompt (entry fee, prize, locked);
 *   hint: prompt HTML when no race prompt is shown (e.g. a property marker);
 *   locked: the race cannot be started yet (its prompt does not offer Enter)
 */
export function createRaceHud(els, { raceInfo = () => '', hint = () => '', locked = () => false } = {}) {
  const shown = new Map();
  let flashText = '';
  let flashClass = '';
  let flashUntil = 0;
  let delta = null;
  let deltaUntil = 0;

  /** Set an element's HTML (hidden when empty), only if it changed. */
  function set(el, html, cls = '') {
    const key = html + '|' + cls;
    if (shown.get(el) === key) return;
    shown.set(el, key);
    el.hidden = !html;
    el.innerHTML = html;
    el.className = cls;
  }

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

    /**
     * @param {ReturnType<import('../gameplay/race-session.js').createRaceSession> | null} session
     * @param {any} car
     * @param {number} now seconds
     */
    update(session, car, now) {
      const mode = session ? session.mode : 'free';
      const a = session?.active;
      const race = a?.race;

      // Banner.
      let banner = '';
      let bannerCls = '';
      if (now < flashUntil) { banner = flashText; bannerCls = flashClass; }
      else if (mode === 'preparing') banner = 'Preparing race…';
      else if (race && race.phase === 'countdown') { banner = String(Math.ceil(race.countdown)); bannerCls = 'count'; }
      set(els.banner, escape(banner), bannerCls);

      // Panel.
      if (race && race.phase !== 'finished' && mode === 'racing') {
        const done = race.splits.length;
        const field = a.standings.length;
        const lines = [
          `<div class="name">${escape(a.name)}</div>`,
          `<div class="mode">${a.mode === 'closed' ? 'Closed roads' : 'Street race'}</div>`,
          field > 1 ? `<div class="pos">${ordinal(a.position)}<span>/${field}</span></div>` : '',
          `<div class="time">${formatTime(race.time)}</div>`,
          race.laps > 1 ? `<div>Lap ${race.lap}/${race.laps}</div>` : '',
          a.def.tour
            ? `<div>${km(race.next > 0 ? a.checkpoints[race.next - 1].dist : 0)} / ${km(a.route.length)} km</div>`
            : `<div>Checkpoint ${Math.min(done + 1, totalCheckpoints(race))}/${totalCheckpoints(race)}</div>`,
          a.best ? `<div class="best">Best ${formatTime(a.best.time)}</div>` : '',
        ];
        if (delta !== null && now < deltaUntil) {
          const sign = delta < 0 ? '−' : '+';
          lines.push(`<div class="delta ${delta < 0 ? 'ahead' : 'behind'}">${sign}${Math.abs(delta).toFixed(1)} s</div>`);
        }
        set(els.panel, lines.join(''));
      } else set(els.panel, '');

      // Results.
      if (race && race.phase === 'finished' && (a.result?.busted || a.result?.dnf)) {
        const again = a.def.tour ? 'Enter: continue from the last checkpoint saved' : 'Enter: race again';
        const fine = a.result.fine ? `<div class="money minus">Fine ${money(a.result.fine)}</div>` : '';
        const what = a.result.dnf ? 'DID NOT FINISH</div><div>Every rival finished long ago' : 'BUSTED</div><div>Race lost';
        set(els.results, `<div class="name">${escape(a.name)}</div><div class="busted">${what}</div>${fine}`
          + standingsTable(a) + `<div class="keys">${again} · Backspace: free drive</div>`);
      } else if (race && race.phase === 'finished' && a.result) {
        const r = a.result;
        const laps = r.lapTimes.length > 1
          ? `<div class="laps">${r.lapTimes.map((t, i) => `Lap ${i + 1}: ${formatTime(t)}`).join(' · ')}</div>` : '';
        const record = r.isBest
          ? `<div class="record">New record!${r.previous !== null ? ` (was ${formatTime(r.previous)})` : ''}</div>`
          : `<div>Best: ${formatTime(r.previous)}</div>`;
        const place = a.standings.length > 1 ? `<div class="pos">${ordinal(r.position)} place</div>` : '';
        const prize = r.prize ? `<div class="money">Prize ${money(r.prize)}</div>` : '';
        set(els.results, `<div class="name">${escape(a.name)}</div>${place}<div class="time">${formatTime(r.time)}</div>${prize}${record}${laps}`
          + standingsTable(a) + '<div class="keys">Enter: race again · Backspace: free drive</div>');
      } else set(els.results, '');

      // Prompt.
      let prompt = '';
      if (mode === 'free' && session && car) {
        const m = session.markerAt(car);
        if (m && locked(m.def)) {
          prompt = `<b>${escape(m.def.name || m.def.town)}</b>${raceInfo(m.def)}`;
        } else if (m && m.def.tour) prompt = tourPrompt(m.def, session.bestOf(m.def.id), session.tourSave(m.def.id), raceInfo(m.def));
        else if (m) {
          const best = session.bestOf(m.def.id);
          const mode = m.def.mode === 'closed' ? 'closed roads' : 'street race';
          prompt = `<b>${escape(m.def.town)} ${m.def.type}</b> · ${mode}${m.def.laps > 1 ? ` · ${m.def.laps} laps` : ''}`
            + `${best ? ` · best ${formatTime(best.time)}` : ''}${raceInfo(m.def)} — <b>Enter</b> to race`;
        }
        if (!prompt) prompt = hint(car);
      } else if (mode === 'racing' && race && race.phase !== 'finished') {
        prompt = a.def.tour
          ? '<b>R</b> back to the last checkpoint · <b>Backspace</b> leave (progress saved)'
          : '<b>R</b> restart · <b>Backspace</b> leave race';
      }
      set(els.prompt, prompt);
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

/** 1 -> "1st", 2 -> "2nd"... */
export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `${n}${s}`;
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
