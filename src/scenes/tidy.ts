/**
 * Tidy up, played once as the take comes into view.
 *
 * The raw take sits in the card while the bar works on it (blue: it's being
 * tidied). In reading order each filler is struck through, the misheard name
 * gets a wavy underline and turns into the one from your Dictionary, and the
 * lower-case "i'll" becomes "I'll". Then the struck words lift away and the
 * words that stay glide together into one clean sentence (each word moves
 * from where it was to where it ends up), the full stop drops in, the bar checks.
 *
 * Drawn as a pure function of time, so it can be stepped frame by frame.
 */
import { KalimaBar, type BarPhase } from "../bar";
import { back, clamp01, outCubic, outQuint, reducedMotion, span } from "../clock";
import { playOnce } from "./once";

type Kind = "keep" | "drop" | "cap" | "fix" | "add";
type Word = {
  el: HTMLElement;
  kind: Kind;
  from?: HTMLElement;
  to?: HTMLElement;
  /** Position in the raw take (A) and in the clean sentence (B). */
  a: { x: number; y: number };
  b: { x: number; y: number };
  mark: number;
};

const START_WORK = 250;
const MARK0 = 520;
const MARK_GAP = 190;
const STRIKE_MS = 240;

export const tidy = () => {
  const card = document.querySelector<HTMLElement>("[data-take]");
  const text = card?.querySelector<HTMLElement>("[data-take-text]");
  const barSlot = card?.querySelector<HTMLElement>("[data-take-bar]");
  if (!card || !text || !barSlot) return;

  const words: Word[] = [...text.querySelectorAll<HTMLElement>(":scope > span")].map((el) => {
    const kind = (el.dataset.k as Kind) ?? "keep";
    const w: Word = { el, kind, a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, mark: 0 };
    if (kind === "cap" || kind === "fix") {
      const from = document.createElement("span");
      from.className = "from";
      from.textContent = el.textContent;
      const to = document.createElement("span");
      to.className = kind === "fix" ? "to fixed" : "to";
      to.textContent = el.dataset.to ?? "";
      el.textContent = "";
      el.classList.add("swap");
      el.append(from, to);
      w.from = from;
      w.to = to;
    }
    return w;
  });
  // Edits happen in reading order.
  let n = 0;
  for (const w of words) if (w.kind !== "keep" && w.kind !== "add") w.mark = MARK0 + n++ * MARK_GAP;
  const GLIDE = MARK0 + n * MARK_GAP + 260;
  const GLIDE_MS = 720;
  /** Struck words clear first; the words that stay start moving after. */
  const CLEAR_MS = 260;
  const MOVE = GLIDE + 180;
  const DOT = MOVE + 420;
  const DONE = DOT + 280;
  const END = DONE + 600;

  const bar = new KalimaBar();
  bar.tone = "ai";
  bar.stay = true;
  barSlot.append(bar.el);
  let phase: BarPhase = "hidden";
  const setBar = (p: BarPhase) => {
    if (p !== phase) {
      phase = p;
      bar.set(p);
    }
  };

  let hA = 0;
  let hB = 0;
  /** Lay the text out as the raw take (A) or the clean sentence (B). */
  const layout = (mode: "A" | "B") => {
    for (const w of words) {
      w.el.style.position = "";
      w.el.style.left = "";
      w.el.style.top = "";
      w.el.style.transform = "";
      const gone = mode === "B" ? w.kind === "drop" : w.kind === "add";
      w.el.style.display = gone ? "none" : "";
      if (w.from && w.to) {
        w.from.style.display = mode === "A" ? "" : "none";
        w.to.style.display = mode === "B" ? "" : "none";
      }
    }
  };
  const measure = () => {
    text.style.height = "";
    const base = text.getBoundingClientRect();
    const at = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top };
    };
    layout("A");
    hA = text.getBoundingClientRect().height;
    for (const w of words) if (w.kind !== "add") w.a = at(w.el);
    layout("B");
    hB = text.getBoundingClientRect().height;
    for (const w of words) if (w.kind !== "drop") w.b = at(w.el);
    for (const w of words) if (w.kind === "add") w.a = w.b;
    // The card keeps the raw take's height throughout, so the clean sentence
    // settles inside it and nothing below moves.
    text.style.height = `${Math.max(hA, hB)}px`;
  };

  let lastT = 0;
  const render = (t: number) => {
    lastT = t;
    const g = span(t, GLIDE, GLIDE + GLIDE_MS);
    const glide = g > 0;
    layout(glide ? "B" : "A");

    for (const w of words) {
      const k = span(t, w.mark, w.mark + STRIKE_MS);
      if (w.kind === "drop") {
        w.el.style.setProperty("--strike", outCubic(k).toFixed(3));
        w.el.classList.toggle("struck", k > 0);
        if (glide) {
          // Out of the flow, held where it was, lifting away.
          w.el.style.display = "";
          w.el.style.position = "absolute";
          w.el.style.left = `${w.a.x}px`;
          w.el.style.top = `${w.a.y}px`;
          const out = outCubic(span(t, GLIDE, GLIDE + CLEAR_MS));
          w.el.style.opacity = (1 - out).toFixed(3);
          w.el.style.transform = `translateY(${(-0.35 * out).toFixed(3)}em)`;
          w.el.style.filter = out > 0 && out < 1 ? `blur(${(out * 4).toFixed(2)}px)` : "";
        } else {
          w.el.style.opacity = "";
          w.el.style.filter = "";
        }
        continue;
      }
      if (w.kind === "fix" || w.kind === "cap") {
        // Misheard: a wavy underline first, then the swap.
        const wave = w.kind === "fix" ? clamp01(k * 2) * (1 - span(t, w.mark + 220, w.mark + 420)) : 0;
        w.el.style.setProperty("--wave", wave.toFixed(3));
        const s = span(t, w.mark + (w.kind === "fix" ? 220 : 0), w.mark + (w.kind === "fix" ? 540 : 260));
        if (w.from && w.to) {
          if (!glide) {
            // Both stack in place so the swap can be seen.
            w.to.style.display = "";
            const lift = w.kind === "fix" ? 1 : 0;
            w.from.style.opacity = (1 - outCubic(s * 1.6)).toFixed(3);
            w.from.style.filter = lift && s > 0 && s < 1 ? `blur(${(s * 3).toFixed(2)}px)` : "";
            w.from.style.transform = `translateY(${(-0.3 * outCubic(s) * lift).toFixed(3)}em)`;
            const si = span(s, 0.3, 1);
            w.to.style.opacity = clamp01(si * 1.6).toFixed(3);
            w.to.style.transform = `translateY(${((1 - back(si)) * 0.35 * lift).toFixed(3)}em)`;
          } else {
            w.to.style.opacity = "1";
            w.to.style.transform = "";
          }
        }
      }
      if (w.kind === "add") {
        const d = span(t, DOT, DOT + 460);
        w.el.style.opacity = clamp01(d * 3).toFixed(3);
        w.el.style.transform = `translateY(${((1 - back(d, 2.2)) * -0.6).toFixed(3)}em)`;
        continue;
      }
      // Words that stay glide from the take to the sentence.
      if (glide) {
        const e = outQuint(span(t, MOVE, MOVE + GLIDE_MS));
        const dx = (w.a.x - w.b.x) * (1 - e);
        const dy = (w.a.y - w.b.y) * (1 - e);
        w.el.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
      }
    }
    // Heard grey turns to written ink as it's tidied.
    card.style.setProperty("--heard", (1 - outCubic(span(t, MOVE, MOVE + GLIDE_MS))).toFixed(3));
    setBar(t < START_WORK ? "hidden" : t < DONE ? "work" : "done");
  };

  const settle = () => {
    measure();
    render(lastT);
  };
  measure();
  document.fonts?.ready.then(settle);
  let rt = 0;
  addEventListener("resize", () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(settle);
  });

  if (reducedMotion()) {
    render(END);
    bar.still("done");
    return;
  }
  // The card rises into place as it's reached, then the take is tidied.
  const LEAD = 420;
  playOnce(
    card,
    END + LEAD,
    (t) => {
      const p = span(t, 0, 620);
      card.style.transform = `translateY(${((1 - back(p, 1.25)) * 30).toFixed(2)}px)`;
      card.style.opacity = clamp01(p * 2.4).toFixed(3);
      render(Math.max(0, t - LEAD));
    },
    { threshold: 0.5 },
  );
};
