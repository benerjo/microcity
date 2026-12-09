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
