// Writes src/release.json from the latest GitHub release, so every download
// button links straight to its installer. Run before each build (prebuild).
import { writeFileSync } from "node:fs";

const res = await fetch("https://api.github.com/repos/yeegz/kalima/releases/latest", {
  headers: {
    accept: "application/vnd.github+json",
    "user-agent": "kalima-site-build",
    // In CI the workflow's token lifts the anonymous rate limit.
    ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
  },
});
if (!res.ok) throw new Error(`GitHub said ${res.status}`);
const rel = await res.json();
const find = (re) => {
  const a = rel.assets.find((x) => re.test(x.name) && !x.name.endsWith(".sig"));
  return a ? { url: a.browser_download_url, size: a.size, name: a.name } : null;
};
const out = {
  version: rel.tag_name.replace(/^v/, ""),
  notes: rel.html_url,
  files: {
    macArm: find(/_aarch64\.dmg$/),
    macIntel: find(/_x64\.dmg$/),
    winX64: find(/_x64-setup\.exe$/),
    winArm: find(/_arm64-setup\.exe$/),
    winX64Msi: find(/_x64_en-US\.msi$/),
    winArmMsi: find(/_arm64_en-US\.msi$/),
    linuxX64: find(/_amd64\.AppImage$/),
    linuxArm: find(/_aarch64\.AppImage$/),
    debX64: find(/_amd64\.deb$/),
    rpmX64: find(/x86_64\.rpm$/),
    debArm: find(/_arm64\.deb$/),
    rpmArm: find(/aarch64\.rpm$/),
  },
};
const missing = Object.entries(out.files).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) console.warn("Not in this release:", missing.join(", "));
writeFileSync(new URL("../src/release.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`release.json: Kalima ${out.version}`);
