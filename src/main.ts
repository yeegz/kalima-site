import "./styles/site.css";
import "./clock";
import { hero } from "./scenes/hero";
import { tidy } from "./scenes/tidy";
import { langs } from "./scenes/langs";
import { styles } from "./scenes/styles";
import { nav } from "./scenes/nav";
import { reveal } from "./scenes/reveal";
import { download } from "./scenes/download";

// ?theme=dark also swaps the product screenshot to its dark twin.
const forced = document.documentElement.dataset.theme;
if (forced) {
  const src = document.querySelector<HTMLSourceElement>("[data-dark-src]");
  const img = document.querySelector<HTMLImageElement>("[data-shot-img]");
  if (src && img) {
    src.remove();
    img.src = forced === "dark" ? `${import.meta.env.BASE_URL}img/models-dark.png` : `${import.meta.env.BASE_URL}img/models-light.png`;
  }
}

nav();
hero();
tidy();
langs();
styles();
reveal();
download();
