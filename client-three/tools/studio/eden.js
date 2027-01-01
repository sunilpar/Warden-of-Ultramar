import * as THREE from "three";
import { ball, box, cap, cone, cyl, horn, lathe, mat, node, plate, put, ring, shell, tube } from "./kit.js";
import { dice, rock } from "./props.js";

/* Macragge: what stands on its hills and squares, and what its invaders brought. */
const colours = () => ({
  marble: mat("#f1ece0", "#d9d2c4", { id: 10 }), marble2: mat("#e2dccf", "#c6bfb2", { id: 11 }), marble3: mat("#cfc8bd", "#b0a99f", { id: 12 }), shade: mat("#8d8992", "#716d7a", { id: 13 }), sooty: mat("#8b827c", "#5f5756", { id: 14 }), dark: mat("#2c2833", "#1d1a24", { id: 5 }),
  gold: mat("#e6ad3c", "#b17422", { id: 15, gloss: 1 }), blue: mat("#2f66c8", "#244c9c", { id: 16 }), blue2: mat("#3f7ade", "#2f5fb4", { id: 17, pattern: 3, freq: 7 }), tile: mat("#cf6a3d", "#a84c2c", { id: 18, pattern: 1, freq: 6 }), tile2: mat("#b5562f", "#8c3e24", { id: 19, pattern: 1, freq: 6 }), plaster: mat("#f0dcb4", "#d6bb8c", { id: 20 }), terra: mat("#d07c48", "#a95a30", { id: 21 }),
  wood: mat("#80522f", "#5b3820", { id: 22, pattern: 2, freq: 8 }), wood2: mat("#9a6a3e", "#704a29", { id: 23, pattern: 2, freq: 9 }), char: mat("#3b3036", "#271f26", { id: 24, pattern: 2, freq: 12 }), iron: mat("#767d8d", "#8d5030", { id: 25, gloss: 1 }), iron2: mat("#565b69", "#7a4229", { id: 26, gloss: 1 }), bone: mat("#e9dcc0", "#c3ad86", { id: 27 }), hazard: mat("#f0b429", "#d3921a", { id: 28, pattern: 6, freq: 4 }), cloth: mat("#b32a1e", "#7d1c18", { id: 29, pattern: 3, freq: 8 }),
  bark: mat("#8a6c4e", "#614932", { id: 40, pattern: 2, freq: 9 }), cyp: mat("#3d7a3c", "#295a34", { id: 41 }), cyp2: mat("#55943f", "#3a7138", { id: 42 }), cyp3: mat("#2c5f38", "#1f4630", { id: 43 }), oliv: mat("#86a358", "#647f45", { id: 44 }), oliv2: mat("#a3bb6c", "#7f9a52", { id: 45 }), oliv3: mat("#64803f", "#4a6334", { id: 46 }), leaf: mat("#5fae3c", "#3f8430", { id: 47 }), leaf2: mat("#86c648", "#5b9a38", { id: 48 }),
  red: mat("#e2382c", "#ad2220", { id: 49 }), white: mat("#fdf8ec", "#e0d6c4", { id: 50 }), violet: mat("#8d6ad8", "#6647ac", { id: 51 }), yellow: mat("#f8c832", "#d29a1e", { id: 52 }), pink: mat("#f08fb0", "#c9628a", { id: 53 }),
  hot: mat("#ff4a12", "#ff9a24", { id: 31, emit: 1, grain: 2 }), ember: mat("#ff8a1a", "#ffd23a", { id: 30, emit: 1, grain: 2 }), glow: mat("#b8ff4a", "#e9ffa0", { id: 32, emit: 1 }),
  // The warp, and the stone it broke through
  black: mat("#43353f", "#2d222c", { id: 54 }), black2: mat("#594852", "#3e303c", { id: 55 }), brass: mat("#d99a3a", "#94591f", { id: 56, gloss: 1 }), void_: mat("#5a0812", "#2c040c", { id: 57, emit: 1, grain: 1.5 }), warp: mat("#d81e1e", "#ff5a2a", { id: 58, emit: 1, grain: 1.2 }), warp2: mat("#ff7a2a", "#ffd25a", { id: 59, emit: 1, grain: 1.2 }), eye: mat("#fff0b0", "#ffffff", { id: 60, emit: 1 }),
});
/** Drawings by name: each is a list of functions that build one. */
function collect(build) {
  const root = node(null);
  const all = {};
  build((name, ...makers) => { all[name] = makers.map((make) => { const g = node(root); make(g); g.visible = false; return g; }); });
  const pose = (name) => (_, i) => { for (const list of Object.values(all)) for (const g of list) g.visible = false; all[name][i].visible = true; };
  return { root, anims: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, [v.length, pose(k)]])) };
}
const TAU = Math.PI * 2;

/** A fluted column standing at p; `whole`: with its capital, else broken off. */
function column(M, g, [x, y, z], h, r, whole = true, seed = 1, stone = M.marble) {
  put(g, box(r * 3, r * 0.5, r * 3, 0.03), M.marble2, [x, y + r * 0.25, z]);
  put(g, lathe([[0, 0], [r * 1.4, 0], [r * 1.45, r * 0.25], [r * 1.15, r * 0.45], [r * 1.05, r * 0.6], [0, r * 0.6]]), stone, [x, y + r * 0.5, z]);
  put(g, cyl(r * 0.84, r, h, 16), stone, [x, y + r + h / 2, z]);
  for (let i = 0; i < 9; i++) { const a = -1.5 + (i / 8) * 3; put(g, box(r * 0.13, h * 0.97, r * 0.1, 0.005), M.marble3, [x + Math.sin(a) * r * 0.93, y + r + h / 2, z + Math.cos(a) * r * 0.93], [-0.02, a, 0]); }
  const top = y + r + h;
  if (!whole) { put(g, rock(seed, r * 0.95, r * 0.6, r * 0.95, 0.35), M.marble2, [x, top, z]); return top; }
  put(g, lathe([[0, 0], [r * 0.9, 0], [r * 1.3, r * 0.5], [0, r * 0.5]]), stone, [x, top, z]);
  for (const s of [-1, 1]) put(g, cyl(r * 0.42, r * 0.42, r * 2.1, 14), M.marble2, [x + s * r * 1.15, top + r * 0.4, z], [Math.PI / 2, 0, 0]);
  put(g, box(r * 3, r * 0.4, r * 2.7, 0.03), M.marble, [x, top + r * 0.95, z]);
  return top + r * 1.15;
}
const drum = (M, g, p, r, len, turn, tilt = 0) => { const d = node(g, p, [0, turn, tilt]); put(d, cyl(r, r, len, 16), M.marble, [0, 0, 0], [0, 0, Math.PI / 2]); for (let i = 0; i < 7; i++) { const a = -0.3 + i * 0.5; put(d, box(len * 0.97, r * 0.12, r * 0.12, 0.004), M.marble3, [0, Math.sin(a) * r * 0.96, Math.cos(a) * r * 0.96]); } put(d, cyl(r * 0.25, r * 0.25, len + 0.01, 10), M.shade, [0, 0, 0], [0, 0, Math.PI / 2]); };
const chunks = (M, g, seed, n, [sx, sz], size, mats) => { const r = dice(seed); for (let i = 0; i < n; i++) { const a = r(0, TAU); const d = Math.sqrt(r(0.3, 1)); const s = r(0.45, 1) * size; const m = mats[i % mats.length]; i % 3 ? put(g, rock(seed + i, s, s * 0.7, s * 0.85, 0.3), m, [Math.cos(a) * d * sx, s * 0.35, Math.sin(a) * d * sz], [0, r(0, 3), 0]) : put(g, box(s * 1.7, s * 0.9, s * 1.1, 0.02), m, [Math.cos(a) * d * sx, s * 0.4, Math.sin(a) * d * sz], [r(-0.3, 0.3), r(0, 3), r(-0.4, 0.4)]); } };
const flames = (M, g, list) => { for (const [x, y, z, h] of list) { put(g, horn([[x, y, z], [x - 0.1 * h, y + h * 0.5, z], [x + 0.12 * h, y + h, z]], h * 0.24), M.hot); put(g, horn([[x + 0.1 * h, y, z + 0.1 * h], [x + 0.16 * h, y + h * 0.3, z + 0.12 * h], [x + 0.04 * h, y + h * 0.62, z + 0.12 * h]], h * 0.15), M.ember); } };
const blobs = (g, seed, list, mats) => list.forEach(([x, y, z, r, q = 0.85], i) => put(g, rock(seed + i, r, r * q, r, 0.14, 2), mats[i % mats.length], [x, y, z]));
/** A robed figure of marble, one and a bit units tall, its feet at the origin. */
function figure(M, g, { head = true, arm = true, sash = true } = {}) {
  put(g, lathe([[0, 0], [0.36, 0], [0.31, 0.3], [0.25, 0.66], [0.23, 0.82], [0, 0.84]]), M.marble);
  for (let i = -3; i <= 3; i++) put(g, tube([[i * 0.055, 0.82, 0.2], [i * 0.075, 0.45, 0.27], [i * 0.1, 0.02, 0.32]], 0.022), M.marble2);
  put(g, box(0.5, 0.48, 0.3, 0.12), M.marble, [0, 1.02, 0]);
  for (const s of [-1, 1]) { put(g, ball(0.12, 0.1, 0.07), M.marble, [s * 0.11, 1.1, 0.13]); put(g, ball(0.13), M.marble, [s * 0.29, 1.17, 0]); }
  if (sash) { put(g, tube([[-0.26, 1.24, 0.08], [0.02, 1.02, 0.2], [0.27, 0.78, 0.12]], 0.07), M.blue); put(g, plate([[-0.3, 0], [0.3, 0], [0.38, -1.05], [-0.38, -1.05]], 0.05), M.blue2, [0, 1.22, -0.2], [0.1, 0, 0]); }
  put(g, cap(0.085, 0.22), M.marble, [0.34, 0.99, 0.04], [0, 0, 0.1]); put(g, cap(0.075, 0.22), M.marble, [0.28, 0.76, 0.16], [0.9, 0, -0.5]);
  if (arm) { put(g, cap(0.085, 0.22), M.marble, [-0.4, 1.28, 0.02], [0, 0, 0.95]); put(g, cap(0.07, 0.22), M.marble, [-0.53, 1.52, 0.02]); put(g, cyl(0.022, 0.022, 2.3, 8), M.gold, [-0.53, 1.15, 0.06]); put(g, cone(0.07, 0.28, 4), M.gold, [-0.53, 2.42, 0.06]); }
  else put(g, rock(4, 0.12, 0.1, 0.12, 0.3), M.marble2, [-0.34, 1.2, 0]);
  if (head) { put(g, cyl(0.08, 0.1, 0.14), M.marble, [0, 1.3, 0]); put(g, ball(0.145, 0.175, 0.155), M.marble, [0, 1.47, 0.01]); put(g, shell(0.165, 0.5), M.marble2, [0, 1.49, -0.03]); put(g, cone(0.03, 0.08, 4), M.marble2, [0, 1.45, 0.16], [0.5, 0, 0]); for (const s of [-1, 1]) put(g, ball(0.022, 0.014, 0.012), M.shade, [s * 0.05, 1.485, 0.142]); put(g, ring(0.16, 0.026), M.gold, [0, 1.53, 0], [1.75, 0, 0]); }
  else put(g, rock(9, 0.1, 0.07, 0.1, 0.3), M.marble2, [0, 1.28, 0]);
}

/** Small things, on a sheet like `props`. */
export function eden() {
  const M = colours();
  return collect((add) => {
    add("column", (g) => { column(M, g, [0, 0, 0], 2.5, 0.26); chunks(M, g, 5, 4, [0.6, 0.5], 0.11, [M.marble2]); },
      (g) => { column(M, g, [0, 0, 0], 1.15, 0.26, false, 7); drum(M, g, [0.68, 0.24, 0.34], 0.24, 0.55, 0.5); chunks(M, g, 8, 7, [0.75, 0.55], 0.14, [M.marble2, M.marble3]); },
      (g) => { column(M, g, [-0.5, 0, -0.1], 0.35, 0.26, false, 9); drum(M, g, [0.1, 0.25, 0.3], 0.25, 0.7, -0.25); drum(M, g, [0.82, 0.24, 0.1], 0.24, 0.5, 0.3, 0.1); put(g, box(0.78, 0.13, 0.7, 0.03), M.marble, [1.15, 0.3, 0.45], [0.2, 0.3, 1.1]); chunks(M, g, 11, 8, [1.0, 0.5], 0.13, [M.marble2, M.marble3]); });
    const plinth = (g, h = 0.8) => { put(g, box(1.2, 0.16, 1.1, 0.03), M.marble3, [0, 0.08, 0]); put(g, box(0.92, h, 0.84, 0.03), M.marble2, [0, 0.16 + h / 2, 0]); put(g, box(1.06, 0.12, 0.98, 0.03), M.marble, [0, 0.2 + h, 0]); put(g, box(0.56, 0.3, 0.03, 0.01), M.blue, [0, 0.2 + h * 0.48, 0.43]); put(g, ring(0.085, 0.022, Math.PI * 1.4), M.gold, [0, 0.22 + h * 0.48, 0.455], [0, 0, -0.63]); return 0.26 + h; };
    add("statue", (g) => figure(M, node(g, [0, plinth(g), 0], [0, -0.25, 0])),
      (g) => { figure(M, node(g, [0, plinth(g), 0], [0, 0.3, 0]), { head: false, arm: false }); const k = node(g, [0.85, 0.15, 0.4], [0.4, 0.6, 1.3]); put(k, ball(0.15, 0.18, 0.16), M.marble); put(k, ring(0.16, 0.026), M.gold, [0, 0.06, 0], [1.6, 0, 0]); chunks(M, g, 15, 7, [1, 0.6], 0.12, [M.marble2]); },
      (g) => { const y = plinth(g, 0.6); for (const s of [-1, 1]) { put(g, box(0.17, 0.12, 0.34, 0.05), M.marble, [s * 0.15, y + 0.06, 0.06]); put(g, cyl(0.09, 0.08, 0.3, 12), M.marble, [s * 0.15, y + 0.24, -0.02]); put(g, rock(20 + s, 0.1, 0.08, 0.1, 0.3), M.marble2, [s * 0.15, y + 0.4, -0.02]); } const t = node(g, [0.95, 0.22, 0.4], [1.5, 0.4, 0.5]); put(t, box(0.5, 0.5, 0.3, 0.12), M.marble); put(t, tube([[-0.24, 0.24, 0.1], [0.02, 0, 0.18], [0.24, -0.22, 0.1]], 0.06), M.blue); chunks(M, g, 18, 9, [1.1, 0.6], 0.14, [M.marble2, M.marble3]); });
    const heap = (seed, sooty) => (g) => { const mats = sooty ? [M.marble2, M.sooty, M.marble3] : [M.marble, M.marble2, M.marble3]; chunks(M, g, seed, 15, [1.0, 0.6], 0.25, mats); chunks(M, g, seed + 40, 7, [0.45, 0.3], 0.36, mats); drum(M, g, [0.35, 0.5, 0.15], 0.23, 0.6, 0.6, 0.35); put(g, box(1.5, 0.16, 0.18, 0.02), sooty ? M.char : M.wood, [-0.3, 0.62, 0.05], [0.2, 0.5, 0.5]); if (sooty) flames(M, g, [[-0.55, 0.25, 0.3, 0.5], [0.1, 0.4, 0.35, 0.42]]); };
    add("rubble", heap(31, false), heap(47, true), (g) => { chunks(M, g, 61, 13, [1.05, 0.6], 0.22, [M.plaster, M.tile, M.marble2]); put(g, plate([[-0.7, 0], [0.5, 0], [0.42, 0.5], [0.1, 0.62], [-0.05, 1.0], [-0.42, 0.9], [-0.66, 1.15]], 0.2), M.plaster, [0, 0, -0.15]); put(g, box(0.34, 0.1, 0.24, 0.02), M.marble, [-0.35, 0.35, -0.03]); });
    const amphora = (g, p, k, rot = [0, 0, 0]) => { const a = node(g, p, rot); a.scale.setScalar(k); put(a, lathe([[0, 0], [0.13, 0.0], [0.16, 0.06], [0.33, 0.42], [0.34, 0.62], [0.22, 0.86], [0.12, 0.96], [0.13, 1.08], [0.2, 1.14], [0.18, 1.18], [0, 1.1]]), M.terra); put(a, lathe([[0.335, 0.46], [0.35, 0.5], [0.35, 0.6], [0.335, 0.64]]), M.dark); put(a, lathe([[0.355, 0.535], [0.36, 0.55], [0.355, 0.565]]), M.gold); for (const s of [-1, 1]) put(a, tube([[s * 0.11, 1.02, 0], [s * 0.34, 1.0, 0], [s * 0.3, 0.72, 0]], 0.035), M.terra); };
    add("urn", (g) => { amphora(g, [0, 0, 0], 1); amphora(g, [0.52, 0, 0.16], 0.7); blobs(g, 3, [[0, 1.3, 0, 0.26], [-0.18, 1.2, 0.1, 0.17], [0.18, 1.22, 0.1, 0.18]], [M.leaf, M.leaf2]); for (const [x, y, z] of [[-0.1, 1.42, 0.2], [0.14, 1.36, 0.24], [0.02, 1.26, 0.29]]) put(g, ball(0.06), M.red, [x, y, z]); },
      (g) => { amphora(g, [-0.2, 0.3, 0], 0.95, [0.5, 0.3, 1.45]); amphora(g, [0.5, 0, -0.1], 0.75); for (let i = 0; i < 6; i++) put(g, plate([[-0.1, 0], [0.12, 0.02], [0.05, 0.15]], 0.03), M.terra, [0.1 + Math.cos(i * 1.7) * 0.5, 0.03, 0.4 + Math.sin(i * 1.7) * 0.16], [-1.4, i, 0]); });
    const cypress = (seed, h, w) => (g) => { const r = dice(seed); put(g, cyl(0.07, 0.11, 0.5, 8), M.bark, [0, 0.22, 0]); const n = 17; for (let i = 0; i < n; i++) { const t = i / (n - 1); const fat = w * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.8 * (1 - t * 0.35) + 0.05; const a = i * 2.4; put(g, rock(seed + i, fat * 0.72, (h / n) * 2.1, fat * 0.72, 0.16, 2), [M.cyp, M.cyp2, M.cyp3][i % 3], [Math.cos(a) * fat * 0.42, 0.42 + t * h, Math.sin(a) * fat * 0.42], [r(-0.1, 0.1), a, 0]); } put(g, cone(0.1, 0.45, 8), M.cyp2, [0, 0.6 + h, 0]); };
    add("cypress", cypress(71, 2.7, 0.52), cypress(83, 3.2, 0.5), cypress(97, 2.1, 0.46));
    const olive = (seed, k) => (g) => {
      const r = dice(seed);
      put(g, horn([[0.05, -0.05, 0], [-0.12, 0.4, 0.05], [0.1, 0.8, 0], [-0.05, 1.3, 0]], 0.2 * k), M.bark);
      for (const [x, y] of [[-0.7, 1.35], [0.75, 1.3], [0.2, 1.6]]) put(g, horn([[0, 0.6, 0], [x * 0.5, 0.95, 0.1], [x, y, 0]], 0.1 * k), M.bark);
      blobs(g, seed, Array.from({ length: 13 }, (_, i) => { const a = i * 2.4; const d = 0.28 + (i / 13) * 0.62; return [Math.cos(a) * d * 1.15 * k, 1.55 + r(-0.18, 0.34) + (1 - d) * 0.35, Math.sin(a) * d * 0.8 * k, r(0.34, 0.5) * k, 0.72]; }), [M.oliv, M.oliv2, M.oliv3]);
      for (let i = 0; i < 9; i++) { const a = r(0.3, 2.8); put(g, ball(0.045), M.violet, [Math.cos(a) * r(0.3, 1) * k, 1.35 + r(0, 0.5), 0.6 + Math.sin(a) * 0.35]); }
    };
    add("olive", olive(13, 1), olive(29, 1.15), olive(41, 0.85));
    const flowers = (seed, m, heart, tall) => (g) => { const r = dice(seed); for (let i = 0; i < 15; i++) { const [x, z] = [r(-0.55, 0.55), r(-0.28, 0.28)]; const h = r(0.2, 0.42) * tall; put(g, horn([[x, 0, z], [x + 0.02, h * 0.6, z], [x + r(-0.05, 0.05), h, z]], 0.026), M.leaf); if (heart) { for (let k = 0; k < 5; k++) put(g, ball(0.05, 0.022, 0.05), m, [x + Math.cos(k * 1.257) * 0.058, h, z + Math.sin(k * 1.257) * 0.058]); put(g, ball(0.036), heart, [x, h + 0.022, z]); } else for (let k = 0; k < 5; k++) put(g, ball(0.042 - k * 0.005, 0.045, 0.042 - k * 0.005), m, [x, h + k * 0.06, z]); if (i % 2) put(g, horn([[x, 0, z], [x + r(-0.1, 0.1), 0.13, z + 0.02], [x + r(-0.22, 0.22), 0.2, z + 0.04]], 0.04), M.leaf2); } };
    add("flowers", flowers(3, M.red, M.dark, 1), flowers(7, M.white, M.yellow, 0.9), flowers(12, M.violet, null, 1.1), flowers(19, M.yellow, M.terra, 1));
    const bush = (seed, m) => (g) => { const r = dice(seed); blobs(g, seed, [[-0.42, 0.26, 0, 0.34], [0.4, 0.28, 0, 0.36], [0, 0.42, -0.1, 0.46], [-0.16, 0.24, 0.26, 0.3], [0.2, 0.22, 0.28, 0.28]], [M.leaf, M.leaf2, M.cyp2]); for (let i = 0; i < 17; i++) { const a = r(0.1, 3.0); const y = r(0.15, 0.7); put(g, ball(r(0.045, 0.07)), m, [Math.cos(a) * (0.8 - y * 0.55), y, 0.1 + Math.sin(a) * (0.58 - y * 0.35)]); } };
    add("bush", bush(5, M.pink), bush(17, M.white), bush(23, M.red));
    add("lily", ...[2, 8].map((seed) => (g) => { const r = dice(seed); for (let i = 0; i < 6; i++) { const [x, z, s] = [r(-0.6, 0.6), r(-0.3, 0.3), r(0.14, 0.24)]; put(g, new THREE.CylinderGeometry(s, s, 0.03, 18, 1, false, 0.3 + i, 5.7), i % 2 ? M.leaf : M.leaf2, [x, 0.02 + i * 0.004, z]); } for (const [x, z] of [[0.1, 0.05], [-0.34, 0.14]]) for (let k = 0; k < 7; k++) put(g, horn([[x, 0.05, z], [x + Math.cos(k * 0.9) * 0.09, 0.09, z + Math.sin(k * 0.9) * 0.09], [x + Math.cos(k * 0.9) * 0.12, 0.2, z + Math.sin(k * 0.9) * 0.12]], 0.04), seed === 2 ? M.white : M.pink); }));
    add("charred", ...[1, -1].map((s) => (g) => { put(g, horn([[0, -0.05, 0], [s * 0.08, 0.7, 0], [s * -0.08, 1.4, 0], [s * 0.12, 2.2, 0]], 0.17), M.char); for (const [y, x, h] of [[0.9, 0.7, 0.55], [1.2, -0.65, 0.7], [1.6, 0.42, 0.6]]) put(g, horn([[0, y, 0], [s * x * 0.6, y + h * 0.4, 0.05], [s * x, y + h, 0]], 0.08), M.char); flames(M, g, [[s * 0.05, 0.05, 0.15, 0.4]]); }));
    const stakes = (seed) => (g) => {
      const r = dice(seed);
      for (let i = 0; i < 4; i++) { const [x, h, w] = [-0.6 + i * 0.4, r(1.7, 2.3), r(0.19, 0.24)]; put(g, cyl(w * 0.9, w, h, 9), [M.wood, M.wood2][i % 2], [x, h / 2, r(-0.07, 0.07)], [r(-0.05, 0.05), 0, r(-0.07, 0.07)]); put(g, cone(w * 0.9, 0.5, 9), M.wood2, [x + r(-0.05, 0.05), h + 0.22, 0]); }
      put(g, box(1.75, 0.16, 0.12, 0.03), M.char, [0, 0.62, 0.22], [0, 0, r(-0.07, 0.07)]); put(g, box(1.7, 0.14, 0.12, 0.03), M.wood, [0, 1.38, 0.22], [0, 0, r(-0.07, 0.07)]);
      if (seed === 1) { put(g, box(0.85, 0.95, 0.08, 0.02), M.iron, [0.1, 1.0, 0.28], [0, 0, 0.1]); for (const [x, y] of [[-0.25, 0.64], [0.44, 0.7], [-0.3, 1.34], [0.36, 1.38]]) put(g, ball(0.045), M.iron2, [x, y, 0.33]); }
      if (seed === 2) { put(g, ball(0.22, 0.22, 0.2), M.bone, [0, 1.35, 0.36]); put(g, box(0.24, 0.14, 0.16, 0.04), M.bone, [0, 1.17, 0.4]); for (const s of [-1, 1]) { put(g, ball(0.06), M.dark, [s * 0.08, 1.36, 0.52]); put(g, horn([[s * 0.16, 1.42, 0.34], [s * 0.4, 1.5, 0.4], [s * 0.44, 1.76, 0.45]], 0.07), M.bone); } }
      if (seed === 3) put(g, box(1.1, 0.4, 0.07, 0.02), M.hazard, [-0.05, 1.0, 0.28], [0, 0, -0.14]);
      for (let i = 0; i < 3; i++) put(g, horn([[-0.5 + i * 0.5, 0.3, 0.16], [-0.5 + i * 0.5, 0.45, 0.55], [-0.5 + i * 0.5, 0.74, 0.82]], 0.07), M.iron2);
    };
    add("palisade", stakes(1), stakes(2), stakes(3));
  });
}

/** Buildings: eight units and more across. */
export function rome() {
  const M = colours();
  return collect((add) => {
    const steps = (g, w, d) => { for (let i = 0; i < 3; i++) put(g, box(w - i * 0.5, 0.2, d - i * 0.5, 0.02), i % 2 ? M.marble2 : M.marble, [0, 0.1 + i * 0.2, 0]); return 0.6; };
    add("temple", (g) => {
      const y = steps(g, 8.6, 3.9);
      put(g, box(5.9, 2.6, 1.9, 0.03), M.plaster, [0, y + 1.3, -0.55]); put(g, box(1.3, 2.1, 0.1, 0.02), M.dark, [0, y + 1.05, 0.43]); put(g, box(1.55, 0.2, 0.16, 0.02), M.gold, [0, y + 2.2, 0.45]);
      let top = 0;
      for (let i = 0; i < 6; i++) { const x = -3.35 + i * 1.34; if (i === 4) column(M, g, [x, y, 1.25], 1.0, 0.25, false, 30); else top = column(M, g, [x, y, 1.25], 2.35, 0.25); }
      // The right end of the roof is shot away
      put(g, plate([[-4.0, 0], [2.0, 0], [2.3, 0.2], [2.05, 0.42], [-4.0, 0.42]], 3.1, 0.02), M.marble, [0, top, 0]);
      for (let i = 0; i < 11; i++) put(g, box(0.16, 0.24, 0.06, 0.01), i % 2 ? M.gold : M.blue, [-3.75 + i * 0.55, top + 0.21, 1.6]);
      put(g, plate([[-4.25, 0], [2.0, 0], [1.75, 0.25], [1.5, 0.3], [1.25, 0.75], [0.9, 0.8], [0.55, 1.25], [0, 1.5]], 2.9, 0.03), M.marble2, [0, top + 0.42, 0]);
      put(g, plate([[-3.5, 0.14], [1.3, 0.14], [0.9, 0.5], [0, 1.18]], 0.1, 0.01), M.blue, [0, top + 0.42, 1.46]);
      put(g, ring(0.3, 0.075, Math.PI * 1.35), M.gold, [-0.2, top + 0.98, 1.55], [0, 0, Math.PI * 0.825]); for (const s of [-1, 1]) put(g, box(0.26, 0.11, 0.08, 0.015), M.gold, [-0.2 + s * 0.33, top + 0.74, 1.55]);
      put(g, plate([[-4.45, -0.05], [0.0, 1.5], [0, 1.72], [-4.5, 0.15]], 3.3, 0.02), M.tile, [0, top + 0.42, 0]); put(g, plate([[0, 1.5], [0.5, 1.3], [0.6, 1.46], [0, 1.72]], 3.2, 0.02), M.tile2, [0, top + 0.42, 0]);
      for (const x of [-2.0, 2.0]) put(g, plate([[-0.34, 0], [0.34, 0], [0.34, -1.6], [0, -1.35], [-0.34, -1.6]], 0.03), M.blue2, [x, y + 2.35, 0.5]);
      for (const [x, z] of [[3.1, 1.9], [2.4, 2.2]]) { const c = node(g, [x, 0.75, z - 0.2]); chunks(M, c, 90 + z * 10, 8, [0.9, 0.4], 0.28, [M.marble, M.marble2, M.tile]); }
      drum(M, g, [1.6, 0.3, 2.3], 0.26, 0.9, 0.3);
    }, (g) => {
      const y = steps(g, 8.4, 3.8);
      put(g, plate([[-2.9, 0], [2.9, 0], [2.9, 0.7], [2.3, 0.9], [2.0, 1.5], [1.2, 1.35], [0.9, 0.8], [0.1, 0.75], [-0.3, 1.7], [-1.1, 2.3], [-2.0, 2.15], [-2.4, 2.6], [-2.9, 2.6]], 0.3, 0.02), M.plaster, [0, y, -1.1]); put(g, box(0.3, 1.9, 1.5, 0.03), M.plaster, [-2.85, y + 0.95, -0.4]);
      const t = column(M, g, [-3.35, y, 1.25], 2.35, 0.25); column(M, g, [-2.0, y, 1.25], 2.35, 0.25); column(M, g, [-0.67, y, 1.25], 1.5, 0.25, false, 33); column(M, g, [0.67, y, 1.25], 0.6, 0.25, false, 35); column(M, g, [3.35, y, 1.25], 1.9, 0.25, false, 37);
      put(g, plate([[-4.0, 0], [-1.5, 0], [-1.15, 0.18], [-1.4, 0.42], [-4.0, 0.42]], 0.8, 0.02), M.marble, [0, t, 1.25]); for (let i = 0; i < 5; i++) put(g, box(0.16, 0.24, 0.06, 0.01), i % 2 ? M.gold : M.blue, [-3.75 + i * 0.52, t + 0.21, 1.68]);
      drum(M, g, [1.9, y + 0.25, 1.1], 0.25, 1.4, -0.3); drum(M, g, [1.5, 0.28, 2.3], 0.25, 0.7, 0.5); for (const [x, z, n] of [[0.6, 0, 9], [1.8, -0.2, 9], [-1.2, 0.3, 6]]) chunks(M, node(g, [x, y, z]), 130 + n * x, n, [1.0, 0.6], 0.34, [M.marble, M.tile, M.sooty, M.marble2]); put(g, box(2.6, 0.2, 0.22, 0.02), M.char, [0.4, y + 0.75, -0.1], [0.2, 0.3, 0.42]);
      flames(M, g, [[0.3, y + 0.5, 0.1, 1.1], [1.5, y + 0.4, -0.1, 1.35], [2.2, y + 0.35, 0.1, 0.8]]);
      const r = node(g, [2.9, 0.5, 1.9], [0.5, 0.4, 0.5]); put(r, plate([[-1.1, 0], [0.8, 0], [0, 0.9]], 0.3, 0.02), M.marble2); put(r, plate([[-0.7, 0.14], [0.4, 0.14], [0, 0.62]], 0.4, 0.01), M.blue);
    });
    add("arch", (g) => {
      for (const s of [-1, 1]) {
        put(g, box(1.75, 0.5, 1.9, 0.03), M.marble3, [s * 2.6, 0.25, 0]); put(g, box(1.5, 3.1, 1.6, 0.03), M.marble, [s * 2.6, 2.0, 0]);
        for (const k of [-1, 1]) column(M, g, [s * 2.6 + k * 0.5, 0.5, 0.95], 2.25, 0.16);
        put(g, box(0.62, 0.85, 0.1, 0.02), M.blue, [s * 2.6, 2.35, 0.83]); put(g, ball(0.2, 0.25, 0.06), M.gold, [s * 2.6, 2.35, 0.9]); put(g, box(0.55, 0.45, 0.08, 0.02), M.marble3, [s * 2.6, 1.3, 0.83]);
      }
      // Arch ring of cut stones
      const A = 1.86;
      for (let i = 0; i < 13; i++) { const a = (i + 0.5) * (Math.PI / 13); put(g, box(0.42, 0.52, 1.72, 0.03), i % 2 ? M.marble : M.marble2, [Math.cos(a) * (A + 0.15), 2.05 + Math.sin(a) * (A + 0.15) * 0.84, 0], [0, 0, a - Math.PI / 2]); }
      put(g, box(0.4, 0.7, 1.9, 0.04), M.gold, [0, 2.0 + A * 0.95, 0.02]);
      for (const s of [-1, 1]) put(g, plate([[s * 3.35, 0], [s * 1.98, 0], [s * 1.85, 0.75], [s * 1.45, 1.3], [s * 0.8, 1.72], [0, 1.9], [0, 2.1], [s * 3.35, 2.1]], 1.5, 0.02), M.marble2, [0, 2.05, 0]);
      put(g, box(7.1, 0.26, 2.0, 0.03), M.marble, [0, 4.25, 0]);
      put(g, plate([[-3.3, 0], [3.3, 0], [3.3, 0.35], [2.75, 0.5], [2.5, 0.9], [1.9, 1.15], [-3.3, 1.15]], 1.5, 0.02), M.marble2, [0, 4.38, 0]); put(g, box(3.6, 0.66, 0.08, 0.02), M.blue, [-0.5, 4.95, 0.79]);
      for (let i = 0; i < 9; i++) put(g, box(i % 3 ? 0.1 : 0.2, 0.36, 0.05, 0.01), M.gold, [-2.0 + i * 0.375, 4.95, 0.85]);
      put(g, box(5.3, 0.16, 1.7, 0.03), M.marble, [-0.75, 5.6, 0]);
      // Eagle on top
      const e = node(g, [-0.6, 5.7, 0.1]); put(e, ball(0.26, 0.42, 0.24), M.gold, [0, 0.5, 0]); put(e, ball(0.15), M.gold, [0, 1.02, 0.06]); put(e, cone(0.06, 0.2), M.gold, [0, 1.0, 0.24], [1.7, 0, 0]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(e, plate([[0, 0], [s * (1.5 - i * 0.24), 0.5 - i * 0.24], [s * (1.35 - i * 0.24), 0.24 - i * 0.22], [0, -0.16]], 0.07), M.gold, [s * 0.15, 0.62 - i * 0.08, -0.02 + i * 0.03]);
      for (const s of [-1, 1]) put(g, plate([[-0.42, 0], [0.42, 0], [0.42, -1.25], [0.1, -1.1], [-0.12, -1.35], [-0.42, -1.1]], 0.04), M.blue2, [s * 1.1, 4.15, 1.05]);
      chunks(M, node(g, [3.6, 0, 1.0]), 210, 10, [0.8, 0.5], 0.28, [M.marble, M.marble2]); chunks(M, node(g, [-3.5, 0, 1.1]), 220, 6, [0.5, 0.4], 0.2, [M.marble3]);
    });
    add("colossus", (g) => {
      put(g, box(3.5, 0.3, 2.6, 0.04), M.marble3, [0, 0.15, 0]); put(g, box(2.7, 1.2, 1.9, 0.04), M.marble2, [0, 0.9, 0]); put(g, box(3.0, 0.2, 2.2, 0.04), M.marble, [0, 1.58, 0]); put(g, box(1.7, 0.7, 0.06, 0.02), M.blue, [0, 0.92, 0.97]); put(g, ring(0.2, 0.05, Math.PI * 1.35), M.gold, [0, 0.95, 1.02], [0, 0, Math.PI * 0.825]);
      const f = node(g, [0, 1.65, 0], [0, -0.2, 0]); f.scale.setScalar(2.15); figure(M, f);
      put(f, rock(71, 0.16, 0.12, 0.12, 0.3), M.shade, [0.16, 0.7, 0.24]); chunks(M, g, 72, 9, [2.1, 1.4], 0.2, [M.marble2]);
    }, (g) => {
      put(g, box(3.5, 0.3, 2.6, 0.04), M.marble3, [-0.6, 0.15, -0.2]); put(g, box(2.7, 1.2, 1.9, 0.04), M.sooty, [-0.6, 0.9, -0.2]); put(g, box(3.0, 0.2, 2.2, 0.04), M.marble2, [-0.6, 1.58, -0.2]);
      for (const s of [-1, 1]) { const x = -0.6 + s * 0.5; put(g, box(0.5, 0.32, 0.95, 0.12), M.marble, [x, 1.84, 0.05]); put(g, cyl(0.28, 0.22, s < 0 ? 1.5 : 0.9, 14), M.marble, [x, 2.0 + (s < 0 ? 0.75 : 0.45), -0.2]); put(g, rock(74 + s, 0.3, 0.24, 0.3, 0.32), M.marble2, [x, s < 0 ? 3.55 : 2.95, -0.2]); }
      const h = node(g, [1.75, 0.66, 0.95], [-0.15, -0.25, 0.5]); h.scale.setScalar(4.2); put(h, ball(0.145, 0.175, 0.155), M.marble); put(h, shell(0.165, 0.5), M.marble2, [0, 0.02, -0.03]); put(h, cone(0.03, 0.08, 4), M.marble2, [0, -0.02, 0.16], [0.5, 0, 0]); for (const s of [-1, 1]) { put(h, ball(0.026, 0.016, 0.014), M.shade, [s * 0.05, 0.015, 0.14]); put(h, box(0.055, 0.014, 0.03, 0.004), M.marble2, [s * 0.05, 0.045, 0.143]); } put(h, box(0.06, 0.012, 0.02, 0.003), M.shade, [0, -0.085, 0.135]); put(h, ring(0.16, 0.022), M.gold, [0, 0.06, 0], [1.75, 0, 0]);
      const a = node(g, [-2.3, 0.3, 1.2], [0, 0.4, 0.1]); put(a, cap(0.3, 1.2), M.marble, [0, 0, 0], [0, 0, 1.5]); for (let i = 0; i < 4; i++) put(a, cap(0.09, 0.3), M.marble, [0.98, 0.02 + i * 0.03, -0.24 + i * 0.16], [0, 0, 1.3]); chunks(M, g, 78, 14, [2.5, 1.5], 0.26, [M.marble, M.marble2, M.sooty]);
    });
    const house = (kind) => (g) => {
      const wall = (pts, p, r = [0, 0, 0]) => put(g, plate(pts, 0.24, 0.02), M.plaster, p, r);
      put(g, box(6.2, 0.16, 2.9, 0.03), M.marble3, [0, 0.08, 0]);
      const broken = [[[-2.9, 0], [2.9, 0], [2.9, 1.1], [2.3, 1.3], [1.9, 2.1], [1.1, 2.0], [0.7, 2.6], [-2.9, 2.6]], [[-2.9, 0], [2.9, 0], [2.9, 2.5], [1.9, 2.5], [1.5, 1.9], [0.6, 1.7], [0.2, 0.9], [-0.9, 1.1], [-1.5, 2.2], [-2.9, 2.4]], [[-2.9, 0], [2.9, 0], [2.9, 0.8], [1.9, 1.0], [0.8, 1.9], [-0.4, 2.1], [-1.2, 1.4], [-2.3, 1.5], [-2.9, 0.9]]][kind];
      wall(broken, [0, 0.16, -1.15]);
      for (const x of [-1.9, 0.0 + kind * 0.4]) { put(g, box(0.72, 0.95, 0.3, 0.02), M.dark, [x, 1.35, -1.13]); put(g, box(0.92, 0.13, 0.36, 0.02), M.marble, [x, 1.9, -1.1]); put(g, box(0.92, 0.1, 0.4, 0.02), M.marble, [x, 0.86, -1.08]); }
      for (const s of [-1, 1]) wall([[-1.1, 0], [1.1, 0], [1.1, (s < 0) === (kind !== 1) ? 1.0 : 0.5], [0.3, 0.9], [-0.4, (s < 0) === (kind !== 1) ? 2.0 : 1.0], [-1.1, (s < 0) === (kind !== 1) ? 2.5 : 1.3]], [s * 2.85, 0.16, 0], [0, -Math.PI / 2, 0]);
      wall([[-2.9, 0], [-0.7, 0], [-0.7, 1.0], [-1.3, 1.25], [-1.9, 0.8], [-2.9, 1.3]], [0, 0.16, 1.15]); wall([[0.6, 0], [2.9, 0], [2.9, 0.55], [2.2, 0.75], [1.3, 0.45], [0.6, 0.6]], [0, 0.16, 1.15]);
      const roof = node(g, [kind === 1 ? 1.5 : -1.5, kind === 2 ? 1.3 : 2.2, -0.35], [0.42, 0, kind === 1 ? -0.1 : 0.1]); if (kind !== 2) { put(roof, plate([[-1.5, -1.0], [1.3, -1.0], [1.0, -0.2], [1.35, 0.3], [0.9, 1.1], [-1.5, 1.1]], 0.16, 0.02).rotateX(-Math.PI / 2), M.tile); for (let i = 0; i < 6; i++) put(roof, cyl(0.1, 0.1, 1.95, 8), M.tile2, [-1.3 + i * 0.46, 0.14, 0], [Math.PI / 2, 0, 0]); }
      for (const [x, z, a] of [[0.6, -0.1, 0.5], [1.6, 0.2, -0.5]]) put(g, box(2.5, 0.17, 0.19, 0.02), M.char, [x - kind * 0.8, 0.85, z], [0.25, a, 0.38]);
      chunks(M, node(g, [0.5 - kind * 0.3, 0.12, 0.1]), 300 + kind * 20, 15, [2.0, 0.8], 0.32, [M.tile, M.plaster, M.sooty, M.marble2, M.tile2]); chunks(M, node(g, [0.4, 0, 1.6]), 340 + kind * 20, 9, [2.4, 0.4], 0.2, [M.tile, M.marble2]);
      flames(M, g, kind === 1 ? [[-0.4, 0.5, -0.3, 1.5], [0.4, 0.5, 0, 1.0], [-1.0, 0.4, 0.1, 0.8]] : kind ? [[0.9, 0.4, 0, 1.0], [-1.2, 0.4, 0.2, 1.25]] : [[1.2, 0.5, -0.2, 1.4], [1.9, 0.4, 0.1, 0.9], [0.4, 0.4, 0.3, 0.7]]);
    };
    add("ruin", house(0), house(1), house(2));
    add("gate", (g) => {
      for (const s of [-1, 1]) {
        const x = s * 3.05; const r = dice(40 + s);
        for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const h = r(3.3, 3.9); put(g, cyl(0.24, 0.28, h, 9), i % 2 ? M.wood : M.wood2, [x + Math.cos(a) * 0.72, h / 2, Math.sin(a) * 0.62]); put(g, cone(0.25, 0.6, 9), M.wood2, [x + Math.cos(a) * 0.72, h + 0.28, Math.sin(a) * 0.62]); }
        put(g, box(1.5, 0.95, 0.12, 0.02), M.iron, [x, 2.5, 0.94], [0, 0, s * 0.07]); put(g, box(1.3, 0.7, 0.12, 0.02), M.iron2, [x + s * 0.1, 1.1, 0.95], [0, 0, s * -0.1]); put(g, box(1.55, 0.22, 0.14, 0.02), M.hazard, [x, 1.78, 0.98], [0, 0, s * 0.05]);
        for (const [dx, dy] of [[-0.6, 2.8], [0.6, 2.85], [-0.6, 2.15], [0.6, 2.2]]) put(g, ball(0.07), M.iron2, [x + dx, dy, 1.02]);
        for (let i = 0; i < 3; i++) put(g, horn([[x - 0.5 + i * 0.5, 0.35, 0.85], [x - 0.5 + i * 0.5, 0.55, 1.4], [x - 0.5 + i * 0.5, 1.0, 1.75]], 0.12), M.iron2);
        put(g, cyl(0.05, 0.05, 1.9, 8), M.wood, [x + s * 0.5, 4.6, 0]); put(g, plate([[0, 0], [s * 1.25, -0.1], [s * 1.0, -0.42], [s * 1.3, -0.8], [0, -0.85]], 0.03), M.cloth, [x + s * 0.5, 5.5, 0]);
        put(g, lathe([[0, 0], [0.2, 0.04], [0.32, 0.25], [0, 0.2]]), M.iron, [x - s * 0.15, 4.05, 0.3]); flames(M, g, [[x - s * 0.15, 4.2, 0.3, 0.75]]);
      }
      put(g, cyl(0.2, 0.22, 6.4, 10), M.wood, [0, 3.35, 0.1], [0, 0, Math.PI / 2 + 0.02]); put(g, cyl(0.15, 0.17, 6.2, 10), M.wood2, [0, 3.9, 0], [0, 0, Math.PI / 2 - 0.03]);
      for (let i = 0; i < 9; i++) put(g, cone(0.1, 0.55, 8), M.iron, [-2.0 + i * 0.5, 2.98, 0.14], [Math.PI, 0, 0]);
      // The great skull over the way in
      const k = node(g, [0, 3.75, 0.5]); put(k, ball(0.72, 0.62, 0.55), M.bone, [0, 0.25, 0]); put(k, box(0.95, 0.5, 0.5, 0.14), M.bone, [0, -0.25, 0.18]); put(k, box(1.1, 0.16, 0.3, 0.06), M.bone, [0, 0.32, 0.45]);
      for (const s of [-1, 1]) { put(k, ball(0.17, 0.14, 0.1), M.dark, [s * 0.28, 0.15, 0.5]); put(k, ball(0.07), M.glow, [s * 0.28, 0.15, 0.58]); put(k, horn([[s * 0.55, 0.45, 0], [s * 1.25, 0.65, 0.05], [s * 1.55, 1.3, 0.15]], 0.24), M.bone); put(k, horn([[s * 0.34, -0.42, 0.36], [s * 0.42, -0.5, 0.52], [s * 0.4, -0.05, 0.64]], 0.11), M.bone); }
      for (let i = -2; i <= 2; i++) put(k, box(0.11, 0.17, 0.08, 0.02), i % 2 ? M.bone : M.dark, [i * 0.13, -0.45, 0.42]);
      for (const s of [-1, 1]) put(g, tube([[s * 1.9, 3.3, 0.2], [s * 1.2, 2.55, 0.3], [s * 0.7, 3.2, 0.3]], 0.05), M.iron);
    });
  });
}

/** A hole into the warp in a ring of horned stone. Eight drawings: the spiral has four arms and goes round a quarter. */
export function portal() {
  const M = colours();
  const root = node(null);
  const g = node(root);
  for (let i = 0; i < 3; i++) put(g, box(6.6 - i * 0.9, 0.22, 2.5 - i * 0.5, 0.05), i % 2 ? M.black2 : M.black, [0, 0.11 + i * 0.22, 0]);
  const C = [0, 3.55, 0]; const R = 2.55;
  // The ring: split stones with fire between them
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; const s = node(g, [C[0] + Math.sin(a) * (R + 0.28), C[1] + Math.cos(a) * (R + 0.28), 0], [0, 0, -a]); put(s, box(0.86, 0.78 + (i % 3) * 0.1, 0.95, 0.09), i % 2 ? M.black : M.black2); if (i % 3 === 0) { put(s, box(0.16, 0.5, 0.1, 0.02), M.warp, [0, 0, 0.48]); put(s, box(0.42, 0.09, 0.08, 0.02), M.warp, [0, 0.1, 0.48]); } }
  put(g, ring(R + 0.02, 0.13), M.brass, [C[0], C[1], 0.42]); put(g, ring(R + 0.68, 0.1), M.brass, [C[0], C[1], 0.25]);
  for (const a of [-2.25, -1.55, -0.85, -0.32, 0.32, 0.85, 1.55, 2.25]) { const [x, y] = [Math.sin(a), Math.cos(a)]; put(g, horn([[x * (R + 0.5), C[1] + y * (R + 0.5), 0], [x * (R + 1.15) + y * 0.2 * Math.sign(a), C[1] + y * (R + 1.1), 0.1], [x * (R + 1.25), C[1] + y * (R + 1.1) + 0.75, 0.25]], 0.3), M.black2); }
  const k = node(g, [0, C[1] + R + 0.45, 0.5]); put(k, ball(0.44, 0.48, 0.42), M.bone); put(k, box(0.44, 0.32, 0.36, 0.08), M.bone, [0, -0.38, 0.14]); for (const s of [-1, 1]) { put(k, ball(0.12, 0.13, 0.08), M.warp2, [s * 0.17, 0.0, 0.36]); put(k, horn([[s * 0.32, 0.22, 0], [s * 0.85, 0.35, 0.1], [s * 1.0, 0.95, 0.2]], 0.16), M.bone); } for (let i = -2; i <= 2; i++) put(k, box(0.03, 0.15, 0.03, 0.006), M.dark, [i * 0.075, -0.46, 0.33]);
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { put(g, ball(0.2, 0.22, 0.2), M.bone, [s * (2.05 + i * 0.44), 0.62 - i * 0.16, 0.85 + (i % 2) * 0.16]); for (const e of [-1, 1]) put(g, ball(0.05), M.dark, [s * (2.05 + i * 0.44) + e * 0.075, 0.65 - i * 0.16, 1.03 + (i % 2) * 0.16]); } put(g, tube([[s * 2.7, 4.6, 0.5], [s * 2.5, 2.9, 0.75], [s * 3.1, 1.2, 0.7], [s * 3.0, 0.3, 0.9]], 0.07), M.iron); }
  put(g, cyl(R - 0.02, R - 0.02, 0.06, 60), M.void_, [C[0], C[1], -0.1], [Math.PI / 2, 0, 0]);
  const swirl = node(g, [C[0], C[1], 0]);
  /** A curved blade from rim to middle. */
  const blade = (a0, turn, wide, z, m, from = 1) => { const [o, n] = [[], []]; for (let i = 0; i <= 16; i++) { const t = i / 16; const r = (R - 0.06) * from * (1 - t) ** 1.15; const w = wide * (1 - t * 0.6) * Math.min(1, t * 5 + 0.25); o.push([Math.cos(a0 + t * turn) * r, Math.sin(a0 + t * turn) * r]); n.unshift([Math.cos(a0 + t * turn + w) * r, Math.sin(a0 + t * turn + w) * r]); } put(swirl, plate([...o, ...n.slice(1)], 0.02, 0.003), m, [0, 0, z]); };
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; blade(a, 3.1, 0.62, 0, M.warp); blade(a + 0.16, 3.1, 0.24, 0.05, M.warp2); blade(a + 0.85, 2.7, 0.14, 0.05, M.warp, 0.86); }
  const heart = put(g, cyl(0.5, 0.5, 0.05, 40), M.warp2, [C[0], C[1], 0.14], [Math.PI / 2, 0, 0]); const eye = put(g, cyl(0.28, 0.28, 0.05, 40), M.eye, [C[0], C[1], 0.2], [Math.PI / 2, 0, 0]);
  return { root, anims: { portal: [8, (t) => { swirl.rotation.z = -t * (TAU / 4); const p = Math.sin(t * TAU); heart.scale.set(1 + p * 0.16, 1, 1 + p * 0.16); eye.scale.set(1 - p * 0.18, 1, 1 - p * 0.18); }] } };
}
