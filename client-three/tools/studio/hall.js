import * as THREE from "three";
import { Font } from "three/examples/jsm/loaders/FontLoader.js";
import { TTFLoader } from "three/examples/jsm/loaders/TTFLoader.js";
import { big } from "./big.js";
import { black, blue, bone, eagle, gold, gunmetal, hammerModel, rifle, seal, shieldModel, skull, steel } from "./cardmodels.js";
import { ball, box, cone, cyl, horn, lathe, mat, node, plate, put, ring, tube } from "./kit.js";

/*
 * The lobby: the embarkation deck of a strike cruiser, one big model drawn as one picture.
 * Places are given in world pixels of the map (x to the right, y down the screen) and heights in
 * studio units, 40 pixels each. `over` lists what people can stand behind, `solids` what they cannot walk through.
 */
export const HALL = { w: 1664, h: 960, unit: 40, pitch: 0.5, line: 300 };
const { w: W, h: H, unit: U, pitch: P, line: LINE } = HALL;
const fl = (x, y, h = 0) => [(x - W / 2) / U, h, (y - H) / U / Math.sin(P)];
const Z = (y) => fl(0, y)[2];

function dice(seed) { let s = seed * 9301 + 49297; return (a = 0, b = 1) => { s = (s * 1664525 + 1013904223) % 4294967296; return a + (s / 4294967296) * (b - a); }; }
let font;
export const loadFont = (bytes) => { font = new Font(new TTFLoader().parse(bytes)); };
/** Solid letters, centred. */
export function text(parent, str, size, deep, m, p, r = [0, 0, 0]) {
  const g = new THREE.ExtrudeGeometry(font.generateShapes(str, size), { depth: deep, bevelEnabled: true, bevelSize: size * 0.02, bevelThickness: size * 0.03, bevelSegments: 1, curveSegments: 5 });
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, 0);
  return put(parent, g, m, p, r);
}
/** A slab with an opening. */
const pierced = (outer, inner, d, bevel = 0.05) => {
  const v = (l) => l.map(([x, y]) => new THREE.Vector2(x, y));
  const s = new THREE.Shape(v(outer));
  s.holes.push(new THREE.Path(v(inner)));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -d / 2);
};
/** Pointed arch, feet at y = 0. */
const gothic = (w, h, foot, n = 9) => {
  const l = [[-w, 0], [-w, foot]];
  for (let i = 1; i <= n; i++) { const t = i / n; l.push([-w * (1 - t) ** 1.0 * (1 + 0.55 * t), foot + (h - foot) * (1 - (1 - t) ** 1.7)]); }
  return [...l, ...l.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
};

export function hall() {
  const M = {
    gold: gold(), steel: steel(), gun: gunmetal(), black: black(), blue: blue(), bone: bone(),
    iron: mat("#4a5468", "#384054", { id: 101 }), iron2: mat("#5c6880", "#465066", { id: 102, gloss: 1 }), deep: mat("#262b3d", "#1b1f2e", { id: 103 }), rust: mat("#8a5a3c", "#5f3b2a", { id: 104 }), pit: mat("#171522", "#11101a", { id: 105 }),
    slab: [mat("#8f7d70", "#7b6a60", { id: 110 }), mat("#857468", "#726258", { id: 111 }), mat("#998679", "#84736a", { id: 112 }), mat("#7c6c64", "#6a5b55", { id: 113 })],
    deck: [mat("#646d80", "#545c6f", { id: 114 }), mat("#5b6478", "#4c5467", { id: 115 }), mat("#6d768a", "#5b6477", { id: 116 })], grate: mat("#4a5063", "#2a2c3c", { id: 117, pattern: 1, freq: 5 }),
    haz: mat("#f2b52c", "#d8961c", { id: 118, pattern: 6, freq: 1.6 }), haz2: mat("#f2b52c", "#d8961c", { id: 119, pattern: 6, freq: 4 }), paint: mat("#e8dcc0", "#bfb196", { id: 120 }), bluepaint: mat("#3a62b8", "#30529c", { id: 121 }),
    wall: mat("#3b5268", "#2f4358", { id: 122 }), wall2: mat("#476480", "#39526b", { id: 123 }), wall3: mat("#2b3d50", "#223142", { id: 124 }), brass: mat("#d99a3a", "#94591f", { id: 125, gloss: 2 }), copper: mat("#c4703a", "#8d4524", { id: 126, gloss: 2 }),
    red: mat("#d8372a", "#a62522", { id: 127, gloss: 1 }), red2: mat("#a8241f", "#7b1a1c", { id: 128 }), orange: mat("#f07f2a", "#c95d1c", { id: 129, gloss: 1 }), teal: mat("#2aa39a", "#1d7c78", { id: 130, gloss: 1 }), cream: mat("#fff0cf", "#e6d0a2", { id: 131 }), yellow: mat("#ffcf24", "#e5ac18", { id: 132 }),
    cloth: mat("#2a57d0", "#1f43a8", { id: 133 }), cloth2: mat("#c42a2a", "#951d22", { id: 134 }), wood: mat("#94603a", "#6d4327", { id: 135, pattern: 2, freq: 5 }), olive: mat("#7d8a4a", "#626e38", { id: 136 }), tarp: mat("#b89a62", "#96794a", { id: 137 }), leather: mat("#7d4a2e", "#56311f", { id: 138 }), green: mat("#5aa83a", "#3f8030", { id: 139 }),
    cyan: mat("#5fe6ff", "#c8fbff", { id: 150, emit: 1 }), cyan2: mat("#2ab4e8", "#7fe6ff", { id: 151, emit: 1 }), warm: mat("#ffd36a", "#fff2c0", { id: 152, emit: 1 }), fire: mat("#ff8a24", "#ffd85a", { id: 153, emit: 1 }), hot: mat("#ff5a1c", "#ff9a30", { id: 154, emit: 1 }), lime: mat("#8bf05a", "#dcffb8", { id: 155, emit: 1 }), redlamp: mat("#ff4030", "#ff9a80", { id: 156, emit: 1 }), screen: mat("#38d8a8", "#0f6a5a", { id: 157, emit: 1, pattern: 1, freq: 9 }), screen2: mat("#ffa83a", "#8a4a10", { id: 158, emit: 1, pattern: 1, freq: 9 }), wax: mat("#f4e6c4", "#dcc698", { id: 159 }),
  };
  const root = node(null);
  const over = [];
  const lamps = [];
  const solids = [];
  const glows = [];
  /** Something that stands free: people in front of it cover it, people behind it are covered. */
  const stand = (x, y, r = [0, 0, 0], k = 1, feet = y) => { const g = node(root, fl(x, y), r); g.scale.setScalar(k); over.push({ g, feet }); return g; };
  const lamp = (x, y, h, radius, colour, power, seen = 1) => { lamps.push([...fl(x, y, h), radius, colour, power]); if (seen) glows.push({ p: fl(x, y, h), radius, colour, a: seen }); };
  const block = (x0, y0, x1, y1) => solids.push([x0, y0, x1, y1]);
  const disc = (x, y, r) => { for (let i = -r; i < r; i += 8) { const h = Math.sqrt(r * r - i * i) * Math.sin(P) * 1.02; solids.push([x + i, y - h, x + i + 8, y + h]); } };

  const flame = (g, x, y, z, k) => { put(g, horn([[x, y, z], [x - 0.05 * k, y + 0.3 * k, z], [x + 0.03 * k, y + 0.72 * k, z]], 0.17 * k), M.fire); put(g, horn([[x + 0.12 * k, y, z + 0.05], [x + 0.2 * k, y + 0.2 * k, z + 0.05], [x + 0.14 * k, y + 0.46 * k, z + 0.05]], 0.11 * k), M.hot); put(g, horn([[x - 0.12 * k, y, z + 0.05], [x - 0.2 * k, y + 0.2 * k, z + 0.05], [x - 0.13 * k, y + 0.4 * k, z + 0.05]], 0.1 * k), M.hot); };
  const candle = (g, x, y, z, h, r = 0.07) => { put(g, cyl(r, r * 1.08, h, 12), M.wax, [x, y + h / 2, z]); put(g, ball(r * 1.25, r * 0.4, r * 1.25), M.wax, [x, y + 0.02, z]); put(g, horn([[x, y + h, z], [x - 0.01, y + h + 0.1, z], [x + 0.015, y + h + 0.22, z]], 0.05), M.fire); };
  const candles = (g, seed, n, sx, sz, y = 0, tall = 0.7) => { const r = dice(seed); for (let i = 0; i < n; i++) candle(g, r(-sx, sx), y, r(-sz, sz), r(0.18, tall), r(0.055, 0.095)); };
  const omega = (g, p, k, m, r = [0, 0, 0], d = 0.07) => { const o = node(g, p, r); put(o, ring(0.42 * k, 0.1 * k, Math.PI * 1.36).scale(1, 1, d / (0.2 * k)), m, [0, 0, 0], [0, 0, Math.PI * 0.82]); for (const s of [-1, 1]) put(o, box(0.42 * k, 0.17 * k, d, 0.02), m, [s * 0.46 * k, 0.33 * k, 0]); return o; };
  const rivets = (g, pts, m = M.steel, r = 0.06) => { for (const p of pts) put(g, ball(r, r, r * 0.7), m, p); };
  const cable = (pts, r = 0.08, m = M.black) => put(root, tube(pts.map(([x, y, h = r]) => fl(x, y, h)), r, pts.length * 9), m);
  const banner = (g, p, w, h, m, sign) => {
    const b = node(g, p);
    put(b, cyl(0.06, 0.06, w * 2.5, 10), M.gold, [0, 0.06, 0], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) put(b, ball(0.11), M.gold, [s * w * 1.25, 0.06, 0]);
    put(b, plate([[-w, 0], [w, 0], [w * 0.98, -h * 0.9], [w * 0.62, -h], [w * 0.3, -h * 0.88], [0, -h * 1.06], [-w * 0.34, -h * 0.9], [-w * 0.6, -h * 1.02], [-w, -h * 0.86]], 0.05, 0.02), m, [0, 0, 0.03]);
    for (const s of [-1, 1]) put(b, plate([[-0.05, 0], [0.05, 0], [0.05, -h * 0.86], [-0.05, -h * 0.84]], 0.03, 0.01), M.gold, [s * (w - 0.12), -0.02, 0.08]);
    sign(b);
    return b;
  };

  // ------------------------------------------------------------- floor
  put(root, box(W / U + 4, 0.2, -Z(LINE - 60) + 6, 0.01), M.pit, [0, -0.36, Z(LINE - 60) / 2 + 2]);
  {
    const r = dice(5);
    const slab = (x0, y0, x1, y1, m, lift = 0) => { const [a, b] = [fl(x0, y0), fl(x1, y1)]; const g = 0.05; put(root, box(b[0] - a[0] - g, 0.3, b[2] - a[2] - g * 1.6, 0.045), m, [(a[0] + b[0]) / 2, -0.15 + lift, (a[2] + b[2]) / 2], [r(-0.004, 0.004), 0, r(-0.004, 0.004)]); };
    // Flagstones left and right, laid in uneven rows
    for (const [xa, xb] of [[40, 536], [1128, 1624]]) {
      for (let y = LINE; y < H + 20; ) {
        const dy = r(40, 62);
        for (let x = xa; x < xb - 4; ) { let dx = r(62, 128); if (xb - x - dx < 50) dx = xb - x; if (!(r() < 0.05 && dy > 46)) slab(x, y, x + dx, y + dy, M.slab[Math.floor(r(0, 4))], r(-0.03, 0.02)); else { slab(x, y, x + dx, y + dy, M.grate, -0.08); } x += dx; }
        y += dy;
      }
    }
    // The way to the ship: deck plates between two hazard strips
    for (let y = LINE - 60, i = 0; y < H + 20; y += 60, i++) for (let c = 0; c < 4; c++) { const x = 566 + c * 133; slab(x, y, x + 133, y + 60, (c === 1 || c === 2) && i % 4 === 1 ? M.grate : M.deck[Math.floor(r(0, 3))]); if (r() < 0.5) rivets(root, [[10, 8], [123, 8], [10, 52], [123, 52]].map(([a, b]) => fl(x + a, y + b, 0.0)), M.iron2, 0.07); }
    for (const x of [536, 1098]) for (let y = LINE - 60; y < H + 20; y += 120) slab(x, y, x + 30, y + 120, M.haz, 0.02);
    // Paint on the deck: the chapter's sign in a ring, worn through in places
    const mark = node(root, fl(832, 690, 0.012), [-Math.PI / 2, 0, Math.PI]); // the chapter wears its omega upside down
    put(mark, new THREE.RingGeometry(4.5, 4.8, 70), M.paint); put(mark, new THREE.RingGeometry(3.95, 4.1, 70), M.gold);
    put(mark, new THREE.RingGeometry(1.7, 2.45, 50, 1, Math.PI * 1.82, Math.PI * 1.36), M.paint, [0, 0.25, 0.004]);
    for (const s of [-1, 1]) { put(mark, plate([[0, 0], [s * 1.35, 0], [s * 1.35, 0.62], [s * 0.2, 0.62]], 0.004, 0), M.paint, [s * 1.12, -1.95, 0.004]); put(mark, plate([[s * 2.9, 0.3], [s * 3.7, 0.75], [s * 3.7, 0.2], [s * 2.9, -0.2]], 0.004, 0), M.paint, [0, 0, 0.004]); put(mark, plate([[s * 2.9, -0.5], [s * 3.6, -0.1], [s * 3.6, -0.6], [s * 2.8, -1.0]], 0.004, 0), M.paint, [0, 0, 0.004]); }
    for (let i = 0; i < 3; i++) put(root, plate([[-0.9, 0], [0, 0.9], [0.9, 0], [0.9, -0.5], [0, 0.4], [-0.9, -0.5]], 0.01, 0), M.yellow, fl(832, 560 - i * 26, 0.01), [-Math.PI / 2, 0, 0]);
    // Brass inlay round the hall's edges, and scorch
    for (const x of [66, 1598]) put(root, box(0.16, 0.05, -Z(LINE + 40), 0.01), M.brass, [fl(x, 0)[0], 0.02, Z(LINE + 40) / 2]);
  }

  // --------------------------------------------------------- back wall
  const wz = Z(LINE);
  const top = 9.2;
  const [ow, oh, of] = [7.6, 7.5, 3.6];
  {
    const w = node(root, [0, 0, wz]);
    put(w, pierced([[-22, 0], [22, 0], [22, top], [-22, top]], gothic(ow, oh, of).map(([x, y]) => [x, y + 0.001]), 0.8), M.wall, [0, 0, -0.7]);
    // The frame of the hangar mouth: gold on steel on hazard stripes
    put(w, pierced(gothic(ow + 1.15, oh + 1.0, of), gothic(ow + 0.45, oh + 0.4, of), 0.7), M.iron2, [0, 0, 0.0]);
    put(w, pierced(gothic(ow + 0.5, oh + 0.45, of), gothic(ow, oh, of), 1.1), M.haz, [0, 0, -0.1]);
    put(w, pierced(gothic(ow + 1.42, oh + 1.24, of), gothic(ow + 1.15, oh + 1.0, of), 0.95), M.gold, [0, 0, 0.05]);
    const pts = gothic(ow + 0.8, oh + 0.7, of);
    rivets(w, pts.filter((_, i) => i % 1 === 0).map(([x, y]) => [x, y, 0.42]), M.gold, 0.13);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { put(w, box(0.3, 0.42, 0.24, 0.05), M.black, [s * (ow + 0.8), 0.7 + i * 0.85, 0.42]); put(w, box(0.18, 0.26, 0.2, 0.05), M.warm, [s * (ow + 0.8), 0.7 + i * 0.85, 0.5]); }
    const key = node(w, [0, oh + 0.75, 0.7]);
    eagle(key, [0, -0.1, 0], 2.1, M.gold); skull(key, [0, 0.5, 0.35], 1.5);
    // Sill of the mouth and the deck beyond it
    put(w, box(ow * 2, 0.24, 0.7, 0.04), M.haz, [0, 0.02, -0.4]);
    for (let i = 0; i < 9; i++) put(w, box(0.5, 0.1, 0.5, 0.03), M.warm, [-6.6 + i * 1.65, 0.12, -0.4]);
    // Columns
    const column = (x, k = 1) => {
      const c = node(w, [x, 0, 0.25]);
      put(c, box(1.5, 0.7, 1.3, 0.08), M.iron2, [0, 0.35, 0]); put(c, box(1.25, 0.3, 1.1, 0.06), M.gold, [0, 0.82, 0]);
      put(c, box(0.95, top - 0.6, 0.7, 0.08), M.wall2, [0, top / 2, 0]);
      for (const s of [-1, 0, 1]) put(c, cyl(0.17, 0.17, top - 1.8, 14), M.wall2, [s * 0.36, top / 2, 0.36]);
      for (const y of [2.7, 5.2]) { put(c, box(1.2, 0.24, 1.1, 0.05), M.gold, [0, y, 0.05]); }
      skull(c, [0, 2.75, 0.66], 0.75);
      put(c, box(0.42, 1.05, 0.2, 0.06), M.black, [0, 4.0, 0.5]); put(c, box(0.26, 0.86, 0.2, 0.05), k > 0 ? M.warm : M.cyan, [0, 4.0, 0.56]);
      put(c, lathe([[0, 0], [0.5, 0], [0.62, 0.3], [0.8, 0.5], [0.8, 0.7], [0, 0.7]]), M.gold, [0, top - 1.4, 0.2]);
      put(c, box(1.7, 0.75, 1.4, 0.06), M.wall2, [0, top - 0.35, 0.1]);
    };
    for (const x of [-20.0, -15.2, -10.4, 10.4, 15.2, 20.0]) column(x, Math.abs(x) === 15.2 ? 0 : 1);
    put(w, box(44, 0.3, 1.0, 0.05), M.iron2, [0, top - 1.75, -0.1]); put(w, box(44, 0.22, 1.25, 0.05), M.gold, [0, top + 0.1, 0]);
    // Bays
    for (const [x, kind] of [[-17.6, "pipes"], [-12.8, "cog"], [12.8, "arms"], [17.6, "pipes"]]) {
      put(w, pierced(gothic(1.75, 6.3, 4.4), gothic(1.45, 5.9, 4.3), 0.4), M.gold, [x, 0.5, 0.05]);
      put(w, plate(gothic(1.45, 5.9, 4.3), 0.1), M.wall3, [x, 0.5, -0.12]);
      if (kind === "pipes") { for (let i = 0; i < 6; i++) { const m = [M.copper, M.brass, M.iron2][i % 3]; const px = x - 1.1 + i * 0.44; put(w, cyl(0.16, 0.16, 5.0 - Math.abs(i - 2.5) * 0.35, 14), m, [px, 2.6, 0.2]); for (const y of [1.2, 3.4]) put(w, cyl(0.22, 0.22, 0.2, 14), M.gold, [px, y + (i % 2) * 0.4, 0.2]); } put(w, ring(0.42, 0.075), M.red, [x + 0.3, 2.35, 0.62]); for (let i = 0; i < 3; i++) put(w, box(0.8, 0.09, 0.07, 0.02), M.red, [x + 0.3, 2.35, 0.62], [0, 0, i * 1.047]); }
    }
    // Cloth: over the bays beside the mouth
    for (const s of [-1, 1]) banner(w, [s * 12.8, 6.9, 0.75], 1.15, 3.1, M.cloth, (b) => { omega(b, [0, -1.25, 0.14], 1.35, M.cream); text(b, s < 0 ? "COURAGE" : "HONOUR", 0.36, 0.04, M.gold, [0, -2.35, 0.1]); });
    for (const s of [-1, 1]) seal(w, [s * 10.4 + 0.5, 2.3, 1.0], 1.2);
    // A loose conduit along the wall
    for (const [a, b, y, m] of [[-21.5, -9.3, 1.25, M.copper], [9.3, 21.5, 1.4, M.iron2]]) { put(w, cyl(0.15, 0.15, b - a, 14), m, [(a + b) / 2, y, 0.95], [0, 0, Math.PI / 2]); for (let x = a + 1; x < b; x += 2.1) put(w, box(0.18, 0.46, 0.5, 0.04), M.gun, [x, y, 0.85]); }
  }
  block(0, 0, W, LINE + 18);
  lamp(832, LINE - 40, 5, 17, "#ff7a30", 0.95, 0);
  lamp(650, LINE - 20, 3, 9, "#ff8a3a", 0.5, 0); lamp(1014, LINE - 20, 3, 9, "#ff8a3a", 0.5, 0);

  // --------------------------------------------------------- side walls
  for (const s of [-1, 1]) {
    const x = (s * (W / 2 - 26)) / U;
    put(root, box(1.5, 2.6, -Z(LINE - 10), 0.08), M.wall2, [x, 1.2, Z(LINE - 10) / 2]);
    put(root, box(1.7, 0.24, -Z(LINE - 10), 0.05), M.gold, [x, 2.6, Z(LINE - 10) / 2]);
    put(root, box(1.0, 0.24, -Z(LINE - 10), 0.05), M.wall3, [x, 2.72, Z(LINE - 10) / 2]);
    for (let y = LINE + 60; y < H; y += 118) { put(root, box(1.9, 3.1, 1.2, 0.08), M.iron2, fl(W / 2 + x * U, y, 1.5)); put(root, box(2.0, 0.2, 1.35, 0.04), M.gold, fl(W / 2 + x * U, y, 3.1)); put(root, box(0.6, 0.36, 0.6, 0.05), M.warm, fl(W / 2 + x * U, y, 3.32)); lamp(W / 2 + x * U - s * 14, y, 3.4, 3.2, "#ffa04a", 0.4, 0.5); }
  }
  block(0, 0, 58, H); block(W - 58, 0, W, H);

  // --------------------------------------------------- ship on its pad
  {
    const [px, py] = [832, 436];
    const pad = node(root, fl(px, py));
    put(pad, cyl(6.1, 6.3, 0.16, 12), M.iron, [0, 0.07, 0], [0, 0.26, 0]); put(pad, cyl(5.7, 5.7, 0.05, 48), M.deck[1], [0, 0.17, 0]);
    put(pad, new THREE.RingGeometry(5.0, 5.45, 60).rotateX(-Math.PI / 2), M.haz, [0, 0.205, 0]);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.26; put(pad, cyl(0.17, 0.2, 0.16, 12), M.gun, [Math.sin(a) * 5.85, 0.2, Math.cos(a) * 5.85]); put(pad, ball(0.13), i % 2 ? M.redlamp : M.lime, [Math.sin(a) * 5.85, 0.32, Math.cos(a) * 5.85]); }
    const s = big();
    s.anims.ship[1](0, 0);
    const g = stand(px, py, [0, 0, 0], 1.16, py + 34);
    g.position.y = 0.2;
    g.add(s.root);
    block(px - 152, py - 60, px + 60, py + 30); block(px - 80, py - 60, px + 168, py + 18);
    lamp(px + 70, py + 20, 1.7, 3.4, "#ffc36a", 1.1, 0.7);
    // Fuel line, trolley and tools
    cable([[622, 498, 0.5], [650, 505, 0.3], [690, 480, 0.3], [735, 470, 0.35], [762, 452, 1.5]], 0.11, M.black);
    const t = stand(608, 500, [0, 0.3, 0]);
    put(t, box(1.5, 0.16, 0.9, 0.05), M.gun, [0, 0.42, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) put(t, cyl(0.2, 0.2, 0.14, 14), M.black, [a * 0.55, 0.2, b * 0.42], [Math.PI / 2, 0, 0]);
    for (const x of [-0.36, 0.36]) { put(t, cyl(0.3, 0.3, 1.25, 18), M.orange, [x, 1.1, 0]); put(t, ball(0.3, 0.2, 0.3), M.orange, [x, 1.72, 0]); put(t, cyl(0.09, 0.09, 0.2, 10), M.gold, [x, 1.96, 0]); put(t, cyl(0.315, 0.315, 0.16, 18), M.cream, [x, 1.2, 0]); }
    put(t, tube([[0.7, 0.5, 0], [1.0, 1.0, 0], [1.05, 1.6, 0]], 0.05), M.steel);
    block(584, 486, 634, 512);
  }

  // --------------------------------------------------- marquee: DEPLOY
  {
    const g = stand(1086, 520, [0, -0.12, 0]);
    put(g, cyl(0.7, 0.85, 0.24, 8), M.gun, [0, 0.12, 0]); for (const s of [-1, 1]) put(g, cyl(0.09, 0.11, 3.0, 12), M.steel, [s * 0.95, 1.7, 0]);
    put(g, box(2.7, 0.2, 0.7, 0.05), M.gun, [0, 0.2, 0]);
    const b = node(g, [0, 3.35, 0.1], [0, 0, 0.05]);
    put(b, plate([[-1.9, -0.72], [1.9, -0.72], [1.9, 0.72], [-1.9, 0.72], [-2.2, 1.0], [-3.1, 0], [-2.2, -1.0]], 0.34, 0.06), M.red);
    put(b, plate([[-1.7, -0.55], [1.72, -0.55], [1.72, 0.55], [-1.7, 0.55]], 0.1, 0.02), M.black, [0, 0, 0.2]);
    text(b, "DEPLOY", 0.86, 0.12, M.cream, [0.02, 0, 0.27]);
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) put(b, ball(0.085), i % 2 ? M.warm : M.fire, [-1.8 + i * 0.3, s * 0.64, 0.26]);
    put(b, plate([[-0.32, 0.4], [-0.32, -0.4], [-0.85, 0]], 0.08, 0.02), M.yellow, [-1.95, 0, 0.24]);
    skull(b, [0.0, 1.02, 0.12], 0.8); for (const s of [-1, 1]) put(b, plate([[0, 0], [s * 1.0, 0.3], [s * 0.86, 0.06], [s * 1.1, 0.02], [s * 0.7, -0.12]], 0.08, 0.02), M.gold, [s * 0.2, 0.98, 0.05]);
    seal(g, [1.0, 2.3, 0.14], 0.9);
    block(1040, 508, 1132, 530);
    lamp(1086, 530, 3.3, 5.5, "#ffb04a", 1.0, 0.55);
  }

  // ------------------------------------------------------- hololith: co-op
  {
    const [x, y] = [360, 560];
    const g = stand(x, y, [0, 0.2, 0], 1, y + 30);
    put(g, cyl(3.1, 3.3, 0.22, 8), M.iron, [0, 0.11, 0]); put(g, cyl(2.95, 2.95, 0.06, 8), M.brass, [0, 0.24, 0]);
    put(g, lathe([[0, 0], [1.6, 0], [1.75, 0.2], [1.3, 0.5], [1.2, 0.95], [1.7, 1.25], [0, 1.25]]), M.gun, [0, 0.22, 0]);
    for (let i = 0; i < 8; i++) { const a = i * 0.7854 + 0.3927; const n = node(g, [Math.sin(a) * 1.6, 0.9, Math.cos(a) * 1.6], [0, a, 0]); put(n, box(0.9, 0.66, 0.3, 0.05), M.blue, [0, 0, 0], [-0.4, 0, 0]); put(n, box(0.5, 0.26, 0.1, 0.03), i % 2 ? M.cyan2 : M.screen2, [0, 0.03, 0.17], [-0.4, 0, 0]); put(n, box(0.12, 1.1, 0.42, 0.04), M.gold, [0.62, 0.02, -0.05], [-0.4, 0.39, 0]); }
    put(g, cyl(2.25, 2.1, 0.3, 8), M.iron2, [0, 1.6, 0]); put(g, cyl(2.32, 2.32, 0.12, 8), M.gold, [0, 1.74, 0]); put(g, cyl(1.98, 1.98, 0.08, 8), M.black, [0, 1.8, 0]); put(g, cyl(1.8, 1.8, 0.06, 40), M.cyan2, [0, 1.84, 0]);
    // The map on it: towers and ridges of light, and the planet turning above
    const r = dice(9);
    for (let i = 0; i < 34; i++) { const a = r(0, 6.28); const d = r(0.55, 1.6); const h = r(0.1, 0.52) * (1.2 - d * 0.35); put(g, box(r(0.12, 0.26), h, r(0.12, 0.26), 0.01), i % 5 ? M.cyan : M.lime, [Math.cos(a) * d, 1.86 + h / 2, Math.sin(a) * d], [0, r(0, 1.5), 0]); }
    const orb = node(g, [0, 3.75, 0], [0.32, 0.3, -0.28]);
    for (let i = -3; i <= 3; i++) { const v = i * 0.36; put(orb, ring(Math.cos(v) * 1.22, 0.022), M.cyan, [0, Math.sin(v) * 1.22, 0], [Math.PI / 2, 0, 0]); }
    for (let i = 0; i < 6; i++) put(orb, ring(1.22, 0.022), M.cyan, [0, 0, 0], [0, i * 0.5236, 0]);
    for (let i = 0; i < 9; i++) { const [a, v] = [r(0, 6.28), r(-0.9, 0.9)]; const n = node(orb, [0, 0, 0], [0, a, 0]); const q = node(n, [0, 0, 0], [-v, 0, 0]); put(q, plate([[-0.3, 0], [-0.1, 0.22], [0.2, 0.18], [0.34, -0.08], [0.05, -0.24], [-0.2, -0.16]], 0.02, 0.004), i % 3 ? M.cyan2 : M.redlamp, [0, 0, 1.2]); }
    put(orb, ring(1.72, 0.045), M.warm, [0, 0, 0], [1.25, 0.2, 0]); put(orb, ball(0.13), M.redlamp, [1.62, 0.35, 0.45]); put(orb, ball(0.5, 0.5, 0.5), M.cyan2);
    for (const s of [-1, 1]) { put(g, horn([[s * 2.1, 1.75, -0.6], [s * 2.5, 2.7, -0.7], [s * 1.9, 3.5, -0.6]], 0.17), M.gold); put(g, ball(0.12), M.warm, [s * 1.92, 3.5, -0.6]); }
    skull(g, [0.75, 1.98, 1.75], 0.5, [-0.2, 0.3, 0]); candle(g, -0.95, 1.78, 1.75, 0.34); candle(g, -1.2, 1.78, 1.55, 0.2);
    put(g, box(0.5, 0.05, 0.36, 0.01), M.cream, [-0.2, 1.84, 1.95], [0, 0.2, 0]); put(g, cyl(0.13, 0.11, 0.26, 14), M.red, [0.28, 1.95, 1.9]);
    disc(x, y, 128);
    lamp(x, y - 4, 3.4, 9, "#2fb8f0", 0.8, 0.9); lamp(x, y + 60, 1.2, 5, "#2fb8f0", 0.4, 0);
    cable([[250, 590], [190, 570], [150, 500], [170, 420], [200, 350]], 0.11); cable([[470, 545], [500, 480], [440, 410], [420, 350]], 0.11, M.copper); cable([[262, 600], [170, 610], [120, 520], [130, 400], [160, 350]], 0.08, M.red2);
  }

  // --------------------------------------------- cogitators under the arch
  {
    const w = node(root, fl(320, LINE + 26));
    for (const [i, h] of [[-2, 3.0], [-1, 3.5], [0, 3.9], [1, 3.5], [2, 3.0]]) {
      const c = node(w, [i * 1.75, 0, -Math.abs(i) * 0.0]);
      put(c, box(1.66, h, 1.3, 0.09), i % 2 ? M.iron2 : M.iron, [0, h / 2, 0]); put(c, box(1.76, 0.26, 1.44, 0.05), M.gold, [0, h, 0]); put(c, box(1.76, 0.3, 1.5, 0.05), M.gun, [0, 0.15, 0]);
      put(c, plate(gothic(0.62, 1.55, 0.95), 0.12, 0.03), M.black, [0, h - 1.95, 0.64]); put(c, plate(gothic(0.5, 1.36, 0.9), 0.12, 0.02), i % 2 ? M.screen2 : M.screen, [0, h - 1.87, 0.69]);
      put(c, box(1.5, 0.12, 0.74, 0.04), M.gun, [0, 1.18, 0.86], [0.3, 0, 0]); for (let q = 0; q < 10; q++) put(c, box(0.1, 0.09, 0.1, 0.02), [M.cream, M.redlamp, M.cream, M.lime, M.yellow][(q * 3 + i + 2) % 5], [-0.56 + (q % 5) * 0.28, 1.28 - Math.floor(q / 5) * 0.075, 0.74 + Math.floor(q / 5) * 0.24], [0.3, 0, 0]);
      for (let q = 0; q < 3; q++) put(c, box(1.0, 0.07, 0.06, 0.02), M.black, [0, 0.42 + q * 0.18, 0.66]);
      for (let q = 0; q < 3; q++) { const l = 1.2 + ((q * 2 + i + 9) % 4) * 0.35; put(c, cyl(0.17, 0.17, l, 14), M.brass, [-0.5 + q * 0.5, h + 0.1 + l / 2, -0.15]); put(c, cone(0.24, 0.24, 14), M.brass, [-0.5 + q * 0.5, h + 0.2 + l, -0.15], [Math.PI, 0, 0]); }
    }
    skull(w, [0, 4.1, 0.6], 0.8); candles(node(w, [-3.6, 3.1, 0.3]), 3, 5, 0.5, 0.2, 0, 0.5); candles(node(w, [3.5, 3.1, 0.3]), 8, 4, 0.5, 0.2, 0, 0.5);
    // Sign over the hololith
    const s = stand(360, 470, [0, 0.06, 0], 1, 440);
    s.position.set(...fl(360, LINE + 60, 5.5));
    put(s, plate([[-2.5, -0.62], [2.5, -0.62], [2.75, 0], [2.5, 0.62], [-2.5, 0.62], [-2.75, 0]], 0.3, 0.06), M.deep); put(s, pierced([[-2.55, -0.68], [2.55, -0.68], [2.84, 0], [2.55, 0.68], [-2.55, 0.68], [-2.84, 0]], [[-2.4, -0.54], [2.4, -0.54], [2.62, 0], [2.4, 0.54], [-2.4, 0.54], [-2.62, 0]], 0.42), M.teal);
    text(s, "SQUAD UP", 0.82, 0.12, M.cyan, [0, 0, 0.17]);
    for (const k of [-1, 1]) { put(s, tube([[k * 1.7, 0.6, 0], [k * 1.7, 2.2, -0.2], [k * 1.75, 3.2, -0.5]], 0.05), M.steel); put(s, plate([[-0.3, 0], [0.3, 0], [0, -0.46]], 0.1, 0.03), M.yellow, [k * 1.1, -0.86, 0.1]); }
    lamp(360, LINE + 76, 5.5, 5, "#40dcff", 0.9, 0.5); lamp(320, LINE + 70, 2.4, 5, "#54e8b0", 0.8, 0.4);
    block(130, LINE, 512, LINE + 62);
  }

  // ------------------------------------------------- armoury machine: load out
  {
    const [x, y] = [1310, 372];
    const g = node(root, fl(x, y), [0, -0.05, 0]);
    put(g, box(5.4, 0.5, 2.3, 0.08), M.gun, [0, 0.25, 0]); put(g, box(5.5, 0.16, 2.4, 0.04), M.haz2, [0, 0.52, 0]);
    put(g, box(5.0, 5.2, 1.9, 0.16), M.orange, [0, 3.1, 0]); put(g, box(5.2, 0.24, 2.05, 0.05), M.gun, [0, 1.5, 0]);
    for (const s of [-1, 1]) { put(g, box(0.34, 5.3, 2.1, 0.08), M.red, [s * 2.45, 3.1, 0]); rivets(g, [0.9, 2.0, 3.1, 4.2, 5.3].map((q) => [s * 2.45, q, 1.06]), M.gold, 0.1); }
    // Window with the goods behind it
    const win = node(g, [-0.62, 3.62, 0.9]);
    put(win, box(3.3, 3.3, 0.3, 0.05), M.gun, [0, 0, 0]); put(win, box(2.96, 2.96, 0.34, 0.03), M.deep, [0, 0, 0.02]);
    for (const q of [-0.5, 0.52]) put(win, box(2.96, 0.09, 0.34, 0.02), M.steel, [0, q, 0.16]);
    const gun1 = node(win, [-0.1, 0.98, 0.42], [0, 0, 0.05]); gun1.scale.setScalar(0.66); gun1.add(rifle(0));
    const ham = node(win, [-0.75, -0.02, 0.34], [0, 0, 1.35]); ham.scale.setScalar(0.4); ham.add(hammerModel(1));
    const shi = node(win, [1.0, 0.02, 0.3]); shi.scale.setScalar(0.31); shi.add(shieldModel(1));
    for (let i = 0; i < 5; i++) { const b = node(win, [-1.15 + i * 0.52, -0.98, 0.3]); if (i % 2) { put(b, cyl(0.16, 0.16, 0.5, 14), M.gold, [0, 0, 0]); put(b, cone(0.16, 0.26, 14), M.copper, [0, 0.38, 0]); } else { put(b, ball(0.2, 0.24, 0.2), i === 2 ? M.lime : M.green, [0, -0.02, 0]); put(b, cyl(0.07, 0.07, 0.14, 8), M.steel, [0, 0.24, 0]); put(b, ring(0.1, 0.022), M.gold, [0.1, 0.28, 0]); } }
    for (const [a, l] of [[-0.9, 1.5], [-0.62, 0.7]]) put(win, plate([[0, 0], [0.12, 0], [0.12 + l * 0.5, l], [l * 0.5, l]], 0.01, 0), M.cyan, [a - 0.4, -0.2, 0.72]);
    put(win, box(3.0, 0.1, 0.1, 0.02), M.warm, [0, 1.46, 0.24]);
    // Keys, slot, lever
    const k = node(g, [1.72, 3.6, 0.98]);
    put(k, box(1.0, 3.2, 0.16, 0.05), M.black); put(k, box(0.74, 0.44, 0.1, 0.03), M.screen, [0, 1.2, 0.08]);
    for (let i = 0; i < 9; i++) put(k, box(0.19, 0.19, 0.14, 0.04), [M.cream, M.cream, M.redlamp, M.cream, M.yellow, M.cream, M.cream, M.cream, M.lime][i], [-0.26 + (i % 3) * 0.26, 0.72 - Math.floor(i / 3) * 0.27, 0.1]);
    put(k, box(0.5, 0.12, 0.08, 0.02), M.gold, [0, -0.28, 0.1]); put(k, box(0.34, 0.035, 0.1, 0.005), M.black, [0, -0.28, 0.11]);
    put(k, cyl(0.24, 0.24, 0.14, 20), M.gold, [0, -0.86, 0.1], [Math.PI / 2, 0, 0]); skull(k, [0, -0.84, 0.2], 0.5);
    put(g, tube([[2.6, 2.9, 0.4], [3.05, 3.0, 0.5], [3.1, 3.9, 0.6]], 0.08), M.steel); put(g, ball(0.24), M.red, [3.1, 4.05, 0.62]); put(g, cyl(0.24, 0.24, 0.2, 14), M.gun, [2.66, 2.88, 0.4], [0, 0, Math.PI / 2]);
    // Hatch
    put(g, box(2.9, 0.72, 0.2, 0.05), M.gun, [-0.62, 1.06, 0.98]); put(g, box(2.6, 0.5, 0.2, 0.03), M.black, [-0.62, 1.02, 1.03]); put(g, box(2.7, 0.16, 0.36, 0.04), M.haz2, [-0.62, 1.38, 1.1]);
    text(g, "5 CARDS. NO REFUNDS.", 0.3, 0.03, M.cream, [-0.62, 1.72, 1.02]);
    // Head sign
    const h = node(g, [0, 6.35, 0.35], [0.05, 0, -0.03]);
    put(h, plate([[-2.9, -0.75], [2.9, -0.75], [3.15, 0.45], [1.6, 0.85], [0, 1.0], [-1.6, 0.85], [-3.15, 0.45]], 0.5, 0.08), M.teal); put(h, plate([[-2.65, -0.55], [2.65, -0.55], [2.84, 0.34], [1.5, 0.66], [0, 0.78], [-1.5, 0.66], [-2.84, 0.34]], 0.1, 0.03), M.cream, [0, 0, 0.32]);
    text(h, "ARMOURY", 1.02, 0.16, M.red, [0, 0.02, 0.4]);
    for (let i = 0; i < 17; i++) { put(h, ball(0.1), i % 2 ? M.warm : M.fire, [-2.8 + i * 0.35, -0.68, 0.34]); const u = -2.8 + i * 0.35; put(h, ball(0.1), i % 2 ? M.fire : M.warm, [u, 0.9 - Math.abs(u) * 0.155, 0.34]); }
    const face = node(h, [0, 1.62, 0.1]); skull(face, [0, 0, 0], 2.3); put(face, cyl(0.2, 0.2, 0.2, 18), M.gun, [0.28, 0.02, 0.62], [Math.PI / 2, 0, 0]); put(face, cyl(0.13, 0.13, 0.22, 16), M.redlamp, [0.28, 0.02, 0.66], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(h, plate([[0, -0.08], [s * (2.0 - i * 0.26), -0.05], [s * (2.25 - i * 0.28), 0.06], [s * (1.9 - i * 0.25), 0.13], [0, 0.12]], 0.09, 0.02), M.gold, [s * 0.55, 1.85 - i * 0.2, 0.0 - i * 0.02], [0, 0, s * (0.42 - i * 0.1)]);
    for (const s of [-1, 1]) { put(g, lathe([[0.1, 0], [0.16, 0.2], [0.42, 0.6], [0.46, 0.62]]), M.brass, [s * 2.3, 5.95, 0.4], [1.3, 0, -s * 0.7]); }
    seal(g, [-2.2, 5.0, 1.08], 1.0); seal(g, [2.42, 1.9, 1.08], 0.9); put(g, plate([[-0.4, 0.5], [0.42, 0.46], [0.38, -0.5], [-0.42, -0.46]], 0.02, 0.005), M.yellow, [1.75, 1.05, 1.02], [0, 0, 0.12]); text(g, "OBEY", 0.26, 0.02, M.black, [1.75, 1.05, 1.05], [0, 0, 0.12]);
    block(1196, LINE, 1436, 398);
    lamp(x, y + 36, 6.4, 8, "#ffb84a", 1.05, 0.6); lamp(x - 20, y + 36, 3.4, 5, "#8fdcff", 0.7, 0.3);
    cable([[1430, 385], [1470, 410], [1510, 380], [1530, 330]], 0.12); cable([[1200, 385], [1172, 410], [1160, 340]], 0.1, M.red2);
  }
  // Rack beside it
  {
    const g = node(root, fl(1512, LINE + 40));
    put(g, box(3.4, 0.4, 1.0, 0.06), M.gun, [0, 0.2, 0]); for (const q of [-1.6, 1.6]) put(g, box(0.2, 4.2, 0.6, 0.05), M.gold, [q, 2.1, 0]); for (const q of [1.5, 3.4]) put(g, box(3.3, 0.22, 0.4, 0.05), M.iron2, [0, q, 0]); put(g, box(3.6, 0.3, 0.8, 0.05), M.gold, [0, 4.25, 0]);
    for (let i = 0; i < 3; i++) { const n = node(g, [-1.0 + i * 1.0, 2.15, 0.42], [0, 0, Math.PI / 2]); n.scale.setScalar(0.92); n.add(rifle(i === 1 ? 1 : 0)); }
    skull(g, [0, 4.45, 0.4], 0.7);
    block(1436, LINE, 1590, LINE + 60);
  }

  // -------------------------------------------------- workbench and crates
  const crate = (g, p, r, k, m, label) => { const c = node(g, p, [0, r, 0]); c.scale.setScalar(k); put(c, box(1.5, 1.0, 1.1, 0.05), m, [0, 0.5, 0]); for (const s of [-1, 1]) { put(c, box(0.18, 1.08, 1.2, 0.04), M.gun, [s * 0.62, 0.52, 0]); put(c, box(0.1, 0.2, 0.34, 0.03), M.steel, [s * 0.79, 0.62, 0]); } put(c, box(1.56, 0.14, 1.18, 0.04), M.gun, [0, 0.98, 0]); if (label === "omega") omega(c, [0, 0.5, 0.57], 0.5, M.cream); else if (label) text(c, label, 0.34, 0.02, M.cream, [0, 0.48, 0.56]); return c; };
  const drum = (g, x, z, m, y = 0) => { put(g, cyl(0.44, 0.44, 1.2, 22), m, [x, y + 0.6, z]); for (const q of [0.06, 0.42, 0.8, 1.15]) put(g, ring(0.445, 0.04), M.gun, [x, y + q, z], [Math.PI / 2, 0, 0]); put(g, cyl(0.39, 0.39, 0.04, 22), M.gun, [x, y + 1.2, z]); put(g, plate([[0, 0.22], [0.2, -0.14], [-0.2, -0.14]], 0.03, 0.01), M.yellow, [x, y + 0.6, z + 0.44]); };
  {
    const g = stand(1500, 566, [0, -0.16, 0], 1, 580);
    put(g, box(3.8, 0.2, 1.7, 0.05), M.wood, [0, 1.35, 0]); put(g, box(3.9, 0.1, 1.8, 0.04), M.gun, [0, 1.24, 0]); for (const s of [-1, 1]) { put(g, box(0.26, 1.25, 1.4, 0.05), M.gun, [s * 1.6, 0.62, 0]); } put(g, box(3.1, 0.12, 1.2, 0.03), M.rust, [0, 0.45, 0]);
    const ri = node(g, [-0.35, 1.62, 0.2], [-1.35, 0, 0.12]); ri.scale.setScalar(0.72); ri.add(rifle(1));
    put(g, box(0.7, 0.5, 0.6, 0.05), M.red, [1.35, 1.7, -0.3]); put(g, box(0.5, 0.06, 0.08, 0.02), M.steel, [1.35, 2.02, -0.3]); for (let i = 0; i < 7; i++) put(g, cyl(0.065, 0.065, 0.3, 10), M.gold, [0.65 + (i % 4) * 0.2, 1.58, 0.35 + Math.floor(i / 4) * 0.2]);
    skull(g, [-1.6, 1.72, -0.4], 0.62, [0, 0.4, 0]); candle(g, -1.65, 1.46, 0.35, 0.42); candle(g, -1.42, 1.46, 0.5, 0.26);
    put(g, tube([[1.7, 1.4, -0.7], [1.75, 2.6, -0.7], [1.2, 3.0, -0.4], [0.75, 2.8, -0.1]], 0.06), M.steel); put(g, cone(0.36, 0.42, 16), M.teal, [0.68, 2.72, -0.05], [0, 0, -0.3]); put(g, ball(0.14), M.warm, [0.66, 2.54, -0.02]);
    const low = node(g, [-0.8, 0.52, 0.3]); crate(low, [0, 0, 0], 0.1, 0.5, M.olive); crate(low, [1.2, 0, 0], -0.15, 0.55, M.blue, "omega");
    block(1420, 548, 1582, 586);
    lamp(1524, 578, 2.5, 4.4, "#ffce7a", 1.1, 0.5);
  }

  // -------------------------------------------------------- the dreadnought
  {
    const g = stand(1478, 800, [0, -0.5, 0], 1.12, 826);
    put(g, cyl(3.0, 3.15, 0.2, 10), M.iron, [0, 0.1, 0]); put(g, new THREE.RingGeometry(2.4, 2.75, 40).rotateX(-Math.PI / 2), M.haz, [0, 0.215, 0]);
    for (const s of [-1, 1]) {
      put(g, box(1.2, 0.44, 1.7, 0.1), M.blue, [s * 0.95, 0.42, 0.25]); for (const q of [-0.36, 0, 0.36]) put(g, box(0.3, 0.3, 0.46, 0.06), M.steel, [s * 0.95 + q, 0.36, 1.15]);
      put(g, box(0.62, 1.1, 0.7, 0.1), M.gun, [s * 0.95, 1.1, 0.05]); put(g, box(0.9, 0.85, 0.95, 0.1), M.blue, [s * 0.98, 1.35, 0.12]); put(g, box(0.5, 0.5, 0.2, 0.04), M.gold, [s * 0.98, 1.38, 0.62]);
    }
    put(g, box(1.7, 0.5, 1.0, 0.08), M.gun, [0, 1.9, 0]);
    put(g, box(2.7, 2.1, 1.8, 0.14), M.blue, [0, 3.0, 0]); put(g, box(2.9, 0.26, 2.0, 0.05), M.gold, [0, 4.05, 0]); put(g, box(2.2, 0.4, 1.4, 0.08), M.blue, [0, 4.3, -0.1]);
    put(g, plate(gothic(0.85, 1.95, 1.05), 0.36, 0.06), M.gold, [0, 2.05, 0.92]); put(g, plate(gothic(0.68, 1.72, 0.98), 0.3, 0.04), M.steel, [0, 2.12, 1.02]);
    skull(g, [0, 3.2, 1.28], 0.95); eagle(g, [0, 2.55, 1.22], 0.62, M.gold); put(g, box(0.7, 0.1, 0.12, 0.02), M.cyan2, [0, 3.62, 1.18]);
    for (const s of [-1, 1]) { const sh = node(g, [s * 1.78, 3.35, 0]); put(sh, box(0.95, 1.5, 1.7, 0.16), M.blue); put(sh, box(1.02, 0.2, 1.8, 0.05), M.gold, [0, 0.76, 0]); put(sh, box(1.02, 0.16, 1.8, 0.05), M.gold, [0, -0.7, 0]); omega(sh, [0, 0.02, 0.88], 0.72, M.cream); for (const q of [-0.28, 0.12]) put(g, cyl(0.15, 0.15, 1.1, 14), M.brass, [s * 0.86 + q * s, 4.7, -0.8]); }
    const a = node(g, [-1.95, 2.35, 0.5], [0.5, 0, 0.05]); put(a, cyl(0.36, 0.36, 1.2, 16), M.gun, [0, 0, 0.4], [Math.PI / 2, 0, 0]); put(a, box(0.85, 0.85, 0.7, 0.1), M.red, [0, 0, 1.0]); for (const [q, w] of [[-0.3, 0.2], [0.0, 0.32], [0.3, 0.2]]) put(a, horn([[q, w, 1.3], [q * 1.6, w + 0.1, 1.75], [q * 0.9, w - 0.25, 2.25]], 0.17), M.steel); put(a, horn([[0, -0.3, 1.3], [0, -0.48, 1.7], [0, -0.1, 2.05]], 0.17), M.steel);
    const b = node(g, [1.98, 2.45, 0.5], [0.12, 0.08, 0]); put(b, box(0.8, 0.9, 1.2, 0.1), M.blue, [0, 0, 0.3]); put(b, cyl(0.42, 0.42, 0.24, 18), M.gold, [0, 0, 1.0], [Math.PI / 2, 0, 0]); for (let i = 0; i < 6; i++) put(b, cyl(0.1, 0.1, 1.4, 10), M.steel, [Math.sin(i * 1.047) * 0.25, Math.cos(i * 1.047) * 0.25, 1.6], [Math.PI / 2, 0, 0]); put(b, cyl(0.4, 0.4, 0.14, 18), M.gun, [0, 0, 1.9], [Math.PI / 2, 0, 0]);
    seal(g, [0.95, 2.55, 0.94], 1.1); seal(g, [-1.0, 3.75, 0.94], 1.0);
    // Off duty
    const n = node(g, [0.05, 1.95, 1.45], [0.05, 0, -0.08]); put(n, box(1.7, 0.62, 0.06, 0.02), M.cream); text(n, "DO NOT WAKE", 0.27, 0.02, M.red2, [0, 0, 0.04]); for (const s of [-1, 1]) put(n, tube([[s * 0.7, 0.28, 0], [s * 0.6, 0.7, -0.1], [s * 0.4, 1.1, -0.15]], 0.022), M.steel);
    disc(1478, 806, 116);
    lamp(1450, 850, 3.6, 4.6, "#52cfff", 0.6, 0.2);
  }

  // ----------------------------------------------------- shrine, lower left
  {
    const g = stand(212, 800, [0, 0.16, 0], 1, 818);
    for (let i = 0; i < 3; i++) put(g, box(5.4 - i * 1.2, 0.34, 3.2 - i * 0.8, 0.05), i % 2 ? M.slab[3] : M.slab[2], [0, 0.17 + i * 0.34, -i * 0.12]);
    put(g, box(2.0, 1.7, 1.2, 0.08), M.wall2, [0, 1.8, -0.4]); put(g, box(2.3, 0.22, 1.5, 0.05), M.gold, [0, 2.7, -0.4]); put(g, box(2.3, 0.2, 1.5, 0.05), M.gold, [0, 1.08, -0.4]); omega(g, [0, 1.95, 0.24], 1.1, M.gold);
    const e = node(g, [0, 4.1, -0.4]); eagle(e, [0, 0, 0], 2.6, M.gold); skull(e, [0, -0.1, 0.4], 0.8);
    put(g, lathe([[0, 0], [0.5, 0], [0.34, 0.24], [0.2, 0.6], [0, 0.7]]), M.gold, [0, 2.78, -0.4]);
    for (const s of [-1, 1]) { candles(node(g, [s * 1.9, 0.34, 0.5]), 20 + s, 9, 0.55, 0.65, 0, 0.75); candles(node(g, [s * 1.45, 0.68, 0.1]), 30 + s, 5, 0.3, 0.4, 0, 0.6); }
    skull(g, [-0.62, 1.25, 0.7], 0.72, [0, 0.3, 0]); skull(g, [0.12, 1.25, 0.85], 0.8, [0, -0.1, 0]); skull(g, [0.78, 1.22, 0.62], 0.66, [0, -0.5, 0]);
    seal(g, [-0.85, 2.6, 0.3], 1.2); seal(g, [0.9, 2.62, 0.3], 1.1); put(g, plate([[-0.4, 0.28], [0.4, 0.28], [0.44, -0.3], [-0.42, -0.26]], 0.05, 0.01), M.cream, [0, 0.8, 1.3], [-1.1, 0, 0.05]);
    block(96, 756, 326, 838);
    lamp(170, 826, 1.5, 4.6, "#ff9a3a", 1.1, 0.5); lamp(262, 826, 1.5, 4.6, "#ff9a3a", 1.1, 0.5); lamp(212, 850, 4.4, 5, "#ffd070", 0.5, 0);
    for (const [bx, by] of [[92 + 22, 716], [352, 716]]) { const f = stand(bx, by); put(f, cyl(0.4, 0.5, 0.2, 10), M.gun, [0, 0.1, 0]); put(f, cyl(0.08, 0.08, 4.8, 10), M.gold, [0, 2.4, 0]); put(f, cone(0.16, 0.5, 8), M.gold, [0, 5.0, 0]); banner(f, [0, 4.5, 0.1], 0.72, 2.7, bx < 200 ? M.cloth2 : M.cloth, (b) => { skull(b, [0, -0.85, 0.16], 0.8); text(b, bx < 200 ? "XIII" : "FOR ULTRAMAR", bx < 200 ? 0.6 : 0.22, 0.03, M.cream, [0, -1.75, 0.1]); }); block(bx - 14, by - 8, bx + 14, by + 8); }
  }

  // --------------------------------------------------------- odds and ends
  {
    const a = stand(1180, 700, [0, 0.25, 0], 1, 712); crate(a, [0, 0, 0], 0, 1.1, M.olive, "BOLTS"); crate(a, [0.15, 1.16, -0.05], 0.35, 0.85, M.blue, "omega"); drum(a, 1.5, 0.35, M.orange); block(1146, 680, 1268, 722);
    const b = stand(470, 770, [0, -0.2, 0], 1, 784); crate(b, [0, 0, 0], 0, 1.0, M.red, "BOOM"); const open = crate(b, [-1.75, 0, 0.35], 0.3, 0.8, M.olive); for (let i = 0; i < 12; i++) put(open, cyl(0.09, 0.09, 0.5, 10), M.gold, [-0.42 + (i % 6) * 0.17, 1.12, -0.18 + Math.floor(i / 6) * 0.3], [0.2, 0, 0.15]); put(b, ball(0.32), M.steel, [0.2, 1.28, 0]); put(b, box(0.7, 0.1, 0.5, 0.02), M.cream, [-0.35, 1.08, 0.1], [0, 0.3, 0]); block(380, 756, 506, 794);
    const d = stand(1330, 648, [0, 0, 0], 1, 660); drum(d, 0, 0, M.green); drum(d, 0.95, 0.1, M.red); drum(d, 0.5, -0.85, M.green); block(1310, 616, 1390, 664);
    // A target nobody has missed yet
    const t = stand(1040, 860 - 10, [0, -0.25, 0], 1, 856); put(t, box(1.6, 0.16, 0.9, 0.04), M.wood, [0, 0.08, 0]); put(t, box(0.16, 2.2, 0.14, 0.03), M.wood, [0, 1.1, -0.1]);
    put(t, plate([[-0.75, 0.2], [-1.0, 0.9], [-0.62, 1.55], [0, 1.75], [0.62, 1.55], [1.0, 0.9], [0.75, 0.2], [0.3, -0.05], [-0.3, -0.05]], 0.12, 0.03), M.green, [0, 1.0, 0]); for (const s of [-1, 1]) { put(t, plate([[-0.09, 0], [0.09, 0], [0.03, 0.46]], 0.06, 0.01), M.cream, [s * 0.42, 1.25, 0.12]); put(t, plate([[-0.22, 0.08], [0.2, 0], [0.12, -0.16], [-0.18, -0.12]], 0.04, 0.01), M.redlamp, [s * 0.34, 2.05, 0.1], [0, s > 0 ? 0 : Math.PI, 0]); } put(t, box(0.9, 0.16, 0.06, 0.02), M.black, [0, 1.38, 0.1]);
    for (const [r, m] of [[0.56, M.red], [0.38, M.cream], [0.2, M.red]]) put(t, cyl(r, r, 0.03, 26), m, [0.05, 1.85, 0.12 - r * 0.02 + 0.02], [Math.PI / 2, 0, 0]); for (const [x, y] of [[0.1, 1.9], [-0.55, 1.6], [0.5, 2.3], [-0.2, 2.35], [0.05, 1.78]]) put(t, cyl(0.055, 0.055, 0.03, 10), M.black, [x, y, 0.16], [Math.PI / 2, 0, 0]);
    block(1008, 840, 1072, 862);
    // Watching over it all
    const k = stand(640, 640, [0, 0.4, 0], 1, 652); const f = node(k, [0, 3.4, 0]); skull(f, [0, 0, 0], 1.25); put(f, cyl(0.13, 0.13, 0.18, 16), M.gun, [0.15, 0.0, 0.36], [Math.PI / 2, 0, 0]); put(f, cyl(0.08, 0.08, 0.2, 14), M.redlamp, [0.15, 0, 0.38], [Math.PI / 2, 0, 0]); put(f, box(0.5, 0.2, 0.4, 0.05), M.gun, [0, 0.4, -0.05]); put(f, cyl(0.02, 0.02, 0.7, 6), M.steel, [-0.2, 0.8, -0.1]); for (const s of [-1, 0, 1]) put(f, tube([[s * 0.12, -0.38, 0], [s * 0.2, -0.8, 0.05], [s * 0.12, -1.2 + Math.abs(s) * 0.2, -0.05]], 0.035), M.steel); seal(f, [-0.3, -0.2, 0.2], 0.6); put(root, new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2), M.deep, fl(640, 640, 0.02));
    // Braziers
    for (const [x, y] of [[528, 640], [1136, 610], [528, 880], [1136, 900]]) { const q = stand(x, y); for (let i = 0; i < 3; i++) { const u = i * 2.09 + 0.5; put(q, tube([[Math.cos(u) * 0.5, 0, Math.sin(u) * 0.5], [Math.cos(u) * 0.14, 0.75, Math.sin(u) * 0.14], [Math.cos(u) * 0.36, 1.5, Math.sin(u) * 0.36]], 0.055), M.gun); } put(q, lathe([[0, 1.2], [0.36, 1.26], [0.6, 1.62], [0.52, 1.66], [0, 1.5]]), M.brass); put(q, ring(0.56, 0.05), M.gold, [0, 1.64, 0], [Math.PI / 2, 0, 0]); flame(q, 0, 1.52, 0.1, 1.5); lamp(x, y + 6, 2.3, 6, "#ff8a30", 1.15, 0.7); block(x - 18, y - 10, x + 18, y + 10); }
  }

  // ------------------------------------------------------------- front edge
  for (const [x0, x1] of [[40, 690], [974, 1624]]) {
    const n = Math.round((x1 - x0) / 92);
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; const g = stand(x, 936, [0, 0, 0], 1, 940); put(g, box(0.8, 1.5, 0.8, 0.08), M.iron2, [0, 0.75, 0]); put(g, box(0.95, 0.2, 0.95, 0.04), M.gold, [0, 1.55, 0]); if (i % 2) skull(g, [0, 1.85, 0], 0.72); else { put(g, box(0.4, 0.36, 0.4, 0.06), M.warm, [0, 1.8, 0]); put(g, cone(0.36, 0.3, 4), M.gold, [0, 2.1, 0], [0, 0.78, 0]); } if (i < n) { const l = (x1 - x0) / n / U; put(g, box(l, 0.7, 0.3, 0.05), M.wall2, [l / 2, 0.55, 0]); put(g, cyl(0.1, 0.1, l, 10), M.gold, [l / 2, 1.1, 0], [0, 0, Math.PI / 2]); } }
    block(x0 - 40, 916, x1 + 14, H);
  }
  put(root, box(7.2, 0.34, 1.0, 0.05), M.haz, fl(832, 946, 0.05)); block(690, 936, 974, H);
  return { root, over, lamps, solids, glows, fl };
}
