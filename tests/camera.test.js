import { test, assertClose, assertEqual } from './runner.js';
import { createCamera, CAMERA_CONFIG } from '../src/render/camera.js';

test('camera: visibleRect and screenToWorld', () => {
  const cam = createCamera();
  cam.x = 100;
  cam.y = -50;
  cam.zoom = 4;
  const r = cam.visibleRect(800, 600);
  assertClose(r.minX, 0);
  assertClose(r.maxX, 200);
  assertClose(r.minY, -125);
  const w = cam.screenToWorld(800, 0, 800, 600);
  assertClose(w.x, 200);
  assertClose(w.y, -125);
});

test('camera: zoom is clamped', () => {
  const cam = createCamera();
  cam.zoomBy(1e6);
  assertEqual(cam.zoom, CAMERA_CONFIG.maxZoom);
  cam.zoomBy(1e-6);
  assertEqual(cam.zoom, CAMERA_CONFIG.minZoom);
});
