import { clock, loop, reducedMotion } from "../clock";

/**
 * Play a scene once, the first time `el` comes into view. `render(t)` draws the
 * scene at time t (ms) and must be a pure function of t, so the scene can be
 * stepped frame by frame and always ends in the same still picture.
 * Before it plays, the scene is drawn at t = 0; with reduced motion it is drawn
 * straight at its end.
 */
export const playOnce = (
  el: Element,
  duration: number,
  render: (t: number) => void,
  { threshold = 0.35, onStart }: { threshold?: number; onStart?: () => void } = {},
) => {
  if (reducedMotion()) {
    render(duration);
    return;
  }
  render(0);
  const io = new IntersectionObserver(
    (entries) => {
      // Enough of it in view, or its top already above the screen (a jump
      // link landed past it): play now.
      const go = entries.some(
        (e) => (e.isIntersecting && e.intersectionRatio >= threshold - 0.01) || e.boundingClientRect.top < 0,
      );
      if (!go) return;
      io.disconnect();
      onStart?.();
      const t0 = clock.now();
      loop.add((now) => {
        const t = now - t0;
        if (t >= duration) {
          render(duration);
          return false;
        }
        render(t);
        return true;
      });
    },
    { threshold: [0, threshold, 1] },
  );
  io.observe(el);
};
