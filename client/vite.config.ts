import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { lan, openBrowser } from "./lan";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: at("."),
  // Plain number tables of the server (skills, stats, prices), so the texts on the cards are never out of date.
  resolve: { alias: { "@server": at("../server/src") } },
  server: { ...lan, open: openBrowser, fs: { allow: [at("..")] } },
  preview: lan,
  build: { outDir: at("./dist"), emptyOutDir: true, sourcemap: true, target: "es2022" },
});
