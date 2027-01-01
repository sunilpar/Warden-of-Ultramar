import { at, ball, biped, box, cap, cone, cos, cyl, horn, keys, lathe, limb, mat as paint, node, plate, put, ring, set, shell, sin, step, topple, tube } from "./kit.js";
import { chaosShield, chaosSword } from "./weapons.js";

/*
 * Vhorak the Bloodsworn, the world boss of Macragge. Three looks, told apart by the start of a tag:
 *   (none)   a champion of Khorne in red plate, gun in one hand and shield in the other
 *   blade_   the gun is gone, he cuts with a greatsword and his bare claw burns
 *   demon_   the daemon has burst out of the armour: six arms, three blades, horns and a maw
 * The first two share a sheet, the third has its own. Modelled at a man's size, enlarged by BIG.
 */
const BIG = 1.72;
const mat = (a, b, o = {}) => paint(a, b, { ...o, grain: (o.grain ?? 1) * 0.55, freq: (o.freq ?? 10) / BIG });
const plus = (a, b) => a.map((v, i) => v + (b[i] ?? 0));
const colours = () => ({
  red: mat("#b0201f", "#75121c", { id: 70, gloss: 1 }), red2: mat("#8c1a20", "#5b101a", { id: 71, gloss: 1 }), black: mat("#45343f", "#2e2230", { id: 72, gloss: 1 }), brass: mat("#dfa03a", "#96591e", { id: 73, gloss: 1 }), brass2: mat("#b87c2c", "#774719", { id: 74, gloss: 1 }), dark: mat("#2b2430", "#1a1620", { id: 5 }), rib: mat("#5a5060", "#352d3b", { id: 6, pattern: 1, freq: 16 }),
  steel: mat("#a9aab8", "#74758a", { id: 75, gloss: 1 }), bone: mat("#f0e2c4", "#c9b088", { id: 76 }), cloth: mat("#5c1520", "#3b0d18", { id: 77, pattern: 3, freq: 8 }), eye: mat("#ffc23a", "#fff0b0", { id: 78, emit: 1 }), fire: mat("#ff5a1a", "#ffb83a", { id: 79, emit: 1, grain: 2 }),
  skin: mat("#c4302a", "#8c1a22", { id: 80 }), skin2: mat("#d84a34", "#a3262a", { id: 81 }), hoof: mat("#3a2c34", "#241b24", { id: 82, gloss: 1 }), maw: mat("#4a0a14", "#2a060e", { id: 83 }),
});
const gait = (t, w, stride, lift, crouch) => { const [a, b] = [step(t, stride, lift), step(t + 0.5, stride, lift)]; return { hy: -crouch + Math.abs(sin(t + 0.02)) * lift * 0.25, hipTurn: cos(t) * 0.15, hipRoll: sin(t) * 0.05, fl: [-w, a.y, a.z, a.tip], fr: [w, b.y, b.z, b.tip] }; };
const skull = (M, g, p, k, rot = [0, 0, 0]) => { const s = node(g, p, rot); s.scale.setScalar(k); put(s, ball(0.1, 0.11, 0.1), M.bone); put(s, box(0.1, 0.07, 0.08, 0.02), M.bone, [0, -0.09, 0.03]); for (const e of [-1, 1]) put(s, ball(0.028), M.dark, [e * 0.04, 0, 0.085]); };
/** His mark: a brass rune like a split skull, three bars over a crossing. */
const rune = (g, m, p, k, rot = [0, 0, 0]) => { const r = node(g, p, rot); r.scale.setScalar(k); for (const s of [-1, 1]) { put(r, box(0.05, 0.34, 0.04, 0.008), m, [s * 0.15, 0.02, 0], [0, 0, s * -0.3]); put(r, box(0.05, 0.3, 0.04, 0.008), m, [s * 0.08, -0.13, 0], [0, 0, s * 0.9]); } put(r, box(0.38, 0.05, 0.04, 0.008), m, [0, 0.04, 0]); put(r, box(0.05, 0.2, 0.04, 0.008), m, [0, -0.06, 0]); };

/** A heavy gun with its grip at the origin, barrels along +Z. */
function bolter(M, parent) {
  const g = node(parent);
  put(g, box(0.17, 0.27, 0.62, 0.04), M.red2, [0, 0.1, 0.16]); put(g, box(0.19, 0.06, 0.56, 0.015), M.brass, [0, 0.22, 0.16]); put(g, box(0.1, 0.18, 0.12, 0.03), M.dark, [0, -0.06, -0.02]);
  for (const s of [-1, 1]) { put(g, cyl(0.052, 0.052, 0.46, 12), M.steel, [s * 0.055, 0.11, 0.66], [Math.PI / 2, 0, 0]); put(g, cyl(0.07, 0.07, 0.13, 12), M.dark, [s * 0.055, 0.11, 0.86], [Math.PI / 2, 0, 0]); put(g, cyl(0.034, 0.034, 0.02, 10), M.fire, [s * 0.055, 0.11, 0.93], [Math.PI / 2, 0, 0]); }
  put(g, box(0.15, 0.36, 0.18, 0.03), M.black, [0, -0.14, 0.27], [0.25, 0, 0]); for (let i = 0; i < 3; i++) put(g, box(0.03, 0.06, 0.2, 0.01), M.brass, [0.085, -0.04 - i * 0.09, 0.27 - i * 0.02]);
  put(g, horn([[0, -0.02, 0.5], [0, -0.16, 0.66], [0, -0.1, 0.92]], 0.06), M.steel); skull(M, g, [0, 0.27, 0.4], 0.8);
  for (let i = 0; i < 4; i++) put(g, cone(0.03, 0.12), M.brass, [0, 0.3, -0.04 + i * 0.09]);
  return g;
}

function champion() {
  const M = colours();
  const outer = node(null);
  outer.scale.setScalar(BIG);
  const { root, hips, legs, spine, stand } = biped({ hip: 0.9, a: 0.39, b: 0.41, w: 0.21, sole: 0.11, splay: 0.28 });
  outer.add(root);
  put(hips, box(0.5, 0.22, 0.36, 0.07), M.dark); put(hips, box(0.58, 0.1, 0.42, 0.03), M.brass, [0, 0.1, 0]); skull(M, hips, [0, 0.1, 0.24], 1.2);
  const cloth = node(hips, [0, 0.02, 0.22], [-0.14, 0, 0]);
  put(cloth, plate([[-0.15, 0.02], [0.15, 0.02], [0.18, -0.5], [0.08, -0.42], [0, -0.62], [-0.09, -0.44], [-0.17, -0.54]], 0.03), M.cloth); rune(cloth, M.brass, [0, -0.24, 0.03], 0.55);
  for (const s of [-1, 1]) { put(hips, plate([[-0.14, 0.03], [0.14, 0.03], [0.17, -0.3], [0, -0.38], [-0.17, -0.3]], 0.05), M.red, [s * 0.3, 0.05, 0.02], [0, s * 1.35, s * 0.22]); put(hips, tube([[s * 0.1, 0.06, 0.25], [s * 0.24, -0.14, 0.24], [s * 0.34, 0.06, 0.1]], 0.02), M.steel); skull(M, hips, [s * 0.23, -0.12, 0.26], 0.75); }
  for (const L of legs) {
    put(L.top, lathe([[0, 0.05], [0.15, 0.04], [0.19, -0.1], [0.165, -0.29], [0.11, -0.38], [0, -0.39]]), M.red2); put(L.top, box(0.17, 0.2, 0.06, 0.02), M.brass, [0, -0.16, 0.16], [-0.1, 0, 0]);
    put(L.low, ball(0.14, 0.15, 0.11), M.brass, [0, 0.01, 0.08]); put(L.low, cone(0.05, 0.24), M.steel, [0, 0.05, 0.25], [1.2, 0, 0]);
    put(L.low, lathe([[0, 0], [0.11, -0.02], [0.15, -0.1], [0.21, -0.3], [0.23, -0.38], [0.2, -0.42], [0, -0.42]]), M.red); put(L.low, ring(0.215, 0.03), M.brass, [0, -0.35, 0], [Math.PI / 2, 0, 0]); put(L.low, plate([[-0.05, 0], [0.05, 0], [0.09, -0.26], [-0.09, -0.26]], 0.05), M.black, [0, -0.08, 0.18], [-0.24, 0, 0]);
    put(L.end, box(0.27, 0.14, 0.34, 0.05), M.red2, [0, -0.04, 0.03]); for (const k of [-1, 0, 1]) put(L.end, horn([[k * 0.08, 0, 0.17], [k * 0.09, 0.01, 0.28], [k * 0.095, -0.08, 0.36]], 0.05), M.brass);
  }
  const chest = node(spine, [0, 0.48, 0]);
  put(spine, cyl(0.26, 0.23, 0.26), M.rib, [0, 0.18, 0]);
  put(chest, box(0.84, 0.52, 0.56, 0.18), M.red, [0, 0, 0]); put(chest, plate([[-0.38, 0.2], [0.38, 0.2], [0.36, -0.02], [0.15, -0.17], [0, -0.1], [-0.15, -0.17], [-0.36, -0.02]], 0.12), M.red2, [0, 0.02, 0.24], [-0.06, 0, 0]);
  put(chest, plate([[-0.41, 0.24], [0.41, 0.24], [0.4, 0.18], [0, 0.13], [-0.4, 0.18]], 0.15, 0.01), M.brass, [0, 0.03, 0.24]); rune(chest, M.brass, [0, 0.04, 0.33], 0.95, [-0.06, 0, 0]);
  for (const s of [-1, 1]) put(chest, tube([[s * 0.13, -0.16, 0.3], [s * 0.34, -0.22, 0.27], [s * 0.4, -0.05, 0]], 0.036), M.brass2);
  // Helm: a brass mask with a tall crest on each side, like a pair of blades
  const head = node(chest, [0, 0.38, 0.12]); head.scale.setScalar(1.18);
  put(head, ball(0.185, 0.2, 0.2), M.red, [0, 0.03, 0]); put(head, box(0.32, 0.07, 0.14, 0.03), M.brass, [0, 0.085, 0.13], [0.2, 0, 0]); put(head, box(0.2, 0.19, 0.17, 0.05), M.brass, [0, -0.08, 0.13]);
  for (let i = -2; i <= 2; i++) put(head, box(0.02, 0.11, 0.02, 0.006), M.dark, [i * 0.036, -0.1, 0.22]);
  for (const s of [-1, 1]) { put(head, box(0.1, 0.05, 0.05, 0.014), M.eye, [s * 0.078, 0.015, 0.185], [0, s * 0.3, s * 0.42]); put(head, plate([[0, 0], [s * 0.1, 0.0], [s * 0.3, 0.34], [s * 0.27, 0.66], [s * 0.15, 0.38], [s * 0.02, 0.2]], 0.07), M.red2, [s * 0.1, 0.1, 0.0], [0, 0, s * 0.02]); put(head, plate([[s * 0.1, 0.02], [s * 0.13, 0.0], [s * 0.34, 0.33], [s * 0.28, 0.72], [s * 0.29, 0.35]], 0.095, 0.006), M.brass, [s * 0.1, 0.1, 0.0]); }
  put(head, plate([[-0.05, 0], [0.05, 0], [0.03, 0.22], [0, 0.3], [-0.03, 0.22]], 0.3, 0.01), M.brass, [0, 0.18, -0.02], [-0.25, 0, 0]);
  const pads = [-1, 1].map((s) => {
    const p = node(chest, [s * 0.52, 0.18, -0.03], [0, 0, s * -0.32]);
    put(p, shell(0.34, 0.6), M.red, [0, -0.02, 0], [0, 0, 0], [0.96, 0.98, 1.04]); put(p, ring(0.325, 0.045), M.brass, [0, -0.12, 0], [Math.PI / 2, 0, 0], [0.96, 1.06, 1]); put(p, shell(0.25, 0.42), M.black, [0, 0.11, 0]);
    for (const [x, z] of [[0, 0.02], [0.16, 0.15], [0.17, -0.14], [0.24, 0]]) put(p, cone(0.055, 0.34), M.steel, [s * x, 0.42 - Math.abs(x) * 0.62, z], [z * 2, 0, s * -x * 4]);
    skull(M, p, [s * 0.2, 0.03, 0.27], 1.1, [0, s * 0.5, 0]); return p;
  });
  const pack = node(chest, [0, 0.1, -0.38]);
  put(pack, box(0.64, 0.54, 0.26, 0.06), M.black); put(pack, box(0.3, 0.42, 0.12, 0.04), M.rib, [0, -0.02, -0.12]);
  for (const s of [-1, 1]) { put(pack, horn([[s * 0.22, 0.12, 0], [s * 0.54, 0.26, -0.02], [s * 0.64, 0.68, 0.02], [s * 0.46, 1.0, 0.1]], 0.16), M.red2); put(pack, ring(0.13, 0.035), M.brass, [s * 0.45, 0.24, 0], [0, s * 1.2, 0]); put(pack, ball(0.08), M.fire, [s * 0.2, 0.32, -0.04]); }
  // A torn cloak with skulls along its collar
  const cape = [-1, 0, 1].map((c) => { const a = node(chest, [c * 0.25, 0.16, -0.5 + Math.abs(c) * 0.06], [0, c * -0.24, 0]); put(a, plate([[-0.18, 0.04], [0.18, 0.04], [0.22, -0.62], [-0.22, -0.62]], 0.03), M.cloth); const b = node(a, [0, -0.6, 0]); put(b, plate([[-0.215, 0.03], [0.215, 0.03], [0.25, -0.46], [0.12, -0.34], [0.03, -0.62], [-0.1, -0.38], [-0.24, -0.56]], 0.03), M.cloth); return [a, b]; });
  for (let i = -2; i <= 2; i++) skull(M, chest, [i * 0.16, 0.3 - Math.abs(i) * 0.02, -0.36 + Math.abs(i) * 0.02], 0.8, [0, Math.PI, 0]);
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.48, 0.1, 0], 0.33, 0.33);
    put(A.top, cap(0.115, 0.2), M.dark, [0, -0.15, 0]); put(A.top, lathe([[0, -0.1], [0.14, -0.12], [0.15, -0.24], [0.1, -0.3], [0, -0.3]]), M.red2);
    put(A.low, lathe([[0, 0.05], [0.11, 0], [0.155, -0.1], [0.165, -0.23], [0.13, -0.29], [0, -0.3]]), M.red); put(A.low, ring(0.155, 0.026), M.brass, [0, -0.24, 0], [Math.PI / 2, 0, 0]); for (const k of [0, 1]) put(A.low, cone(0.045, 0.24), M.steel, [0, -0.02 - k * 0.11, -0.17], [-1.8, 0, 0]);
    put(A.end, box(0.17, 0.16, 0.19, 0.05), M.dark); for (const k of [-1, 0, 1]) put(A.end, horn([[k * 0.06, 0, 0.07], [k * 0.08, 0.03, 0.2], [k * 0.07, -0.07, 0.31]], 0.038), M.steel);
    return A;
  });
  const gun = bolter(M, chest); const shield = chaosShield(chest); const sword = chaosSword(chest);
  const palm = put(chest, ball(0.13), M.fire);

  const [GUN, SHIELD] = [[-0.46, -0.2, 0.32, 0.12, 0.05, 0], [0.54, -0.14, 0.42, 0.02, 0.5, 0]];
  const [SWORD, CLAW] = [[-0.56, -0.2, 0.34, -0.72, -0.3, 0], [0.62, -0.24, 0.3]];
  /** p.gun, p.shield, p.sword: where they are; missing = not there. */
  function pose(p) {
    const bend = p.bend ?? 0.12;
    stand({ bend, fl: [-0.29, 0, 0.15], fr: [0.3, 0, -0.14], ...p });
    head.rotation.set(-bend * 0.6 + (p.nod ?? 0), p.look ?? 0, 0);
    pads.forEach((k, i) => k.rotation.set(0, 0, (i ? -1 : 1) * (0.32 - (p.shrug ?? 0))));
    cloth.rotation.x = -0.14 - (p.flap ?? 0);
    const c = p.cape ?? 0.05;
    cape.forEach(([a, b], j) => { a.rotation.set(-bend * 0.8 + 0.1 + c * 0.7 + sin((p.ph ?? 0) + j * 0.12) * 0.04, (j - 1) * -0.24, (j - 1) * 0.07); b.rotation.set(c * 0.5 + sin((p.ph ?? 0) - 0.15 + j * 0.12) * 0.07, 0, 0); });
    for (const [g, q, k] of [[gun, p.gun, 1.18], [shield, p.shield, 1.16], [sword, p.sword, 1.22]]) { g.visible = !!q; if (q) { set(g, q); g.scale.setScalar(k); } }
    const right = p.right ?? p.sword ?? p.gun;
    arms[0].reach(p.right ?? at(p.sword ? sword : gun, 0, 0, 0), [-1, -0.5, -0.4], [right[3] ?? -0.2, right[4] ?? 0, 0]);
    const left = p.left ?? (p.shield ? at(shield, 0, 0.02, -0.12) : CLAW);
    arms[1].reach(left, [1, -0.5, -0.3], [p.shield ? -0.3 : p.curl ?? -0.5, p.shield ? shield.rotation.y : -0.1, 0]);
    palm.visible = !!p.burn; if (p.burn) { palm.position.set(left[0], left[1] + 0.02, left[2] + 0.14); palm.scale.setScalar(p.burn); }
  }
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const gunner = (p) => pose({ gun: GUN, shield: SHIELD, ...p });
  const cutter = (p) => pose({ sword: SWORD, burn: 0.8, ...p });
  return { root: outer, anims: {
    idle: [6, (t) => gunner({ ph: t, hy: sin(t) * 0.012, bend: 0.12 + sin(t) * 0.03, shrug: sin(t - 0.1) * 0.05, gun: plus(GUN, [0, sin(t) * 0.02]), shield: plus(SHIELD, [0, sin(t - 0.1) * 0.02]) })],
    walk: [8, (t) => gunner({ ph: t, ...gait(t, 0.24, 0.42, 0.22, 0.07), bend: 0.2, turn: cos(t) * -0.16, sway: sin(t) * -0.07, cape: 0.35, flap: 0.1 + sin(t * 2) * 0.1, gun: plus(GUN, [0, 0.02, -cos(t) * 0.07]), shield: plus(SHIELD, [0, 0.02, cos(t) * 0.07]) })],
    shoot: [5, (t, i) => { const k = [0.6, 1, 1, 1, 0.4][i]; const r = [0, 0, 0.16, 0.06, 0][i]; gunner({ ph: t, hy: -0.08 * k, hz: -r * 0.4, bend: 0.14 - r, turn: 0.32 * k, look: -0.3 * k, shrug: 0.06 * k, fl: [-0.3, 0, 0.2 * k], fr: [0.32, 0, -0.16 - 0.1 * k], gun: [-0.46 + 0.2 * k, -0.2 + 0.26 * k, 0.32 + 0.16 * k - r, 0.02 - r * 1.1, -0.2 * k, 0], shield: plus(SHIELD, [0.1 * k, -0.04 * k, -0.16 * k, 0, 0.35 * k]), cape: 0.1 + r * 2 }); }],
    bash: [6, (t) => { const k = keys(t, [[0, -0.5], [0.2, -1], [0.4, 1], [0.7, 1], [1, 0]]); const f = Math.max(0, k); gunner({ ph: t, hy: -0.08 - 0.1 * f, hz: 0.24 * k, bend: 0.12 + 0.3 * f, turn: -0.5 * k, look: 0.4 * k, shrug: 0.12 * f, cape: 0.5 * f, fl: [-0.32, 0, -0.3, 0.3 * f], fr: [0.3, 0, 0.16 + 0.42 * f], gun: plus(GUN, [-0.06, 0.02, -0.2 * f, 0.1, -0.3 * f]), shield: [0.46 - 0.18 * f, -0.04, 0.46 + 0.2 * k, -0.2 * f, 0.3 + 0.14 * f, 0] }); }],
    charge: [6, (t) => gunner({ ph: t, ...gait(t, 0.24, 0.52, 0.26, 0.17), bend: 0.5, turn: -0.3, look: 0.25, nod: -0.16, cape: 0.95, flap: 0.3, gun: plus(GUN, [-0.06, 0.02, -0.2 - cos(t) * 0.08, 0.2, -0.3]), shield: [0.32, -0.08 + sin(t * 2) * 0.02, 0.64, -0.34, 0.28, 0] })],
    hit: [2, (t) => { const k = 1 - t; gunner({ bend: -0.22 * k, turn: 0.3 * k, hz: -0.07 * k, nod: -0.22 * k, shrug: 0.1 * k }); }],
    // Up from one knee, then gun and shield flung wide with a roar
    enter: [9, (t) => { const d = keys(t, [[0, 1], [0.2, 1], [0.6, 0], [1, 0]]); const r = keys(t, [[0, 0], [0.55, 0], [0.8, 1], [1, 1]]); gunner({ ph: t, hy: -0.42 * d, bend: 0.12 + 0.4 * d - 0.3 * r, nod: 0.3 * d - 0.3 * r, shrug: 0.16 * r, cape: 0.3 * r, fl: [-0.3, 0, 0.3 * d + 0.15], fr: [0.3, 0, -0.14 - 0.28 * d, 0.5 * d], gun: mix(GUN, [-0.74, 0.14, 0.2, -0.9, -0.7, 0], r), shield: mix(SHIELD, [0.76, 0.08, 0.3, -0.25, 0.75, 0], r) }); }],
    // Wounded: gun and shield fall, and the greatsword comes off his back
    phase: [9, (t) => {
      const d = keys(t, [[0, 0.2], [0.25, 1], [0.45, 0.8], [0.7, 0], [1, 0]]); const r = keys(t, [[0, 0], [0.6, 0], [0.86, 1], [1, 1]]); const drop = Math.max(0, t - 0.1) * 2.4;
      const reach = keys(t, [[0, [-0.5, -0.3, 0.3]], [0.35, [-0.5, -0.3, 0.3]], [0.55, [-0.34, 0.52, -0.2]], [0.6, [-0.34, 0.52, -0.2]]]);
      pose({ ph: t, hy: -0.36 * d, bend: 0.12 + 0.42 * d - 0.3 * r, nod: 0.3 * d - 0.32 * r, shrug: 0.18 * r, cape: 0.2 + 0.4 * r, fl: [-0.32, 0, 0.3 * d + 0.15], fr: [0.32, 0, -0.14 - 0.25 * d, 0.4 * d],
        gun: t < 0.4 ? [-0.5 - drop * 0.25, -0.2 - drop * 0.7, 0.36 + drop * 0.3, drop, 0.1, drop * 0.7] : null, shield: t < 0.4 ? [0.6 + drop * 0.3, -0.14 - drop * 0.7, 0.44 + drop * 0.2, -drop * 0.8, 0.5, drop] : null,
        sword: t > 0.58 ? mix([-0.34, 0.5, -0.1, -1.9, -0.2, 0], [-0.56, 0.44, 0.24, -1.35, -0.35, 0], r) : null, right: t > 0.58 ? null : reach, left: mix(CLAW, [0.72, 0.2, 0.3], r), curl: -0.5 - 0.8 * r, burn: r });
    }],
    blade_idle: [6, (t) => cutter({ ph: t, hy: sin(t) * 0.012 - 0.03, bend: 0.16 + sin(t) * 0.03, turn: 0.1, shrug: sin(t - 0.1) * 0.05, sword: plus(SWORD, [0, sin(t) * 0.02, 0, sin(t) * 0.05]), left: plus(CLAW, [0, sin(t + 0.3) * 0.03]), burn: 0.8 + sin(t * 2) * 0.15 })],
    blade_walk: [8, (t) => cutter({ ph: t, ...gait(t, 0.24, 0.5, 0.25, 0.1), bend: 0.32, turn: cos(t) * -0.24, sway: sin(t) * -0.08, cape: 0.6, flap: 0.16 + sin(t * 2) * 0.1, sword: plus(SWORD, [0, 0.02, -cos(t) * 0.12, 0.15 - cos(t) * 0.18, -0.2]), left: plus(CLAW, [0, 0.03, cos(t) * 0.14]) })],
    // Wide cuts from side to side, both hands on the hilt
    blade_sword: [7, (t) => {
      const k = keys(t, [[0, -0.5], [0.17, -1], [0.34, -0.95], [0.5, 1], [0.7, 1.1], [1, 0.1]]); const f = Math.max(0, k);
      cutter({ ph: t, hy: -0.08 - 0.1 * f, hz: 0.14 * f - 0.05, bend: 0.1 + 0.26 * f, turn: 0.75 * k, look: -0.55 * k, shrug: 0.1, cape: 0.2 + 0.5 * f, fl: [-0.32, 0, 0.16 + 0.32 * f], fr: [0.33, 0, -0.32, 0.25 * f], burn: 0.6,
        sword: keys(t, [[0, [-0.6, 0.06, 0.16, -0.7, -1.1, 0]], [0.17, [-0.62, 0.3, -0.04, -0.7, -1.9, 0]], [0.34, [-0.58, 0.26, 0.06, -0.5, -1.7, 0]], [0.5, [0.0, -0.06, 0.56, 0.1, 0.5, 0]], [0.7, [0.16, -0.12, 0.5, 0.12, 1.3, 0]], [1, SWORD]]), left: keys(t, [[0, [0.3, 0.06, 0.36]], [0.34, [-0.2, 0.2, 0.34]], [0.5, [0.3, -0.06, 0.5]], [1, CLAW]]) });
    }],
    // The claw gathers fire overhead and is driven into the ground
    blade_pulse: [7, (t) => {
      const u = keys(t, [[0, 0.2], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]); const d = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 1], [1, 0.3]]);
      cutter({ ph: t, hy: 0.03 * u - 0.44 * d, bend: 0.1 - 0.22 * u + 0.62 * d, turn: -0.2 * d, nod: -0.25 * u - 0.1 * d, shrug: 0.16 * u, cape: 0.3 * u + 1.0 * d, fl: [-0.34, 0, 0.3 * d + 0.1, 0], fr: [0.34, 0, -0.14 - 0.24 * d, 0.5 * d], sword: plus(SWORD, [-0.06, 0.12 * d, -0.16 * d, -0.3 * d, -0.6 * d]), left: keys(t, [[0, CLAW], [0.33, [0.46, 0.62, 0.16]], [0.5, [0.44, 0.66, 0.1]], [0.67, [0.3, -0.52, 0.42]], [0.84, [0.3, -0.52, 0.42]], [1, CLAW]]), curl: -0.5 - u + d, burn: 0.8 + u * 0.9 + d * 0.5 });
    }],
    blade_hit: [2, (t) => { const k = 1 - t; cutter({ bend: -0.22 * k, turn: 0.3 * k, hz: -0.07 * k, nod: -0.22 * k, shrug: 0.1 * k }); }],
  } };
}

/** The daemon: bare red muscle in the wreck of the armour. `grow` 0..1 in his change lets everything new come out. */
function daemon() {
  const M = colours();
  const outer = node(null);
  outer.scale.setScalar(BIG * 1.14);
  const { root, hips, legs, spine, stand } = biped({ hip: 0.92, a: 0.42, b: 0.42, w: 0.22, sole: 0.1, splay: 0.3 });
  outer.add(root);
  put(hips, box(0.5, 0.24, 0.36, 0.09), M.skin); put(hips, box(0.58, 0.09, 0.42, 0.03), M.brass, [0, 0.1, 0]); skull(M, hips, [0, 0.09, 0.25], 1.35);
  const cloth = node(hips, [0, 0.02, 0.22], [-0.14, 0, 0]); put(cloth, plate([[-0.15, 0.02], [0.15, 0.02], [0.19, -0.46], [0.07, -0.38], [0, -0.62], [-0.1, -0.4], [-0.17, -0.55]], 0.03), M.cloth); rune(cloth, M.brass, [0, -0.22, 0.03], 0.55);
  for (const s of [-1, 1]) { put(hips, tube([[s * 0.1, 0.06, 0.25], [s * 0.26, -0.18, 0.24], [s * 0.34, 0.06, 0.05]], 0.022), M.steel); skull(M, hips, [s * 0.24, -0.16, 0.27], 0.8); skull(M, hips, [s * 0.34, -0.1, 0.1], 0.75, [0, s, 0]); }
  for (const L of legs) {
    put(L.top, lathe([[0, 0.06], [0.17, 0.04], [0.21, -0.1], [0.17, -0.3], [0.1, -0.41], [0, -0.42]]), M.skin); put(L.top, ball(0.09, 0.16, 0.08), M.skin2, [0, -0.15, 0.12]);
    put(L.low, ball(0.12, 0.12, 0.1), M.bone, [0, 0.01, 0.07]); put(L.low, cone(0.045, 0.24), M.bone, [0, 0.06, 0.2], [1.0, 0, 0]);
    put(L.low, lathe([[0, 0], [0.1, -0.02], [0.135, -0.12], [0.11, -0.28], [0.12, -0.4], [0, -0.42]]), M.skin); put(L.low, lathe([[0, -0.2], [0.14, -0.22], [0.19, -0.36], [0.17, -0.42], [0, -0.42]]), M.red2); put(L.low, ring(0.18, 0.028), M.brass, [0, -0.36, 0], [Math.PI / 2, 0, 0]);
    for (const k of [-1, 1]) put(L.end, horn([[k * 0.06, 0.02, -0.06], [k * 0.08, 0.02, 0.14], [k * 0.1, -0.08, 0.34]], 0.11), M.hoof);
  }
  const chest = node(spine, [0, 0.5, 0]);
  put(spine, ball(0.27, 0.26, 0.2), M.skin, [0, 0.17, 0]); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put(spine, ball(0.095, 0.06, 0.05), M.skin2, [s * 0.09, 0.06 + i * 0.115, 0.175]);
  put(chest, ball(0.52, 0.36, 0.34), M.skin, [0, 0.04, -0.02]); for (const s of [-1, 1]) { put(chest, ball(0.24, 0.17, 0.11), M.skin2, [s * 0.21, 0.08, 0.25], [0, s * 0.3, s * 0.1]); for (let i = 0; i < 3; i++) put(chest, tube([[s * 0.16, -0.14 - i * 0.05, 0.27], [s * 0.34, -0.1 - i * 0.06, 0.2], [s * 0.42, -0.04 - i * 0.06, 0.02]], 0.026), M.skin2); }
  // His mark burns in his flesh, and shards of the plate still hang on him
  rune(chest, M.fire, [0, 0.06, 0.36], 0.95, [-0.05, 0, 0]);
  put(chest, plate([[-0.48, 0.3], [-0.14, 0.24], [-0.2, 0.12], [-0.34, 0.16], [-0.46, 0.02]], 0.1), M.red2, [0, 0.03, 0.22], [0, -0.2, 0]); put(chest, plate([[-0.5, 0.33], [-0.13, 0.26], [-0.14, 0.23], [-0.48, 0.28]], 0.13, 0.008), M.brass, [0, 0.03, 0.22], [0, -0.2, 0]);
  const head = node(chest, [0, 0.42, 0.18]); head.scale.setScalar(1.3);
  put(chest, cap(0.15, 0.14), M.skin, [0, 0.3, 0.06]);
  put(head, ball(0.17, 0.17, 0.19), M.skin, [0, 0.03, 0]); put(head, box(0.28, 0.07, 0.12, 0.03), M.skin2, [0, 0.075, 0.13], [0.28, 0, 0]); put(head, box(0.19, 0.12, 0.17, 0.05), M.skin, [0, -0.03, 0.17]);
  put(head, box(0.17, 0.1, 0.12, 0.03), M.maw, [0, -0.12, 0.13]); const jaw = node(head, [0, -0.13, 0.05]); put(jaw, box(0.19, 0.06, 0.2, 0.025), M.skin2, [0, -0.06, 0.09]);
  for (let i = -2; i <= 2; i++) { put(head, cone(0.017, 0.075, 6), M.bone, [i * 0.036, -0.11, 0.245 - Math.abs(i) * 0.012], [Math.PI, 0, 0]); put(jaw, cone(0.018, 0.085, 6), M.bone, [i * 0.038, 0.0, 0.175 - Math.abs(i) * 0.012]); }
  const horns = [];
  for (const s of [-1, 1]) {
    put(head, ball(0.036, 0.022, 0.02), M.eye, [s * 0.075, 0.035, 0.185], [0, 0, s * 0.45]); put(head, horn([[s * 0.15, -0.02, 0.02], [s * 0.3, 0.0, -0.04], [s * 0.4, 0.08, -0.12]], 0.05), M.skin2); put(jaw, horn([[s * 0.08, -0.05, 0.17], [s * 0.12, 0.0, 0.24], [s * 0.1, 0.1, 0.27]], 0.03), M.bone);
    const h = node(head, [s * 0.11, 0.12, 0.02]); horns.push(h); put(h, horn([[0, 0, 0], [s * 0.26, 0.1, -0.06], [s * 0.42, 0.36, 0.0], [s * 0.34, 0.66, 0.16]], 0.1), M.hoof); for (let i = 0; i < 2; i++) put(h, ring(0.082 - i * 0.012, 0.018), M.brass, [s * (0.12 + i * 0.12), 0.045 + i * 0.08, -0.03], [0, s * 1.3, 0.3 * s]); put(h, horn([[s * -0.04, 0.02, 0.06], [s * 0.02, 0.16, 0.1], [s * -0.01, 0.28, 0.18]], 0.045), M.bone);
  }
  // Spines of bone down the back, and the burning stump of his pack
  const spines = []; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const n = node(chest, [s * (0.16 + i * 0.13), 0.26 - i * 0.06, -0.24]); spines.push(n); put(n, horn([[0, 0, 0], [s * 0.1, 0.3, -0.12], [s * (0.26 + i * 0.08), 0.62 - i * 0.08, -0.06]], 0.085), i % 2 ? M.skin2 : M.hoof); }
  put(chest, box(0.4, 0.4, 0.16, 0.06), M.black, [0, 0, -0.34]); put(chest, ball(0.1), M.fire, [0, 0.12, -0.42]);
  const cape = [-1, 1].map((c) => { const a = node(chest, [c * 0.2, 0.05, -0.42], [0, c * -0.2, 0]); put(a, plate([[-0.19, 0.04], [0.17, 0.04], [0.2, -0.5], [0.06, -0.84], [-0.02, -0.56], [-0.13, -0.98], [-0.21, -0.5]], 0.03), M.cloth); return a; });
  // Three pairs of arms: shoulders, ribs, waist. The first of all is the one he was born with
  const arms = [[0.53, 0.18, 0, 1.08, 1], [0.5, 0.0, 0.05, 0.98, 1], [0.38, -0.17, 0.08, 0.84, 0]].map(([x, y, z, k, plated]) => [-1, 1].map((s) => {
    const A = limb(chest, [s * x, y, z], 0.38 * k, 0.38 * k); A.born = s < 0 && plated && y > 0.1;
    put(A.top, ball(0.18 * k, 0.17 * k, 0.17 * k), M.skin2, [0, 0, 0]); put(A.top, lathe([[0, 0], [0.12, -0.02], [0.145, -0.16], [0.1, -0.34], [0, -0.38]].map(([a, b]) => [a * k, b * k])), M.skin); put(A.top, ball(0.07 * k, 0.12 * k, 0.07 * k), M.skin2, [0, -0.17 * k, 0.07 * k]);
    put(A.low, cone(0.045 * k, 0.2 * k), M.bone, [0, 0.03, -0.12 * k], [-1.9, 0, 0]); put(A.low, lathe([[0, 0.03], [0.1, 0], [0.13, -0.12], [0.085, -0.3], [0, -0.36]].map(([a, b]) => [a * k, b * k])), M.skin); put(A.low, lathe([[0, -0.15], [0.135, -0.16], [0.13, -0.28], [0.1, -0.31], [0, -0.31]].map(([a, b]) => [a * k, b * k])), plated ? M.red2 : M.brass2); put(A.low, ring(0.125 * k, 0.022), M.brass, [0, -0.27 * k, 0], [Math.PI / 2, 0, 0]);
    put(A.end, box(0.16 * k, 0.13 * k, 0.16 * k, 0.05), M.skin); for (const f of [-1.2, -0.4, 0.4, 1.2]) put(A.end, horn([[f * 0.045 * k, 0, 0.05 * k], [f * 0.07 * k, 0.03, 0.17 * k], [f * 0.06 * k, -0.06, 0.28 * k]], 0.036 * k), M.hoof);
    return A;
  }));
  const pads = [-1, 1].map((s) => { const p = node(chest, [s * 0.56, 0.26, -0.03], [0, 0, s * -0.3]); if (s < 0) { put(p, shell(0.31, 0.55), M.red, [0, -0.02, 0]); put(p, ring(0.3, 0.04), M.brass, [0, -0.07, 0], [Math.PI / 2, 0, 0]); } for (const [x, z] of [[0, 0.02], [0.14, 0.13], [0.15, -0.12]]) put(p, cone(0.055, 0.36), s < 0 ? M.steel : M.bone, [s * x, (s < 0 ? 0.38 : 0.24) - x * 0.6, z], [z * 2, 0, s * -x * 4]); return p; });
  const blades = [chaosSword(chest), chaosSword(chest), chaosSword(chest)]; const shield = chaosShield(chest);

  const HOLD = { a: [-0.78, 0.2, 0.3, -1.05, -0.45, 0], b: [0.8, 0.22, 0.28, -1.1, 0.5, 0], c: [-0.66, -0.22, 0.36, -0.2, -0.75, 0], s: [0.62, -0.2, 0.44, 0.02, 0.5, 0], l: [-0.34, -0.42, 0.46], r: [0.36, -0.44, 0.46] };
  /** a, b: blades of the upper pair; c: blade and s: shield of the middle pair; l, r: bare claws. */
  function pose(p) {
    const bend = p.bend ?? 0.2; const grow = p.grow ?? 1;
    stand({ bend, fl: [-0.31, 0, 0.17], fr: [0.32, 0, -0.16], ...p });
    head.rotation.set(-bend * 0.6 + (p.nod ?? 0), p.look ?? 0, 0); jaw.rotation.x = 0.1 + (p.roar ?? 0) * 0.55;
    pads.forEach((k, i) => k.rotation.set(0, 0, (i ? -1 : 1) * (0.3 - (p.shrug ?? 0))));
    cloth.rotation.x = -0.14 - (p.flap ?? 0);
    cape.forEach((a, i) => a.rotation.set(-bend * 0.8 + 0.1 + (p.cape ?? 0.1) + sin((p.ph ?? 0) + i * 0.3) * 0.05, (i ? 1 : -1) * -0.2, (i ? 0.1 : -0.1)));
    horns.forEach((h) => h.scale.setScalar(0.25 + 0.75 * grow)); spines.forEach((h, i) => h.scale.setScalar(Math.max(0.01, Math.min(1, grow * 1.6 - i * 0.1))));
    const q = (k) => p[k] ?? HOLD[k];
    const put_ = (g, v, k) => { set(g, v); g.visible = k > 0.35; g.scale.setScalar(Math.max(0.01, k)); };
    put_(blades[0], q("a"), 1.3); put_(blades[1], q("b"), 1.3 * grow); put_(blades[2], q("c"), 1.1 * grow); put_(shield, q("s"), 1.1 * grow);
    const near = (from, to) => (grow >= 1 ? to : from.map((v, i) => v + (to[i] - v) * grow));
    const hand = (A, v, pole, turn) => { A.reach(near([A.top.position.x, A.top.position.y - 0.1, A.top.position.z + 0.1], v), pole, turn); A.top.scale.setScalar(A.born ? 1 : Math.max(0.02, grow)); };
    hand(arms[0][0], at(blades[0], 0, 0, 0), [-1, -0.3, -0.5], [q("a")[3], q("a")[4], 0]); if (arms[0][0].born) arms[0][0].reach(at(blades[0], 0, 0, 0), [-1, -0.3, -0.5], [q("a")[3], q("a")[4], 0]);
    hand(arms[0][1], at(blades[1], 0, 0, 0), [1, -0.3, -0.5], [q("b")[3], q("b")[4], 0]);
    hand(arms[1][0], at(blades[2], 0, 0, 0), [-1, -0.6, -0.3], [q("c")[3], q("c")[4], 0]); hand(arms[1][1], at(shield, 0, 0.02, -0.12), [1, -0.6, -0.3], [-0.3, q("s")[4], 0]);
    hand(arms[2][0], q("l"), [-1, -0.4, -0.2], [-0.4, 0.2, 0]); hand(arms[2][1], q("r"), [1, -0.4, -0.2], [-0.4, -0.2, 0]);
  }
  const H = HOLD;
  const wide = { a: [-0.86, 0.5, 0.16, -1.45, -0.7, 0], b: [0.86, 0.5, 0.16, -1.45, 0.7, 0], c: [-0.84, -0.06, 0.26, -0.5, -1.2, 0], s: [0.84, -0.04, 0.3, -0.2, 0.85, 0], l: [-0.62, -0.36, 0.3], r: [0.62, -0.36, 0.3] };
  const blend = (A, B, k) => Object.fromEntries(Object.keys(A).map((n) => [n, A[n].map((v, i) => v + (B[n][i] - v) * k)]));
  return { root: outer, anims: {
    // Breathes like a bellows, no two arms at once
    demon_idle: [6, (t) => pose({ ph: t, hy: sin(t) * 0.015 - 0.04, bend: 0.22 + sin(t) * 0.035, roar: 0.25 + sin(t) * 0.2, shrug: sin(t) * 0.05, a: plus(H.a, [0, sin(t) * 0.03, 0, sin(t) * 0.06]), b: plus(H.b, [0, sin(t + 0.4) * 0.03, 0, sin(t + 0.4) * 0.06]), c: plus(H.c, [0, sin(t + 0.2) * 0.03, 0, sin(t + 0.2) * 0.08]), s: plus(H.s, [0, sin(t + 0.6) * 0.025]), l: plus(H.l, [0.04 * sin(t + 0.7), 0.03 * sin(t + 0.5)]), r: plus(H.r, [0.04 * sin(t + 0.1), 0.03 * sin(t + 0.9)]) })],
    demon_walk: [8, (t) => pose({ ph: t, ...gait(t, 0.25, 0.54, 0.26, 0.12), bend: 0.4, turn: cos(t) * -0.2, sway: sin(t) * -0.09, roar: 0.4, cape: 0.5, flap: 0.18 + sin(t * 2) * 0.1, a: plus(H.a, [0, 0.02, -cos(t) * 0.12, 0.1]), b: plus(H.b, [0, 0.02, cos(t) * 0.12, 0.1]), c: plus(H.c, [0, 0, cos(t) * 0.1]), s: plus(H.s, [0, 0, -cos(t) * 0.07]), l: plus(H.l, [0, 0.03, -cos(t) * 0.12]), r: plus(H.r, [0, 0.03, cos(t) * 0.12]) })],
    // All three blades, crossing
    demon_sword: [7, (t) => {
      const k = keys(t, [[0, -0.4], [0.2, -1], [0.34, -1], [0.5, 1], [0.7, 1.05], [1, 0]]); const f = Math.max(0, k);
      pose({ ph: t, hy: -0.08 - 0.12 * f, hz: 0.16 * f - 0.05, bend: 0.14 + 0.34 * f, turn: 0.35 * k, look: -0.3 * k, roar: 0.4 + 0.6 * f, cape: 0.2 + 0.5 * f, fl: [-0.34, 0, 0.16 + 0.34 * f], fr: [0.34, 0, -0.34, 0.25 * f],
        a: keys(t, [[0, H.a], [0.2, [-0.8, 0.5, 0.0, -1.0, -1.7, 0]], [0.34, [-0.78, 0.48, 0.04, -0.9, -1.6, 0]], [0.5, [-0.12, 0.08, 0.66, 0.12, 0.45, 0]], [0.7, [0.06, 0.0, 0.6, 0.15, 1.15, 0]], [1, H.a]]),
        b: keys(t, [[0, H.b], [0.2, [0.8, 0.52, 0.02, -1.0, 1.7, 0]], [0.34, [0.78, 0.5, 0.06, -0.9, 1.6, 0]], [0.5, [0.18, 0.2, 0.62, 0.05, -0.55, 0]], [0.7, [0.04, 0.14, 0.58, 0.08, -1.15, 0]], [1, H.b]]),
        c: keys(t, [[0, H.c], [0.34, [-0.78, -0.16, 0.12, -0.1, -1.9, 0]], [0.5, [-0.34, -0.3, 0.64, 0.05, 0.0, 0]], [0.7, [-0.16, -0.32, 0.62, 0.05, 0.7, 0]], [1, H.c]]), s: plus(H.s, [0.08 * f, 0, -0.14 * f, 0, 0.4 * f]), l: plus(H.l, [-0.1, 0.06 * k, 0.05 * k]), r: plus(H.r, [0.1, 0.06 * k, 0.05 * k]) });
    }],
    demon_bash: [6, (t) => { const k = keys(t, [[0, -0.5], [0.2, -1], [0.4, 1], [0.7, 1], [1, 0]]); const f = Math.max(0, k); pose({ ph: t, hy: -0.1 - 0.1 * f, hz: 0.26 * k, bend: 0.2 + 0.32 * f, turn: -0.5 * k, look: 0.4 * k, roar: 0.3 + 0.5 * f, cape: 0.5 * f, fl: [-0.34, 0, -0.3, 0.3 * f], fr: [0.32, 0, 0.16 + 0.44 * f], a: plus(H.a, [-0.04, 0.1, -0.2 * f, -0.2, -0.5 * f]), b: plus(H.b, [0, 0.16, -0.1 * f, -0.3]), s: [0.48 - 0.16 * f, -0.06, 0.48 + 0.24 * k, -0.2 * f, 0.3 + 0.14 * f, 0], r: [0.4, -0.3, 0.46 + 0.14 * k] }); }],
    demon_charge: [6, (t) => pose({ ph: t, ...gait(t, 0.25, 0.6, 0.3, 0.2), bend: 0.62, turn: -0.28, look: 0.24, nod: -0.2, roar: 0.7, cape: 0.9, flap: 0.3, a: plus(H.a, [-0.04, 0.1, -0.22, -0.2, -0.6]), b: plus(H.b, [0.04, 0.12, -0.18, -0.2, 0.5]), c: plus(H.c, [-0.06, 0, -0.1, 0, -0.5]), s: [0.34, -0.08 + sin(t * 2) * 0.02, 0.7, -0.34, 0.28, 0], r: [0.34, -0.3, 0.6] })],
    // Draws every arm in, then throws them wide
    demon_pulse: [7, (t) => {
      const u = keys(t, [[0, 0.2], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]); const d = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 1], [1, 0.25]]);
      const close = { a: [-0.3, 0.3, 0.5, -1.35, 0.5, 0], b: [0.3, 0.3, 0.5, -1.35, -0.5, 0], c: [-0.26, -0.06, 0.56, -0.9, 0.7, 0], s: [0.28, -0.1, 0.56, 0, 0.1, 0], l: [-0.14, -0.28, 0.5], r: [0.14, -0.28, 0.5] };
      pose({ ph: t, lift: 0.05 * d, hy: -0.26 * u - 0.02 * d, bend: 0.2 + 0.3 * u - 0.36 * d, nod: 0.25 * u - 0.35 * d, roar: 0.1 + d, shrug: 0.16 * d, cape: 0.1 + 0.6 * d, fl: [-0.33 - 0.06 * d, 0, 0.16], fr: [0.34 + 0.06 * d, 0, -0.14], ...blend(blend(H, close, u), wide, d) });
    }],
    // Two blades overhead, then down into the earth
    demon_slam: [7, (t) => {
      const u = keys(t, [[0, 0.2], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]); const d = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 1], [1, 0.2]]);
      const over = [-0.16, 0.7, 0.02, -2.1, 0.0, 0]; const down = [-0.16, -0.22, 0.66, 0.62, 0.02, 0]; const flip = (v) => [-v[0], v[1], v[2], v[3], -v[4], v[5]];
      const hold = (h, f) => plus(h.map((v, i) => v * (1 - u) * (1 - d) + f(over)[i] * u + f(down)[i] * d + 0), []);
      pose({ ph: t, lift: 0.1 * u, hy: -0.34 * d, hz: 0.14 * d, bend: 0.2 - 0.34 * u + 0.5 * d, nod: -0.2 * u - 0.1 * d, roar: 0.3 + 0.7 * u, shrug: 0.18 * u, cape: 0.2 * u + 0.9 * d, fl: [-0.36, 0, 0.16 + 0.22 * d], fr: [0.36, 0, -0.2 - 0.1 * d, 0.3 * d], a: hold(H.a, (v) => v), b: hold(H.b, flip), c: plus(H.c, [-0.08, 0.05 * d, -0.1 * d, 0, -0.5 * d]), s: plus(H.s, [0.1, 0, -0.1 * d, 0, 0.3]), l: plus(H.l, [-0.16 * d, 0.05, 0]), r: plus(H.r, [0.16 * d, 0.05, 0]) });
    }],
    // Falls to his knee as a man, and gets up as this
    demon_phase: [9, (t) => {
      const g = keys(t, [[0, 0], [0.3, 0.05], [0.72, 1], [1, 1]]); const d = keys(t, [[0, 0.5], [0.25, 1], [0.5, 0.9], [0.78, 0], [1, 0]]); const r = keys(t, [[0, 0], [0.62, 0], [0.86, 1], [1, 1]]);
      pose({ ph: t, grow: Math.max(0.02, Math.min(1, g)), hy: -0.42 * d, bend: 0.2 + 0.5 * d - 0.36 * r, nod: 0.35 * d - 0.4 * r, roar: 0.2 + 0.8 * r, shrug: 0.18 * r, cape: 0.5 * r, turn: Math.sin(t * 40) * 0.05 * (1 - r), fl: [-0.34, 0, 0.3 * d + 0.16], fr: [0.34, 0, -0.15 - 0.26 * d, 0.45 * d], ...blend({ ...H, a: [-0.5, -0.34, 0.44, 0.9, -0.3, 0] }, wide, r) });
    }],
    demon_hit: [2, (t) => { const k = 1 - t; pose({ bend: -0.15 * k, turn: 0.3 * k, hz: -0.07 * k, nod: -0.25 * k, roar: 0.8 * k, shrug: 0.1 * k }); }],
    demon_die: [8, (t) => {
      const f = topple(t, 0.4, 0.8); const e = f.up;
      pose({ ...f, bend: 0.2 * (1 - e), nod: -0.25 * e, roar: 1 - 0.5 * e, fl: [-0.36, 0.14 * e, 0.14 + 0.2 * e], fr: [0.4, 0, -0.1], a: [-0.9, 0.3, 0.1, -1.4 - 0.2 * e, -1.1 * e - 0.45, 0], b: [0.92, 0.3, 0.1, -1.4 - 0.2 * e, 1.1 * e + 0.5, 0], c: [-0.86, -0.1, 0.1, -0.9, -1.5 * e - 0.4, 0], s: [0.76, -0.1, 0.32, 0.1, 0.5, 0.5 * e], l: [-0.64, -0.38, 0.2], r: [0.64, -0.38, 0.2] });
    }],
  } };
}
export { champion, daemon };
