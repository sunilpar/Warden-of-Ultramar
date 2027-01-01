import * as THREE from "three";
import { at, ball, biped, box, cap, cone, cos, cyl, horn, keys, lathe, lerp, limb, mat as paint, node, plate, put, ring, set, shell, sin, step, topple, tube } from "./kit.js";

/*
 * The two map bosses and the mechanic who mends the gunship.
 * Bosses are modelled at a man's size and enlarged as a whole by BIG, so their numbers read like
 * those in enemies.js. The paint is enlarged with them, or its blotches would look like gravel.
 */
const BIG = 1.8;
const mat = (a, b, o = {}) => paint(a, b, { ...o, grain: (o.grain ?? 1) * 0.55, freq: (o.freq ?? 10) / BIG });
const UP = new THREE.Vector3(0, 1, 0);
const plus = (a, b) => a.map((v, i) => v + (b[i] ?? 0));
/** A toothed wheel in the XY plane. */
function cog(r, teeth, d, hole = 0) {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth * 4; i++) {
    const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2;
    const k = i % 4 < 2 ? r : r * 0.82;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * k, Math.sin(a) * k);
  }
  if (hole) s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 30 }).translate(0, 0, -d / 2);
}
/** A cable arm of short links along a curve. `place` bends it, `end` carries the tool. */
function tendril(parent, n, r, a, b) {
  const links = Array.from({ length: n }, (_, i) => put(parent, cyl(r * (1.12 - (i / n) * 0.5), r * (1.2 - (i / n) * 0.5), 1, 12), i % 2 ? a : b));
  const end = node(parent);
  return {
    end,
    place(pts) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const len = c.getLength() / n;
      links.forEach((l, i) => { const k = (i + 0.5) / n; l.position.copy(c.getPointAt(k)); l.quaternion.setFromUnitVectors(UP, c.getTangentAt(k)); l.scale.set(1, len * 1.12, 1); });
      end.position.copy(c.getPointAt(1));
      end.quaternion.setFromUnitVectors(UP, c.getTangentAt(1));
    },
  };
}

// ------------------------------------------------------------------ magos

/** Mechanicus boss: a hunched priest on four iron legs, a cog behind his head, cable arms, a bolter on one shoulder and a tall coil axe. */
export function magos() {
  const M = {
    red: mat("#c9261f", "#8f1a1f", { pattern: 3, freq: 7 }), red2: mat("#a81f1d", "#70141b", { pattern: 3, freq: 8 }), hood: mat("#dd3526", "#9e1c20", { pattern: 3, freq: 6 }), trim: mat("#efe3c8", "#cbb98e"), dark: mat("#2d2a36", "#1e1b26"),
    iron: mat("#757b8c", "#4d5160", { gloss: 1 }), iron2: mat("#585d6c", "#3b3e4a", { gloss: 1 }), steel: mat("#b4bcca", "#838b9c", { gloss: 1 }), brass: mat("#e0a038", "#a3661f", { gloss: 1 }), brass2: mat("#b97a2a", "#7d4c1b", { gloss: 1 }),
    rib: mat("#5a5f70", "#30333d", { pattern: 1, freq: 17 }), bone: mat("#ded7c6", "#ada492"), lens: mat("#4fc4ff", "#d8f6ff", { emit: 1 }), coil: mat("#6fd6ff", "#e8fbff", { emit: 1, grain: 2 }), vent: mat("#ff8a2a", "#ffd66a", { emit: 1, grain: 2 }), hose: mat("#3b3743", "#25222c"),
  };
  const outer = node(null);
  const root = node(outer);
  outer.scale.setScalar(BIG * 0.92);
  const body = node(root, [0, 0.86, 0]);

  // Hip drum the four legs hang from
  put(body, cyl(0.3, 0.24, 0.2, 8), M.iron2, [0, -0.06, 0]);
  put(body, cog(0.34, 14, 0.08), M.brass2, [0, 0.06, 0], [Math.PI / 2, 0, 0]);
  put(body, ball(0.17, 0.13, 0.17), M.dark, [0, -0.2, 0]);
  const LEGS = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
  const legs = LEGS.map(([s, f]) => {
    const L = limb(body, [s * 0.25, -0.06, f * 0.17], 0.5, 0.78);
    put(L.top, ball(0.12), M.brass, [0, 0, 0]);
    put(L.top, cap(0.065, 0.34), M.rib, [0, -0.25, 0]);
    put(L.top, plate([[-0.085, 0], [0.085, 0], [0.12, -0.18], [0.07, -0.42], [-0.07, -0.42], [-0.12, -0.18]], 0.09), M.iron, [0, -0.05, 0.07]);
    put(L.top, box(0.05, 0.28, 0.04, 0.012), M.brass2, [0, -0.25, 0.135]);
    put(L.low, cyl(0.1, 0.1, 0.17, 16), M.brass, [0, 0, 0], [0, 0, Math.PI / 2]);
    put(L.low, cyl(0.055, 0.055, 0.2, 12), M.dark, [0, 0, 0], [0, 0, Math.PI / 2]);
    put(L.low, cone(0.06, 0.2), M.steel, [0, 0.12, 0.05], [0.35, 0, 0]);
    put(L.low, lathe([[0, 0], [0.085, -0.04], [0.11, -0.16], [0.075, -0.42], [0.05, -0.66], [0, -0.67]]), M.iron2);
    put(L.low, plate([[-0.06, 0], [0.06, 0], [0.085, -0.14], [0.03, -0.56], [-0.03, -0.56], [-0.085, -0.14]], 0.05), M.iron, [0, -0.06, 0.09]);
    put(L.low, tube([[0.06, 0.02, -0.09], [0.07, -0.2, -0.16], [0.03, -0.44, -0.07]], 0.02), M.hose);
    put(L.end, ball(0.07, 0.06, 0.07), M.brass2, [0, 0.02, 0]);
    for (const k of [-1, 0, 1]) put(L.end, horn([[0, 0.03, 0.02], [k * 0.09, 0.05, 0.13], [k * 0.14, -0.04, 0.23]], 0.055), M.steel);
    put(L.end, horn([[0, 0.03, 0], [0, 0.03, -0.1], [0, -0.04, -0.17]], 0.045), M.steel);
    return L;
  });

  // Robe: open at the sides for the legs
  const skirt = node(body, [0, 0.06, 0]);
  const rag = (w, h) => [[-w * 0.8, 0.06], [w * 0.8, 0.06], [w * 1.08, -h * 0.8], [w * 0.62, -h * 0.74], [w * 0.4, -h], [w * 0.05, -h * 0.82], [-w * 0.3, -h * 0.98], [-w * 0.62, -h * 0.76], [-w * 1.05, -h * 0.86]];
  const tabard = node(skirt, [0, 0, 0.27], [-0.16, 0, 0]);
  put(tabard, plate(rag(0.2, 0.66), 0.035), M.red);
  put(tabard, plate([[-0.075, 0.03], [0.075, 0.03], [0.075, -0.4], [0, -0.46], [-0.075, -0.4]], 0.02), M.trim, [0, 0, 0.035]);
  for (let i = 0; i < 4; i++) put(tabard, box(0.07, 0.07, 0.012, 0.003), M.dark, [i % 2 ? 0.036 : -0.036, -0.03 - i * 0.075, 0.052]);
  put(tabard, cog(0.06, 8, 0.02), M.brass, [0, -0.35, 0.05]);
  const tail = node(skirt, [0, 0, -0.27], [0.24, Math.PI, 0]);
  put(tail, plate(rag(0.36, 0.72), 0.035), M.red2);
  for (const s of [-1, 1]) put(skirt, plate(rag(0.16, 0.4), 0.03), M.red2, [s * 0.33, 0, 0], [0, s * Math.PI / 2, 0]);

  const spine = node(body, [0, 0.1, 0]);
  put(spine, cyl(0.24, 0.27, 0.2), M.rib, [0, 0.08, 0]);
  put(spine, box(0.56, 0.09, 0.44, 0.03), M.brass, [0, 0.02, 0]);
  const chest = node(spine, [0, 0.42, 0.05]);
  put(chest, box(0.72, 0.58, 0.5, 0.17), M.red, [0, 0, 0]);
  put(chest, box(0.4, 0.42, 0.12, 0.04), M.iron, [0, -0.06, 0.24]);
  put(chest, cog(0.15, 12, 0.05, 0.085), M.brass, [0, -0.03, 0.32]);
  put(chest, ball(0.08, 0.08, 0.04), M.lens, [0, -0.03, 0.3]);
  for (const s of [-1, 1]) {
    put(chest, tube([[s * 0.13, -0.22, 0.29], [s * 0.34, -0.3, 0.28], [s * 0.44, -0.08, 0.1], [s * 0.34, 0.1, -0.24]], 0.04), M.hose);
    put(chest, tube([[s * 0.08, -0.25, 0.29], [s * 0.24, -0.38, 0.28], [s * 0.38, -0.26, 0.1]], 0.026), M.brass2);
  }
  // Mantle with a pale checked hem
  put(chest, lathe([[0.14, 0.38], [0.36, 0.3], [0.56, 0.1], [0.63, -0.1], [0.58, -0.11], [0.4, 0.16], [0.14, 0.3]]), M.hood, [0, 0.02, -0.02], [0, 0, 0], [1, 1, 0.76]);
  put(chest, lathe([[0.575, -0.02], [0.645, -0.07], [0.655, -0.12], [0.6, -0.125]]), M.trim, [0, 0.005, -0.02], [0, 0, 0], [1, 1, 0.76]);

  // Reactor on the back, with the cog halo over it
  const pack = node(chest, [0, 0.14, -0.38]);
  put(pack, box(0.64, 0.6, 0.34, 0.07), M.iron2);
  put(pack, box(0.44, 0.46, 0.12, 0.03), M.iron, [0, 0, -0.18]);
  const grills = [-1, 0, 1].map((k) => put(pack, box(0.3, 0.055, 0.05, 0.012), M.vent, [0, k * 0.11, -0.235]));
  for (const s of [-1, 1]) {
    const st = node(pack, [s * 0.25, 0.34, -0.06], [-0.3, 0, s * -0.3]);
    put(st, cyl(0.075, 0.095, 0.42, 14), M.iron, [0, 0.1, 0]);
    put(st, cyl(0.1, 0.085, 0.09, 14), M.brass, [0, 0.32, 0]);
    put(st, cyl(0.065, 0.065, 0.02, 14), M.vent, [0, 0.37, 0]);
    put(st, ring(0.09, 0.02), M.brass2, [0, 0.06, 0], [Math.PI / 2, 0, 0]);
    put(pack, cyl(0.11, 0.11, 0.34, 16), M.brass, [s * 0.37, -0.06, -0.04]);
    for (const y of [-0.16, 0.04]) put(pack, ring(0.112, 0.016), M.iron, [s * 0.37, y, -0.04], [Math.PI / 2, 0, 0]);
  }
  const halo = node(pack, [0, 0.5, 0.06], [-0.12, 0, 0]);
  const wheel = put(halo, cog(0.5, 18, 0.06, 0.36), M.brass);
  put(halo, ring(0.375, 0.022), M.iron, [0, 0, 0]);
  for (let i = 0; i < 6; i++) put(halo, box(0.035, 0.38, 0.035, 0.01), M.iron, [Math.sin(i * 1.047 + 0.52) * 0.2, Math.cos(i * 1.047 + 0.52) * 0.2, 0], [0, 0, -i * 1.047 - 0.52]);

  // Head: deep hood, bone mask, one eye and a cluster of three
  const neck = node(chest, [0, 0.3, 0.2]);
  const head = node(neck, [0, 0.06, 0.08]);
  head.scale.setScalar(1.2);
  const cowl = node(head, [0, 0.06, -0.04], [-0.72, 0, 0]);
  cowl.scale.set(0.94, 1.14, 1.08);
  put(cowl, shell(0.27, 0.66), M.hood);
  put(cowl, ring(0.236, 0.03), M.trim, [0, -0.13, 0], [Math.PI / 2, 0, 0]);
  // A brass ridge over the crown breaks up the round shape
  for (let i = 0; i < 5; i++) { const a = 0.95 - i * 0.42; put(cowl, box(0.055, 0.05, 0.1, 0.012), i % 2 ? M.brass2 : M.brass, [0, Math.cos(a) * 0.275, Math.sin(a) * 0.275], [a, 0, 0]); }
  put(head, cone(0.15, 0.34, 18), M.hood, [0, 0.24, -0.24], [-1.0, 0, 0]);
  put(head, ball(0.18, 0.19, 0.16), M.dark, [0, 0.03, 0.01]);
  put(head, ball(0.13, 0.14, 0.1), M.bone, [0, 0.04, 0.12]);
  put(head, plate([[-0.09, 0.05], [0.09, 0.05], [0.075, -0.1], [0.03, -0.22], [-0.03, -0.22], [-0.075, -0.1]], 0.1), M.iron, [0, -0.08, 0.15], [-0.2, 0, 0]);
  for (let i = 0; i < 3; i++) put(head, box(0.1 - i * 0.022, 0.016, 0.03, 0.004), M.dark, [0, -0.08 - i * 0.04, 0.215 + i * 0.006]);
  put(head, cyl(0.07, 0.065, 0.1, 16), M.brass, [-0.07, 0.06, 0.2], [Math.PI / 2, 0, 0]);
  put(head, ball(0.053, 0.053, 0.035), M.lens, [-0.07, 0.06, 0.25]);
  for (const [x, y, r] of [[0.05, 0.095, 0.034], [0.108, 0.05, 0.03], [0.05, 0.02, 0.027]]) { put(head, cyl(r, r, 0.09, 12), M.iron, [x, y, 0.2], [Math.PI / 2, 0, 0]); put(head, ball(r * 0.78, r * 0.78, 0.02), M.lens, [x, y, 0.248]); }
  for (const s of [-1, 1]) for (const k of [0, 1]) put(head, tube([[s * (0.05 + k * 0.02), -0.16 + k * 0.04, 0.2], [s * (0.16 + k * 0.05), -0.28 + k * 0.05, 0.2], [s * (0.24 + k * 0.05), -0.26, 0.02]], 0.027), k ? M.brass2 : M.hose);

  // Cable arms: two over the shoulders, two at the ribs
  const TIPS = {
    rest: [[[-0.2, 0.32, -0.42], [-0.66, 0.82, -0.5], [-1.02, 0.8, -0.1], [-0.94, 0.42, 0.32]], [[0.2, 0.32, -0.42], [0.66, 0.92, -0.52], [1.08, 0.92, -0.16], [1.08, 0.52, 0.26]], [[-0.28, -0.02, -0.46], [-0.78, 0.2, -0.64], [-1.16, 0.02, -0.34], [-1.12, -0.34, 0.02]], [[0.28, -0.02, -0.46], [0.78, 0.16, -0.64], [1.16, -0.02, -0.36], [1.16, -0.38, 0.02]]],
    flare: [[[-0.2, 0.32, -0.42], [-0.5, 0.86, -0.56], [-0.98, 1.22, -0.44], [-1.2, 1.5, -0.1]], [[0.2, 0.32, -0.42], [0.5, 0.92, -0.56], [0.98, 1.28, -0.44], [1.22, 1.56, -0.1]], [[-0.28, -0.02, -0.46], [-0.82, 0.3, -0.64], [-1.3, 0.5, -0.4], [-1.58, 0.72, 0]], [[0.28, -0.02, -0.46], [0.82, 0.3, -0.64], [1.3, 0.5, -0.4], [1.58, 0.72, 0]]],
    aim: [[[-0.2, 0.32, -0.42], [-0.52, 0.86, -0.4], [-0.72, 0.86, 0.2], [-0.5, 0.56, 0.72]], [[0.2, 0.32, -0.42], [0.52, 0.94, -0.4], [0.76, 0.94, 0.2], [0.56, 0.62, 0.72]], [[-0.28, -0.02, -0.46], [-0.78, 0.2, -0.5], [-0.98, 0.1, 0.04], [-0.72, -0.08, 0.6]], [[0.28, -0.02, -0.46], [0.78, 0.2, -0.5], [0.98, 0.1, 0.04], [0.74, -0.08, 0.6]]],
    stream: [[[-0.2, 0.32, -0.42], [-0.5, 0.56, -0.86], [-0.62, 0.44, -1.3], [-0.5, 0.52, -1.72]], [[0.2, 0.32, -0.42], [0.5, 0.62, -0.86], [0.66, 0.56, -1.3], [0.56, 0.68, -1.72]], [[-0.28, -0.02, -0.46], [-0.62, 0.06, -0.86], [-0.78, -0.08, -1.24], [-0.7, 0, -1.6]], [[0.28, -0.02, -0.46], [0.62, 0.06, -0.86], [0.78, -0.08, -1.24], [0.7, 0, -1.6]]],
    droop: [[[-0.2, 0.32, -0.42], [-0.66, 0.44, -0.5], [-0.92, 0.02, -0.3], [-0.94, -0.5, -0.06]], [[0.2, 0.32, -0.42], [0.66, 0.48, -0.5], [0.96, 0.04, -0.3], [1.0, -0.5, -0.06]], [[-0.28, -0.02, -0.46], [-0.64, 0.0, -0.62], [-0.84, -0.3, -0.56], [-0.98, -0.66, -0.42]], [[0.28, -0.02, -0.46], [0.64, 0.0, -0.62], [0.84, -0.3, -0.56], [0.98, -0.66, -0.42]]],
  };
  const arms4 = [0, 1, 2, 3].map((i) => {
    const T = tendril(chest, 13, i < 2 ? 0.062 : 0.052, M.iron, M.rib);
    put(T.end, ball(0.075), M.brass);
    if (i === 0 || i === 3) for (let k = 0; k < 3; k++) { const g = node(T.end, [0, 0, 0], [0, k * 2.094, 0]); put(g, horn([[0, 0.02, 0.04], [0, 0.13, 0.13], [0, 0.3, 0.03]], 0.04), M.steel); }
    if (i === 1) { const g = node(T.end, [0, 0.16, 0], [0, 0.5, 0]); put(g, cog(0.19, 14, 0.03), M.steel); put(g, cyl(0.06, 0.06, 0.08, 12), M.brass, [0, 0, 0], [Math.PI / 2, 0, 0]); put(T.end, box(0.07, 0.16, 0.1, 0.02), M.iron2, [0, 0.06, 0]); }
    if (i === 2) { put(T.end, cyl(0.07, 0.06, 0.14, 12), M.iron2, [0, 0.08, 0]); put(T.end, cone(0.055, 0.22), M.coil, [0, 0.25, 0]); }
    return T;
  });

  // Bolter on the left shoulder
  const gun = node(chest, [0.62, 0.56, -0.12]);
  put(gun, cyl(0.1, 0.16, 0.34, 14), M.brass2, [-0.04, -0.2, 0]);
  put(gun, box(0.22, 0.25, 0.48, 0.05), M.iron2, [0, 0.07, 0.02]);
  put(gun, box(0.235, 0.09, 0.34, 0.02), M.red2, [0, 0.15, 0.0]);
  put(gun, box(0.15, 0.17, 0.34, 0.03), M.iron, [0, 0.06, 0.38]);
  for (const k of [-1, 1]) { put(gun, cyl(0.048, 0.048, 0.42, 12), M.dark, [k * 0.045, 0.06, 0.6], [Math.PI / 2, 0, 0]); put(gun, cyl(0.062, 0.062, 0.11, 12), M.steel, [k * 0.055, 0.06, 0.8], [Math.PI / 2, 0, 0]); }
  put(gun, cyl(0.15, 0.15, 0.13, 20), M.brass, [0.16, 0.02, 0.06], [0, 0, Math.PI / 2]);
  put(gun, cog(0.1, 10, 0.03), M.iron, [0.24, 0.02, 0.06], [0, Math.PI / 2, 0]);
  put(gun, ball(0.035), M.lens, [-0.06, 0.24, 0.16]);
  put(gun, box(0.07, 0.07, 0.2, 0.02), M.dark, [-0.06, 0.23, 0.05]);

  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.44, 0.06, 0.06], 0.38, 0.38);
    put(A.top, lathe([[0, 0.1], [0.14, 0.05], [0.16, -0.14], [0.19, -0.36], [0.16, -0.35], [0, -0.3]]), M.red2);
    put(A.low, cap(0.075, 0.22), s > 0 ? M.iron : M.rib, [0, -0.17, 0]);
    put(A.low, lathe([[0, -0.06], [0.11, -0.08], [0.125, -0.24], [0.1, -0.3], [0, -0.3]]), M.iron);
    put(A.low, ring(0.115, 0.022), M.brass, [0, -0.25, 0], [Math.PI / 2, 0, 0]);
    put(A.end, box(0.16, 0.15, 0.17, 0.04), M.dark);
    for (const k of [-1, 0, 1]) put(A.end, s > 0 ? horn([[k * 0.05, 0, 0.06], [k * 0.075, 0.02, 0.18], [k * 0.07, -0.08, 0.27]], 0.036) : box(0.045, 0.12, 0.09, 0.015), M.steel, s > 0 ? [0, 0, 0] : [k * 0.052, -0.01, 0.07]);
    return A;
  });
  // The axe: haft along Y, held at its origin. Half a cog for a blade, a coil under it.
  const axe = node(chest);
  put(axe, cyl(0.035, 0.035, 2.0, 10), M.dark, [0, 0.22, 0]);
  for (const y of [-0.7, -0.3, 0.36, 0.7]) put(axe, cyl(0.05, 0.05, 0.07, 12), M.brass, [0, y, 0]);
  put(axe, cone(0.05, 0.2), M.steel, [0, -0.86, 0], [Math.PI, 0, 0]);
  const top = node(axe, [0, 1.12, 0]);
  const arc = (r, list) => list.map((d) => [Math.cos((d * Math.PI) / 180) * r, Math.sin((d * Math.PI) / 180) * r]);
  put(top, plate([...arc(0.44, [-72, -50, -28, -6, 16, 38, 60, 76]), ...arc(0.15, [60, 0, -60])], 0.07, 0.012), M.iron, [0, 0, 0], [0, -Math.PI / 2, 0]);
  put(top, plate([...arc(0.53, [-74, -50, -28, -6, 16, 38, 60, 78]), ...arc(0.43, [76, 60, 38, 16, -6, -28, -50, -72])], 0.03, 0.008), M.steel, [0, 0, 0], [0, -Math.PI / 2, 0]);
  put(top, cog(0.2, 12, 0.11, 0.09), M.brass, [0, 0, 0], [0, Math.PI / 2, 0]);
  put(top, ball(0.085), M.lens);
  for (const [a, l] of [[2.6, 0.3], [3.3, 0.36], [4.0, 0.3]]) put(top, cone(0.05, l), M.steel, [0, Math.sin(a) * 0.3, Math.cos(a) * 0.3], [Math.PI / 2 - a, 0, 0]);
  put(top, cone(0.05, 0.34), M.brass, [0, 0.34, 0]);
  for (let i = 0; i < 4; i++) put(axe, ring(0.085, 0.022), i % 2 ? M.brass : M.coil, [0, 0.8 - i * 0.07, 0], [Math.PI / 2, 0, 0]);

  const FEET = [[-0.62, 0.52], [0.62, 0.52], [-0.66, -0.5], [0.66, -0.5]];
  // Position, then lean: the haft stands up when all three are 0
  const AXE = [-0.64, -0.16, 0.42, 0.06, -0.35, 0.1];
  const CLAW = [0.6, -0.3, 0.44];
  function pose(p) {
    root.position.set(0, p.lift ?? 0, p.back ?? 0);
    root.rotation.set(0, 0, p.roll ?? 0);
    body.position.set(p.hx ?? 0, 0.86 + (p.hy ?? 0), p.hz ?? 0);
    body.rotation.set(p.pitch ?? 0, p.twist ?? 0, p.tilt ?? 0);
    const inv = body.quaternion.clone().invert();
    legs.forEach((L, i) => {
      const f = p.feet?.[i] ?? [0, 0, 0];
      const v = body.position.clone().set(FEET[i][0] * (p.wide ?? 1) + (f[3] ?? 0), 0.05 + f[1], FEET[i][1] * (p.wide ?? 1) + f[0]).sub(body.position).applyQuaternion(inv);
      const [s, k] = LEGS[i];
      L.reach([v.x, v.y, v.z], [s * 0.8, 1.1, k * 0.7], [(f[2] ?? 0) - (p.pitch ?? 0), s * (k > 0 ? 0.7 : 2.4), 0]);
    });
    spine.rotation.set(p.bend ?? 0.34, p.turn ?? 0, p.sway ?? 0);
    neck.rotation.set((p.nod ?? 0) - 0.16 - (p.bend ?? 0.34) * 0.7, p.look ?? 0, p.cock ?? 0);
    tabard.rotation.x = -0.16 - (p.flap ?? 0);
    tail.rotation.x = 0.24 + (p.flap ?? 0);
    halo.rotation.z = p.spin ?? 0;
    grills.forEach((g) => g.scale.set(1, p.open ?? 1, p.open ?? 1));
    // [set, share] pairs: where the cable arms are, blended
    const w = p.arms ?? { rest: 1 };
    arms4.forEach((T, i) => T.place(TIPS.rest[i].map((_, j) => {
      const q = [0, 0, 0];
      for (const [name, k] of Object.entries(w)) TIPS[name][i][j].forEach((v, a) => (q[a] += v * k));
      const wob = (p.wob ?? 1) * j * 0.02;
      const ph = (p.ph ?? 0) + i * 0.27 - j * 0.12;
      return [q[0] + sin(ph) * wob, q[1] + cos(ph) * wob, q[2] + sin(ph + 0.3) * wob];
    })));
    gun.rotation.set((p.aim ?? 0.02) - (p.bend ?? 0.34) * 0.8, p.gunTurn ?? 0.3, 0);
    gun.position.z = -0.12 - (p.kick ?? 0);
    const a = p.axe ?? AXE;
    axe.position.set(a[0], a[1], a[2]);
    axe.rotation.set(a[3] - (p.bend ?? 0.34), a[4], a[5], "XYZ");
    arms[0].reach(at(axe, 0, 0, 0), [-1, -0.6, -0.5], [0, axe.rotation.y, 0]);
    arms[1].reach(p.both != null ? plus(at(axe, 0, p.both, 0), [0, 0, 0]) : (p.claw ?? CLAW), [1, -0.5, -0.5], [p.palm ?? -0.3, 0, 0]);
  }
  /** Two sets of cable positions, `k` of the way from a to b. */
  const blend = (a, b, k) => (a === b ? { [a]: 1 } : { [a]: 1 - k, [b]: k });
  const f4 = (a, b, c, d) => [a, b, c, d];

  return { root: outer, anims: {
    idle: [6, (t) => pose({ ph: t, hy: sin(t) * 0.018, bend: 0.34 + sin(t) * 0.025, look: sin(t) * 0.1, axe: plus(AXE, [0, sin(t) * -0.012]), claw: plus(CLAW, [0, sin(t) * 0.025]), spin: (t * Math.PI * 2) / 18 })],
    walk: [8, (t) => {
      const f = (o) => { const s = step(t + o, 0.27, 0.2); return [s.z, s.y, s.tip * 0.5]; };
      pose({ ph: t, feet: f4(f(0), f(0.5), f(0.56), f(0.06)), hy: -0.03 + Math.abs(sin(t)) * 0.05, hx: sin(t) * 0.03, pitch: 0.05, tilt: sin(t) * 0.05, bend: 0.4, turn: cos(t) * -0.1, flap: sin(t * 2) * 0.07 + 0.05, axe: plus(AXE, [0, 0.1, cos(t) * 0.07, 0.1, 0, 0.08]), claw: plus(CLAW, [0, 0.02, cos(t) * -0.1]), spin: (t * Math.PI * 2) / 18 });
    }],
    // Axe straight up, cable arms spread like an aerial, then the coil is levelled at the victim
    shock: [7, (t) => {
      const up = keys(t, [[0, 0.3], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]);
      const out = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 1], [1, 0.3]]);
      pose({ ph: t, wob: 1.6, hy: 0.1 * up - 0.1 * out, pitch: -0.1 * up + 0.1 * out, bend: 0.34 - 0.36 * up + 0.16 * out, turn: -0.25 * up + 0.35 * out, nod: -0.1 * up, flap: 0.1 * up, arms: out > 0 ? blend("flare", "aim", out) : blend("rest", "flare", up), feet: f4([0.1 * out, 0], [0.05 * out, 0], [-0.08 * out, 0], [-0.08 * out, 0]),
        axe: keys(t, [[0, AXE], [0.33, [-0.5, 0.42, 0.3, 0, -0.2, 0.06]], [0.5, [-0.48, 0.5, 0.26, -0.12, -0.2, 0.06]], [0.67, [-0.34, 0.06, 0.5, 1.5, 0.1, 0]], [0.84, [-0.34, 0.06, 0.52, 1.5, 0.1, 0]], [1, [-0.5, -0.06, 0.46, 0.8, -0.1, 0.05]]]),
        claw: keys(t, [[0, CLAW], [0.33, [0.7, 0.36, 0.3]], [0.5, [0.72, 0.42, 0.26]], [0.67, [0.56, -0.1, 0.56]], [1, CLAW]]), open: 1 + up * 0.5 });
    }],
    // Squats, braces, and the shoulder gun hammers
    shoot: [5, (t, i) => {
      const k = [0.5, 1, 1, 1, 0.5][i]; const r = [0, 0.02, 0.13, 0.06, 0.02][i];
      pose({ ph: t * 0.4, hy: -0.13 * k, wide: 1 + 0.07 * k, bend: 0.34 + 0.06 * k - r * 1.1, pitch: -r * 0.5, turn: -0.34 * k, look: 0.34 * k, nod: 0.06 * k, kick: r, aim: 0.05 - r * 0.7, gunTurn: 0.34 * k, arms: blend("rest", "aim", 0.35 * k), axe: plus(AXE, [-0.06 * k, 0.1 * k, -0.12 * k, 0, 0, 0.12 * k]), claw: [0.52, 0.02 + r * 0.5, 0.5] });
    }],
    // Coils up, then the whole frame shoots forward with the axe as its prow
    dash: [5, (t, i) => {
      const k = [-1, 0.6, 1, 1, 0.25][i]; const f = Math.max(0, k); const c = Math.max(0, -k);
      pose({ ph: t, hy: -0.26 * c - 0.14 * f, hz: -0.16 * c + 0.26 * f, pitch: -0.06 * c + 0.28 * f, bend: 0.5 * c + 0.56 * f + 0.1, nod: -0.24 * f, flap: 0.75 * f, wide: 1 + 0.06 * c - 0.06 * f, arms: f ? { rest: 1 - f, stream: f } : { rest: 0.6, droop: 0.4 }, feet: f4([0.12 * f, 0.16 * f, -0.3 * f], [-0.06 * f, 0.1 * f, -0.3 * f], [-0.42 * f, 0.08 * f, 0.7 * f], [-0.34 * f, 0.12 * f, 0.7 * f]),
        axe: c ? [-0.56, -0.02, 0.1, 0.9, 0.2, 0.1] : AXE.map((v, a) => lerp(v, [-0.24, -0.02, 0.44, 1.78, 0.14, 0][a], f)), both: f > 0.5 ? 0.42 : null, claw: [0.5, -0.24, 0.2], open: 1 + f * 0.6 });
    }],
    // Rears up on the hind legs, both hands on the axe, and brings it down
    pulse: [7, (t) => {
      const u = keys(t, [[0, 0.15], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]);
      const d = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 0.95], [1, 0.3]]);
      pose({ ph: t, hy: 0.22 * u - 0.3 * d, hz: -0.12 * u + 0.06 * d, pitch: -0.5 * u + 0.14 * d, bend: 0.34 - 0.5 * u + 0.5 * d, nod: 0.24 * u - 0.1 * d, flap: 0.2 * u, wide: 1 + 0.12 * d, arms: d > 0 ? blend("flare", "droop", d * 0.45) : blend("rest", "flare", u), feet: f4([0.02 * u, 0.5 * u, -0.7 * u, 0.1 * u], [0.08 * u, 0.62 * u, -0.7 * u, -0.1 * u], [0.08 * u, 0], [0.08 * u, 0]),
        axe: keys(t, [[0, AXE], [0.33, [-0.2, 0.62, 0.3, -0.5, 0, 0.0]], [0.5, [-0.16, 0.7, 0.2, -0.75, 0, 0]], [0.67, [-0.12, -0.1, 0.56, 2.2, 0, 0]], [0.84, [-0.12, -0.12, 0.56, 2.22, 0, 0]], [1, [-0.44, -0.14, 0.48, 0.9, -0.2, 0.05]]]), both: t < 0.05 || t > 0.95 ? null : -0.34, open: 1 + 0.6 * d });
    }],
    // Half dead: staggers, sinks with its arms hanging, vents blow open, rises taller than before and roars
    phase: [12, (t) => {
      const s = keys(t, [[0, 0], [0.1, 1], [0.24, 0], [1, 0]]);
      const low = keys(t, [[0, 0], [0.16, 0.1], [0.36, 1], [0.54, 1], [0.72, 0], [1, 0]]);
      const rage = keys(t, [[0, 0], [0.54, 0], [0.72, 0.9], [0.82, 1], [0.92, 0.94], [1, 0.8]]);
      const shake = t > 0.36 && t < 0.6 ? (Math.round(t * 11) % 2 ? 1 : -1) * 0.03 : rage > 0.5 ? (Math.round(t * 11) % 2 ? 1 : -1) * 0.015 : 0;
      pose({ ph: t * 2, wob: 1 + rage * 1.4, hx: shake, hy: -0.36 * low + 0.2 * rage, hz: -0.14 * s, pitch: -0.18 * s + 0.1 * low - 0.16 * rage, tilt: 0.12 * s, twist: 0.2 * s, bend: 0.34 - 0.4 * s + 0.44 * low - 0.44 * rage, nod: 0.34 * low - 0.34 * rage, cock: 0.25 * s + 0.2 * low, flap: 0.3 * rage, wide: 1 + 0.16 * low + 0.06 * rage,
        arms: rage > 0 ? { droop: 1 - rage, flare: rage } : blend("rest", "droop", Math.max(low, s * 0.4)), open: 1 - 0.5 * low + 1.7 * rage, spin: rage * 1.2,
        axe: keys(t, [[0, AXE], [0.1, [-0.8, 0.0, 0.26, 0.1, -0.35, 0.4]], [0.36, [-0.52, 0.02, 0.5, 0.0, -0.2, -0.06]], [0.54, [-0.52, 0.02, 0.5, 0.0, -0.2, -0.06]], [0.74, [-0.82, 0.5, 0.16, -0.16, -0.5, 0.42]], [1, [-0.8, 0.44, 0.2, -0.1, -0.5, 0.36]]]),
        claw: keys(t, [[0, CLAW], [0.1, [0.84, 0.1, 0.2]], [0.36, [0.3, 0.06, 0.52]], [0.54, [0.3, 0.06, 0.52]], [0.74, [0.96, 0.42, 0.2]], [1, [0.94, 0.36, 0.26]]]), palm: -0.3 - rage * 0.9, aim: 0.12 + low * 0.5 - rage * 0.3 });
    }],
    hit: [2, (t) => { const k = 1 - t; pose({ hz: -0.07 * k, pitch: -0.08 * k, bend: 0.34 - 0.26 * k, turn: 0.22 * k, nod: -0.2 * k, arms: blend("rest", "flare", 0.3 * k), axe: plus(AXE, [-0.06 * k, 0.05 * k, 0, 0, 0, 0.14 * k]), claw: plus(CLAW, [0.16 * k, 0.24 * k, -0.06]) }); }],
    // The legs give way one by one; what is left is a heap with a cog on it
    die: [7, (t) => {
      const r = keys(t, [[0, 0], [0.18, 1], [0.4, 0.2], [1, 0]]);
      const d = keys(t, [[0, 0], [0.2, 0.05], [0.66, 1], [0.8, 0.94], [1, 1]]);
      pose({ ph: t, wob: 1 - d, hy: 0.06 * r - 0.58 * d, hz: -0.1 * r + 0.1 * d, pitch: -0.28 * r + 0.16 * d, tilt: 0.1 * r - 0.3 * d, bend: 0.34 - 0.5 * r + 0.62 * d, nod: -0.3 * r + 0.55 * d, cock: 0.4 * d, wide: 1 + 0.36 * d, open: 1 - 0.9 * d, arms: d > 0.05 ? { flare: (1 - d) * 0.5, rest: (1 - d) * 0.5, droop: d } : blend("rest", "flare", r), feet: f4([0.1 * d, 0], [0.04 * d, 0], [-0.1 * d, 0], [-0.02 * d, 0]),
        axe: keys(t, [[0, AXE], [0.2, [-0.84, 0.2, 0.2, -0.1, -0.35, 0.5]], [0.66, [-0.72, 0.2, 0.5, 1.5, -0.7, 0.0]], [1, [-0.72, 0.16, 0.52, 1.62, -0.8, 0.0]]]), claw: keys(t, [[0, CLAW], [0.2, [0.9, 0.3, 0.2]], [0.66, [0.6, 0.0, 0.6]], [1, [0.62, 0.02, 0.6]]]), aim: 0.12 + 0.6 * d });
    }],
  } };
}

// --------------------------------------------------------------- overlord

/** Necron boss: a crowned king of living metal. A fan of plates behind his head, a cloak of metal scales, a two-pronged glaive round a burning rod. */
export function overlord() {
  const M = {
    metal: mat("#a9b3b4", "#707c83", { gloss: 1 }), metal2: mat("#7f8a91", "#525d65", { gloss: 1 }), light: mat("#d2dad7", "#98a5a8", { gloss: 1 }), dark: mat("#2a3038", "#1b2027"), rib: mat("#56616a", "#30383f", { pattern: 1, freq: 17 }),
    gold: mat("#d8a840", "#94692a", { gloss: 1 }), gold2: mat("#b3842f", "#744f1f", { gloss: 1 }), jade: mat("#1f6b5c", "#134a44", { gloss: 1 }), jade2: mat("#2b8571", "#1a5d54", { gloss: 1 }), glow: mat("#4dff66", "#9dffa0", { emit: 1, grain: 3 }), rod: mat("#3dff7a", "#b4ffc2", { emit: 1, grain: 2 }),
  };
  const outer = node(null);
  outer.scale.setScalar(BIG * 0.93);
  const { root, hips, legs, spine, stand } = biped({ hip: 1.0, a: 0.46, b: 0.47, w: 0.19, sole: 0.09, splay: 0.3 });
  outer.add(root);

  put(hips, box(0.46, 0.16, 0.28, 0.06), M.metal2, [0, 0.02, 0]);
  put(hips, box(0.52, 0.08, 0.34, 0.02), M.gold, [0, 0.1, 0]);
  put(hips, cyl(0.09, 0.09, 0.07, 8), M.gold, [0, 0.08, 0.18], [Math.PI / 2, 0, 0]);
  put(hips, ball(0.05, 0.05, 0.03), M.glow, [0, 0.08, 0.215]);
  // Kilt of hanging plates
  const kilt = node(hips, [0, 0.04, 0.18], [-0.14, 0, 0]);
  put(kilt, plate([[-0.13, 0.02], [0.13, 0.02], [0.15, -0.5], [0, -0.66], [-0.15, -0.5]], 0.04), M.jade);
  put(kilt, plate([[-0.155, 0.02], [-0.115, 0.02], [-0.125, -0.49], [0, -0.63], [0.125, -0.49], [0.115, 0.02], [0.155, 0.02], [0.175, -0.51], [0, -0.69], [-0.175, -0.51]], 0.05, 0.006), M.gold);
  for (let i = 0; i < 3; i++) put(kilt, box(0.13 - i * 0.03, 0.026, 0.02, 0.004), M.glow, [0, -0.12 - i * 0.1, 0.03]);
  put(kilt, box(0.022, 0.34, 0.02, 0.004), M.glow, [0, -0.24, 0.03]);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) put(hips, plate([[-0.1, 0.04], [0.1, 0.04], [0.11, -0.26 - i * 0.08], [0, -0.35 - i * 0.08], [-0.11, -0.26 - i * 0.08]], 0.035), i ? M.metal2 : M.metal, [s * (0.27 - i * 0.03), 0.04, 0.06 - i * 0.16], [0, s * (1.15 + i * 0.5), s * 0.12]);
  for (const L of legs) {
    put(L.top, cyl(0.055, 0.055, 0.42, 10), M.dark, [0, -0.23, -0.02]);
    put(L.top, plate([[-0.09, 0], [0.09, 0], [0.11, -0.16], [0.065, -0.37], [-0.065, -0.37], [-0.11, -0.16]], 0.11), M.metal, [0, -0.03, 0.05]);
    put(L.top, box(0.03, 0.24, 0.03, 0.008), M.gold, [0, -0.2, 0.125]);
    put(L.low, cyl(0.1, 0.1, 0.13, 8), M.gold, [0, 0, 0.02], [0, 0, Math.PI / 2]);
    put(L.low, ball(0.08, 0.11, 0.07), M.light, [0, 0.02, 0.09]);
    put(L.low, cyl(0.048, 0.04, 0.42, 10), M.dark, [0, -0.22, -0.03]);
    put(L.low, plate([[-0.075, 0], [0.075, 0], [0.105, -0.16], [0.075, -0.38], [-0.075, -0.38], [-0.105, -0.16]], 0.1), M.metal, [0, -0.05, 0.05]);
    put(L.low, plate([[-0.03, 0], [0.03, 0], [0.02, -0.24], [-0.02, -0.24]], 0.03), M.glow, [0, -0.12, 0.115]);
    put(L.low, box(0.2, 0.05, 0.19, 0.015), M.gold, [0, -0.4, 0.02]);
    put(L.end, box(0.17, 0.1, 0.2, 0.03), M.metal2, [0, -0.02, -0.02]);
    for (const k of [-1, 0, 1]) put(L.end, plate([[-0.035, 0], [0.035, 0], [0.02, 0.2], [0, 0.23], [-0.02, 0.2]], 0.06, 0.01).rotateX(Math.PI / 2), M.light, [k * 0.06, -0.045, 0.06], [0, k * 0.22, 0]);
  }
  for (let i = 0; i < 4; i++) put(spine, cyl(0.1, 0.085, 0.06, 10), i % 2 ? M.metal2 : M.gold2, [0, 0.13 + i * 0.066, -0.01]);
  const chest = node(spine, [0, 0.58, 0]);
  put(chest, ball(0.25, 0.25, 0.18), M.dark, [0, -0.03, 0]);
  const core = put(chest, ball(0.105, 0.115, 0.07), M.glow, [0, -0.06, 0.18]);
  put(chest, ring(0.13, 0.026), M.gold, [0, -0.06, 0.2]);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(chest, tube([[s * 0.1, -0.02 - i * 0.075, 0.23], [s * (0.3 - i * 0.035), -0.02 - i * 0.09, 0.15], [s * (0.31 - i * 0.035), 0.03 - i * 0.085, -0.1]], 0.034), i % 2 ? M.metal2 : M.metal);
  put(chest, plate([[-0.42, 0.2], [0.42, 0.2], [0.38, 0.02], [0.16, -0.01], [0.1, 0.07], [-0.1, 0.07], [-0.16, -0.01], [-0.38, 0.02]], 0.13), M.metal, [0, 0.06, 0.17], [-0.16, 0, 0]);
  put(chest, plate([[-0.43, 0.25], [0.43, 0.25], [0.42, 0.2], [0.12, 0.17], [0, 0.1], [-0.12, 0.17], [-0.42, 0.2]], 0.15, 0.008), M.gold, [0, 0.05, 0.17], [-0.16, 0, 0]);
  put(chest, box(0.84, 0.18, 0.34, 0.07), M.metal2, [0, 0.19, -0.02]);
  put(chest, box(0.54, 0.5, 0.16, 0.05), M.rib, [0, 0.0, -0.22]);

  // Shoulders: three stepped plates, each with a gold lip
  const pads = [-1, 1].map((s) => {
    const p = node(chest, [s * 0.5, 0.22, -0.02], [0, 0, s * -0.3]);
    for (let i = 0; i < 3; i++) {
      put(p, shell(0.27 - i * 0.035, 0.52), i % 2 ? M.jade : M.metal, [s * (i * 0.1 - 0.02), 0.03 - i * 0.07, 0], [0, 0, 0], [1, 0.82, 1.12]);
      put(p, ring(0.268 - i * 0.035, 0.022), M.gold, [s * (i * 0.1 - 0.02), 0.015 - i * 0.07, 0], [Math.PI / 2, 0, 0], [1, 1.12, 1]);
    }
    put(p, plate([[0, 0], [s * 0.1, 0.06], [s * 0.26, 0.34], [s * 0.08, 0.2], [0, 0.14]], 0.06), M.light, [s * 0.02, 0.2, 0]);
    return p;
  });
  // The fan: seven blades standing behind the head
  const fan = [-3, -2, -1, 0, 1, 2, 3].map((k) => {
    const g = node(chest, [k * 0.055, 0.2, -0.27]);
    const l = 0.86 - Math.abs(k) * 0.1;
    put(g, plate([[-0.055, 0], [0.055, 0], [0.1, l * 0.62], [0, l], [-0.1, l * 0.62]], 0.045), k % 2 ? M.jade2 : M.metal);
    put(g, plate([[-0.02, l * 0.4], [0.02, l * 0.4], [0.032, l * 0.62], [0, l * 0.84], [-0.032, l * 0.62]], 0.065, 0.004), k % 2 ? M.gold : M.glow);
    return [g, k];
  });
  // Cloak: three rows wide, seven scales long
  const cape = [-1, 0, 1].map((c) => {
    const g = []; let prev = node(chest, [c * 0.25, 0.14, -0.33 + Math.abs(c) * 0.03], [0, c * -0.18, 0]);
    for (let i = 0; i < 7; i++) {
      const w = 0.16 + i * 0.012;
      put(prev, plate([[-w, 0.03], [w, 0.03], [w * 1.04, -0.15], [w * 0.5, -0.23], [0, -0.27], [-w * 0.5, -0.23], [-w * 1.04, -0.15]], 0.03, 0.01), (i + c) % 2 ? M.jade : M.jade2, [0, 0, (i % 2) * -0.022]);
      put(prev, plate([[-w * 1.04, -0.14], [-w * 0.5, -0.22], [0, -0.26], [w * 0.5, -0.22], [w * 1.04, -0.14], [w * 1.04, -0.175], [w * 0.5, -0.255], [0, -0.3], [-w * 0.5, -0.255], [-w * 1.04, -0.175]], 0.04, 0.005), i === 6 ? M.glow : M.gold2, [0, 0, (i % 2) * -0.022]);
      if (!c && i && i < 6) put(prev, box(0.04, 0.1, 0.02, 0.005), M.glow, [0, -0.09, -0.045]);
      g.push(prev);
      prev = node(prev, [0, -0.2, 0]);
    }
    return g;
  });

  // Head: long skull under a striped royal headdress
  const head = node(chest, [0, 0.47, 0.11]);
  put(chest, cyl(0.07, 0.09, 0.22, 10), M.dark, [0, 0.33, 0.03]);
  head.scale.setScalar(1.2);
  put(head, ball(0.15, 0.17, 0.17), M.light, [0, 0.05, 0]);
  put(head, box(0.24, 0.055, 0.11, 0.02), M.light, [0, 0.075, 0.13], [0.22, 0, 0]);
  put(head, box(0.21, 0.065, 0.05, 0.015), M.dark, [0, 0.022, 0.145]);
  for (const s of [-1, 1]) { put(head, ball(0.04, 0.028, 0.025), M.glow, [s * 0.06, 0.022, 0.172], [0, 0, s * 0.3]); put(head, box(0.05, 0.14, 0.09, 0.02), M.metal, [s * 0.09, -0.06, 0.1], [0, 0, s * 0.2]); }
  put(head, box(0.12, 0.16, 0.09, 0.03), M.light, [0, -0.08, 0.125]);
  for (let i = -1; i <= 1; i++) put(head, box(0.012, 0.06, 0.015, 0.003), M.dark, [i * 0.03, -0.085, 0.172]);
  put(head, plate([[-0.03, 0], [0.03, 0], [0.02, -0.15], [-0.02, -0.15]], 0.05), M.gold, [0, -0.15, 0.14]);
  put(head, shell(0.215, 0.5), M.jade, [0, 0.05, -0.03], [-0.16, 0, 0], [1.02, 1.05, 1.06]);
  for (let i = -2; i <= 2; i++) put(head, box(0.032, 0.03, 0.34, 0.01), M.gold, [i * 0.078, 0.255 - Math.abs(i) * 0.034, -0.02], [-0.12, 0, i * -0.35]);
  put(head, box(0.4, 0.055, 0.08, 0.015), M.gold, [0, 0.1, 0.165], [0.1, 0, 0]);
  put(head, plate([[-0.05, 0], [0.05, 0], [0.085, 0.14], [0.03, 0.12], [0, 0.29], [-0.03, 0.12], [-0.085, 0.14]], 0.045), M.gold, [0, 0.12, 0.18], [-0.22, 0, 0]);
  put(head, ball(0.028), M.glow, [0, 0.17, 0.2]);
  for (const s of [-1, 1]) { put(head, plate([[0, 0.1], [s * 0.1, 0.04], [s * 0.15, -0.26], [s * 0.04, -0.3], [0, -0.12]], 0.1), M.jade2, [s * 0.155, 0.04, 0.02]); for (let i = 0; i < 3; i++) put(head, box(0.11, 0.022, 0.115, 0.005), M.gold, [s * (0.215 + i * 0.012), -0.03 - i * 0.08, 0.02], [0, 0, s * -0.1]); }

  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.46, 0.14, 0], 0.37, 0.37);
    put(A.top, cyl(0.05, 0.045, 0.34, 10), M.dark, [0, -0.19, 0]);
    put(A.top, box(0.13, 0.2, 0.13, 0.04), M.metal, [0, -0.2, 0.01]);
    put(A.low, cyl(0.075, 0.075, 0.12, 8), M.gold, [0, 0, 0], [0, 0, Math.PI / 2]);
    put(A.low, cyl(0.042, 0.038, 0.3, 10), M.dark, [0, -0.16, 0]);
    put(A.low, lathe([[0, -0.05], [0.08, -0.06], [0.1, -0.12], [0.085, -0.29], [0, -0.3]]), M.metal);
    put(A.low, box(0.028, 0.16, 0.19, 0.006), M.glow, [0, -0.18, 0.0]);
    put(A.low, ring(0.09, 0.02), M.gold, [0, -0.29, 0], [Math.PI / 2, 0, 0]);
    put(A.end, box(0.13, 0.11, 0.13, 0.035), M.metal2);
    if (s < 0) for (const k of [-1, 0, 1]) put(A.end, box(0.034, 0.045, 0.11, 0.012), M.light, [k * 0.042, -0.02, 0.075], [0.4, 0, 0]);
    // The free hand has claws
    else for (const k of [-1.3, -0.45, 0.45, 1.3]) put(A.end, horn([[k * 0.04, 0, 0.04], [k * 0.062, 0.03, 0.15], [k * 0.05, -0.04, 0.26]], 0.03), M.light);
    return A;
  });
  // Floats over the free hand
  const orb = node(chest);
  put(orb, ball(0.115), M.rod);
  const hoops = [0, 1].map((i) => put(orb, ring(0.19, 0.022), M.gold, [0, 0, 0], [i ? 1.2 : 0.3, 0, i * 0.8]));

  // Glaive: haft along Y, held at its origin. Two blades with the rod between them.
  const staff = node(chest);
  put(staff, cyl(0.036, 0.036, 1.9, 10), M.dark, [0, 0.0, 0]);
  for (const y of [-0.76, -0.38, 0.34, 0.62]) put(staff, cyl(0.055, 0.055, 0.09, 8), M.gold, [0, y, 0]);
  put(staff, plate([[-0.05, 0], [0.05, 0], [0.085, -0.12], [0, -0.38], [-0.085, -0.12]], 0.05), M.metal, [0, -0.86, 0], [0, Math.PI / 2, 0]);
  const tip = node(staff, [0, 0.92, 0], [0, -Math.PI / 2, 0]);
  put(tip, box(0.2, 0.12, 0.13, 0.03), M.gold, [0, 0, 0]);
  put(tip, cyl(0.05, 0.05, 0.6, 10), M.rod, [0, 0.34, 0]);
  for (const y of [0.14, 0.3, 0.46]) put(tip, ring(0.066, 0.02), M.metal, [0, y, 0], [Math.PI / 2, 0, 0]);
  put(tip, plate([[0.05, 0.0], [0.24, 0.02], [0.37, 0.22], [0.36, 0.5], [0.16, 0.96], [0.21, 0.56], [0.17, 0.26], [0.08, 0.12]], 0.05), M.light);
  put(tip, plate([[0.37, 0.14], [0.42, 0.3], [0.4, 0.54], [0.16, 0.99], [0.335, 0.5], [0.345, 0.26]], 0.025, 0.006), M.glow);
  put(tip, plate([[-0.05, 0.0], [-0.2, 0.04], [-0.28, 0.2], [-0.25, 0.42], [-0.11, 0.66], [-0.15, 0.4], [-0.15, 0.22], [-0.08, 0.12]], 0.05), M.light);
  put(tip, plate([[0.06, 0.02], [0.3, -0.06], [0.42, -0.24], [0.22, -0.13], [0.06, -0.1]], 0.04), M.metal2);

  const STAFF = [-0.66, -0.2, 0.3, 0.04, -0.3, 0.08];
  const HAND = [0.56, -0.24, 0.36];
  function pose(p) {
    const bend = p.bend ?? 0.08;
    stand({ bend, fl: [-0.23, 0, 0.14], fr: [0.25, 0, -0.12], ...p });
    head.rotation.set((p.nod ?? 0) - bend * 0.7, p.look ?? 0, p.cock ?? 0);
    kilt.rotation.x = -0.14 - (p.flap ?? 0);
    pads.forEach((k, i) => k.rotation.set(0, 0, (i ? -1 : 1) * (0.3 - (p.shrug ?? 0))));
    fan.forEach(([g, k]) => g.rotation.set(-0.16 - (p.fan ?? 0) * 0.12, 0, k * -(0.2 + (p.fan ?? 0) * 0.12)));
    const c = p.cape ?? 0;
    cape.forEach((list, j) => list.forEach((g, i) => g.rotation.set((i ? 0 : -bend * 0.9) + 0.05 + c * (i ? 0.075 : 0.3) + sin((p.ph ?? 0) - i * 0.11 + j * 0.1) * 0.035 * (i ? 1 : 0.4), i ? 0 : (j - 1) * -0.18, (i ? 0.02 : 0.1) * (j - 1) * (1 + (p.spread ?? 0) * 2.4))));
    core.scale.setScalar(p.heart ?? 1);
    const a = p.staff ?? STAFF;
    staff.position.set(a[0], a[1], a[2]);
    staff.rotation.set(a[3] - bend, a[4], a[5]);
    arms[0].reach(at(staff, 0, 0, 0), [-1, -0.6, -0.5], [0, a[4], 0]);
    const h = p.both != null ? at(staff, 0, p.both, 0) : (p.hand ?? HAND);
    arms[1].reach(h, [1, -0.7, -0.5], [p.palm ?? -0.2, p.both != null ? a[4] : 0, 0]);
    const o = p.orb ?? 0.62;
    orb.visible = o > 0.02;
    orb.scale.setScalar(Math.max(o, 0.01));
    orb.position.set(h[0], h[1] + 0.2 + o * 0.12 + sin(p.ph ?? 0) * 0.015, h[2] + 0.12);
    hoops.forEach((r, i) => (r.rotation.y = (p.ph ?? 0) * Math.PI * (i ? 1 : -1)));
  }
  const to = (b, k) => STAFF.map((v, i) => lerp(v, b[i], k));
  const LEVEL = [-0.3, -0.02, 0.24, 1.52, 0.0, 0];

  return { root: outer, anims: {
    // Nearly still: only the cloak, the orb and a slow turn of the head
    idle: [6, (t) => pose({ ph: t, look: -0.05 + sin(t) * 0.12, staff: plus(STAFF, [0, sin(t) * 0.01]), hand: plus(HAND, [0, sin(t) * 0.02]), palm: -1.3, heart: 1 + sin(t) * 0.08 })],
    walk: [8, (t) => {
      const [l, r] = [step(t, 0.3, 0.14), step(t + 0.5, 0.3, 0.14)];
      pose({ ph: t, hy: -0.04 + Math.abs(sin(t)) * 0.03, hipTurn: cos(t) * 0.14, fl: [-0.2, l.y, l.z, l.tip], fr: [0.2, r.y, r.z, r.tip], bend: 0.14, turn: cos(t) * -0.1, cape: 0.4, flap: sin(t * 2) * 0.1 + 0.08, staff: plus(STAFF, [0, 0.08, cos(t) * 0.06, 0.06]), hand: plus(HAND, [0, 0.02, cos(t) * -0.06]), palm: -1.3 });
    }],
    // Levels the glaive like a rifle; the rod spits
    shoot: [5, (t, i) => {
      const k = [0.6, 1, 1, 1, 0.5][i]; const r = [0, 0, 0.14, 0.06, 0][i];
      pose({ ph: t, hy: -0.1 * k, hz: -r * 0.5, bend: 0.1 - r, turn: 0.12 * k, look: -0.12 * k, fl: [-0.26, 0, 0.14 + 0.18 * k], fr: [0.28, 0, -0.12 - 0.16 * k], staff: plus(to(LEVEL, k), [0, 0.02 * r, -r, -r * 0.5]), both: 0.36, orb: 0, cape: 0.2 + r * 2, heart: 1 + r * 3 });
    }],
    // Lifts the glaive in both hands, then drives its foot into the ground
    pulse: [7, (t) => {
      const u = keys(t, [[0, 0.2], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]);
      const d = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 1], [1, 0.3]]);
      pose({ ph: t, lift: 0.1 * u, hy: 0.02 * u - 0.22 * d, bend: 0.08 - 0.22 * u + 0.26 * d, nod: -0.24 * u + 0.1 * d, shrug: 0.14 * u, fan: u * 0.6 + d * 1.6, cape: 0.2 * u + 0.8 * d, spread: u * 0.3 + d * 0.35, flap: 0.16 * d, fl: [-0.26 - 0.1 * d, 0, 0.16], fr: [0.28 + 0.1 * d, 0, -0.1],
        staff: keys(t, [[0, STAFF], [0.33, [-0.05, 0.42, 0.34, 0.0, 0, 0]], [0.5, [-0.05, 0.5, 0.32, -0.08, 0, 0]], [0.67, [-0.05, -0.02, 0.48, 0.14, 0, 0]], [0.84, [-0.05, -0.04, 0.48, 0.14, 0, 0]], [1, [-0.5, -0.14, 0.36, 0.06, -0.2, 0.06]]]), both: t < 0.05 || t > 0.95 ? null : -0.24, orb: t > 0.95 ? 0.3 : 0, heart: 1 + d * 0.6 });
    }],
    // Draws the clawed hand back, then thrusts it out; the glaive stays behind him
    shock: [7, (t) => {
      const b = keys(t, [[0, 0.2], [0.33, 1], [0.5, 1], [0.67, 0], [1, 0]]);
      const f = keys(t, [[0, 0], [0.5, 0], [0.67, 1], [0.84, 0.96], [1, 0.2]]);
      pose({ ph: t, hy: -0.05 * b - 0.12 * f, hz: -0.08 * b + 0.1 * f, bend: 0.08 - 0.1 * b + 0.18 * f, turn: 0.55 * b - 0.6 * f, look: -0.5 * b + 0.55 * f, shrug: 0.1 * f, cape: 0.2 + f * 0.9, fan: f * 0.8, fl: [-0.26, 0, 0.06 - 0.1 * f], fr: [0.27, 0, -0.1 + 0.34 * f], staff: plus(STAFF, [-0.08 * f, 0.1 * f, -0.3 * f, -0.2 * f, 0, 0.25 * f]),
        hand: keys(t, [[0, HAND], [0.33, [0.62, 0.2, -0.02]], [0.5, [0.64, 0.24, -0.06]], [0.67, [0.34, 0.14, 0.78]], [0.84, [0.34, 0.12, 0.76]], [1, [0.5, -0.1, 0.5]]]), palm: -0.2 - 1.0 * b - 0.3 * f, orb: 0.62 + 0.4 * b - 0.62 * f, heart: 1 + b * 0.5 });
    }],
    // Palm up, orb burning: his constructs rise at the gesture
    servo: [7, (t) => {
      const u = keys(t, [[0, 0], [0.5, 1], [0.84, 1], [1, 0.5]]);
      pose({ ph: t * 2, hy: 0.02 * u, bend: 0.08 - 0.18 * u, nod: -0.16 * u, look: 0.25 * u, turn: -0.12 * u, shrug: 0.14 * u, fan: u * 1.1, spread: u * 0.6, cape: 0.15 * u, staff: plus(STAFF, [-0.06 * u, 0.02 * u, 0, 0, 0, 0.1 * u]), hand: keys(t, [[0, HAND], [0.17, [0.5, -0.36, 0.4]], [0.5, [0.9, 0.26, 0.16]], [0.84, [0.9, 0.3, 0.14]], [1, [0.74, 0.0, 0.3]]]), palm: -1.5, orb: 0.62 + 0.9 * u, heart: 1 + u * 0.5 });
    }],
    // Falls to one knee and goes dark; then the metal knits, he rises off the ground with cloak and fan spread
    phase: [12, (t) => {
      const s = keys(t, [[0, 0], [0.1, 1], [0.24, 0.1], [1, 0]]);
      const k = keys(t, [[0, 0], [0.14, 0.1], [0.34, 1], [0.54, 1], [0.72, 0], [1, 0]]);
      const g = keys(t, [[0, 0], [0.54, 0], [0.74, 0.85], [0.84, 1], [1, 0.9]]);
      const j = t > 0.4 && t < 0.62 ? (Math.round(t * 11) % 2 ? 1 : -1) * 0.02 : 0;
      pose({ ph: t * 2, lift: 0.3 * g, hx: j, hy: -0.42 * k - 0.03 * g, hz: -0.1 * s, bend: 0.08 - 0.3 * s + 0.44 * k - 0.24 * g, turn: 0.3 * s, nod: -0.2 * s + 0.45 * k - 0.3 * g, cock: 0.3 * s, shrug: -0.1 * k + 0.2 * g, fan: -0.5 * k + 2.2 * g, spread: 2.2 * g, cape: 0.15 * s + 0.55 * g, flap: -0.1 * k + 0.1 * g,
        fl: [-0.24, 0, 0.14 + 0.2 * k - 0.1 * g, 0.35 * g], fr: [0.25, 0.05 * k, -0.12 - 0.34 * k + 0.1 * g, 0.9 * k + 0.5 * g],
        staff: keys(t, [[0, STAFF], [0.1, [-0.8, -0.06, 0.16, 0.0, -0.3, 0.36]], [0.34, [-0.34, 0.16, 0.48, 0.06, -0.1, -0.05]], [0.54, [-0.34, 0.16, 0.48, 0.06, -0.1, -0.05]], [0.74, [-0.84, 0.3, 0.1, -0.05, -0.4, 0.4]], [1, [-0.84, 0.26, 0.14, -0.05, -0.4, 0.36]]]),
        hand: keys(t, [[0, HAND], [0.1, [0.8, 0.0, 0.2]], [0.34, [0.16, -0.06, 0.34]], [0.54, [0.16, -0.06, 0.34]], [0.74, [0.88, 0.26, 0.2]], [1, [0.86, 0.2, 0.24]]]), palm: -0.2 - 1.2 * g, orb: 0.62 - 0.62 * Math.max(k, s) + 0.9 * g - (g > 0 ? 0 : 0), heart: 1 - 0.75 * k + 0.9 * g });
    }],
    hit: [2, (t) => { const k = 1 - t; pose({ bend: 0.08 - 0.2 * k, turn: 0.3 * k, hz: -0.06 * k, cock: 0.2 * k, shrug: 0.1 * k, cape: 0.2 * k, staff: plus(STAFF, [-0.05 * k, 0.03 * k, 0, 0, 0, 0.14 * k]), hand: plus(HAND, [0.14 * k, 0.2 * k, 0]), orb: 0.62 * t }); }],
    // To his knees, then over backward onto the cloak; the core goes out last
    die: [7, (t) => {
      const k = keys(t, [[0, 0], [0.34, 1], [0.6, 0.7], [1, 0.2]]);
      const f = keys(t, [[0, 0], [0.3, 0], [0.72, 1], [0.84, 0.93], [1, 1]]);
      pose({ ph: t, hy: -0.4 * k, fall: -1.42 * f, lift: 0.34 * f, back: 0.5 * f, bend: -0.1 * k + 0.1 * f, nod: -0.3 * k + 0.2 * f, cock: 0.5 * f, look: 0.4 * f, fan: 0.6 * f, spread: f, cape: -0.1 * f, fl: [-0.28, 0.1 * f, 0.1 + 0.24 * f], fr: [0.34, 0.02, -0.26 * k + 0.1 * f, 0.7 * k * (1 - f)], staff: keys(t, [[0, STAFF], [0.3, [-0.8, -0.02, 0.2, -0.1, -0.35, 0.5]], [0.72, [-0.86, 0.06, 0.1, 0.1, -0.5, 0.8]], [1, [-0.88, 0.04, 0.04, 0.06, -0.5, 0.86]]]), hand: keys(t, [[0, HAND], [0.3, [0.3, 0.04, 0.4]], [0.72, [0.86, 0.2, 0.1]], [1, [0.9, 0.16, 0.02]]]), orb: 0.62 * (1 - f) * (1 - k), heart: 1 - 0.8 * t });
    }],
  } };
}

// ----------------------------------------------------------------- vendor

/** The mechanic at the gunship: short, round, big amber goggles, a wrench as long as his arm, a lamp on a stalk. */
export function vendor() {
  const mat = paint;
  const M = {
    red: mat("#d8442c", "#a62b22", { pattern: 3, freq: 8 }), red2: mat("#b9341f", "#87231b", { pattern: 3, freq: 9 }), leather: mat("#8a5a34", "#63401f"), strap: mat("#5b3a22", "#402815"), dark: mat("#2f2c38", "#201d28"), iron: mat("#7f8799", "#565c6c", { gloss: 1 }), steel: mat("#bcc4d2", "#8a92a3", { gloss: 1 }),
    rib: mat("#5d6272", "#353843", { pattern: 1, freq: 17 }), brass: mat("#e8ab40", "#ad7026", { gloss: 1 }), cream: mat("#efe2c4", "#cbb893"), amber: mat("#ffc23a", "#fff0b0", { emit: 1 }), lamp: mat("#fff2b8", "#ffffff", { emit: 1 }), spark: mat("#9fe8ff", "#ffffff", { emit: 1 }), haz: mat("#f2b62a", "#d6951c", { pattern: 6, freq: 7 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.5, a: 0.22, b: 0.23, w: 0.16, sole: 0.1, splay: 0.35 });
  put(hips, ball(0.31, 0.24, 0.27), M.red2);
  put(hips, lathe([[0.27, 0.08], [0.33, -0.06], [0.37, -0.28], [0.34, -0.3], [0.28, -0.04]]), M.red2, [0, 0.02, -0.01], [0, 0, 0], [1, 1, 0.9]);
  put(hips, plate([[-0.18, 0.14], [0.18, 0.14], [0.21, -0.26], [0.12, -0.33], [-0.12, -0.33], [-0.21, -0.26]], 0.035), M.leather, [0, 0.04, 0.29], [-0.1, 0, 0]);
  put(hips, box(0.2, 0.11, 0.05, 0.02), M.strap, [0.02, -0.08, 0.33], [-0.1, 0, 0]);
  for (const [x, m] of [[-0.04, M.steel], [0.03, M.brass], [0.09, M.iron]]) put(hips, box(0.025, 0.13, 0.025, 0.006), m, [x, -0.02, 0.335]);
  put(hips, box(0.66, 0.08, 0.58, 0.03), M.strap, [0, 0.14, 0]);
  for (const s of [-1, 1]) { put(hips, box(0.1, 0.15, 0.17, 0.03), M.leather, [s * 0.34, 0.06, 0.06]); put(hips, box(0.11, 0.04, 0.18, 0.012), M.brass, [s * 0.342, 0.12, 0.06]); }
  for (const L of legs) {
    put(L.top, cap(0.1, 0.08), M.dark, [0, -0.09, 0]);
    put(L.low, lathe([[0, 0.04], [0.11, 0], [0.12, -0.1], [0.12, -0.18], [0, -0.18]]), M.leather);
    put(L.end, box(0.2, 0.14, 0.3, 0.06), M.strap, [0, -0.02, 0.05]);
    put(L.end, box(0.19, 0.09, 0.12, 0.04), M.iron, [0, -0.04, 0.17]);
  }
  const chest = node(spine, [0, 0.36, 0]);
  put(chest, ball(0.33, 0.29, 0.29), M.red, [0, -0.08, 0.01]);
  put(chest, plate([[-0.13, 0.12], [0.13, 0.12], [0.19, -0.14], [-0.19, -0.14]], 0.04), M.leather, [0, -0.06, 0.27], [-0.16, 0, 0]);
  for (const s of [-1, 1]) put(chest, tube([[s * 0.12, 0.05, 0.28], [s * 0.2, 0.2, 0.12], [s * 0.18, 0.16, -0.16]], 0.026), M.strap);
  put(chest, cog(0.06, 8, 0.02), M.brass, [0, -0.04, 0.3], [-0.16, 0, 0]);
  put(chest, lathe([[0.1, 0.26], [0.26, 0.19], [0.37, 0.04], [0.38, -0.02], [0.34, -0.02], [0.22, 0.13], [0.1, 0.2]]), M.red, [0, 0.02, 0], [0, 0, 0], [1, 1, 0.86]);
  put(chest, lathe([[0.355, 0.03], [0.39, 0], [0.39, -0.03], [0.35, -0.03]]), M.cream, [0, 0.02, 0], [0, 0, 0], [1, 1, 0.86]);
  // Pack: a boiler, a rolled blanket, a lamp on a stalk
  put(chest, cyl(0.17, 0.17, 0.4, 20), M.brass, [0, 0.0, -0.36]);
  for (const y of [-0.13, 0.13]) put(chest, ring(0.173, 0.018), M.iron, [0, y, -0.36], [Math.PI / 2, 0, 0]);
  put(chest, shell(0.17, 0.5), M.iron, [0, 0.2, -0.36]);
  put(chest, cyl(0.035, 0.035, 0.16, 10), M.dark, [0.08, 0.38, -0.38]);
  put(chest, cyl(0.085, 0.085, 0.52, 16), M.cream, [0, -0.25, -0.34], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) put(chest, ring(0.088, 0.016), M.strap, [s * 0.16, -0.25, -0.34], [0, Math.PI / 2, 0]);
  const stalk = tendril(chest, 9, 0.03, M.iron, M.rib);
  put(stalk.end, cone(0.1, 0.14, 16), M.brass, [0, 0.06, 0], [Math.PI, 0, 0]);
  put(stalk.end, ball(0.065, 0.045, 0.065), M.lamp, [0, 0.12, 0]);

  const head = node(chest, [0, 0.31, 0.06]);
  head.scale.setScalar(1.18);
  const cowl = node(head, [0, 0.06, -0.03], [-0.85, 0, 0]);
  put(cowl, shell(0.24, 0.62), M.red, [0, 0, 0], [0, 0, 0], [1, 1.05, 1.02]);
  put(cowl, ring(0.222, 0.03), M.cream, [0, -0.09, 0], [Math.PI / 2, 0, 0]);
  put(head, ball(0.18, 0.18, 0.16), M.dark, [0, 0.03, 0]);
  put(head, ball(0.145, 0.15, 0.11), M.cream, [0, 0.02, 0.09]);
  put(head, box(0.34, 0.045, 0.2, 0.015), M.strap, [0, 0.06, 0.07]);
  const lids = [-1, 1].map((s) => {
    put(head, cyl(0.085, 0.078, 0.09, 18), M.brass, [s * 0.078, 0.06, 0.18], [Math.PI / 2, 0, 0]);
    put(head, ball(0.066, 0.066, 0.035), M.amber, [s * 0.078, 0.06, 0.225]);
    return put(head, box(0.14, 0.05, 0.05, 0.02), M.iron, [s * 0.082, 0.135, 0.215], [0.3, 0, s * -0.12]);
  });
  // Breathing tubes that hang like a moustache
  put(head, cyl(0.05, 0.05, 0.06, 12), M.iron, [0, -0.06, 0.19], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) put(head, tube([[s * 0.03, -0.06, 0.2], [s * 0.12, -0.08, 0.22], [s * 0.18, -0.16, 0.16], [s * 0.2, -0.2, 0.04]], 0.028), M.rib);

  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.28, 0.06, 0.02], 0.24, 0.24);
    put(A.top, lathe([[0, 0.07], [0.09, 0.02], [0.11, -0.12], [0.12, -0.21], [0, -0.21]]), M.red2);
    put(A.top, ring(0.112, 0.02), M.cream, [0, -0.2, 0], [Math.PI / 2, 0, 0]);
    put(A.low, cap(0.055, 0.12), s < 0 ? M.iron : M.rib, [0, -0.12, 0]);
    put(A.end, box(0.14, 0.13, 0.14, 0.05), M.leather);
    for (const k of [-1, 0, 1]) put(A.end, box(0.04, 0.05, 0.08, 0.015), M.leather, [k * 0.045, -0.01, 0.08]);
    return A;
  });
  // Wrench: grip at the origin, jaws along +Y
  const wrench = node(chest);
  put(wrench, box(0.055, 0.62, 0.035, 0.014), M.steel, [0, 0.16, 0]);
  put(wrench, cog(0.08, 8, 0.045, 0.035), M.steel, [0, -0.17, 0]);
  put(wrench, plate([[-0.05, 0], [0.05, 0], [0.14, 0.09], [0.14, 0.2], [0.06, 0.24], [0.06, 0.12], [-0.05, 0.12], [-0.05, 0.24], [-0.13, 0.19], [-0.13, 0.08]], 0.055), M.steel, [0, 0.44, 0]);
  put(wrench, box(0.06, 0.14, 0.04, 0.012), M.haz, [0, 0.26, 0]);
  const torch = node(chest);
  put(torch, cyl(0.03, 0.035, 0.26, 10), M.iron, [0, 0, 0.08], [Math.PI / 2, 0, 0]);
  put(torch, cyl(0.018, 0.024, 0.12, 8), M.brass, [0, 0.02, 0.26], [0.9, 0, 0]);
  const flame = node(torch, [0, -0.02, 0.34]);
  put(flame, ball(0.06), M.spark);
  for (let i = 0; i < 7; i++) put(flame, cone(0.026, 0.24), M.spark, [Math.sin(i * 0.9) * 0.15, Math.cos(i * 0.9) * 0.15, 0.04], [0, 0, -i * 0.9]);

  const LAMP = [[0.12, 0.1, -0.34], [0.34, 0.5, -0.4], [0.34, 0.78, -0.1], [0.16, 0.68, 0.24]];
  function pose(p) {
    stand({ bend: 0.1, fl: [-0.2, 0, 0.1], fr: [0.2, 0, -0.04], ...p });
    head.rotation.set((p.nod ?? 0) - (p.bend ?? 0.1) * 0.5, p.look ?? 0, p.cock ?? 0);
    lids.forEach((l, i) => (l.position.y = 0.135 + (p.brow ?? 0) * 0.03 - (p.blink ? 0.05 : 0) + i * 0));
    stalk.place(LAMP.map((q, i) => plus(q, [sin((p.ph ?? 0) + i * 0.1) * 0.014 * i, (p.lampY ?? 0) * i * 0.33, (p.lampZ ?? 0) * i * 0.33])));
    set(wrench, p.wrench);
    set(torch, p.torch ?? [0.36, -0.2, 0.3, 0.3, 0.2, 0]);
    flame.visible = !!p.burn;
    if (p.burn) { flame.scale.setScalar(p.burn); flame.rotation.z = p.burn * 9; }
    arms[0].reach(at(wrench, 0, 0, 0), [-1, -0.6, -0.4], [0, 0, 0]);
    arms[1].reach(p.wave ?? at(torch, 0, 0, 0), [1, -0.6, -0.4], [p.palm ?? 0, 0, 0]);
  }
  const DOWN = [-0.3, -0.16, 0.3, 0.7, -0.3, 0.3];
  return { root, anims: {
    // Two pulls on a bolt, then a burst of welding
    work: [10, (t, i) => {
      const weld = i >= 5;
      const pull = weld ? 0 : [0, 0.5, 1, 0.3, 0.9][i];
      const burn = weld ? [0, 1, 0.7, 1.15, 0.8, 1, 0][i - 4] : 0;
      pose({ ph: t, hy: -0.07 - pull * 0.03, bend: weld ? 0.5 : 0.36 - pull * 0.14, turn: weld ? -0.25 : 0.2 - pull * 0.34, nod: weld ? 0.1 : 0.05, look: weld ? 0.12 : -0.1, blink: weld && burn > 0.9, lampZ: 0.2, lampY: -0.08,
        wrench: weld ? [-0.32, -0.3, 0.2, 1.9, -0.3, 0] : [-0.16, -0.02 - pull * 0.12, 0.42 - pull * 0.06, 1.25 + pull * 0.5, -0.1, -0.5 + pull * 0.9], torch: weld ? [0.14, -0.08, 0.38, 0.35, -0.25, 0] : [0.34, -0.26, 0.24, 0.5, 0.2, 0], burn });
    }],
    // Looks up, lifts a hand, nods while he names his price
    talk: [8, (t) => pose({ ph: t, hy: sin(t * 2) * 0.01, bend: 0.06, turn: sin(t) * 0.08, nod: sin(t * 2) * 0.08 - 0.06, look: sin(t) * 0.14, cock: sin(t + 0.1) * 0.12, brow: 0.5 + sin(t * 2) * 0.5, blink: Math.round(t * 8) === 5, wrench: plus([-0.36, -0.22, 0.24, 0.15, -0.3, 0.35], [0, sin(t) * 0.015]), torch: [0.3, -0.3, 0.2, 1.3, 0.2, 0], wave: [0.46 + sin(t * 2) * 0.05, 0.1 + sin(t) * 0.06, 0.32], palm: -1.1 })],
  } };
}

// ----------------------------------------------------------------- stages

/** Where bosses are called: two discs seen from straight above, each asleep and awake. Radius 4.5 = 180 world units. */
export function stages() {
  const mat = (a, b, o = {}) => paint(a, b, { ...o, grain: (o.grain ?? 1) * 0.35, freq: (o.freq ?? 10) / 3 });
  const M = {
    iron: mat("#5a5866", "#494753"), iron2: mat("#4b4955", "#3d3b47"), iron3: mat("#686674", "#565462"), rim: mat("#6f6b76", "#57535f", { gloss: 1 }), brass: mat("#a87a38", "#7c5628", { gloss: 1 }), brass2: mat("#8a6230", "#654622", { gloss: 1 }), dark: mat("#2b2933", "#201e27"), grate: mat("#3b3944", "#26242d", { pattern: 1, freq: 14 }), hose: mat("#3a3039", "#2a222b"), red: mat("#7d2a28", "#5e2022"), haz: mat("#a5822f", "#80631f", { pattern: 6, freq: 5 }),
    blue: mat("#58c8ff", "#d4f5ff", { emit: 1 }), stone: mat("#3a4046", "#2f353b"), stone2: mat("#444b51", "#373e44"), stone3: mat("#2f353b", "#252a30"), metal: mat("#7b868a", "#5c676c", { gloss: 1 }), gold: mat("#957433", "#6c5225", { gloss: 1 }), green: mat("#4dff74", "#d2ffcc", { emit: 1 }), off: mat("#23422f", "#1a3225"), offBlue: mat("#2c4656", "#213642"),
    marble: mat("#d9d3c6", "#bdb5a8"), marble2: mat("#c8c1b4", "#aba396"), marble3: mat("#9a938c", "#7f7977"), ultra: mat("#2c5aa8", "#234a8c"), gold2: mat("#b78a34", "#8c6526", { gloss: 1 }), black: mat("#332a31", "#261f26"), black2: mat("#2a2129", "#1f181f"), bone: mat("#d8ccb0", "#b09c7c"), bone2: mat("#cabf9f", "#a8987a"),
    blood: mat("#ff2a1c", "#ff8a4a", { emit: 1 }), dry: mat("#6e1517", "#541014"), flame: mat("#ffb02e", "#fff0a0", { emit: 1 }),
  };
  const root = node(null);
  const flat = [Math.PI / 2, 0, 0];
  const disc = (g, r, y, h, m, seg = 72) => put(g, cyl(r, r, h, seg), m, [0, y - h / 2, 0]);
  const ringAt = (g, r, w, y, m) => put(g, new THREE.RingGeometry(r - w / 2, r + w / 2, 96), m, [0, y, 0], [-Math.PI / 2, 0, 0]);
  /** A piece of a ring between two angles, standing h high. */
  function wedge(g, r0, r1, a0, a1, y, h, m) {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, a0, a1, false);
    s.absarc(0, 0, r0, a1, a0, true);
    put(g, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 16 }), m, [0, y, 0], [-Math.PI / 2, 0, 0]);
  }
  const TAU = Math.PI * 2;
  const round = (n, f, off = 0) => { for (let i = 0; i < n; i++) f(((i + off) / n) * TAU, i); };
  const spot = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];

  function mech(on) {
    const g = node(root);
    const light = on ? M.blue : M.offBlue;
    put(g, cog(4.5, 24, 0.2), M.iron2, [0, 0.1, 0], flat);
    disc(g, 3.95, 0.3, 0.2, M.rim);
    disc(g, 3.78, 0.33, 0.2, M.dark);
    round(12, (a, i) => wedge(g, 2.62, 3.66, a + 0.03, a + TAU / 12 - 0.03, 0.26, 0.12, i % 3 === 1 ? M.grate : i % 2 ? M.iron : M.iron3));
    round(12, (a) => { for (const r of [2.8, 3.48]) { for (const d of [-0.17, 0.17]) { const [x, z] = spot(a + TAU / 24 + d, r); put(g, cyl(0.045, 0.055, 0.05, 8), M.rim, [x, 0.42, z]); } } });
    round(4, (a) => wedge(g, 3.68, 3.94, a - 0.2, a + 0.2, 0.28, 0.1, M.haz), 0.5);
    disc(g, 2.56, 0.36, 0.2, M.dark);
    ringAt(g, 2.5, 0.11, 0.375, light);
    // Inner wheel with six spokes
    put(g, cog(2.36, 18, 0.14, 1.72), M.brass2, [0, 0.4, 0], flat);
    disc(g, 1.7, 0.39, 0.1, M.iron2);
    round(6, (a) => { const b = node(g, [0, 0.44, 0], [0, -a, 0]); put(b, box(0.95, 0.1, 0.3, 0.03), M.iron, [1.22, 0, 0]); put(b, box(0.7, 0.04, 0.07, 0.01), light, [1.22, 0.06, 0]); });
    put(g, cog(0.9, 12, 0.14), M.iron3, [0, 0.46, 0], flat);
    ringAt(g, 0.56, 0.09, 0.545, light);
    disc(g, 0.44, 0.56, 0.05, M.brass);
    disc(g, 0.2, 0.58, 0.05, light);
    // Cables run in from the edge, over the plates
    const run = (a, b, bend, w, m) => { const [x0, z0] = spot(a, 4.3); const [x1, z1] = spot(b, 2.45); const [xm, zm] = spot((a + b) / 2 + bend, 3.3); put(g, tube([[x0, 0.24, z0], [x0 * 0.9, 0.42, z0 * 0.9], [xm, 0.47, zm], [x1 * 1.08, 0.47, z1 * 1.08], [x1, 0.4, z1]], w, 40), m); put(g, box(0.34, 0.14, 0.34, 0.04), M.brass, [x0 * 0.97, 0.28, z0 * 0.97], [0, -a, 0]); };
    round(4, (a) => { run(a + 0.12, a - 0.1, 0.14, 0.085, M.hose); run(a + 0.24, a + 0.04, 0.16, 0.06, M.red); });
    // Four small conductors stand at the rim
    round(4, (a) => { const [x, z] = spot(a, 4.12); put(g, cyl(0.26, 0.32, 0.26, 12), M.brass2, [x, 0.3, z]); put(g, ring(0.2, 0.05), M.brass, [x, 0.45, z], flat); put(g, ball(0.13, 0.1, 0.13), light, [x, 0.48, z]); }, 0.5);
    return g;
  }
  function necron(on) {
    const g = node(root);
    const light = on ? M.green : M.off;
    disc(g, 4.5, 0.16, 0.2, M.stone3, 8 * 9);
    round(8, (a, i) => wedge(g, 3.5, 4.42, a + 0.035, a + TAU / 8 - 0.035, 0.14, 0.12, i % 2 ? M.stone : M.stone2));
    ringAt(g, 3.42, 0.1, 0.19, light);
    disc(g, 3.33, 0.3, 0.2, M.stone2);
    round(8, (a, i) => wedge(g, 2.06, 3.22, a + 0.045, a + TAU / 8 - 0.045, 0.27, 0.06, i % 2 ? M.stone2 : M.stone), 0.5);
    // Glyphs: lines with rings at their ends, cut into the outer slabs
    round(8, (a, i) => {
      const b = node(g, [0, 0.3, 0], [0, -a, 0]);
      const line = (x, z, l, r = 0) => put(b, box(l, 0.03, 0.055, 0.008), light, [x, 0.015, z], [0, r, 0]);
      const dot = (x, z, r) => put(b, new THREE.RingGeometry(r * 0.55, r, 22), light, [x, 0.03, z], [-Math.PI / 2, 0, 0]);
      dot(3.96, 0, 0.17);
      for (const s of [-1, 1]) { line(3.96, s * 0.42, 0.46); dot(3.66, s * 0.42, 0.085); if (i % 2) { line(3.96, s * 0.72, 0.3); dot(4.2, s * 0.72, 0.085); } else { line(4.05, s * 0.66, 0.3, s * 0.7); } }
    }, 0.5);
    // Channels run from the rim to the heart
    round(8, (a, i) => { const b = node(g, [0, 0.37, 0], [0, -a, 0]); put(b, box(i % 2 ? 1.0 : 2.1, 0.03, 0.09, 0.01), light, [i % 2 ? 2.75 : 2.3, 0.0, 0]); if (!(i % 2)) for (const s of [-1, 1]) { put(b, box(0.5, 0.03, 0.055, 0.01), light, [2.75, 0, s * 0.3]); put(b, box(0.055, 0.03, 0.3, 0.01), light, [2.5, 0, s * 0.16]); } });
    disc(g, 2.0, 0.42, 0.2, M.stone3, 72);
    ringAt(g, 1.9, 0.08, 0.43, light);
    disc(g, 1.78, 0.48, 0.2, M.stone, 8);
    round(4, (a) => { const b = node(g, [0, 0.5, 0], [0, -a, 0]); put(b, plate([[0.55, -0.16], [1.35, -0.28], [1.6, 0], [1.35, 0.28], [0.55, 0.16]], 0.06).rotateX(-Math.PI / 2), M.metal); put(b, box(0.7, 0.04, 0.06, 0.01), light, [1.05, 0.05, 0]); }, 0.5);
    disc(g, 0.66, 0.58, 0.1, M.gold, 8);
    disc(g, 0.52, 0.6, 0.1, M.stone3, 32);
    ringAt(g, 0.36, 0.09, 0.61, light);
    disc(g, 0.16, 0.62, 0.05, light);
    // Four low blades at the corners
    round(4, (a) => { const [x, z] = spot(a, 4.0); const b = node(g, [x, 0.3, z], [0, -a, 0]); put(b, box(0.72, 0.22, 0.36, 0.05), M.metal); put(b, box(0.6, 0.06, 0.08, 0.01), light, [0, 0.12, 0]); });
    return g;
  }
  /** A white dais of Macragge, split and painted over with blood: the altar of the world boss. */
  function altar(on) {
    const g = node(root);
    const light = on ? M.blood : M.dry;
    disc(g, 4.6, 0.12, 0.2, M.marble3);
    round(16, (a, i) => { if (i !== 5 && i !== 12) wedge(g, 3.78, 4.5, a + 0.025, a + TAU / 16 - 0.025, 0.1, i % 5 === 3 ? 0.07 : 0.12, i % 2 ? M.marble : M.marble2); });
    disc(g, 3.72, 0.3, 0.2, M.marble3);
    round(12, (a, i) => wedge(g, 2.5, 3.64, a + 0.03, a + TAU / 12 - 0.03, 0.26, i === 2 || i === 7 ? 0.04 : 0.09, i % 2 ? M.marble2 : M.marble), 0.5);
    ringAt(g, 3.7, 0.09, 0.31, light);
    // What is left of the old inlay
    round(24, (a, i) => { if (i % 7 && i % 5) wedge(g, 2.62, 2.78, a + 0.03, a + TAU / 24 - 0.03, 0.35, 0.02, i % 2 ? M.ultra : M.gold2); });
    disc(g, 2.42, 0.42, 0.2, M.black);
    ringAt(g, 2.34, 0.1, 0.43, light);
    // Eight arrows of blood run out over the marble
    round(8, (a, i) => { const b = node(g, [0, 0.38, 0], [0, -a, 0]); const far = i % 2 ? 3.3 : 4.15; put(b, box(far - 2.3, 0.05, 0.15, 0.01), light, [(far + 2.3) / 2, 0.0, 0]); put(b, plate([[0, -0.3], [0.44, 0], [0, 0.3], [0.1, 0]], 0.05, 0.005).rotateX(-Math.PI / 2), light, [far, 0.0, 0]); });
    // The brass mark in the middle
    disc(g, 2.1, 0.46, 0.1, M.black2, 8);
    const bar = (x0, z0, x1, z1, w, m, y = 0.5) => put(g, box(Math.hypot(x1 - x0, z1 - z0), 0.07, w, 0.015), m, [(x0 + x1) / 2, y, (z0 + z1) / 2], [0, -Math.atan2(z1 - z0, x1 - x0), 0]);
    for (const s of [-1, 1]) for (const [w, m, y] of [[0.36, M.brass, 0.49], [0.14, light, 0.53]]) { bar(s * 1.25, -1.35, s * 0.55, 0.2, w, m, y); bar(s * 0.55, 0.2, s * 0.0, 1.35, w, m, y); bar(s * 1.05, 0.95, s * 0.0, 0.2, w, m, y); }
    for (const [w, m, y] of [[0.34, M.brass, 0.5], [0.13, light, 0.54]]) bar(-1.35, -0.25, 1.35, -0.25, w, m, y);
    // Skulls and candles round the edge
    round(8, (a, i) => {
      const [x, z] = spot(a, 4.05); const b = node(g, [x, 0.3, z], [0, -a + Math.PI / 2, 0]);
      for (const [dx, dz, r] of [[0, 0, 0.24], [0.4, 0.12, 0.19], [-0.38, 0.1, 0.2]]) { put(b, ball(r, r * 0.9, r), M.bone, [dx, r * 0.6, dz]); for (const e of [-1, 1]) put(b, ball(r * 0.26), M.dark, [dx + e * r * 0.4, r * 1.2, dz + r * 0.6]); }
      if (i % 2) for (const [dx, dz] of [[0.72, 0], [-0.7, 0.05]]) { put(b, cyl(0.09, 0.11, 0.22, 10), M.bone2, [dx, 0.1, dz]); put(b, ball(0.075, 0.06, 0.075), on ? M.flame : M.dry, [dx, 0.24, dz]); }
    }, 0.5);
    return g;
  }
  const all = { mech: mech(false), mech_on: mech(true), necron: necron(false), necron_on: necron(true), altar: altar(false), altar_on: altar(true) };
  return { root, anims: Object.fromEntries(Object.keys(all).map((k) => [k, [1, () => { for (const [n, g] of Object.entries(all)) g.visible = n === k; }]])) };
}
