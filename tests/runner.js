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
 * Minimal in-browser test runner (no dependencies).
 * Results: rendered into #results, summary in document.title ("PASS n" / "FAIL n")
 * and in window.__testResults for automated checks.
 */

const registry = [];

/** @param {string} name @param {() => (void|Promise<void>)} fn */
export function test(name, fn) {
  registry.push({ name, fn });
}

export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new Error(msg);
}

export function assertEqual(actual, expected, msg = '') {
  if (actual !== expected) throw new Error(`${msg} expected ${expected}, got ${actual}`);
}

export function assertClose(actual, expected, eps = 1e-6, msg = '') {
  if (!(Math.abs(actual - expected) <= eps)) {
    throw new Error(`${msg} expected ${expected} ±${eps}, got ${actual}`);
  }
}

export async function run() {
  const out = document.getElementById('results');
  const results = [];
  for (const { name, fn } of registry) {
    try {
      await fn();
      results.push({ name, ok: true });
    } catch (err) {
      results.push({ name, ok: false, error: String(err && err.stack || err) });
    }
  }
  const failed = results.filter((r) => !r.ok);
  document.title = failed.length ? `FAIL ${failed.length}` : `PASS ${results.length}`;
  window.__testResults = { passed: results.length - failed.length, failed: failed.length, results };
  if (new URLSearchParams(location.search).has('report')) {
    // Headless CI run (tools/run_tests.py): send the results back to the test server.
    await fetch('/__report', { method: 'POST', body: JSON.stringify(window.__testResults) }).catch(() => {});
  }
  out.innerHTML = results
    .map((r) => `<li class="${r.ok ? 'ok' : 'ko'}">${r.ok ? '✔' : '✘'} ${r.name}${r.ok ? '' : `<pre>${r.error}</pre>`}</li>`)
    .join('');
}
