/**
 * The hero: real takes in the kinds of app people talk into. An email gets
 * tidied, a message mixes two languages, a prompt in a code editor comes out
 * clear, notes become a list.
 *
 * Each take: the bar opens and listens while what you say drifts up from it,
 * you let go, the bars settle into white diamonds (a wave crest while
 * transcribing, or scattered diamonds swept into line while tidying), it opens
 * to orange with an ink check, and the text lands at the caret word by word. The
 * window changes to the next app, for as long as it's on screen. Choosing an
 * app below the window plays that one take and then rests.
 * The window is sized once for its tallest take, so nothing on the page moves
 * as words land or the app changes.
 *
 * Each take is drawn as a pure function of its time, so it can be stepped
 * frame by frame.
 */
import { KalimaBar, type BarPhase, type BarTone } from "../bar";
import { Thumb } from "./pick";
import { back, clamp01, clock, loop, outCubic, reducedMotion, span } from "../clock";

type Take = {
  label: string;
  title: string;
  tone: BarTone;
  said: string;
  /** What lands. `code` in backticks; \n for line breaks. */
  text: string;
  build: (land: HTMLElement) => HTMLElement;
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/** A chat app: their last message, then your field, where the words land. */
const chat = (time: string, theirs: string, theirsLang: string) => (land: HTMLElement) => {
  const s = el("div", "scene scene-msg");
  const list = el("div", "msg-list");
  const t = el("div", "msg theirs", theirs);
  t.lang = theirsLang;
  t.dir = "auto";
  list.append(el("div", "msg-time", time), t);
  const field = el("div", "msg-field");
  land.classList.add("msg-input");
  land.dir = "auto";
  field.append(land);
  s.append(list, field);
  return s;
};

const TAKES: Take[] = [
  {
    label: "Email",
    title: "New message",
    tone: "ai",
    said: "um hi Lina so I looked at the draft and uh could we move the launch to Thursday thanks",
    text: "Hi Lina,\n\nI looked at the draft. Could we move the launch to Thursday?\n\nThanks,",
    build: (land) => {
      const s = el("div", "scene scene-mail");
      const head = el("div", "mail-head");
      for (const [k, v] of [
        ["To", "Lina Haddad"],
        ["Subject", "Launch date"],
      ]) {
        const row = el("div", "mail-row");
        row.append(el("span", undefined, k), el("b", undefined, v));
        head.append(row);
      }
      land.classList.add("mail-body");
      s.append(head, land);
      return s;
    },
  },
  {
    label: "Message",
    title: "Rahaf",
    tone: "plain",
    said: "أكيد جاية um just running like ten minutes late",
    text: "أكيد جاية، just running ten minutes late.",
    build: chat("Today 19:42", "Are you still coming tonight?", "en"),
  },
  {
    label: "Prompt",
    title: "auth.ts",
    tone: "ai",
    said: "um can you check why the login test fails in auth dot ts I think the token expires too early",
    text: "Find out why the login test fails in `auth.ts` and fix it.\n– I suspect the token expires too early.",
    build: (land) => {
      const s = el("div", "scene scene-code");
      const code = el("pre", "code-lines");
      code.setAttribute("aria-hidden", "true");
      const line = (...parts: [string, string][]) => {
        const l = el("span", "ln");
        for (const [c, t] of parts) l.append(el("span", `t-${c}`, t));
        return l;
      };
      code.append(
        line(["k", "export async function "], ["f", "refresh"], ["p", "(session) {"]),
        line(["p", "  const ttl = "], ["n", "60"], ["c", "  // seconds"]),
        line(["k", "  return "], ["f", "sign"], ["p", "(session.user, ttl)"]),
        line(["p", "}"]),
      );
      const box = el("div", "prompt-box");
      land.classList.add("prompt-input");
      box.append(land);
      s.append(code, box);
      return s;
    },
  },
  {
    label: "Team chat",
    title: "# launch",
    tone: "ai",
    said: "uh quick update the build is green so um we ship at four today",
    text: "Quick update: the build is green, so we ship at 4 today.",
    build: (land) => {
      const s = el("div", "scene scene-team");
      const post = el("div", "team-post");
      const av = el("span", "team-av", "O");
      const body = el("div");
      const who = el("div", "team-who");
      who.append(el("b", undefined, "Omar"), el("span", undefined, "10:14"));
      body.append(who, el("div", undefined, "Where are we on the release?"));
      post.append(av, body);
      const field = el("div", "team-field");
      land.classList.add("team-input");
      field.append(land);
      s.append(post, field);
      return s;
    },
  },
  {
    label: "Notes",
    title: "Notes",
    tone: "ai",
    said: "for the weekend um eggs milk uh coffee beans and call the plumber",
    text: "For the weekend\n• Eggs\n• Milk\n• Coffee beans\n• Call the plumber",
    build: (land) => {
      const s = el("div", "scene scene-notes");
      s.append(el("div", "notes-date", "Saturday, 9:30"));
      land.classList.add("notes-body");
      s.append(land);
      return s;
    },
  },
  {
    label: "Français",
    title: "Maman",
    tone: "plain",
    said: "je suis bien rentré merci beaucoup je t’appelle tout à l’heure",
    text: "Je suis bien rentré, merci beaucoup. Je t’appelle tout à l’heure.",
    build: chat("Today 22:05", "Tu es bien rentré ?", "fr"),
  },
];

const PRESS = 420;
const WORD_MS = 112;
const LAND_MS = 900;
const HOLD = 1600;
const SWAP_MS = 560;

const timeline = (take: Take) => {
  const words = take.said.split(/\s+/).length;
  const release = PRESS + 300 + words * WORD_MS + 150;
  const done = release + (take.tone === "ai" ? 1550 : 1050);
  const land = done + 160;
  const fold = done + 620;
  const end = land + LAND_MS + HOLD;
  return { release, done, land, fold, end };
};

const AR = /[\u0600-\u06FF]/;

/** Each run of one script in its own isolated span, so mixed Arabic and
 *  English keeps its order while words appear one at a time. */
const runFor = (host: HTMLElement, cache: { run: HTMLElement | null; ar: boolean | null }, word: string) => {
  const ar = AR.test(word);
  if (!cache.run || cache.ar !== ar) {
    cache.run = el("span", "run");
    cache.run.dir = ar ? "rtl" : "ltr";
    if (ar) cache.run.lang = "ar";
    if (host.childNodes.length && host.lastChild?.nodeName !== "BR") host.append(" ");
    host.append(cache.run);
    cache.ar = ar;
  } else cache.run.append(" ");
  return cache.run;
};

/** Words in spans (reading order), inline code kept whole, line breaks kept. */
const fill = (land: HTMLElement, text: string) => {
  const words: HTMLElement[] = [];
  const breaks: { br: HTMLElement; before: number }[] = [];
  const cache = { run: null as HTMLElement | null, ar: null as boolean | null };
  land.replaceChildren();
  for (const p of text.split(/(`[^`]+`|\n|[ \t]+)/).filter(Boolean)) {
    if (p === "\n") {
      const br = el("br");
      land.append(br);
      cache.run = null;
      breaks.push({ br, before: words.length });
    } else if (/^[ \t]+$/.test(p)) continue;
    else {
      const w = el("span", "lw");
      if (p.startsWith("`")) w.append(el("code", undefined, p.slice(1, -1)));
      else w.textContent = p;
      runFor(land, cache, p).append(w);
      words.push(w);
    }
  }
  const caret = el("span", "caret");
  land.append(caret);
  // Isolated runs hide their script from dir="auto", so the line takes the
  // direction of its first word: an Arabic-first message reads right to left.
  if (land.dir === "auto") land.dir = AR.test(words[0]?.textContent ?? "") ? "rtl" : "ltr";
  return { words, breaks, caret };
};

export const hero = () => {
  const root = document.querySelector<HTMLElement>("[data-hero]");
  if (!root) return;
  const scenesEl = root.querySelector<HTMLElement>("[data-scenes]")!;
  const titleEl = root.querySelector<HTMLElement>("[data-win-title]")!;
  const saidEl = root.querySelector<HTMLElement>("[data-said]")!;
  const anchor = root.querySelector<HTMLElement>("[data-bar-anchor]")!;
  const live = root.querySelector<HTMLElement>("[data-take-live]")!;
  const headDots = [...document.querySelectorAll<HTMLElement>(".hero .nuqta")];

  const built = TAKES.map((take) => {
    const land = el("p", "landed");
    const scene = take.build(land);
    scene.hidden = true;
    const parts = fill(land, take.text);
    // What was said, in script runs like the landed text.
    const saidLine = el("span");
    const cache = { run: null as HTMLElement | null, ar: null as boolean | null };
    const said = take.said.split(/\s+/).map((w) => {
      const s = el("span", undefined, w);
      runFor(saidLine, cache, w).append(s);
      return s;
    });
    return { take, scene, ...parts, said, saidLine, tl: timeline(take) };
  });
  scenesEl.replaceChildren(...built.map((b) => b.scene));

  const bar = new KalimaBar();
  anchor.append(bar.el);
  const sizeBar = () => {
    const w = root.clientWidth;
    bar.el.style.scale = w < 480 ? "1.05" : w < 760 ? "1.2" : "1.4";
  };
  sizeBar();
  addEventListener("resize", sizeBar);
  let phase: BarPhase = "hidden";
  const setBar = (p: BarPhase) => {
    if (p !== phase) {
      phase = p;
      bar.set(p);
    }
  };

  let current = -1;
  /** Moves the highlight below the window along with the take. */
  let follow: ((i: number) => void) | null = null;
  let auto = true;
  const show = (i: number) => {
    if (i === current) return;
    current = i;
    built.forEach((b, j) => (b.scene.hidden = j !== i));
    const b = built[i];
    follow?.(i);
    titleEl.textContent = b.take.title;
    saidEl.replaceChildren(b.saidLine);
    bar.tone = b.take.tone;
    live.textContent = `${b.take.label}: ${b.take.text.replace(/`/g, "")}`;
  };

  /** Draw take `i` at `t` ms into it. */
  const render = (i: number, t: number) => {
    show(i);
    const { tl, said, words, breaks, caret } = built[i];
    said.forEach((w, k) => {
      const at = PRESS + 260 + k * WORD_MS;
      const inP = outCubic(span(t, at, at + 260));
      const outP = outCubic(span(t, tl.release + 100 + k * 12, tl.release + 400 + k * 12));
      const filler = /^(um|uh|like)$/.test(w.textContent ?? "");
      w.style.opacity = (inP * (1 - outP) * (filler ? 0.6 : 1)).toFixed(3);
      w.style.transform = `translateY(${((1 - inP) * 8 - outP * 10).toFixed(2)}px)`;
      w.style.filter = outP > 0 && outP < 1 ? `blur(${(outP * 4).toFixed(2)}px)` : "";
    });
    const per = LAND_MS / words.length;
    let shown = 0;
    words.forEach((w, k) => {
      const a = tl.land + k * per;
      const p = span(t, a, a + 340);
      if (t >= a) shown = k + 1;
      w.style.display = t >= a ? "" : "none";
      w.style.opacity = outCubic(p * 1.6).toFixed(3);
      w.style.transform = `translateY(${((1 - back(p)) * 0.45).toFixed(3)}em)`;
    });
    breaks.forEach(({ br, before }) => (br.style.display = shown > before ? "" : "none"));
    // The caret blinks while you talk, then holds still.
    const blinking = t > 250 && t < tl.release;
    caret.style.opacity = blinking && Math.floor((t - 250) / 530) % 2 ? "0.15" : "1";

    setBar(t < PRESS ? "hidden" : t < tl.release ? "talk" : t < tl.done ? "work" : t < tl.fold ? "done" : "hidden");
  };

  // The headline's full stops fall in as the page opens.
  const dots = (t: number) => {
    const at = 450;
    headDots.forEach((d, k) => {
      const a = at + k * 140;
      const p = span(t, a, a + 520);
      const squash = Math.sin(Math.PI * span(t, a + 200, a + 420)) * 0.18;
      d.style.opacity = clamp01(p * 3).toFixed(3);
      d.style.transform = `translateY(${((1 - back(p, 2.1)) * -0.9).toFixed(3)}em) rotate(45deg) scale(${(1 + squash).toFixed(3)}, ${(1 - squash).toFixed(3)})`;
    });
  };

  // A new app rises in; the window's height springs to fit it.
  const enter = (t: number) => {
    const p = span(t, 0, SWAP_MS);
    const sc = built[current].scene;
    sc.style.opacity = clamp01(p * 1.8).toFixed(3);
    sc.style.transform = p >= 1 ? "" : `translateY(${((1 - back(p, 1.2)) * 14).toFixed(2)}px)`;
    titleEl.style.opacity = clamp01(p * 2).toFixed(3);
  };
  // One height for every take: each scene is measured finished, and the
  // window keeps the tallest, so landing words never push the page.
  const fitHeight = () => {
    scenesEl.style.minHeight = "";
    let tallest = 0;
    const keep = current;
    built.forEach((b, i) => {
      b.scene.hidden = false;
      built.forEach((o, j) => (o.scene.hidden = j !== i));
      const shown = b.words.map((w) => w.style.display);
      const brs = b.breaks.map(({ br }) => br.style.display);
      b.words.forEach((w) => (w.style.display = ""));
      b.breaks.forEach(({ br }) => (br.style.display = ""));
      tallest = Math.max(tallest, scenesEl.getBoundingClientRect().height);
      b.words.forEach((w, k) => (w.style.display = shown[k]));
      b.breaks.forEach(({ br }, k) => (br.style.display = brs[k]));
    });
    built.forEach((o, j) => (o.scene.hidden = j !== keep));
    scenesEl.style.minHeight = `${Math.ceil(tallest)}px`;
  };

  let cancel: (() => void) | null = null;
  let started = false;
  let visible = true;
  let resumeAt = -1;
  const play = (from: number, chain: boolean) => {
    cancel?.();
    auto = chain;
    let i = from;
    let t0 = clock.now();
    // The very first take is already on screen; any other one enters.
    let entering = !(chain && from === 0 && !started);
    let first = !started;
    started = true;
    render(i, 0);
    if (entering) enter(0);
    cancel = loop.add((now) => {
      const t = now - t0;
      if (first) dots(t);
      if (entering) enter(t);
      const { end } = built[i].tl;
      if (t < end) {
        render(i, t);
        return true;
      }
      render(i, end);
      if (auto && visible) {
        i = (i + 1) % built.length;
        if (first) dots(Number.MAX_SAFE_INTEGER);
        first = false;
        t0 = now;
        entering = true;
        render(i, 0);
        enter(0);
        return true;
      }
      // Out of sight: stop here, and carry on with the next take on return.
      resumeAt = (i + 1) % built.length;
      cancel = null;
      return false;
    });
  };

  render(0, 0);
  fitHeight();
  document.fonts?.ready.then(fitHeight);
  let rt = 0;
  addEventListener("resize", () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(fitHeight);
  });

  if (reducedMotion()) {
    render(0, built[0].tl.end);
    bar.stay = true;
    bar.tone = "ai";
    bar.still("done");
    headDots.forEach((d) => {
      d.style.opacity = "1";
      d.style.transform = "rotate(45deg)";
    });
    return;
  }

  const apps = root.querySelector<HTMLElement>("[data-apps]");
  if (apps) {
    const all = [...apps.querySelectorAll<HTMLButtonElement>("button")];
    const thumb = new Thumb(apps);
    follow = (i) => {
      all.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
      thumb.move(all[i]);
    };
    all.forEach((b, i) => b.addEventListener("click", () => ((resumeAt = -1), play(i, false))));
    follow(Math.max(0, current));
  }
  dots(0);
  const go = () => requestAnimationFrame(() => play(0, true));
  // Keep going while the hero is on screen and the tab is open; rest otherwise.
  const resume = () => {
    if (visible && resumeAt >= 0 && !cancel) {
      const at = resumeAt;
      resumeAt = -1;
      play(at, true);
    }
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting && document.visibilityState === "visible";
    resume();
  }).observe(root);
  document.addEventListener("visibilitychange", () => {
    const r = root.getBoundingClientRect();
    visible = document.visibilityState === "visible" && r.bottom > 0 && r.top < innerHeight;
    resume();
  });
  if (document.fonts?.ready) document.fonts.ready.then(go);
  else go();
};
