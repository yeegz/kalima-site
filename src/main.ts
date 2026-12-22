import "./styles/site.css";
import "./clock";
import { hero } from "./scenes/hero";
import { tidy } from "./scenes/tidy";
import { langs } from "./scenes/langs";
import { styles } from "./scenes/styles";
import { recordings } from "./scenes/recordings";
import { sort } from "./scenes/sort";
import { more } from "./scenes/more";
import { look } from "./scenes/look";
import { nav } from "./scenes/nav";
import { reveal } from "./scenes/reveal";
import { download } from "./scenes/download";

// ?theme=dark|light also swaps the product screenshots to their matching twin.
const forced = document.documentElement.dataset.theme;
if (forced) {
  document.querySelectorAll<HTMLSourceElement>("[data-dark-src]").forEach((src) => {
    const img = src.parentElement?.querySelector<HTMLImageElement>("[data-shot-img]");
    if (!img) return;
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    const target = forced === "dark" ? src.dataset.darkSrc : src.dataset.lightSrc;
    src.remove();
    if (target) img.src = `${base}${target}`;
  });
}

nav();
hero();
tidy();
styles();
sort();
recordings();
langs();
more();
look();
reveal();
download();
