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
import { test, assert, assertEqual } from './runner.js';
import { createInput } from '../src/core/input.js';

const key = (type, code) => new KeyboardEvent(type, { code });

test('input: actions follow physical keys (WASD = ZQSD on AZERTY)', () => {
  const t = new EventTarget();
  const input = createInput(t);
  t.dispatchEvent(key('keydown', 'KeyW'));
  assert(input.action('accelerate'), 'KeyW accelerates');
  t.dispatchEvent(key('keyup', 'KeyW'));
  assert(!input.action('accelerate'), 'released');
  t.dispatchEvent(key('keydown', 'ArrowLeft'));
  assert(input.action('left'), 'arrow left');
  input.dispose();
});

test('input: actionPressed fires once until endStep', () => {
  const t = new EventTarget();
  const input = createInput(t);
  t.dispatchEvent(key('keydown', 'KeyC'));
  assert(input.actionPressed('freeCamera'));
  input.endStep();
  assert(!input.actionPressed('freeCamera'), 'cleared');
  t.dispatchEvent(key('keydown', 'KeyC')); // auto-repeat while held
  assert(!input.actionPressed('freeCamera'), 'repeat ignored');
  assert(input.action('freeCamera'), 'still held');
  input.dispose();
});

test('input: blur releases everything', () => {
  const t = new EventTarget();
  const input = createInput(t);
  t.dispatchEvent(key('keydown', 'Space'));
  t.dispatchEvent(new Event('blur'));
  assertEqual(input.action('handbrake'), false);
  input.dispose();
});

test('input: unknown action throws', () => {
  const input = createInput(new EventTarget());
  let threw = false;
  try { input.action('fly'); } catch { threw = true; }
  assert(threw);
  input.dispose();
});

test('input: rebind sets the first key, moves a key from another action, swaps if needed', async () => {
  const { rebind, keyLabel } = await import('../src/core/input.js');
  const b = { accelerate: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], handbrake: ['Space'] };
  const r1 = rebind(b, 'accelerate', 'KeyI');
  assertEqual(r1.accelerate.join(), 'KeyI,KeyW');
  assertEqual(b.accelerate.join(), 'ArrowUp,KeyW', 'input not changed');
  const r2 = rebind(b, 'brake', 'KeyW');
  assertEqual(r2.brake.join(), 'KeyW,KeyS');
  assertEqual(r2.accelerate.join(), 'ArrowUp', 'W left accelerate');
  const r3 = rebind(b, 'handbrake', 'ArrowDown');
  assertEqual(r3.handbrake.join(), 'ArrowDown');
  assertEqual(r3.brake.join(), 'KeyS');
  const r4 = rebind({ a: ['KeyA'], b: ['KeyB'] }, 'a', 'KeyB');
  assertEqual(r4.a.join(), 'KeyB');
  assertEqual(r4.b.join(), 'KeyA', 'swapped');
  assertEqual(keyLabel('KeyW'), 'W');
  assertEqual(keyLabel('KeyW', new Map([['KeyW', 'z']])), 'Z');
  assertEqual(keyLabel('ArrowUp'), '↑');
  assertEqual(keyLabel('ShiftLeft'), 'Shift');
  assertEqual(keyLabel('Space'), 'Space');
});
