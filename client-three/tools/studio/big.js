import * as THREE from "three";
import { ball, box, cone, cyl, horn, lathe, mat, node, plate, put, ring, tube } from "./kit.js";
import { necrontyr } from "./necrontyr.js";

/** Things too large for the prop sheet: the gunship at both ends of a map, and the two invaders' landmarks. */
export function big() {
  const M = {
    blue: mat("#3f6fc4", "#2f57a3", { id: 10, gloss: 1 }), blue2: mat("#345fae", "#284a8c", { id: 11, gloss: 1 }), blue3: mat("#5585d8", "#416cb8", { id: 12, gloss: 1 }), steel: mat("#9aa0ae", "#6c7282", { id: 13, gloss: 1 }), gun: mat("#4a4955", "#302f3a", { id: 14, gloss: 1 }), dark: mat("#2a2833", "#1c1a24", { id: 5 }),
    rib: mat("#565966", "#33343f", { id: 6, pattern: 1, freq: 9 }), glass: mat("#7fa39a", "#567a76", { id: 15, gloss: 1 }), gold: mat("#e2a336", "#a86d20", { id: 16, gloss: 1 }), white: mat("#efe6d2", "#cfc2a6", { id: 17 }), red: mat("#b8211f", "#7c1320", { id: 18 }), scorch: mat("#5a4038", "#3b2a2a", { id: 19 }),
    burn: mat("#8ff0ff", "#e4fdff", { id: 30, emit: 1 }), lamp: mat("#8bf05a", "#d8ffb8", { id: 31, emit: 1 }), warm: mat("#ffcf6a", "#fff0b8", { id: 32, emit: 1 }), haz: mat("#f0b429", "#d3921a", { id: 20, pattern: 6, freq: 4 }),
    stone: mat("#4b3d4a", "#33283a", { id: 23 }), stone2: mat("#5d4c58", "#423545", { id: 24 }), brass: mat("#d99a3a", "#94591f", { id: 25, gloss: 1 }), bone: mat("#e9dcc0", "#c3ad86", { id: 26 }), hot: mat("#ff5a14", "#ffc23a", { id: 34, emit: 1, grain: 1.4 }), iron: mat("#767482", "#7a4a34", { id: 27, gloss: 1 }), cloth: mat("#8f1a22", "#5f1019", { id: 28, pattern: 3, freq: 6 }),
  };
  const root = node(null);
  const all = {};
  const add = (name, ...makers) => { all[name] = makers.map((make) => { const g = node(root); make(g); g.visible = false; return g; }); };
  const side = (pts, d) => plate(pts, d, 0.03).rotateY(-Math.PI / 2); // drawn as [z, y], thickness along x

  // --------------------------------------------------------------- gunship
  const ship = (leaving) => (at) => {
    const g = node(at, [0, 0, 0], [0, -0.82, 0]);
    // Hull: slab sides, sloped nose, raised spine
    put(g, side([[-2.9, 1.3], [-2.6, 0.75], [2.1, 0.75], [2.7, 1.0], [2.75, 1.35], [1.5, 2.1], [0.9, 2.3], [-1.9, 2.3], [-2.9, 2.05]], 1.45), M.blue);
    put(g, side([[-2.6, 0.9], [1.9, 0.9], [2.2, 1.25], [1.2, 1.85], [-2.5, 1.85]], 1.72), M.blue2);
    put(g, side([[-2.4, 2.28], [0.7, 2.28], [0.35, 2.62], [-2.1, 2.62]], 0.9), M.blue3);
    put(g, box(0.62, 0.1, 0.9, 0.03), M.rib, [0, 2.64, -0.3]);
    put(g, box(0.5, 0.12, 0.7, 0.03), M.gun, [0, 2.64, -1.35]);
    // Cockpit
    const pit = node(g, [0, 1.86, 1.78], [0.545, 0, 0]);
    put(pit, box(1.16, 0.12, 1.12, 0.04), M.blue3);
    for (const s of [-1, 1]) { put(pit, box(0.47, 0.1, 0.55, 0.02), M.glass, [s * 0.27, 0.05, -0.2]); put(pit, box(0.47, 0.1, 0.27, 0.02), M.glass, [s * 0.27, 0.05, 0.29]); put(g, box(0.05, 0.34, 0.6, 0.02), M.glass, [s * 0.74, 1.72, 1.28], [0.2, 0, 0]); }
    for (const s of [-1, 1]) put(g, plate([[0, 0], [s * 0.12, 0.08], [s * 0.42, 0.12], [s * 0.36, 0.0], [s * 0.2, -0.06], [s * 0.06, -0.14]], 0.05), M.gold, [0, 1.34, 2.78], [-0.35, 0, 0]);
    put(g, box(1.0, 0.22, 0.3, 0.05), M.steel, [0, 1.02, 2.66]);
    for (const s of [-1, 1]) { for (const k of [-1, 1]) put(g, cyl(0.055, 0.055, 0.66, 10), M.gun, [s * 0.3 + k * 0.08, 0.92, 2.95], [Math.PI / 2, 0, 0]); put(g, box(0.32, 0.22, 0.34, 0.05), M.gun, [s * 0.3, 0.92, 2.62]); }
    // Small fins by the nose
    for (const s of [-1, 1]) put(g, box(0.62, 0.09, 0.5, 0.03), M.blue3, [s * 1.12, 1.0, 1.75], [0, s * -0.3, s * -0.12]);
    // Omega on the flank
    for (const s of [-1, 1]) { const o = node(g, [s * 0.885, 1.45, 0.05], [0, s * Math.PI / 2, 0]); put(o, ring(0.23, 0.05, Math.PI * 1.35), M.white, [0, 0, 0], [0, 0, Math.PI * 0.83]); for (const k of [-1, 1]) put(o, box(0.2, 0.08, 0.05, 0.01), M.white, [k * 0.25, 0.2, 0]); }
    for (const s of [-1, 1]) {
      // Wing, engine, wingtip cannon
      put(g, plate([[0, 0.75], [s * 2.5, 0.35], [s * 2.95, 0.3], [s * 2.95, -0.75], [s * 2.4, -0.85], [0, -0.75]], 0.2, 0.03).rotateX(Math.PI / 2), M.blue, [s * 0.75, 2.02, -1.2], [0, 0, s * -0.1]);
      put(g, box(0.9, 0.06, 0.8, 0.02), M.blue3, [s * 2.75, 1.98, -1.25], [0, 0, s * -0.1]);
      put(g, box(0.16, 0.62, 1.4, 0.05), M.blue2, [s * 3.68, 1.66, -1.32]);
      put(g, box(0.06, 0.2, 0.62, 0.02), M.gold, [s * 3.78, 1.76, -1.3]);
      const e = node(g, [s * 1.55, 1.86, -1.1]);
      put(e, cyl(0.52, 0.56, 1.7, 26), M.blue, [0, 0, 0], [Math.PI / 2, 0, 0]);
      put(e, box(0.62, 0.2, 1.1, 0.05), M.blue3, [0, 0.5, -0.05]);
      put(e, lathe([[0.3, -0.05], [0.42, -0.12], [0.55, -0.08], [0.58, 0.08], [0.5, 0.2], [0.36, 0.24], [0.33, 0.1]]), M.steel, [0, 0, 0.88], [Math.PI / 2, 0, 0]);
      put(e, cyl(0.36, 0.36, 0.05, 24), M.dark, [0, 0, 0.93], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 9; i++) put(e, box(0.05, 0.34, 0.03, 0.01), M.steel, [Math.sin(i * 0.698) * 0.18, Math.cos(i * 0.698) * 0.18, 0.98], [0, 0.5, -i * 0.698]);
      put(e, ball(0.1), M.gold, [0, 0, 1.0]);
      put(e, cyl(0.46, 0.38, 0.62, 24), M.rib, [0, 0, -1.1], [Math.PI / 2, 0, 0]);
      put(e, cyl(0.34, 0.34, 0.04, 24), leaving ? M.burn : M.dark, [0, 0, -1.42], [Math.PI / 2, 0, 0]);
      if (leaving) put(e, horn([[0, 0, -1.4], [0, 0.0, -1.75], [0, 0.02, -2.15]], 0.27), M.burn);
      const c = node(g, [s * 3.35, 1.36, -0.9]);
      put(c, box(0.36, 0.3, 1.0, 0.06), M.gun);
      for (let i = 0; i < 5; i++) put(c, cyl(0.045, 0.045, 0.75, 8), M.steel, [Math.sin(i * 1.257) * 0.1, Math.cos(i * 1.257) * 0.1, 0.8], [Math.PI / 2, 0, 0]);
      put(c, ring(0.12, 0.035), M.gun, [0, 0, 1.05]);
      // Landing legs
      for (const z of [1.5, -1.7]) { put(g, box(0.16, 0.75, 0.2, 0.04), M.steel, [s * 0.66, 0.42, z], [0, 0, s * 0.16]); put(g, box(0.5, 0.12, 0.62, 0.04), M.gun, [s * 0.74, 0.06, z]); }
      put(g, box(0.09, 0.09, 0.09, 0.02), leaving ? M.lamp : M.warm, [s * 0.76, 1.12, 2.3]);
    }
    // Tail boom and split fin
    put(g, side([[-3.3, 1.55], [-1.9, 1.45], [-1.5, 2.6], [-2.3, 2.75], [-3.4, 3.7], [-4.0, 3.7], [-3.75, 2.6]], 0.34), M.blue2);
    for (const s of [-1, 1]) put(g, plate([[0, 0.42], [s * 1.4, 0.0], [s * 1.55, -0.5], [0, -0.4]], 0.13, 0.03).rotateX(Math.PI / 2), M.blue, [0, 3.62, -3.7], [0, 0, s * 0.36]);
    // Side door and ramp, toward the viewer
    put(g, box(0.1, 1.02, 1.0, 0.03), M.dark, [0.86, 1.3, 1.02]);
    put(g, box(0.06, 0.86, 0.8, 0.02), leaving ? M.lamp : M.scorch, [0.9, 1.3, 1.02]);
    for (const z of [0.5, 1.54]) put(g, box(0.14, 1.12, 0.09, 0.02), M.gold, [0.9, 1.3, z]);
    put(g, box(1.6, 0.09, 0.92, 0.02), M.rib, [1.6, 0.42, 1.02], [0, 0, -0.52]);
    for (const z of [0.55, 1.49]) put(g, box(1.62, 0.13, 0.07, 0.02), M.haz, [1.6, 0.45, z], [0, 0, -0.52]);
    if (!leaving) for (const [x, y, z, r] of [[0.3, 2.33, 0.4, 0.3], [-0.4, 2.3, -2.2, 0.36]]) put(g, ball(r, 0.03, r * 0.8), M.scorch, [x, y, z]);
  };
  add("ship", ship(false), ship(true));

  // ------------------------------------------------- Necron: stepped monolith
  add("monolith", ...necrontyr().monolith);

  // -------------------------------------------------- Chaos: burning war shrine
  add("shrine", (g) => {
    for (let i = 0; i < 3; i++) put(g, cyl(2.5 - i * 0.45, 2.7 - i * 0.45, 0.32, 8), i % 2 ? M.stone2 : M.stone, [0, 0.16 + i * 0.32, 0], [0, 0.39, 0]);
    put(g, cyl(0.85, 1.0, 0.7, 8), M.stone, [0, 1.25, 0]); put(g, cyl(0.72, 0.72, 0.08, 8), M.hot, [0, 1.62, 0]);
    for (const [x, h] of [[0, 1.3], [-0.35, 0.8], [0.36, 0.95]]) put(g, horn([[x, 1.55, 0.2], [x * 1.4, 1.55 + h * 0.5, 0.2], [x * 0.5 + 0.08, 1.55 + h, 0.2]], 0.3), M.hot);
    // The star behind the fire
    const s8 = node(g, [0, 3.55, -0.75]);
    for (let i = 0; i < 8; i++) put(s8, plate([[-0.11, 0.35], [0.11, 0.35], [0.11, 1.2], [0.32, 1.12], [0, 1.7], [-0.32, 1.12], [-0.11, 1.2]], 0.16, 0.02), i % 2 ? M.iron : M.brass, [0, 0, 0], [0, 0, (i * Math.PI) / 4]);
    put(s8, ring(0.62, 0.13), M.brass); put(s8, ball(0.3, 0.33, 0.26), M.bone, [0, 0, 0.08]); for (const k of [-1, 1]) { put(s8, ball(0.075), M.hot, [k * 0.11, 0.03, 0.3]); put(s8, horn([[k * 0.2, 0.18, 0.1], [k * 0.5, 0.3, 0.15], [k * 0.55, 0.62, 0.2]], 0.1), M.bone); }
    put(g, cyl(0.12, 0.16, 2.2, 8), M.iron, [0, 1.9, -0.8]);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.52; const [x, z] = [Math.sin(a) * 2.25, Math.cos(a) * 2.25];
      put(g, horn([[x, 0.2, z], [x * 1.25, 1.1, z * 1.25], [x * 1.0, 2.0, z * 1.0]], 0.24), M.stone2); put(g, ring(0.23, 0.05), M.brass, [x * 1.09, 0.6, z * 1.09], [Math.PI / 2, 0, 0]);
      put(g, ball(0.16, 0.18, 0.17), M.bone, [x * 0.7, 0.95, z * 0.72]); for (const k of [-1, 1]) put(g, ball(0.04), M.dark, [x * 0.7 + k * 0.06, 0.97, z * 0.72 + 0.14]);
      if (z > 0) put(g, tube([[x, 0.75, z], [x * 0.75, 0.45, z * 0.9 + 0.2], [x * 0.4, 0.7, z * 0.9]], 0.035), M.iron);
    }
    for (const s of [-1, 1]) { put(g, cyl(0.05, 0.05, 3.2, 8), M.iron, [s * 1.9, 1.7, -0.7]); put(g, plate([[-0.38, 0], [0.38, 0], [0.36, -1.5], [0.14, -1.25], [0, -1.65], [-0.18, -1.3], [-0.38, -1.55]], 0.03), M.cloth, [s * 1.9, 3.15, -0.62]); put(g, box(0.95, 0.08, 0.08, 0.02), M.iron, [s * 1.9, 3.18, -0.65]); }
  });

  const pose = (name) => (_, i) => { for (const list of Object.values(all)) for (const g of list) g.visible = false; all[name][i].visible = true; };
  return { root, anims: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, [v.length, pose(k)]])) };
}
