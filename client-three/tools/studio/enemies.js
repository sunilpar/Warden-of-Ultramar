import { at, ball, biped, box, cap, cone, cos, cyl, horn, keys, lathe, limb, mat, node, plate, put, ring, set, shell, sin, step, topple, tube } from "./kit.js";

/** Walk cycle shared by everyone on two feet. */
const gait = (t, w, stride, lift, crouch) => {
  const [a, b] = [step(t, stride, lift), step(t + 0.5, stride, lift)];
  const bob = Math.abs(sin(t + 0.02)) * lift * 0.28;
  return { bob, hy: -crouch + bob, hipTurn: cos(t) * 0.16, hipRoll: sin(t) * 0.05, fl: [-w, a.y, a.z, a.tip], fr: [w, b.y, b.z, b.tip] };
};

/** Green brute with a cleaver, iron jaw and scrap shoulder plate. */
export function orck() {
  const M = {
    skin: mat("#6cbf38", "#4a9430", { id: 10 }), skin2: mat("#7ccf42", "#58a634", { id: 11 }), dark: mat("#2e2a35", "#1f1c26", { id: 5 }), iron: mat("#7d8494", "#565c6c", { id: 12, gloss: 1 }),
    iron2: mat("#5b6070", "#8a4a26", { id: 13, gloss: 1 }), blade: mat("#aeb6c4", "#828a9b", { id: 14, gloss: 1 }), edge: mat("#e8edf4", "#c3cbd8", { id: 15, gloss: 1 }), pants: mat("#5a4a55", "#443743", { id: 16, pattern: 3, freq: 9 }),
    denim: mat("#54688f", "#3d4d70", { id: 17, pattern: 3, freq: 10 }), leather: mat("#7d4a2a", "#5a321d", { id: 18 }), tusk: mat("#f5e8c4", "#d6c08e", { id: 19 }), eye: mat("#ffdc3a", "#ff8a1f", { id: 30, emit: 1 }),
    red: mat("#c9341f", "#8f1f17", { id: 20 }), hazard: mat("#f2b62a", "#d6951c", { id: 21, pattern: 6, freq: 5 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.62, a: 0.27, b: 0.27, w: 0.24, sole: 0.1, splay: 0.35 });
  put(hips, ball(0.36, 0.25, 0.3), M.pants, [0, 0.03, 0]);
  put(hips, box(0.76, 0.12, 0.6, 0.05), M.leather, [0, 0.14, 0.02]);
  put(hips, box(0.2, 0.17, 0.06, 0.02), M.iron, [0, 0.14, 0.33]);
  put(hips, plate([[-0.17, 0], [0.17, 0], [0.13, -0.3], [0.03, -0.24], [-0.05, -0.34], [-0.15, -0.26]], 0.03), M.red, [0.02, 0.09, 0.31], [-0.12, 0, 0]);
  for (const L of legs) {
    put(L.top, cap(0.16, 0.12), M.pants, [0, -0.1, 0]);
    put(L.low, lathe([[0, 0.05], [0.15, 0.03], [0.16, -0.08], [0.14, -0.2], [0, -0.21]]), M.pants);
    put(L.low, box(0.18, 0.15, 0.06, 0.03), M.denim, [0, 0, 0.14]);
    put(L.end, box(0.26, 0.17, 0.32, 0.06), M.leather, [0, -0.01, 0.02]);
    put(L.end, box(0.28, 0.13, 0.17, 0.05), M.iron, [0, -0.035, 0.18]);
    put(L.end, box(0.27, 0.04, 0.4, 0.01), M.dark, [0, -0.085, 0.04]);
  }
  const chest = node(spine, [0, 0.42, 0]);
  put(chest, ball(0.42, 0.33, 0.35), M.skin, [0, -0.12, 0.04]);
  put(chest, box(1.0, 0.44, 0.52, 0.2), M.skin2, [0, 0.12, -0.03]);
  put(chest, box(0.74, 0.32, 0.12, 0.05), M.dark, [0, 0.0, 0.26], [-0.1, 0, 0]);
  for (const s of [-1, 1]) put(chest, box(0.1, 0.52, 0.62, 0.04), M.leather, [s * 0.27, 0.12, 0]);
  put(chest, ring(0.12, 0.03), M.iron, [0, 0.0, 0.33]);
  // Scrap on the left shoulder, bare meat on the right
  const pad = node(chest, [0.56, 0.3, 0], [0, 0, -0.35]);
  put(pad, shell(0.32, 0.55), M.iron2, [0, -0.08, 0]);
  put(pad, ring(0.315, 0.032), M.hazard, [0, -0.12, 0], [Math.PI / 2, 0, 0]);
  for (const [x, z] of [[0, 0], [0.13, 0.14], [0.13, -0.14]]) put(pad, cone(0.055, 0.2), M.blade, [x, 0.27 - Math.abs(z) * 0.5, z], [z * 1.6, 0, -x * 3]);
  put(chest, ball(0.25, 0.23, 0.25), M.skin, [-0.55, 0.2, 0]);
  put(chest, ring(0.23, 0.03), M.leather, [-0.56, 0.12, 0], [Math.PI / 2, 0.35, 0]);
  // Pack with two exhausts
  put(chest, box(0.56, 0.44, 0.24, 0.05), M.iron2, [0, 0.14, -0.38]);
  for (const s of [-1, 1]) { put(chest, cyl(0.06, 0.07, 0.38, 12), M.iron, [s * 0.18, 0.44, -0.42], [-0.2, 0, 0]); put(chest, cyl(0.045, 0.045, 0.02, 12), M.dark, [s * 0.18, 0.63, -0.46], [-0.2, 0, 0]); }
  // Head sits low, in front of the shoulders
  const head = node(chest, [0, 0.36, 0.26]);
  put(head, ball(0.29, 0.27, 0.29), M.skin2, [0, 0.08, 0]);
  put(head, box(0.44, 0.12, 0.2, 0.05), M.skin, [0, 0.08, 0.2], [0.35, 0, 0]);
  put(head, box(0.13, 0.12, 0.12, 0.04), M.skin2, [0, -0.02, 0.31]);
  put(head, box(0.46, 0.2, 0.32, 0.07), M.skin2, [0, -0.17, 0.17]);
  put(head, box(0.48, 0.13, 0.3, 0.03), M.iron, [0, -0.23, 0.2]);
  put(head, box(0.32, 0.055, 0.05, 0.01), M.dark, [0, -0.115, 0.325]);
  for (const s of [-1, 1]) {
    put(head, ball(0.05, 0.036, 0.03), M.eye, [s * 0.115, 0.012, 0.295]);
    put(head, horn([[0, 0, 0], [s * 0.02, 0.1, 0.04], [s * 0.0, 0.2, 0.03]], 0.05), M.tusk, [s * 0.14, -0.17, 0.33]);
    put(head, cone(0.028, 0.08), M.tusk, [s * 0.05, -0.12, 0.35]);
    put(head, horn([[0, 0, 0], [s * 0.14, 0.05, -0.04], [s * 0.26, 0.13, -0.1]], 0.09), M.skin, [s * 0.25, 0.04, 0.0]);
    put(head, ring(0.045, 0.012), M.iron, [s * 0.4, 0.02, -0.04]);
  }
  put(head, tube([[0.12, 0.3, 0.12], [0.16, 0.16, 0.24], [0.19, 0.0, 0.25]], 0.012), M.dark);
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.58, 0.14, 0.0], 0.34, 0.33);
    put(A.top, cap(0.145, 0.16), M.skin, [0, -0.16, 0]);
    put(A.low, lathe([[0, 0.08], [0.12, 0.04], [0.17, -0.08], [0.16, -0.18], [0.12, -0.28], [0, -0.3]]), M.skin2);
    put(A.low, lathe([[0, -0.12], [0.185, -0.13], [0.165, -0.27], [0, -0.28]]), s < 0 ? M.leather : M.iron2);
    if (s > 0) for (const k of [0, 1, 2]) put(A.low, cone(0.03, 0.12), M.blade, [0.0, -0.2, 0.2], [Math.PI / 2, 0, 0], k ? 0.001 : 1);
    put(A.end, box(0.22, 0.2, 0.23, 0.07), M.skin2, [0, -0.02, 0]);
    for (const k of [-1, 0, 1]) put(A.end, box(0.065, 0.1, 0.12, 0.03), M.skin, [k * 0.072, -0.03, 0.09]);
    return A;
  });
  // Cleaver: handle along Z, blade out front
  const axe = node(chest);
  put(axe, cyl(0.036, 0.036, 0.95, 10), M.leather, [0, 0, 0.12], [Math.PI / 2, 0, 0]);
  put(axe, ball(0.06), M.iron, [0, 0, -0.37]);
  put(axe, plate([[-0.08, -0.08], [-0.08, 0.36], [0.02, 0.42], [0.3, 0.4], [0.5, 0.34], [0.47, 0.12], [0.36, 0.12], [0.34, 0.02], [0.42, -0.06], [0.4, -0.12]], 0.05), M.blade, [0, 0, 0.32], [0, -Math.PI / 2, 0]);
  put(axe, plate([[-0.07, 0.35], [0.02, 0.41], [0.3, 0.39], [0.49, 0.33], [0.52, 0.42], [0.3, 0.5], [0.0, 0.5], [-0.1, 0.42]], 0.025), M.edge, [0, 0, 0.32], [0, -Math.PI / 2, 0]);
  put(axe, box(0.09, 0.14, 0.22, 0.02), M.iron2, [0, 0.0, 0.4]);

  function pose(p) {
    stand({ bend: 0.2, fl: [-0.3, 0, 0.12], fr: [0.3, 0, -0.08], ...p });
    head.rotation.set(-(p.bend ?? 0.2) * 0.7 + (p.nod ?? 0), p.look ?? 0, 0);
    set(axe, p.axe ?? [-0.55, -0.24, 0.42, -0.9, -0.25, 0]);
    arms[0].reach(at(axe, 0, 0, -0.18), [-1, -0.4, -0.5], [p.grip ?? -0.4, 0, 0]);
    arms[1].reach(p.fist ?? [0.6, -0.36, 0.34], [1, -0.2, -0.6], [-0.2, 0, 0]);
  }
  return { root, anims: {
    idle: [6, (t) => pose({ hy: sin(t) * 0.014, bend: 0.2 + sin(t) * 0.03, axe: [-0.55, -0.24 + sin(t) * 0.02, 0.42, -0.9 + sin(t) * 0.05, -0.25, 0], fist: [0.6, -0.36 + sin(t) * 0.02, 0.34] })],
    walk: [8, (t) => { const g = gait(t, 0.27, 0.3, 0.2, 0.04); pose({ ...g, bend: 0.3, turn: cos(t) * -0.32, sway: sin(t) * -0.09, axe: [-0.55, -0.2, 0.36 - cos(t) * 0.16, -0.75 - cos(t) * 0.25, -0.25, 0], fist: [0.6, -0.34, 0.24 + cos(t) * 0.26] }); }],
    attack: [6, (t) => pose({
      hy: keys(t, [[0, 0], [0.35, 0.03], [0.55, -0.14], [1, -0.03]]), bend: keys(t, [[0, 0.2], [0.35, -0.2], [0.55, 0.65], [0.8, 0.6], [1, 0.25]]), turn: keys(t, [[0, 0], [0.35, -0.55], [0.55, 0.5], [0.8, 0.5], [1, 0]]),
      axe: keys(t, [[0, [-0.55, -0.2, 0.42, -0.9, -0.2, 0]], [0.35, [-0.5, 0.5, 0.02, -2.2, -0.1, 0]], [0.55, [-0.2, -0.12, 0.62, 0.5, 0.25, 0]], [0.8, [-0.14, -0.22, 0.6, 0.6, 0.3, 0]], [1, [-0.5, -0.2, 0.45, -0.6, -0.2, 0]]]),
      fist: keys(t, [[0, [0.6, -0.36, 0.34]], [0.35, [0.55, 0.05, 0.5]], [0.55, [0.72, -0.2, -0.2]], [1, [0.6, -0.36, 0.3]]]), fl: [-0.32, 0, 0.26], fr: [0.32, 0, -0.24] })],
    hit: [2, (t) => pose({ bend: -0.28 * (1 - t), turn: 0.35 * (1 - t), hz: -0.08 * (1 - t), nod: -0.25 * (1 - t), fist: [0.75, 0.0, 0.3] })],
    die: [7, (t) => { const f = topple(t, 0.38, 0.6); pose({ ...f, bend: 0.1 * (1 - f.up), nod: -0.2 * f.up, fl: [-0.34, 0.14 * f.up, 0.12 + 0.2 * f.up], fr: [0.38, 0, -0.05], axe: [-0.75, 0.0 + 0.2 * f.up, 0.4 - 0.3 * f.up, -0.9 - 0.4 * f.up, -0.9 * f.up - 0.25, 0], fist: [0.6 + 0.3 * f.up, -0.36 + 0.5 * f.up, 0.34 - 0.2 * f.up] }); }],
  } };
}

/** Low, fast hive beast: dark ridged shell, bone flesh, red scythe arms. */
export function tyranid() {
  const M = {
    shell: mat("#5b3a78", "#3c2656", { id: 10, gloss: 1, pattern: 2, freq: 9 }), shell2: mat("#6d4690", "#472d66", { id: 11, gloss: 1 }), bone: mat("#ecdcc0", "#cbb08c", { id: 12 }), bone2: mat("#d9c3a0", "#b0906c", { id: 13, pattern: 2, freq: 14 }),
    red: mat("#b8372f", "#7e1f28", { id: 14 }), claw: mat("#efe3cf", "#b98a78", { id: 15, gloss: 1 }), dark: mat("#2b2036", "#1b1424", { id: 5 }), eye: mat("#ffe23a", "#ff9a1f", { id: 30, emit: 1 }), goo: mat("#ff5a8a", "#c42a5e", { id: 16 }),
  };
  const root = node(null);
  const body = node(root, [0, 0.62, 0]);
  put(body, ball(0.27, 0.25, 0.44), M.bone2, [0, 0, 0]);
  put(body, ball(0.22, 0.2, 0.32), M.bone, [0, -0.06, -0.4]);
  for (let i = 0; i < 6; i++) {
    const z = 0.34 - i * 0.2;
    const s = [0.3, 0.35, 0.33, 0.29, 0.23, 0.17][i];
    put(body, shell(s, 0.5), i % 2 ? M.shell : M.shell2, [0, 0.03 - i * 0.012, z], [-0.32, 0, 0], [1, 0.92, 0.85]);
    for (const k of [-1, 0, 1]) put(body, horn([[0, 0, 0], [k * 0.05, 0.12, -0.05], [k * 0.08, 0.2, -0.16]], 0.055), M.shell2, [k * s * 0.55, 0.03 + s * (k ? 0.68 : 0.86), z - 0.05], [0, 0, 0], i > 3 ? 0.7 : 1);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(body, tube([[s * 0.1, -0.23, 0.2 - i * 0.16], [s * 0.24, -0.12, 0.2 - i * 0.16], [s * 0.27, 0.02, 0.18 - i * 0.16]], 0.022), M.bone);
  const tail = []; let prev = node(body, [0, -0.02, -0.66]);
  for (let i = 0; i < 6; i++) { const r = 0.13 - i * 0.017; put(prev, ball(r, r * 0.9, 0.14), i % 2 ? M.bone : M.bone2, [0, 0, -0.06]); put(prev, cone(r * 0.55, 0.13), M.shell2, [0, r * 0.9, -0.06], [-0.7, 0, 0]); tail.push(prev); prev = node(prev, [0, 0, -0.17]); }
  put(prev, horn([[0, 0, 0], [0, 0.06, -0.14], [0, 0.2, -0.26]], 0.06), M.claw);
  const neck = node(body, [0, 0.04, 0.42]);
  put(neck, ball(0.16, 0.16, 0.2), M.bone, [0, 0.03, 0.05]);
  const head = node(neck, [0, 0.12, 0.18]);
  put(head, ball(0.19, 0.16, 0.25), M.bone, [0, 0, 0.04]);
  put(head, shell(0.23, 0.52), M.shell, [0, 0.015, -0.06], [-0.45, 0, 0], [1, 0.85, 1.5]);
  put(head, horn([[0, 0, 0], [0, 0.16, -0.14], [0, 0.2, -0.36]], 0.07), M.shell2, [0, 0.16, -0.12]);
  const jaw = node(head, [0, -0.07, 0.06]);
  put(jaw, box(0.2, 0.07, 0.26, 0.03), M.bone2, [0, -0.04, 0.08]);
  put(jaw, box(0.14, 0.03, 0.2, 0.01), M.goo, [0, 0.0, 0.09]);
  put(head, box(0.23, 0.08, 0.2, 0.03), M.bone, [0, -0.04, 0.2]);
  for (const s of [-1, 1]) {
    put(head, ball(0.045, 0.03, 0.03), M.eye, [s * 0.13, 0.03, 0.2], [0, 0, s * 0.4]);
    for (const k of [0, 1, 2]) { put(head, cone(0.018, 0.08), M.claw, [s * (0.03 + k * 0.035), -0.1, 0.28 - k * 0.04], [Math.PI, 0, 0]); put(jaw, cone(0.016, 0.07), M.claw, [s * (0.02 + k * 0.032), 0.02, 0.2 - k * 0.04]); }
    put(head, horn([[0, 0, 0], [s * 0.08, -0.03, 0.12], [s * 0.04, -0.08, 0.24]], 0.035), M.claw, [s * 0.12, -0.09, 0.14]);
  }
  // Running legs: thigh back, long shin, hooked foot
  const leg = (s, z, k) => {
    const L = limb(body, [s * 0.2, -0.05, z], 0.34 * k, 0.42 * k);
    put(L.top, lathe([[0, 0.08], [0.12 * k, 0.03], [0.13 * k, -0.1], [0.07, -0.31 * k], [0, -0.33 * k]]), M.bone);
    put(L.top, box(0.09, 0.24, 0.05, 0.02), M.shell2, [s * 0.04, -0.1, 0.11 * k]);
    put(L.low, lathe([[0, 0.06], [0.075, 0.03], [0.06, -0.12], [0.04, -0.36 * k], [0, -0.4 * k]]), M.bone2);
    put(L.low, horn([[0, 0, 0], [0, 0.08, 0.07], [0, 0.18, 0.08]], 0.04), M.shell2, [0, -0.01, 0.04]);
    for (const t of [-1, 0, 1]) put(L.end, horn([[0, 0.02, 0], [t * 0.05, 0.03, 0.09], [t * 0.09, -0.05, 0.2]], 0.042), M.claw);
    put(L.end, horn([[0, 0.02, 0], [0, 0.02, -0.07], [0, -0.05, -0.12]], 0.035), M.claw);
    return L;
  };
  const legs = [leg(-1, 0.2, 0.92), leg(1, 0.2, 0.92), leg(-1, -0.42, 1), leg(1, -0.42, 1)];
  const scythes = [-1, 1].map((s) => {
    const A = limb(body, [s * 0.2, 0.1, 0.36], 0.32, 0.26);
    put(A.top, cap(0.06, 0.22), M.red, [0, -0.15, 0]);
    put(A.low, cap(0.05, 0.16), M.red, [0, -0.12, 0]);
    put(A.end, ball(0.065), M.shell2);
    put(A.end, horn([[0, 0, 0], [0, 0.03, 0.2], [0, -0.08, 0.42], [0, -0.3, 0.56]], 0.06), M.claw);
    return A;
  });
  function pose(p) {
    root.position.set(0, p.lift ?? 0, p.back ?? 0);
    root.rotation.set(0, 0, p.roll ?? 0);
    body.position.set(0, 0.6 + (p.hy ?? 0), p.hz ?? 0);
    body.rotation.set(p.pitch ?? 0, p.turn ?? 0, 0);
    neck.rotation.set(-(p.pitch ?? 0) * 0.8 + (p.nod ?? 0), p.look ?? 0, 0);
    jaw.rotation.x = p.jaw ?? 0.15;
    tail.forEach((n, i) => n.rotation.set((p.curl ?? 0.1) * (i ? 1 : 0.6), (p.wag ?? 0) * (0.5 + i * 0.12), 0));
    const inv = body.quaternion.clone().invert();
    legs.forEach((L, i) => {
      const f = p.feet[i];
      const v = body.position.clone().set((i % 2 ? 1 : -1) * (i > 1 ? 0.3 : 0.27) * (p.wide ?? 1), 0.05 + f[1], (i > 1 ? -0.5 : 0.22) + f[0]).sub(body.position).applyQuaternion(inv);
      L.reach([v.x, v.y, v.z], [(i % 2 ? 1 : -1) * 0.5, 0.2, i > 1 ? 1 : -1], [(f[2] ?? 0) - (p.pitch ?? 0), 0, 0]);
    });
    scythes.forEach((A, i) => { const s = i ? 1 : -1; const c = p.claw ?? [0.3, 0.12, 0.72, 0]; A.reach([s * c[0], c[1], c[2]], [s, 0.9, -0.2], [c[3] ?? 0, s * -0.12, 0]); });
  }
  const rest = [[0, 0], [0, 0], [0, 0], [0, 0]];
  return { root, anims: {
    idle: [6, (t) => pose({ feet: rest, hy: -0.04 + sin(t) * 0.02, wag: sin(t) * 0.16, curl: 0.13, nod: sin(t) * 0.05, jaw: 0.15 + 0.12 * Math.max(0, sin(t)), claw: [0.3, 0.12 + sin(t) * 0.03, 0.7, 0] })],
    walk: [8, (t) => {
      const f = (o) => { const s = step(t + o, 0.3, 0.17); return [s.z, s.y, s.tip]; };
      pose({ feet: [f(0), f(0.45), f(0.55), f(0.05)], hy: -0.06 + sin(t * 2) * 0.035, pitch: 0.05 + sin(t) * 0.07, turn: cos(t) * 0.06, wag: sin(t) * 0.2, curl: 0.06, jaw: 0.3, claw: [0.3, 0.16 + sin(t) * 0.05, 0.66, -0.3] });
    }],
    attack: [6, (t) => pose({ feet: [[0.05, 0], [0.05, 0], [-0.05, 0], [-0.05, 0]],
      pitch: keys(t, [[0, 0], [0.35, -0.6], [0.55, 0.22], [0.8, 0.16], [1, 0]]), hy: keys(t, [[0, -0.04], [0.35, 0.05], [0.55, -0.12], [1, -0.04]]), hz: keys(t, [[0, 0], [0.35, -0.16], [0.55, 0.22], [0.8, 0.18], [1, 0]]),
      claw: keys(t, [[0, [0.3, 0.12, 0.7, 0]], [0.35, [0.36, 0.52, 0.62, -1.1]], [0.55, [0.14, -0.06, 0.86, 0.35]], [0.8, [0.12, -0.1, 0.8, 0.5]], [1, [0.3, 0.12, 0.7, 0]]]), jaw: keys(t, [[0, 0.2], [0.35, 0.75], [0.6, 0.1], [1, 0.2]]), curl: 0.2 })],
    hit: [2, (t) => pose({ feet: rest, pitch: -0.25 * (1 - t), turn: 0.3 * (1 - t), hz: -0.1 * (1 - t), jaw: 0.7, curl: 0.3 })],
    die: [7, (t) => {
      const u = keys(t, [[0, 0], [0.6, 1], [1, 1]]);
      const kick = Math.max(0, 1 - Math.abs(t - 0.7) * 5) * 0.12;
      pose({ feet: [[0.2 * u, 0.32 * u + kick], [-0.1 * u, 0.1 * u], [-0.16 * u, 0.3 * u + kick], [0.1 * u, 0.12 * u]], roll: u * 1.45, lift: Math.sin(u * Math.PI) * 0.15 + u * 0.26, hy: -0.34 * u, wide: 1, jaw: 0.6 * u, curl: 0.1 - 0.25 * u, claw: [0.28, 0.0, 0.6 - 0.1 * u, 0.7 * u], nod: 0.35 * u });
    }],
  } };
}

/** Long gun held in both hands: shared by the two riflemen. */
const HOLD = { low: [0.12, -0.12, 0.3, 0.28, -0.62, 0], aim: [0.12, 0.08, 0.36, 0, 0, 0] };

/** White hardshell trooper: domed helmet with one lens, long rail rifle. */
export function tau() {
  const M = {
    white: mat("#eceff5", "#c7cddc", { id: 10, gloss: 1 }), white2: mat("#dde2ec", "#b4bccf", { id: 11, gloss: 1 }), dark: mat("#363a48", "#262934", { id: 5 }), rib: mat("#4a5062", "#30343f", { id: 6, pattern: 1, freq: 18 }), grey: mat("#7f879a", "#5f667a", { id: 12, gloss: 1 }),
    red: mat("#d8412f", "#a42a22", { id: 13 }), lens: mat("#4fe3ff", "#c4faff", { id: 30, emit: 1 }), cloth: mat("#6f5a4a", "#54422f", { id: 14, pattern: 3, freq: 10 }), gold: mat("#e6b040", "#b9832a", { id: 15, gloss: 1 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.72, a: 0.31, b: 0.32, w: 0.16, sole: 0.1 });
  put(hips, box(0.42, 0.22, 0.32, 0.08), M.dark);
  put(hips, box(0.46, 0.08, 0.36, 0.03), M.cloth, [0, 0.11, 0]);
  put(hips, plate([[-0.09, 0.04], [0.09, 0.04], [0.06, -0.24], [-0.06, -0.24]], 0.04), M.white, [0, 0, 0.18], [-0.12, 0, 0]);
  for (const s of [-1, 1]) put(hips, plate([[-0.13, 0.05], [0.13, 0.05], [0.16, -0.24], [-0.1, -0.28]], 0.04), M.white2, [s * 0.25, 0.03, 0], [0, s * Math.PI / 2, 0]);
  for (const L of legs) {
    put(L.top, cap(0.1, 0.16), M.rib, [0, -0.14, 0]);
    put(L.top, box(0.17, 0.2, 0.1, 0.04), M.white2, [0, -0.13, 0.07]);
    put(L.low, box(0.17, 0.13, 0.13, 0.05), M.white, [0, 0, 0.06]);
    put(L.low, lathe([[0, -0.03], [0.09, -0.05], [0.125, -0.16], [0.13, -0.28], [0, -0.29]]), M.white);
    put(L.end, box(0.17, 0.11, 0.2, 0.04), M.dark, [0, -0.04, -0.02]);
    for (const k of [-1, 1]) put(L.end, box(0.085, 0.1, 0.2, 0.035), M.grey, [k * 0.055, -0.045, 0.15], [0, k * 0.14, 0]);
  }
  put(spine, cyl(0.19, 0.18, 0.2), M.rib, [0, 0.18, 0]);
  const chest = node(spine, [0, 0.4, 0]);
  put(chest, box(0.54, 0.38, 0.4, 0.13), M.white, [0, 0, 0]);
  put(chest, box(0.4, 0.16, 0.12, 0.05), M.white2, [0, 0.05, 0.18]);
  put(chest, ring(0.055, 0.018), M.red, [-0.12, 0.03, 0.245]);
  put(chest, box(0.24, 0.1, 0.06, 0.02), M.dark, [0, -0.12, 0.2]);
  put(chest, box(0.42, 0.4, 0.2, 0.06), M.grey, [0, 0.03, -0.27]);
  put(chest, box(0.14, 0.24, 0.1, 0.03), M.red, [0, 0.06, -0.37]);
  for (const s of [-1, 1]) put(chest, cyl(0.05, 0.065, 0.2, 12), M.dark, [s * 0.15, -0.14, -0.33], [0.4, 0, 0]);
  // One big square plate on the leading shoulder
  put(chest, box(0.09, 0.42, 0.44, 0.04), M.white, [-0.43, 0.02, 0.02], [0, 0, -0.16]);
  put(chest, ring(0.1, 0.022), M.red, [-0.485, 0.05, 0.02], [0, Math.PI / 2, 0]);
  put(chest, ball(0.15, 0.14, 0.16), M.white2, [0.36, 0.12, 0]);
  const head = node(chest, [0, 0.3, 0.04]);
  put(head, ball(0.225, 0.21, 0.25), M.white, [0, 0.08, 0]);
  put(head, box(0.3, 0.16, 0.2, 0.06), M.white2, [0, -0.02, 0.1]);
  put(head, box(0.21, 0.13, 0.06, 0.02), M.dark, [0, 0.05, 0.215]);
  put(head, ball(0.05, 0.05, 0.03), M.lens, [-0.03, 0.055, 0.25]);
  put(head, ball(0.02, 0.02, 0.02), M.lens, [0.065, 0.075, 0.245]);
  put(head, box(0.05, 0.05, 0.32, 0.02), M.red, [0, 0.27, -0.03], [-0.16, 0, 0]);
  for (const s of [-1, 1]) { put(head, cyl(0.075, 0.075, 0.06, 16), M.grey, [s * 0.22, 0.05, -0.02], [0, 0, Math.PI / 2]); put(head, box(0.035, s > 0 ? 0.42 : 0.22, 0.07, 0.012), M.white2, [s * 0.25, s > 0 ? 0.24 : 0.16, -0.06], [-0.3, 0, s * -0.12]); }
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.32, 0.08, 0], 0.27, 0.28);
    put(A.top, cap(0.075, 0.16), M.rib, [0, -0.12, 0]);
    put(A.low, ball(0.08), M.grey);
    put(A.low, lathe([[0, -0.03], [0.085, -0.04], [0.105, -0.12], [0.085, -0.24], [0, -0.25]]), M.white);
    put(A.end, box(0.11, 0.12, 0.13, 0.04), M.dark);
    return A;
  });
  const gun = node(chest);
  put(gun, box(0.12, 0.17, 0.5, 0.04), M.white, [0, 0.02, 0.05]);
  put(gun, box(0.1, 0.12, 0.55, 0.035), M.white2, [0, 0.03, 0.5]);
  put(gun, box(0.055, 0.045, 0.62, 0.012), M.dark, [0, -0.045, 0.52]);
  put(gun, cyl(0.045, 0.045, 0.2, 14), M.grey, [0, 0.03, 0.86], [Math.PI / 2, 0, 0]);
  put(gun, ring(0.055, 0.02), M.gold, [0, 0.03, 0.78]);
  put(gun, ball(0.035), M.lens, [0, 0.03, 0.96]);
  put(gun, box(0.125, 0.05, 0.12, 0.01), M.red, [0, 0.03, 0.34]);
  put(gun, cyl(0.035, 0.045, 0.24, 12), M.dark, [0, 0.16, 0.06], [Math.PI / 2, 0, 0]);
  put(gun, box(0.1, 0.18, 0.16, 0.04), M.grey, [0, -0.02, -0.26]);
  put(gun, box(0.06, 0.15, 0.08, 0.02), M.dark, [0, -0.12, -0.08], [0.2, 0, 0]);
  function pose(p) {
    stand({ bend: 0.1, fl: [-0.18, 0, 0.16], fr: [0.2, 0, -0.14], ...p });
    head.rotation.set((p.nod ?? 0) - (p.bend ?? 0.1) * 0.6, p.look ?? 0, 0);
    set(gun, p.gun ?? HOLD.low);
    arms[1].reach(at(gun, 0.02, -0.12, -0.08), [1, -0.8, -0.4], [0, p.gun?.[4] ?? -0.6, 0]);
    arms[0].reach(at(gun, -0.02, -0.08, 0.34), [-1, -0.8, 0], [0, p.gun?.[4] ?? -0.6, 0]);
  }
  return { root, anims: rifle(pose, 0.17, 0.27) };
}

/** Idle, walk, shoot, hit and fall for anyone holding a long gun. */
function rifle(pose, w, stride) {
  const [L, A] = [HOLD.low, HOLD.aim];
  return {
    idle: [6, (t) => pose({ hy: -0.02 + sin(t) * 0.01, look: -0.1, gun: [L[0], L[1] + sin(t) * 0.014, L[2], L[3], L[4], 0], bend: 0.1 + sin(t) * 0.02 })],
    walk: [8, (t) => { const g = gait(t, w, stride, 0.17, 0.05); pose({ ...g, bend: 0.17, turn: cos(t) * -0.22, sway: sin(t) * -0.04, gun: [L[0], L[1] + g.bob, L[2], L[3] - 0.05, L[4], sin(t) * 0.07] }); }],
    attack: [6, (t) => {
      const k = keys(t, [[0, 0], [0.3, 1], [1, 1]]);
      const kick = t < 0.4 ? 0 : keys(t, [[0.4, 1], [0.8, 0.15], [1, 0]]);
      pose({ hy: -0.1 * k, bend: 0.12 - 0.12 * kick, turn: 0.12 * k, look: -0.12 * k, hz: -0.05 * kick, gun: L.map((v, i) => v + (A[i] - v) * k + [0, 0.03, -0.14, -0.2, 0, 0][i] * kick), fl: [-w - 0.02, 0, 0.26], fr: [w + 0.04, 0, -0.24] });
    }],
    hit: [2, (t) => pose({ bend: -0.3 * (1 - t), turn: 0.3 * (1 - t), hz: -0.08 * (1 - t), nod: -0.2 * (1 - t), gun: [L[0], L[1] + 0.06, L[2], L[3] - 0.4 * (1 - t), L[4], 0.3 * (1 - t)] })],
    die: [7, (t) => { const f = topple(t, 0.26, 0.62); pose({ ...f, bend: keys(t, [[0, -0.2], [0.35, 0.3], [1, 0]]), nod: -0.15 * f.up, look: 0.5 * f.up, fl: [-w - 0.1, 0.1 * f.up, 0.1 + 0.2 * f.up], fr: [w + 0.14, 0, -0.06], gun: [L[0] + 0.14 * f.up, L[1], L[2] - 0.06 * f.up, L[3], L[4] - 0.35 * f.up, 0.4 * f.up] }); }],
  };
}

/** Red-hooded machine priest: skull mask, blue lenses, ornate brass rifle. */
export function mechanicus() {
  const M = {
    red: mat("#cf2a26", "#971b22", { id: 10, pattern: 3, freq: 8 }), red2: mat("#b3221f", "#7d161d", { id: 11, pattern: 3, freq: 9 }), hood: mat("#e23a2c", "#a81f22", { id: 12, pattern: 3, freq: 7 }), dark: mat("#2f2c38", "#201d28", { id: 5 }), iron: mat("#6d7282", "#4b4f5e", { id: 13, gloss: 1 }),
    rib: mat("#575c6c", "#32353f", { id: 6, pattern: 1, freq: 17 }), brass: mat("#e0a038", "#a96c22", { id: 14, gloss: 1 }), wood: mat("#74432a", "#54301f", { id: 15 }), bone: mat("#d9d3c6", "#aaa294", { id: 16 }), lens: mat("#4fb6ff", "#bfe8ff", { id: 30, emit: 1 }), white: mat("#efe6d2", "#cfc2a6", { id: 17 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.78, a: 0.34, b: 0.35, w: 0.16, sole: 0.09 });
  put(hips, box(0.4, 0.2, 0.3, 0.06), M.dark);
  put(hips, box(0.46, 0.08, 0.36, 0.02), M.brass, [0, 0.1, 0]);
  // Split robe: panels leave the legs free
  put(hips, lathe([[0.21, 0.12], [0.26, -0.1], [0.36, -0.5], [0.33, -0.52], [0.23, -0.1], [0.19, 0.1]]), M.red2, [0, 0, -0.03], [0.12, 0, 0], [1, 0.96, 0.82]);
  put(hips, plate([[-0.14, 0.05], [0.14, 0.05], [0.17, -0.52], [0.08, -0.46], [0, -0.56], [-0.09, -0.46], [-0.16, -0.52]], 0.03), M.red, [0, 0.04, 0.24], [-0.16, 0, 0]);
  put(hips, plate([[-0.045, 0.02], [0.045, 0.02], [0.045, -0.3], [-0.045, -0.3]], 0.015), M.white, [0, 0.02, 0.285], [-0.17, 0, 0]);
  for (const L of legs) {
    put(L.top, cap(0.085, 0.18), M.rib, [0, -0.16, 0]);
    put(L.low, box(0.14, 0.13, 0.12, 0.04), M.iron, [0, 0, 0.05]);
    put(L.low, cap(0.07, 0.16), M.rib, [0, -0.16, 0]);
    put(L.low, plate([[-0.07, 0], [0.07, 0], [0.09, -0.24], [-0.09, -0.24]], 0.05), M.iron, [0, -0.07, 0.07], [-0.08, 0, 0]);
    put(L.end, box(0.18, 0.12, 0.31, 0.04), M.dark, [0, -0.03, 0.05]);
    put(L.end, box(0.17, 0.08, 0.1, 0.03), M.iron, [0, -0.045, 0.17]);
  }
  const chest = node(spine, [0, 0.36, 0]);
  put(chest, box(0.5, 0.46, 0.36, 0.13), M.red, [0, -0.02, 0]);
  put(chest, box(0.26, 0.32, 0.1, 0.03), M.iron, [0, -0.02, 0.18]);
  put(chest, ring(0.07, 0.022), M.brass, [0, 0.02, 0.24]);
  put(chest, ball(0.04), M.lens, [0, 0.02, 0.235]);
  for (const s of [-1, 1]) put(chest, tube([[s * 0.1, -0.13, 0.22], [s * 0.26, -0.16, 0.2], [s * 0.3, 0.02, 0.02], [s * 0.2, 0.12, -0.2]], 0.026), M.dark);
  put(chest, box(0.44, 0.42, 0.24, 0.05), M.iron, [0, 0.05, -0.27]);
  put(chest, cyl(0.1, 0.1, 0.36, 16), M.brass, [-0.14, 0.12, -0.42]);
  put(chest, cyl(0.02, 0.02, 0.62, 8), M.dark, [0.2, 0.48, -0.34], [-0.1, 0, -0.12]);
  put(chest, ring(0.07, 0.014), M.brass, [0.24, 0.78, -0.37]);
  put(chest, ball(0.03), M.lens, [0.24, 0.78, -0.37]);
  put(chest, tube([[0.14, 0.2, -0.36], [0.34, 0.42, -0.4], [0.42, 0.22, -0.2], [0.36, 0.0, -0.05]], 0.03), M.rib);
  // Shoulder cape
  put(chest, lathe([[0.12, 0.3], [0.3, 0.2], [0.42, 0.0], [0.44, -0.1], [0.4, -0.1], [0.28, 0.12], [0.1, 0.24]]), M.hood, [0, 0.03, -0.01], [0, 0, 0], [1, 1, 0.78]);
  const head = node(chest, [0, 0.36, 0.06]);
  put(head, shell(0.25, 0.68), M.hood, [0, 0.06, -0.03], [-0.62, 0, 0], [0.95, 1.08, 1.05]);
  put(head, cone(0.13, 0.26, 18), M.hood, [0, 0.2, -0.2], [-1.0, 0, 0]);
  put(head, ball(0.16, 0.17, 0.15), M.dark, [0, 0.03, 0.02]);
  put(head, ball(0.12, 0.13, 0.09), M.bone, [0, 0.03, 0.12]);
  put(head, box(0.13, 0.11, 0.09, 0.03), M.bone, [0, -0.09, 0.13]);
  put(head, box(0.11, 0.07, 0.02, 0.006), M.rib, [0, -0.1, 0.185]);
  for (const s of [-1, 1]) {
    put(head, cyl(0.055, 0.05, 0.07, 14), M.iron, [s * 0.065, 0.045, 0.185], [Math.PI / 2, 0, 0]);
    put(head, ball(0.042, 0.042, 0.03), M.lens, [s * 0.065, 0.045, 0.22]);
    put(head, tube([[s * 0.06, -0.11, 0.17], [s * 0.15, -0.2, 0.18], [s * 0.18, -0.26, 0.08]], 0.024), M.dark);
  }
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.31, 0.1, 0], 0.29, 0.29);
    put(A.top, lathe([[0, 0.08], [0.1, 0.03], [0.12, -0.14], [0.13, -0.27], [0, -0.28]]), M.red2);
    put(A.low, cap(0.06, 0.16), s > 0 ? M.iron : M.rib, [0, -0.13, 0]);
    put(A.low, ring(0.068, 0.018), M.brass, [0, -0.2, 0], [Math.PI / 2, 0, 0]);
    put(A.end, box(0.1, 0.12, 0.12, 0.03), M.dark);
    return A;
  });
  const gun = node(chest);
  put(gun, box(0.08, 0.12, 0.46, 0.03), M.wood, [0, 0, 0.12]);
  put(gun, plate([[0, 0.05], [0.3, 0.02], [0.36, -0.14], [0.26, -0.15], [0, -0.05]], 0.07), M.wood, [0, 0, -0.1], [0, Math.PI / 2, 0]);
  put(gun, box(0.085, 0.05, 0.07, 0.01), M.brass, [0, -0.06, -0.42]);
  put(gun, box(0.1, 0.12, 0.2, 0.02), M.brass, [0, 0.03, 0.02]);
  put(gun, cyl(0.03, 0.034, 0.7, 12), M.iron, [0, 0.045, 0.6], [Math.PI / 2, 0, 0]);
  for (const z of [0.38, 0.6, 0.8]) put(gun, ring(0.042, 0.016), M.brass, [0, 0.045, z]);
  put(gun, cyl(0.055, 0.045, 0.13, 14), M.brass, [0, 0.045, 0.97], [Math.PI / 2, 0, 0]);
  put(gun, ball(0.045, 0.05, 0.08), M.lens, [0, 0.12, 0.02]);
  put(gun, box(0.06, 0.16, 0.08, 0.02), M.iron, [0, -0.1, 0.16]);
  function pose(p) {
    stand({ bend: 0.12, fl: [-0.18, 0, 0.16], fr: [0.2, 0, -0.14], ...p });
    head.rotation.set((p.nod ?? 0) - (p.bend ?? 0.12) * 0.5, p.look ?? 0, 0);
    set(gun, p.gun ?? HOLD.low);
    arms[1].reach(at(gun, 0.02, -0.07, -0.08), [1, -0.8, -0.4], [0, p.gun?.[4] ?? -0.6, 0]);
    arms[0].reach(at(gun, -0.02, -0.06, 0.36), [-1, -0.8, 0], [0, p.gun?.[4] ?? -0.6, 0]);
  }
  return { root, anims: rifle(pose, 0.17, 0.26) };
}

/** Bloated psyker: bare brain-heavy head wired to a tall warp cannon on its back. */
export function caster() {
  const M = {
    skin: mat("#eba397", "#c9766f", { id: 10 }), skin2: mat("#f4b8a8", "#d58a80", { id: 11 }), vein: mat("#a8405a", "#7c2a46", { id: 12 }), dark: mat("#2d2d3a", "#1f1f29", { id: 5 }), coat: mat("#4a5578", "#343c58", { id: 13, pattern: 3, freq: 9 }), coat2: mat("#5a678e", "#414b6b", { id: 14, pattern: 3, freq: 8 }),
    iron: mat("#7b8294", "#565c6c", { id: 15, gloss: 1 }), rib: mat("#4e5364", "#2f323d", { id: 6, pattern: 1, freq: 16 }), brass: mat("#e0a038", "#a96c22", { id: 16, gloss: 1 }), hose: mat("#a5453a", "#752a2a", { id: 17 }), eye: mat("#c66bff", "#f0c8ff", { id: 30, emit: 1 }), warp: mat("#b45cff", "#ecc4ff", { id: 31, emit: 1 }), boot: mat("#3a3440", "#28232e", { id: 18 }),
  };
  const { root, hips, legs, spine, stand } = biped({ hip: 0.58, a: 0.25, b: 0.26, w: 0.19, sole: 0.1, splay: 0.35 });
  put(hips, ball(0.31, 0.22, 0.27), M.coat);
  put(hips, box(0.62, 0.1, 0.52, 0.04), M.boot, [0, 0.13, 0.01]);
  put(hips, plate([[-0.12, 0.04], [0.12, 0.04], [0.1, -0.36], [-0.1, -0.36]], 0.04), M.rib, [0, 0.04, 0.28], [-0.12, 0, 0]);
  put(hips, ring(0.06, 0.02), M.brass, [0, 0.13, 0.28]);
  for (const s of [-1, 1]) put(hips, plate([[-0.18, 0.08], [0.2, 0.08], [0.24, -0.36], [0.04, -0.3], [-0.14, -0.38]], 0.03), M.coat2, [s * 0.32, 0.04, -0.02], [0, s * Math.PI / 2, 0]);
  for (const L of legs) {
    put(L.top, cap(0.125, 0.12), M.coat2, [0, -0.1, 0]);
    put(L.low, lathe([[0, 0.05], [0.13, 0.0], [0.135, -0.12], [0.12, -0.2], [0, -0.2]]), M.boot);
    put(L.low, box(0.16, 0.12, 0.06, 0.03), M.iron, [0, -0.02, 0.12]);
    put(L.end, box(0.22, 0.15, 0.32, 0.06), M.boot, [0, -0.02, 0.05]);
    put(L.end, box(0.21, 0.08, 0.1, 0.03), M.iron, [0, -0.05, 0.19]);
  }
  const chest = node(spine, [0, 0.36, 0]);
  put(chest, ball(0.37, 0.32, 0.34), M.coat2, [0, -0.08, 0.03]);
  put(chest, box(0.5, 0.26, 0.14, 0.06), M.iron, [0, 0.02, 0.27], [-0.15, 0, 0]);
  put(chest, box(0.4, 0.1, 0.1, 0.03), M.rib, [0, -0.17, 0.33]);
  for (const s of [-1, 1]) { put(chest, ball(0.17, 0.16, 0.18), M.iron, [s * 0.38, 0.13, 0]); put(chest, ring(0.15, 0.025), M.brass, [s * 0.4, 0.07, 0], [Math.PI / 2, s * -0.35, 0]); }
  put(chest, ring(0.2, 0.055), M.iron, [0, 0.2, 0.1], [Math.PI / 2 - 0.35, 0, 0]);
  // Warp cannon standing on the back
  const pack = node(chest, [0, 0.05, -0.36]);
  put(pack, box(0.48, 0.5, 0.26, 0.05), M.dark);
  const can = node(pack, [0.14, 0.12, -0.02], [-0.06, 0, -0.1]);
  put(can, cyl(0.11, 0.13, 0.5, 18), M.iron, [0, 0.2, 0]);
  put(can, cyl(0.085, 0.09, 0.5, 18), M.dark, [0, 0.66, 0]);
  for (const y of [0.42, 0.56, 0.68]) put(can, ring(0.1, 0.022), y === 0.56 ? M.warp : M.brass, [0, y, 0], [Math.PI / 2, 0, 0]);
  put(can, cyl(0.125, 0.1, 0.16, 18), M.iron, [0, 0.94, 0]);
  const glow = put(can, cyl(0.095, 0.095, 0.02, 18), M.warp, [0, 1.025, 0]);
  put(can, box(0.07, 0.24, 0.09, 0.02), M.brass, [0.12, 0.3, 0.04]);
  put(pack, cyl(0.09, 0.09, 0.34, 14), M.brass, [-0.16, 0.2, -0.04]);
  put(pack, ball(0.09), M.warp, [-0.16, 0.38, -0.04]);
  // Head: skull swollen, pulsing, thrust forward
  const head = node(chest, [0, 0.34, 0.2]);
  put(head, ball(0.2, 0.19, 0.2), M.skin, [0, -0.02, 0.05]);
  const brain = node(head, [0, 0.13, -0.02]);
  put(brain, ball(0.28, 0.23, 0.29), M.skin2);
  for (const s of [-1, 1]) {
    put(brain, tube([[s * 0.04, 0.13, 0.2], [s * 0.1, 0.18, 0.1], [s * 0.07, 0.225, -0.03], [s * 0.15, 0.18, -0.14]], 0.02), M.vein);
    put(brain, tube([[s * 0.16, 0.04, 0.21], [s * 0.22, 0.1, 0.1], [s * 0.255, 0.07, -0.03]], 0.018), M.vein);
    put(head, ball(0.045, 0.034, 0.03), M.eye, [s * 0.085, 0.0, 0.235]);
    put(head, box(0.1, 0.035, 0.06, 0.012), M.skin, [s * 0.085, 0.045, 0.23], [0.2, 0, s * 0.35]);
    put(head, cyl(0.06, 0.06, 0.06, 14), M.iron, [s * 0.245, 0.04, 0.02], [0, 0, Math.PI / 2]);
  }
  put(head, ball(0.04, 0.05, 0.04), M.skin2, [0, -0.045, 0.255]);
  put(head, box(0.2, 0.1, 0.12, 0.03), M.iron, [0, -0.13, 0.17]);
  put(head, box(0.14, 0.05, 0.03, 0.008), M.rib, [0, -0.13, 0.235]);
  put(chest, tube([[0.1, 0.62, 0.12], [0.2, 0.86, -0.05], [0.24, 0.98, -0.28], [0.2, 0.86, -0.4]], 0.034), M.hose);
  put(chest, tube([[-0.26, 0.4, 0.2], [-0.42, 0.44, -0.02], [-0.34, 0.34, -0.3], [-0.16, 0.3, -0.42]], 0.028), M.hose);
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.38, 0.08, 0], 0.27, 0.27);
    put(A.top, lathe([[0, 0.08], [0.11, 0.03], [0.125, -0.12], [0.12, -0.26], [0, -0.27]]), M.coat);
    put(A.low, lathe([[0, 0.05], [0.1, 0], [0.115, -0.14], [0.1, -0.22], [0, -0.23]]), s < 0 ? M.rib : M.coat2);
    put(A.end, box(0.13, 0.12, 0.13, 0.04), M.dark);
    for (const k of [-1, 0, 1]) put(A.end, box(0.036, 0.05, 0.12, 0.015), M.iron, [k * 0.045, -0.02, 0.1], [0.2, k * -0.12, 0]);
    return A;
  });
  function pose(p) {
    stand({ bend: 0.16, fl: [-0.24, 0, 0.12], fr: [0.24, 0, -0.08], ...p });
    head.rotation.set((p.nod ?? 0) - (p.bend ?? 0.16) * 0.6, p.look ?? 0, 0);
    const b = 1 + (p.pulse ?? 0);
    brain.scale.set(b, b, b);
    glow.scale.setScalar(1 + (p.pulse ?? 0) * 3);
    arms[0].reach(p.l ?? [-0.42, -0.24, 0.32], [-1, -0.3, -0.5], [p.palm ?? -0.2, 0.2, 0]);
    arms[1].reach(p.r ?? [0.42, -0.24, 0.32], [1, -0.3, -0.5], [p.palm ?? -0.2, -0.2, 0]);
  }
  return { root, anims: {
    idle: [6, (t) => pose({ hy: sin(t) * 0.012, bend: 0.16 + sin(t) * 0.03, pulse: sin(t) * 0.03, l: [-0.42, -0.24 + sin(t) * 0.03, 0.32], r: [0.42, -0.24 + sin(t + 0.2) * 0.03, 0.32] })],
    walk: [8, (t) => { const g = gait(t, 0.21, 0.23, 0.15, 0.03); pose({ ...g, bend: 0.22, turn: cos(t) * -0.2, sway: sin(t) * -0.12, l: [-0.42, -0.24, 0.24 + cos(t) * -0.18], r: [0.42, -0.24, 0.24 + cos(t) * 0.18] }); }],
    attack: [6, (t) => {
      const k = keys(t, [[0, 0], [0.4, 1], [0.6, 1.15], [1, 0]]);
      const out = keys(t, [[0, 0], [0.4, 0], [0.55, 1], [0.8, 1], [1, 0]]);
      pose({ bend: 0.16 - 0.42 * k + 0.5 * out, nod: -0.2 * k + 0.2 * out, pulse: 0.13 * k, hy: 0.02 * k - 0.08 * out, palm: -0.9 * k, l: [-0.42 - 0.2 * k + 0.22 * out, -0.24 + 0.62 * k - 0.34 * out, 0.32 + 0.3 * out], r: [0.42 + 0.2 * k - 0.22 * out, -0.24 + 0.62 * k - 0.34 * out, 0.32 + 0.3 * out], fl: [-0.27, 0, 0.18], fr: [0.27, 0, -0.16] });
    }],
    hit: [2, (t) => pose({ bend: -0.25 * (1 - t), turn: -0.3 * (1 - t), hz: -0.08 * (1 - t), nod: -0.3 * (1 - t), l: [-0.55, 0.1, 0.3], r: [0.55, 0.0, 0.3] })],
    die: [7, (t) => { const f = topple(t, 0.42, 0.5); pose({ ...f, fall: f.fall * 0.86, bend: 0.1, nod: 0.3 * f.up, pulse: -0.1 * f.up, fl: [-0.3, 0.12 * f.up, 0.1 + 0.18 * f.up], fr: [0.32, 0, -0.04], l: [-0.42 - 0.3 * f.up, -0.24 + 0.35 * f.up, 0.32 - 0.2 * f.up], r: [0.42 + 0.3 * f.up, -0.24 + 0.2 * f.up, 0.32 - 0.24 * f.up] }); }],
  } };
}
