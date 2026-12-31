import { defineConfig } from "vite";

export default defineConfig({
  // Serve the game's own assets so the lab always shows the current art.
  publicDir: "../../client/public",
  server: { port: 1240, fs: { allow: ["../.."] } },
});
