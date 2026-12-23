/**
 * An hour of talk, sorted. The mark's diamond does the sorting: it leaves the
 * sentence that was said, travels to the notes, and turns into what the
 * sentence was: a point, a tick box, a date, a question.
 *
 * It plays by itself once when you reach it. Each step above it is a button
 * that plays its own part again, and pointing at a sentence or its note shows
 * the other, as the app does. render(p) draws all of it from p alone, 0 to 1.
 */
import { back, clamp01, clock, loop, outCubic, reducedMotion, span } from "../clock";

const NS = "http://www.w3.org/2000/svg";
const LINES = 4;
/** Where each part of the scene starts and ends on the line from 0 to 1. */
const HEAR = [0.02, 0.3];
const SORT = [0.34, 0.74];
const ASK = [0.78, 0.98];

/** Who talks when, along the ribbon: 0 is Priya, 1 is Sam. */
const TURNS = [0, 1, 0, 1];

export const sort = () => {
  const track = document.querySelector<HTMLElement>("[data-sort]");
  const stage = track?.querySelector<HTMLElement>("[data-sort-stage]");
  if (!track || !stage) return;
  const one = <T extends HTMLElement>(q: string) => stage.querySelector<T>(q)!;
  const all = (q: string) => [...stage.querySelectorAll<HTMLElement>(q)];
  const ribbon = one("[data-ribbon]");
  const lines = all("[data-line]");
  const named = all("[data-named]");
  const rows = all("[data-row]");
  const ghosts = all("[data-ghost]");
  const layer = one("[data-carry]");
  const steps = [...track.querySelectorAll<HTMLButtonElement>("[data-step]")];
  const question = one("[data-q]");
  const answer = one("[data-a]");
  const askBar = one("[data-ask]");
  const asked = question.textContent ?? "";
  question.setAttribute("aria-label", asked);

  // The ribbon: Priya's voice above the line, Sam's below, as in the app.
  const COUNT = 72;
  const bars = Array.from({ length: COUNT }, (_, i) => {
    const b = document.createElement("i");
    const turn = Math.floor((i / COUNT) * LINES);
    const within = ((i / COUNT) * LINES) % 1;
    const quiet = within > 0.86;
    const tall = quiet ? 0.1 : 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.61));
    b.dataset.who = String(TURNS[turn]);
    b.style.height = `${(tall * 46).toFixed(1)}%`;
    ribbon.append(b);
    return b;
  });

  // One diamond and one path for each sentence.
  const svg = document.createElementNS(NS, "svg");
  layer.append(svg);
  const carriers = rows.map(() => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("pathLength", "1");
    svg.append(path);
    const dot = document.createElement("span");
    dot.className = "carry-dot";
    layer.append(dot);
    return { path, dot, length: 0 };
  });

  const measure = () => {
    const base = stage.getBoundingClientRect();
    // The stage may be mid-entrance; work in its own, unscaled pixels.
    const k = base.width / stage.offsetWidth || 1;
    svg.setAttribute("width", String(stage.offsetWidth));
    svg.setAttribute("height", String(stage.offsetHeight));
    rows.forEach((row, i) => {
      const from = lines[i].querySelector("[data-key]")!.getBoundingClientRect();
      const to = row.querySelector("[data-mark]")!.getBoundingClientRect();
      const x0 = (from.right - base.left) / k + 9;
      const y0 = (from.top + from.height / 2 - base.top) / k;
      const x1 = (to.left + to.width / 2 - base.left) / k;
      const y1 = (to.top + to.height / 2 - base.top) / k;
      const c = carriers[i];
      // Side by side it bows across; stacked it drops down the margin.
      const across = x1 > x0 + 60;
      const bend = across ? (x1 - x0) * 0.5 : 0;
      c.path.setAttribute(
        "d",
        across
          ? `M${x0} ${y0} C${x0 + bend} ${y0} ${x1 - bend} ${y1} ${x1} ${y1}`
          : `M${x0} ${y0} C${x0 + 26} ${y0 + 70} ${x1 - 10} ${y1 - 90} ${x1} ${y1}`,
      );
      c.length = c.path.getTotalLength();
    });
  };

  let last = 0;
  const render = (p: number) => {
    last = p;
    const hear = span(p, HEAR[0], HEAR[1]);
    bars.forEach((b, i) => {
      const on = clamp01(hear * (COUNT + 6) - i);
      b.style.transform = `scaleY(${(on <= 0 ? 0.06 : 0.06 + 0.94 * back(Math.min(1, on / 3), 1.6)).toFixed(3)})`;
      b.style.opacity = on > 0 ? "1" : "0.35";
    });
    lines.forEach((line, i) => {
      const k = outCubic(span(hear, (i + 0.1) / LINES, (i + 0.75) / LINES));
      line.style.opacity = k.toFixed(3);
      // The marked words reach a little past their line; leave them room.
      line.style.clipPath = k >= 1 ? "" : `inset(-4px ${((1 - k) * 100).toFixed(1)}% -4px -8px)`;
    });

    // Named once, while it listens; the next line already has the name.
    const name = span(hear, 0.56, 0.7);
    named.forEach((b) => b.style.setProperty("--named", outCubic(name).toFixed(3)));

    const each = (SORT[1] - SORT[0]) / LINES;
    rows.forEach((row, i) => {
      const t = span(p, SORT[0] + i * each, SORT[0] + (i + 1) * each);
      const { path, dot, length } = carriers[i];
      const key = lines[i].querySelector<HTMLElement>("[data-key]")!;
      // The words that matter are marked, then the diamond sets off.
      key.style.setProperty("--marked", outCubic(span(t, 0, 0.25)).toFixed(3));
      const go = span(t, 0.18, 0.72);
      const e = go * go * (3 - 2 * go);
      const at = path.getPointAtLength(e * length);
      const land = outCubic(span(t, 0.68, 0.86));
      dot.style.opacity = t <= 0.1 || land >= 1 ? "0" : clamp01((t - 0.1) * 12).toFixed(3);
      dot.style.transform = `translate(${at.x.toFixed(2)}px, ${at.y.toFixed(2)}px) translate(-50%, -50%) rotate(${(45 - 45 * land).toFixed(1)}deg) scale(${(1 + 0.45 * land).toFixed(3)})`;
      // A short tail, gone once it lands.
      path.style.strokeDasharray = `${(0.16 * Math.sin(Math.PI * e)).toFixed(3)} 2`;
      path.style.strokeDashoffset = (-Math.max(0, e - 0.16 * Math.sin(Math.PI * e))).toFixed(3);
      path.style.opacity = go > 0 && go < 1 ? "1" : "0";
      const mark = row.querySelector<HTMLElement>("[data-mark]")!;
      mark.style.opacity = land.toFixed(3);
      const said = outCubic(span(t, 0.72, 1));
      const text = row.querySelector<HTMLElement>("[data-text]")!;
      text.style.clipPath = `inset(0 ${((1 - said) * 100).toFixed(1)}% 0 0)`;
      text.style.opacity = said > 0 ? "1" : "0";
      ghosts[i].style.opacity = (1 - outCubic(span(t, 0.55, 0.75))).toFixed(3);
    });

    const ask = span(p, ASK[0], ASK[1]);
    const typed = Math.round(asked.length * span(ask, 0.02, 0.45));
    question.textContent = asked.slice(0, typed);
    askBar.toggleAttribute("data-typing", typed > 0);
    const a = outCubic(span(ask, 0.55, 0.8));
    answer.style.opacity = a.toFixed(3);
    lines[1].toggleAttribute("data-cited", ask > 0.72);

    const step = p < SORT[0] - 0.02 ? 0 : p < ASK[0] - 0.02 ? 1 : 2;
    steps.forEach((s, i) => {
      s.toggleAttribute("data-on", i === step);
      s.setAttribute("aria-pressed", String(i === step));
    });
  };

  measure();
  const again = () => {
    measure();
    render(last);
  };
  let raf = 0;
  addEventListener("resize", () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(again);
  });
  document.fonts?.ready.then(again);

  // A sentence and what it became point at each other.
  const pair = (i: number, on: boolean) => {
    lines[i].toggleAttribute("data-lit", on);
    rows[i].toggleAttribute("data-lit", on);
  };
  [lines, rows].forEach((set) =>
    set.forEach((el, i) => {
      el.addEventListener("pointerenter", () => pair(i, true));
      el.addEventListener("pointerleave", () => pair(i, false));
    }),
  );

  if (reducedMotion()) {
    render(1);
    steps.forEach((b, i) => b.addEventListener("click", () => render([HEAR[1], SORT[1], 1][i])));
    return;
  }

  /** The whole scene's length; any part takes its share of it. */
  const WHOLE = 10500;
  const PARTS = [
    [0, HEAR[1] + 0.02],
    [SORT[0] - 0.01, SORT[1] + 0.01],
    [ASK[0] - 0.01, 1],
  ];
  let stop: (() => void) | null = null;
  const play = (from: number, to: number) => {
    stop?.();
    render(from);
    const t0 = clock.now();
    stop = loop.add((now) => {
      const p = Math.min(to, from + (now - t0) / WHOLE);
      render(p);
      return p < to;
    });
  };
  render(0);
  let touched = false;
  steps.forEach((b, i) =>
    b.addEventListener("click", () => {
      touched = true;
      measure();
      play(PARTS[i][0], PARTS[i][1]);
    }),
  );
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      io.disconnect();
      if (touched) return;
      measure();
      play(0, 1);
    },
    // Once the top of it is comfortably on screen, whatever its height.
    { rootMargin: "0px 0px -45% 0px" },
  );
  io.observe(stage);
};
