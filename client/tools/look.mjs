/**
 * Screenshots of the running game, for checking the art:
 *   node tools/look.mjs <out folder> [url] < steps.json
 * Steps: [["wait", ms], ["run", "js"], ["until", "js"], ["key", "KeyW", ms], ["move", x, y], ["click", x, y], ["shot", "name"], ["fps", ms]]
 */
import { readFileSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { browserPath } from "./studio/browser.mjs";

const [out, url = "http://localhost:1234/?demo"] = process.argv.slice(2);
const steps = JSON.parse(readFileSync(0, "utf8"));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--window-size=1600,900"], defaultViewport: { width: 1600, height: 900 } });
try {
  const page = await browser.newPage();
  page.on("console", (m) => ["error", "warn"].includes(m.type()) && console.log("[page]", m.text().slice(0, 900)));
  page.on("pageerror", (e) => console.log("[page]", e.message));
  const began = Date.now();
  await page.goto(url);
  await page.waitForFunction("window.warden?.world.map && window.warden.stage.fade < 0.01", { timeout: 30000 });
  console.log(`loaded in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const [what, a, b] of steps) {
    if (what === "wait") await sleep(a);
    if (what === "run") { const r = await page.evaluate(a); if (r !== undefined) console.log(JSON.stringify(r)); }
    if (what === "until") await page.waitForFunction(a, { timeout: b ?? 30000 });
    if (what === "key") { await page.keyboard.down(a); await sleep(b ?? 50); await page.keyboard.up(a); }
    if (what === "hold") await page.keyboard.down(a);
    if (what === "free") await page.keyboard.up(a);
    if (what === "move") await page.mouse.move(a, b);
    if (what === "down") await page.mouse.down();
    if (what === "up") await page.mouse.up();
    if (what === "click") await page.mouse.click(a, b);
    if (what === "shot") await page.screenshot({ path: `${out}/${a}.jpg`, type: "jpeg", quality: 88 });
    if (what === "fps") console.log("fps", await page.evaluate((ms) => new Promise((done) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t > ms ? done(Math.round((n * 1000) / (performance.now() - t))) : requestAnimationFrame(f); }; requestAnimationFrame(f); }), a));
  }
} finally {
  await browser.close();
}
