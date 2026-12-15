/**
 * One clock and one frame loop for every moving thing on the page.
 *
 * Every scene reads `clock.now()` instead of `performance.now()`, and asks for
 * frames through `loop`. The loop only runs while something is moving: when the
 * last task finishes, it stops requesting frames, so a page at rest costs nothing.
 *
 * For checking motion frame by frame, `window.__kalimaClock` can pause the clock
 * and step it by exact milliseconds (`pause()`, `step(16)`, `play()`).
 */
type Task = (now: number, dt: number) => boolean | void;

let virtual = 0;
let lastReal = performance.now();
// ?freeze starts the clock paused, for stepping motion frame by frame.
let paused = new URLSearchParams(location.search).has("freeze");
let raf = 0;
const tasks = new Set<Task>();

const advance = (real: number) => {
  const dt = Math.min(64, Math.max(0, real - lastReal));
  lastReal = real;
  if (!paused) virtual += dt;
  return paused ? 0 : dt;
};

const frame = (real: number) => {
  raf = 0;
  const dt = advance(real);
  run(dt);
};

const run = (dt: number) => {
  for (const t of [...tasks]) {
    // A task returns false when it has settled.
    if (t(virtual, dt) === false) tasks.delete(t);
  }
  if (tasks.size && !paused && !raf) raf = requestAnimationFrame(frame);
};

export const clock = {
  now: () => virtual,
};

export const loop = {
  /** Run `task` every frame until it returns false. Returns a cancel function. */
  add(task: Task) {
    tasks.add(task);
    if (!paused && !raf) {
      lastReal = performance.now();
      raf = requestAnimationFrame(frame);
    }
    return () => tasks.delete(task);
  },
};

declare global {
  interface Window {
    __kalimaClock: {
      pause(): void;
      play(): void;
      step(ms: number): number;
      now(): number;
      busy(): number;
    };
  }
}

window.__kalimaClock = {
  pause() {
    paused = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  },
  play() {
    paused = false;
    lastReal = performance.now();
    if (tasks.size && !raf) raf = requestAnimationFrame(frame);
  },
  /** Advance by `ms` in 16 ms frames while paused; returns the new time. */
  step(ms: number) {
    let left = ms;
    while (left > 0) {
      const d = Math.min(16, left);
      virtual += d;
      left -= d;
      for (const t of [...tasks]) if (t(virtual, d) === false) tasks.delete(t);
    }
    return virtual;
  },
  now: () => virtual,
  busy: () => tasks.size,
};

export const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A damped spring toward a moving target. `stiffness` and `damping` are per
 * second; it reports settled once both distance and speed are tiny.
 */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  constructor(
    v: number,
    public stiffness = 170,
    public damping = 22,
  ) {
    this.value = v;
    this.target = v;
  }
  step(dt: number) {
    // Fixed small substeps keep it stable at 30 fps and when stepping.
    let left = dt / 1000;
    while (left > 0) {
      const h = Math.min(left, 1 / 240);
      const f = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += f * h;
      this.value += this.velocity * h;
      left -= h;
    }
    return this.settled();
  }
  settled() {
    return Math.abs(this.value - this.target) < 0.0005 && Math.abs(this.velocity) < 0.005;
  }
  snap(v: number) {
    this.value = this.target = v;
    this.velocity = 0;
  }
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const outCubic = (p: number) => 1 - Math.pow(1 - clamp01(p), 3);
export const outQuint = (p: number) => 1 - Math.pow(1 - clamp01(p), 5);
/** easeOutBack with the app board's overshoot. */
export const back = (p: number, c1 = 1.3) => {
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};
/** Progress of `t` through [a, b], clamped. */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
