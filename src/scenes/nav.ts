/**
 * The nav pill. A soft fill springs to the link under the pointer, and rests
 * on the section you're reading; it fades when neither applies.
 */
import { Spring, loop, reducedMotion } from "../clock";

export const nav = () => {
  const links = document.querySelector<HTMLElement>("[data-nav-links]");
  const glow = document.querySelector<HTMLElement>("[data-nav-glow]");
  if (links && glow) {
    const as = [...links.querySelectorAll<HTMLAnchorElement>("a")];
    const x = new Spring(0, 300, 28);
    const w = new Spring(0, 300, 28);
    const o = new Spring(0, 300, 30);
    let running = false;
    let hover: HTMLAnchorElement | null = null;
    let current: HTMLAnchorElement | null = null;
    const paint = () => {
      glow.style.transform = `translateX(${x.value.toFixed(2)}px)`;
      glow.style.width = `${Math.max(0, w.value).toFixed(2)}px`;
      glow.style.opacity = Math.max(0, Math.min(1, o.value)).toFixed(3);
    };
    const update = () => {
      const to = hover ?? current;
      if (to) {
        // Appearing from nothing: start where it lands, so it doesn't fly in.
        if (o.value < 0.05) {
          x.snap(to.offsetLeft);
          w.snap(to.offsetWidth);
        }
        x.target = to.offsetLeft;
        w.target = to.offsetWidth;
        o.target = 1;
      } else o.target = 0;
      if (reducedMotion()) {
        x.snap(x.target);
        w.snap(w.target);
        o.snap(o.target);
      }
      paint();
      if (running) return;
      running = true;
      loop.add((_, dt) => {
        const a = x.step(dt);
        const b = w.step(dt);
        const c = o.step(dt);
        paint();
        running = !(a && b && c);
        return running;
      });
    };
    as.forEach((a) => {
      a.addEventListener("pointerenter", () => {
        hover = a;
        update();
      });
      a.addEventListener("focus", () => {
        hover = a;
        update();
      });
      a.addEventListener("blur", () => {
        hover = null;
        update();
      });
    });
    links.addEventListener("pointerleave", () => {
      hover = null;
      update();
    });

    // Which section you're reading: the one crossing a line a third down.
    const sections = as
      .map((a) => document.querySelector<HTMLElement>(a.getAttribute("href")!))
      .filter((s): s is HTMLElement => !!s);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const a = as.find((l) => l.getAttribute("href") === `#${e.target.id}`);
          if (!a) continue;
          if (e.isIntersecting) current = a;
          else if (current === a) current = null;
        }
        as.forEach((a) => (a === current ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
        update();
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    sections.forEach((s) => io.observe(s));
  }

};
