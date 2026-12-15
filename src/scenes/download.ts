/**
 * Downloads. Pick your computer, then its build; the button then links
 * straight to that installer on the latest release.
 *
 * The latest version comes from GitHub's releases API when the page opens.
 * If GitHub can't be reached, the copy written at build time is used
 * (src/release.json, from scripts/release.mjs). File names follow the
 * release workflow, so a link is right even when a size is unknown.
 *
 * The browser's guess preselects your platform and build. It is marked
 * "Detected" only when the browser actually said so; otherwise the usual
 * build is picked and nothing is claimed.
 */
import release from "../release.json";
import { Spring, loop, reducedMotion } from "../clock";

type OS = "mac" | "win" | "linux";
type Arch = "arm" | "x86";
type Asset = { name: string; size: number };

const REPO = "yeegz/kalima";
const LATEST = `https://github.com/${REPO}/releases/latest`;

/** Installer names, as .github/workflows/release.yml publishes them. */
const NAMES = (v: string) => ({
  mac: { arm: [`Kalima_${v}_aarch64.dmg`], x86: [`Kalima_${v}_x64.dmg`] },
  win: {
    x86: [`Kalima_${v}_x64-setup.exe`, `Kalima_${v}_x64_en-US.msi`],
    arm: [`Kalima_${v}_arm64-setup.exe`, `Kalima_${v}_arm64_en-US.msi`],
  },
  linux: {
    x86: [`Kalima_${v}_amd64.AppImage`, `Kalima_${v}_amd64.deb`, `Kalima-${v}-1.x86_64.rpm`],
    arm: [`Kalima_${v}_aarch64.AppImage`, `Kalima_${v}_arm64.deb`, `Kalima-${v}-1.aarch64.rpm`],
  },
});

const BUILDS: Record<OS, Record<Arch, { title: string; hint: string }>> = {
  mac: { arm: { title: "Apple silicon", hint: "M1 and later" }, x86: { title: "Intel", hint: "Older Macs" } },
  win: { x86: { title: "x64", hint: "Most PCs" }, arm: { title: "ARM64", hint: "Snapdragon and other ARM PCs" } },
  linux: { x86: { title: "x64", hint: "Most PCs" }, arm: { title: "ARM64", hint: "ARM desktops" } },
};
/** The usual build first, as the tiles are laid out. */
const ORDER: Record<OS, Arch[]> = { mac: ["arm", "x86"], win: ["x86", "arm"], linux: ["x86", "arm"] };
const HOW: Record<OS, string> = {
  mac: "Not sure? Apple menu → About This Mac. “Chip” means Apple silicon.",
  win: "Not sure? Settings → System → About, under “System type”.",
  linux: "Not sure? Run uname -m. aarch64 means ARM64.",
};
const REQS: Record<OS, string> = {
  mac: "macOS 10.15 or later",
  win: "Windows 10 or 11",
  linux: "Ubuntu 22.04, Debian 12, Fedora and more",
};
const PLATFORM: Record<OS, string> = { mac: "Mac", win: "Windows", linux: "Linux" };
const KIND = (name: string) =>
  name.endsWith(".msi")
    ? ".msi"
    : name.endsWith(".deb")
      ? ".deb"
      : name.endsWith(".rpm")
        ? ".rpm"
        : name.endsWith(".AppImage")
          ? "AppImage"
          : name.endsWith(".exe")
            ? "installer"
            : ".dmg";

const mb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;
const arrows = (e: KeyboardEvent) =>
  ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 0;

type UAData = {
  getHighEntropyValues?(hints: string[]): Promise<{ architecture?: string }>;
};

/** What the browser says about the computer. `sure` only when it said so plainly. */
const sniff = async (): Promise<{ os: OS | "phone"; arch: Arch | null; sure: boolean }> => {
  const ua = navigator.userAgent;
  let os: OS | "phone" = "mac";
  if (/iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) os = "phone";
  else if (/Windows/i.test(ua)) os = "win";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "mac";
  else if (/Linux|X11|CrOS/i.test(ua)) os = "linux";

  // Chromium browsers answer directly.
  const uad = (navigator as Navigator & { userAgentData?: UAData }).userAgentData;
  if (uad?.getHighEntropyValues) {
    try {
      const v = await uad.getHighEntropyValues(["architecture"]);
      if (v.architecture === "arm") return { os, arch: "arm", sure: true };
      if (v.architecture === "x86") return { os, arch: "x86", sure: true };
    } catch {
      /* fall through */
    }
  }
  if (/ARM64|aarch64/i.test(ua)) return { os, arch: "arm", sure: true };
  // Safari and Firefox on a Mac say "Intel" in the user agent either way;
  // the graphics chip's name tells them apart.
  if (os === "mac") {
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      const r = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
      if (/Apple M\d/i.test(r)) return { os, arch: "arm", sure: true };
      if (/Intel|AMD|Radeon/i.test(r)) return { os, arch: "x86", sure: true };
    } catch {
      /* ignore */
    }
  }
  if (os === "linux" && /x86_64/.test(ua)) return { os, arch: "x86", sure: true };
  return { os, arch: null, sure: false };
};

type Source = { version: string; notes: string; sizes: Map<string, number> };

/** The build-time copy, used until (or instead of) the live answer. */
const fromBuild = (): Source => {
  const sizes = new Map<string, number>();
  for (const f of Object.values(release.files as Record<string, Asset | null>)) if (f) sizes.set(f.name, f.size);
  return { version: release.version, notes: release.notes, sizes };
};

const fromGitHub = async (): Promise<Source | null> => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: "application/vnd.github+json" },
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const rel = (await res.json()) as { tag_name: string; html_url: string; assets: Asset[] };
    const version = String(rel.tag_name).replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
    return { version, notes: rel.html_url, sizes: new Map(rel.assets.map((a) => [a.name, a.size])) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const download = async () => {
  let src = fromBuild();
  const fileUrl = (name: string) => `https://github.com/${REPO}/releases/download/v${src.version}/${name}`;
  const filesFor = (os: OS, arch: Arch) => NAMES(src.version)[os][arch];

  const seen = await sniff();
  const phone = seen.os === "phone";
  let os: OS = phone ? "mac" : (seen.os as OS);
  const pick: Record<OS, Arch> = { mac: "arm", win: "x86", linux: "x86" };
  if (!phone && seen.arch) pick[seen.os as OS] = seen.arch;

  const card = document.querySelector<HTMLElement>("[data-dl-card]");
  const group = card?.querySelector<HTMLElement>("[data-platforms]");
  const main = card?.querySelector<HTMLAnchorElement>('[data-dl="main"]');
  const meta = card?.querySelector<HTMLElement>("[data-dl-meta]");
  const alt = card?.querySelector<HTMLElement>("[data-dl-alt]");
  const reqs = document.querySelector<HTMLElement>("[data-reqs]");
  const osButtons = group ? [...group.querySelectorAll<HTMLButtonElement>("[data-os]")] : [];

  const setLink = (a: HTMLAnchorElement, name: string) => {
    a.href = fileUrl(name);
    a.setAttribute("download", name);
  };

  // Hero: your computer and build, straight to the file. On a phone there's
  // nothing to install here, so it points to the choices instead.
  const hero = document.querySelector<HTMLAnchorElement>('[data-dl="primary"]');
  const paintHero = () => {
    if (!hero) return;
    const label = hero.querySelector("[data-dl-label]")!;
    if (phone) {
      hero.href = "#download";
      hero.removeAttribute("download");
      label.textContent = "Get it for your computer";
      hero.querySelector(".os-glyph")?.remove();
      return;
    }
    const o = seen.os as OS;
    setLink(hero, filesFor(o, pick[o])[0]);
    label.textContent = `Download for ${PLATFORM[o]}`;
    hero.querySelector("[data-dl-icon]")?.setAttribute("href", `#os-${o}`);
  };

  // A thumb that slides under the chosen platform.
  const thumb = card?.querySelector<HTMLElement>("[data-plat-thumb]");
  const tx = new Spring(0, 280, 27);
  const tw = new Spring(0, 280, 27);
  let thumbRunning = false;
  const paintThumb = () => {
    if (!thumb) return;
    thumb.style.transform = `translateX(${tx.value.toFixed(2)}px)`;
    thumb.style.width = `${tw.value.toFixed(2)}px`;
  };
  const moveThumb = (instant: boolean) => {
    const b = osButtons.find((x) => x.dataset.os === os);
    if (!b) return;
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
      thumbRunning = !(a && c);
      return thumbRunning;
    });
  };

  // The build: a small chip that opens a menu of this platform's builds.
  const chip = card?.querySelector<HTMLButtonElement>("[data-build-chip]");
  const chipLabel = chip?.querySelector<HTMLElement>("[data-build-label]");
  const menu = card?.querySelector<HTMLElement>("[data-build-menu]");
  let items: HTMLButtonElement[] = [];
  const buildMenu = () => {
    if (!menu) return;
    items = ORDER[os].map((arch) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "menuitemradio");
      b.dataset.arch = arch;
      const text = document.createElement("span");
      text.className = "bm-text";
      const t = document.createElement("span");
      t.className = "bm-title";
      t.textContent = BUILDS[os][arch].title;
      if (seen.sure && seen.os === os && seen.arch === arch) {
        const d = document.createElement("span");
        d.className = "bm-detected";
        d.textContent = "This computer";
        t.append(d);
      }
      const h = document.createElement("span");
      h.className = "bm-hint";
      h.textContent = BUILDS[os][arch].hint;
      text.append(t, h);
      const check = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      check.setAttribute("viewBox", "0 0 16 16");
      check.setAttribute("class", "bm-check");
      check.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M3.5 8.4 6.6 11.4 12.6 4.8");
      check.append(path);
      b.append(text, check);
      b.addEventListener("click", () => {
        pick[os] = arch;
        paint();
        closeMenu(true);
      });
      return b;
    });
    const how = document.createElement("p");
    how.className = "bm-how";
    how.textContent = HOW[os];
    menu.replaceChildren(...items, how);
  };
  const isOpen = () => chip?.getAttribute("aria-expanded") === "true";
  const openMenu = () => {
    if (!chip || !menu) return;
    chip.setAttribute("aria-expanded", "true");
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("open"));
    (items.find((x) => x.dataset.arch === pick[os]) ?? items[0])?.focus();
  };
  const closeMenu = (focusChip = false) => {
    if (!chip || !menu || !isOpen()) return;
    chip.setAttribute("aria-expanded", "false");
    menu.classList.remove("open");
    setTimeout(() => {
      if (!isOpen()) menu.hidden = true;
    }, 180);
    if (focusChip) chip.focus();
  };
  chip?.addEventListener("click", () => (isOpen() ? closeMenu() : openMenu()));
  chip?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu();
    }
  });
  menu?.addEventListener("keydown", (e) => {
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === "Tab") closeMenu();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const d = e.key === "ArrowDown" ? 1 : -1;
      items[(i + d + items.length) % items.length]?.focus();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (isOpen() && !menu?.contains(e.target as Node) && !chip?.contains(e.target as Node)) closeMenu();
  });

  const paint = (instant = false) => {
    if (!main || !meta) return;
    const arch = pick[os];
    const [first, ...others] = filesFor(os, arch);
    setLink(main, first);
    main.querySelector("[data-dl-label]")!.textContent = `Download for ${PLATFORM[os]}`;
    main.querySelector("[data-dl-icon]")?.setAttribute("href", `#os-${os}`);
    const size = src.sizes.get(first);
    const news = document.createElement("a");
    news.href = src.notes || LATEST;
    news.textContent = "What’s new";
    news.dataset.notes = "";
    meta.replaceChildren(
      [`Version ${src.version}`, BUILDS[os][arch].title, size ? mb(size) : ""].filter(Boolean).join(" · ") + " · ",
      news,
    );
    if (alt) {
      alt.replaceChildren();
      if (others.length) {
        alt.append("Also as ");
        others.forEach((name, i) => {
          if (i) alt.append(i === others.length - 1 ? " or " : ", ");
          const a = document.createElement("a");
          a.className = "text-link quiet";
          a.textContent = KIND(name);
          setLink(a, name);
          alt.append(a);
        });
      }
    }
    if (chipLabel) chipLabel.textContent = BUILDS[os][arch].title;
    items.forEach((t) => t.setAttribute("aria-checked", String(t.dataset.arch === arch)));
    if (reqs) reqs.textContent = REQS[os];
    osButtons.forEach((b) => {
      const on = b.dataset.os === os;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    moveThumb(instant);
  };

  const choose = (next: OS) => {
    if (next === os) return;
    closeMenu();
    os = next;
    buildMenu();
    paint();
    // The chip's new build name slides in.
    if (!reducedMotion() && chipLabel)
      chipLabel.animate(
        [
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 300, easing: "cubic-bezier(.2,.9,.3,1.1)" },
      );
  };

  osButtons.forEach((b, i) => {
    b.addEventListener("click", () => choose(b.dataset.os as OS));
    b.addEventListener("keydown", (e) => {
      const d = arrows(e);
      if (!d) return;
      e.preventDefault();
      const j = (i + d + osButtons.length) % osButtons.length;
      choose(osButtons[j].dataset.os as OS);
      osButtons[j].focus();
    });
  });
  addEventListener("resize", () => moveThumb(true));

  const notes = () =>
    document.querySelectorAll<HTMLAnchorElement>("[data-notes]").forEach((a) => (a.href = src.notes || LATEST));

  buildMenu();
  paint(true);
  paintHero();
  notes();

  // Then ask GitHub for the newest release and repaint with it.
  const live = await fromGitHub();
  if (live) {
    src = live;
    paint(true);
    paintHero();
    notes();
  }
};
