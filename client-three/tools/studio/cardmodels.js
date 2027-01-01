import * as THREE from "three";
import { ball, box, cap, cone, cyl, horn, lathe, mat, node, plate, put, ring, shell, tube } from "./kit.js";
import { bareClaw, marine } from "./marine.js";
import { servoSkull } from "./weapons.js";

/*
 * What stands in the middle of each card, built large and with real detail.
 * Origin = middle of the card, +Z toward the viewer, 1 unit = 200 pixels of the 512 x 800 painting.
 */
export const gold = () => mat("#f0ae38", "#c98524", { id: 60, gloss: 2 });
export const steel = () => mat("#7f8ca8", "#6b7893", { id: 61, gloss: 2 });
export const gunmetal = () => mat("#4b4a5a", "#3a3947", { id: 62, gloss: 1 });
export const black = () => mat("#2b2a36", "#201f2a", { id: 63 });
export const blue = () => mat("#2f63e6", "#2450c2", { id: 64, gloss: 1 });
export const bone = () => mat("#f2e8d2", "#d6c6a4", { id: 65, gloss: 1 });

export const eagle = (parent, p, k, m, r = [0, 0, 0]) => {
  const g = node(parent, p, r);
  g.scale.setScalar(k);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) put(g, plate([[0, -0.05], [s * (1.05 - i * 0.13), -0.06], [s * (1.2 - i * 0.14), 0.02], [s * (1.0 - i * 0.13), 0.07], [0, 0.07]], 0.06, 0.015), m, [s * 0.12, 0.24 - i * 0.105, -i * 0.012], [0, 0, s * (0.3 - i * 0.075)]);
    put(g, ball(0.1, 0.12, 0.1), m, [s * 0.13, 0.42, 0.08]);
    put(g, cone(0.045, 0.14, 8), m, [s * 0.25, 0.41, 0.1], [0, 0, s * -1.6]);
    put(g, plate([[0, 0], [s * 0.16, -0.12], [s * 0.1, -0.24], [0, -0.16]], 0.05, 0.01), m, [s * 0.03, -0.32, 0.02]);
  }
  put(g, ball(0.15, 0.32, 0.11), m, [0, 0.02, 0.05]);
  return g;
};
export const skull = (parent, p, k, r = [0, 0, 0]) => {
  const g = node(parent, p, r);
  const [B, D] = [bone(), black()];
  g.scale.setScalar(k);
  put(g, ball(0.3, 0.29, 0.3), B, [0, 0.06, 0]);
  put(g, box(0.34, 0.2, 0.3, 0.07), B, [0, -0.2, 0.07]);
  for (const s of [-1, 1]) { put(g, ball(0.088, 0.095, 0.08), D, [s * 0.12, 0.0, 0.25]); put(g, box(0.1, 0.07, 0.14, 0.03), B, [s * 0.2, -0.09, 0.18]); }
  put(g, cone(0.045, 0.1, 3), D, [0, -0.11, 0.3]);
  for (let i = -2; i <= 2; i++) put(g, box(0.05, 0.085, 0.05, 0.012), B, [i * 0.06, -0.3, 0.2]);
  return g;
};
export const seal = (parent, p, k, r = [0, 0, 0]) => {
  const g = node(parent, p, r);
  g.scale.setScalar(k);
  const paper = mat("#f0dfb2", "#d5bd86", { id: 70 });
  put(g, plate([[-0.09, 0], [0.09, 0], [0.12, -0.62], [0.05, -0.56], [-0.02, -0.66], [-0.1, -0.58]], 0.012, 0.004), paper, [-0.05, -0.02, 0], [0, 0, -0.12]);
  put(g, plate([[-0.08, 0], [0.08, 0], [0.1, -0.44], [0.0, -0.38], [-0.08, -0.46]], 0.012, 0.004), paper, [0.08, -0.02, -0.01], [0, 0, 0.2]);
  for (let i = 0; i < 6; i++) put(g, box(0.12, 0.012, 0.01, 0.002), black(), [-0.06 - i * 0.008, -0.16 - i * 0.065, 0.014], [0, 0, -0.1]);
  put(g, cyl(0.13, 0.13, 0.06, 18), mat("#c1212a", "#93141f", { id: 71, gloss: 1 }), [0, 0, 0.03], [Math.PI / 2, 0, 0]);
  put(g, ring(0.075, 0.018), mat("#c1212a", "#93141f", { id: 71, gloss: 1 }), [0, 0, 0.07]);
};

/** The bolt rifle, muzzle along +X. */
export function rifle(hot) {
  const g = node(null);
  const [G, D, S, A] = [gunmetal(), black(), steel(), gold()];
  const red = mat("#c42a24", "#951a1c", { id: 66, gloss: 1 });
  const fire = mat("#ff9a2e", "#ffe28a", { id: 67, emit: 1 });
  put(g, box(1.7, 0.5, 0.36, 0.05), G, [0, 0, 0]);
  put(g, plate([[-0.85, 0.18], [0.75, 0.18], [0.86, 0.3], [0.8, 0.44], [-0.6, 0.44], [-0.85, 0.34]], 0.3, 0.03), red);
  put(g, box(1.45, 0.07, 0.38, 0.02), A, [0.02, 0.19, 0]);
  for (let i = 0; i < 7; i++) put(g, box(0.055, 0.13, 0.34, 0.015), D, [-0.32 + i * 0.13, 0.35, 0]);
  // Barrel in its shroud, and a heavy brake
  put(g, cyl(0.16, 0.16, 0.8, 24), G, [1.15, 0.06, 0], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(g, ball(0.05, 0.05, 0.03), hot ? fire : D, [0.92 + i * 0.15, 0.06 + s * 0.03, 0.15]);
  put(g, box(0.4, 0.4, 0.38, 0.06), G, [1.6, 0.06, 0]);
  for (const x of [1.5, 1.62, 1.74]) put(g, box(0.055, 0.24, 0.42, 0.015), hot ? fire : D, [x, 0.08, 0]);
  put(g, ring(0.12, 0.04), S, [1.81, 0.06, 0], [0, Math.PI / 2, 0]);
  put(g, cyl(0.105, 0.105, 0.03, 20), hot ? fire : D, [1.815, 0.06, 0], [0, 0, Math.PI / 2]);
  put(g, box(0.55, 0.14, 0.2, 0.04), D, [1.12, -0.16, 0]);
  // Curved magazine with a window on the rounds
  for (let i = 0; i < 6; i++) put(g, box(0.4, 0.17, 0.24, 0.03), i % 2 ? G : D, [0.28 + i * i * 0.012, -0.3 - i * 0.12, 0], [0, 0, 0.04 + i * 0.05]);
  for (let i = 0; i < 4; i++) put(g, cyl(0.042, 0.042, 0.22, 10), A, [0.29 + i * i * 0.014, -0.4 - i * 0.13, 0.125], [0, 0, Math.PI / 2 + 0.08 + i * 0.04]);
  // Grip, guard, stock
  put(g, box(0.22, 0.56, 0.24, 0.07), D, [-0.42, -0.45, 0], [0, 0, -0.28]);
  for (let i = 0; i < 4; i++) put(g, box(0.24, 0.035, 0.26, 0.012), G, [-0.4 - i * 0.033, -0.34 - i * 0.11, 0], [0, 0, -0.28]);
  put(g, tube([[-0.28, -0.24, 0], [-0.24, -0.5, 0], [-0.02, -0.52, 0], [0.06, -0.26, 0]], 0.032), S);
  put(g, horn([[-0.14, -0.25, 0], [-0.13, -0.36, 0], [-0.08, -0.43, 0]], 0.035), A);
  put(g, plate([[-0.8, 0.2], [-0.8, -0.22], [-1.02, -0.3], [-1.55, -0.42], [-1.62, -0.36], [-1.58, 0.16], [-1.1, 0.2]], 0.28, 0.04), G);
  put(g, plate([[-1.02, 0.08], [-1.02, -0.17], [-1.38, -0.25], [-1.38, 0.06]], 0.32, 0.02), red);
  put(g, box(0.1, 0.62, 0.32, 0.04), D, [-1.62, -0.1, 0], [0, 0, 0.05]);
  // Scope
  put(g, box(0.7, 0.07, 0.16, 0.02), D, [-0.2, 0.48, 0]);
  put(g, cyl(0.105, 0.105, 0.72, 20), G, [-0.18, 0.62, 0], [0, 0, Math.PI / 2]);
  for (const x of [-0.5, 0.2]) { put(g, cyl(0.145, 0.125, 0.14, 20), D, [x, 0.62, 0], [0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2]); put(g, ring(0.13, 0.02), A, [x + (x < 0 ? -0.06 : 0.06), 0.62, 0], [0, Math.PI / 2, 0]); }
  put(g, cyl(0.1, 0.1, 0.02, 18), mat("#ff4a35", "#ffb08a", { id: 68, emit: 1 }), [0.285, 0.62, 0], [0, 0, Math.PI / 2]);
  put(g, box(0.12, 0.1, 0.16, 0.03), G, [0.95, 0.31, 0]); put(g, plate([[-0.03, 0], [0.05, 0], [0.02, 0.16], [-0.01, 0.16]], 0.05, 0.01), D, [1.62, 0.26, 0]);
  eagle(g, [-0.12, -0.02, 0.2], 0.32, A);
  skull(g, [0.68, 0.02, 0.18], 0.3);
  seal(g, [-0.62, 0.06, 0.2], 0.52);
  put(g, tube([[-0.9, 0.1, 0.2], [-0.95, -0.55, 0.26], [-0.6, -0.85, 0.3], [-0.42, -0.75, 0.2]], 0.026, 40), A);
  put(g, ball(0.05), A, [-0.42, -0.75, 0.2]);
  return g;
}

export function shieldModel(charged) {
  const g = node(null);
  const [A, B, S, W] = [gold(), blue(), steel(), bone()];
  const glow = mat("#8df0ff", "#e8fdff", { id: 72, emit: 1 });
  const out = (k, dy = 0) => [[-0.86 * k, 1.16 * k + dy], [-0.5 * k, 1.3 * k + dy], [0, 1.22 * k + dy], [0.5 * k, 1.3 * k + dy], [0.86 * k, 1.16 * k + dy], [0.92 * k, 0.4 * k + dy], [0.8 * k, -0.45 * k + dy], [0.42 * k, -1.08 * k + dy], [0, -1.46 * k + dy], [-0.42 * k, -1.08 * k + dy], [-0.8 * k, -0.45 * k + dy], [-0.92 * k, 0.4 * k + dy]];
  put(g, plate(out(1.04), 0.16, 0.05), S);
  put(g, plate(out(0.99), 0.24, 0.05), A);
  put(g, plate(out(0.88), 0.3, 0.05), B);
  // Raised cross bars and rivets
  put(g, box(0.17, 2.36, 0.12, 0.04), A, [0, -0.02, 0.2]);
  put(g, box(1.52, 0.17, 0.12, 0.04), A, [0, 0.42, 0.2]);
  for (const [x, y] of out(0.945)) put(g, ball(0.055), S, [x, y, 0.16]);
  for (const s of [-1, 1]) for (const y of [0.86, -0.1, -0.6]) put(g, ball(0.045), A, [s * (y < -0.4 ? 0.36 : 0.52), y, 0.21]);
  put(g, cyl(0.52, 0.56, 0.12, 40), A, [0, 0.36, 0.24], [Math.PI / 2, 0, 0]);
  put(g, cyl(0.43, 0.43, 0.14, 40), charged ? glow : B, [0, 0.36, 0.26], [Math.PI / 2, 0, 0]);
  const o = node(g, [0, 0.34, 0.36]);
  put(o, ring(0.21, 0.062, Math.PI * 1.35), W, [0, -0.02, 0], [0, 0, Math.PI * 0.825]);
  for (const s of [-1, 1]) put(o, box(0.2, 0.09, 0.09, 0.02), W, [s * 0.235, 0.17, 0]);
  eagle(g, [0, -0.5, 0.3], 0.5, A);
  skull(g, [0, 1.02, 0.3], 0.42);
  seal(g, [0.6, -0.1, 0.24], 0.7, [0, 0, 0.1]);
  for (const s of [-1, 1]) put(g, box(0.07, 0.5, 0.05, 0.02), glow, [s * 0.68, 0.1, 0.19], [0, 0, s * 0.1]);
  return g;
}

/** Thunder hammer, head up. */
export function hammerModel(charged) {
  const g = node(null);
  const [A, S, D, B] = [gold(), steel(), black(), blue()];
  const wrap = mat("#7d4a2e", "#56311f", { id: 73, pattern: 1, freq: 11 });
  const glow = mat(charged ? "#9df6ff" : "#5fd6ff", "#e8fdff", { id: 74, emit: 1 });
  put(g, cyl(0.085, 0.085, 2.7, 18), S, [0, -0.75, 0]);
  put(g, cyl(0.11, 0.11, 0.95, 18), wrap, [0, -1.35, 0]);
  for (const y of [-0.84, -1.86]) put(g, cyl(0.135, 0.135, 0.1, 20), A, [0, y, 0]);
  put(g, lathe([[0, 0.12], [0.13, 0.08], [0.17, -0.04], [0.1, -0.16], [0, -0.3]]), A, [0, -2.02, 0]);
  put(g, box(0.62, 0.86, 0.66, 0.08), S, [0, 0.56, 0]);
  for (const s of [-1, 1]) {
    put(g, plate([[0, 0.5], [0.4, 0.58], [0.62, 0.5], [0.62, -0.5], [0.4, -0.58], [0, -0.5]].map(([x, y]) => [s * x, y]), 0.86, 0.06), S, [s * 0.28, 0.56, 0]);
    put(g, box(0.12, 0.92, 0.98, 0.05), A, [s * 0.52, 0.56, 0]);
    put(g, box(0.16, 0.8, 0.7, 0.05), glow, [s * 0.94, 0.56, 0]);
    put(g, box(0.08, 1.04, 0.9, 0.04), D, [s * 0.86, 0.56, 0]);
    for (const y of [0.3, 0.56, 0.82]) put(g, box(0.18, 0.09, 0.06, 0.02), glow, [s * 0.7, y, 0.47]);
  }
  put(g, plate([[-0.3, 0.36], [0.3, 0.36], [0.36, 0], [0.18, -0.36], [0, -0.48], [-0.18, -0.36], [-0.36, 0]], 0.16, 0.03), B, [0, 0.58, 0.36]);
  put(g, plate([[-0.36, 0.42], [0.36, 0.42], [0.43, 0], [0.22, -0.42], [0, -0.56], [-0.22, -0.42], [-0.43, 0]], 0.1, 0.03), A, [0, 0.58, 0.34]);
  skull(g, [0, 0.62, 0.44], 0.62);
  for (const s of [-1, 1]) put(g, horn([[s * 0.1, 0.0, 0.1], [s * 0.36, -0.1, 0.16], [s * 0.42, 0.14, 0.2]], 0.07), A);
  put(g, box(0.5, 0.14, 0.5, 0.04), A, [0, 1.04, 0]); put(g, cone(0.18, 0.34, 4), A, [0, 1.26, 0], [0, 0.78, 0]);
  seal(g, [0.12, -0.22, 0.12], 0.72);
  put(g, tube([[-0.1, 0.0, 0.1], [-0.42, -0.5, 0.2], [-0.24, -1.0, 0.18], [-0.08, -0.84, 0.12]], 0.028, 36), A);
  return g;
}

/** An armoured hand, palm up, fingers curled round something that is not there. */
function gauntlet() {
  const g = node(null);
  const [A, B, D] = [gold(), blue(), black()];
  put(g, lathe([[0, -1.5], [0.44, -1.5], [0.5, -1.2], [0.42, -0.7], [0.32, -0.34], [0, -0.3]]), B);
  put(g, lathe([[0.43, -0.76], [0.5, -0.72], [0.49, -0.6], [0.4, -0.58]]), A); put(g, lathe([[0.33, -0.42], [0.39, -0.38], [0.37, -0.28], [0.3, -0.27]]), A);
  put(g, plate([[-0.18, 0], [0.18, 0], [0.24, -0.6], [0, -0.78], [-0.24, -0.6]], 0.08, 0.02), B, [0, -0.6, 0.42], [0.14, 0, 0]);
  eagle(g, [0, -0.98, 0.5], 0.3, A, [0.12, 0, 0]);
  put(g, box(0.62, 0.42, 0.34, 0.12), D, [0, -0.04, 0]); put(g, box(0.56, 0.3, 0.12, 0.05), B, [0, -0.06, 0.18]);
  const finger = (x, z, bend, len, side) => {
    let j = node(g, [x, 0.12, z], [bend * 0.3, 0, side]);
    for (let i = 0; i < 3; i++) { const l = len * [1, 0.78, 0.6][i]; put(j, cap(0.082 - i * 0.008, l * 0.7), D, [0, l / 2, 0]); put(j, box(0.17 - i * 0.02, l * 0.62, 0.13, 0.04), B, [0, l / 2, 0.055]); put(j, ball(0.075), A, [0, 0, 0.05]); j = node(j, [0, l, 0], [bend, 0, 0]); }
  };
  finger(-0.24, 0, -0.42, 0.34, 0.3); finger(-0.08, 0.02, -0.38, 0.4, 0.1); finger(0.09, 0.02, -0.38, 0.38, -0.1); finger(0.25, 0, -0.42, 0.32, -0.3);
  const t = node(g, [-0.33, -0.14, 0.1], [0.2, 0.4, 1.0]);
  put(t, cap(0.09, 0.22), D, [0, 0.14, 0]); put(t, box(0.17, 0.2, 0.14, 0.05), B, [0, 0.12, 0.05]); const t2 = node(t, [0, 0.3, 0], [0, 0, -0.75]); put(t2, cap(0.08, 0.16), D, [0, 0.1, 0]); put(t2, box(0.15, 0.17, 0.12, 0.05), B, [0, 0.1, 0.05]);
  return g;
}

function medicae(blessed) {
  const g = node(null);
  const [A, W] = [gold(), bone()];
  const glow = mat("#6dffa0", "#e4ffe9", { id: 75, emit: 1 });
  const green = mat("#27b45c", "#1b8f47", { id: 76, gloss: 1 });
  const cross = (k, d, m, z) => { const [a, b] = [0.26 * k, 0.8 * k]; put(g, plate([[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]], d, 0.04), m, [0, 0, z]); };
  cross(1.12, 0.2, A, 0); cross(0.96, 0.28, green, 0.02); cross(0.62, 0.34, glow, 0.03);
  for (const [x, y] of [[0, 0.72], [0, -0.72], [0.72, 0], [-0.72, 0]]) put(g, ball(0.06), A, [x, y, 0.2]);
  for (const s of [-1, 1]) {
    const w = node(g, [s * 0.36, 0.22, -0.16], [0, s * -0.12, 0]);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7 - row; i++) {
      const a = 1.25 - i * 0.27 - row * 0.05; const l = (1.5 - Math.abs(i - 1.6) * 0.1 - row * 0.4) * (blessed ? 1.08 : 1);
      put(w, plate([[0, -0.05], [l * 0.55, -0.1], [l * 0.95, -0.05], [l, 0.02], [l * 0.9, 0.08], [l * 0.4, 0.08], [0, 0.05]].map(([x, y]) => [s * x, y]), 0.035, 0.012), row === 2 && !blessed ? A : W, [0, 0, row * 0.055 - i * 0.004], [0, 0, s * a * 0.86]);
    }
    put(w, ball(0.17, 0.2, 0.12), A, [0, 0.02, 0.18]);
  }
  skull(g, [0, 0.98, 0.1], 0.5);
  if (blessed) { put(g, ring(0.5, 0.035), glow, [0, 1.12, -0.12], [0.25, 0, 0]); for (let i = 0; i < 16; i++) put(g, plate([[-0.03, 0.56], [0.03, 0.56], [0, i % 2 ? 0.74 : 0.9]], 0.02, 0), A, [0, 1.12, -0.16], [0, 0, (i * Math.PI) / 8]); }
  return g;
}

function rocks(seed, n, R, r0, r1, y = 0) {
  const g = node(null);
  let q = seed;
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const M = [mat("#6b6478", "#4f495c", { id: 77 }), mat("#857c8c", "#655d70", { id: 78 })];
  for (let i = 0; i < n; i++) { const a = r() * 6.283; const d = R * (0.55 + 0.6 * r()); const k = r0 + (r1 - r0) * r(); put(g, new THREE.IcosahedronGeometry(k, 0).scale(1, 0.7 + r() * 0.5, 0.8), M[i % 2], [Math.cos(a) * d, y + Math.sin(a) * d * 1.2, r() * 0.6 - 0.3], [r() * 6, r() * 6, r() * 6]).geometry.computeVertexNormals(); }
  return g;
}

/** A power sword as the Ultramarines carry it, point up. */
function swordModel(charged) {
  const g = node(null);
  const [A, S, R, B] = [gold(), steel(), mat("#b3202a", "#7c1220", { id: 82, gloss: 1 }), blue()];
  const core = mat(charged ? "#58b6ff" : "#3f8ff2", charged ? "#d8f6ff" : "#2468d8", { id: 83, emit: charged ? 1 : 0, gloss: 2 });
  const glow = mat("#86e6ff", "#f0fdff", { id: 84, emit: 1 });
  const outline = (w, tip) => [[-w * 0.9, 0], [-w, 0.3], [-w * 0.92, tip - 0.42], [0, tip], [w * 0.92, tip - 0.42], [w, 0.3], [w * 0.9, 0]];
  put(g, plate(outline(0.27, 2.62), 0.04, 0.015), glow);
  put(g, plate(outline(0.2, 2.44), 0.12, 0.03), core);
  put(g, plate([[-0.05, 0.1], [0.05, 0.1], [0.035, 1.8], [0, 1.96], [-0.035, 1.8]], 0.18, 0.01), S);
  for (let i = 0; i < 6; i++) put(g, box(0.05, 0.1, 0.2, 0.012), glow, [0, 0.42 + i * 0.22, 0], [0, 0, 0.785]);
  // Eagle for a guard
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) put(g, plate([[0, -0.07], [s * (0.72 - i * 0.1), -0.05], [s * (0.92 - i * 0.12), 0.09], [s * (0.64 - i * 0.1), 0.07], [0, 0.07]], 0.22 - i * 0.02, 0.018), A, [s * 0.06, 0.04 - i * 0.11, 0], [0, 0, s * (0.3 - i * 0.16)]);
    put(g, ball(0.085, 0.1, 0.1), A, [s * 0.11, 0.2, 0.12]); put(g, cone(0.04, 0.13, 8), A, [s * 0.21, 0.19, 0.14], [0, 0, s * -1.6]);
  }
  put(g, ball(0.15, 0.25, 0.17), A, [0, -0.1, 0.06]);
  put(g, ball(0.085, 0.1, 0.06), R, [0, -0.08, 0.21]);
  put(g, cyl(0.095, 0.105, 0.86, 18), R, [0, -0.76, 0]);
  for (let i = 0; i < 6; i++) put(g, ring(0.104, 0.022), A, [0, -0.44 - i * 0.13, 0], [Math.PI / 2, 0.18, 0]);
  put(g, ball(0.19, 0.17, 0.19), A, [0, -1.28, 0]); put(g, ball(0.1, 0.1, 0.07), B, [0, -1.28, 0.15]); put(g, cone(0.08, 0.18, 8), A, [0, -1.5, 0], [Math.PI, 0, 0]);
  skull(g, [0, -0.36, 0.2], 0.3); seal(g, [0.2, -0.5, 0.14], 0.62, [0, 0, 0.2]);
  return g;
}

/** name -> (tier 0 or 1) -> { root, view } */
const flat = (lit, more = {}) => ({ w: 512, h: 800, ppu: 200, pitch: 0, base: 0.5, line: 2.4, blot: 0.06, ...more, lit: { reach: 3.4, mid: [0, 0, 0], ...lit } });
const turn = (g, r, p = [0, 0, 0], k = 1) => { const o = node(null, p, r); o.scale.setScalar(k); o.add(g); const root = node(null); root.add(o); return root; };
export const SUBJECTS = {
  bolter: (t) => ({ root: turn(rifle(t), [0.12, -0.5, 0.66], [-0.08, -0.06, 0], 0.86), view: flat({ rim: "#ff8a30", rimDir: [1, 0.5], shade: "#4c3a72", lamps: [[1.4, 1.1, 0.7, 2.4, "#ff9a3a", t ? 2.2 : 1.2]] }) }),
  shield: (t) => ({ root: turn(shieldModel(t), [0.04, -0.36, 0.05], [0, 0.05, 0], 1.0), view: flat({ rim: "#59d8ff", rimDir: [1, -0.1], shade: "#3a448c", lamps: [[-1.6, -1.4, 1.4, 2.6, "#38c8ff", t ? 1.8 : 0.9]] }) }),
  slam: (t) => ({ root: turn(hammerModel(t), [0.12, -0.42, Math.PI - 0.62], [0.12, 0.12, 0], 0.98), view: flat({ rim: "#6fe4ff", rimDir: [0.7, -0.8], shade: "#38407e", lamps: [[0.3, -1.5, 1, 2.8, "#4cd4ff", t ? 1.1 : 0.7]] }) }),
  shock: (t) => ({ root: turn(gauntlet(), [-0.2, 0.42, 0.08], [0.02, -0.92, 0], 1.3), view: flat({ rim: "#9fe6ff", rimDir: [0.6, 0.9], shade: "#2c3a86", lamps: [[0, 0.35, 0.9, 2.6, "#7fdcff", t ? 2.6 : 1.9]] }) }),
  heal: (t) => ({ root: turn(medicae(t), [0.02, 0.18, 0], [0, 0.02, 0], 0.92), view: flat({ rim: "#8effb0", rimDir: [0.2, -1], shade: "#3b6a72", lamps: [[0, 0, 1.2, 2.2, "#5cff98", t ? 1.3 : 0.8]] }) }),
  vortex: (t) => ({ root: rocks(t ? 31 : 17, t ? 20 : 13, 1.12, 0.07, t ? 0.26 : 0.2), view: flat({ rim: t ? "#ffa040" : "#4dffa8", rimDir: [0, 1], shade: "#23455a", lamps: [[0, 0, 0.8, 2.4, t ? "#ff9a30" : "#3dffa0", 2.4]] }) }),
  claw: (t) => {
    const g = node(null);
    const low = node(g), end = node(g, [0, -0.3, 0.02], [1.15, 0.12, 0]);
    const flesh = mat("#c5402f", "#8c2430", { id: 80, gloss: 1 }), shellM = mat("#7c4fa6", "#553179", { id: 81, gloss: 1 });
    put(g, lathe([[0, 0.9], [0.2, 0.88], [0.23, 0.5], [0.17, 0.14], [0.12, 0.02], [0, 0]]), flesh);
    for (let i = 0; i < 4; i++) { put(g, shell(0.24 - i * 0.014, 0.5), shellM, [0, 0.72 - i * 0.16, -0.05], [-1.15, 0, 0], [1, 1, 0.8]); put(g, horn([[0, 0, 0], [0, 0.09, -0.16], [0, 0.26, -0.22]], 0.06), bone(), [0, 0.72 - i * 0.16, -0.22]); }
    for (const s of [-1, 1]) put(g, tube([[s * 0.16, 0.85, 0.12], [s * 0.2, 0.45, 0.14], [s * 0.12, 0.05, 0.12]], 0.03), flesh);
    bareClaw(low, end);
    return { root: turn(g, [0.1, Math.PI + 0.25, 0.62], [0.5, 0.62, 0], 2.05), view: flat({ rim: "#ff5a4a", rimDir: [1, 0.3], shade: "#4a2a66", lamps: [[-1.1, -0.9, 1, 2.6, t ? "#ff2a3a" : "#ff7a5a", 1.3]] }) };
  },
  sword: (t) => ({ root: turn(swordModel(t), [0.1, -0.34, -0.5], [-0.42, -0.5, 0], 1.0), view: flat({ rim: "#8fe6ff", rimDir: [0.8, 0.7], shade: "#2f3a86", lamps: [[0.4, 1.1, 1, 2.6, "#4cc8ff", t ? 1.6 : 0.8]] }) }),
  bash: (t) => {
    const m = marine();
    m.anims.bash[1](0.42);
    return { root: turn(m.root, [0.04, -0.52, 0.06], [0.02, -1.26, 0], 1.3), view: flat({ mid: [0, 0, 0], rim: t ? "#ffc060" : "#7fe0ff", rimDir: [-1, 0.2], shade: "#35408c", lamps: [[-1.3, 0.2, 0.9, 2.4, t ? "#ffb040" : "#8fe2ff", t ? 2 : 1.2]] }, { line: 2 }) };
  },
  servo: (t) => {
    const g = node(null);
    const one = (p, r, k, at) => { const o = node(g, p, r); o.scale.setScalar(k); servoSkull(o)(at); };
    one([0.1, 0.28, 0.5], [0.1, -0.62, 0.04], 1.75, 0.2);
    one([-0.62, 1.18, -0.3], [0.2, -0.3, -0.1], 0.95, 0.5); one([0.78, 1.28, -0.4], [0.25, -0.75, 0.1], 0.88, 0.8);
    if (t) { one([-0.86, 0.3, -0.6], [0.1, 0.1, 0.1], 0.72, 0.1); one([0.94, 0.42, -0.6], [0.1, -0.9, -0.1], 0.7, 0.6); }
    return { root: g, view: flat({ rim: "#ff8a5a", rimDir: [0.5, -0.9], shade: "#43306e", lamps: [[-0.5, -1.3, 1.1, 2.6, "#ff5a3a", t ? 1.7 : 1.1]] }) };
  },
  dash: (t) => {
    const m = marine();
    const [n, pose] = m.anims.dash;
    pose(t ? 1 : 0.4, 0, n);
    return { root: turn(m.root, [0.05, -0.62, 0.1], [0.12, -1.3, 0], 1.42), view: flat({ mid: [0, 0, 0], rim: "#7fe0ff", rimDir: [1, 0.1], shade: "#35408c", lamps: [[1.5, -0.4, 0.6, 2.4, "#59d0ff", t ? 2 : 1]] }, { line: 2 }) };
  },
  pulse: (t) => {
    const m = marine();
    const [, pose] = m.anims.cast;
    pose(0.5, 2);
    return { root: turn(m.root, [0, -0.3, 0], [0, 0, 0], 1.18), view: flat({ mid: [0, 1, 0], rim: t ? "#d08aff" : "#6fc8ff", rimDir: [0.2, -1], shade: t ? "#3e2a7c" : "#2a3a86", lamps: [[0, 0.1, 1.0, 2.4, t ? "#b45aff" : "#4ab4ff", 2.2]] }, { pitch: 0.5, base: 0.36, line: 2 }) };
  },
};
