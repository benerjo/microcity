/**
 * Free camera (debug key C, or no car yet): pan with the driving keys, zoom with the
 * mouse wheel or +/-.
 */

export const FREE_CAMERA_CONFIG = {
  /** Pan speed in screen pixels per second (x3 with Shift). */
  panSpeed: 700,
  zoomStep: 1.15,
};

/**
 * @param {{ canvas: HTMLCanvasElement, camera: any, input: any, active: () => boolean,
 *   config?: typeof FREE_CAMERA_CONFIG }} deps active: whether the camera is free now
 */
export function createFreeCamera({ canvas, camera, input, active, config = FREE_CAMERA_CONFIG }) {
  canvas.addEventListener('wheel', (e) => {
    if (!active()) return;
    e.preventDefault();
    camera.zoomBy(e.deltaY < 0 ? config.zoomStep : 1 / config.zoomStep);
  }, { passive: false });

  return {
    /** @param {number} dt */
    update(dt) {
      const speed = (config.panSpeed * dt * (input.action('fast') ? 3 : 1)) / camera.zoom;
      if (input.action('left')) camera.x -= speed;
      if (input.action('right')) camera.x += speed;
      if (input.action('accelerate')) camera.y -= speed;
      if (input.action('brake')) camera.y += speed;
      if (input.action('zoomIn')) camera.zoomBy(1 + dt * 2);
      if (input.action('zoomOut')) camera.zoomBy(1 / (1 + dt * 2));
    },
  };
}
