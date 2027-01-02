import { ball, box, cone, cyl, horn, keys, mat, node, plate, put, ring, sin } from "./kit.js";
import { eagle, seal, skull } from "./cardmodels.js";

/**
 * The reliquary chest: blue lacquer in gold bands, shut by a skull that spits out its seal.
 *   shut    waiting
 *   rattle  something inside wants out
 *   open    crouch, leap, the lid flies back, gold wells up
 *   looted  what is left afterwards
 *
 * A boss leaves the other one, `boss`: a third larger, black iron and blood-red plates between
 * ribs of bone, a horned skull on the lid and another for a lock.
 */
export function chest(boss = false) {
  const M = boss ? {
    blue: mat("#a81a22", "#6e0f18", { id: 10, gloss: 1 }), blue2: mat("#7c121b", "#4f0b13", { id: 11, gloss: 1 }), gold: mat("#4a4658", "#2f2c3b", { id: 12, gloss: 1 }), gold2: mat("#c98a35", "#8a5a1e", { id: 13, gloss: 1 }), iron: mat("#6b6878", "#454254", { id: 14, gloss: 1 }),
    dark: mat("#1d1621", "#120d16", { id: 5 }), velvet: mat("#3b2150", "#271436", { id: 15, pattern: 3, freq: 8 }), coin: mat("#ffc63a", "#e2932a", { id: 16, gloss: 1 }), coin2: mat("#ffe07a", "#f0ae38", { id: 17, gloss: 1 }), ruby: mat("#ff3b4a", "#c8182c", { id: 18, gloss: 1 }), jade: mat("#b45cff", "#7a24c4", { id: 19, gloss: 1 }),
    glow: mat("#ff8a2a", "#ffe08a", { id: 30, emit: 1, grain: 1.6 }), eye: mat("#ff3a1a", "#ffc04a", { id: 32, emit: 1 }), bone: mat("#eadfc6", "#bfae8a", { id: 20, gloss: 1 }),
  } : {
    blue: mat("#2f5fd0", "#2449a6", { id: 10, gloss: 1 }), blue2: mat("#2650b4", "#1d3d8c", { id: 11, gloss: 1 }), gold: mat("#f2b03a", "#c07f22", { id: 12, gloss: 1 }), gold2: mat("#ffd05a", "#d99a2c", { id: 13, gloss: 1 }), iron: mat("#565b6e", "#3c4052", { id: 14, gloss: 1 }),
    dark: mat("#231d2c", "#17121e", { id: 5 }), velvet: mat("#b3202c", "#7f1420", { id: 15, pattern: 3, freq: 8 }), coin: mat("#ffc63a", "#e2932a", { id: 16, gloss: 1 }), coin2: mat("#ffe07a", "#f0ae38", { id: 17, gloss: 1 }), ruby: mat("#ff3b4a", "#c8182c", { id: 18, gloss: 1 }), jade: mat("#4be39a", "#1f9e66", { id: 19, gloss: 1 }),
    glow: mat("#ffd23a", "#fff3a8", { id: 30, emit: 1, grain: 1.6 }), eye: mat("#ff5a1f", "#ffb03a", { id: 32, emit: 1 }),
  };
  const root = node(null);
  const stand = node(root);
  stand.scale.setScalar(boss ? 1.34 : 1);
  const g = node(stand, [0, 0, 0], [0, -0.36, 0]);
  const [W, D, H] = [1.62, 0.92, 0.62];

  // ---------------------------------------------------------------- body
  const body = node(g);
  put(body, box(W, H - 0.08, D, 0.05), M.blue, [0, H / 2 + 0.06, 0]);
  put(body, box(W + 0.1, 0.13, D + 0.1, 0.04), M.gold, [0, 0.12, 0]);
  put(body, box(W + 0.08, 0.1, D + 0.08, 0.035), M.gold, [0, H + 0.01, 0]);
  put(body, box(W - 0.16, 0.06, D - 0.16, 0.02), M.dark, [0, H + 0.045, 0]);
  for (const x of [-1, 1]) {
    put(body, box(0.15, H, D + 0.07, 0.03), M.gold, [x * 0.5, H / 2 + 0.05, 0]);
    for (const y of [0.24, 0.5]) put(body, ball(0.045), M.gold2, [x * 0.5, y, D / 2 + 0.04]);
    for (const z of [-1, 1]) {
      // Corner posts on clawed feet
      put(body, box(0.17, H + 0.03, 0.17, 0.045), M.gold, [x * (W / 2 - 0.03), H / 2 + 0.06, z * (D / 2 - 0.03)]);
      put(body, ball(0.13, 0.1, 0.15), M.gold2, [x * (W / 2), 0.07, z * (D / 2 + 0.02)]);
      for (const k of [-1, 0, 1]) put(body, cone(0.035, 0.13, 8), M.gold2, [x * (W / 2) + k * 0.07, 0.04, z * (D / 2 + 0.13)], [z * 1.9, 0, 0]);
    }
    // Inlay between the bands, and a ring to carry it by
    put(body, plate([[-0.13, 0], [0, 0.16], [0.13, 0], [0, -0.16]], 0.03, 0.01), M.gold2, [x * 0.68, 0.36, D / 2 + 0.01], [0, 0, 0], 0.62);
    put(body, box(0.05, 0.16, 0.2, 0.02), M.iron, [x * (W / 2 + 0.03), 0.42, 0]);
    put(body, ring(0.14, 0.032), M.iron, [x * (W / 2 + 0.09), 0.32, 0], [0, Math.PI / 2, 0]);
  }
  for (const x of [-1, 1]) put(body, box(0.3, 0.3, 0.04, 0.02), M.blue2, [x * 0.26, 0.34, D / 2 + 0.005]);

  if (boss) for (const x of [-1, 1]) {
    // Ribs grip the plates, tusks stand at the corners
    for (const k of [0.66, 0.34]) put(body, horn([[x * k, 0.66, D / 2 + 0.03], [x * (k + 0.02), 0.42, D / 2 + 0.11], [x * (k - 0.03), 0.16, D / 2 + 0.06]], 0.042), M.bone);
    put(body, horn([[x * (W / 2), 0.16, D / 2 + 0.06], [x * (W / 2 + 0.2), 0.24, D / 2 + 0.16], [x * (W / 2 + 0.24), 0.54, D / 2 + 0.16]], 0.075), M.bone);
  }

  // ---------------------------------------------------------------- hoard
  const hoard = node(g, [0, H + 0.02, 0]);
  put(hoard, ball(W * 0.42, 0.2, D * 0.36), M.coin, [0, 0, 0]);
  put(hoard, ball(W * 0.3, 0.27, D * 0.24), M.glow, [0, -0.02, 0.02]);
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4;
    const r = Math.sqrt((i + 0.5) / 40);
    const [x, z] = [Math.cos(a) * r * W * 0.4, Math.sin(a) * r * D * 0.36];
    put(hoard, cyl(0.075, 0.075, 0.022, 14), i % 3 ? M.coin : M.coin2, [x, 0.21 * Math.sqrt(1 - r * r * 0.85) + 0.02, z], [Math.sin(i * 1.7) * 0.7, 0, Math.cos(i * 2.3) * 0.7]);
  }
  for (const [x, y, z, m, s] of [[-0.4, 0.2, 0.18, M.ruby, 0.09], [0.36, 0.2, 0.2, M.jade, 0.085], [0.06, 0.27, 0.16, M.ruby, 0.07], [-0.12, 0.28, -0.05, M.jade, 0.07]]) put(hoard, ball(s, s * 0.85, s), m, [x, y, z]);
  // A goblet leaning out of the heap
  const cup = node(hoard, [0.5, 0.2, 0.0], [0.2, 0, -0.5]);
  put(cup, cyl(0.12, 0.06, 0.16, 16), M.gold2, [0, 0.2, 0]);
  put(cup, cyl(0.025, 0.025, 0.14, 8), M.gold, [0, 0.06, 0]);

  // ----------------------------------------------------------------- lid
  const lid = node(g, [0, H + 0.06, -D / 2]);
  const dome = (depth, height, w) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; pts.push([D / 2 - Math.cos(a) * depth, Math.sin(a) ** 0.8 * height]); }
    return plate([...pts, [D / 2 + depth, -0.02], [D / 2 - depth, -0.02]], w, 0.015).rotateY(-Math.PI / 2);
  };
  put(lid, dome(D / 2, 0.4, W), M.blue);
  for (const x of [-1, 1]) {
    put(lid, dome(D / 2 + 0.04, 0.445, 0.15), M.gold, [x * 0.5, 0, 0]);
    put(lid, dome(D / 2 + 0.05, 0.455, 0.13), M.gold, [x * (W / 2 - 0.02), 0, 0]);
    for (const a of [0.5, 1.05, 1.6]) put(lid, ball(0.042), M.gold2, [x * 0.5, Math.sin(a) ** 0.8 * 0.455, D / 2 + Math.cos(a) * (D / 2 + 0.045)]);
    put(lid, cyl(0.06, 0.06, 0.24, 12), M.iron, [x * 0.5, 0, -0.02], [0, 0, Math.PI / 2]);
  }
  put(lid, box(W + 0.08, 0.09, D + 0.08, 0.03), M.gold, [0, 0.02, D / 2]);
  put(lid, box(W - 0.2, 0.05, D - 0.18, 0.02), M.velvet, [0, -0.035, D / 2]);
  if (!boss) eagle(lid, [0, 0.33, D * 0.86], 0.4, M.gold2, [-0.62, 0, 0]);
  else {
    // The horned skull, and a row of spikes over each band
    const head = node(lid, [0, 0.4, D * 0.72], [-0.3, 0, 0]);
    skull(head, [0, 0, 0], 0.72);
    for (const s of [-1, 1]) {
      put(head, horn([[s * 0.15, 0.13, 0], [s * 0.42, 0.2, 0.02], [s * 0.58, 0.42, 0.04], [s * 0.52, 0.66, 0.06]], 0.085), M.iron);
      put(head, ring(0.085, 0.022), M.gold2, [s * 0.24, 0.155, 0], [0, Math.PI / 2, 0]);
      put(head, ball(0.05), M.eye, [s * 0.087, 0.0, 0.2]);
      for (const a of [0.75, 1.25, 1.8]) put(lid, cone(0.06, 0.24, 10), M.bone, [s * (W / 2 - 0.02), Math.sin(a) ** 0.8 * 0.455 + 0.09 * Math.sin(a), D / 2 + Math.cos(a) * (D / 2 + 0.13)], [Math.PI / 2 - a, 0, 0]);
    }
  }

  // ------------------------------------------------------- lock and seal
  const lock = node(g, [0, H - 0.05, D / 2 + 0.05]);
  put(lock, plate([[-0.2, 0.2], [0.2, 0.2], [0.24, 0], [0.13, -0.24], [0, -0.32], [-0.13, -0.24], [-0.24, 0]], 0.06, 0.02), M.gold, [0, 0, 0]);
  skull(lock, [0, 0.0, 0.1], 0.5);
  const eyes = [-1, 1].map((s) => put(lock, ball(0.034), M.eye, [s * 0.062, 0.0, 0.245]));
  if (boss) for (const s of [-1, 1]) put(lock, horn([[s * 0.1, 0.1, 0.08], [s * 0.26, 0.14, 0.1], [s * 0.3, 0.32, 0.1]], 0.045), M.bone);
  else seal(node(lock, [0.27, 0.06, 0.03]), [0, 0, 0], 0.62);

  const pose = ({ lidUp = 0, heap = 0, y = 0, tall = 1, wide = 1, rock = 0, off = 0, eye = 1 }) => {
    g.position.y = y;
    g.scale.set(wide, tall, wide);
    g.rotation.z = rock;
    lid.rotation.x = -lidUp;
    hoard.visible = lidUp > 0.02;
    hoard.scale.set(1, 0.4 + 0.9 * heap, 1);
    // The lock is blown off and comes to lie in front, face up
    const k = off;
    lock.position.set(-0.55 * k, H - 0.05 + Math.sin(Math.min(1, k) * Math.PI) * 0.75 - (H - 0.13) * k, D / 2 + 0.05 + 0.5 * k);
    lock.rotation.set(-1.45 * k - (k > 0 && k < 1 ? k * 6.28 : 0), 0, 0.5 * k);
    for (const e of eyes) e.visible = eye > 0;
  };
  const still = { lidUp: 1.95, heap: 0.05, off: 1, eye: 0 };
  return {
    root,
    anims: {
      shut: [1, () => pose({})],
      rattle: [8, (t) => { const k = Math.sin(t * Math.PI); pose({ rock: sin(t * 3) * 0.05 * k, lidUp: Math.abs(sin(t * 2)) * 0.17 * k, y: Math.abs(sin(t * 1.5)) * 0.05 * k, heap: 0 }); }],
      open: [14, (t) => pose({
        tall: keys(t, [[0, 1], [0.16, 0.8], [0.3, 1.16], [0.44, 0.92], [0.58, 1.03], [1, 1]]),
        wide: keys(t, [[0, 1], [0.16, 1.1], [0.3, 0.94], [0.44, 1.05], [1, 1]]),
        y: keys(t, [[0, 0], [0.18, 0], [0.32, 0.3], [0.44, 0], [1, 0]]),
        lidUp: keys(t, [[0, 0], [0.2, 0.05], [0.34, 1.5], [0.44, 2.2], [0.58, 1.82], [0.74, 1.98], [1, 1.95]]),
        heap: keys(t, [[0, 0], [0.3, 0.1], [0.46, 1.5], [0.66, 0.9], [1, 1]]),
        off: keys(t, [[0, 0], [0.22, 0], [0.62, 0.99], [1, 1]]),
        eye: t < 0.2 ? 1 : 0,
      })],
      looted: [1, () => pose(still)],
    },
  };
}
