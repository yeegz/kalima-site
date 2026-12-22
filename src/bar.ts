/**
 * Kalima's bar, ported from the app (src/components/shared/KalimaBar.tsx) so the
 * site shows the product's own motion, frame for frame.
 *
 * A 54x8 handle grows into a 140x44 capsule while you talk: ten bars wake from
 * the centre out and carry the voice outward. Letting go snaps them to dots;
 * the capsule settles to 112x32 and one crest runs across the dots while the
 * words are worked on (blue when they are tidied). A tidy that lands fills the
 * capsule blue and draws a check, then it folds back into the handle and fades.
 */
import { clock, loop } from "./clock";

export type BarPhase = "hidden" | "talk" | "work" | "done" | "peek";
export type BarTone = "plain" | "ai";

const BARS = 10;
const MID = (BARS - 1) / 2;
const BASE_BAR_H = 4;
const TALK_RANGE = 32;
const HANDLE = { w: 54, h: 8 };
const TALK = { w: 140, h: 44 };
const WORK = { w: 112, h: 32 };
const STILL = [8, 12, 18, 25, 31, 28, 22, 16, 11, 8];
const REST_MS = 1800;
const FADE_MS = 260;
const FOLD_MS = 180;
const DISMISS_MS = 150;
const SPEAKING_HOLD_MS = 450;
const CREST_MS = 1050;
const INK = [247, 246, 242];
const ACCENT = [255, 106, 26];

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const outCubic = (p: number) => 1 - Math.pow(1 - clamp(p), 3);
const smoothstep = (p: number) => {
  const c = clamp(p);
  return c * c * (3 - 2 * c);
};
const inOutCubic = (p: number) => {
  const c = clamp(p);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
const back = (p: number) => {
  const c1 = 1.3;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};
const mix = (a: number[], b: number[], k: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(" ")})`;

/** A voice-like level: syllables inside phrases, pauses between. */
export const voiceLevel = (t: number, gain = 1) => {
  const phrase = t % 3400;
  if (phrase > 2600) return 0.08 * gain;
  const syl = Math.pow(Math.max(0, Math.sin(t / 95) * 0.5 + 0.5), 1.4);
  return Math.min(1, gain * (0.25 + 0.75 * syl) * (0.75 + 0.25 * Math.sin(t / 700)));
};

type Dim = { w: number; h: number };
type Frame = {
  vis: number;
  w: number;
  h: number;
  scale: number;
  rest: boolean;
  shadow: number;
  fill: number;
  check: number;
  checkO: number;
  goals: number[];
  barO: number[];
  colors: string[];
  turn: number;
};
type Inner = "rest" | "talk" | "work" | "done" | "fold" | "dismiss" | "peek" | "unpeek";

const fromMid = (i: number) => Math.abs(i - MID) / MID;

const frame = (
  phase: Inner,
  tp: number,
  idle: number,
  level: (ms: number) => number,
  tone: BarTone,
  start: Dim,
  stay: boolean,
  speaking = 0,
): Frame => {
  let k = 0;
  let w = HANDLE.w;
  let h = HANDLE.h;
  let scale = 1;
  let fill = 0;
  let check = 0;
  let checkO = 0;
  if (phase === "talk" || phase === "peek") {
    k = back(clamp(tp / 200));
    w = HANDLE.w + (TALK.w - HANDLE.w) * k;
    h = HANDLE.h + (TALK.h - HANDLE.h) * k;
  } else if (phase === "unpeek") {
    k = 1 - outCubic(tp / 200);
    w = HANDLE.w + (TALK.w - HANDLE.w) * k;
    h = HANDLE.h + (TALK.h - HANDLE.h) * k;
  } else if (phase === "work") {
    const e = inOutCubic(tp / 260);
    k = 1;
    w = start.w + (WORK.w - start.w) * e;
    h = start.h + (WORK.h - start.h) * e;
  } else if (phase === "done") {
    const e = outCubic(tp / 160);
    k = 1;
    w = start.w + (WORK.w - start.w) * e;
    h = start.h + (WORK.h - start.h) * e;
    scale = 1 + 0.07 * Math.sin(Math.PI * clamp(tp / 280));
    fill = tone === "ai" ? outCubic(tp / 160) : 0;
    check = outCubic((tp - 60) / 240);
    checkO = clamp((tp - 40) / 80);
  } else if (phase === "fold" || phase === "dismiss") {
    const dur = phase === "fold" ? FOLD_MS : DISMISS_MS;
    const e = outCubic(tp / dur);
    w = start.w + (HANDLE.w - start.w) * e;
    h = start.h + (HANDLE.h - start.h) * e;
    k = 1 - e;
    fill = phase === "fold" && tone === "ai" ? 1 - e : 0;
    check = 1;
    checkO = phase === "fold" ? Math.max(0, 1 - tp / 90) : 0;
  }

  const goals: number[] = [];
  const barO: number[] = [];
  const colors: string[] = [];
  const crest = ((Math.max(0, tp - 220) % CREST_MS) / CREST_MS) * (BARS + 4) - 2;
  for (let i = 0; i < BARS; i++) {
    const d = fromMid(i);
    let goal = BASE_BAR_H;
    let o = 0;
    let ck = 0;
    if (phase === "talk") {
      const wake = tp - 110 - d * 130;
      o = wake > 0 ? Math.min(1, 0.5 + wake / 120) : 0.4 * Math.min(1, k);
      if (wake > 0) {
        const lv = Math.pow(level(tp - d * 140), 0.75);
        const shimmer = 0.78 + 0.14 * Math.sin(tp / 120 + i * 1.9) + 0.08 * Math.sin(tp / 53 + i * 3.7);
        const spread = 1 - 0.3 * d;
        goal = BASE_BAR_H + lv * spread * TALK_RANGE * shimmer;
        goal = Math.max(goal, BASE_BAR_H + speaking * spread * 9 * shimmer);
      }
    } else if (phase === "work") {
      const bump = Math.exp(-Math.pow(i - crest, 2) / 1.5);
      const settled = smoothstep((tp - 190) / 220);
      goal = BASE_BAR_H + 5 * bump * settled;
      o = 0.5 + 0.5 * Math.max(bump * settled, 1 - settled);
      if (tone === "ai") ck = settled * (0.3 + 0.7 * bump);
    } else if (phase === "done") o = Math.max(0, 1 - tp / 90);
    else if (phase === "dismiss") o = Math.max(0, 1 - tp / 110);
    else if (phase === "peek") o = clamp((tp - 60 - d * 130) / 120);
    else if (phase === "unpeek") o = Math.max(0, 1 - tp / 90);
    goals.push(goal);
    barO.push(o);
    colors.push(ck > 0 ? mix(INK, ACCENT, ck) : "");
  }
  const vis =
    phase === "talk"
      ? clamp(tp / 90)
      : phase === "dismiss"
        ? stay
          ? 1
          : 1 - clamp((tp - 80) / (DISMISS_MS - 80))
        : phase !== "rest"
          ? 1
          : 1 - clamp((idle - REST_MS) / FADE_MS);
  return {
    vis,
    w,
    h,
    scale,
    rest: phase === "rest" || ((phase === "fold" || phase === "dismiss" || phase === "unpeek") && k < 0.05),
    shadow: 0.24 * Math.min(1, k),
    fill,
    check,
    checkO,
    goals,
    barO,
    colors,
    turn: phase === "work" ? smoothstep((tp - 120) / 140) : 0,
  };
};

export class KalimaBar {
  readonly el: HTMLDivElement;
  private bars: HTMLSpanElement[] = [];
  private fillEl: HTMLSpanElement;
  private checkEl: SVGSVGElement;
  private checkPath: SVGPathElement;
  private heights = Array(BARS).fill(BASE_BAR_H) as number[];
  private speeds = Array(BARS).fill(0) as number[];
  private lastDim: Dim = { ...HANDLE };
  private phase: BarPhase = "hidden";
  private cancel: (() => void) | null = null;
  tone: BarTone = "plain";
  level: (ms: number) => number = voiceLevel;
  /** Keep the handle on screen after a take instead of fading it. */
  stay = false;

  constructor() {
    this.el = document.createElement("div");
    this.el.className = "kbar";
    this.el.setAttribute("aria-hidden", "true");
    this.el.style.opacity = "0";
    this.el.style.width = `${HANDLE.w}px`;
    this.el.style.height = `${HANDLE.h}px`;
    this.fillEl = document.createElement("span");
    this.fillEl.className = "kbar-fill";
    this.el.append(this.fillEl);
    for (let i = 0; i < BARS; i++) {
      const b = document.createElement("span");
      b.className = "kbar-tick";
      this.bars.push(b);
      this.el.append(b);
    }
    const ns = "http://www.w3.org/2000/svg";
    this.checkEl = document.createElementNS(ns, "svg");
    this.checkEl.setAttribute("class", "kbar-check");
    this.checkEl.setAttribute("width", "16");
    this.checkEl.setAttribute("height", "16");
    this.checkEl.setAttribute("viewBox", "0 0 16 16");
    this.checkPath = document.createElementNS(ns, "path");
    this.checkPath.setAttribute("d", "M3.5 8.4 L6.6 11.3 L12.6 4.9");
    this.checkPath.setAttribute("pathLength", "1");
    this.checkPath.setAttribute("fill", "none");
    this.checkPath.setAttribute("stroke", "currentColor");
    this.checkPath.setAttribute("stroke-width", "2.1");
    this.checkPath.setAttribute("stroke-linecap", "round");
    this.checkPath.setAttribute("stroke-linejoin", "round");
    this.checkEl.append(this.checkPath);
    this.el.append(this.checkEl);
  }

  private paint(f: Frame, hs: number[]) {
    const el = this.el;
    this.lastDim = { w: f.w, h: f.h };
    el.style.opacity = f.vis.toFixed(3);
    el.style.transform = `scale(${((0.92 + 0.08 * f.vis) * f.scale).toFixed(3)})`;
    el.style.width = `${f.w.toFixed(1)}px`;
    el.style.height = `${f.h.toFixed(1)}px`;
    el.style.setProperty("--bar-shadow", f.shadow.toFixed(3));
    // How loud the row is right now, 0–1: the capsule's light follows it.
    let voice = 0;
    for (let i = 0; i < BARS; i++) voice += ((hs[i] - BASE_BAR_H) / TALK_RANGE) * f.barO[i];
    el.style.setProperty("--bar-voice", Math.max(0, Math.min(1, (voice / BARS) * 1.6)).toFixed(3));
    el.toggleAttribute("data-rest", f.rest);
    el.dataset.tone = this.tone;
    el.dataset.phase = this.phase;
    this.bars.forEach((b, i) => {
      const dotness = clamp(1 - (hs[i] - BASE_BAR_H) / 6);
      const barTurn = f.turn * dotness;
      b.style.height = `${hs[i].toFixed(2)}px`;
      b.style.opacity = f.barO[i].toFixed(3);
      b.style.background = f.colors[i];
      b.style.transform = `rotate(${(barTurn * 45).toFixed(1)}deg)`;
      b.style.borderRadius = `${(2 - barTurn).toFixed(2)}px`;
    });
    this.fillEl.style.opacity = f.fill.toFixed(3);
    this.checkEl.style.opacity = f.checkO.toFixed(3);
    this.checkPath.style.strokeDashoffset = (1 - f.check).toFixed(3);
  }

  /** Hold one still picture per phase (reduced motion). */
  still(phase: BarPhase) {
    this.cancel?.();
    this.phase = phase;
    const t = this.tone;
    const flat = Array(BARS).fill(BASE_BAR_H);
    if (phase === "talk") {
      const f = frame("talk", 1200, 0, () => 0, t, TALK, this.stay);
      this.paint({ ...f, barO: f.barO.map(() => 1) }, STILL);
    } else if (phase === "work") {
      const f = frame("work", 400, 0, () => 0, t, WORK, this.stay);
      this.paint({ ...f, barO: f.barO.map(() => 0.9) }, flat);
    } else if (phase === "done") {
      this.paint(frame("done", 400, 0, () => 0, t, WORK, this.stay), flat);
    } else {
      this.paint(frame("rest", 0, this.stay ? 0 : Infinity, () => 0, t, HANDLE, this.stay), flat);
    }
  }

  set(phase: BarPhase) {
    if (phase === this.phase) return;
    const from = this.phase;
    this.phase = phase;
    this.cancel?.();
    this.cancel = null;
    const start = { ...this.lastDim };
    let inner: Inner =
      phase === "hidden"
        ? from === "hidden"
          ? "rest"
          : from === "peek"
            ? "unpeek"
            : from === "talk"
              ? "dismiss"
              : "fold"
        : phase;
    const flat = Array(BARS).fill(BASE_BAR_H);
    if (inner === "rest") {
      if (this.stay) this.paint(frame("rest", 0, 0, () => 0, this.tone, HANDLE, true), flat);
      return;
    }
    if (inner === "work" && from === "talk") {
      for (let i = 0; i < BARS; i++) {
        this.speeds[i] = Math.min(0, this.speeds[i]);
      }
    }
    let t0 = clock.now();
    let restAt = 0;
    let speaking = 0;
    const heard: { t: number; v: number }[] = [];
    const heardAt = (ms: number) => {
      for (let j = heard.length - 1; j >= 0; j--) if (heard[j].t <= ms) return heard[j].v;
      return heard.length ? heard[0].v : 0;
    };
    this.cancel = loop.add((now, dt) => {
      let tp = now - t0;
      if (
        (inner === "fold" && tp >= FOLD_MS) ||
        (inner === "dismiss" && tp >= DISMISS_MS) ||
        (inner === "unpeek" && tp >= 200)
      ) {
        if (inner === "dismiss" && !this.stay) {
          this.paint({ ...frame("rest", 0, Infinity, () => 0, "plain", HANDLE, false), vis: 0 }, flat);
          return false;
        }
        inner = "rest";
        restAt = now;
        t0 = now;
        tp = 0;
      }
      if (inner === "talk") {
        const lv = this.level(tp);
        heard.push({ t: tp, v: lv });
        while (heard.length > 2 && heard[0].t < tp - 500) heard.shift();
        speaking = Math.max(lv, speaking * Math.exp(-dt / SPEAKING_HOLD_MS));
      }
      const f = frame(inner, tp, this.stay ? 0 : now - restAt, heardAt, this.tone, start, this.stay, speaking);
      const hs = this.heights;
      const vs = this.speeds;
      for (let i = 0; i < BARS; i++) {
        const goal = f.goals[i];
        if (inner === "rest") {
          hs[i] = BASE_BAR_H;
          vs[i] = 0;
          continue;
        }
        // A spring, as in the app: stiff going up, softer and fully damped
        // coming down, stepped finely so a late frame stays stable.
        const rising = goal > hs[i];
        const settling = inner === "work" && !rising;
        const stiffness = rising ? 900 : settling ? 460 : 260;
        const damping = rising ? 38 : settling ? 43 : 34;
        let left = Math.min(dt, 64) / 1000;
        while (left > 0) {
          const step = Math.min(left, 1 / 240);
          vs[i] += ((goal - hs[i]) * stiffness - vs[i] * damping) * step;
          hs[i] += vs[i] * step;
          left -= step;
        }
        hs[i] = Math.max(BASE_BAR_H, hs[i]);
        if (hs[i] === BASE_BAR_H && vs[i] < 0) vs[i] = 0;
      }
      this.paint(f, hs);
      if (inner === "rest" && (f.vis <= 0 || this.stay)) return false;
      if (inner === "done" && tp > 420) return false;
      // "peek" holds once open.
      if (inner === "peek" && tp > 700) return false;
      return true;
    });
  }
}
