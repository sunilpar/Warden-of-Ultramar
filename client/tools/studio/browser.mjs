import { build } from "esbuild";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const BROWSERS = [
  process.env.STUDIO_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];

export function browserPath() {
  const path = BROWSERS.find((p) => p && existsSync(p));
  if (!path) throw new Error("No Edge or Chrome found. Set STUDIO_BROWSER to its path.");
  return path;
}

/** The studio page in a hidden browser window: it needs a graphics card to draw. */
export async function openStudio() {
  const executablePath = browserPath();
  const out = await build({ entryPoints: [fileURLToPath(new URL("./page.js", import.meta.url))], bundle: true, write: false, format: "iife", target: "es2022" });
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage();
  page.on("console", (m) => ["error", "warn"].includes(m.type()) && console.log("[studio]", m.text().slice(0, 1500)));
  page.on("pageerror", (e) => console.log("[studio]", e.message));
  await page.setContent("<!doctype html><title>studio</title>");
  await page.addScriptTag({ content: out.outputFiles[0].text });
  return {
    close: () => browser.close(),
    info: (name) => page.evaluate((n) => window.info(n), name),
    call: (fn, ...args) => page.evaluate((f, a) => window[f](...a), fn, args),
    frame: async (name, dir, anim, i) => Buffer.from(await page.evaluate((...a) => window.frame(...a), name, dir, anim, i), "base64"),
  };
}
