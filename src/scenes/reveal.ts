/**
 * Entrances that play once, each made for its section.
 *
 * Headings: each section's full stop falls into place like the mark's dots.
 * Private: the "No …" lines step in one after another; the real Home slides in
 * from the right, then a line is traced all the way round it and named.
 * Get: the mark plays like the app's launch (bars squash from the middle out,
 * the dots drop), then the download card rises and the platforms pop in.
 */
import { back, clamp01, outCubic, span } from "../clock";
import { playOnce } from "./once";

const dropDot = (d: HTMLElement, t: number) => {
  const p = span(t, 0, 520);
  const squash = Math.sin(Math.PI * span(t, 200, 420)) * 0.18;
  d.style.opacity = clamp01(p * 3).toFixed(3);
  d.style.transform = `translateY(${((1 - back(p, 2.1)) * -0.9).toFixed(3)}em) rotate(45deg) scale(${(1 + squash).toFixed(3)}, ${(1 - squash).toFixed(3)})`;
};

export const reveal = () => {
  document.querySelectorAll<HTMLElement>("section:not(.hero) h2").forEach((h) => {
    const dots = [...h.querySelectorAll<HTMLElement>(".nuqta")];
    if (!dots.length) return;
    playOnce(h, 420 + dots.length * 160, (t) => dots.forEach((d, i) => dropDot(d, t - 180 - i * 160)), { threshold: 0.8 });
  });

  const shot = document.querySelector<HTMLElement>("[data-shot]");
  const copy = document.querySelector<HTMLElement>("[data-private-copy]");
  if (shot && copy) {
    const img = shot.querySelector<HTMLElement>("[data-shot-img]")!;
    const rect = shot.querySelector<SVGRectElement>(".boundary rect")!;
    const label = shot.querySelector<HTMLElement>(".boundary-label")!;
    const lines = [...copy.querySelectorAll<HTMLElement>(".nos li")];
    playOnce(
      shot,
      2000,
      (t) => {
        const p = span(t, 0, 760);
        img.style.transform = `translateX(${((1 - back(p, 1.15)) * 70).toFixed(2)}px)`;
        img.style.opacity = clamp01(p * 2.2).toFixed(3);
        rect.style.strokeDashoffset = (1 - outCubic(span(t, 520, 1600))).toFixed(4);
        const l = span(t, 1400, 1850);
        label.style.opacity = outCubic(l).toFixed(3);
        label.style.transform = `translateY(calc(-50% + ${((1 - outCubic(l)) * 6).toFixed(2)}px))`;
        lines.forEach((li, i) => {
          const k = span(t, 200 + i * 170, 200 + i * 170 + 460);
          li.style.opacity = clamp01(k * 2).toFixed(3);
          li.style.transform = `translateX(${((1 - back(k, 1.4)) * -22).toFixed(2)}px)`;
        });
      },
      { threshold: 0.3 },
    );
  }

  const plate = document.querySelector<HTMLElement>("[data-plate]");
  if (plate) {
    const dots = [...plate.querySelectorAll<SVGGElement>(".pm-dots > g")];
    const bars = [...plate.querySelectorAll<SVGRectElement>(".pm-bars rect")];
    const centre = [1, 0, 0, 1];
    const card = document.querySelector<HTMLElement>("[data-dl-card]");
    const plats = card ? [...card.querySelectorAll<HTMLElement>("[data-os]")] : [];
    playOnce(
      plate,
      1900,
      (t) => {
        const lift = span(t, 0, 520);
        plate.style.transform = `translateY(${((1 - back(lift, 1.4)) * 18).toFixed(2)}px)`;
        plate.style.opacity = clamp01(lift * 2.5).toFixed(3);
        bars.forEach((b, i) => {
          const a = 260 + centre[i] * 90;
          const p = span(t, a, a + 620);
          b.style.transform = `scaleY(${(p <= 0 ? 0.35 : 0.35 + 0.65 * back(p, 2.2)).toFixed(4)})`;
        });
        dots.forEach((d, i) => {
          const a = 620 + i * 110;
          const p = span(t, a, a + 520);
          d.style.opacity = clamp01(p * 3).toFixed(3);
          d.setAttribute("transform", `translate(0 ${((1 - back(p, 1.9)) * -13).toFixed(2)})`);
        });
        if (card) {
          const c = span(t, 700, 1300);
          card.style.transform = `translateY(${((1 - back(c, 1.2)) * 24).toFixed(2)}px)`;
          card.style.opacity = clamp01(c * 2.5).toFixed(3);
        }
        plats.forEach((b, i) => {
          const k = span(t, 900 + i * 90, 900 + i * 90 + 480);
          b.style.transform = k >= 1 ? "" : `scale(${(0.7 + 0.3 * back(k, 2)).toFixed(4)})`;
          b.style.opacity = clamp01(k * 2.5).toFixed(3);
        });
      },
      { threshold: 0.5 },
    );
  }
};
