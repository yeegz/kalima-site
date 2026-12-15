/**
 * Styles: the same kind of take, written for five kinds of app. The samples are
 * the app's own (handy-fork src/i18n/locales/en/styles.json).
 *
 * The tab's thumb springs to the one you pick; the card takes the app's colour,
 * the new words rise in, and the card's height springs to fit.
 */
import { Spring, back, clamp01, clock, loop, outCubic, reducedMotion, span } from "../clock";
import { playOnce } from "./once";

type Cat = "personal" | "work" | "email" | "ai" | "other";
/** Chrome parts: [kind, text] where kind is "who" (the coloured plate), "b" (name) or "s" (quiet text). */
type Part = ["who" | "b" | "s", string];
const CATS: Record<Cat, { color: string; chrome: Part[]; variants: [string, string][] }> = {
  personal: {
    color: "#34c759",
    chrome: [["who", "L"], ["b", "Lina"]],
    variants: [
      ["Formal", "Hey, are you free for lunch tomorrow? Let’s do 12 if that works for you."],
      ["Casual", "Hey are you free for lunch tomorrow? Let’s do 12 if that works for you"],
      ["Very casual", "hey are you free for lunch tomorrow? let’s do 12 if that works for you"],
    ],
  },
  work: {
    color: "#ff9f0a",
    chrome: [["who", "#"], ["b", "launch"], ["s", "Team chat"]],
    variants: [
      ["Formal", "Hi team, the build is ready for review. Could you take a look before 3?"],
      ["Casual", "Hey team, build is ready for review. Can you look before 3?"],
      ["Just my words", "hey team the build is ready for review can you look before 3"],
    ],
  },
  email: {
    color: "#0a84ff",
    chrome: [["s", "To"], ["b", "Lina"], ["s", "· Launch"]],
    variants: [
      ["Formal", "Hi Lina,\n\nI looked at the draft. Could we move the launch to Thursday?\n\nThanks,\nAdam"],
      ["Friendly", "Hi Lina!\n\nLooked at the draft. Can we move the launch to Thursday?\n\nAdam"],
      ["Short", "Lina, can we move the launch to Thursday? A"],
    ],
  },
  ai: {
    color: "#30b0c7",
    chrome: [["who", "›"], ["b", "Prompt"], ["s", "in your editor"]],
    variants: [
      ["Clear prompt", "Find out why the login test fails in `auth.ts` and fix it.\n- I suspect the token expires too early"],
      ["Clean", "Can you check why the login test fails in `auth.ts`? I think the token expires too early."],
      ["Just my words", "um can you check why the login test fails in auth dot ts I think the token expires too early"],
    ],
  },
  other: {
    color: "#e0b100",
    chrome: [["who", "N"], ["b", "Notes"], ["s", "Tomorrow"]],
    variants: [
      ["Clean", "For tomorrow: call the bank, book the flight to Cairo, renew the domain."],
      ["As a list", "For tomorrow:\n- Call the bank\n- Book the flight to Cairo\n- Renew the domain"],
      ["Just my words", "for tomorrow call the bank book the flight to cairo renew the domain"],
    ],
  },
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/** Words in spans (for the rise), inline code kept whole, line breaks kept. */
const wordNodes = (text: string) => {
  const frag = document.createDocumentFragment();
  for (const p of text.split(/(`[^`]+`|\s+)/).filter(Boolean)) {
    if (/^\s+$/.test(p)) frag.append(p);
    else if (p.startsWith("`")) {
      const w = el("span", "w");
      w.append(el("code", undefined, p.slice(1, -1)));
      frag.append(w);
    } else frag.append(el("span", "w", p));
  }
  return frag;
};

export const styles = () => {
  const tabs = document.querySelector<HTMLElement>("[data-tabs]");
  const section = document.querySelector<HTMLElement>(".styles");
  const stage = document.querySelector<HTMLElement>("[data-style-stage]");
  if (!tabs || !section || !stage) return;
  const buttons = [...tabs.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const thumb = tabs.querySelector<HTMLElement>("[data-thumb]")!;
  const card = stage.querySelector<HTMLElement>("[data-style-card]")!;
  const chrome = stage.querySelector<HTMLElement>("[data-style-chrome]")!;
  const textEl = stage.querySelector<HTMLElement>("[data-style-text]")!;
  const variantsEl = stage.querySelector<HTMLElement>("[data-variants]")!;
  const SHORT: Record<string, string> = { ai: "AI", other: "Other" };

  buttons.forEach((b) => {
    const c = b.dataset.cat as Cat;
    b.style.setProperty("--tab-c", CATS[c].color);
    const label = b.querySelector("span")!;
    label.dataset.long = label.textContent ?? "";
    if (SHORT[c]) label.dataset.short = SHORT[c];
  });
  const fitLabels = () => {
    const small = innerWidth <= 640;
    buttons.forEach((b) => {
      const l = b.querySelector<HTMLElement>("span")!;
      l.textContent = small && l.dataset.short ? l.dataset.short : l.dataset.long!;
    });
  };

  let cat: Cat = "personal";
  let variant = 0;

  // The thumb: two springs, for where it is and how wide.
  const tx = new Spring(0, 260, 26);
  const tw = new Spring(0, 260, 26);
  let thumbRunning = false;
  const paintThumb = () => {
    thumb.style.transform = `translateX(${tx.value.toFixed(2)}px)`;
    thumb.style.width = `${tw.value.toFixed(2)}px`;
  };
  const placeThumb = (instant: boolean) => {
    const b = buttons.find((x) => x.dataset.cat === cat)!;
    tx.target = b.offsetLeft;
    tw.target = b.offsetWidth;
    if (instant || reducedMotion()) {
      tx.snap(tx.target);
      tw.snap(tw.target);
    }
    paintThumb();
    if (thumbRunning || (tx.settled() && tw.settled())) return;
    thumbRunning = true;
    loop.add((_, dt) => {
      const a = tx.step(dt);
      const c = tw.step(dt);
      paintThumb();
      if (a && c) thumbRunning = false;
      return !(a && c);
    });
  };

  const height = new Spring(0, 220, 25);
  let heightRunning = false;
  let wordsAnim: (() => void) | null = null;

  const renderVariants = () => {
    variantsEl.replaceChildren();
    CATS[cat].variants.forEach(([name], i) => {
      const b = el("button", undefined, name);
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(i === variant));
      b.tabIndex = i === variant ? 0 : -1;
      b.addEventListener("click", () => show(cat, i));
      variantsEl.append(b);
    });
  };

  const show = (next: Cat, v: number, first = false, entering = false) => {
    const changedCat = next !== cat || entering;
    cat = next;
    variant = v;
    const c = CATS[cat];
    section.style.setProperty("--cat", c.color);
    card.dataset.cat = cat;
    buttons.forEach((b) => {
      const on = b.dataset.cat === cat;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    stage.setAttribute("aria-labelledby", `tab-${cat}`);
    placeThumb(first);
    const keepFocus = document.activeElement?.closest("[data-variants]") != null;
    renderVariants();
    if (keepFocus) (variantsEl.children[variant] as HTMLElement)?.focus();

    const before = card.getBoundingClientRect().height;
    if (changedCat || first) {
      chrome.replaceChildren(
        ...c.chrome.map(([kind, text]) => el(kind === "b" ? "b" : "span", kind === "who" ? "who" : undefined, text)),
      );
    }
    const words = wordNodes(c.variants[variant][1]);
    if (cat === "personal") {
      const bub = el("div", "bubble-in");
      bub.append(words);
      textEl.replaceChildren(bub);
    } else textEl.replaceChildren(words);
    card.style.height = "";
    const after = card.getBoundingClientRect().height;
    if (first || reducedMotion()) return;

    height.snap(before);
    height.target = after;
    card.style.height = `${before}px`;
    if (!heightRunning) {
      heightRunning = true;
      loop.add((_, dt) => {
        const done = height.step(dt);
        card.style.height = `${height.value.toFixed(2)}px`;
        if (done) {
          card.style.height = "";
          heightRunning = false;
        }
        return !done;
      });
    }

    wordsAnim?.();
    const ws = [...textEl.querySelectorAll<HTMLElement>(".w")];
    const bub = textEl.querySelector<HTMLElement>(".bubble-in");
    const t0 = clock.now();
    const gap = Math.min(22, 420 / Math.max(1, ws.length));
    const total = ws.length * gap + 420;
    const paint = (t: number) => {
      ws.forEach((w, i) => {
        const p = span(t, i * gap, i * gap + 380);
        w.style.opacity = clamp01(p * 1.7).toFixed(3);
        w.style.transform = `translateY(${((1 - back(p)) * 0.45).toFixed(3)}em)`;
      });
      if (bub && changedCat) {
        const p = span(t, 0, 360);
        bub.style.transform = `scale(${(0.9 + 0.1 * back(p, 1.6)).toFixed(4)})`;
        bub.style.transformOrigin = "100% 100%";
        bub.style.opacity = outCubic(p * 2).toFixed(3);
      }
    };
    paint(0);
    wordsAnim = loop.add((now) => {
      const t = now - t0;
      paint(Math.min(t, total));
      return t < total;
    });
  };

  buttons.forEach((b, i) => {
    b.addEventListener("click", () => show(b.dataset.cat as Cat, 0));
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const j = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : d ? (i + d + buttons.length) % buttons.length : -1;
      if (j < 0) return;
      e.preventDefault();
      buttons[j].focus();
      show(buttons[j].dataset.cat as Cat, 0);
    });
  });
  variantsEl.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    show(cat, (variant + d + 3) % 3);
  });

  fitLabels();
  show("personal", 0, true);

  // Entrance: the tab row rises, its thumb sweeps in from the left edge to the
  // first app, and the card comes up with its first sample.
  const body = document.querySelector<HTMLElement>("[data-styles-body]");
  if (body && !reducedMotion()) {
    let swept = false;
    playOnce(
      body,
      900,
      (t) => {
        const r = span(t, 0, 560);
        tabs.style.transform = `translateY(${((1 - back(r, 1.2)) * 18).toFixed(2)}px)`;
        tabs.style.opacity = clamp01(r * 2.5).toFixed(3);
        const c = span(t, 140, 760);
        card.style.transform = `translateY(${((1 - back(c, 1.2)) * 26).toFixed(2)}px) scale(${(0.96 + 0.04 * outCubic(c)).toFixed(4)})`;
        card.style.opacity = clamp01(c * 2.5).toFixed(3);
        if (t > 120 && !swept) {
          swept = true;
          tx.snap(0);
          tw.snap(24);
          placeThumb(false);
          show(cat, variant, false, true);
        }
      },
      { threshold: 0.4 },
    );
  }
  addEventListener("resize", () => {
    fitLabels();
    placeThumb(true);
  });
};
