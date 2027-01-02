import { at, ball, biped, box, cap, cone, cos, cyl, horn, keys, lathe, limb, mat, node, plate, put, ring, set, shell, sin, step, topple, tube } from "./kit.js";
import { chaosShield, chaosSword } from "./weapons.js";

const gait = (t, w, stride, lift, crouch) => {
  const [a, b] = [step(t, stride, lift), step(t + 0.5, stride, lift)];
  const bob = Math.abs(sin(t + 0.02)) * lift * 0.25;
  return { bob, hy: -crouch + bob, hipTurn: cos(t) * 0.16, hipRoll: sin(t) * 0.05, fl: [-w, a.y, a.z, a.tip], fr: [w, b.y, b.z, b.tip] };
};
/** Eight arrows from one centre. */
function star(parent, r, m, p, rot = [0, 0, 0]) {
  const g = node(parent, p, rot);
  for (let i = 0; i < 8; i++) put(g, plate([[-0.09, 0.2], [0.09, 0.2], [0.09, 0.72], [0.24, 0.68], [0, 1.06], [-0.24, 0.68], [-0.09, 0.72]], 0.05, 0.01), m, [0, 0, 0], [0, 0, (i * Math.PI) / 4], r);
  put(g, ring(0.34, 0.085), m, [0, 0, 0], [0, 0, 0], r);
  return g;
}

/** Traitor marine: black plate, brass trim, horns, spikes and a chainaxe. */
export function chaos() {
  const M = {
    black: mat("#4a3a48", "#33273a", { id: 10, gloss: 1 }), black2: mat("#3d2f3f", "#292031", { id: 11, gloss: 1 }), red: mat("#b8211f", "#7c1320", { id: 12, gloss: 1 }), brass: mat("#d99a3a", "#94591f", { id: 13, gloss: 1 }), dark: mat("#2b2630", "#1c1822", { id: 5 }),
    rib: mat("#5a5060", "#352d3b", { id: 6, pattern: 1, freq: 16 }), steel: mat("#a9aab8", "#74758a", { id: 14, gloss: 1 }), rust: mat("#8a5638", "#5e3626", { id: 15 }), bone: mat("#efe0c0", "#c9b088", { id: 16 }), eye: mat("#7dff5a", "#d8ffb0", { id: 30, emit: 1 }),
    fire: mat("#ff6a1a", "#ffc23a", { id: 31, emit: 1, grain: 2 }), cloth: mat("#7d1822", "#551019", { id: 17, pattern: 3, freq: 9 }), gore: mat("#c4152a", "#7f0d1c", { id: 18, gloss: 1 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.88, a: 0.38, b: 0.4, w: 0.2, sole: 0.11, splay: 0.26 });
  put(hips, box(0.48, 0.22, 0.34, 0.07), M.dark);
  put(hips, box(0.54, 0.09, 0.4, 0.03), M.brass, [0, 0.1, 0]);
  put(hips, plate([[-0.14, 0.04], [0.14, 0.04], [0.16, -0.42], [0.07, -0.34], [0, -0.5], [-0.08, -0.36], [-0.15, -0.44]], 0.03), M.cloth, [0, 0.03, 0.21], [-0.14, 0, 0]);
  for (const s of [-1, 1]) {
    put(hips, ball(0.075, 0.08, 0.07), M.bone, [s * 0.24, -0.06, 0.2]);
    for (const k of [-1, 1]) put(hips, ball(0.018), M.dark, [s * 0.24 + k * 0.028, -0.05, 0.265]);
    put(hips, tube([[s * 0.24, 0.1, 0.18], [s * 0.3, -0.16, 0.16], [s * 0.3, 0.06, -0.12]], 0.018), M.steel);
  }
  for (const L of legs) {
    put(L.top, lathe([[0, 0.05], [0.14, 0.04], [0.175, -0.1], [0.155, -0.29], [0.1, -0.37], [0, -0.38]]), M.black2);
    put(L.low, ball(0.125, 0.13, 0.1), M.red, [0, 0, 0.08]);
    put(L.low, cone(0.045, 0.2), M.steel, [0, 0.03, 0.22], [1.3, 0, 0]);
    put(L.low, lathe([[0, 0], [0.105, -0.02], [0.135, -0.1], [0.195, -0.3], [0.21, -0.38], [0.19, -0.41], [0, -0.41]]), M.black);
    put(L.low, ring(0.2, 0.026), M.brass, [0, -0.34, 0], [Math.PI / 2, 0, 0]);
    put(L.low, plate([[-0.045, 0], [0.045, 0], [0.08, -0.26], [-0.08, -0.26]], 0.05), M.red, [0, -0.08, 0.165], [-0.24, 0, 0]);
    put(L.end, box(0.25, 0.13, 0.32, 0.05), M.black2, [0, -0.04, 0.03]);
    for (const k of [-1, 0, 1]) put(L.end, horn([[k * 0.075, 0, 0.16], [k * 0.085, 0, 0.26], [k * 0.09, -0.08, 0.33]], 0.045), M.brass);
  }
  const chest = node(spine, [0, 0.46, 0]);
  put(spine, cyl(0.24, 0.22, 0.24), M.rib, [0, 0.18, 0]);
  put(chest, box(0.76, 0.48, 0.52, 0.18), M.black, [0, 0, 0]);
  put(chest, box(0.62, 0.2, 0.15, 0.07), M.red, [0, 0.1, 0.22]);
  put(chest, box(0.64, 0.045, 0.17, 0.015), M.brass, [0, 0.0, 0.225]);
  star(chest, 0.17, M.brass, [0, 0.07, 0.32], [-0.08, 0, 0]);
  for (const s of [-1, 1]) put(chest, tube([[s * 0.12, -0.13, 0.28], [s * 0.3, -0.2, 0.26], [s * 0.36, -0.05, 0]], 0.034), M.rust);
  const head = node(chest, [0, 0.35, 0.12]);
  head.scale.setScalar(1.15);
  put(head, ball(0.185, 0.2, 0.2), M.black, [0, 0.03, 0]);
  put(head, box(0.3, 0.07, 0.13, 0.03), M.brass, [0, 0.07, 0.13], [0.2, 0, 0]);
  put(head, box(0.18, 0.16, 0.16, 0.05), M.bone, [0, -0.08, 0.14]);
  for (let i = -2; i <= 2; i++) put(head, box(0.02, 0.09, 0.02, 0.006), M.dark, [i * 0.034, -0.1, 0.225]);
  for (const s of [-1, 1]) {
    put(head, box(0.1, 0.045, 0.05, 0.014), M.eye, [s * 0.075, 0.01, 0.185], [0, s * 0.3, s * 0.42]);
    put(head, horn([[s * 0.14, 0.12, 0.02], [s * 0.32, 0.18, 0.04], [s * 0.42, 0.36, 0.1], [s * 0.36, 0.54, 0.2]], 0.075), M.bone);
    put(head, horn([[s * 0.13, -0.12, 0.12], [s * 0.22, -0.18, 0.2], [s * 0.2, -0.14, 0.32]], 0.04), M.bone);
  }
  const pads = [-1, 1].map((s) => {
    const p = node(chest, [s * 0.47, 0.15, -0.03], [0, 0, s * -0.32]);
    put(p, shell(0.3, 0.6), s < 0 ? M.red : M.black, [0, -0.02, 0], [0, 0, 0], [0.94, 0.98, 1.02]);
    put(p, ring(0.286, 0.038), M.brass, [0, -0.11, 0], [Math.PI / 2, 0, 0], [0.94, 1.04, 1]);
    for (const [x, z] of [[0, 0], [0.13, 0.13], [0.14, -0.12]]) put(p, cone(0.05, 0.26), M.steel, [s * x, 0.36 - Math.abs(x) * 0.55, z], [z * 2, 0, s * -x * 4]);
    if (s < 0) star(p, 0.13, M.brass, [-0.18, 0.05, 0.22], [-0.2, -0.75, 0]);
    else { put(p, ball(0.09, 0.1, 0.07), M.bone, [0.17, 0.02, 0.21]); for (const k of [-1, 1]) put(p, ball(0.022), M.dark, [0.17 + k * 0.03, 0.03, 0.28]); }
    return p;
  });
  // Pack: two horned vents, trophies on a rack
  const pack = node(chest, [0, 0.1, -0.36]);
  put(pack, box(0.6, 0.5, 0.26, 0.06), M.black2);
  put(pack, box(0.28, 0.4, 0.12, 0.04), M.rib, [0, -0.02, -0.12]);
  for (const s of [-1, 1]) {
    put(pack, horn([[s * 0.22, 0.12, 0], [s * 0.5, 0.26, -0.02], [s * 0.56, 0.62, 0.02], [s * 0.4, 0.86, 0.08]], 0.15), M.black);
    put(pack, ring(0.125, 0.03), M.brass, [s * 0.42, 0.22, 0], [0, s * 1.2, 0]);
    put(pack, ball(0.07), M.fire, [s * 0.2, 0.3, -0.04]);
    put(pack, cyl(0.022, 0.022, 0.72, 8), M.rust, [s * 0.12, 0.5, -0.04], [0, 0, s * -0.1]);
  }
  put(pack, cyl(0.02, 0.02, 0.5, 8), M.rust, [0, 0.76, -0.04], [0, 0, Math.PI / 2]);
  for (const x of [-0.17, 0, 0.17]) { put(pack, ball(0.075, 0.085, 0.075), M.bone, [x, 0.9 - Math.abs(x) * 0.3, -0.04]); for (const k of [-1, 1]) put(pack, ball(0.018), M.dark, [x + k * 0.027, 0.9 - Math.abs(x) * 0.3, 0.03]); }
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.44, 0.1, 0], 0.31, 0.31);
    put(A.top, cap(0.105, 0.18), M.dark, [0, -0.14, 0]);
    put(A.low, lathe([[0, 0.05], [0.1, 0], [0.14, -0.1], [0.15, -0.22], [0.12, -0.27], [0, -0.28]]), s < 0 ? M.black : M.red);
    put(A.low, ring(0.142, 0.022), M.brass, [0, -0.225, 0], [Math.PI / 2, 0, 0]);
    put(A.low, cone(0.04, 0.2), M.steel, [0, -0.06, -0.16], [-1.8, 0, 0]);
    put(A.end, box(0.16, 0.15, 0.18, 0.05), M.dark);
    if (s > 0) for (const k of [-1, 0, 1]) put(A.end, horn([[k * 0.06, 0, 0.06], [k * 0.075, 0.02, 0.18], [k * 0.07, -0.07, 0.27]], 0.035), M.steel);
    return A;
  });
  const sword = chaosSword(chest);
  const shield = chaosShield(chest);

  const [SWORD, SHIELD] = [[-0.54, -0.24, 0.34, -0.8, -0.25, 0], [0.5, -0.16, 0.42, 0.02, 0.5, 0]];
  function pose(p) {
    stand({ bend: 0.14, fl: [-0.27, 0, 0.14], fr: [0.27, 0, -0.12], ...p });
    head.rotation.set(-(p.bend ?? 0.14) * 0.6 + (p.nod ?? 0), p.look ?? 0, 0);
    pads.forEach((k, i) => k.rotation.set(0, 0, (i ? -1 : 1) * (0.32 - (p.shrug ?? 0))));
    set(sword, p.sword ?? SWORD);
    set(shield, p.shield ?? SHIELD);
    arms[0].reach(at(sword, 0, 0, 0), [-1, -0.5, -0.4], [sword.rotation.x, sword.rotation.y, 0]);
    arms[1].reach(at(shield, 0, 0.02, -0.12), [1, -0.5, -0.3], [-0.3, shield.rotation.y, 0]);
  }
  const plus = (a, b) => a.map((v, i) => v + (b[i] ?? 0));
  return { root, anims: {
    idle: [6, (t) => pose({ hy: sin(t) * 0.012, bend: 0.14 + sin(t) * 0.03, shrug: sin(t - 0.1) * 0.05, sword: plus(SWORD, [0, sin(t) * 0.02, 0, sin(t) * 0.05]), shield: plus(SHIELD, [0, sin(t - 0.1) * 0.02]) })],
    walk: [10, (t) => { const g = gait(t, 0.22, 0.42, 0.22, 0.07); pose({ ...g, bend: 0.24, turn: cos(t) * -0.22, sway: sin(t) * -0.08, shrug: sin(t * 2) * 0.05, sword: plus(SWORD, [0, 0.02, -cos(t) * 0.12, -cos(t) * 0.18]), shield: plus(SHIELD, [0, 0.02, cos(t) * 0.07]) }); }],
    // Points the blade at the victim: for everything he throws
    attack: [6, (t) => { const k = keys(t, [[0, 0], [0.3, -0.5], [0.5, 1], [0.8, 0.9], [1, 0.1]]); const f = Math.max(0, k); pose({ hy: -0.08 * f, hz: 0.1 * k, bend: 0.14 + 0.14 * f, turn: 0.55 * k, look: -0.45 * k, shrug: 0.1 * f, fl: [-0.28, 0, 0.16 + 0.2 * f], fr: [0.29, 0, -0.26], sword: [-0.54 + 0.24 * f, -0.24 + 0.3 * f, 0.34 + 0.3 * k, -0.8 + 0.78 * f, -0.25 - 0.3 * f, 0], shield: plus(SHIELD, [0.1 * f, -0.08 * f, -0.3 * f, 0, 0.5 * f]) }); }],
    sword: [8, (t) => {
      const k = keys(t, [[0, -0.5], [0.15, -1], [0.45, 0.55], [0.6, 1], [0.78, 1.05], [1, 0.1]]);
      const f = Math.max(0, keys(t, [[0, 0], [0.15, -0.4], [0.45, 1], [0.78, 0.9], [1, 0.1]]));
      pose({ hy: -0.06 - 0.12 * f, hz: 0.14 * f - 0.04, bend: 0.1 + 0.26 * f, turn: 0.8 * k, look: -0.6 * k, nod: -0.1 * f, shrug: 0.1 * Math.abs(k), fl: [-0.29, 0, 0.16 + 0.3 * f], fr: [0.3, 0, -0.3, 0.25 * f],
        sword: keys(t, [[0, [-0.62, 0.0, 0.16, -0.5, -1.2, 0]], [0.15, [-0.68, 0.12, -0.06, -0.25, -1.9, 0]], [0.45, [-0.26, -0.02, 0.56, 0.08, 0.05, 0]], [0.6, [0.06, -0.08, 0.54, 0.1, 1.0, 0]], [0.78, [0.12, -0.12, 0.5, 0.1, 1.25, 0]], [1, SWORD]]), shield: plus(SHIELD, [0.12 * f, 0, -0.34 * f, 0, 0.6 * f]) });
    }],
    bash: [7, (t) => {
      const k = keys(t, [[0, -0.4], [0.17, -1], [0.34, 1], [0.66, 1], [1, 0]]);
      const f = Math.max(0, k);
      pose({ hy: -0.08 - 0.1 * f, hz: 0.22 * k, bend: 0.14 + 0.3 * f, turn: -0.5 * k, look: 0.4 * k, nod: -0.1 * f, shrug: 0.12 * f, fl: [-0.3, 0, -0.3, 0.3 * f], fr: [0.28, 0, 0.16 + 0.4 * f], sword: [-0.58, -0.2, 0.2 - 0.16 * f, -0.6, -0.7 * f - 0.25, 0], shield: [0.42 - 0.16 * f, -0.06, 0.44 + 0.2 * k, -0.2 * f, 0.3 + 0.14 * f, 0] });
    }],
    charge: [8, (t) => { const g = gait(t, 0.22, 0.52, 0.26, 0.09); pose({ ...g, hy: (g.hy ?? 0) - 0.08, bend: 0.5, turn: -0.3, look: 0.25, nod: -0.16, sway: sin(t) * -0.06, sword: [-0.58, -0.16, 0.06 - cos(t) * 0.1, -0.5, -0.7, 0], shield: [0.3, -0.1 + sin(t * 2) * 0.02, 0.62, -0.34, 0.28, 0] }); }],
    hit: [2, (t) => { const k = 1 - t; pose({ bend: -0.26 * k, turn: 0.35 * k, hz: -0.08 * k, nod: -0.25 * k, shrug: 0.12 * k, shield: plus(SHIELD, [0.14 * k, 0.16 * k, -0.06 * k, 0, 0.3 * k]) }); }],
    die: [7, (t) => { const f = topple(t, 0.36, 0.7); pose({ ...f, bend: 0.1 * (1 - f.up), nod: -0.15 * f.up, fl: [-0.32, 0.12 * f.up, 0.12 + 0.2 * f.up], fr: [0.36, 0, -0.08], sword: [-0.72, 0.15 * f.up - 0.1, 0.4 - 0.3 * f.up, -0.75 - 0.5 * f.up, -0.9 * f.up - 0.2, 0], shield: [0.56 + 0.2 * f.up, -0.16 + 0.3 * f.up, 0.42 - 0.14 * f.up, 0.1 * f.up, 0.5, 0.5 * f.up] }); }],
  } };
}

/** Living metal skeleton, green light in its ribs, gauss flayer in both hands. */
export function necron() {
  const M = {
    metal: mat("#a3adb0", "#6f7b82", { id: 10, gloss: 1 }), metal2: mat("#838e94", "#566168", { id: 11, gloss: 1 }), light: mat("#c8d0cf", "#939fa2", { id: 12, gloss: 1 }), dark: mat("#2b3138", "#1c2127", { id: 5 }), rib: mat("#59646a", "#333b42", { id: 6, pattern: 1, freq: 17 }),
    gold: mat("#cfa348", "#8d6a28", { id: 13, gloss: 1 }), glow: mat("#5cff6a", "#d2ffc4", { id: 30, emit: 1 }), rod: mat("#3dff7a", "#a8ffb8", { id: 31, emit: 1, grain: 2 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.86, a: 0.4, b: 0.4, w: 0.15, sole: 0.08 });
  put(hips, box(0.36, 0.13, 0.2, 0.05), M.metal2, [0, 0.02, 0]);
  put(hips, plate([[-0.13, 0.06], [0.13, 0.06], [0.05, -0.2], [0, -0.24], [-0.05, -0.2]], 0.06), M.metal, [0, 0, 0.11], [-0.1, 0, 0]);
  put(hips, ring(0.035, 0.012), M.glow, [0, 0, 0.165]);
  for (const s of [-1, 1]) put(hips, ball(0.1), M.metal, [s * 0.17, 0, 0]);
  for (const L of legs) {
    put(L.top, cyl(0.045, 0.045, 0.36, 10), M.dark, [0, -0.2, -0.02]);
    put(L.top, plate([[-0.07, 0], [0.07, 0], [0.08, -0.15], [0.05, -0.31], [-0.05, -0.31], [-0.08, -0.15]], 0.07), M.metal, [0, -0.04, 0.05]);
    put(L.low, ball(0.085, 0.09, 0.08), M.light, [0, 0, 0.03]);
    put(L.low, cyl(0.04, 0.035, 0.36, 10), M.dark, [0, -0.18, -0.03]);
    put(L.low, plate([[-0.06, 0], [0.06, 0], [0.075, -0.14], [0.045, -0.32], [-0.045, -0.32], [-0.075, -0.14]], 0.06), M.metal, [0, -0.05, 0.05]);
    put(L.end, box(0.13, 0.08, 0.16, 0.03), M.metal2, [0, -0.02, -0.02]);
    for (const k of [-1, 1]) put(L.end, box(0.065, 0.07, 0.2, 0.025), M.metal, [k * 0.045, -0.035, 0.13], [0, k * 0.2, 0]);
  }
  // Bare spine, then a cage of ribs round a green core
  for (let i = 0; i < 4; i++) put(spine, cyl(0.07, 0.06, 0.055, 10), i % 2 ? M.metal2 : M.metal, [0, 0.09 + i * 0.065, -0.01]);
  const chest = node(spine, [0, 0.46, 0]);
  put(chest, ball(0.17, 0.17, 0.13), M.dark, [0, 0, 0]);
  put(chest, ball(0.07, 0.08, 0.05), M.glow, [0, -0.02, 0.13]);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put(chest, tube([[s * 0.045, -0.02 - i * 0.075, 0.2], [s * (0.21 - i * 0.03), -0.03 - i * 0.085, 0.13], [s * (0.22 - i * 0.03), 0.02 - i * 0.08, -0.08]], 0.028), M.metal);
  put(chest, plate([[-0.31, 0.13], [0.31, 0.13], [0.26, 0.0], [0.09, -0.03], [0, -0.09], [-0.09, -0.03], [-0.26, 0.0]], 0.1), M.metal, [0, 0.07, 0.15], [-0.15, 0, 0]);
  put(chest, box(0.6, 0.14, 0.26, 0.06), M.metal2, [0, 0.15, 0]);
  put(chest, ring(0.05, 0.016), M.gold, [0, 0.1, 0.23]);
  put(chest, box(0.016, 0.1, 0.02, 0.005), M.gold, [0, 0.02, 0.225]);
  put(chest, box(0.38, 0.36, 0.14, 0.04), M.rib, [0, 0.02, -0.19]);
  for (const s of [-1, 1]) {
    put(chest, plate([[0, 0], [s * 0.1, 0.1], [s * 0.15, 0.5], [s * 0.05, 0.4], [0, 0.18]], 0.05), M.metal2, [s * 0.12, 0.08, -0.24], [-0.15, 0, 0]);
    put(chest, box(0.03, 0.24, 0.02, 0.006), M.glow, [s * 0.1, 0.03, -0.265]);
    const p = node(chest, [s * 0.36, 0.17, 0], [0, 0, s * -0.3]);
    put(p, shell(0.17, 0.55), M.metal, [0, -0.02, 0], [0, 0, 0], [1.05, 0.9, 1.1]);
    put(p, ring(0.17, 0.018), M.gold, [0, -0.04, 0], [Math.PI / 2, 0, 0], [1.05, 1.1, 1]);
    put(p, box(0.05, 0.05, 0.3, 0.015), M.light, [0, 0.13, 0]);
  }
  // Long skull, no jaw movement, burning eyes
  const head = node(chest, [0, 0.36, 0.08]);
  put(chest, cyl(0.05, 0.06, 0.16, 10), M.dark, [0, 0.24, 0.02]);
  put(head, ball(0.16, 0.17, 0.18), M.light, [0, 0.06, -0.01]);
  put(head, box(0.23, 0.05, 0.1, 0.02), M.light, [0, 0.07, 0.13], [0.2, 0, 0]);
  put(head, box(0.2, 0.06, 0.05, 0.015), M.dark, [0, 0.025, 0.145]);
  for (const s of [-1, 1]) {
    put(head, ball(0.035, 0.03, 0.025), M.glow, [s * 0.06, 0.025, 0.172]);
    put(head, box(0.05, 0.13, 0.09, 0.02), M.metal, [s * 0.095, -0.05, 0.1], [0, 0, s * 0.15]);
    put(head, box(0.035, 0.16, 0.14, 0.012), M.metal2, [s * 0.165, 0.05, 0.0]);
  }
  put(head, box(0.12, 0.13, 0.09, 0.03), M.light, [0, -0.07, 0.125]);
  for (let i = -1; i <= 1; i++) put(head, box(0.012, 0.055, 0.015, 0.003), M.dark, [i * 0.03, -0.085, 0.172]);
  put(head, plate([[-0.04, 0], [0.04, 0], [0.025, 0.13], [-0.025, 0.13]], 0.03), M.gold, [0, 0.13, 0.14], [-0.5, 0, 0]);
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.35, 0.12, 0], 0.3, 0.3);
    put(A.top, cyl(0.04, 0.038, 0.28, 10), M.dark, [0, -0.15, 0]);
    put(A.top, box(0.09, 0.16, 0.09, 0.03), M.metal, [0, -0.16, 0.01]);
    put(A.low, ball(0.06), M.light);
    put(A.low, cyl(0.035, 0.032, 0.26, 10), M.dark, [0, -0.13, 0]);
    put(A.low, plate([[-0.055, 0], [0.055, 0], [0.065, -0.12], [0.04, -0.21], [-0.04, -0.21], [-0.065, -0.12]], 0.07), M.metal, [0, -0.03, 0.02]);
    put(A.end, box(0.09, 0.09, 0.1, 0.03), M.metal2);
    for (const k of [-1, 0, 1]) put(A.end, box(0.022, 0.03, 0.1, 0.01), M.light, [k * 0.03, -0.02, 0.07], [0.4, 0, 0]);
    return A;
  });
  // Gauss flayer: a glowing green rod caged in metal, blade underneath
  const gun = node(chest);
  put(gun, box(0.12, 0.17, 0.42, 0.03), M.metal2, [0, 0.02, 0.0]);
  put(gun, box(0.09, 0.1, 0.24, 0.02), M.dark, [0, 0, -0.28]);
  put(gun, cyl(0.045, 0.045, 0.62, 12), M.rod, [0, 0.05, 0.5], [Math.PI / 2, 0, 0]);
  for (const z of [0.24, 0.42, 0.6, 0.78]) put(gun, ring(0.062, 0.02), M.metal, [0, 0.05, z]);
  for (const s of [-1, 1]) put(gun, box(0.02, 0.035, 0.6, 0.008), M.metal2, [s * 0.066, 0.05, 0.5]);
  put(gun, box(0.12, 0.05, 0.14, 0.015), M.light, [0, 0.13, 0.1]);
  put(gun, ball(0.032), M.glow, [0, 0.15, 0.02]);
  put(gun, plate([[0, 0], [0.62, 0.02], [0.8, -0.06], [0.5, -0.14], [0.12, -0.17], [0, -0.09]], 0.03), M.light, [0, -0.05, 0.16], [0, -Math.PI / 2, 0]);
  put(gun, box(0.05, 0.14, 0.07, 0.02), M.dark, [0, -0.12, -0.1], [0.2, 0, 0]);
  for (const z of [0.86, 0.9]) put(gun, cone(0.03, 0.12), M.metal, [z === 0.86 ? 0.05 : -0.05, 0.05, 0.86], [Math.PI / 2, 0, 0]);

  const [L, A] = [[0.1, -0.14, 0.24, 0.24, -0.62, 0], [0.1, 0.04, 0.3, 0, 0, 0]];
  function pose(p) {
    stand({ bend: 0.18, fl: [-0.17, 0, 0.14], fr: [0.19, 0, -0.12], ...p });
    head.rotation.set((p.nod ?? 0) - (p.bend ?? 0.18) * 0.7, p.look ?? 0, p.tilt ?? 0);
    set(gun, p.gun ?? L);
    const turn = p.gun?.[4] ?? -0.6;
    arms[1].reach(at(gun, 0.02, -0.12, -0.08), [1, -0.8, -0.4], [0, turn, 0]);
    arms[0].reach(at(gun, -0.04, -0.03, 0.26), [-1, -0.8, 0], [0, turn, 0]);
  }
  return { root, anims: {
    // Machine still, with one slow turn of the head
    idle: [6, (t) => pose({ look: -0.1 + sin(t) * 0.16, tilt: sin(t) * 0.05, gun: [L[0], L[1] + sin(t) * 0.008, L[2], L[3], L[4], 0] })],
    walk: [8, (t) => { const g = gait(t, 0.16, 0.26, 0.13, 0.05); pose({ ...g, bend: 0.24, turn: cos(t) * -0.12, sway: sin(t) * -0.05, nod: 0.04, gun: [L[0], L[1] + g.bob, L[2], L[3], L[4], 0] }); }],
    attack: [6, (t) => {
      const k = keys(t, [[0, 0], [0.3, 1], [1, 1]]);
      const kick = t < 0.4 ? 0 : keys(t, [[0.4, 1], [0.8, 0.15], [1, 0]]);
      pose({ hy: -0.08 * k, bend: 0.16 - 0.1 * kick, turn: 0.1 * k, look: -0.1 * k, hz: -0.04 * kick, gun: L.map((v, i) => v + (A[i] - v) * k + [0, 0.02, -0.1, -0.1, 0, 0][i] * kick), fl: [-0.2, 0, 0.26], fr: [0.22, 0, -0.24] });
    }],
    hit: [2, (t) => { const k = 1 - t; pose({ bend: -0.2 * k, turn: 0.35 * k, hz: -0.07 * k, tilt: 0.3 * k, gun: [L[0], L[1] + 0.06, L[2], L[3] - 0.3 * k, L[4], 0.25 * k] }); }],
    // Comes apart at the knees, then goes over
    die: [7, (t) => { const f = topple(t, 0.2, 0.62); pose({ ...f, bend: keys(t, [[0, -0.1], [0.35, 0.45], [1, 0]]), tilt: 0.6 * f.up, look: 0.5 * f.up, fl: [-0.26, 0.1 * f.up, 0.12 + 0.2 * f.up], fr: [0.32, 0, -0.06], gun: [L[0] + 0.16 * f.up, L[1], L[2] - 0.04 * f.up, L[3], L[4] - 0.4 * f.up, 0.4 * f.up] }); }],
  } };
}
