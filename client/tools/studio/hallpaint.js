import { cover, shoot } from "./kit.js";
import { HALL, hall, loadFont } from "./hall.js";
import { alpha, blast, fbm, glow, rays, rnd, seed } from "./cardpaint.js";

const sheet = (w, h) => { const c = document.createElement("canvas"); [c.width, c.height] = [w, h]; return c.getContext("2d", { willReadFrequently: true }); };
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;

/** Space and a burning world, behind the hangar's mouth. */
export function sky(c, w, h, x, y, r) {
  const g = c.createLinearGradient(0, 0, 0, h);
  for (const [t, k] of [[0, "#0d1030"], [0.45, "#2a2160"], [0.8, "#6a2a62"], [1, "#a83a4a"]]) g.addColorStop(t, k);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const img = c.getImageData(0, 0, w, h);
  const steps = [[60, 34, 110], [96, 40, 120], [170, 58, 110], [240, 110, 80]];
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    const n = fbm(u / r * 0.9 + 3, v / r * 1.6 + 1) + (v / h - 0.5) * 0.25;
    const k = Math.floor((n - 0.46) * 16);
    if (k >= 0) { const s = steps[Math.min(3, k)]; const o = (v * w + u) * 4; for (let i = 0; i < 3; i++) img.data[o + i] = img.data[o + i] * 0.5 + s[i] * 0.5; }
  }
  c.putImageData(img, 0, 0);
  seed(12);
  for (let i = 0; i < 190; i++) { const s = rnd(0.6, 2.4) * r / 260; c.fillStyle = alpha(i % 4 ? "#fff3dc" : "#9fd8ff", rnd(0.5, 1)); c.beginPath(); c.arc(rnd(0, w), rnd(0, h), s, 0, 7); c.fill(); }
  rays(c, x, y, 26, r * 1.0, r * 3.2, "#ff9a4a", 0.16);
  glow(c, x, y, r * 1.7, "#ff7a30", 0.85);
  // The planet in flat tones, cracked with fire
  const p = c.getImageData(Math.floor(x - r - 2), Math.floor(y - r - 2), Math.ceil(r * 2 + 4), Math.ceil(r * 2 + 4));
  const tone = [[58, 22, 44], [112, 40, 48], [176, 66, 44], [226, 110, 52]];
  for (let v = 0; v < p.height; v++) for (let u = 0; u < p.width; u++) {
    const [a, b] = [(u - r - 2) / r, (v - r - 2) / r]; const d = a * a + b * b; if (d > 1) continue;
    const z = Math.sqrt(1 - d); const o = (v * p.width + u) * 4;
    const [sx, sy] = [a / (0.5 + z * 0.5), b / (0.5 + z * 0.5)];
    const n = fbm(sx * 2.6 + 20, sy * 3.4 + 7); const lit = -a * 0.55 - b * 0.5 + z * 0.5 + (n - 0.5) * 0.7;
    let q = tone[Math.max(0, Math.min(3, Math.floor(lit * 3.4 + 0.9)))];
    const crack = Math.abs(fbm(sx * 5 + 40, sy * 5 + 3) - 0.5); if (crack < 0.016) q = [255, 214, 110]; else if (crack < 0.034) q = [255, 122, 36];
    if (d > 0.965) q = [20, 15, 28];
    for (let i = 0; i < 3; i++) p.data[o + i] = q[i]; p.data[o + 3] = 255;
  }
  c.putImageData(p, Math.floor(x - r - 2), Math.floor(y - r - 2));
  // Burning wreckage
  for (const [u, v, s] of [[-1.5, 0.2, 0.1], [1.55, -0.32, 0.075], [1.25, 0.55, 0.05]]) blast(c, x + u * r, y + v * r, s * r, ["#ff6a1c", "#ffb03a", "#fff0b0"], { n: 9, ink: r / 60 });
}

let made;
const build = (fontB64) => { if (!made) { loadFont(bytes(fontB64)); made = hall(); } return made; };

/**
 * The hall in two pictures: all of it, and a sheet with what people can stand behind, cut out of the
 * same drawing. k = pixels per world pixel.
 */
export function drawHall(fontB64, k) {
  const { root, over, lamps, solids, glows } = build(fontB64);
  const [W, H] = [HALL.w * k, HALL.h * k];
  const ppu = HALL.unit * k;
  const main = sheet(W, H);
  const r = 250 * k;
  sky(main, W, HALL.line * k + 40, W * 0.47, 128 * k, 104 * k);
  const ids = new Uint8Array(W * H);
  const [tw, th, rim] = [416 * k / 2, 480 * k / 2, 32];
  for (let ty = 0; ty < H; ty += th) for (let tx = 0; tx < W; tx += tw) {
    const [w, h] = [tw + rim * 2, th + rim * 2];
    const off = [tx + tw / 2 - W / 2, -(H - ty - th - rim)];
    const mid = [(tx + tw / 2 - W / 2) / ppu, 1.5, (ty + th / 2 - H) / ppu / Math.sin(HALL.pitch)];
    const near = lamps.filter((l) => Math.abs(l[0] - mid[0]) < l[3] + 7 && Math.abs(l[2] - mid[2]) < l[3] + 26);
    if (near.length > 24) console.warn(`hall: ${near.length} lamps in one piece`);
    const view = { w, h, ppu, pitch: HALL.pitch, base: 0, off, deep: 70, line: 1.15 * k, plane: 1, blot: 0.5, lit: { key: [-0.55, 0.8, 0.42], sun: "#ffe6c8", shade: "#5a5a9a", rim: "#3a4a80", rimDir: [0.8, 0.5], reach: 17, mid, bias: 0.0009, wob: 0.22, lamps: near } };
    const px = shoot(root, view)[0];
    const part = sheet(w, h);
    part.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
    main.drawImage(part.canvas, rim, rim, tw, th, tx, ty, tw, th);
    const c = cover(root, over.map((o) => o.g), view);
    for (let y = 0; y < th; y++) ids.set(c.subarray((y + rim) * w + rim, (y + rim) * w + rim + tw), (ty + y) * W + tx);
  }
  // Light on the air: lamps, the glow of the burning world, a haze on the floor
  const s = Math.sin(HALL.pitch), co = Math.cos(HALL.pitch);
  const at = ([x, y, z]) => [W / 2 + x * ppu, H + z * s * ppu - y * co * ppu];
  main.globalCompositeOperation = "screen";
  for (const g of glows) { const [x, y] = at(g.p); glow(main, x, y, g.radius * ppu * 0.42, g.colour, 0.34 * g.a); }
  glow(main, W / 2, HALL.line * k, 520 * k, "#ff7a3a", 0.3, 0.55);
  // Shafts from the mouth onto the deck
  for (const [a, b, c, d, o] of [[640, 742, 420, 590, 0.1], [800, 880, 740, 890, 0.08], [930, 1030, 1060, 1230, 0.1]]) { const g = main.createLinearGradient(0, HALL.line * k, 0, 760 * k); g.addColorStop(0, alpha("#ffa060", 0)); g.addColorStop(0.25, alpha("#ffa060", o * 1.6)); g.addColorStop(1, alpha("#ffa060", 0)); main.fillStyle = g; main.filter = `blur(${7 * k}px)`; main.beginPath(); main.moveTo(a * k, HALL.line * k); main.lineTo(b * k, HALL.line * k); main.lineTo(d * k, 760 * k); main.lineTo(c * k, 760 * k); main.fill(); main.filter = "none"; }
  main.globalCompositeOperation = "source-over";
  // Dots in the deep shade, as on a printed page, and a darker rim
  const img = main.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4; const d = img.data; const l = d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11;
    const [u, v] = [(x + y) / (3.2 * k), (x - y) / (3.2 * k)]; const dot = Math.hypot(u - Math.round(u), v - Math.round(v));
    let m = l > 26 && l < 92 && dot < 0.34 * (1 - l / 92) + 0.08 ? 0.72 : 1;
    const e = Math.min(x / k, HALL.w - x / k, (HALL.h - y / k) * 1.1); if (e < 70) m *= 0.55 + 0.45 * (e / 70);
    if (m < 1) { d[o] *= m; d[o + 1] *= m; d[o + 2] *= m * 1.02; }
  }
  main.putImageData(img, 0, 0);

  // Cut-outs, their pen line included
  const cuts = [];
  over.forEach(({ feet }, i) => {
    let [x0, y0, x1, y1] = [W, H, -1, -1];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ids[y * W + x] === i + 1) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return;
    const b = 3; [x0, y0, x1, y1] = [Math.max(0, x0 - b), Math.max(0, y0 - b), Math.min(W - 1, x1 + b), Math.min(H - 1, y1 + b)];
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
    const c = sheet(w, h);
    const d = main.getImageData(x0, y0, w, h);
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ids[y * W + x] === i + 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (inside(x0 + x + u, y0 + y + v)) n++; d.data[(y * w + x) * 4 + 3] = Math.min(255, n * 42); }
    c.putImageData(d, 0, 0);
    cuts.push({ c: c.canvas, w, h, x: x0 / k, y: y0 / k, feet });
  });
  cuts.sort((a, b) => b.h - a.h);
  const AW = 2048; let [px, py, row] = [0, 0, 0];
  for (const q of cuts) { if (px + q.w > AW) { px = 0; py += row + 2; row = 0; } [q.u, q.v] = [px, py]; px += q.w + 2; row = Math.max(row, q.h); }
  const atlas = sheet(AW, py + row);
  for (const q of cuts) atlas.drawImage(q.c, q.u, q.v);
  const raw = (c) => { const d = c.getImageData(0, 0, c.canvas.width, c.canvas.height).data; let t = ""; for (let i = 0; i < d.length; i += 32768) t += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); return btoa(t); };
  return { full: main.canvas.toDataURL("image/png").split(",")[1], atlas: raw(atlas), aw: AW, ah: py + row, cuts: cuts.map(({ u, v, w, h, x, y, feet }) => [u, v, w, h, x, y, feet]), solids, lamps: glows.map((g) => { const [x, y] = at(g.p); return [Math.round(x / k), Math.round(y / k), Math.round(g.radius * HALL.unit * 0.8), g.colour]; }) };
}

