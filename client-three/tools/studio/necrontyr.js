import * as THREE from "three";
import { ball, box, cyl, mat, node, plate, put, ring, tube } from "./kit.js";

/*
 * Necron architecture for the maps: blackstone cut to sharp planes, living-metal edges, and
 * jade light set deep in channels. Same names, sizes and footprints as before.
 */
export function necrontyr() {
  const M = {
    black: mat("#2c3944", "#242f39", { id: 90, gloss: 1 }), black2: mat("#35444f", "#2d3a45", { id: 91, gloss: 1 }), deep: mat("#141a20", "#0e1318", { id: 92 }),
    metal: mat("#64757d", "#56666e", { id: 93, gloss: 2 }), gold: mat("#dca548", "#b87c2a", { id: 94, gloss: 2 }), bone: mat("#b9c6c4", "#93a5a6", { id: 95, gloss: 2 }),
    jade: mat("#46f27a", "#b8ffc8", { id: 96, emit: 1 }), pale: mat("#d8ffe0", "#ffffff", { id: 97, emit: 1 }), dim: mat("#1f9c55", "#2fc46c", { id: 98, emit: 1 }),
  };
  const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
  /** A block with sloping sides: widths and depths at the foot and the top, standing on y = 0. */
  const taper = (w0, d0, w1, d1, h) => {
    const b = new THREE.BoxGeometry(1, 1, 1);
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setXYZ(i, p.getX(i) * (up ? w1 : w0), up ? h : 0, p.getZ(i) * (up ? d1 : d0)); }
    return flat(b);
  };
  /** Light in a groove: a dark channel with a bright line in it. */
  const channel = (g, w, h, at, turn = [0, 0, 0], m = M.jade) => { const n = node(g, at, turn); put(n, box(w + 0.07, h + 0.07, 0.03, 0.008), M.deep); put(n, box(w, h, 0.05, 0.008), m); return n; };
  /** The dynasty's sign: a ring over a staff with rays and a crescent. */
  const ankh = (g, at, k, m = M.jade, turn = [0, 0, 0]) => {
    const n = node(g, at, turn);
    n.scale.setScalar(k);
    put(n, ring(0.2, 0.05), m, [0, 0.36, 0]); put(n, ball(0.06, 0.06, 0.04), m, [0, 0.36, 0]);
    put(n, box(0.08, 0.72, 0.07, 0.01), m, [0, -0.24, 0]);
    for (const s of [-1, 1]) { put(n, box(0.34, 0.07, 0.07, 0.01), m, [s * 0.22, 0.0, 0], [0, 0, s * 0.5]); put(n, box(0.24, 0.06, 0.07, 0.01), m, [s * 0.16, -0.2, 0], [0, 0, s * 0.5]); }
    put(n, ring(0.44, 0.035, Math.PI * 0.8), m, [0, 0.3, 0], [0, 0, Math.PI * 1.1]);
    return n;
  };
  /** A column of small signs. */
  const glyphs = (g, at, n, k, turn = [0, 0, 0], seed = 1, m = M.jade) => {
    const c = node(g, at, turn);
    c.scale.setScalar(k);
    for (let i = 0; i < n; i++) {
      const y = -i * 0.3;
      const v = (seed * 7 + i * 5) % 6;
      if (v === 0) put(c, ring(0.09, 0.028), m, [0, y, 0]);
      if (v === 1) { put(c, box(0.2, 0.05, 0.04, 0.005), m, [0, y + 0.05, 0]); put(c, box(0.05, 0.16, 0.04, 0.005), m, [0, y - 0.03, 0]); }
      if (v === 2) { put(c, ring(0.1, 0.028, Math.PI), m, [0, y - 0.03, 0]); put(c, ball(0.035, 0.035, 0.03), m, [0, y - 0.01, 0]); }
      if (v === 3) for (const s of [-1, 1]) put(c, box(0.15, 0.045, 0.04, 0.005), m, [s * 0.05, y, 0], [0, 0, s * 0.8]);
      if (v === 4) { put(c, box(0.05, 0.2, 0.04, 0.005), m, [-0.05, y, 0]); put(c, box(0.05, 0.12, 0.04, 0.005), m, [0.05, y - 0.04, 0]); }
      if (v === 5) { put(c, ring(0.09, 0.028, Math.PI), m, [0, y + 0.03, 0], [0, 0, Math.PI]); put(c, box(0.05, 0.12, 0.04, 0.005), m, [0, y - 0.07, 0]); }
    }
  };
  /** A flat blade bent along a circle, pointed at both ends: [radius, widest, from, to]. */
  const blade = (r, w, a0, a1, d, bev = 0.03, lean = 0.6) => {
    const [out, inn] = [[], []];
    for (let i = 0; i <= 22; i++) { const t = i / 22; const a = a0 + (a1 - a0) * t; const v = w * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** lean; out.push([Math.cos(a) * (r + v * 0.5), Math.sin(a) * (r + v * 0.5)]); inn.unshift([Math.cos(a) * (r - v * 0.5), Math.sin(a) * (r - v * 0.5)]); }
    return plate([...out, ...inn], d, bev);
  };
  const crystal = (r, h) => flat(new THREE.OctahedronGeometry(1).scale(r, h, r));
  /** A long-dead face of living metal. */
  const mask = (g, at, k, turn = [0, 0, 0]) => {
    const n = node(g, at, turn);
    n.scale.setScalar(k);
    put(n, ball(0.24, 0.27, 0.22), M.bone, [0, 0.06, 0]); put(n, plate([[-0.17, 0.02], [0.17, 0.02], [0.12, -0.26], [0.07, -0.34], [-0.07, -0.34], [-0.12, -0.26]], 0.16, 0.03), M.bone, [0, 0, 0.1]);
    put(n, box(0.36, 0.05, 0.1, 0.02), M.bone, [0, 0.1, 0.17]);
    for (const s of [-1, 1]) { put(n, ball(0.075, 0.06, 0.05), M.deep, [s * 0.1, 0.025, 0.18]); put(n, ball(0.038, 0.03, 0.04), M.jade, [s * 0.1, 0.02, 0.215]); put(n, box(0.03, 0.2, 0.06, 0.01), M.metal, [s * 0.18, -0.12, 0.12], [0, 0, s * -0.22]); }
    put(n, plate([[-0.03, 0], [0.03, 0], [0, -0.09]], 0.03, 0.004), M.deep, [0, -0.02, 0.2]);
    for (let i = -2; i <= 2; i++) put(n, box(0.018, 0.09, 0.03, 0.004), M.deep, [i * 0.04, -0.23, 0.185]);
    return n;
  };

  const pylon = (h, wide) => (g) => {
    const k = h / 2.6;
    put(g, taper(1.3, 1.1, 1.16, 0.96, 0.12), M.black2); put(g, taper(1.08, 0.88, 0.8, 0.62, 0.3), M.black, [0, 0.12, 0]); put(g, taper(0.84, 0.66, 0.84, 0.66, 0.05), M.metal, [0, 0.4, 0]);
    channel(g, 0.72, 0.045, [0, 0.25, 0.41], [-0.44, 0, 0]);
    for (const s of [-1, 1]) { put(g, taper(0.16, 0.3, 0.1, 0.2, 0.34), M.metal, [s * 0.52, 0.06, 0.16]); put(g, crystal(0.045, 0.1), M.jade, [s * 0.52, 0.48, 0.16]); }
    // Neck and the great crescent, open to the sky
    put(g, taper(0.42, 0.34, 0.2, 0.2, 0.42 * k), M.black, [0, 0.44, 0]); glyphs(g, [0, 0.44 + 0.3 * k, 0.17], 1, 0.7, [-0.2, 0, 0], 2);
    const c = node(g, [0, 0.62 + h * 0.42, 0]);
    const r = h * 0.35;
    for (const s of [-1, 1]) {
      const half = node(c, [0, 0, 0], [0, s < 0 ? Math.PI : 0, 0]);
      half.scale.x = wide;
      put(half, blade(r, 0.46 * k + 0.05, -Math.PI * 0.5, Math.PI * 0.38, 0.16, 0.05, 0.85), M.black);
      put(half, blade(r + 0.19 * k, 0.1, -Math.PI * 0.46, Math.PI * 0.4, 0.22, 0.025), M.metal);
      put(half, blade(r - 0.02, 0.07, -Math.PI * 0.4, Math.PI * 0.26, 0.36, 0.005), M.jade);
      put(half, blade(r - 0.02, 0.17, -Math.PI * 0.42, Math.PI * 0.28, 0.32, 0.005), M.deep);
      for (const a of [-0.9, -0.25, 0.4]) { const n = node(half, [Math.cos(a) * r, Math.sin(a) * r, 0], [0, 0, a]); put(n, box(0.4 * k + 0.06, 0.07, 0.4, 0.02), M.metal); }
    }
    put(c, crystal(0.17 * k + 0.03, 0.46 * k), M.jade); put(c, crystal(0.08 * k, 0.3 * k), M.pale, [-0.02, 0.05, 0.14 * k]);
    for (const s of [-1, 1]) { put(c, tube([[s * r * 0.86, -0.1 * k, 0], [s * r * 0.5, -0.16 * k, 0.06], [s * 0.2 * k, 0.0, 0.05]], 0.03), M.metal); put(c, crystal(0.045, 0.12 * k), M.metal, [s * 0.2, 0.62 * k - 0.05, 0]); }
    put(c, ring(0.29 * k + 0.03, 0.026), M.gold, [0, 0, 0], [Math.PI / 2 - 0.35, 0, 0]);
  };

  const tomb = (g) => {
    put(g, taper(1.5, 1.16, 1.38, 1.04, 0.12), M.black2); put(g, taper(1.26, 0.94, 1.18, 0.86, 0.14), M.black, [0, 0.12, 0]); channel(g, 0.9, 0.035, [0, 0.19, 0.46], [-0.28, 0, 0]);
    const s6 = (k, a = 0) => [[-0.34 * k, a], [0.34 * k, a], [0.52 * k, 1.12], [0.4 * k, 1.62 + a * -0.4], [0.16 * k, 1.84 - a], [-0.16 * k, 1.84 - a], [-0.4 * k, 1.62 + a * -0.4], [-0.52 * k, 1.12]];
    const b = node(g, [0, 0.26, -0.04], [-0.1, 0, 0]);
    put(b, plate(s6(1.12, -0.02), 0.4, 0.05), M.black); put(b, plate(s6(1.02, 0.02), 0.5, 0.03), M.metal); put(b, plate(s6(0.9, 0.09), 0.53, 0.02), M.deep); put(b, plate(s6(0.8, 0.13), 0.55, 0.02), M.dim);
    // The sleeper inside: ribs, crossed arms, face
    const z = 0.3;
    mask(b, [0, 1.38, z + 0.02], 0.92);
    put(b, plate([[-0.3, 0], [0.3, 0], [0.2, -0.46], [0.1, -0.58], [-0.1, -0.58], [-0.2, -0.46]], 0.1, 0.03), M.black2, [0, 1.12, z]);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(b, box(0.2 - i * 0.025, 0.05, 0.08, 0.015), M.bone, [s * (0.13 - i * 0.01), 0.8 - i * 0.075 + 0.02, z + 0.06], [0, 0, s * 0.28]);
    for (const s of [-1, 1]) { put(b, ball(0.12, 0.11, 0.1), M.metal, [s * 0.32, 1.06, z + 0.04]); put(b, tube([[s * 0.32, 1.04, z + 0.08], [s * 0.3, 0.8, z + 0.14], [s * -0.12, 0.94, z + 0.18]], 0.045), M.bone); put(b, box(0.1, 0.09, 0.07, 0.02), M.metal, [s * -0.15, 0.95, z + 0.18], [0, 0, s * 0.5]); put(b, box(0.09, 0.42, 0.09, 0.02), M.bone, [s * 0.09, 0.32, z + 0.03]); }
    put(b, crystal(0.055, 0.075), M.jade, [0, 1.03, z + 0.16]);
    put(b, plate([[-0.13, 0], [0.13, 0], [0.08, -0.4], [-0.08, -0.4]], 0.08, 0.02), M.metal, [0, 0.58, z + 0.06]); glyphs(b, [0, 0.52, z + 0.12], 1, 0.75, [0, 0, 0], 0);
    // Guard posts
    for (const s of [-1, 1]) { const p = node(g, [s * 0.6, 0.12, 0.3]); put(p, taper(0.2, 0.2, 0.12, 0.12, 0.72), M.black2); put(p, taper(0.16, 0.16, 0.16, 0.16, 0.04), M.metal, [0, 0.72, 0]); put(p, crystal(0.07, 0.15), M.jade, [0, 0.92, 0]); channel(p, 0.03, 0.4, [0, 0.36, 0.088], [-0.055, 0, 0]); }
    ankh(b, [0, 1.98, 0], 0.26, M.metal);
  };

  const shard = (seed, n) => (g) => {
    let q = seed * 9301;
    const r = (a, b) => { q = (q * 16807 + 11) % 2147483647; return a + (b - a) * (q / 2147483647); };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r(0, 0.7); const d = i ? r(0.3, 0.6) : 0; const h = i ? r(0.45, 1.05) : 1.75; const w = i ? r(0.09, 0.14) : 0.2;
      const s = node(g, [Math.cos(a) * d, -0.04, Math.sin(a) * d * 0.75], [Math.sin(a) * 0.42 * (i ? 1 : 0.1), r(-0.5, 0.5) + 0.4, -Math.cos(a) * 0.42 * (i ? 1 : 0.15)]);
      const m = i % 3 === 1 ? M.jade : i % 2 ? M.black2 : M.black;
      if (m === M.jade) { put(s, crystal(w * 1.15, h * 0.62), m, [0, h * 0.4, 0]); put(s, crystal(w * 0.6, h * 0.4), M.pale, [-w * 0.3, h * 0.42, w * 0.5]); continue; }
    put(s, taper(w * 1.6, w * 1.6, w * 2, w * 2, h * 0.55), m); put(s, taper(w * 2, w * 2, 0.02, 0.05, h * 0.55), m === M.black ? M.black2 : m, [0, h * 0.55, 0]);
      { put(s, taper(w * 2.12, w * 2.12, w * 2.12, w * 2.12, 0.035), M.metal, [0, h * 0.53, 0]); channel(s, 0.03, h * 0.4, [0, h * 0.3, w * 0.94], [0.05, 0, 0]); if (!i) { glyphs(s, [0, 1.12, 0.185], 1, 0.6, [0, 0, 0], seed); channel(s, 0.03, h * 0.4, [w * 0.94, h * 0.3, 0], [0, Math.PI / 2, 0]); } }
    }
    for (let i = 0; i < 7; i++) { const a = r(0, 6.28); const d = r(0.6, 0.95); put(g, crystal(r(0.05, 0.11), r(0.06, 0.15)), i % 3 ? M.black2 : M.jade, [Math.cos(a) * d, 0.05, Math.sin(a) * d * 0.8], [r(0, 3), r(0, 3), 0]); }
    for (let i = 0; i < 2; i++) put(g, crystal(0.06, 0.12), M.black2, [r(-0.4, 0.4), r(1.5, 1.95), 0.1], [r(0, 1), r(0, 3), r(0, 1)]); // pieces that hang in the air
  };

  const monolith = (g) => {
    put(g, taper(6.5, 5.9, 6.2, 5.6, 0.2), M.black2); put(g, taper(6.0, 5.4, 5.7, 5.1, 0.28), M.black, [0, 0.2, 0]); put(g, taper(5.72, 5.12, 5.72, 5.12, 0.06), M.metal, [0, 0.47, 0]);
    // Two great steps with a lit seam between
    const [W0, W1, H1] = [5.2, 3.7, 1.75]; put(g, taper(W0, W0 * 0.9, W1, W1 * 0.9, H1), M.black, [0, 0.52, 0]);
    put(g, taper(W1 * 1.0, W1 * 0.9, W1 * 1.0, W1 * 0.9, 0.1), M.jade, [0, 2.27, 0]); put(g, taper(W1 * 1.08, W1 * 0.98, W1 * 1.04, W1 * 0.94, 0.14), M.metal, [0, 2.35, 0]);
    put(g, taper(3.4, 3.06, 1.9, 1.7, 1.65), M.black, [0, 2.49, 0]); put(g, taper(2.0, 1.8, 2.0, 1.8, 0.07), M.jade, [0, 4.13, 0]); put(g, taper(2.2, 2.0, 2.04, 1.84, 0.16), M.metal, [0, 4.19, 0]);
    // Raised armour panels on the front slopes
    const lean = Math.atan2((W0 - W1) * 0.45, H1); const front = (y) => (W0 * 0.45) - ((W0 - W1) * 0.45 * (y - 0.52)) / H1;
    for (const s of [-1, 1]) {
      const p = node(g, [s * 1.52, 1.36, front(1.36) + 0.02], [-lean, 0, 0]);
      put(p, plate([[-0.62, -0.72], [0.74, -0.72], [0.46, 0.72], [-0.62, 0.72]].map(([x, y]) => [s * x, y]), 0.14, 0.04), M.black2); put(p, plate([[-0.5, -0.6], [0.58, -0.6], [0.35, 0.6], [-0.5, 0.6]].map(([x, y]) => [s * x, y]), 0.17, 0.02), M.black);
      for (let i = 0; i < 3; i++) { channel(p, 0.045, 1.0 - i * 0.08, [s * (-0.36 + i * 0.27), -0.03 - i * 0.02, 0.09]); put(p, ring(0.055, 0.02), M.jade, [s * (-0.36 + i * 0.27), 0.52 - i * 0.06, 0.11]); }
      const u = node(g, [s * 0.86, 3.28, 1.53 - (0.68 * (3.28 - 2.49)) / 1.65 + 0.02], [-0.39, 0, 0]);
      put(u, plate([[-0.42, -0.62], [0.52, -0.62], [0.16, 0.6], [-0.42, 0.6]].map(([x, y]) => [s * x, y]), 0.12, 0.03), M.black2); glyphs(u, [s * -0.2, 0.42, 0.08], 4, 0.78, [0, 0, 0], s > 0 ? 3 : 4); channel(u, 0.04, 0.85, [s * 0.1, -0.1, 0.07]);
      // Flank ribs, seen in outline
      for (let i = 0; i < 4; i++) put(g, taper(0.2, 0.34, 0.12, 0.26, 1.5), M.metal, [s * (2.52 - 0.0), 0.5, 1.1 - i * 0.85], [0, 0, s * 0.4]);
      // Corner horns: gauss arcs
      const c = node(g, [s * 2.72, 0.42, 2.3]);
      put(c, taper(0.86, 0.86, 0.66, 0.66, 0.4), M.black2); put(c, taper(0.7, 0.7, 0.7, 0.7, 0.06), M.metal, [0, 0.4, 0]);
      const hn = node(c, [s * -0.72, 1.35, 0], [0, s < 0 ? Math.PI : 0, 0]);
      put(hn, blade(0.98, 0.46, -0.95, 1.15, 0.28, 0.06, 0.7), M.black); put(hn, blade(1.17, 0.12, -0.85, 1.1, 0.36, 0.03), M.metal); put(hn, blade(0.96, 0.19, -0.72, 0.85, 0.46, 0.005), M.deep); put(hn, blade(0.96, 0.08, -0.7, 0.82, 0.5, 0.005), M.jade);
      put(c, crystal(0.13, 0.32), M.jade, [s * -0.12, 1.38, 0.0]); for (const y of [0.95, 1.8]) put(c, ball(0.08), M.gold, [s * -0.12, y, 0]);
    }
    // The gate: nested frames around a pool of light
    const d = node(g, [0, 0.5, 2.36]);
    const door = (w0, w1, h) => [[-w0, 0], [w0, 0], [w1, h], [w1 * 0.62, h + 0.24], [-w1 * 0.62, h + 0.24], [-w1, h]];
    put(d, plate(door(1.12, 0.9, 1.92), 0.9, 0.05), M.black2, [0, 0, -0.2]); put(d, plate(door(0.98, 0.77, 1.78), 1.0, 0.03), M.metal, [0, 0, -0.2]); put(d, plate(door(0.87, 0.67, 1.68), 1.05, 0.02), M.deep, [0, 0, -0.2]); put(d, plate(door(0.76, 0.57, 1.58), 1.09, 0.01), M.dim, [0, 0, -0.2]); put(d, plate(door(0.56, 0.41, 1.36), 1.12, 0.01), M.jade, [0, 0.08, -0.2]); put(d, plate(door(0.3, 0.21, 1.0), 1.15, 0.01), M.pale, [0, 0.2, -0.2]);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(d, box(0.17, 0.09, 0.16, 0.02), M.metal, [s * (0.97 - i * 0.055), 0.32 + i * 0.42, 0.34]);
    put(d, taper(2.1, 0.5, 1.9, 0.3, 0.1), M.black2, [0, -0.04, 0.62]); put(d, taper(1.7, 0.4, 1.6, 0.3, 0.09), M.metal, [0, 0.03, 0.5]);
    ankh(g, [0, 3.62, 1.2], 0.8, M.gold, [-0.39, 0, 0]); mask(g, [0, 2.86, 2.5], 1.25, [-0.1, 0, 0]);
    for (const s of [-1, 1]) put(g, plate([[0, 0.06], [s * 0.5, 0.16], [s * 0.92, 0.02], [s * 0.5, -0.02], [0, -0.1]], 0.08, 0.02), M.gold, [s * 0.26, 2.72, 2.46], [-0.2, 0, 0]);
    // Crystal in its cradle
    put(g, taper(1.3, 1.2, 0.8, 0.7, 0.3), M.black2, [0, 4.34, 0]);
    put(g, crystal(0.42, 0.92), M.jade, [0, 5.4, 0]); put(g, crystal(0.2, 0.62), M.pale, [-0.05, 5.48, 0.3]);
    for (const s of [-1, 1]) { const h = node(g, [0, 5.34, 0], [0, s < 0 ? Math.PI : 0, 0]); put(h, blade(0.86, 0.26, -1.25, 0.95, 0.22, 0.04, 0.6), M.black); put(h, blade(0.97, 0.085, -1.2, 0.98, 0.26, 0.02), M.metal); put(h, blade(0.85, 0.055, -1.0, 0.6, 0.36, 0.005), M.jade); }
    put(g, ring(0.62, 0.035), M.gold, [0, 5.36, 0], [Math.PI / 2 - 0.3, 0, 0]);
  };
  return { pylon: [pylon(2.6, 1), pylon(1.8, 1.2)], tomb: [tomb], shard: [shard(15, 6), shard(27, 8), shard(39, 4)], monolith: [monolith] };
}

/** How these are lit in the studio. Mild: in the game lamps and rim light come on top. */
export const TOMB_LIGHT = { blot: 0, lit: { key: [-0.55, 0.8, 0.55], sun: "#a9babd", shade: "#5f6f9a", rim: "#1c9c58", rimDir: [0.9, -0.2], reach: 4.6, mid: [0, 2, 0] } };
