/** Three kinds of recording, each with its own real page. */
import { reducedMotion } from "../clock";
import { pickOne, tour } from "./pick";

export const recordings = () => {
  const box = document.querySelector<HTMLElement>("[data-rec]");
  const tabs = box?.querySelector<HTMLElement>("[data-rec-tabs]");
  if (!box || !tabs) return;
  const panels = [...box.querySelectorAll<HTMLElement>("[data-rec-panel]")];
  // The pages lie on top of each other, so one can cross over into the next
  // and nothing below them moves.
  const show = (p: HTMLElement, on: boolean) => {
    p.hidden = false;
    p.toggleAttribute("data-on", on);
    p.inert = !on;
  };
  let at = 0;
  panels.forEach((p, i) => show(p, i === 0));
  const kinds = pickOne(tabs, (kind) => {
    const to = panels.findIndex((p) => p.dataset.recPanel === kind);
    if (to === at || to < 0) return;
    const way = to > at ? 1 : -1;
    const [from, next] = [panels[at], panels[to]];
    at = to;
    // Read where each is now, so a quick second click carries on from there.
    const was = getComputedStyle(from).opacity;
    const is = getComputedStyle(next).opacity;
    panels.forEach((p) => p.getAnimations({ subtree: true }).forEach((a) => a.cancel()));
    panels.forEach((p, i) => show(p, i === to));
    if (reducedMotion()) return;
    // The captions take turns, so two lines never lie on each other.
    from.querySelector("figcaption")!.animate([{ opacity: 1 }, { opacity: 0, offset: 0.25 }, { opacity: 0 }], { duration: 420 });
    next.querySelector("figcaption")!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: 460 });
    // The old page stays whole underneath while the new one covers it.
    from.animate([{ opacity: was, visibility: "visible" }, { opacity: was, visibility: "visible", offset: 0.6 }, { opacity: 0, visibility: "visible" }], { duration: 420, easing: "linear" });
    next.animate(
      [
        { opacity: is, transform: `translateX(${way * 26}px)` },
        { opacity: 1, offset: 0.55 },
        { opacity: 1, transform: "none" },
      ],
      { duration: 460, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  });
  tour(box, kinds.count, 4200, kinds.go);
};
