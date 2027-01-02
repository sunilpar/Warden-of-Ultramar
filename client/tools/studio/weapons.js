import { ball, box, cone, cyl, horn, mat, node, plate, put, ring, sin, tube } from "./kit.js";

/** Shields face +Z with their middle at the origin. Swords have the grip at the origin and the blade along +Z, flat side up. */
const wide = (pts, k, dy = 0) => pts.map(([x, y]) => [x * k, y * k + dy]);

/** The player's: blue and gold, the white mark of the Ultramarines, an eagle under it. */
export function ultraShield(parent) {
  const g = node(parent);
  const [steel, gold, blue, blue2, white, glow, wax, paper] = [
    mat("#8b93a8", "#5f667c", { id: 15, gloss: 1 }), mat("#e8a834", "#b8741e", { id: 14, gloss: 1 }), mat("#2f66ea", "#2450c4", { id: 10, gloss: 1 }), mat("#3a74f2", "#2b5cdd", { id: 12, gloss: 1 }),
    mat("#f6f0e2", "#d5cbb6", { id: 16 }), mat("#7fe6ff", "#c8fbff", { id: 31, emit: 1 }), mat("#b31d22", "#7d1016", { id: 19 }), mat("#efe0b8", "#cdb98a", { id: 20 }),
  ];
  const out = [[-0.4, 0.52], [-0.22, 0.6], [0, 0.56], [0.22, 0.6], [0.4, 0.52], [0.43, 0.18], [0.38, -0.22], [0.2, -0.5], [0, -0.68], [-0.2, -0.5], [-0.38, -0.22], [-0.43, 0.18]];
  put(g, plate(wide(out, 1.05), 0.06, 0.015), steel, [0, 0, -0.01]);
  put(g, plate(wide(out, 1), 0.1, 0.02), gold);
  put(g, plate(wide(out, 0.85), 0.14, 0.02), blue);
  put(g, plate(wide(out, 0.6, 0.1), 0.17, 0.02), blue2);
  for (const s of [-1, 1]) put(g, box(0.035, 0.42, 0.03, 0.01), glow, [s * 0.32, 0.0, 0.085], [0, 0, s * 0.07]);
  const o = node(g, [0, 0.17, 0.125]);
  put(o, ring(0.135, 0.042, Math.PI * 1.35), white, [0, -0.01, 0], [0, 0, Math.PI * 0.825]);
  for (const s of [-1, 1]) put(o, box(0.13, 0.06, 0.06, 0.012), white, [s * 0.15, 0.115, 0]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(g, plate([[0, -0.02], [s * (0.24 - i * 0.05), 0.03], [s * (0.2 - i * 0.05), 0.075], [0, 0.03]], 0.04, 0.006), gold, [0, -0.2 - i * 0.055, 0.1], [0, 0, s * (0.24 - i * 0.16)]);
  put(g, ball(0.045, 0.09, 0.04), gold, [0, -0.25, 0.12]);
  put(g, ball(0.06, 0.06, 0.05), white, [0, 0.5, 0.09]);
  for (const s of [-1, 1]) put(g, ball(0.017), steel, [s * 0.024, 0.49, 0.137]);
  put(g, ball(0.045, 0.045, 0.025), wax, [0.24, -0.12, 0.1]);
  put(g, box(0.055, 0.22, 0.012, 0.004), paper, [0.25, -0.26, 0.095], [0, 0, 0.1]);
  return g;
}

/** The chaos marine's: black iron with a torn edge, spikes, and a burning star. */
export function chaosShield(parent) {
  const g = node(parent);
  const [iron, brass, red, steel, bone, dark, fire] = [
    mat("#4a3a48", "#33273a", { id: 40, gloss: 1 }), mat("#d99a3a", "#94591f", { id: 41, gloss: 1 }), mat("#b8211f", "#7c1320", { id: 42, gloss: 1 }), mat("#a9aab8", "#74758a", { id: 43, gloss: 1 }),
    mat("#efe0c0", "#c9b088", { id: 44 }), mat("#2b2630", "#1c1822", { id: 5 }), mat("#ff6a1a", "#ffc23a", { id: 45, emit: 1, grain: 2 }),
  ];
  const out = [[-0.34, 0.5], [-0.14, 0.44], [0, 0.56], [0.14, 0.44], [0.34, 0.5], [0.45, 0.24], [0.38, 0.06], [0.44, -0.16], [0.26, -0.34], [0.2, -0.56], [0, -0.74], [-0.2, -0.56], [-0.26, -0.34], [-0.44, -0.16], [-0.38, 0.06], [-0.45, 0.24]];
  put(g, plate(wide(out, 1.05), 0.09, 0.02), brass);
  put(g, plate(wide(out, 0.93), 0.13, 0.02), iron);
  put(g, plate(wide(out, 0.66, 0.02), 0.16, 0.02), red);
  for (const [x, y, a] of [[-0.42, 0.42, 0.8], [0.42, 0.42, -0.8], [-0.47, -0.05, 1.5], [0.47, -0.05, -1.5], [-0.3, -0.5, 2.2], [0.3, -0.5, -2.2]]) put(g, cone(0.055, 0.28), steel, [x, y, 0.02], [0, 0, a]);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const l = i % 2 ? 0.2 : 0.29; put(g, plate([[-0.022, 0], [0.022, 0], [0.018, l * 0.75], [0.05, l * 0.75], [0, l], [-0.05, l * 0.75], [-0.018, l * 0.75]], 0.05, 0.006), i % 2 ? brass : fire, [0, 0.02, 0.1], [0, 0, a]); }
  put(g, ball(0.1, 0.105, 0.075), bone, [0, 0.03, 0.14]);
  put(g, box(0.1, 0.07, 0.07, 0.02), bone, [0, -0.07, 0.15]);
  for (const s of [-1, 1]) { put(g, ball(0.028), dark, [s * 0.038, 0.03, 0.2]); put(g, horn([[s * 0.07, 0.08, 0.13], [s * 0.19, 0.13, 0.17], [s * 0.21, 0.28, 0.2]], 0.04), bone); }
  return g;
}

/** A blade as an outline from hilt to tip, and its mirror image. `steps`: [along, half width]. */
const blade = (steps, tip) => [...steps.map(([z, w]) => [w, z]), [0, tip], ...[...steps].reverse().map(([z, w]) => [-w, z])];

/** Dark jagged steel with a red edge that burns. */
export function chaosSword(parent) {
  const g = node(parent);
  const flat = node(g, [0, 0, 0], [Math.PI / 2, 0, 0]); // outlines are drawn in XY: turn Y to Z
  const [edge, steel, brass, grip, bone] = [mat("#ff2f1f", "#ff8a4a", { id: 46, emit: 1 }), mat("#5a4a58", "#3a2d3e", { id: 47, gloss: 1 }), mat("#d99a3a", "#94591f", { id: 41, gloss: 1 }), mat("#7d1822", "#551019", { id: 48 }), mat("#efe0c0", "#c9b088", { id: 44 })];
  const teeth = [[0.16, 0.11], [0.34, 0.085], [0.38, 0.145], [0.56, 0.09], [0.6, 0.145], [0.78, 0.085], [0.82, 0.135], [1.02, 0.07], [1.06, 0.1]];
  put(flat, plate(blade(teeth, 1.4), 0.022, 0.006), edge);
  put(flat, plate(blade(teeth.map(([z, w]) => [z, w * 0.62]), 1.28), 0.06, 0.012), steel);
  put(flat, plate(blade([[0.2, 0.022], [0.8, 0.014]], 0.98), 0.085, 0.004), edge);
  put(g, cyl(0.036, 0.04, 0.3, 10), grip, [0, 0, -0.02], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) put(g, horn([[s * 0.02, 0, 0.13], [s * 0.18, 0, 0.1], [s * 0.3, 0, 0.16], [s * 0.34, 0, 0.3]], 0.055), brass);
  put(g, ball(0.075, 0.065, 0.075), bone, [0, 0.01, 0.15]);
  put(g, cone(0.055, 0.16), brass, [0, 0, -0.24], [-Math.PI / 2, 0, 0]);
  return g;
}

/** A servo-skull: bone, brass, one burning lens, a cutting laser under the jaw. Hovers, looks along +Z. */
function skull(root) {
  const [bone, dark, brass, steel, eye, lens, cable] = [mat("#f2e6cc", "#cbb791", { id: 50, gloss: 1 }), mat("#2b2a36", "#1d1c26", { id: 5 }), mat("#e8a834", "#a8681e", { id: 51, gloss: 1 }), mat("#8b93a8", "#5f667c", { id: 52, gloss: 1 }), mat("#ff3b22", "#ffb07a", { id: 53, emit: 1 }), mat("#59d8ff", "#e6fdff", { id: 54, emit: 1 }), mat("#8a2a24", "#5c181a", { id: 55 })];
  const g = node(root);
  put(g, ball(0.3, 0.28, 0.32), bone, [0, 0.06, -0.03]);
  put(g, box(0.3, 0.17, 0.26, 0.06), bone, [0, -0.15, 0.1]);
  for (let i = -2; i <= 2; i++) put(g, box(0.042, 0.07, 0.03, 0.008), i % 2 ? dark : bone, [i * 0.05, -0.2, 0.235]);
  put(g, ball(0.085, 0.09, 0.05), dark, [-0.12, 0.02, 0.24]);
  put(g, cone(0.035, 0.08, 3), dark, [0, -0.08, 0.26]);
  // The right eye is a machine's
  put(g, cyl(0.1, 0.11, 0.13, 16), brass, [0.12, 0.03, 0.26], [Math.PI / 2, 0, 0]);
  put(g, cyl(0.068, 0.068, 0.15, 16), eye, [0.12, 0.03, 0.27], [Math.PI / 2, 0, 0]);
  // Half the cap is plated
  put(g, box(0.1, 0.07, 0.5, 0.03), brass, [0.02, 0.33, -0.05]);
  for (const s of [-1, 1]) { put(g, cyl(0.1, 0.1, 0.09, 14), steel, [s * 0.3, 0.02, -0.04], [0, 0, Math.PI / 2]); put(g, ball(0.05), lens, [s * 0.345, 0.02, -0.04]); }
  put(g, cyl(0.014, 0.014, 0.3, 6), steel, [-0.24, 0.34, -0.12], [0, 0, 0.25]);
  put(g, ball(0.03), eye, [-0.277, 0.49, -0.12]);
  // Laser
  const gun = node(g, [0, -0.28, 0.1]);
  put(gun, box(0.12, 0.1, 0.24, 0.02), steel);
  put(gun, cyl(0.035, 0.045, 0.22, 10), brass, [0, 0, 0.2], [Math.PI / 2, 0, 0]);
  put(gun, ball(0.045), lens, [0, 0, 0.32]);
  // Spine of cables
  const tails = [-1, 0, 1].map((s) => { const t = node(g, [s * 0.08, -0.1, -0.24]); put(t, horn([[0, 0, 0], [s * 0.04, -0.14, -0.08], [s * 0.1, -0.32, -0.04], [s * 0.07, -0.5, -0.12]], 0.04), s ? cable : steel); return t; });
  return (t) => { g.position.set(0, sin(t) * 0.035, 0); g.rotation.set(sin(t + 0.2) * 0.06, sin(t) * 0.08, sin(t + 0.4) * 0.05); tails.forEach((n, i) => n.rotation.set(sin(t + i * 0.3) * 0.25, 0, sin(t + i * 0.2) * 0.12)); };
}

/** What hangs round a necron: a splinter of living metal, split down the middle by green light. */
function splinter(root) {
  const [metal, light, gold, glow] = [mat("#8d999d", "#5a666d", { id: 60, gloss: 1 }), mat("#ccd6d5", "#97a4a7", { id: 61, gloss: 1 }), mat("#cfa348", "#8d6a28", { id: 62, gloss: 1 }), mat("#5cff6a", "#e0ffd8", { id: 63, emit: 1 })];
  const g = node(root);
  const halves = [-1, 1].map((s) => {
    const h = node(g);
    put(h, plate([[0, 0.5], [s * 0.15, 0.2], [s * 0.2, -0.02], [s * 0.12, -0.26], [0, -0.58], [s * 0.035, -0.1], [s * 0.035, 0.16]], 0.14, 0.03), metal);
    put(h, plate([[s * 0.04, 0.34], [s * 0.12, 0.14], [s * 0.13, -0.06], [s * 0.05, -0.3]], 0.2, 0.015), light);
    put(h, box(0.05, 0.025, 0.21, 0.006), gold, [s * 0.1, 0.03, 0]);
    put(h, horn([[s * 0.18, 0.02, 0], [s * 0.34, 0.06, 0.05], [s * 0.34, -0.12, 0.16], [s * 0.22, -0.2, 0.24]], 0.04), metal);
    return h;
  });
  put(g, ball(0.09, 0.15, 0.09), glow, [0, 0.0, 0.03]);
  put(g, box(0.03, 0.66, 0.05, 0.01), glow, [0, -0.04, 0]);
  return (t) => { g.position.set(0, sin(t) * 0.04, 0); g.rotation.set(0.12, sin(t) * 0.3, 0); halves.forEach((h, i) => h.position.set((i ? 1 : -1) * (0.035 + 0.025 * sin(t + 0.1)), 0, 0)); };
}

/** Both kinds of servo, each hovering in a loop. */
export function servos() {
  const root = node(null);
  const kinds = { skull, splinter };
  const parts = Object.entries(kinds).map(([name, make]) => { const n = node(root, [0, 0.62, 0]); return [name, n, make(n)]; });
  return { root, anims: Object.fromEntries(parts.map(([name, , move]) => [name, [6, (t) => { for (const [other, n] of parts) n.visible = other === name; move(t); }]])) };
}
export { skull as servoSkull };
