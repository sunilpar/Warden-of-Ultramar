/**
 * Redraws the tile sheet of map 2 larger and cleaner. Run: npm run art
 * Characters and props are made by "npm run figures", the painted maps by "npm run maps", the lobby by "npm run lobby".
 *
 * Reads   ../client/public/assets  (never modified)
 * Writes  public/ink/tiles_*.webp
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, workerData } from "node:worker_threads";

const dir = (p) => fileURLToPath(new URL(p, import.meta.url));
const SRC = dir("../../client/public/assets/");
const OUT = dir("../public/ink/");

const JOBS = [
  { name: "tiles_map2", file: "maps/map1/BIGOBS64sym.png", up: 4, colors: 64 },
];
const INK = [20, 15, 28];
const INK_LUMA = 27;
/** How far each source pixel spreads, in source pixels. Higher is rounder. */
const SPREAD = 0.64;

const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

if (isMainThread) {
  mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  await Promise.all(
    JOBS.filter((j) => !only.length || only.includes(j.name)).map(
      (job) =>
        new Promise((ok, fail) => {
          const w = new Worker(new URL(import.meta.url), { workerData: job });
          w.on("error", fail);
          w.on("exit", (c) => (c ? fail(new Error(job.name + " failed")) : ok()));
        }),
    ),
  );
} else {
  const t = Date.now();
  await scene(workerData);
  console.log(`${workerData.name}  ${((Date.now() - t) / 1000).toFixed(1)}s`);
}

async function load(file) {
  const { data, info } = await sharp(SRC + file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height };
}

function solidColors(f) {
  const out = [];
  for (let i = 0; i < f.d.length; i += 4) if (f.d[i + 3]) out.push([f.d[i], f.d[i + 1], f.d[i + 2]]);
  return out;
}

function kmeans(points, k) {
  const step = Math.max(1, Math.floor(points.length / 20000));
  const pts = points.filter((_, i) => i % step === 0);
  const dist = (a, b) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
  // Farthest-point seeds keep small but important colours: eyes, lenses, trim.
  const seeds = [pts[0]];
  const best = pts.map((p) => dist(p, pts[0]));
  while (seeds.length < k) {
    let m = 0;
    for (let i = 1; i < pts.length; i++) if (best[i] > best[m]) m = i;
    seeds.push(pts[m]);
    for (let i = 0; i < pts.length; i++) best[i] = Math.min(best[i], dist(pts[i], pts[m]));
  }
  let centers = seeds.map((s) => [...s]);
  for (let it = 0; it < 12; it++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let b = 0;
      let bd = Infinity;
      for (let c = 0; c < k; c++) {
        const q = dist(p, centers[c]);
        if (q < bd) [b, bd] = [c, q];
      }
      const s = sum[b];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    centers = centers.map((c, i) => (sum[i][3] ? sum[i].slice(0, 3).map((v) => v / sum[i][3]) : c));
  }
  return centers;
}

/**
 * Enlarges by majority vote. `soft` mixes in the blurred colour, which keeps a
 * little painted variation inside the flat shapes.
 */
function redraw(f, palette, up, soft) {
  const { w, h } = f;
  const k = palette.length;
  const EMPTY = k;
  const label = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!f.d[i * 4 + 3]) { label[i] = EMPTY; continue; }
    let bd = Infinity;
    for (let c = 0; c < k; c++) {
      const p = palette[c];
      const q = 2 * (f.d[i * 4] - p[0]) ** 2 + 4 * (f.d[i * 4 + 1] - p[1]) ** 2 + 3 * (f.d[i * 4 + 2] - p[2]) ** 2;
      if (q < bd) { bd = q; label[i] = c; }
    }
  }
  const isInk = palette.map((p) => luma(...p) < INK_LUMA);
  const boost = palette.map((_, i) => (isInk[i] ? 1.06 : 1)).concat(1.0);
  // Ink becomes one colour; dark greys are lifted so armour does not turn to ink.
  const lift = (p) => { const l = luma(...p); return l < 80 ? p.map((v) => v * (1 + (0.45 * (80 - l)) / 53)) : p; };
  const ink = palette.map((p, i) => (isInk[i] ? p.map((v, j) => v * 0.35 + INK[j] * 0.65) : lift(p)));

  const SS = 2; // supersampling, for clean edges
  const W = w * up;
  const H = h * up;
  const out = Buffer.alloc(W * H * 4);
  const acc = new Float32Array(W * H * 4);
  const votes = new Float32Array(k + 1);
  const g = (d) => Math.exp((-d * d) / (2 * SPREAD * SPREAD));
  const n = up * SS;
  const kern = Array.from({ length: n }, (_, s) => {
    const t = (s + 0.5) / n - 0.5;
    return [-2, -1, 0, 1, 2].map((o) => g(o - t));
  });
  for (let y = 0; y < H * SS; y++) {
    const cy = Math.floor(y / n);
    const ky = kern[y % n];
    for (let x = 0; x < W * SS; x++) {
      const cx = Math.floor(x / n);
      const kx = kern[x % n];
      votes.fill(0);
      let r = 0, gr = 0, b = 0, s = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = cy + dy;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = cx + dx;
          const wgt = ky[dy + 2] * kx[dx + 2];
          if (yy < 0 || yy >= h || xx < 0 || xx >= w) { votes[EMPTY] += wgt; continue; }
          const l = label[yy * w + xx];
          votes[l] += wgt;
          if (l !== EMPTY && !isInk[l]) {
            const o = (yy * w + xx) * 4;
            r += f.d[o] * wgt; gr += f.d[o + 1] * wgt; b += f.d[o + 2] * wgt; s += wgt;
          }
        }
      }
      // Solid or empty first, so many small colours cannot lose to "empty".
      let total = 0;
      for (let c = 0; c < k; c++) total += votes[c];
      if (total < votes[EMPTY]) continue;
      let win = 0;
      let wv = -1;
      for (let c = 0; c < k; c++) if (votes[c] * boost[c] > wv) { wv = votes[c] * boost[c]; win = c; }
      const o = (Math.floor(y / SS) * W + Math.floor(x / SS)) * 4;
      const p = ink[win];
      const m = isInk[win] || s === 0 ? 0 : soft;
      acc[o] += p[0] * (1 - m) + (m ? (r / s) * m : 0);
      acc[o + 1] += p[1] * (1 - m) + (m ? (gr / s) * m : 0);
      acc[o + 2] += p[2] * (1 - m) + (m ? (b / s) * m : 0);
      acc[o + 3]++;
    }
  }
  for (let i = 0; i < W * H; i++) {
    const a = acc[i * 4 + 3];
    if (!a) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, acc[i * 4 + c] / a);
    out[i * 4 + 3] = (a / (SS * SS)) * 255;
  }
  return { d: out, w: W, h: H };
}

// ----------------------------------------------------------------- map tiles

/** Painted tiles: same redraw, but mostly the soft colour so detail survives. */
async function scene(job) {
  const img = await load(job.file);
  for (let i = 3; i < img.d.length; i += 4) img.d[i] = img.d[i] > 127 ? 255 : 0;
  const palette = kmeans(solidColors(img), job.colors);
  const big = redraw(img, palette, job.up, 0.45);
  await sharp(big.d, { raw: { width: big.w, height: big.h, channels: 4 } }).webp({ quality: 92, alphaQuality: 100 }).toFile(`${OUT}${job.name}.webp`);
}
