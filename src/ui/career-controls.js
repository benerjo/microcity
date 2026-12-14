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
 * one: Enter buys it or opens its garage), race prizes and police fines, property rent,
 * car damage from impacts, medals, the money line of the HUD and the texts that
 * tell the player what a race pays or why it is locked.
 */
import { paintHex } from '../gameplay/makers.js';
import { modelOf } from '../gameplay/cars.js';
import { createExplored, EXPLORED_CONFIG } from '../gameplay/explored.js';
import { escapeReward, formatMoney, raceTier } from '../gameplay/economy.js';
import { createGarage } from './garage.js';
import { medalTargets } from '../gameplay/medals.js';
import { unlocksText } from '../gameplay/race-board.js';
import { raceAllowedCars, raceCategoryName } from '../gameplay/race-categories.js';

export const CAREER_UI = {
  /** Stop within this distance of a property marker, below this speed (m/s). */
  markerRadiusM: 10,
  markerMaxSpeed: 9,
  /** Damage is saved at most this often while driving (seconds). */
  saveEveryS: 5,
  /** The last stop ("Continue" in the start menu) is saved this often (s), and on quit. */
  stopEveryS: 10,
  /** Fast travel: a home within this distance of the crosshair or marker (m). */
  homePickM: 400,
  /** A money change shows under the minimap ("+$1,200") for this long (seconds). */
  moneyToastS: 2.5,
};

/**
 * @param {{ career: ReturnType<import('../gameplay/career.js').createCareer>,
 *   properties: import('../gameplay/properties.js').Property[], races: any[],
 *   input: ReturnType<import('../core/input.js').createInput>,
 *   flash: (text: string, s?: number, cls?: string) => void, shop: any, onCarChanged: (what: 'switch' | 'tuning') => void,
 *   region: string, damageFactor?: () => number, onHomeBought?: (p: import('../gameplay/properties.js').Property) => void }} deps
 *   region: the map ("cyprus", "fixture:<name>"): the last place driven is kept per map;
 *   shop: the shop screen shell (ui/shop-screen.js); onHomeBought: reveal around it
 */
export function createCareerControls({ career, properties, races, input, flash, shop, onCarChanged, region, damageFactor = () => 1, onHomeBought = () => {} }) {
  /** Property markers in world meters (set for each game session). */
  let markers = [];
  let projection = null;
  /** Time to the next save of the last stop (s); what it saves (set every step). */
  let stopIn = 0;
  const stop = { car: null, session: null, wanted: false };
  let lastRace = null;
  let lastResult = null;
  let dirty = false;
  let saveIn = 0;
  /** Balance at the last check (null: not driving): its changes are toasted. */
  let lastMoney = null;
  /** Chunks of this map the camera has shown (gameplay/explored.js), and the mark timer. */
  let explored = createExplored(career.exploredOf(region));
  let markIn = 0;
  const garage = createGarage({ shop, career, onCarChanged });
  const localProperties = properties.filter((p) => p.region === region);
  window.addEventListener('pagehide', () => { controls.saveStop(); career.flush(); });

  function markerAt(car) {
    if (!car || Math.abs(car.speed) > CAREER_UI.markerMaxSpeed) return null;
    for (const m of markers) {
      if (Math.hypot(m.x - car.x, m.y - car.y) <= CAREER_UI.markerRadiusM) return m;
    }
    return null;
  }

  /** A race starts from scratch, prize when it is finished. */
  function settleRace(s) {
    const a = s?.mode === 'racing' ? s.active : null;
    if (!a || !a.race) return;
    if (a.race !== lastRace) {
      lastRace = a.race;
      // A new race object at time 0: started or restarted (a resumed tour keeps its time).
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

  const controls = {
    get paused() { return shop.open; },

    /** Place the property markers for a game session. @param {{ toWorld: (lat: number, lon: number) => { x: number, y: number } }} projection */
    setProjection(p) {
      projection = p;
      stopIn = CAREER_UI.stopEveryS;
      stop.car = null;
      explored = createExplored(career.exploredOf(region));
      markers = properties.map((q) => ({ p: q, ...p.toWorld(q.lat, q.lon) }));
    },

    /**
     * Where "Continue" starts: the last stop on this map (a session that ended racing or
     * wanted: the home nearest to it), else the home bought last (the starter one).
     * @returns {{ lat: number, lon: number, heading?: number, label: string, home?: boolean } | null}
     */
    continueAt() {
      const last = career.lastPlace;
      const owned = career.properties.map((id) => properties.find((p) => p.id === id)).filter((p) => p && p.region === region);
      if (last && last.region === region && last.resume !== 'home') {
        return { lat: last.lat, lon: last.lon, heading: last.heading, label: '' };
      }
      const near = (p) => (last && last.region === region ? Math.hypot(p.lat - last.lat, (p.lon - last.lon) * Math.cos((p.lat * Math.PI) / 180)) : 0);
      const home = last && last.region === region
        ? owned.reduce((a, b) => (near(b) < near(a) ? b : a), owned[0])
        : owned[owned.length - 1];
      return home ? { lat: home.lat, lon: home.lon, label: home.name, home: true } : null;
    },

    /**
     * Save the last stop now (quit, page closed, after an arrest): where the car is and
     * which way it faces; racing or wanted, Continue will start at the nearest home.
     * @param {'here' | 'home'} [resume] force it (after an arrest: 'here', the station)
     */
    saveStop(resume = undefined) {
      const car = stop.car;
      if (!car || !projection) return;
      const g = projection.toGeo(car.x, car.y);
      const racing = stop.session?.mode === 'racing';
      career.setLastPlace(region, g.lat, g.lon, car.angle, resume || (racing || stop.wanted ? 'home' : 'here'));
    },

    /** The car the player drives: its vehicle type, look, paint, options and its own tuning. */
    vehicle() {
      const car = career.current;
      const model = modelOf(car.model);
      return { type: model.type, look: model.look, color: paintHex(model, car.paint), livery: !!car.livery, wheels: !!car.wheels,
        electric: model.maker === 'elaia', tuning: career.tuning() };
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
            ? `your garage · ${career.carsIn(p.id).length}/${p.capacity} cars`
            : `${p.town} · for sale ${formatMoney(p.price)} · ${p.capacity} cars · dealer inside once it is yours`,
        };
      });
    },

    /** Property markers in world meters ({ p, x, y }), for the landmarks. */
    get markers() { return markers; },

    /** Property markers for the minimap: { x, y, mine } (same objects every call). */
    minimapHomes() {
      for (const m of markers) m.mine = career.owns(m.p.id);
      return markers;
    },

    /**
     * Every simulation step, after the car moved.
     * @param {any} session race session @param {any} car @param {number} impact strongest impact (m/s)
     * @param {boolean} [wanted] the police want the player (Continue then starts at a home)
     */
    update(session, car, dt, impact, wanted = false) {
      if (!career.driveHintSeen) {
        flash('↑ accelerate · ← → steer · Enter at a race flag to race', 9, 'good');
        career.seeDriveHint();
      }
      settleRace(session);
      let rentProperties = 0;
      for (const p of localProperties) if (career.owns(p.id)) rentProperties++;
      career.accrueRent(dt, rentProperties);
      stop.car = car;
      stop.session = session;
      stop.wanted = wanted;
      if (car && (stopIn -= dt) <= 0) {
        stopIn = CAREER_UI.stopEveryS;
        this.saveStop();
      }
      if (car && impact > 0 && career.damage(impact, damageFactor())) {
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
      flash(why || `${m.p.name} is yours: a home for ${m.p.capacity} cars`, 3);
      if (!why) onHomeBought(m.p);
    },

    /** Busted with `stars`: pay the fine (shown on the race results when racing). */
    busted(stars, active) {
      const fine = career.busted(stars, active ? active.def : null);
      if (active?.result) { active.result.fine = fine; active.result.balance = career.money; }
      return fine;
    },

    /** A successful escape reward, capped by the wanted level. */
    escaped(stars) {
      const amount = escapeReward(stars);
      if (!amount) return 0;
      career.reward(amount);
      flash(`Escaped the police · +${formatMoney(amount)}`, 3, 'good');
      return amount;
    },

    /** '' or why a race cannot start (locked or unsuitable car). */
    canRace(def) {
      return career.canRace(def, races);
    },

    /** Prompt text at a race start marker: category, allowed cars, first prize or locked. */
    raceInfo(def) {
      const why = career.canRace(def, races);
      const cars = raceAllowedCars(def).map((car) => car.short).join(', ');
      const category = ` · ${raceCategoryName(def)} · cars: ${cars}`;
      if (why.startsWith('Locked')) return `${category} · <b>locked</b> (tier ${raceTier(def)})`;
      if (why.startsWith('Requires')) return `${category} · ${why}`;
      const bonus = career.winBonus(def, 1);
      return `${category} · win ${formatMoney(career.prizeFor(def, 1) + bonus)}`
        + (bonus ? ' (first win)' : '');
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

    /**
     * The player's home within CAREER_UI.homePickM of a place (fast travel), or null.
     * @param {number} lat @param {number} lon
     */
    homeNear(lat, lon) {
      const kx = Math.cos((lat * Math.PI) / 180);
      let best = null;
      let bestD = CAREER_UI.homePickM;
      for (const p of properties) {
        if (!career.owns(p.id)) continue;
        const d = Math.hypot((p.lon - lon) * kx, p.lat - lat) * 111320;
        if (d < bestD) { bestD = d; best = { lat: p.lat, lon: p.lon, label: p.name }; }
      }
      return best;
    },

    /** Owned properties, as start menu places ("start from there"). */
    homes() {
      return properties.filter((p) => career.owns(p.id)).map((p) => ({ label: p.name, lat: p.lat, lon: p.lon }));
    },

    /**
     * Money is not on the HUD while driving: a change shows for a moment under the
     * minimap ("+$1,200", "−$300"); the balance is shown where it can be spent (prompts,
     * garage, workshop repair, race results, start menu).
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
  return controls;
}
