import { test, assert, assertEqual } from './runner.js';
import { engineRpm, AUDIO_CONFIG } from '../src/audio/engine-audio.js';

test('audio: engine RPM climbs within a gear and drops at each shift', () => {
  const E = AUDIO_CONFIG.engine;
  assertEqual(engineRpm(0, 40).rpm, E.idleRpm);
  assertEqual(engineRpm(0, 40).gear, 1);
  const before = engineRpm(7.9, 40), after = engineRpm(8.1, 40); // 40 / 5 gears = 8 m/s each
  assertEqual(before.gear, 1);
  assertEqual(after.gear, 2);
  assert(after.rpm < before.rpm, 'shift drops RPM');
  assert(engineRpm(14, 40).rpm > after.rpm, 'climbs in gear');
  assertEqual(engineRpm(99, 40).gear, E.gears, 'capped at top gear');
  assert(engineRpm(-5, 40).rpm === engineRpm(5, 40).rpm, 'reverse sounds like forward');
});
