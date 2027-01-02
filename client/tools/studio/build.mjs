/**
 * Character and prop art.
 *   npm run figures                 draw everything, then pack it
 *   npm run figures -- orck tau     only these
 *   npm run figures -- --pack       pack again from art-src/*.aseprite, after editing them by hand
 *
 * Each figure becomes art-src/<name>.aseprite: layer "ink" is the drawing, layer
 * "surface" (hidden) holds the directions the comic light uses. Packing gives
 * public/ink/<name>.webp, <name>.data.webp at half size, and <name>.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { readAse, writeAse } from "./ase.mjs";
import { openStudio } from "./browser.mjs";

const SRC = new URL("../../art-src/", import.meta.url);
const OUT = new URL("../../public/ink/", import.meta.url);
const ALL = ["player", "player_arms", "orck", "tyranid", "tau", "mechanicus", "caster", "chaos", "necron", "props", "big", "chest", "bosschest", "spikes", "aegis", "servos", "magos", "overlord", "bloodsworn", "bloodsworn_demon", "vendor", "stages", "eden", "rome", "portal"];
const args = process.argv.slice(2);
const packOnly = args.includes("--pack");
const names = args.filter((a) => !a.startsWith("-"));
const PAD = 12; // room for outline and halo
const REACH = 21;

function bounds(px, w, h) {
  let [l, t, r, b] = [w, h, -1, -1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 8) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  return r < 0 ? null : { l, t, w: r - l + 1, h: b - t + 1 };
}
function cut(px, w, b) {
  const o = Buffer.alloc(b.w * b.h * 4);
  for (let y = 0; y < b.h; y++) o.set(px.subarray(((b.t + y) * w + b.l) * 4, ((b.t + y) * w + b.l + b.w) * 4), y * b.w * 4);
  return o;
}

async function draw(name) {
  const studio = await openStudio();
  try {
    const { view, dirs, anims, share = {} } = await studio.info(name);
    const frames = [];
    const tags = [];
    for (const dir of dirs ?? [null])
      for (const [anim, n] of anims) {
        if (share[anim]?.[dir]) continue;
        const from = frames.length;
        for (let i = 0; i < n; i++) {
          const raw = await studio.frame(name, dir, anim, i);
          const half = raw.length / 2;
          const b = bounds(raw, view.w, view.h);
          if (!b) throw new Error(`${name} ${anim} ${i} is empty`);
          if (b.l < 1 || b.t < 1 || b.l + b.w > view.w - 1 || b.t + b.h > view.h - 1) console.log(`${name} ${anim}_${dir} ${i} touches the edge of its cell`);
          frames.push({ ms: 90, cels: [0, 1].map((layer) => ({ layer, x: b.l, y: b.t, w: b.w, h: b.h, px: cut(raw.subarray(layer * half, (layer + 1) * half), view.w, b) })) });
        }
        tags.push({ name: dir ? `${anim}_${dir}` : anim, from, to: frames.length - 1 });
      }
    // A direction without drawings of its own uses those of another
    for (const [anim, list] of Object.entries(share)) for (const [dir, other] of Object.entries(list)) tags.push({ ...tags.find((t) => t.name === `${anim}_${other}`), name: `${anim}_${dir}` });
    mkdirSync(SRC, { recursive: true });
    writeFileSync(new URL(`${name}.aseprite`, SRC), writeAse(view.w, view.h, [{ name: "ink", visible: true }, { name: "surface", visible: false }], tags, frames));
    writeFileSync(new URL(`${name}.view.json`, SRC), JSON.stringify(view));
  } finally {
    await studio.close();
  }
}

/** Texels to the silhouette, positive inside. Two-pass chamfer distance. */
function distance(alpha, w, h) {
  const run = (inside) => {
    const d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = alpha[i] > 127 === inside ? 0 : 1e4;
    const relax = (i, x, y, dx, dy, c) => { const [X, Y] = [x + dx, y + dy]; if (X >= 0 && Y >= 0 && X < w && Y < h) d[i] = Math.min(d[i], d[Y * w + X] + c); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; relax(i, x, y, -1, 0, 1); relax(i, x, y, 0, -1, 1); relax(i, x, y, -1, -1, 1.414); relax(i, x, y, 1, -1, 1.414); }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; relax(i, x, y, 1, 0, 1); relax(i, x, y, 0, 1, 1); relax(i, x, y, 1, 1, 1.414); relax(i, x, y, -1, 1, 1.414); }
    return d;
  };
  const [toOut, toIn] = [run(false), run(true)];
  return toOut.map((v, i) => (v > 0 ? v : -toIn[i]));
}

async function pack(name) {
  const ase = readAse(readFileSync(new URL(`${name}.aseprite`, SRC)));
  const view = JSON.parse(readFileSync(new URL(`${name}.view.json`, SRC), "utf8"));
  const ink = ase.layers.findIndex((l) => l.name === "ink");
  const surface = ase.layers.findIndex((l) => l.name === "surface");
  const feet = view.h * (1 - view.base);
  const items = ase.frames.map((f, i) => {
    const c = f.cels.find((o) => o.layer === ink);
    const s = f.cels.find((o) => o.layer === surface);
    const even = (v) => v + (v & 1);
    return { i, c, s, w: even(c.w + PAD * 2), h: even(c.h + PAD * 2) };
  });
  // Shelves, tallest first
  const area = items.reduce((a, f) => a + f.w * f.h, 0);
  const W = [1024, 2048, 4096].find((v) => v * v * 0.9 > area) ?? 4096;
  let [x, y, shelf] = [0, 0, 0];
  for (const f of [...items].sort((a, b) => b.h - a.h)) {
    if (x + f.w > W) { x = 0; y += shelf; shelf = 0; }
    Object.assign(f, { x, y });
    x += f.w;
    shelf = Math.max(shelf, f.h);
  }
  const H = y + shelf + ((y + shelf) & 1);
  const color = Buffer.alloc(W * H * 4);
  const data = Buffer.alloc((W / 2) * (H / 2) * 3, 128);
  for (let i = 0; i < W * H; i++) color.set([20, 15, 28], i * 4);
  for (const f of items) {
    const alpha = new Uint8Array(f.w * f.h);
    for (let r = 0; r < f.c.h; r++) {
      const row = f.c.px.subarray(r * f.c.w * 4, (r + 1) * f.c.w * 4);
      for (let k = 0; k < f.c.w; k++) {
        alpha[(r + PAD) * f.w + k + PAD] = row[k * 4 + 3];
        if (row[k * 4 + 3]) color.set(row.subarray(k * 4, k * 4 + 4), ((f.y + PAD + r) * W + f.x + PAD + k) * 4);
      }
    }
    const d = distance(alpha, f.w, f.h);
    for (let r = 0; r < f.h; r += 2)
      for (let k = 0; k < f.w; k += 2) {
        const o = (((f.y + r) / 2) * (W / 2) + (f.x + k) / 2) * 3;
        const near = (d[r * f.w + k] + d[r * f.w + k + 1] + d[(r + 1) * f.w + k] + d[(r + 1) * f.w + k + 1]) / 4;
        data[o + 2] = Math.round(128 + Math.max(-REACH, Math.min(REACH, near)) * 6);
        const [sx, sy] = [k - PAD - (f.s ? f.s.x - f.c.x : 0), r - PAD - (f.s ? f.s.y - f.c.y : 0)];
        if (f.s && sx >= 0 && sy >= 0 && sx < f.s.w && sy < f.s.h) {
          const p = (sy * f.s.w + sx) * 4;
          if (f.s.px[p + 3]) { data[o] = f.s.px[p]; data[o + 1] = f.s.px[p + 1]; }
        }
      }
  }
  const webp = (buf, w, h, channels, opt, file) => sharp(buf, { raw: { width: w, height: h, channels }, limitInputPixels: false }).webp(opt).toFile(new URL(file, OUT).pathname.replace(/^\/(\w:)/, "$1").replaceAll("%20", " "));
  await Promise.all([
    webp(color, W, H, 4, { quality: 93, alphaQuality: 100, smartSubsample: true, effort: 3 }, `${name}.webp`),
    webp(data, W / 2, H / 2, 3, { lossless: true, effort: 2 }, `${name}.data.webp`),
  ]);
  // Per frame: x, y, w, h in the sheet, then the ground point from its left and top
  const frames = Object.fromEntries(ase.tags.map((t) => [t.name, items.slice(t.from, t.to + 1).map((f) => [f.x, f.y, f.w, f.h, view.w / 2 - f.c.x + PAD, +(feet - f.c.y + PAD).toFixed(1)])]));
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify({ width: W, height: H, ppu: view.ppu, frames }));
  console.log(`${name}: ${items.length} frames, ${W}x${H}`);
}

const queue = names.length ? names : ALL;
// Two at a time: each one drives its own hidden browser window
await Promise.all([0, 1].map(async () => {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const t = Date.now();
    if (!packOnly) await draw(name);
    await pack(name);
    console.log(`${name} took ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
}));
