import { defineConfig } from "vite";

// Served from GitHub Pages at yousofselim.com/kalima-site/.
export default defineConfig({
  base: "/kalima-site/",
  server: { host: "127.0.0.1", port: 5190, strictPort: true },
  preview: { host: "127.0.0.1", port: 5191, strictPort: true },
});
