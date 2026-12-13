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
 * Dev page (not shipped): drives the game's free camera around a place in an iframe and
 * measures the real frame rate (requestAnimationFrame intervals, so the browser's own
 * rasterizing and compositing are counted, unlike the debug overlay's JS timings), once
 * with every scenery option on, then with one option off at a time. Use it in the browser
 * the slowdown was seen in (Firefox, Chrome...). Every lap runs in one go; at the end the
 * page shows the whole table as text, ready to copy.
 *
 * URL: tools/render-bench.html?lat=..&lon=..[&secs=10][&size=250][&only=signs,surf][&hour=22]
 *   [&fixture=paris-small] [&post=http://127.0.0.1:8765/result] (the summary is also POSTed there as JSON).
 * The game runs in debug mode at that place; a career save may be created in this
 * browser profile, so use a throw-away profile on Cyprus.
 */
const params = new URLSearchParams(location.search);
const lat = params.get('lat') || '35.125';
const lon = params.get('lon') || '33.941';
const secs = Number(params.get('secs') || 10);
const size = Number(params.get('size') || 250);
const post = params.get('post');
/** Game hour held during every lap (night: the veil, lamps and windows), else the clock runs. */
const hour = params.has('hour') ? Number(params.get('hour')) : null;
/** Render-only options (props options need a reload to take effect). */
const OPTIONS = ['signs', 'surf', 'boats', 'roofDetail', 'washing', 'powerLines', 'windTrees', 'terraces', 'dayNight', 'birds', 'heavyTraffic'];
const only = params.get('only') ? params.get('only').split(',') : OPTIONS;

const status = document.getElementById('status');
const frame = /** @type {HTMLIFrameElement} */ (document.getElementById('game'));
frame.src = params.has('fixture') ? `../?fixture=${params.get('fixture')}&debug=1` : `../?lat=${lat}&lon=${lon}&debug=1`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = (w) => new Promise((r) => w.requestAnimationFrame(r));

async function waitGame() {
  for (;;) {
    const g = frame.contentWindow?.__game;
    if (g?.state?.player && g.state.world.list('buildings').length) return g;
    await sleep(250);
  }
}

/** Pan the camera around a square of `size` m from the start, `secs` per side. */
async function lap(g, w, label) {
  const cam = g.camera;
  g.state.freeCamera = true;
  const x0 = g.state.player.x, y0 = g.state.player.y;
  cam.x = x0; cam.y = y0;
  g.groundTiles.clear();
  for (let i = 0; i < 30; i++) await nextFrame(w); // tiles of the start view
  const gaps = [];
  const js = [];
  let last = performance.now();
  for (const [dx, dy] of [[-size, 0], [0, size], [size, 0], [0, -size]]) {
    const sx = cam.x, sy = cam.y, t0 = performance.now();
    while (performance.now() - t0 < secs * 1000) {
      await nextFrame(w);
      const t = performance.now();
      gaps.push(t - last);
      last = t;
      js.push(g.timing.last.frame);
      if (hour !== null && g.state.clock) g.state.clock.hour = hour;
      const k = Math.min(1, (t - t0) / (secs * 1000));
      cam.x = sx + dx * k;
      cam.y = sy + dy * k;
    }
  }
  const sorted = gaps.slice().sort((a, b) => a - b);
  const total = gaps.reduce((a, b) => a + b, 0);
  const jsSorted = js.slice().sort((a, b) => a - b);
  const row = {
    label,
    fps: +(gaps.length / (total / 1000)).toFixed(1),
    p95ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
    maxMs: +sorted[sorted.length - 1].toFixed(1),
    over33: gaps.filter((v) => v > 33.4).length,
    frames: gaps.length,
    jsP95ms: +jsSorted[Math.floor(jsSorted.length * 0.95)].toFixed(1),
  };
  return row;
}

/** Control: this page's own frame rate with the game hidden (the browser's cap). */
async function emptyLap() {
  frame.style.visibility = 'hidden';
  const gaps = [];
  let last = performance.now();
  const t0 = last;
  while (performance.now() - t0 < 5000) {
    await nextFrame(window);
    const t = performance.now();
    gaps.push(t - last);
    last = t;
  }
  frame.style.visibility = '';
  const total = gaps.reduce((a, b) => a + b, 0);
  return { label: 'empty page', fps: +(gaps.length / (total / 1000)).toFixed(1), p95ms: 0, maxMs: +Math.max(...gaps).toFixed(1), over33: gaps.filter((v) => v > 33.4).length, frames: gaps.length, jsP95ms: 0 };
}

async function run() {
  const g = await waitGame();
  const w = frame.contentWindow;
  await sleep(3000); // chunks around the start
  const sc = g.settings.scenery;
  const saved = { ...sc };
  // The plan: [label, settings to apply] per lap; null = the empty-page control.
  const allOff = Object.fromEntries(Object.keys(sc).map((k) => [k, false]));
  const plan = [['empty page', null], ['all on', saved]];
  for (const key of only) if (key in sc) plan.push([`${key} off`, { ...saved, [key]: false }]);
  plan.push(['all off', allOff], ['all on again', saved], ['empty page', null]);
  const lapSecs = secs * 4 + 1;
  const rows = [];
  for (const [label, settings] of plan) {
    const left = plan.slice(rows.length).reduce((t, [, s]) => t + (s ? lapSecs : 5), 0);
    status.textContent = `Lap ${rows.length + 1}/${plan.length}: ${label} (about ${Math.ceil(left / 60)} min left) · keep this window in front`;
    if (settings) {
      Object.assign(sc, settings);
      rows.push(await lap(g, w, label));
    } else {
      rows.push(await emptyLap());
    }
  }
  Object.assign(sc, saved);
  const summary = { ua: navigator.userAgent, view: [w.innerWidth, w.innerHeight, w.devicePixelRatio], lat, lon, secs, size, hour, rows };
  window.__bench = summary;
  showResults(summary);
  if (post) fetch(post, { method: 'POST', body: JSON.stringify(summary) }).catch(() => {});
}

/** The summary as a plain-text table. */
function formatResults(s) {
  const cols = [['label', 'lap', 16], ['fps', 'fps', 7], ['p95ms', 'p95 ms', 8], ['maxMs', 'max ms', 8], ['over33', '>33 ms', 8], ['frames', 'frames', 8], ['jsP95ms', 'JS p95', 8]];
  const line = (cells) => cells.map((c, i) => (i ? String(c).padStart(cols[i][2]) : String(c).padEnd(cols[i][2]))).join('');
  return [
    `Render bench ${new Date().toISOString()}`,
    `Browser: ${s.ua}`,
    `View: ${s.view[0]}x${s.view[1]} @${s.view[2]}x · lat ${s.lat} lon ${s.lon} · ${s.secs} s per side, ${s.size} m square${s.hour !== null ? ` · hour ${s.hour}` : ''}`,
    '',
    line(cols.map((c) => c[1])),
    ...s.rows.map((r) => line(cols.map((c) => r[c[0]]))),
  ].join('\n');
}

function showResults(summary) {
  const text = formatResults(summary);
  frame.remove();
  status.textContent = 'Done: copy the table below.';
  const box = document.getElementById('results');
  const area = /** @type {HTMLTextAreaElement} */ (document.getElementById('text'));
  area.value = text;
  box.style.display = 'flex';
  area.select();
  document.getElementById('copy').onclick = () => {
    area.select();
    navigator.clipboard?.writeText(text).catch(() => document.execCommand('copy'));
    status.textContent = 'Copied.';
  };
}

run();
