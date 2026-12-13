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
 * Dev page (not shipped): the car makers proposal as a showroom. One section per maker
 * (identity, segment, palette, design cues) and a card per model, drawn large with the
 * game's own renderer (render/sprites.js drawVehicle, branded looks of
 * render/brand-looks.js), plus three paint swatches and a price table.
 *
 * URL: tools/showroom.html[?scale=52]
 */
import { drawVehicle } from '../src/render/sprites.js';
import { BRANDS, USED } from './car-makers.js';

const params = new URLSearchParams(location.search);
const VIEW = {
  scale: Number(params.get('scale')) || 52, // CSS px per meter of the large render (game ~10)
  boxLength: 5.6, // meters shown around the car
  boxWidth: 2.7,
};

const state = { plain: false, braking: false };
const renders = [];

const money = (v) => '$' + v.toLocaleString('en-US');
const kmh = (v) => Math.round(v * 3.6);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** A canvas showing one car, nose to the right, at a scale in CSS px per meter. */
function carCanvas(model, color, scale) {
  const c = el('canvas');
  const w = Math.round(VIEW.boxLength * scale), h = Math.round(VIEW.boxWidth * scale);
  const dpr = window.devicePixelRatio || 1;
  c.width = w * dpr;
  c.height = h * dpr;
  c.style.width = w + 'px';
  const draw = () => {
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, (dpr * w) / 2, (dpr * h) / 2);
    const look = state.plain && model.base ? model.base : model.look;
    const car = { type: 'compact', color, look, tuning: { length: model.L, width: model.W } };
    drawVehicle(ctx, { x: 0, y: 0, angle: 0 }, car, { braking: state.braking });
  };
  renders.push(draw);
  draw();
  return c;
}

function chip(hex, name) {
  const d = el('div', 'chip');
  const s = el('span', 'dot');
  s.style.background = hex;
  d.append(s, el('span', 'hex', `${name} ${hex}`));
  return d;
}

function brandSection(b) {
  const sec = el('section', 'brand');
  sec.style.setProperty('--brand', b.palette[0] === '#0b0b0d' ? b.palette[1] : b.palette[0]);
  const head = el('header');
  const title = el('div', 'title');
  title.append(el('h2', null, b.name), el('span', 'tag', b.tag));
  const sig = el('div', 'signature');
  for (let i = 0; i < 3; i++) {
    const s = el('span', 'sig');
    s.style.background = b.palette[i];
    s.title = `${b.names[i]} ${b.palette[i]}`;
    sig.append(s);
  }
  title.prepend(sig);
  head.append(title, el('p', 'identity', b.identity));
  const facts = el('dl', 'facts');
  for (const [k, v] of [['Segment', b.segment], ['Price band', b.band], ['Dealers', b.dealers], ['Design cue', b.cue]]) {
    facts.append(el('dt', null, k), el('dd', null, v));
  }
  const pal = el('div', 'palette');
  b.palette.forEach((hex, i) => pal.append(chip(hex, b.names[i])));
  head.append(facts, pal);
  sec.append(head);

  const grid = el('div', 'cards');
  b.models.forEach((model, i) => {
    const card = el('article', 'card');
    const main = b.palette[i % 3];
    const stage = el('div', 'stage');
    stage.append(carCanvas(model, main, VIEW.scale));
    card.append(stage);
    const top = el('div', 'name');
    top.append(el('h3', null, `${b.name} ${model.n}`), el('span', model.base ? 'badge reused' : 'badge new', model.base ? `reused: ${model.base}` : 'NEW'));
    card.append(top);
    const spec = el('div', 'spec');
    spec.append(
      el('span', null, model.body),
      el('span', 'price', money(model.price)),
      el('span', null, `${kmh(model.top)} km/h`),
      el('span', 'muted', `${model.L.toFixed(2)} × ${model.W.toFixed(2)} m`),
    );
    if (model.extra) spec.append(el('span', 'muted', model.extra));
    card.append(spec, el('p', 'line', `“${model.line}”`));
    const sw = el('div', 'swatches');
    const others = b.palette.filter((h) => h !== main);
    for (let k = 0; k < 3; k++) sw.append(carCanvas(model, others[(i + k) % others.length], VIEW.scale * 0.3));
    card.append(sw);
    grid.append(card);
  });
  sec.append(grid);
  return sec;
}

function priceTable() {
  const rows = [];
  for (const b of BRANDS) for (const x of b.models) rows.push({ brand: b.name, n: x.n, body: x.body, top: x.top, price: x.price, isNew: !x.base, extra: x.extra });
  rows.push(...USED);
  rows.sort((a, b) => a.price - b.price);
  const sec = el('section', 'table');
  sec.append(el('h2', null, 'All models by price'));
  const t = el('table');
  const hr = el('tr');
  for (const h of ['Price', 'Maker', 'Model', 'Body', 'Top speed', 'Look', 'Notes']) hr.append(el('th', null, h));
  t.append(hr);
  for (const r of rows) {
    const tr = el('tr');
    tr.append(el('td', 'price', money(r.price)), el('td', null, r.brand), el('td', null, r.n), el('td', null, r.body),
      el('td', null, `${kmh(r.top)} km/h`), el('td', r.isNew ? 'new' : 'muted', r.isNew ? 'NEW' : 'reused'), el('td', 'muted', r.extra || ''));
    t.append(tr);
  }
  sec.append(t);
  return sec;
}

document.documentElement.style.setProperty('--card', `${Math.round(VIEW.boxLength * VIEW.scale) + 28}px`);
const root = document.getElementById('brands');
for (const b of BRANDS) root.append(brandSection(b));
root.append(priceTable());
const n = BRANDS.reduce((s, b) => s + b.models.length, 0);
document.getElementById('count').textContent = `${BRANDS.length} makers, ${n} models (${BRANDS.reduce((s, b) => s + b.models.filter((x) => !x.base).length, 0)} new looks)`;
for (const [id, key] of [['plain', 'plain'], ['braking', 'braking']]) {
  document.getElementById(id).addEventListener('change', (e) => {
    state[key] = e.target.checked;
    for (const draw of renders) draw();
  });
}
