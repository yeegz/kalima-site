#!/bin/sh
# Renders scripts/og/og.html to public/og.png (1200×630). Needs the dev server
# running (bun run dev) and Google Chrome.
set -e
cd "$(dirname "$0")/.."
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --window-size=1200,630 --virtual-time-budget=3000 \
  --screenshot="$PWD/public/og.png" "http://127.0.0.1:5190/kalima-site/scripts/og/og.html" >/dev/null 2>&1 || true
# Chrome can exit non-zero on teardown after writing the file; check the file.
test -s public/og.png && echo "public/og.png written"
