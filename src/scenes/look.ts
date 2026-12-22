/**
 * Make it yours: the app's own choices, on the app's own bar. The colour goes
 * on the whole page, as it does in the app. The bar plays one take when you
 * change something, and once when it comes into view, then rests.
 */
import { KalimaBar } from "../bar";
import { clock, loop, reducedMotion } from "../clock";
import { DEFAULT_ACCENT, DEFAULT_BAR, applyLook, type Look } from "../look";
import { pickOne } from "./pick";

const TALK = 2300;
const WORK = 1500;
const DONE = 1100;

export const look = () => {
  const box = document.querySelector<HTMLElement>("[data-look]");
  const slot = box?.querySelector<HTMLElement>("[data-look-bar]");
  if (!box || !slot) return;
  const now: Look = { accent: DEFAULT_ACCENT, bar: DEFAULT_BAR, size: "regular" };

  const bar = new KalimaBar();
  bar.stay = true;
  bar.tone = "ai";
  slot.append(bar.el);
  let stop: (() => void) | null = null;
  const play = () => {
    if (reducedMotion()) {
      bar.still("talk");
      return;
    }
    stop?.();
    bar.set("hidden");
    const t0 = clock.now();
    let at = "";
    stop = loop.add((t) => {
      const e = t - t0;
      const phase = e < 180 ? "" : e < TALK ? "talk" : e < TALK + WORK ? "work" : e < TALK + WORK + DONE ? "done" : "end";
      if (phase !== at) {
        at = phase;
        if (phase === "talk" || phase === "work" || phase === "done") bar.set(phase);
        // Ends as it is most of the time you see it: listening, held still.
        if (phase === "end") {
          bar.still("talk");
          return false;
        }
      }
      return true;
    });
  };
  bar.still("talk");

  const apply = () => applyLook(now);
  box.querySelectorAll<HTMLElement>("[data-pick]").forEach((row) => {
    const what = row.dataset.pick!;
    const own = row.querySelector<HTMLInputElement>("[data-own]");
    const name = row.parentElement!.querySelector<HTMLElement>("[data-pick-name]");
    const use = (value: string) => {
      if (what === "accent") now.accent = value;
      if (what === "bar") now.bar = value;
      if (what === "size") now.size = value as Look["size"];
      if (what === "above") slot.parentElement!.dataset.above = value;
      apply();
    };
    pickOne(
      row,
      (value) => {
        own?.parentElement!.removeAttribute("data-on");
        const label = row.querySelector('[aria-checked="true"]')?.getAttribute("aria-label");
        if (name && label) name.textContent = label;
        use(value);
        play();
      },
      // Diamonds wear a ring instead of the sliding highlight.
      { thumb: !row.classList.contains("sws") },
    );
    if (!own) return;
    // Any colour at all, from the computer's own picker, as in the app.
    const mine = () => {
      row.querySelectorAll("[aria-checked]").forEach((b) => b.setAttribute("aria-checked", "false"));
      own.parentElement!.setAttribute("data-on", "");
      own.parentElement!.style.setProperty("--sw", own.value);
      if (name) name.textContent = "Your own";
      use(own.value);
    };
    own.addEventListener("click", mine);
    own.addEventListener("input", mine);
    own.addEventListener("change", play);
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
  if (reducedMotion()) return;
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      play();
    },
    { threshold: 0.6 },
  );
  io.observe(slot);
};
