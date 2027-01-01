import * as THREE from "three";
import { ball, box, cap, cone, cyl, horn, lathe, mat, node, plate, put, ring, shell, tube } from "./kit.js";
import { necrontyr } from "./necrontyr.js";

/** Repeatable random numbers, so a rebuild gives the same drawings. */
export function dice(seed) {
  let s = seed * 9301 + 49297;
  return (a = 0, b = 1) => { s = (s * 1664525 + 1013904223) % 4294967296; return a + (s / 4294967296) * (b - a); };
}
/** A chipped stone: a low ball with its points pushed about, flat-shaded. */
export function rock(seed, x, y, z, rough = 0.22, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const r = dice(seed);
  const moved = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!moved.has(k)) moved.set(k, 1 + r(-rough, rough));
    const m = moved.get(k);
    p.setXYZ(i, p.getX(i) * m * x, p.getY(i) * m * y, p.getZ(i) * m * z);
  }
  g.computeVertexNormals();
  return g;
}
/** A jagged spike of rock leaning a little. */
function spike(seed, r0, h) {
  const r = dice(seed);
  const g = new THREE.CylinderGeometry(r0 * 0.12, r0, h, 7, 4);
  const p = g.attributes.position;
  const shift = [0, 1, 2, 3, 4].map(() => [r(-0.2, 0.2) * r0, r(-0.2, 0.2) * r0, r(0.82, 1.18)]);
  for (let i = 0; i < p.count; i++) {
    const k = Math.round((p.getY(i) / h + 0.5) * 4);
    p.setXYZ(i, p.getX(i) * shift[k][2] + shift[k][0] * k * 0.5, p.getY(i), p.getZ(i) * shift[k][2] + shift[k][1] * k * 0.5);
  }
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat.translate(0, h / 2, 0);
}

export function props() {
  const M = {
    basalt: mat("#5d5663", "#433d4b", { id: 10 }), basalt2: mat("#6f6672", "#524a58", { id: 11 }), basalt3: mat("#4a4452", "#352f3d", { id: 12 }), ember: mat("#ff7a1a", "#ffd23a", { id: 30, emit: 1, grain: 2 }), hot: mat("#ff4a12", "#ff9a24", { id: 31, emit: 1, grain: 2 }),
    char: mat("#3b3036", "#271f26", { id: 13, pattern: 2, freq: 12 }), bone: mat("#e9dcc0", "#c3ad86", { id: 14 }), iron: mat("#767d8d", "#8d5030", { id: 15, gloss: 1 }), iron2: mat("#565b69", "#7a4229", { id: 16, gloss: 1 }), dark: mat("#2c2833", "#1d1a24", { id: 5 }),
    red: mat("#c8331f", "#8c2018", { id: 17 }), cloth: mat("#b32a1e", "#7d1c18", { id: 18, pattern: 3, freq: 9 }), wood: mat("#80522f", "#5b3820", { id: 19, pattern: 2, freq: 8 }), wood2: mat("#96653a", "#6b4527", { id: 20, pattern: 2, freq: 9 }), hazard: mat("#f0b429", "#d3921a", { id: 21, pattern: 6, freq: 5 }),
    hide: mat("#a88554", "#7c5e38", { id: 22, pattern: 3, freq: 6 }), leaf: mat("#5aa83a", "#3a7a2e", { id: 23 }), leaf2: mat("#7cc944", "#4f9636", { id: 24 }), leaf3: mat("#2f6e3a", "#20502e", { id: 25 }), stem: mat("#d8d6a8", "#a8a872", { id: 26 }), capA: mat("#9be03c", "#5aa02c", { id: 27, pattern: 5, freq: 7 }), capB: mat("#3fb58a", "#23785f", { id: 28, pattern: 5, freq: 8 }),
    glow: mat("#b8ff4a", "#e9ffa0", { id: 32, emit: 1 }), stone: mat("#8d8794", "#6a6472", { id: 33 }), stone2: mat("#a29ba6", "#7c7584", { id: 34 }), gold: mat("#e2a336", "#a86d20", { id: 35, gloss: 1 }), blue: mat("#2f66ea", "#2450c4", { id: 36, gloss: 1 }), white: mat("#efe6d2", "#cfc2a6", { id: 37 }), cyan: mat("#6fe8ff", "#d2fbff", { id: 38, emit: 1 }), plank: mat("#6b6470", "#8a4a2c", { id: 39, pattern: 1, freq: 5 }),
  };
  const root = node(null);
  const all = {};
  const add = (name, ...makers) => { all[name] = makers.map((make) => { const g = node(root); make(g); g.visible = false; return g; }); };
  const chunks = (g, seed, n, spread, size, m = M.basalt3) => { const r = dice(seed); for (let i = 0; i < n; i++) { const a = r(0, 6.28); const d = r(0.6, 1) * spread; const s = r(0.5, 1) * size; put(g, rock(seed + i, s, s * 0.7, s), m, [Math.cos(a) * d, s * 0.3, Math.sin(a) * d]); } };

  // ------------------------------------------------------------ volcanic
  const spires = (seed, n, h, crack) => (g) => {
    const r = dice(seed);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r(0, 0.7);
      const d = i ? r(0.35, 0.62) : 0;
      const k = i ? r(0.35, 0.68) : 1;
      put(g, spike(seed + i * 7, 0.42 * k + 0.12, h * k), [M.basalt, M.basalt2, M.basalt3][i % 3], [Math.cos(a) * d, -0.05, Math.sin(a) * d * 0.8], [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16]);
    }
    if (crack) for (let i = 0; i < 3; i++) put(g, tube([[-0.3 + i * 0.26, 0.02, 0.42], [-0.22 + i * 0.22, h * 0.14, 0.4], [-0.27 + i * 0.24, h * 0.24, 0.33], [-0.16 + i * 0.16, h * 0.36, 0.26]], 0.034), M.ember);
    chunks(g, seed, 6, 0.8, 0.17);
  };
  add("spire", spires(3, 5, 2.6, true), spires(11, 4, 2.1, false), spires(23, 6, 1.8, true), spires(37, 3, 3.0, false));
  const boulder = (seed, s) => (g) => { put(g, rock(seed, 0.62 * s, 0.5 * s, 0.54 * s, 0.16, 2), M.basalt2, [0, 0.36 * s, 0]); put(g, rock(seed + 5, 0.34 * s, 0.28 * s, 0.3 * s), M.basalt, [0.55 * s, 0.18 * s, 0.22]); chunks(g, seed, 4, 0.72 * s, 0.13); };
  add("boulder", boulder(41, 1), boulder(52, 1.3), boulder(63, 0.8));
  const columns = (seed, n) => (g) => { const r = dice(seed); for (let i = 0; i < n; i++) { const q = i % 4; const row = Math.floor(i / 4); const h = r(0.5, 1.7) - row * 0.18; put(g, new THREE.CylinderGeometry(0.2, 0.21, h, 6).toNonIndexed(), i % 2 ? M.basalt : M.basalt2, [q * 0.36 - 0.54 + (row % 2) * 0.18, h / 2, row * 0.31 - 0.3], [0, 0.5, 0]).geometry.computeVertexNormals(); } chunks(g, seed, 4, 0.85, 0.14); };
  add("columns", columns(71, 11), columns(83, 12));
  const vent = (seed) => (g) => { put(g, lathe([[0.72, 0], [0.62, 0.12], [0.44, 0.32], [0.33, 0.44], [0.27, 0.42], [0.24, 0.26], [0, 0.24]]), M.basalt, [0, 0, 0]); put(g, cyl(0.26, 0.26, 0.04, 20), M.hot, [0, 0.33, 0]); for (let i = 0; i < 4; i++) { const a = 0.5 + i * 0.7; put(g, tube([[Math.cos(a) * 0.3, 0.43, Math.sin(a) * 0.3], [Math.cos(a + 0.1) * 0.46, 0.28, Math.sin(a + 0.1) * 0.46], [Math.cos(a) * 0.68, 0.04, Math.sin(a) * 0.68]], 0.045), M.ember); } chunks(g, seed, 7, 0.85, 0.14); };
  add("vent", vent(91), vent(97));
  const tree = (seed, h) => (g) => {
    const r = dice(seed);
    const branch = (p, a, len, w, depth) => {
      const q = [p[0] + Math.sin(a) * len, p[1] + Math.cos(a) * len, p[2] + r(-0.14, 0.14)];
      put(g, horn([p, [(p[0] + q[0]) / 2 + r(-0.07, 0.07), (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], q, [q[0] + Math.sin(a) * len * 0.35, q[1] + Math.cos(a) * len * 0.35, q[2]]], w), M.char);
      if (depth) for (const s of [-1, 1]) branch([(p[0] + q[0] * 2) / 3, (p[1] + q[1] * 2) / 3, (p[2] + q[2] * 2) / 3], a + s * r(0.4, 0.95), len * r(0.55, 0.75), w * 0.6, depth - 1);
    };
    branch([0, 0, 0], r(-0.15, 0.15), h, 0.17, 3);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; put(g, horn([[0, 0.14, 0], [Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2], [Math.cos(a) * 0.42, 0.0, Math.sin(a) * 0.42]], 0.09), M.char); }
  };
  add("deadtree", tree(5, 1.15), tree(18, 1.0), tree(29, 1.3));
  add("ribs", (g) => { put(g, tube([[-0.95, 0.12, 0], [-0.3, 0.2, 0], [0.4, 0.18, 0.02], [1.0, 0.06, 0.05]], 0.08), M.bone); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) put(g, horn([[-0.7 + i * 0.36, 0.18, 0], [-0.74 + i * 0.36, 0.6 - Math.abs(i - 2) * 0.07, s * 0.36], [-0.64 + i * 0.36, 0.86 - Math.abs(i - 2) * 0.1, s * 0.12]], 0.06), M.bone); });
  add("skull", (g) => {
    put(g, ball(0.5, 0.44, 0.52), M.bone, [0, 0.5, -0.1]); put(g, box(0.52, 0.3, 0.4, 0.1), M.bone, [0, 0.27, 0.3]);
    for (const s of [-1, 1]) { put(g, ball(0.15, 0.14, 0.1), M.dark, [s * 0.2, 0.47, 0.34]); put(g, horn([[s * 0.4, 0.62, -0.1], [s * 0.8, 0.8, 0.0], [s * 0.95, 1.15, 0.12]], 0.13), M.bone); }
    put(g, cone(0.07, 0.16), M.dark, [0, 0.33, 0.5]); for (let i = -2; i <= 2; i++) put(g, cone(0.05, 0.2), M.bone, [i * 0.1, 0.05, 0.46], [Math.PI, 0, 0]);
  });

  // ---------------------------------------------------------- orck camp
  add("hut", (g) => {
    const r = dice(7);
    put(g, cyl(1.05, 1.12, 0.95, 12), M.wood, [0, 0.47, 0]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; put(g, box(0.5, r(0.8, 1.15), 0.08, 0.02), [M.iron, M.plank, M.iron2, M.wood2][i % 4], [Math.sin(a) * 1.1, 0.5, Math.cos(a) * 1.1], [0, a, r(-0.08, 0.08)]); }
    put(g, cone(1.5, 1.0, 11), M.hide, [0, 1.42, 0]);
    put(g, cone(1.2, 0.5, 9), M.iron2, [0.05, 1.72, 0], [0.06, 0.3, 0.05]);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + 0.1; put(g, horn([[Math.sin(a) * 1.35, 0.98, Math.cos(a) * 1.35], [Math.sin(a) * 1.62, 1.0, Math.cos(a) * 1.62], [Math.sin(a) * 1.78, 1.26, Math.cos(a) * 1.78]], 0.075), M.bone); }
    put(g, box(0.62, 0.86, 0.14, 0.03), M.dark, [0, 0.43, 1.13]); put(g, box(0.82, 0.13, 0.18, 0.03), M.wood2, [0, 0.9, 1.17]);
    put(g, ball(0.17, 0.16, 0.16), M.bone, [0, 1.08, 1.24]); for (const s of [-1, 1]) { put(g, ball(0.045), M.dark, [s * 0.065, 1.09, 1.38]); put(g, box(0.1, 0.94, 0.16, 0.03), M.wood2, [s * 0.38, 0.45, 1.17]); }
    put(g, cyl(0.14, 0.14, 0.7, 12), M.iron, [0.55, 1.95, -0.2], [0, 0, -0.12]); put(g, cyl(0.2, 0.14, 0.12, 12), M.iron2, [0.6, 2.32, -0.2], [0, 0, -0.12]);
    put(g, cyl(0.03, 0.03, 1.0, 8), M.wood, [0, 2.35, 0]); put(g, plate([[0, 0], [0.62, -0.06], [0.5, -0.22], [0.66, -0.4], [0, -0.42]], 0.02), M.cloth, [0, 2.82, 0]);
  });
  const totem = (seed) => (g) => {
    put(g, cyl(0.13, 0.17, 1.9, 10), M.wood, [0, 0.95, 0]);
    for (const [y, s, m] of [[0.75, 0.32, M.wood2], [1.35, 0.36, M.iron]]) { put(g, box(s * 1.7, s * 1.3, s * 1.2, 0.06), m, [0, y, 0.06]); for (const k of [-1, 1]) { put(g, ball(0.075, 0.055, 0.04), M.glow, [k * s * 0.42, y + 0.07, s * 0.6 + 0.08]); put(g, horn([[k * s * 0.8, y, 0.1], [k * s * 1.5, y + 0.1, 0.1], [k * s * 1.7, y + 0.38, 0.15]], 0.08), M.bone); put(g, cone(0.045, 0.2), M.bone, [k * s * 0.35, y - 0.12, s * 0.6 + 0.1]); } put(g, box(s * 1.1, 0.07, 0.05, 0.01), M.dark, [0, y - 0.17, s * 0.6 + 0.08]); }
    put(g, ball(0.2, 0.19, 0.2), M.bone, [0, 1.95, 0.02]); for (const k of [-1, 1]) put(g, ball(0.055), M.dark, [k * 0.075, 1.96, 0.19]);
    if (seed) for (const k of [-1, 1]) put(g, plate([[0, 0], [k * 0.5, 0.02], [k * 0.4, -0.3], [k * 0.48, -0.62], [k * 0.05, -0.55]], 0.02), M.cloth, [k * 0.12, 1.75, -0.08]);
    chunks(g, 14, 5, 0.42, 0.14);
  };
  add("totem", totem(0), totem(1));
  const wall = (seed) => (g) => { const r = dice(seed); for (let i = 0; i < 6; i++) put(g, plate([[-0.18, 0], [0.18, 0], [0.17, 0.75 + r(0, 0.3)], [0, 1.0 + r(0, 0.35)], [-0.17, 0.75 + r(0, 0.3)]], 0.07), [M.iron, M.wood2, M.iron2, M.plank, M.wood, M.hazard][(i + seed) % 6], [i * 0.34 - 0.85, 0, r(-0.05, 0.05)], [r(-0.1, 0.02), 0, r(-0.07, 0.07)]); put(g, box(2.2, 0.12, 0.1, 0.02), M.wood, [0, 0.42, 0.1], [0, 0, 0.05]); for (let i = 0; i < 4; i++) put(g, horn([[i * 0.5 - 0.75, 0.3, 0.1], [i * 0.5 - 0.75, 0.4, 0.4], [i * 0.5 - 0.72, 0.62, 0.62]], 0.06), M.bone); };
  add("barricade", wall(1), wall(4));
  const barrel = (m, lid) => (g) => { put(g, cyl(0.29, 0.29, 0.78, 20), m, [0, 0.39, 0]); for (const y of [0.06, 0.39, 0.74]) put(g, ring(0.295, 0.028), M.iron2, [0, y, 0], [Math.PI / 2, 0, 0]); put(g, cyl(0.26, 0.26, 0.03, 20), lid, [0, 0.78, 0]); put(g, plate([[0, 0.15], [0.14, -0.1], [-0.14, -0.1]], 0.02), M.hazard, [0, 0.4, 0.29]); };
  add("barrel", barrel(M.red, M.iron), barrel(M.leaf3, M.glow));
  add("crate", (g) => { put(g, box(0.8, 0.66, 0.66, 0.03), M.wood2, [0, 0.33, 0]); for (const x of [-0.36, 0.36]) put(g, box(0.1, 0.7, 0.72, 0.02), M.iron2, [x, 0.33, 0]); put(g, box(0.84, 0.09, 0.7, 0.02), M.iron2, [0, 0.62, 0]); put(g, plate([[-0.14, 0.13], [0.14, 0.13], [0.1, -0.05], [0.04, -0.05], [0.04, -0.13], [-0.04, -0.13], [-0.04, -0.05], [-0.1, -0.05]], 0.02), M.white, [0, 0.33, 0.34]); });
  add("fire", (g) => { chunks(g, 33, 10, 0.5, 0.17, M.stone); for (let i = 0; i < 4; i++) put(g, cyl(0.06, 0.07, 0.75, 8), M.char, [0, 0.14, 0], [1.25, i * 0.8, 0]); for (const [x, h, z] of [[0, 0.75, 0], [-0.17, 0.5, 0.08], [0.18, 0.55, 0.05], [0.04, 0.42, 0.18]]) put(g, horn([[x, 0.12, z], [x * 1.3, 0.12 + h * 0.5, z], [x * 0.7 + 0.05, 0.12 + h, z]], 0.17), h > 0.6 ? M.hot : M.ember); });

  // --------------------------------------------------------- green growth
  const shroom = (seed, m, n) => (g) => {
    const r = dice(seed);
    for (let i = 0; i < n; i++) {
      const k = i ? r(0.3, 0.6) : 1; const [x, z] = i ? [r(-0.65, 0.65), r(-0.1, 0.5)] : [0, 0]; const h = 1.35 * k;
      put(g, tube([[x, 0, z], [x + 0.06 * k, h * 0.5, z], [x - 0.03, h, z]], 0.13 * k), M.stem);
      put(g, shell(0.62 * k, 0.5), m, [x - 0.03, h - 0.06, z], [0.06, r(0, 3), -0.08], [1, 0.72, 1]);
      put(g, cyl(0.6 * k, 0.24 * k, 0.12 * k, 20), M.stem, [x - 0.03, h - 0.1, z], [0.06, 0, -0.08]);
      for (let q = 0; q < 3; q++) { const a = r(0.2, 2.9); put(g, ball(0.055 * k), M.glow, [x + Math.cos(a) * 0.46 * k, h + 0.18 * k, z + Math.sin(a) * 0.36 * k]); }
    }
  };
  add("mushroom", shroom(3, M.capA, 3), shroom(8, M.capB, 4), shroom(21, M.capA, 2));
  const fern = (seed, m) => (g) => { const r = dice(seed); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + r(-0.2, 0.2); const l = r(0.45, 0.8); const s = node(g, [0, 0, 0], [0, a, 0]); put(s, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, l * 1.0, l * 0.35), new THREE.Vector3(0, l * 0.5, l)), 8, 0.022, 5), M.leaf3); for (let q = 2; q < 9; q++) { const t = q / 9; const [y, z] = [2 * (1 - t) * t * l + t * t * l * 0.5, 2 * (1 - t) * t * l * 0.35 + t * t * l]; for (const k of [-1, 1]) put(s, ball(0.13 * (1.15 - t), 0.018, 0.045), q % 2 ? m : M.leaf, [k * 0.1 * (1.15 - t), y, z], [0, k * 0.5, 0]); } } };
  add("fern", fern(2, M.leaf2), fern(9, M.leaf));
  const grass = (seed) => (g) => { const r = dice(seed); for (let i = 0; i < 16; i++) { const [x, z] = [r(-0.36, 0.36), r(-0.2, 0.2)]; const h = r(0.22, 0.52); put(g, horn([[x, 0, z], [x + r(-0.05, 0.05), h * 0.6, z], [x + r(-0.22, 0.22), h, z + 0.03]], 0.045), [M.leaf, M.leaf2, M.leaf3][i % 3]); } };
  add("grass", grass(4), grass(12), grass(19));

  // ---------------------------------------------------- ruins and landmarks
  const pillar = (h, seed) => (g) => { put(g, box(0.8, 0.22, 0.8, 0.04), M.stone, [0, 0.11, 0]); put(g, cyl(0.27, 0.3, h, 10), M.stone2, [0, 0.2 + h / 2, 0]); for (let i = 0; i < 8; i++) put(g, box(0.06, h, 0.05, 0.02), M.stone, [Math.sin(i * 0.785) * 0.28, 0.2 + h / 2, Math.cos(i * 0.785) * 0.28], [0, i * 0.785, 0]); put(g, rock(seed, 0.33, 0.17, 0.33), M.stone, [0.02, 0.24 + h, 0]); chunks(g, seed, 6, 0.65, 0.16, M.stone); if (h > 1.4) put(g, plate([[-0.18, 0], [0.18, 0], [0.18, -0.8], [0, -0.68], [-0.18, -0.8]], 0.02), M.cloth, [0, 0.2 + h * 0.86, 0.34]); };
  add("pillar", pillar(1.7, 5), pillar(0.7, 9));
  add("obelisk", (g) => { put(g, box(0.95, 0.2, 0.95, 0.03), M.dark, [0, 0.1, 0]); put(g, new THREE.CylinderGeometry(0.24, 0.46, 2.2, 4), M.basalt3, [0, 1.25, 0], [0, Math.PI / 4, 0]); put(g, new THREE.ConeGeometry(0.245, 0.34, 4), M.glow, [0, 2.52, 0], [0, Math.PI / 4, 0]); put(g, ring(0.13, 0.03), M.glow, [0, 1.68, 0.255], [-0.07, 0, 0]); put(g, box(0.05, 0.75, 0.03, 0.01), M.glow, [0, 1.12, 0.3], [-0.07, 0, 0]); for (const s of [-1, 1]) put(g, box(0.2, 0.045, 0.03, 0.01), M.glow, [s * 0.09, 0.88, 0.325], [-0.07, 0, s * 0.5]); });
  add("brazier", (g) => { for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; put(g, tube([[Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], [Math.cos(a) * 0.1, 0.45, Math.sin(a) * 0.1], [Math.cos(a) * 0.24, 0.92, Math.sin(a) * 0.24]], 0.036), M.iron2); } put(g, lathe([[0, 0.72], [0.22, 0.76], [0.36, 0.98], [0.31, 1.0], [0, 0.9]]), M.iron); for (const [x, h] of [[0, 0.62], [-0.15, 0.4], [0.15, 0.45]]) put(g, horn([[x, 0.92, 0.03], [x * 1.4, 0.92 + h * 0.5, 0.03], [x * 0.6 + 0.04, 0.92 + h, 0.03]], 0.13), h > 0.5 ? M.hot : M.ember); });
  // --------------------------------------------- Chaos and Necron invasion
  add("banner", (g) => {
    put(g, cyl(0.05, 0.07, 2.7, 8), M.iron2, [0, 1.35, 0]); put(g, box(1.0, 0.08, 0.09, 0.02), M.iron, [0, 2.2, 0.02]);
    put(g, plate([[-0.42, 0], [0.42, 0], [0.4, -1.2], [0.16, -1.0], [0, -1.35], [-0.2, -1.02], [-0.4, -1.25]], 0.03), M.cloth, [0, 2.18, 0.06]);
    for (let i = 0; i < 8; i++) put(g, plate([[-0.03, 0.07], [0.03, 0.07], [0.03, 0.2], [0.075, 0.19], [0, 0.31], [-0.075, 0.19], [-0.03, 0.2]], 0.02, 0.006), M.gold, [0, 1.65, 0.1], [0, 0, (i * Math.PI) / 4]); put(g, ring(0.11, 0.025), M.gold, [0, 1.65, 0.1]);
    put(g, ball(0.15, 0.16, 0.15), M.bone, [0, 2.76, 0]); for (const s of [-1, 1]) { put(g, ball(0.035), M.dark, [s * 0.055, 2.78, 0.13]); put(g, horn([[s * 0.1, 2.84, 0], [s * 0.3, 2.9, 0], [s * 0.34, 3.12, 0.05]], 0.06), M.iron); put(g, cone(0.06, 0.24), M.iron, [s * 0.56, 2.2, 0.02], [0, 0, s * -1.57]); }
    chunks(g, 61, 6, 0.42, 0.15);
  });
  add("spikes", (g) => { put(g, box(2.1, 0.16, 0.2, 0.03), M.iron2, [0, 0.4, 0]); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) put(g, cone(0.085, 1.15, 8), i % 2 ? M.iron : M.basalt3, [i * 0.42 - 0.84, 0.46, s * 0.12], [s * 0.72, 0, i % 2 ? 0.1 : -0.08]); put(g, ball(0.16, 0.17, 0.16), M.bone, [0.42, 0.72, 0.16]); for (const k of [-1, 1]) put(g, ball(0.036), M.dark, [0.42 + k * 0.055, 0.74, 0.3]); put(g, tube([[-0.95, 0.42, 0.14], [-0.4, 0.2, 0.3], [0.1, 0.42, 0.14]], 0.03), M.iron); });
  add("skullpile", (g) => { const r = dice(44); for (let i = 0; i < 26; i++) { const k = Math.floor(i / 10); const a = r(0, 6.28); const d = r(0, 0.68 - k * 0.24); const [x, y, z] = [Math.cos(a) * d, 0.14 + k * 0.22, Math.sin(a) * d]; put(g, ball(0.15, 0.16, 0.15), M.bone, [x, y, z]); for (const s of [-1, 1]) put(g, ball(0.036), M.dark, [x + s * 0.055, y + 0.02, z + 0.125]); } put(g, cyl(0.035, 0.035, 1.2, 8), M.iron2, [0, 0.9, 0]); put(g, cone(0.09, 0.3), M.iron, [0, 1.6, 0]); for (const s of [-1, 1]) { put(g, cyl(0.055, 0.06, 0.26, 10), M.white, [s * 0.5, 0.5, 0.25]); put(g, cone(0.04, 0.13), M.ember, [s * 0.5, 0.7, 0.25]); } });
  const old = necrontyr();
  for (const name of ["pylon", "tomb", "shard"]) add(name, ...old[name]);
  add("beacon", (g) => { put(g, cyl(0.16, 0.24, 0.16, 10), M.iron2, [0, 0.08, 0]); put(g, cyl(0.045, 0.045, 0.6, 8), M.iron, [0, 0.42, 0]); put(g, ball(0.11, 0.12, 0.11), M.glow, [0, 0.8, 0]); put(g, ring(0.12, 0.022), M.hazard, [0, 0.68, 0], [Math.PI / 2, 0, 0]); });
  const pose = (name) => (_, i) => { for (const list of Object.values(all)) for (const g of list) g.visible = false; all[name][i].visible = true; };
  return { root, anims: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, [v.length, pose(k)]])) };
}
