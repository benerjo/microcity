/**
 * Fixed-timestep game loop with render interpolation.
 * Simulation always advances in steps of `step` seconds; rendering receives
 * `alpha` in [0, 1) to interpolate between the previous and current state.
 */

export const LOOP_CONFIG = {
  step: 1 / 60,
  maxStepsPerFrame: 5,
};

/**
 * @param {object} opts
 * @param {(dt: number) => void} opts.update  advances the simulation by dt seconds
 * @param {(alpha: number, frameDt: number) => void} opts.render
 * @returns {{ start: () => void, stop: () => void, advance: (n: number) => void, stats: { fps: number, steps: number } }}
 */
export function createLoop({ update, render }) {
  const { step, maxStepsPerFrame } = LOOP_CONFIG;
  const stats = { fps: 0, steps: 0 };
  let accumulator = 0;
  let last = 0;
  let rafId = 0;
  let fpsTime = 0;
  let fpsFrames = 0;

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, step * maxStepsPerFrame);
    last = now;
    accumulator += frameDt;

    let steps = 0;
    while (accumulator >= step && steps < maxStepsPerFrame) {
      update(step);
      accumulator -= step;
      steps++;
    }
    if (steps === maxStepsPerFrame) accumulator = 0; // drop time instead of spiraling
    stats.steps += steps;

    render(accumulator / step, frameDt);

    fpsFrames++;
    fpsTime += frameDt;
    if (fpsTime >= 0.5) {
      stats.fps = Math.round(fpsFrames / fpsTime);
      fpsFrames = 0;
      fpsTime = 0;
    }
  }

  return {
    stats,
    start() {
      if (rafId) return;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(rafId);
      rafId = 0;
    },
    /** Run n simulation steps right now (automated playtests: fast-forward). */
    advance(n) {
      for (let i = 0; i < n; i++) update(step);
      stats.steps += n;
    },
  };
}
