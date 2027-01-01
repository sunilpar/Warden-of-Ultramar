import { ball, box, cap, cone, cyl, horn, keys, lathe, lerp, limb, mat, node, plate, put, ring, shell, sin, cos, tube } from "./kit.js";
import { ultraShield } from "./weapons.js";

/** Share of the walk a foot spends on the ground. Over half, so both are down for a moment. */
const PLANT = 0.54;
const REACH = 0.5;
const wrap = (t) => ((t % 1) + 1) % 1;
/** One foot of the march: peels off, swings through, then is put down hard and flat. */
function tread(t) {
  t = wrap(t);
  if (t < PLANT) return { z: lerp(REACH, -REACH, t / PLANT), y: t > 0.4 ? (t - 0.4) * 0.35 : 0, tip: t < 0.05 ? (t - 0.05) * 5 : t > 0.4 ? (t - 0.4) * 4.2 : 0 };
  const k = (t - PLANT) / (1 - PLANT);
  return {
    z: k < 0.8 ? -REACH + (2 * REACH + 0.04) * Math.sin((k / 0.8) * Math.PI * 0.5) ** 1.15 : lerp(REACH + 0.04, REACH, (k - 0.8) / 0.2),
    y: keys(k, [[0, 0.05], [0.32, 0.27], [0.66, 0.2], [1, 0]]),
    tip: keys(k, [[0, 0.6], [0.45, 0.1], [0.8, -0.3], [1, -0.25]]),
  };
}
/** Everything above the feet, for walking with or without the gun up. */
function march(t) {
  const beat = wrap(t * 2); // 0 = a boot lands
  const late = wrap(t * 2 - 0.16); // armour and pack arrive after the body
  const drop = (b) => keys(b, [[0, 0], [0.2, -1], [0.7, 0.55], [1, 0]]);
  const [a, b] = [tread(t), tread(t + 0.5)];
  return {
    hy: -0.075 + drop(beat) * 0.045, hx: -0.07 * sin(t + 0.02), hipTurn: cos(t) * 0.2, hipRoll: sin(t) * 0.07, sway: sin(t) * -0.09,
    fl: [-0.19, a.y, a.z, a.tip], fr: [0.19, b.y, b.z, b.tip], late: drop(late),
    shrug: 0.03 - drop(late) * 0.09, pack: drop(late) * 0.06,
  };
}

/** The skill learned from the Tyranids: armour gone, the whole forearm grown into a bare claw. */
export function bareClaw(low, end) {
  const H = { flesh: mat("#b8372f", "#7e1f28", { id: 21 }), shell: mat("#6d4690", "#452a63", { id: 22, gloss: 1, pattern: 2, freq: 9 }), shell2: mat("#83559f", "#5a3779", { id: 23, gloss: 1 }), talon: mat("#f3e6cc", "#c79a80", { id: 24, gloss: 1 }) };
  const brute = node(low);
  put(brute, lathe([[0, 0.12], [0.11, 0.08], [0.15, -0.04], [0.17, -0.14], [0.13, -0.26], [0, -0.3]]), H.flesh);
  for (let i = 0; i < 3; i++) {
    put(brute, shell(0.17 - i * 0.012, 0.5), i % 2 ? H.shell2 : H.shell, [0, 0.02 - i * 0.1, -0.05], [-1.2, 0, 0], [1, 1, 0.8]);
    put(brute, horn([[0, 0, 0], [0, 0.07, -0.12], [0, 0.2, -0.17]], 0.05), H.talon, [0, 0.0 - i * 0.1, -0.15]);
  }
  const claw = node(end);
  put(claw, ball(0.15, 0.12, 0.16), H.flesh, [0, 0, 0.03]);
  put(claw, shell(0.17, 0.5), H.shell, [0, 0.01, 0.0], [0.15, 0, 0], [1.05, 0.85, 1.15]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.085;
    const k = [0.86, 1.05, 1, 0.82][i];
    put(claw, ball(0.045), H.shell2, [x, 0.03, 0.14]);
    put(claw, horn([[x, 0.02, 0.13], [x * 1.5, 0.1, 0.13 + 0.17 * k], [x * 1.7, 0.05, 0.13 + 0.38 * k], [x * 1.5, -0.13, 0.13 + 0.55 * k]], 0.055), H.talon);
  }
  put(claw, horn([[0.12, -0.02, 0.02], [0.25, 0.0, 0.12], [0.26, -0.06, 0.27], [0.18, -0.12, 0.36]], 0.05), H.talon);
  return [brute, claw];
}

/** The player: heavy blue power armour, gold trim, boxy bolt rifle. */
export function marine() {
  const M = {
    blue: mat("#2f66ea", "#2450c4", { id: 10, gloss: 1 }), blue2: mat("#2a58cf", "#1f45a8", { id: 11, gloss: 1 }), blue3: mat("#3a74f2", "#2b5cdd", { id: 12, gloss: 1 }),
    gold: mat("#e8a834", "#b8741e", { id: 14, gloss: 1 }), dark: mat("#34323f", "#24222d", { id: 5 }), rib: mat("#4a4857", "#2c2a36", { id: 6, pattern: 1, freq: 16 }),
    steel: mat("#8b93a8", "#5f667c", { id: 15, gloss: 1 }), white: mat("#f3ecdc", "#d5cbb6", { id: 16 }), red: mat("#c4261f", "#8d1518", { id: 17 }),
    eye: mat("#ff3b22", "#ff7a3a", { id: 30, emit: 1 }), gun: mat("#3d3b49", "#292733", { id: 18, gloss: 1 }), blueGlow: mat("#7fe6ff", "#c8fbff", { id: 31, emit: 1 }),
    wax: mat("#b31d22", "#7d1016", { id: 19 }), paper: mat("#efe0b8", "#cdb98a", { id: 20 }),
    stone: mat("#8a7466", "#675449", { id: 25 }), stone2: mat("#6d5a55", "#4e3f42", { id: 26 }),
  };
  const root = node(null);
  const hips = node(root, [0, 0.92, 0]);
  put(hips, box(0.46, 0.2, 0.32, 0.07), M.dark, [0, -0.02, 0]);
  put(hips, box(0.52, 0.09, 0.37, 0.03), M.gold, [0, 0.09, 0]);
  put(hips, ball(0.075, 0.075, 0.04), M.white, [0, 0.09, 0.19]);
  put(hips, plate([[-0.11, 0.03], [0.11, 0.03], [0.07, -0.24], [0, -0.3], [-0.07, -0.24]], 0.05), M.blue, [0, 0, 0.19], [-0.12, 0, 0]);
  for (const s of [-1, 1]) {
    put(hips, box(0.13, 0.14, 0.1, 0.03), M.dark, [s * 0.27, 0.0, 0.08]);
    put(hips, box(0.05, 0.22, 0.012, 0.004), M.paper, [s * 0.2, -0.14, 0.2], [-0.15, 0, s * 0.12]);
    put(hips, ball(0.034, 0.034, 0.02), M.wax, [s * 0.19, -0.03, 0.21]);
  }
  // Legs
  const legs = [-1, 1].map((s) => {
    const L = limb(hips, [s * 0.19, -0.05, 0], 0.37, 0.4);
    put(L.top, lathe([[0, 0.05], [0.14, 0.04], [0.17, -0.1], [0.155, -0.28], [0.1, -0.36], [0, -0.38]]), M.blue2);
    put(L.top, box(0.1, 0.2, 0.05, 0.02), M.blue3, [s * 0.02, -0.15, 0.145]);
    put(L.low, ball(0.12, 0.13, 0.1), M.blue3, [0, 0.0, 0.08]);
    put(L.low, ball(0.045, 0.045, 0.03), M.gold, [0, 0.01, 0.17]);
    put(L.low, lathe([[0, 0], [0.105, -0.02], [0.135, -0.1], [0.19, -0.3], [0.21, -0.39], [0.19, -0.42], [0, -0.42]]), M.blue);
    put(L.low, plate([[-0.05, 0.02], [0.05, 0.02], [0.085, -0.3], [-0.085, -0.3]], 0.05), M.blue3, [0, -0.08, 0.165], [-0.24, 0, 0]);
    put(L.low, box(0.1, 0.2, 0.08, 0.03), M.dark, [0, -0.2, -0.17]);
    put(L.end, box(0.25, 0.13, 0.3, 0.05), M.blue2, [0, -0.04, 0.03]);
    put(L.end, box(0.23, 0.11, 0.16, 0.05), M.steel, [0, -0.05, 0.2]);
    put(L.end, box(0.24, 0.12, 0.12, 0.05), M.dark, [0, -0.05, -0.14]);
    return L;
  });
  // Torso
  const spine = node(hips, [0, 0.1, 0]);
  put(spine, cyl(0.24, 0.21, 0.24), M.rib, [0, 0.08, 0]);
  const chest = node(spine, [0, 0.36, 0]);
  put(chest, box(0.74, 0.48, 0.52, 0.19), M.blue, [0, 0, 0.01]);
  put(chest, box(0.6, 0.2, 0.16, 0.08), M.blue3, [0, 0.1, 0.22]);
  put(chest, box(0.36, 0.2, 0.1, 0.05), M.blue2, [0, -0.16, 0.24]);
  // Chest eagle
  for (const s of [-1, 1])
    put(chest, plate([[0, 0], [s * 0.1, 0.06], [s * 0.27, 0.09], [s * 0.25, 0.04], [s * 0.21, 0.035], [s * 0.2, -0.005], [s * 0.155, 0], [s * 0.14, -0.035], [s * 0.09, -0.025], [s * 0.02, -0.07]].sort(() => 0), 0.03, 0.008), M.gold, [0, 0.08, 0.32], [-0.08, s * 0.12, 0]);
  put(chest, ball(0.045, 0.07, 0.035), M.gold, [0, 0.09, 0.335]);
  put(chest, ring(0.2, 0.055), M.dark, [0, 0.24, 0.03], [Math.PI / 2 - 0.2, 0, 0]);
  for (const s of [-1, 1]) put(chest, tube([[s * 0.14, -0.12, 0.29], [s * 0.3, -0.2, 0.26], [s * 0.36, -0.05, 0.0]], 0.032), M.steel);
  // Head
  const head = node(chest, [0, 0.35, 0.1]);
  head.scale.setScalar(1.17);
  put(head, ball(0.185, 0.2, 0.205), M.blue3, [0, 0.03, 0]);
  put(head, box(0.05, 0.1, 0.36, 0.02), M.blue, [0, 0.19, -0.02], [-0.05, 0, 0]);
  put(head, box(0.27, 0.075, 0.12, 0.03), M.blue, [0, 0.055, 0.15], [0.15, 0, 0]);
  for (const s of [-1, 1]) {
    put(head, box(0.095, 0.048, 0.05, 0.014), M.eye, [s * 0.075, 0.0, 0.185], [0, s * 0.3, s * 0.3]);
    put(head, cyl(0.055, 0.055, 0.06, 16), M.dark, [s * 0.185, 0.0, 0.0], [0, 0, Math.PI / 2]);
    put(head, cyl(0.032, 0.036, 0.09, 12), M.steel, [s * 0.1, -0.12, 0.17], [Math.PI / 2, 0, s * -0.3]);
  }
  put(head, box(0.15, 0.13, 0.13, 0.03), M.blue2, [0, -0.085, 0.165]);
  put(head, box(0.1, 0.075, 0.03, 0.01), M.rib, [0, -0.09, 0.235]);
  // Shoulder plates
  const pads = [-1, 1].map((s) => {
    const p = node(chest, [s * 0.47, 0.15, -0.03], [0, 0, s * -0.32]);
    put(p, shell(0.29, 0.6), M.blue, [0, -0.02, 0], [0, 0, 0], [0.92, 0.98, 1.02]);
    const rim = Math.sin(Math.PI * 0.6) * 0.29;
    put(p, ring(rim, 0.034), M.gold, [0, -0.02 + Math.cos(Math.PI * 0.6) * 0.29 * 0.98, 0], [Math.PI / 2, 0, 0], [0.94, 1.04, 1]);
    // The inverted omega, wrapped on the outside of the plate
    const mark = node(p, [s * 0.0, 0, 0], [0, s * 0.95, 0]);
    put(mark, ring(0.08, 0.024, Math.PI * 1.35), M.white, [0, 0.02, 0.28], [-0.1, 0, Math.PI * 0.83]);
    for (const k of [-1, 1]) put(mark, box(0.085, 0.034, 0.03, 0.008), M.white, [k * 0.095, 0.1, 0.268], [-0.35, 0, 0]);
    return p;
  });
  // Backpack
  const pack = node(chest, [0, 0.1, -0.36]);
  put(pack, box(0.6, 0.52, 0.26, 0.07), M.blue2);
  put(pack, box(0.3, 0.42, 0.12, 0.04), M.rib, [0, -0.02, -0.12]);
  put(pack, box(0.24, 0.14, 0.2, 0.04), M.steel, [0, 0.27, -0.02]);
  for (const s of [-1, 1]) {
    put(pack, ball(0.175), M.blue3, [s * 0.36, 0.25, -0.03]);
    put(pack, cyl(0.11, 0.125, 0.12, 18), M.dark, [s * 0.4, 0.37, -0.06], [-0.35, 0, s * -0.3]);
    put(pack, ring(0.115, 0.022), M.gold, [s * 0.415, 0.425, -0.08], [Math.PI / 2 - 0.35, s * 0.3, 0]);
    put(pack, cyl(0.07, 0.09, 0.16, 14), M.steel, [s * 0.2, -0.26, -0.03]);
  }
  // Arms
  const arms = [-1, 1].map((s) => {
    const A = limb(chest, [s * 0.44, 0.1, 0.0], 0.3, 0.3);
    put(A.top, cap(0.105, 0.18), M.dark, [0, -0.14, 0]);
    A.plate = [
      put(A.low, ball(0.11), M.blue2, [0, 0, 0]),
      put(A.low, lathe([[0, 0], [0.1, -0.02], [0.135, -0.1], [0.145, -0.22], [0.12, -0.27], [0, -0.28]]), M.blue),
      put(A.low, ring(0.137, 0.018), M.gold, [0, -0.225, 0], [Math.PI / 2, 0, 0]),
      put(A.end, box(0.15, 0.15, 0.17, 0.05), M.dark, [0, 0, 0]),
      put(A.end, box(0.16, 0.08, 0.1, 0.03), M.blue2, [0, 0.05, 0.02]),
    ];
    return A;
  });
  // Bolt rifle: +Z is the muzzle
  const gun = node(chest);
  put(gun, box(0.15, 0.2, 0.56, 0.03), M.gun, [0, 0.03, 0.02]);
  put(gun, box(0.165, 0.075, 0.42, 0.02), M.gold, [0, 0.1, 0.06]);
  put(gun, box(0.1, 0.05, 0.3, 0.015), M.gun, [0, 0.16, 0.0]);
  put(gun, cyl(0.055, 0.055, 0.24, 14), M.steel, [0, 0.05, 0.4], [Math.PI / 2, 0, 0]);
  put(gun, box(0.13, 0.13, 0.12, 0.03), M.gun, [0, 0.05, 0.52]);
  put(gun, cyl(0.036, 0.036, 0.02, 12), M.dark, [0, 0.05, 0.585], [Math.PI / 2, 0, 0]);
  put(gun, box(0.1, 0.25, 0.14, 0.03), M.gun, [0, -0.16, 0.12], [-0.25, 0, 0]);
  put(gun, box(0.08, 0.17, 0.09, 0.03), M.dark, [0, -0.13, -0.17], [0.25, 0, 0]);
  put(gun, box(0.12, 0.15, 0.18, 0.04), M.gun, [0, 0.01, -0.32]);
  for (const s of [-1, 1]) put(gun, plate([[0, 0.03], [0.1, 0.045], [0.08, 0.0], [0, -0.03]], 0.01, 0.004), M.white, [s * 0.09, 0.02, 0.05], [0, s * -Math.PI / 2, 0]);
  // Swapped in for the skills that use them
  const [brute, claw] = bareClaw(arms[0].low, arms[0].end);
  const hammer = node(chest);
  put(hammer, cyl(0.035, 0.035, 1.05, 10), M.dark, [0, 0, 0.05], [Math.PI / 2, 0, 0]);
  put(hammer, box(0.3, 0.5, 0.3, 0.05), M.steel, [0, 0, 0.5]);
  put(hammer, box(0.33, 0.12, 0.33, 0.03), M.gold, [0, 0.0, 0.5]);
  for (const s of [-1, 1]) put(hammer, box(0.24, 0.05, 0.24, 0.02), M.blueGlow, [0, s * 0.26, 0.5]);
  // The power sword he falls on and rises by. Its origin is the grip, the blade hangs down -Y; it moves in root space
  const sword = node(root);
  const BLADE = 1.06;
  const edge = (w, top, tip) => [[-w * 0.82, top], [-w, top - 0.2], [-w * 0.94, tip + 0.24], [0, tip], [w * 0.94, tip + 0.24], [w, top - 0.2], [w * 0.82, top]];
  const stub = (w, top, end) => [[-w * 0.82, top], [-w, top - 0.2], [-w * 0.95, end], [w * 0.95, end], [w, top - 0.2], [w * 0.82, top]];
  const whole = [put(sword, plate(edge(0.1, -0.16, -0.16 - BLADE), 0.018, 0.004), M.blueGlow), put(sword, plate(edge(0.068, -0.14, -0.1 - BLADE), 0.05, 0.012), M.white)];
  // Drawn in anger it burns blue from end to end
  const lit = [put(sword, plate(edge(0.125, -0.16, -0.26 - BLADE), 0.02, 0.005), M.blueGlow), put(sword, plate(edge(0.08, -0.14, -0.14 - BLADE), 0.055, 0.012), mat("#3f9bff", "#1f63e0", { id: 32, emit: 1 }))];
  const shield = ultraShield(root);
  // In the ground: no tip, and the floor broken up around the blade
  const SUNK = 1.06;
  const stuck = [put(sword, plate(stub(0.1, -0.16, -SUNK), 0.018, 0.004), M.blueGlow), put(sword, plate(stub(0.068, -0.14, -SUNK), 0.05, 0.012), M.white)];
  const rubble = node(root);
  [[-0.13, 0.05, 0.075, 0.5], [-0.05, 0.1, 0.06, 2.2], [0.07, 0.09, 0.08, 1.2], [0.15, 0.0, 0.055, 2.9], [0.06, -0.09, 0.06, 0.2], [-0.09, -0.07, 0.065, 1.7]].forEach(([x, z, k, a], i) =>
    put(rubble, plate([[-k, 0], [-k * 0.5, k * 0.9], [k * 0.4, k * 1.1], [k, k * 0.3], [k * 0.8, 0]], k * 0.9, 0.01), i % 2 ? M.stone : M.stone2, [x, 0, z], [0.25, a, 0]));
  put(sword, plate([[-0.022, -0.2], [0.022, -0.2], [0.016, -0.78], [0, -0.86], [-0.016, -0.78]], 0.082, 0.004), M.steel);
  put(sword, cyl(0.036, 0.04, 0.27, 12), M.red, [0, 0.0, 0]);
  for (const y of [-0.07, 0.0, 0.07]) put(sword, ring(0.039, 0.011), M.gold, [0, y, 0], [Math.PI / 2, 0, 0]);
  put(sword, ball(0.068, 0.06, 0.068), M.gold, [0, 0.17, 0]);
  put(sword, ball(0.036, 0.036, 0.078), M.red, [0, 0.17, 0]);
  // Crossguard: the eagle with its wings out, the same from both sides
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      put(sword, plate([[0, -0.03], [s * (0.24 - i * 0.07), -0.026], [s * (0.34 - i * 0.085), 0.04], [s * (0.22 - i * 0.06), 0.026], [0, 0.03]], 0.085 - i * 0.014, 0.006), M.gold, [0, -0.145 - i * 0.045, 0], [0, 0, s * (0.16 - i * 0.3)]);
  put(sword, ball(0.062, 0.1, 0.07), M.gold, [0, -0.17, 0]);
  for (const z of [-1, 1]) put(sword, ball(0.03, 0.035, 0.02), M.red, [0, -0.16, z * 0.066]);

  // ---------------------------------------------------------------- pose
  const stance = 0.24;
  function pose(p) {
    root.position.set(0, p.lift ?? 0, p.back ?? 0);
    root.rotation.set(p.fall ?? 0, 0, p.roll ?? 0);
    hips.position.set(p.hx ?? 0, 0.9 + (p.hy ?? 0), p.hz ?? 0);
    hips.rotation.set(p.hipPitch ?? 0, p.hipTurn ?? 0, p.hipRoll ?? 0);
    spine.rotation.set(p.bend ?? 0.06, p.turn ?? 0, p.sway ?? 0);
    head.rotation.set(p.nod ?? 0, p.look ?? 0, 0);
    pads.forEach((k, i) => k.rotation.set(0, 0, (i ? -1 : 1) * (0.32 - (p.shrug ?? 0))));
    pack.rotation.set(p.pack ?? 0, 0, 0);
    const inv = hips.quaternion.clone().invert();
    [p.fl ?? [-stance, 0, 0.12], p.fr ?? [stance, 0, -0.1]].forEach((f, i) => {
      const v = hips.position.clone().set(f[0], f[1] + 0.11, f[2]).sub(hips.position).applyQuaternion(inv);
      legs[i].reach([v.x, v.y, v.z], [i ? 0.25 : -0.25, 0, 1], [(f[3] ?? 0) - (p.hipPitch ?? 0), i ? 0.2 : -0.2, 0]);
    });
    const g = p.gun ?? [0.06, -0.12, 0.42, 0.1, -0.75, 0.12];
    gun.position.set(g[0], g[1], g[2]);
    gun.rotation.set(g[3], g[4], g[5], "YXZ");
    gun.updateMatrix();
    const grip = (z, y, x = 0) => { const v = gun.position.clone().set(x, y, z).applyMatrix4(gun.matrix); return [v.x, v.y, v.z]; };
    const tool = p.tool ?? "gun";
    gun.visible = tool === "gun" || tool === "claw" || tool === "shield";
    claw.visible = brute.visible = tool === "claw";
    for (const m of arms[0].plate) m.visible = tool !== "claw";
    hammer.visible = tool === "hammer";
    sword.visible = tool === "sword";
    rubble.visible = sword.visible && p.stuck > 0.99;
    for (const m of whole) m.visible = !rubble.visible && !p.lit;
    for (const m of lit) m.visible = !!p.lit;
    shield.visible = tool === "shield";
    for (const m of stuck) m.visible = rubble.visible;
    /** From root space, where swords and shields are placed, to the chest the arms hang on. */
    const toChest = (g, q) => {
      for (const n of [hips, spine, chest]) n.updateMatrix();
      const v = g.position.clone().set(...q).applyMatrix4(hips.matrix.clone().multiply(spine.matrix).multiply(chest.matrix).invert());
      return [v.x, v.y, v.z];
    };
    if (tool === "shield") {
      const k = p.shield;
      shield.position.set(k[0], k[1], k[2]);
      shield.rotation.set(k[3], k[4], k[5], "YXZ");
      shield.updateMatrix();
      const v = shield.position.clone().set(0.04, 0.02, -0.12).applyMatrix4(shield.matrix);
      shield.position.set(k[0], k[1], k[2]);
      arms[0].reach(toChest(shield.clone(), [v.x, v.y, v.z]), [-1, -0.5, -0.2], [0, k[4], 0]);
      arms[1].reach(grip(-0.16, -0.12), [1, -0.7, -0.5], [g[3], g[4], 0]);
    } else if (tool === "hammer") {
      const k = p.hammer;
      hammer.position.set(k[0], k[1], k[2]);
      hammer.rotation.set(k[3], k[4], k[5], "YXZ");
      hammer.updateMatrix();
      const at = (z) => { const v = hammer.position.clone().set(0, 0, z).applyMatrix4(hammer.matrix); return [v.x, v.y, v.z]; };
      arms[1].reach(at(0.08), [1, -0.6, -0.2]);
      arms[0].reach(at(-0.32), [-1, -0.6, -0.2]);
    } else if (tool === "sword") {
      // Sword and hands are given in root space: the blade stays in the ground while he breathes
      const k = p.sword;
      rubble.position.set(k[0] + 0.05, 0, k[2] - 0.1);
      sword.position.set(k[0], k[1], k[2]);
      sword.rotation.set(k[3], k[4], k[5], "YXZ");
      const at = (q) => toChest(sword.clone(), q);
      arms[1].reach(at(k), p.poleR ?? [1, -0.5, -0.4], p.rotR ?? [0, 0, 0]);
      arms[0].reach(at(p.palm), [-1, -0.5, -0.1], p.rotL ?? [0, 0, 0]);
    } else {
      arms[1].reach(p.handR ?? grip(-0.16, -0.12), [1, -0.7, -0.5], [g[3], g[4], 0]);
      arms[0].reach(p.handL ?? grip(0.26, -0.08), [-1, -0.8, 0.1], p.rotL ?? [g[3], g[4], 0]);
    }
  }

  const aim = [0.16, 0.06, 0.5, 0, 0, 0];
  // Beaten: right knee and toes on the ground, left boot flat, the weight on the sword
  const DOWN = { stuck: 1, hy: -0.28, hz: -0.02, hipPitch: 0.1, hipTurn: 0.12, bend: 0.27, turn: -0.04, sway: -0.05, nod: 0.2, look: -0.06, shrug: -0.06, pack: 0.04, fl: [-0.27, 0, 0.36, 0], fr: [0.24, 0.2, -0.38, 1.15], sword: [0.5, 1.06, 0.5, 0.1, 0, 0.06], palm: [-0.3, 0.72, 0.5], rotL: [0.9, 0, 0.2] };
  const idle = { stuck: 0, hy: 0.012, hz: 0, hipPitch: 0, hipTurn: 0, bend: 0.07, turn: -0.08, sway: 0, nod: -0.03, look: 0.1, shrug: 0, pack: 0, fl: [-0.27, 0, 0.14, 0], fr: [0.27, 0, -0.12, 0] };
  /** Between whole poses: [[time, pose], ...] */
  const act = (t, list) => Object.fromEntries(Object.keys(list[0][1]).map((k) => [k, keys(t, list.map(([at, p]) => [at, p[k]]))]));
  const anims = {
    // Feet never move; the chest fills, then plates and gun follow
    idle: [8, (t) => pose({ hy: 0.012 + sin(t) * 0.008, bend: 0.07 + sin(t) * 0.022, turn: -0.08, shrug: sin(t - 0.12) * 0.045, pack: sin(t - 0.1) * -0.02, nod: -0.03 - sin(t) * 0.015, look: 0.1, fl: [-0.27, 0, 0.14], fr: [0.27, 0, -0.12], gun: [0.06, -0.12 + sin(t - 0.1) * 0.018, 0.42, 0.1, -0.75, 0.12] })],
    // A tank on legs: long even steps, weight rolled over each planted boot, head steady
    walk: [14, (t) => {
      const m = march(t);
      const turn = cos(t - 0.05) * -0.24;
      pose({ ...m, bend: 0.17 - m.late * 0.03, turn, look: -turn - cos(t) * 0.2, nod: -0.1 + m.late * 0.03,
        gun: [0.05 + cos(t - 0.08) * 0.03, -0.13 + m.late * 0.035, 0.42, 0.14, -0.72, 0.1 + sin(t - 0.08) * 0.05] });
    }],
    // Same legs, gun held on target: shooting on the move
    strafe: [14, (t) => {
      const m = march(t);
      pose({ ...m, hipTurn: m.hipTurn * 0.7, sway: m.sway * 0.5, bend: 0.13 - m.late * 0.02, turn: 0.2, look: -0.18, nod: -0.02, gun: [aim[0], aim[1] + m.late * 0.025, aim[2], 0, -0.2, 0] });
    }],
    // Coming to a halt: the mass rolls on over the front boot, then settles back
    halt: [4, (t) => {
      const k = keys(t, [[0, 1], [0.4, 0.35], [1, 0]]);
      pose({ hy: -0.005 - 0.075 * k, hz: 0.05 * k, bend: 0.09 + 0.17 * k, turn: -0.08, look: 0.1, nod: -0.1 * k, shrug: -0.02 + 0.1 * keys(t, [[0, 0], [0.4, 1], [1, 0]]), pack: 0.08 * k, fl: [-0.26, 0, 0.14 + 0.2 * k], fr: [0.26, 0.05 * k, -0.12 - 0.2 * k, 0.4 * k], gun: [0.06, -0.12 - 0.05 * k, 0.42, 0.1 + 0.12 * k, -0.75, 0.12] });
    }],
    // The kick goes through gun, shoulder and hips, and the back leg takes it
    shoot: [5, (t) => {
      const k = keys(t, [[0, 1], [0.25, 0.8], [1, 0]]);
      const body = keys(t, [[0, 0.7], [0.25, 1], [1, 0]]);
      pose({ hy: -0.05 - 0.03 * body, hz: -0.11 * body, bend: 0.13 - 0.27 * body, turn: 0.22 + 0.14 * body, nod: 0.06 * body, look: -0.2 - 0.12 * body, fl: [-0.25, 0, 0.3], fr: [0.28, 0, -0.32], pack: -0.05 * body,
        gun: [aim[0], aim[1] + 0.08 * k, aim[2] - 0.22 * k, -0.3 * k, -0.2, 0], shrug: body * 0.16 });
    }],
    // Reach back, tear across the body, drag the talons down
    slash: [8, (t) => {
      const a = keys(t, [[0, -0.3], [0.2, -1], [0.45, 1], [0.7, 1.05], [1, 0.1]]);
      const lunge = keys(t, [[0, 0], [0.2, -0.3], [0.45, 1], [0.7, 0.9], [1, 0]]);
      pose({ tool: "claw", hy: -0.09 - 0.1 * Math.max(0, lunge), hz: 0.12 * lunge, bend: 0.14 + 0.26 * lunge, turn: 0.95 * a, look: -0.6 * a, nod: -0.2 * lunge, shrug: 0.1 * Math.abs(a), fl: [-0.27, 0, 0.16 + 0.3 * Math.max(0, lunge)], fr: [0.28, 0, -0.3, 0.3 * Math.max(0, lunge)], gun: [0.44, -0.24, 0.08, 0.6, 0.2, 0],
        handL: keys(t, [[0, [-0.6, 0.1, 0.2]], [0.2, [-0.74, 0.46, -0.16]], [0.45, [-0.02, -0.02, 0.66]], [0.7, [0.24, -0.32, 0.5]], [1, [-0.42, -0.16, 0.4]]]),
        rotL: keys(t, [[0, [-0.5, -0.4, 0]], [0.2, [-1.1, -0.9, 0]], [0.45, [0.2, 0.5, 0.2]], [0.7, [0.8, 0.9, 0.3]], [1, [0.2, 0.1, 0]]]), handR: [0.54, -0.32, 0.12] });
    }],
    slam: [8, (t) => {
      const h = keys(t, [[0, [0.05, 0.2, 0.3, -0.7, 0, 0]], [0.3, [0.1, 0.5, 0.05, -2.3, 0, 0]], [0.5, [0, -0.1, 0.5, 0.75, 0, 0]], [0.8, [0, -0.14, 0.5, 0.82, 0, 0]], [1, [0.05, 0.0, 0.42, 0.1, 0, 0]]]);
      const c = keys(t, [[0, 0], [0.3, -0.35], [0.5, 0.62], [0.8, 0.62], [1, 0.15]]);
      pose({ tool: "hammer", hammer: h, hy: keys(t, [[0, -0.04], [0.3, 0.03], [0.5, -0.24], [0.8, -0.22], [1, -0.06]]), bend: c, nod: -c * 0.6, fl: [-0.27, 0, 0.32], fr: [0.28, 0, -0.3] });
    }],
    cast: [5, (t) => {
      const k = keys(t, [[0, 0], [0.3, 1], [0.7, 1], [1, 0.2]]);
      pose({ hy: -0.07 * k, bend: 0.06 - 0.1 * k, turn: -0.3 * k, look: 0.25 * k, fl: [-0.27, 0, 0.24], fr: [0.27, 0, -0.22], gun: [0.42, -0.22, 0.15, 0.6, 0.1, 0], handR: [0.5, -0.3, 0.16],
        handL: keys(k, [[0, [-0.48, -0.2, 0.3]], [1, [-0.24, 0.24, 0.6]]]), rotL: [-1.2 * k, 0, 0] });
    }],
    dash: [2, (t) => pose({ hy: -0.2, hz: 0.1, bend: 0.6 + t * 0.1, nod: -0.45, fl: [-0.2, 0.05, 0.45, -0.2], fr: [0.2, 0.18, -0.62, 1.0], gun: [0.12, -0.12, 0.42, -0.2, -0.45, 0.1] })],
    hit: [2, (t) => { const k = 1 - t; pose({ hy: -0.09 * k - 0.02, hz: -0.09 * k, bend: -0.3 * k, turn: 0.3 * k, nod: -0.25 * k, sway: 0.12 * k, fl: [-0.26, 0, 0.2], fr: [0.28, 0, -0.3], gun: [0.2, -0.02, 0.4, -0.35 * k, -0.6, 0.3 * k], shrug: 0.12 * k }); }],
    // The legs give way; he rams the sword into the floor and hangs on to it
    kneel: [8, (t) => {
      const hurt = { ...idle, hy: -0.05, hz: -0.1, bend: -0.2, turn: 0.22, sway: 0.1, nod: -0.25, shrug: 0.1, fl: [-0.27, 0, 0.3, 0], fr: [0.27, 0.05, -0.26, 0.15], sword: [0.68, 1.2, 0.2, -0.7, 0, 0.5], palm: [-0.62, 1.05, 0.34], rotL: [0, 0, 0] };
      const reel = { ...hurt, stuck: 0, hy: -0.13, hz: -0.06, bend: 0.1, turn: -0.1, nod: 0.1, fl: [-0.27, 0, 0.36, 0], fr: [0.26, 0.13, -0.34, 0.6], sword: [0.62, 1.55, 0.42, 0.0, 0, 0.1], palm: [-0.5, 1.0, 0.42] };
      const hitFloor = { ...DOWN, hy: -0.3, bend: 0.5, nod: 0.05, shrug: 0.1, pack: 0.14, sword: [0.5, 1.06, 0.5, 0.1, 0, 0.06], palm: [-0.34, 0.68, 0.52] };
      pose({ tool: "sword", ...act(t, [[0, hurt], [0.3, reel], [0.58, hitFloor], [0.72, hitFloor], [1, { ...DOWN, sword: DOWN.sword }]]) });
    }],
    knocked: [8, (t) => {
      const b = 0.5 - 0.5 * cos(t); // one heavy breath
      const late = 0.5 - 0.5 * cos(t - 0.1);
      pose({ tool: "sword", ...DOWN, bend: DOWN.bend - b * 0.09, nod: DOWN.nod + late * 0.05, shrug: DOWN.shrug + late * 0.13, pack: DOWN.pack - late * 0.05 });
    }],
    // Lifts his head, gets his feet under him, and shows the sky the blade
    rise: [8, (t, i) => {
      if (i === 7) return anims.idle[1](0);
      const wake = { ...DOWN, bend: 0.14, nod: -0.3, shrug: 0.08 };
      const push = { ...DOWN, hy: -0.2, hz: 0.06, bend: 0.36, nod: -0.25, fr: [0.26, 0.16, -0.3, 0.8] };
      const up = { ...idle, hy: 0.0, bend: -0.1, turn: 0.16, nod: -0.38, look: 0.0, shrug: 0.1, fl: [-0.28, 0, 0.24, 0], fr: [0.28, 0, -0.2, 0], sword: [0.62, 2.03, 0.1, -3.14, 0, 0.16], palm: [-0.64, 0.98, 0.16], rotL: [0, 0, 0] };
      const half = { ...up, hy: -0.08, bend: 0.1, nod: -0.25, fr: [0.28, 0.1, -0.24, 0.45], sword: [0.66, 1.5, 0.6, -1.7, 0, 0.1] };
      const ease = { ...up, ...idle, sword: [0.64, 1.14, 0.36, -0.9, 0, 0.3], palm: [-0.5, 1.05, 0.3] };
      pose({ tool: "sword", ...act(t, [[0, DOWN], [1 / 7, wake], [2 / 7, push], [3 / 7, half], [4 / 7, up], [5 / 7, { ...up, hy: 0.02, bend: -0.13 }], [6 / 7, ease]]) });
    }],
    // One flat cut from side to side with the whole body behind it. The blade is [hand, lift, yaw, roll]
    sword: [8, (t) => {
      const yaw = keys(t, [[0, 1.5], [0.15, 2.15], [0.42, -0.1], [0.58, -1.5], [0.76, -1.75], [1, -0.9]]);
      const go = keys(t, [[0, 0], [0.15, -0.35], [0.42, 1], [0.76, 0.95], [1, 0.1]]);
      const turn = keys(t, [[0, 0.5], [0.15, 0.95], [0.42, -0.35], [0.58, -0.95], [0.76, -1], [1, -0.3]]);
      const hand = keys(t, [[0, [0.72, 1.3, 0.2]], [0.15, [0.82, 1.5, -0.14]], [0.42, [0.2, 1.22, 0.78]], [0.58, [-0.26, 1.1, 0.68]], [0.76, [-0.34, 1.06, 0.58]], [1, [0.3, 1.1, 0.5]]]);
      const lunge = Math.max(0, go);
      pose({ tool: "sword", lit: true, stuck: 0, hy: -0.08 - 0.12 * lunge, hz: 0.14 * go, hipTurn: turn * 0.3, bend: 0.1 + 0.2 * lunge, turn: turn * 0.75, look: -turn * 0.8, nod: -0.16 * lunge, shrug: 0.08 * Math.abs(turn),
        fl: [-0.28, 0, 0.14 + 0.32 * lunge], fr: [0.3, 0, -0.3, 0.3 * lunge], sword: [...hand, -1.57 - 0.3 * (1 - lunge), yaw, 0], palm: keys(t, [[0, [-0.5, 1.15, 0.45]], [0.15, [-0.3, 1.25, 0.55]], [0.5, [-0.78, 1.1, -0.1]], [1, [-0.55, 1.05, 0.25]]]) });
    }],
    // Shield drawn back to the shoulder, then the whole weight goes through it
    bash: [7, (t) => {
      const k = keys(t, [[0, -0.4], [0.17, -1], [0.34, 1], [0.66, 1], [1, 0]]);
      const f = Math.max(0, k);
      pose({ tool: "shield", hy: -0.1 - 0.1 * f, hz: 0.24 * k, hipTurn: 0.2 * k, bend: 0.12 + 0.3 * f, turn: 0.55 * k, look: -0.45 * k, nod: -0.24 * f, shrug: 0.12 * f, fl: [-0.28, 0, 0.16 + 0.42 * f], fr: [0.3, 0, -0.34, 0.35 * f],
        gun: [0.46, -0.24, 0.02, 0.75, 0.25, 0], shield: [-0.3 + 0.24 * k, 1.2 + 0.04 * f, 0.58 + 0.42 * k, -0.06 - 0.1 * f, -0.3 * (1 - f), 0.06 * k] });
    }],
    // Behind the shield at a run
    charge: [8, (t) => {
      const m = march(t);
      pose({ ...m, tool: "shield", hy: m.hy - 0.12, hz: 0.1, bend: 0.5 - m.late * 0.03, turn: 0.35, look: -0.3, nod: -0.4, hipTurn: m.hipTurn * 0.8,
        gun: [0.44, -0.2, -0.04 + cos(t) * 0.1, 0.8, 0.2, 0], shield: [-0.1 + sin(t) * 0.03, 1.08 + m.late * 0.03, 0.9, -0.16, -0.08, sin(t) * 0.05] });
    }],
    die: [8, (t) => {
      const f = keys(t, [[0, 0], [0.15, -0.12], [0.6, -1.5], [0.72, -1.36], [0.85, -1.52], [1, -1.52]]);
      const up = keys(t, [[0, 0], [0.6, 1], [1, 1]]);
      pose({ fall: f, lift: up * 0.34, back: up * 0.75, hy: -0.05 - 0.08 * (1 - up), bend: keys(t, [[0, -0.2], [0.4, 0.3], [1, -0.05]]), nod: keys(t, [[0, -0.3], [0.5, 0.4], [1, -0.1]]), look: up * 0.4,
        fl: [-0.3, up * 0.1, 0.12 + up * 0.2, 0], fr: [0.34, up * 0.02, -0.1, 0], gun: [0.35 * up + 0.1, -0.1 - 0.1 * up, 0.42 - 0.1 * up, 0.2, -0.75 + 0.5 * up, 0.5 * up],
        handL: [-0.45 - 0.35 * up, 0.0 + 0.2 * up, 0.35 - 0.25 * up] });
    }],
  };
  return { root, anims };
}
