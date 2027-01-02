/**
 * Finds stutter: lobby, then map 1, then map 2, each with the demo's fighting.
 *   node tools/bench.mjs [seconds per map]
 * It starts its own page server and browser, and never touches the game server.
 * "script" is time spent in our code per frame; "gap" is the time between frames.
 */
import puppeteer from "puppeteer-core";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { browserPath } from "./studio/browser.mjs";

const seconds = +(process.argv[2] ?? 20);
const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({ root, configFile: root + "vite.config.ts", server: { host: "localhost", port: 5198, open: false, hmr: false, watch: null }, logLevel: "error" });
await server.listen();
const browser = await puppeteer.launch({
  executablePath: browserPath(), headless: true, protocolTimeout: 240000,
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--disable-gpu-shader-disk-cache", "--force_high_performance_gpu"],
  defaultViewport: { width: 1707, height: 960, deviceScaleFactor: 1.5 },
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("[page]", e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && console.log("[page]", m.text().slice(0, 600)));
  await page.evaluateOnNewDocument(() => {
    const b = (window.bench = { frames: [], slow: [], calls: {} });
    // Graphics calls that can block, by name
    const P = WebGL2RenderingContext.prototype;
    for (const name of ["linkProgram", "getProgramParameter", "getProgramInfoLog", "getShaderInfoLog", "getUniformLocation", "getActiveUniform", "texImage2D", "texSubImage2D", "texStorage2D", "generateMipmap", "drawElements", "bufferData"]) {
      const real = P[name];
      P[name] = function (...a) {
        const t = performance.now();
        const r = real.apply(this, a);
        const ms = performance.now() - t;
        const c = (b.calls[name] ??= [0, 0, 0]);
        c[0]++; c[1] += ms; c[2] = Math.max(c[2], ms);
        if (ms > 2) b.slow.push(`${name} ${ms.toFixed(0)}ms`);
        return r;
      };
    }
    const raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    window.requestAnimationFrame = (cb) => raf((now) => {
      const t = performance.now();
      cb(now);
      b.frames.push([now - last, performance.now() - t]);
      last = now;
    });
  });
  const phase = async (name, run) => {
    await page.evaluate(() => window.bench && Object.assign(window.bench, { frames: [], slow: [], calls: {} }));
    const t = Date.now();
    // The same sum every time: when it takes longer, the computer itself is running slower
    const sum = () => page.evaluate(() => { const t = performance.now(); let x = 0; for (let i = 0; i < 2e7; i++) x = (x + i * 7) % 1013; return performance.now() - t + x * 0; }).catch(() => 0);
    await run();
    const speed = await sum();
    const r = await page.evaluate(() => ({ ...window.bench, objects: window.warden ? `${window.warden.stage.fx.group.children.length} effect parts, ${window.warden.world.group.children.length} figure parts, quality ${window.warden.stage.quality.toFixed(2)}, pace ${window.warden.stage.pace}` : "" }));
    const show = (i) => {
      const v = r.frames.map((f) => f[i]).sort((a, b) => a - b);
      const at = (p) => (v[Math.min(v.length - 1, Math.floor(v.length * p))] ?? 0).toFixed(1);
      return `median ${at(0.5)}  99% ${at(0.99)}  worst ${at(1)}  over 25 ms: ${v.filter((x) => x > 25).length}`;
    };
    console.log(`\n== ${name}: ${((Date.now() - t) / 1000).toFixed(1)} s, ${r.frames.length} frames\n  gap     ${show(0)}\n  script  ${show(1)}`);
    const worst = r.frames.map(([gap, script], i) => [gap, script, i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    console.log("  worst   " + worst.map(([gap, script, i]) => `${gap.toFixed(0)} ms (script ${(r.frames[i - 1]?.[1] ?? 0).toFixed(0)}, then ${script.toFixed(0)}) at frame ${i}`).join(", "));
    console.log(`  computer ${speed.toFixed(0)} ms for the test sum, ${r.objects}`);
    console.log("  calls  ", Object.entries(r.calls).filter(([, c]) => c[1] > 1).map(([k, c]) => `${k} ${c[0]}x ${c[1].toFixed(0)}ms (max ${c[2].toFixed(0)})`).join(", "));
    if (r.slow.length) console.log("  slow   ", r.slow.slice(0, 24).join(", "));
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await phase("load", async () => {
    await page.goto("http://localhost:5198/");
    await page.waitForFunction("window.warden?.world.map && document.querySelector('#loading').hidden", { timeout: 120000 });
  });
  await phase("lobby", () => wait(6000));
  for (const map of ["cinder", "breach", "macragge", "cinder"]) {
    await phase(`enter ${map}`, async () => {
      await page.evaluate(async (id) => {
        const { DemoRoom } = await import("/src/demo.ts");
        await window.warden.session.room?.leave();
        window.warden.session.adopt(new DemoRoom(id));
      }, map);
      await page.waitForFunction((id) => window.warden.world.map.id === id && document.querySelector("#loading").hidden, { timeout: 120000 }, map);
    });
    await phase(`fight in ${map}`, () => wait(seconds * 1000));
  }
  // Cost of drawing one picture on the graphics card, without waiting for the screen
  console.log("\ngpu", await page.evaluate(() => {
    const { stage } = window.warden;
    const gl = stage.renderer.getContext();
    const px = new Uint8Array(4);
    const done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    stage.render(); done();
    const t = performance.now();
    for (let i = 0; i < 40; i++) stage.render();
    done();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return `${((performance.now() - t) / 40).toFixed(2)} ms a frame at ${Math.round(stage.quality * 100)}%, ${stage.renderer.info.render.calls} draws, ${ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}`;
  }));
} finally {
  await browser.close();
  await server.close();
}
process.exit(0);
