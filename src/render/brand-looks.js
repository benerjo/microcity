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
 * Looks of the branded car models (render/sprites.js SHAPES entries, ids `brand-model`).
 * A reused model keeps the silhouette of its base look and adds its maker's cues; a new
 * model has its own silhouette. Every look of a maker shares the same cue set (lamp
 * shape, stripes, trim), so a range reads as one family. The extra flags are drawn by
 * render/car-brand-details.js; `brand: true` gates them so the plain looks cost nothing.
 *
 * Flags: lamps (round, square, slit, teardrop, twinRound, blade, bar, pin), accent
 * [on a dark body, on a light body], stripe (roof, twin, twinWide, single, offset),
 * profile (body outline as [x share, half-width share] from the rear to the nose) with
 * noseW / tailW (half-width share at the lamps), and details: bumperBar, fenders,
 * grilleBar, windowLine, pillars, twoTone, roofPaint, bonnetVents, twinScoop,
 * louvreGrid ('rear' | 'front'), darkRoof, glassRoof, canopy, fins, sideFins,
 * pinstripe, splitter, hoop, quadExhaust, bigWing (big, low, active, light).
 */

/** Body outlines of the new silhouettes. */
const PROFILES = {
  flared: [[-0.5, 0.8], [-0.47, 0.97], [-0.38, 1], [-0.2, 1], [-0.12, 0.91], [0.12, 0.91], [0.2, 1], [0.38, 1], [0.47, 0.95], [0.5, 0.78]],
  wedge: [[-0.5, 0.86], [-0.46, 0.98], [-0.3, 1], [0.12, 0.98], [0.3, 0.88], [0.45, 0.66], [0.5, 0.46]],
  wedgeR: [[-0.5, 0.86], [-0.45, 1], [-0.2, 1], [-0.06, 0.9], [0.14, 0.9], [0.3, 0.88], [0.45, 0.66], [0.5, 0.5]],
  hyper: [[-0.5, 0.76], [-0.45, 0.98], [-0.3, 1], [-0.15, 0.84], [0.08, 0.8], [0.22, 0.95], [0.34, 0.95], [0.45, 0.72], [0.5, 0.48]],
  longtail: [[-0.5, 0.5], [-0.44, 0.8], [-0.32, 1], [-0.18, 0.98], [-0.05, 0.84], [0.12, 0.84], [0.25, 0.95], [0.36, 0.93], [0.46, 0.68], [0.5, 0.48]],
};

/** Cue set of each maker. */
const CUES = {
  aphra: { brand: true, lamps: 'round', accent: ['#f7f4ea', '#2d3a4a'] },
  karavi: { brand: true, lamps: 'square', bumperBar: true, accent: ['#e9e4d8', '#3b3f45'] },
  meridian: { brand: true, lamps: 'slit', grilleBar: true, windowLine: true, chrome: true, accent: ['#e4e7eb', '#2b2b2e'] },
  halcyon: { brand: true, lamps: 'teardrop', stripe: 'offset', bonnetVents: true, accent: ['#f5f5f0', '#2e6fd8'] },
  talos: { brand: true, lamps: 'twinRound', accent: ['#f2f2f2', '#111214'] },
  aetos: { brand: true, lamps: 'blade', louvreGrid: 'rear', darkRoof: true, accent: ['#f27d0c', '#161616'] },
  elaia: { brand: true, lamps: 'bar', glassRoof: true, accent: ['#f3f4ef', '#2c4a52'] },
  ostro: { brand: true, lamps: 'pin', canopy: true, fins: true, pinstripe: true, accent: ['#c9a227', '#0b0b0d'] },
};

/**
 * The branded looks, built on the plain ones.
 * @param {Record<string, any>} S the plain SHAPES
 * @returns {Record<string, any>} looks by id
 */
export function brandLooks(S) {
  const { aphra, karavi, meridian, halcyon, talos, aetos, elaia, ostro } = CUES;
  return {
    // Aphra: round lamps, a contrasting roof stripe (the whole roof on the Pulce).
    'aphra-pulce': { ...S.citycar, ...aphra, roofColor: null, roofPaint: true },
    'aphra-furgo': { ...S.panel, ...aphra, stripe: 'roof' },
    'aphra-strada': { ...S.hatch, ...aphra, roofStripe: false, stripe: 'roof' },
    'aphra-sprint': { ...S.hatch, ...aphra, roofStripe: false, stripe: 'twin', spoiler: true, front: 0.6 },
    // Karavi: square lamps set wide, bolt-on bumper bar, black rack and arches.
    'karavi-petra': { cabin: [-0.36, 0.14], screen: 0.1, rear: 0.03, front: 0.25, back: 0.2, ...karavi, rack: true, spare: true, fenders: true },
    'karavi-mulo': { ...S.pickup, ...karavi, fenders: true, rails: true },
    'karavi-atlas': { ...S.suv, ...karavi, rails: false, rack: true, fenders: true },
    'karavi-skiron': { ...S.rally, ...karavi },
    'karavi-evo': { ...S.rally, ...karavi, profile: PROFILES.flared, noseW: 0.85, tailW: 0.85, wing: false, bigWing: 'big', bonnetVents: true },
    // Meridian: slit lamps in a chrome grille bar, chrome window line.
    'meridian-viaggio': { ...S.estate, ...meridian },
    'meridian-corsa': { ...S.saloon, ...meridian },
    'meridian-imperio': { ...S.saloon, cabin: [-0.3, 0.12], screen: 0.1, rear: 0.09, front: 0.5, back: 0.5, spoiler: false, ...meridian, twoTone: true, pillars: true },
    'meridian-orizzonte': { ...S.gt, ...meridian },
    // Halcyon: teardrop lamps, one offset stripe, bonnet vents.
    'halcyon-zefiro': { ...S.hothatch, ...halcyon },
    'halcyon-brisa': { ...S.roadster, ...halcyon },
    'halcyon-vela': { ...S.coupe, ...halcyon, stripes: false },
    'halcyon-piuma': { cabin: [-0.24, 0.04], screen: 0.05, rear: 0, front: 0.6, back: 0.4, open: true, ...halcyon, profile: PROFILES.flared, noseW: 0.85, tailW: 0.85, hoop: true, splitter: true, wing: true, seats: '#2a2c31' },
    // Talos: twin round lamps in a black grille, wide bonnet stripes, long bonnet.
    'talos-arges': { ...S.muscle, cabin: [-0.24, 0.04], ...talos, stripes: false, scoop: false, stripe: 'single' },
    'talos-brontes': { ...S.muscle, ...talos, stripes: false, stripe: 'twinWide' },
    'talos-steropes': { ...S.muscle, cabin: [-0.3, 0.06], rear: 0.07, ...talos, stripes: false, scoop: false, twinScoop: true, stripe: 'twinWide', quadExhaust: true, pillars: true },
    // Aetos: blade lamps, louvre grid, black canopy, wedge nose on the new ones.
    'aetos-ala': { cabin: [-0.3, 0.0], screen: 0.13, rear: 0.06, front: 0.3, back: 0.5, ...aetos, louvreGrid: 'front', profile: PROFILES.wedge, noseW: 0.62, vents: true },
    'aetos-aquila': { ...S.super, ...aetos, louvres: false },
    'aetos-aquila-r': { ...S.super, ...aetos, louvres: false, wing: false, bigWing: 'big', splitter: true, sideFins: true, profile: PROFILES.wedgeR, noseW: 0.66 },
    // Elaia: one light bar front and rear, smooth closed nose, glass roof band.
    'elaia-kokki': { cabin: [-0.38, 0.2], screen: 0.15, rear: 0.07, front: 0.75, back: 0.7, ...elaia },
    'elaia-lumo': { cabin: [-0.36, 0.13], screen: 0.14, rear: 0.07, front: 0.8, back: 0.45, ...elaia },
    'elaia-aura': { cabin: [-0.3, 0.1], screen: 0.14, rear: 0.16, front: 0.95, back: 0.65, ...elaia },
    'elaia-astrapi': { cabin: [-0.24, 0.07], screen: 0.14, rear: 0.14, front: 1, back: 0.6, ...elaia, profile: PROFILES.flared, noseW: 0.82, tailW: 0.82, bigWing: 'light' },
    // Ostro: pinpoint lamps, teardrop canopy, twin fins, gold pinstripe, wide hips.
    'ostro-libeccio': { cabin: [-0.14, 0.22], screen: 0.12, rear: 0.05, front: 1, back: 0.6, ...ostro, profile: PROFILES.hyper, noseW: 0.62, tailW: 0.8, bigWing: 'low' },
    'ostro-tramontana': { cabin: [-0.1, 0.24], screen: 0.12, rear: 0.05, front: 1, back: 0.5, ...ostro, profile: PROFILES.longtail, noseW: 0.62, tailW: 0.55, bigWing: 'active', splitter: true },
  };
}
