import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { lan, openBrowser } from "../client/lan";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: at("."),
  resolve: {
    alias: {
      // Shared with the Phaser client: map data, movement, prediction, card text.
      "@client": at("../client/src"),
      // Only for plain number tables (skill and player stats).
      "@server": at("../server/src"),
      "@assets": at("../client/public/assets"),
    },
  },
  server: { ...lan, open: openBrowser, fs: { allow: [at("..")] } },
  preview: lan,
  build: { outDir: at("./dist"), emptyOutDir: true, sourcemap: true, target: "es2022" },
});
