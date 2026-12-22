/**
 * One take, two languages, for the pair you pick. Their message slides in,
 * you're typing, and your reply arrives whole, as a message does. Then a
 * bracket is drawn under each part, naming the language it was heard in.
 * Below, the app's own languages light up once, in a wave from the middle.
 */
import { back, clamp01, clock, loop, outCubic, reducedMotion, span } from "../clock";
import { playOnce } from "./once";
import { pickOne, tour } from "./pick";

/** The first half of the reply, and what its language calls itself. */
const PAIRS: Record<string, { text: string; label: string; rtl?: boolean }> = {
  es: { text: "Sí, mañana a las diez,", label: "en español" },
  ar: { text: "إيه، بكرة الساعة عشرة،", label: "بالعربي", rtl: true },
  hi: { text: "हाँ, कल दस बजे,", label: "हिन्दी में" },
  fr: { text: "Oui, demain à dix heures,", label: "en français" },
};

const SVGNS = "http://www.w3.org/2000/svg";

export const langs = () => {
  const chat = document.querySelector<HTMLElement>("[data-chat]");
  const bubble = chat?.querySelector<HTMLElement>("[data-mixed]");
  const layer = chat?.querySelector<HTMLElement>("[data-brackets]");
  if (!chat || !bubble || !layer) return;
  const typing = document.createElement("div");
  typing.className = "typing";
  typing.setAttribute("aria-hidden", "true");
  typing.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
  bubble.before(typing);
  const runs = [...bubble.querySelectorAll<HTMLElement>("[data-run]")];
  const [first] = runs;
  let pair = "es";

  let paths: SVGPathElement[] = [];
  let tags: HTMLElement[] = [];
  let lastT = 0;

  // Brackets are measured from the words themselves, so they follow the text
  // at every width and in either direction.
  const draw = () => {
    layer.textContent = "";
    paths = [];
    tags = [];
    // Measure the bubble at its real size, not mid-pop.
    const held = bubble.style.transform;
    bubble.style.transform = "none";
    const base = chat.getBoundingClientRect();
    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("width", String(base.width));
    svg.setAttribute("height", String(base.height));
    svg.style.left = "0";
    svg.style.top = "0";
    layer.append(svg);
    for (const run of runs) {
      const rects = [...run.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) continue;
      // Join the pieces on each line, then bracket the widest line (a part may wrap).
      const lines = new Map<number, { left: number; right: number }>();
      for (const r of rects) {
        const k = Math.round(r.top / 4);
        const l = lines.get(k);
        lines.set(k, l ? { left: Math.min(l.left, r.left), right: Math.max(l.right, r.right) } : { left: r.left, right: r.right });
      }
      const widest = [...lines.values()].reduce((a, r) => (r.right - r.left > a.right - a.left ? r : a));
      const x0 = widest.left - base.left + 2;
      const x1 = widest.right - base.left - 2;
      const y = bubble.getBoundingClientRect().bottom - base.top + 10;
      const xm = (x0 + x1) / 2;
      const c = Math.min(14, (x1 - x0) / 4);
      const p = document.createElementNS(SVGNS, "path");
      p.setAttribute(
        "d",
        `M${x0} ${y} C${x0} ${y + 7} ${x0 + 3} ${y + 9} ${x0 + c} ${y + 9} L${xm - 8} ${y + 9} C${xm - 3} ${y + 9} ${xm} ${y + 11} ${xm} ${y + 16} C${xm} ${y + 11} ${xm + 3} ${y + 9} ${xm + 8} ${y + 9} L${x1 - c} ${y + 9} C${x1 - 3} ${y + 9} ${x1} ${y + 7} ${x1} ${y}`,
      );
      p.setAttribute("pathLength", "1");
      p.style.strokeDasharray = "1";
      svg.append(p);
      paths.push(p);
      const tag = document.createElement("span");
      tag.className = "lbl";
      const own = run === first;
      tag.textContent = own ? PAIRS[pair].label : "in English";
      tag.lang = own ? pair : "en";
      tag.style.left = `${xm}px`;
      tag.style.top = `${y + 20}px`;
      layer.append(tag);
      tags.push(tag);
    }
    bubble.style.transform = held;
    // The dots wait where the reply will land: its bottom corner.
    typing.style.top = `${bubble.offsetTop + bubble.offsetHeight - typing.offsetHeight}px`;
    render(lastT);
  };

  const TYPE = 560;
  const SEND = TYPE + 760;
  const BRACKETS = SEND + 520;
  const END = BRACKETS + 1300;

  const theirs = chat.querySelector<HTMLElement>("[data-theirs]")!;
  const render = (t: number) => {
    lastT = t;
    // Their message slides in from its side, then yours pops up from yours.
    const th = span(t, 0, 520);
    theirs.style.opacity = clamp01(th * 2.5).toFixed(3);
    theirs.style.transform = `translateX(${((1 - back(th, 1.3)) * -28).toFixed(2)}px) scale(${(0.92 + 0.08 * outCubic(th)).toFixed(4)})`;
    theirs.style.transformOrigin = "0% 100%";
    // Typing: three dots that rise in turn, then give way to the reply.
    const ty = span(t, TYPE, TYPE + 260);
    const tyOut = span(t, SEND - 120, SEND);
    typing.style.display = t >= SEND ? "none" : "";
    typing.style.opacity = (outCubic(ty) * (1 - tyOut)).toFixed(3);
    typing.style.transform = `scale(${(0.7 + 0.3 * back(ty, 1.8)).toFixed(4)})`;
    [...typing.children].forEach((d, i) => {
      const ph = span(t, TYPE + 200 + i * 120, TYPE + 200 + i * 120 + 360);
      (d as HTMLElement).style.transform = `translateY(${(-Math.sin(Math.PI * ph) * 3).toFixed(2)}px)`;
    });
    const pop = span(t, SEND, SEND + 460);
    bubble.style.visibility = t >= SEND ? "" : "hidden";
    bubble.style.opacity = clamp01(pop * 2.5).toFixed(3);
    bubble.style.transform = `scale(${(0.6 + 0.4 * back(pop, 1.6)).toFixed(4)})`;
    bubble.style.transformOrigin = "100% 100%";
    paths.forEach((p, i) => {
      const k = outCubic(span(t, BRACKETS + i * 220, BRACKETS + i * 220 + 560));
      p.style.strokeDashoffset = (1 - k).toFixed(3);
    });
    tags.forEach((g, i) => {
      const k = span(t, BRACKETS + i * 220 + 300, BRACKETS + i * 220 + 700);
      g.style.opacity = outCubic(k).toFixed(3);
      g.style.transform = `translateX(-50%) translateY(${((1 - outCubic(k)) * 6).toFixed(2)}px)`;
    });
  };

  draw();
  let rt = 0;
  addEventListener("resize", () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(draw);
  });
  document.fonts?.ready.then(draw);
  playOnce(chat, END, render, { threshold: 0.6 });

  const picks = document.querySelector<HTMLElement>("[data-pairs]");
  let stop: (() => void) | null = null;
  if (picks) {
    const pairs = pickOne(picks, (next) => {
      pair = next;
      const p = PAIRS[pair];
      first.textContent = p.text;
      first.lang = pair;
      first.dir = p.rtl ? "rtl" : "ltr";
      bubble.dir = p.rtl ? "rtl" : "ltr";
      stop?.();
      if (reducedMotion()) {
        lastT = END;
        draw();
        return;
      }
      // Only the reply plays again; their message is already there.
      lastT = SEND;
      draw();
      const t0 = clock.now() - SEND;
      stop = loop.add((now) => {
        render(Math.min(now - t0, END));
        return now - t0 < END;
      });
    });
    tour(chat.closest<HTMLElement>("section")!.querySelector<HTMLElement>("[data-langs-demo]") ?? chat, pairs.count, 4400, pairs.go);
  }

  // The app's languages. Kalima means "word", so the stage shows that word in
  // each of them in turn; the names below follow along and pick one on click.
  // It cycles only while on screen, rests while you point at the names, and
  // with reduced motion swaps without the blur.
  const box = document.querySelector<HTMLElement>("[data-tongues]");
  const stage = box?.querySelector<HTMLElement>("[data-tongue-word]");
  const names = [...(box?.querySelectorAll<HTMLButtonElement>("[data-tongues-list] button") ?? [])];
  if (!box || !stage || !names.length) return;
  const calm = reducedMotion();
  const RTL = /^(ar|he)/;
  let at = 0;
  let timer = 0;
  let onScreen = false;
  let held = false;
  const show = (i: number) => {
    if (i === at) return;
    names[at].setAttribute("aria-pressed", "false");
    names[i].setAttribute("aria-pressed", "true");
    at = i;
    const b = names[i];
    const next = document.createElement("span");
    next.lang = b.lang;
    next.dir = RTL.test(b.lang) ? "rtl" : "ltr";
    next.textContent = b.dataset.word ?? "";
    const old = [...stage.children] as HTMLElement[];
    stage.append(next);
    if (calm) {
      old.forEach((o) => o.remove());
      return;
    }
    old.forEach((o) =>
      o
        .animate(
          [
            { opacity: 1, transform: "none", filter: "blur(0)" },
            { opacity: 0, transform: "translateY(-0.18em) scale(0.97)", filter: "blur(10px)" },
          ],
          { duration: 420, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" },
        )
        .finished.then(() => o.remove(), () => o.remove()),
    );
    // In case the animation never runs (a background tab), still clear it.
    old.forEach((o) => setTimeout(() => o.remove(), 700));
    next.animate(
      [
        { opacity: 0, transform: "translateY(0.22em) scale(1.03)", filter: "blur(12px)" },
        { opacity: 1, transform: "none", filter: "blur(0)" },
      ],
      { duration: 620, delay: 90, easing: "cubic-bezier(.2,.9,.25,1)", fill: "backwards" },
    );
  };
  const tick = () => {
    clearTimeout(timer);
    if (!onScreen || held || calm || document.hidden) return;
    timer = window.setTimeout(() => {
      show((at + 1) % names.length);
      tick();
    }, 1800);
  };
  names.forEach((b, i) =>
    b.addEventListener("click", () => {
      show(i);
      tick();
    }),
  );
  const list = names[0].closest("ul")!;
  list.addEventListener("pointerenter", () => ((held = true), tick()));
  list.addEventListener("pointerleave", () => ((held = false), tick()));
  list.addEventListener("focusin", () => ((held = true), tick()));
  list.addEventListener("focusout", () => ((held = false), tick()));
  document.addEventListener("visibilitychange", tick);
  new IntersectionObserver(([e]) => ((onScreen = e.isIntersecting), tick()), { threshold: 0.4 }).observe(box);
};
