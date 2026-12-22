/**
 * Styles: the same kind of take, written for five kinds of app. The samples are
 * the app's own (handy-fork src/i18n/locales/en/styles.json).
 *
 * The tab's thumb springs to the one you pick; what you said is above,
 * the new words rise in, and the card's height springs to fit.
 */
import { Spring, back, clamp01, clock, loop, outCubic, reducedMotion, span } from "../clock";
import { playOnce } from "./once";
import { Thumb, tour } from "./pick";

type Cat = "personal" | "work" | "email" | "ai" | "other";
/** Chrome parts: [kind, text] where kind is "who" (the coloured plate), "b" (name) or "s" (quiet text). */
type Part = ["who" | "b" | "s", string];
const CATS: Record<Cat, { said: string; chrome: Part[]; variants: [string, string][] }> = {
  personal: {
    said: "um hey are you free for lunch tomorrow let’s do 11 no wait 12 if that works for you",
    chrome: [["who", "L"], ["b", "Lina"]],
    variants: [
      ["Formal", "Hey, are you free for lunch tomorrow? Let’s do 12 if that works for you."],
      ["Casual", "Hey are you free for lunch tomorrow? Let’s do 12 if that works for you"],
      ["Very casual", "hey are you free for lunch tomorrow? let’s do 12 if that works for you"],
    ],
  },
  work: {
    said: "um hey team so the build is ready for review can you like take a look before 3",
    chrome: [["who", "#"], ["b", "launch"], ["s", "Team chat"]],
    variants: [
      ["Professional", "Hey team, the build is ready for review. Could you take a look before 3?"],
      ["Casual", "Hey team, build is ready for review. Can you look before 3?"],
      ["Word for word", "Hey team, so the build is ready for review. Can you like take a look before 3?"],
    ],
  },
  email: {
    said: "hi Sara um so I looked at the draft and I think could we move the launch to Tuesday no sorry Thursday thanks",
    chrome: [["s", "To"], ["b", "Sara"], ["s", "· Launch"]],
    variants: [
      ["Formal", "Hi Sara,\n\nI looked at the draft. Could we move the launch to Thursday?\n\nThanks,\nAlex"],
      ["Friendly", "Hi Sara,\n\nLooked at the draft, and I think we could move the launch to Thursday?\n\nThanks,\nAlex"],
      ["Short", "Sara, I looked at the draft. Could we move the launch to Thursday?"],
    ],
  },
  ai: {
    said: "um so the login page keeps logging people out after like a minute and on phones the button goes off the screen maybe it’s the token I’m not sure and don’t touch the signup page",
    chrome: [["who", "›"], ["b", "Prompt"], ["s", "in your AI app"]],
    variants: [
      ["Full prompt", "Fix the login page, where people are logged out after about a minute and the button runs off the screen on phones.\n\n- Find out why people are logged out so soon. The token may be the cause, so confirm that before changing it.\n- Keep the login button fully visible on phones.\n- Do not change the signup page.\n\nCheck that people stay logged in for longer than a minute and that the whole button shows on a phone."],
      ["Clean", "The login page keeps logging people out after a minute, and on phones the button goes off the screen. Maybe it’s the token, I’m not sure. Don’t touch the signup page."],
      ["Word for word", "So the login page keeps logging people out after like a minute, and on phones the button goes off the screen. Maybe it’s the token, I’m not sure. And don’t touch the signup page."],
    ],
  },
  other: {
    said: "okay so for tomorrow um call the bank book the flight to Cairo and oh yeah renew the domain",
    chrome: [["who", "N"], ["b", "Notes"], ["s", "Tomorrow"]],
    variants: [
      ["Clean", "For tomorrow: call the bank, book the flight to Cairo, renew the domain."],
      ["List", "For tomorrow:\n- Call the bank\n- Book the flight to Cairo\n- Renew the domain"],
      ["Word for word", "Okay, so for tomorrow, call the bank, book the flight to Cairo, and oh yeah, renew the domain."],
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
  const card = stage.querySelector<HTMLElement>("[data-style-card]")!;
  const chrome = stage.querySelector<HTMLElement>("[data-style-chrome]")!;
  const textEl = stage.querySelector<HTMLElement>("[data-style-text]")!;
  const saidEl = stage.querySelector<HTMLElement>("[data-style-said]")!;
  const variantsEl = stage.querySelector<HTMLElement>("[data-variants]")!;
  const SHORT: Record<string, string> = { work: "Work", ai: "AI", other: "Other" };

  buttons.forEach((b) => {
    const c = b.dataset.cat as Cat;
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

  const thumb = new Thumb(tabs);
  const placeThumb = (instant: boolean) => thumb.move(buttons.find((x) => x.dataset.cat === cat)!, instant);
  const pickThumb = new Thumb(variantsEl);

  const height = new Spring(0, 220, 25);
  let heightRunning = false;
  let wordsAnim: (() => void) | null = null;

  const renderVariants = (first: boolean) => {
    variantsEl.replaceChildren(pickThumb.el);
    CATS[cat].variants.forEach(([name], i) => {
      const b = el("button", undefined, name);
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(i === variant));
      b.tabIndex = i === variant ? 0 : -1;
      b.addEventListener("click", () => show(cat, i));
      variantsEl.append(b);
    });
    pickThumb.move(variantsEl.children[variant + 1] as HTMLElement, first);
  };

  const show = (next: Cat, v: number, first = false, entering = false) => {
    const changedCat = next !== cat || entering;
    cat = next;
    variant = v;
    const c = CATS[cat];
    saidEl.textContent = c.said;
    card.dataset.cat = cat;
    buttons.forEach((b) => {
      const on = b.dataset.cat === cat;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    stage.setAttribute("aria-labelledby", `tab-${cat}`);
    placeThumb(first);
    const keepFocus = document.activeElement?.closest("[data-variants]") != null;
    renderVariants(first);
    if (keepFocus) (variantsEl.children[variant + 1] as HTMLElement)?.focus();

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
          thumb.tuck();
          placeThumb(false);
          show(cat, variant, false, true);
        }
      },
      { threshold: 0.4 },
    );
  }
  // Room for the longest sample, so going through them never moves the page.
  const reserve = () => {
    const [c, v] = [cat, variant];
    stage.style.minHeight = "";
    let tallest = 0;
    (Object.keys(CATS) as Cat[]).forEach((k) =>
      CATS[k].variants.forEach((_, i) => {
        show(k, i, true);
        tallest = Math.max(tallest, stage.offsetHeight);
      }),
    );
    stage.style.minHeight = `${Math.ceil(tallest)}px`;
    show(c, v, true);
  };
  reserve();
  document.fonts?.ready.then(reserve);
  let wide = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === wide) return;
    wide = innerWidth;
    fitLabels();
    reserve();
  });
  if (body) tour(body, buttons.length, 3800, (i) => show(buttons[i].dataset.cat as Cat, 0));
};
