# kalima-site

The website for [Kalima](https://github.com/yeegz/kalima), a local speech-to-text app for macOS, Windows and Linux.

Live at **https://yeegz.github.io/kalima-site/**.

Vite + vanilla TypeScript. No framework, no tracking.

```bash
bun install
bun run dev      # http://127.0.0.1:5190/kalima-site/
bun run build    # dist/, fetches the latest release into src/release.json first
```

- Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`); it also rebuilds daily.
- Download buttons link straight to the installers of the latest release, read live from the GitHub API with the build-time copy as fallback.
- `?theme=dark|light` forces a theme; `?freeze` starts the motion clock paused (`window.__kalimaClock.step(ms)`).
- The share card is `scripts/og/og.html`; re-render it with `scripts/og.sh` while the dev server runs.
