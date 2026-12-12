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
 * Glue between the career and the running game: property markers on the map (stop on
 * one: Enter buys it or opens its garage), entry fees and prize money of races, police
 * fines, car damage from impacts, medals, the money line of the HUD and the texts that
 * tell the player what a race pays or why it is locked.
 */
import { modelOf } from '../gameplay/cars.js';
import { createExplored, EXPLORED_CONFIG } from '../gameplay/explored.js';
import { formatMoney, raceTier } from '../gameplay/economy.js';
import { createGarage } from './garage.js';
import { medalTargets } from '../gameplay/medals.js';
import { unlocksText } from '../gameplay/race-board.js';

export const CAREER_UI = {
  /** Stop within this distance of a property marker, below this speed (m/s). */
  markerRadiusM: 10,
  markerMaxSpeed: 9,
  /** Damage is saved at most this often while driving (seconds). */
  saveEveryS: 5,
  /** The last place driven ("Continue" in the start menu) is saved after moving this far (m). */
  placeEveryM: 150,
  /** A money change shows under the minimap ("+$1,200") for this long (seconds). */
  moneyToastS: 2.5,
};

/**
 * @param {{ career: ReturnType<import('../gameplay/career.js').createCareer>,
 *   properties: import('../gameplay/properties.js').Property[], races: any[],
 *   input: ReturnType<import('../core/input.js').createInput>,
 *   flash: (text: string, s?: number, cls?: string) => void, garageEl: HTMLElement, onCarChanged: (what: 'switch' | 'tuning') => void,
 *   region: string }} deps
 *   region: the map ("cyprus", "fixture:<name>"): the last place driven is kept per map
 */
export function createCareerControls({ career, properties, races, input, flash, garageEl, onCarChanged, region }) {
  /** Property markers in world meters (set for each game session). */
  let markers = [];
  let projection = null;
  /** Where the last place was saved (world meters), or null. */
  let placeAt = null;
  let lastRace = null;
  let lastResult = null;
  let dirty = false;
  let saveIn = 0;
  /** Balance at the last check (null: not driving): its changes are toasted. */
  let lastMoney = null;
  /** Chunks of this map the camera has shown (gameplay/explored.js), and the mark timer. */
  let explored = createExplored(career.exploredOf(region));
  let markIn = 0;
  const garage = createGarage({ el: garageEl, career, onCarChanged, onClose: () => {} });
  window.addEventListener('pagehide', () => career.flush());

  function markerAt(car) {
    if (!car || Math.abs(car.speed) > CAREER_UI.markerMaxSpeed) return null;
    for (const m of markers) {
      if (Math.hypot(m.x - car.x, m.y - car.y) <= CAREER_UI.markerRadiusM) return m;
    }
    return null;
  }

  /** Entry fee when a race starts from scratch, prize when it is finished. */
  function settleRace(s) {
    const a = s?.mode === 'racing' ? s.active : null;
    if (!a || !a.race) return;
    if (a.race !== lastRace) {
      lastRace = a.race;
      // A new race object at time 0: started or restarted (a resumed tour keeps its time).
      if (a.race.time === 0) {
        career.payEntry(a.def); // the money toast shows the fee paid
      }
      career.setTargets(a.def.id, medalTargets(a.def, a.route, a.race.laps));
    }
    if (a.result && a.result !== lastResult) {
      lastResult = a.result;
      if (!a.result.busted && !a.result.dnf) {
        const position = a.result.position || 1;
        const tierBefore = career.openTier(races);
        a.result.bonus = career.winBonus(a.def, position);
        a.result.prize = career.finishRace(a.def, position);
        Object.assign(a.result, career.awardMedal(a.def, a.result.time));
        a.result.targets = career.targetsOf(a.def.id);
        const tier = career.openTier(races);
        a.result.progress = tier > tierBefore ? `Tier ${tier} unlocked!` : unlocksText(a.def, races, { bestPositions: career.bestPositions });
        a.result.unlocked = tier > tierBefore;
      }
      // The new balance, on the results card (what the money can buy now).
      a.result.balance = career.money;
    }
  }

  return {
    get paused() { return garage.open; },

    /** Place the property markers for a game session. @param {{ toWorld: (lat: number, lon: number) => { x: number, y: number } }} projection */
    setProjection(p) {
      projection = p;
      placeAt = null;
      explored = createExplored(career.exploredOf(region));
      markers = properties.map((q) => ({ p: q, ...p.toWorld(q.lat, q.lon) }));
    },

    /**
     * Where "Continue" starts: the last place driven on this map, else the garage bought
     * last (the starter one on a new career).
     * @returns {{ lat: number, lon: number, label: string } | null}
     */
    continueAt() {
      const last = career.lastPlace;
      if (last && last.region === region) return { lat: last.lat, lon: last.lon, label: 'where you left off' };
      const owned = career.properties.map((id) => properties.find((p) => p.id === id)).filter(Boolean);
      const home = owned[owned.length - 1];
      return home ? { lat: home.lat, lon: home.lon, label: home.name } : null;
    },

    /** The car the player drives: its vehicle type, its look and its own tuning. */
    vehicle() {
      const model = modelOf(career.current.model);
      return { type: model.type, look: model.look, tuning: career.tuning() };
    },

    /** Damage of the car being driven, 0..1 (drawn on the car). */
    get damage() { return career.current.damage; },

    /** The places explored on this map (the map screen's fog and travel). */
    get explored() { return explored; },

    /**
     * Mark what the camera shows as explored (render step, a few times a second); saved
     * with the career's next save.
     * @param {{ minX: number, minY: number, maxX: number, maxY: number }} rect visible world rect
     * @param {number} dt seconds
     */
    markSeen(rect, dt) {
      if (!projection || (markIn -= dt) > 0) return;
      markIn = EXPLORED_CONFIG.markEveryS;
      const m = EXPLORED_CONFIG.marginM;
      const nw = projection.toGeo(rect.minX - m, rect.minY - m);
      const se = projection.toGeo(rect.maxX + m, rect.maxY + m);
      if (explored.markRect(se.lat, nw.lon, nw.lat, se.lon)) career.setExplored(region, explored.take());
    },

    /** Garages as points of interest of the map screen. */
    mapPois() {
      return markers.map((m) => {
        const p = m.p;
        const mine = career.owns(p.id);
        return {
          kind: 'garage', mine, x: m.x, y: m.y, label: p.name,
          detail: mine
            ? `your garage · ${career.carsIn(p.id).length}/${p.capacity} cars · dealer, repairs, upgrades`
            : `${p.town} · for sale ${formatMoney(p.price)} · ${p.capacity} cars · dealer inside once it is yours`,
        };
      });
    },

    /** Property markers for the minimap: { x, y, mine } (same objects every call). */
    minimapHomes() {
      for (const m of markers) m.mine = career.owns(m.p.id);
      return markers;
    },

    /**
     * Every simulation step, after the car moved.
     * @param {any} session race session @param {any} car @param {number} impact strongest impact (m/s)
     */
    update(session, car, dt, impact) {
      settleRace(session);
      if (car && projection && (!placeAt || Math.hypot(car.x - placeAt.x, car.y - placeAt.y) > CAREER_UI.placeEveryM)) {
        placeAt = { x: car.x, y: car.y };
        const g = projection.toGeo(car.x, car.y);
        career.setLastPlace(region, g.lat, g.lon);
      }
      if (car && impact > 0 && career.damage(impact)) {
        onCarChanged('tuning');
        dirty = true;
      }
      if (dirty && (saveIn -= dt) <= 0) {
        career.flush();
        dirty = false;
        saveIn = CAREER_UI.saveEveryS;
      }
      if (session && session.mode !== 'free') return;
      const m = input.actionPressed('enter') && markerAt(car);
      if (!m) return;
      if (career.owns(m.p.id)) {
        car.vx = car.vy = car.speed = 0;
        garage.show(m.p);
        return;
      }
      const why = career.buyProperty(m.p.id);
      flash(why || `${m.p.name} is yours: a garage for ${m.p.capacity} cars`, 3);
    },

    /** Busted with `stars`: pay the fine (shown on the race results when racing). */
    busted(stars, active) {
      const fine = career.busted(stars, active ? active.def : null);
      if (active?.result) { active.result.fine = fine; active.result.balance = career.money; }
      return fine;
    },

    /** '' or why a race cannot start (locked, fee). */
    canRace(def) {
      return career.canRace(def, races);
    },

    /** Prompt text at a race start marker: entry fee, first prize or locked. */
    raceInfo(def) {
      const why = career.canRace(def, races);
      if (why.startsWith('Locked')) return ` · <b>locked</b> (tier ${raceTier(def)})`;
      const fee = career.feeFor(def);
      const bonus = career.winBonus(def, 1);
      return `${fee ? ` · fee ${formatMoney(fee)}` : ''} · win ${formatMoney(career.prizeFor(def, 1) + bonus)}`
        + (bonus ? ' (first win)' : '')
        + (fee ? ` <span class="${career.money < fee ? 'cash short' : 'cash'}">you have ${formatMoney(career.money)}</span>` : '');
    },

    /** One line for the start menu's race list. */
    menuInfo(def) {
      if (raceTier(def) > career.openTier(races)) return `tier ${raceTier(def)}, locked`;
      return `win ${formatMoney(career.prizeFor(def, 1))}`;
    },

    /** Prompt at a property marker (money shown here: the player may spend it). */
    hint(car) {
      const m = markerAt(car);
      if (!m) return '';
      const p = m.p;
      if (career.owns(p.id)) {
        return `<b>${p.name}</b> · your garage (${career.carsIn(p.id).length}/${p.capacity} cars) — <b>Enter</b> to open`;
      }
      const short = career.money < p.price;
      return `<b>${p.name}</b> · ${p.town} · garage for ${p.capacity} cars · ${formatMoney(p.price)}`
        + ` <span class="${short ? 'cash short' : 'cash'}">you have ${formatMoney(career.money)}</span>`
        + (short ? '' : ' — <b>Enter</b> to buy');
    },

    /** Owned properties, as start menu places ("start from there"). */
    homes() {
      return properties.filter((p) => career.owns(p.id)).map((p) => ({ label: p.name, lat: p.lat, lon: p.lon }));
    },

    /** Property markers (camera transform applied). */
    drawWorld(ctx, rect) {
      const R = 6;
      for (const m of markers) {
        if (m.x + R < rect.minX || m.x - R > rect.maxX || m.y + R < rect.minY || m.y - R > rect.maxY) continue;
        const mine = career.owns(m.p.id);
        ctx.fillStyle = mine ? 'rgba(80, 200, 120, 0.25)' : 'rgba(70, 150, 255, 0.25)';
        ctx.strokeStyle = mine ? '#50c878' : '#4696ff';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(m.x, m.y, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // House: walls and roof.
        ctx.fillStyle = mine ? '#50c878' : '#4696ff';
        ctx.fillRect(m.x - 1.6, m.y - 0.6, 3.2, 2.4);
        ctx.beginPath();
        ctx.moveTo(m.x - 2.2, m.y - 0.5);
        ctx.lineTo(m.x, m.y - 2.6);
        ctx.lineTo(m.x + 2.2, m.y - 0.5);
        ctx.closePath();
        ctx.fill();
      }
    },

    /**
     * Money is not on the HUD while driving: a change shows for a moment under the
     * minimap ("+$1,200", "−$300"); the balance is shown where it can be spent (prompts,
     * garage, pause repair, race results, start menu).
     * @param {boolean} visible a car is driven (else no toast for what changed meanwhile)
     */
    updateHud(visible) {
      const money = career.money;
      if (!visible || lastMoney === null) { lastMoney = visible ? money : null; return; }
      if (money === lastMoney) return;
      const delta = money - lastMoney;
      lastMoney = money;
      flash(`${delta > 0 ? '+' : '−'}${formatMoney(Math.abs(delta))}`, CAREER_UI.moneyToastS, delta > 0 ? 'good' : 'bad');
    },
  };
}
