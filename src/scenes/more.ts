/**
 * The smaller features, each drawn doing its job. Every picture plays once when
 * it comes into view and again when you point at it, then holds its last frame.
 */
import { KalimaBar } from "../bar";
import { back, clamp01, clock, loop, outCubic, reducedMotion, span } from "../clock";
import { playOnce } from "./once";

type Play = { length: number; render: (t: number) => void };
const show = (el: HTMLElement, k: number) => {
  el.style.opacity = clamp01(k).toFixed(3);
};
const wipe = (el: HTMLElement, k: number) => {
  el.style.clipPath = `inset(-20% ${((1 - outCubic(k)) * 100).toFixed(1)}% -20% 0)`;
};

const SCENES: Record<string, (q: (name: string) => HTMLElement, box: HTMLElement) => Play> = {
  // Hold a key, talk, let go: the app's own bar over a key that goes down.
  key: (q, box) => {
    const bar = new KalimaBar();
    bar.stay = true;
    q("bar").append(bar.el);
    let phase = "";
    if (reducedMotion()) bar.still("talk");
    return {
      length: 3600,
      render: (t) => {
        const down = outCubic(span(t, 200, 320)) - outCubic(span(t, 2100, 2240));
        q("key").style.transform = `translateY(${(down * 4).toFixed(2)}px)`;
        q("key").style.setProperty("--down", down.toFixed(3));
        box.toggleAttribute("data-down", down > 0.5);
        const next = t < 320 ? "" : t < 2200 ? "talk" : t < 3000 ? "work" : "done";
        if (next === phase || reducedMotion()) return;
        phase = next;
        if (next === "") bar.set("hidden");
        else bar.set(next as "talk" | "work" | "done");
      },
    };
  },
  // A name misheard, then spelled the way your Dictionary has it.
  words: (q) => ({
    length: 2200,
    render: (t) => {
      const out = outCubic(span(t, 500, 900));
      q("wrong").style.setProperty("--struck", out.toFixed(3));
      show(q("wrong"), 1 - span(t, 950, 1150));
      const k = span(t, 1050, 1500);
      show(q("right"), k * 2);
      q("right").style.transform = `translateY(${((1 - back(k, 1.4)) * 0.4).toFixed(3)}em)`;
      q("entry").style.setProperty("--lit", outCubic(span(t, 900, 1300)).toFixed(3));
    },
  }),
  // Your own details, handed over by asking.
  me: (q) => ({
    length: 2200,
    render: (t) => {
      wipe(q("said"), span(t, 200, 1000));
      const k = span(t, 1200, 1640);
      show(q("link"), k * 2);
      q("link").style.transform = `scale(${(0.94 + 0.06 * back(k, 1.5)).toFixed(4)})`;
    },
  }),
  // Select, say what to change, and it changes.
  edit: (q) => ({
    length: 2900,
    render: (t) => {
      q("long").style.setProperty("--picked", outCubic(span(t, 200, 700)).toFixed(3));
      const k = span(t, 750, 1100);
      show(q("order"), k * 2);
      show(q("long"), 1 - span(t, 1800, 2050));
      show(q("short"), span(t, 2050, 2350));
    },
  }),
  // Play the moment a line was said.
  listen: (q) => {
    const wave = q("wave");
    const bars = Array.from({ length: 34 }, (_, i) => {
      const b = document.createElement("i");
      b.style.height = `${(22 + 78 * Math.abs(Math.sin(i * 1.31) * Math.cos(i * 0.47))).toFixed(0)}%`;
      wave.append(b);
      return b;
    });
    return {
      length: 3000,
      render: (t) => {
        const press = Math.sin(Math.PI * span(t, 250, 520));
        q("play").style.transform = `scale(${(1 - 0.1 * press).toFixed(3)})`;
        const at = span(t, 450, 3000);
        bars.forEach((b, i) => b.toggleAttribute("data-on", at > 0 && i / bars.length <= at * 0.62));
        const s = 220 + Math.floor(at * 6);
        q("time").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      },
    };
  },
  // A file you already have becomes a page.
  file: (q) => ({
    length: 2400,
    render: (t) => {
      const k = outCubic(span(t, 200, 900));
      q("file").style.transform = `translateY(${((1 - k) * -18).toFixed(2)}px)`;
      show(q("file"), k * 2);
      ["l1", "l2", "l3", "l4"].forEach((n, i) => {
        const w = outCubic(span(t, 1000 + i * 180, 1500 + i * 180));
        q(n).style.transform = `scaleX(${w.toFixed(3)})`;
      });
    },
  }),
};

export const more = () => {
  document.querySelectorAll<HTMLElement>("[data-more]").forEach((item) => {
    const box = item.querySelector<HTMLElement>("[data-draw]")!;
    const make = SCENES[item.dataset.more!];
    if (!make) return;
    const parts = new Map<string, HTMLElement>();
    box.querySelectorAll<HTMLElement>("[data-p]").forEach((e) => parts.set(e.dataset.p!, e));
    const { length, render } = make((n) => parts.get(n)!, box);
    let playing = false;
    const run = (t: number) => {
      playing = t < length;
      render(t);
    };
    playOnce(box, length, run, { threshold: 0.7 });
    if (reducedMotion()) return;
    // Point at it, or tap it, to see it again.
    const again = () => {
      if (playing) return;
      playing = true;
      const t0 = clock.now();
      loop.add((now) => {
        run(Math.min(now - t0, length));
        return now - t0 < length;
      });
    };
    item.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && again());
    item.addEventListener("click", again);
  });
};
