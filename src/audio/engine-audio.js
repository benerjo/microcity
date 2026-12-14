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
 * Procedural car sounds with Web Audio (no audio files): engine (two detuned oscillators
 * through a low-pass, pitch from a simple gearbox model; an electric car whines instead,
 * pitch from the speed), tire screech (band-passed
 * noise, by sideways slip), crash (noise burst + low thump, by impact strength), police
 * siren (a wailing oscillator, louder when the nearest chasing police car is close).
 * The AudioContext starts on the first key press (browser autoplay rules).
 */
import { createRng } from '../core/rng.js';

export const AUDIO_CONFIG = {
  volume: 0.45,
  engine: { idleRpm: 900, redlineRpm: 6500, gears: 5, baseHz: 28, volume: 0.22 },
  /** Electric cars (Elaia, car.electric): a whine rising with the speed, no gears. */
  whine: { idleHz: 160, perMS: 21, volume: 0.07, filterHz: 4200 },
  screech: { slip: 3, fullSlip: 9, volume: 0.18, hz: 1900 },
  crash: { minImpact: 2.5, fullImpact: 14, volume: 0.9, cooldownS: 0.18 },
  /** Wail between hz ± sweepHz, sweepS per cycle; full volume within nearM. */
  siren: { hz: 950, sweepHz: 330, sweepS: 2.6, volume: 0.09, nearM: 25, farM: 220 },
  horn: { hz: 420, secondHz: 510, durationS: 0.3, volume: 0.12 },
};

/**
 * Engine RPM and gear for a forward speed, with evenly spread gears.
 * @param {number} speed m/s (sign ignored)
 * @param {number} maxSpeed m/s, top of the last gear
 * @param {typeof AUDIO_CONFIG.engine} [cfg]
 * @returns {{ rpm: number, gear: number }} gear 1..cfg.gears
 */
export function engineRpm(speed, maxSpeed, cfg = AUDIO_CONFIG.engine) {
  const v = Math.min(Math.abs(speed), maxSpeed);
  const span = maxSpeed / cfg.gears;
  const gear = Math.min(cfg.gears, Math.floor(v / span) + 1);
  // Within a gear, RPM climbs from ~55% to 100% of the redline; first gear from idle.
  const t = (v - (gear - 1) * span) / span;
  const low = gear === 1 ? cfg.idleRpm : cfg.redlineRpm * 0.55;
  return { rpm: low + (cfg.redlineRpm - low) * t, gear };
}

export function createCarAudio(config = AUDIO_CONFIG) {
  /** @type {AudioContext | null} */
  let ctx = null;
  let nodes = null;
  /** The voices are set for an electric car (switched when the car changes). */
  let electric = false;
  let muted = false;
  /** Player volume (settings), 0..1, on top of config.volume. */
  let volume = 1;
  const level = () => (muted ? 0 : config.volume * volume);
  let noise = null;
  let lastCrash = -Infinity;
  const rng = createRng(99);

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) {
      s = (Math.imul(s, 1103515245) + 12345) >>> 0;
      d[i] = (s / 4294967296) * 2 - 1;
    }
    return buf;
  }

  function build() {
    const master = ctx.createGain();
    master.gain.value = level();
    master.connect(ctx.destination);

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    filter.Q.value = 2;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.detune.value = -1200 + 8; // one octave down, slightly off: rougher
    const mix2 = ctx.createGain();
    mix2.gain.value = 0.5;
    osc1.connect(filter);
    osc2.connect(mix2).connect(filter);
    filter.connect(engineGain).connect(master);
    osc1.start();
    osc2.start();

    noise = noiseBuffer(2);
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noise;
    screechSrc.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = config.screech.hz;
    band.Q.value = 6;
    const screechGain = ctx.createGain();
    screechGain.gain.value = 0;
    screechSrc.connect(band).connect(screechGain).connect(master);
    screechSrc.start();

    const S = config.siren;
    const siren = ctx.createOscillator();
    siren.type = 'triangle';
    siren.frequency.value = S.hz;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 1 / S.sweepS;
    const sweep = ctx.createGain();
    sweep.gain.value = S.sweepHz;
    lfo.connect(sweep).connect(siren.frequency);
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0;
    siren.connect(sirenGain).connect(master);
    siren.start();
    lfo.start();

    nodes = { master, engineGain, filter, osc1, osc2, band, screechGain, sirenGain };
  }

  function crash(strength) {
    const C = config.crash;
    const k = Math.min(1, (strength - C.minImpact) / (C.fullImpact - C.minImpact));
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 900 + 2500 * k;
    const g = ctx.createGain();
    g.gain.setValueAtTime(C.volume * (0.25 + 0.75 * k), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25 + 0.35 * k);
    src.connect(low).connect(g).connect(nodes.master);
    src.start(now, rng.next() * 1.5, 0.7);
    const thump = ctx.createOscillator();
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(40, now + 0.2);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(C.volume * 0.8 * (0.3 + 0.7 * k), now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thump.connect(tg).connect(nodes.master);
    thump.start(now);
    thump.stop(now + 0.35);
  }

  return {
    get started() { return ctx !== null; },
    get muted() { return muted; },

    /** Sound a short two-tone horn, respecting the master volume and mute. */
    horn() {
      if (!ctx || !nodes) return;
      const { hz, secondHz, durationS, volume: gain } = config.horn;
      const now = ctx.currentTime;
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.001, now);
      envelope.gain.linearRampToValueAtTime(gain, now + 0.025);
      envelope.gain.setValueAtTime(gain, now + durationS - 0.04);
      envelope.gain.linearRampToValueAtTime(0, now + durationS);
      envelope.connect(nodes.master);
      for (const frequency of [hz, secondHz]) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = frequency;
        osc.connect(envelope);
        osc.start(now);
        osc.stop(now + durationS);
      }
    },

    /** Create the AudioContext: call from a user gesture (key press). */
    start() {
      if (ctx || typeof AudioContext === 'undefined') return;
      ctx = new AudioContext();
      build();
    },

    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },

    get muted() { return muted; },

    /** @param {boolean} m */
    setMuted(m) {
      muted = !!m;
      if (nodes) nodes.master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
    },

    /** Player volume. @param {number} v 0..1 */
    setVolume(v) {
      volume = Math.max(0, Math.min(1, v));
      if (nodes) nodes.master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
    },

    /**
     * Siren volume from the distance to the nearest chasing police car (Infinity: off).
     * @param {number} distM
     */
    siren(distM) {
      if (!ctx || !nodes) return;
      const S = config.siren;
      const k = distM >= S.farM ? 0 : Math.min(1, (S.farM - distM) / (S.farM - S.nearM));
      nodes.sirenGain.gain.setTargetAtTime(S.volume * k * k, ctx.currentTime, 0.15);
    },

    /** Pause sound while the page is hidden. */
    setPaused(paused) {
      if (!ctx) return;
      if (paused) ctx.suspend(); else ctx.resume();
    },

    /**
     * @param {any} car player vehicle or null
     * @param {number} impact impact strength this step (m/s)
     */
    update(car, impact = 0) {
      if (!ctx || !nodes) return;
      const now = ctx.currentTime;
      const E = config.engine;
      if (!car) {
        nodes.engineGain.gain.setTargetAtTime(0, now, 0.1);
        nodes.screechGain.gain.setTargetAtTime(0, now, 0.05);
        return;
      }
      const throttle = car.controls.throttle;
      if (!!car.electric !== electric) {
        // Switch voices: a motor's pure whine (an octave above) or the engine's rough tone.
        electric = !!car.electric;
        nodes.osc1.type = electric ? 'sine' : 'sawtooth';
        nodes.osc2.type = electric ? 'triangle' : 'square';
        nodes.osc2.detune.value = electric ? 1200 + 6 : -1200 + 8;
      }
      if (electric) {
        const W = config.whine;
        const hz = W.idleHz + W.perMS * Math.abs(car.speed);
        nodes.osc1.frequency.setTargetAtTime(hz, now, 0.04);
        nodes.osc2.frequency.setTargetAtTime(hz, now, 0.04);
        nodes.filter.frequency.setTargetAtTime(W.filterHz, now, 0.05);
        nodes.engineGain.gain.setTargetAtTime(W.volume * (0.35 + 0.65 * throttle), now, 0.05);
      } else {
        const { rpm } = engineRpm(car.speed, car.tuning.maxSpeed, E);
        const hz = E.baseHz * (rpm / 1000);
        nodes.osc1.frequency.setTargetAtTime(hz, now, 0.04);
        nodes.osc2.frequency.setTargetAtTime(hz, now, 0.04);
        nodes.filter.frequency.setTargetAtTime(350 + 900 * throttle + rpm * 0.12, now, 0.05);
        nodes.engineGain.gain.setTargetAtTime(E.volume * (0.55 + 0.45 * throttle), now, 0.05);
      }

      const S = config.screech;
      const slip = Math.abs(car.slip);
      const skid = Math.max(0, Math.min(1, (slip - S.slip) / (S.fullSlip - S.slip)));
      nodes.screechGain.gain.setTargetAtTime(S.volume * skid, now, 0.04);
      nodes.band.frequency.setTargetAtTime(S.hz * (0.85 + 0.3 * skid), now, 0.05);

      // Scraping along a wall reports an impact every step: one crash sound per cooldown.
      if (impact >= config.crash.minImpact && now - lastCrash > config.crash.cooldownS) {
        lastCrash = now;
        crash(impact);
      }
    },
  };
}
