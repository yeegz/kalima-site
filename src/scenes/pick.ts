/**
 * Choosing one of several, the same way everywhere on the page: a highlight
 * springs from the old choice to the new one, arrows work, and a section can
 * show itself once by going through its choices until you touch it.
 */
import { Spring, loop, reducedMotion } from "../clock";

/** The sliding highlight behind the chosen button of a row. */
export class Thumb {
  readonly el: HTMLElement;
  private x = new Spring(0, 260, 27);
  private y = new Spring(0, 260, 27);
  private w = new Spring(0, 260, 27);
  private h = new Spring(0, 260, 27);
  private running = false;
  private on: HTMLElement | null = null;
  constructor(row: HTMLElement) {
    this.el = document.createElement("span");
    this.el.className = "thumb";
    this.el.setAttribute("aria-hidden", "true");
    row.classList.add("has-thumb");
    row.prepend(this.el);
    new ResizeObserver(() => this.on && this.move(this.on, true)).observe(row);
  }
  private paint() {
    this.el.style.transform = `translate(${this.x.value.toFixed(2)}px, ${this.y.value.toFixed(2)}px)`;
    this.el.style.width = `${this.w.value.toFixed(2)}px`;
    this.el.style.height = `${this.h.value.toFixed(2)}px`;
  }
  /** Start from the row's own edge, for an entrance. */
  tuck() {
    this.x.snap(0);
    this.w.snap(24);
  }
  move(to: HTMLElement, instant = false) {
    const all: [Spring, number][] = [
      [this.x, to.offsetLeft],
      [this.y, to.offsetTop],
      [this.w, to.offsetWidth],
      [this.h, to.offsetHeight],
    ];
    const jump = instant || !this.on || reducedMotion();
    this.on = to;
    all.forEach(([s, v]) => (jump ? s.snap(v) : (s.target = v)));
    this.paint();
    if (this.running || all.every(([s]) => s.settled())) return;
    this.running = true;
    loop.add((_, dt) => {
      const still = all.map(([s]) => s.step(dt)).every(Boolean);
      this.paint();
      this.running = !still;
      return !still;
    });
  }
}

/** Radio buttons or tabs in a row. Returns a way to choose one from code. */
export const pickOne = (row: HTMLElement, onPick: (value: string, by: "you" | "itself") => void, { thumb = true } = {}) => {
  const all = [...row.querySelectorAll<HTMLButtonElement>("[data-value]")];
  const slide = thumb ? new Thumb(row) : null;
  const isOn = (b: Element) => b.getAttribute("aria-selected") === "true" || b.getAttribute("aria-checked") === "true";
  const set = (b: HTMLButtonElement, by: "you" | "itself") => {
    all.forEach((x) => {
      const on = x === b;
      x.setAttribute(x.getAttribute("role") === "tab" ? "aria-selected" : "aria-checked", String(on));
      x.tabIndex = on ? 0 : -1;
    });
    slide?.move(b);
    onPick(b.dataset.value!, by);
  };
  slide?.move(all.find(isOn) ?? all[0], true);
  all.forEach((b, i) => {
    b.addEventListener("click", () => set(b, "you"));
    b.addEventListener("keydown", (e) => {
      const d = /ArrowRight|ArrowDown/.test(e.key) ? 1 : /ArrowLeft|ArrowUp/.test(e.key) ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = all[(i + d + all.length) % all.length];
      next.focus();
      set(next, "you");
    });
  });
  return { count: all.length, go: (i: number) => set(all[i], "itself") };
};

/**
 * Show a section by itself: while it's on screen and untouched, go to its next
 * choice every `every` ms, once round and back to the first, then rest. A press
 * or a key inside it ends the tour for good; resting the pointer on it waits.
 */
export const tour = (box: HTMLElement, count: number, every: number, go: (i: number) => void) => {
  if (reducedMotion()) return;
  let at = 0;
  let timer = 0;
  let seen = false;
  let held = false;
  let over = false;
  const next = () => {
    clearTimeout(timer);
    if (over || !seen || held || document.hidden) return;
    timer = window.setTimeout(() => {
      at += 1;
      go(at % count);
      if (at >= count) over = true;
      next();
    }, every);
  };
  const end = () => {
    over = true;
    next();
  };
  box.addEventListener("pointerdown", end);
  box.addEventListener("keydown", end);
  box.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") held = true;
    next();
  });
  box.addEventListener("pointerleave", () => {
    held = false;
    next();
  });
  document.addEventListener("visibilitychange", next);
  new IntersectionObserver(
    ([e]) => {
      seen = e.isIntersecting;
      next();
    },
    // In the middle half of the screen, however tall the section is.
    { rootMargin: "-40% 0px -40% 0px" },
  ).observe(box);
};
