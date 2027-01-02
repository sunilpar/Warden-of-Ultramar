import * as THREE from "three";
import { big } from "./big.js";
import { black, blue, bone, eagle, gold, gunmetal, hammerModel, rifle, seal, shieldModel, skull, steel } from "./cardmodels.js";
import { alpha, glow, rays, rnd, seed } from "./cardpaint.js";
import { loadFont, text } from "./hall.js";
import { sky } from "./hallpaint.js";
import { ball, box, cone, cyl, horn, mat, node, plate, put, shoot, tube } from "./kit.js";

/** The picture behind the loading bar: no people in it, only what they left lying about. */
const [W, H] = [1920, 1080];

function stone(s, x, y, z) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + 0.24 * Math.sin(p.getX(i) * 7.1 + s * 3.3 + p.getY(i) * 5.7 + p.getZ(i) * 9.2); p.setXYZ(i, p.getX(i) * k * x, p.getY(i) * k * y, p.getZ(i) * k * z); }
  g.computeVertexNormals();
  return g;
}

function relics() {
  const M = { rock: mat("#6a5a72", "#4c4058", { id: 201 }), rock2: mat("#80687c", "#5c4a62", { id: 202 }), rock3: mat("#4d4260", "#382f4a", { id: 203 }), hot: mat("#ff7a1c", "#ffd04a", { id: 204, emit: 1 }), wax: mat("#f4e6c4", "#dcc698", { id: 205 }), fire: mat("#ff9a2c", "#ffe27a", { id: 206, emit: 1 }), cloth: mat("#2a57d0", "#1f43a8", { id: 207 }), cream: mat("#fff0cf", "#e6d0a2", { id: 208 }), olive: mat("#7d8a4a", "#626e38", { id: 209 }), gold: gold(), steel: steel(), gun: gunmetal(), bone: bone(), black: black(), blue: blue() };
  const root = node(null);
  // A low hill of broken stone with fire in its cracks
  for (let i = 0; i < 34; i++) for (const k of [-1, 1]) put(root, stone(i + 60, 1.0 + (i % 4) * 0.12, 0.6 + (i % 3) * 0.12, 0.9), [M.rock3, M.rock, M.rock3][i % 3], [k * (4.6 + (i % 12) * 0.5) - 1, -0.75 - (i % 12) * 0.05, 1.8 - (i % 5) * 0.75], [0, i, 0.1 * (i % 3)]);
  for (let i = 0; i < 46; i++) { const a = i * 2.4; const d = Math.sqrt(i / 46); const x = Math.cos(a) * d * 6.0; const z = Math.sin(a) * d * 2.0; const s = 0.95 - d * 0.3 + (i % 5) * 0.07; put(root, stone(i, s * 1.15, s * 0.72, s), [M.rock, M.rock2, M.rock3][i % 3], [x, 0.95 * (1 - d) - 0.35, z], [0, i, 0.1 * (i % 3)]); }
  for (const [x, y, z] of [[-2.7, 0.18, 1.75], [0.9, 0.2, 2.0], [3.5, 0.05, 1.6], [-0.8, 0.5, 1.7]]) put(root, tube([[x - 0.7, y, z], [x - 0.25, y + 0.12, z + 0.1], [x + 0.2, y - 0.04, z + 0.14], [x + 0.75, y + 0.06, z]], 0.06), M.hot);
  // Standard, torn by the wind
  const s = node(root, [-1.5, 0.6, -0.7], [0, 0, 0.12]); s.scale.setScalar(0.74);
  put(s, cyl(0.07, 0.07, 6.2, 10), M.gold, [0, 2.6, 0]); eagle(s, [0, 5.75, 0], 1.0, M.gold); put(s, cyl(0.06, 0.06, 2.5, 10), M.gold, [0.95, 5.05, 0], [0, 0, Math.PI / 2]);
  put(s, plate([[0, 0], [2.1, 0.02], [2.25, -1.0], [2.02, -1.9], [2.3, -2.55], [1.7, -2.3], [1.4, -3.05], [1.05, -2.45], [0.6, -3.2], [0.4, -2.4], [0.02, -2.75]], 0.06, 0.02), M.cloth, [0.08, 4.98, 0.06], [0, -0.14, 0]);
  const o = node(s, [1.16, 3.85, 0.36], [0, -0.14, 0]); put(o, new THREE.TorusGeometry(0.52, 0.12, 8, 40, Math.PI * 1.36).scale(1, 1, 0.4), M.cream, [0, 0, 0], [0, 0, Math.PI * 0.82]); for (const k of [-1, 1]) put(o, box(0.52, 0.2, 0.09, 0.02), M.cream, [k * 0.56, 0.42, 0]);
  // Hammer, shield, bolter
  const h = node(root, [1.45, 2.05, -0.1], [0.05, 0.35, Math.PI + 0.22]); h.scale.setScalar(1.05); h.add(hammerModel(2));
  const d = node(root, [3.6, 1.55, 0.15], [-0.18, -0.32, -0.16]); d.scale.setScalar(0.86); d.add(shieldModel(2));
  const g = node(root, [-0.55, 1.5, 1.35], [-0.25, 0.16, 0.3]); g.scale.setScalar(0.95); g.add(rifle(0));
  skull(root, [-3.6, 0.95, 1.3], 1.55, [0, 0.35, 0.08]); skull(root, [2.15, 0.65, 1.95], 1.1, [0, -0.3, -0.1]); skull(root, [-4.75, 0.4, 1.2], 1.0, [0, 0.6, -0.2]);
  for (const [x, y, z, t] of [[-3.0, 0.55, 1.7, 0.7], [-2.75, 0.5, 1.95, 0.42], [-4.15, 0.5, 1.75, 0.5], [4.75, 0.25, 1.2, 0.7], [5.0, 0.2, 1.45, 0.42], [-3.55, 1.5, 1.25, 0.32]]) { put(root, cyl(0.1, 0.12, t, 12), M.wax, [x, y + t / 2, z]); put(root, ball(0.15, 0.05, 0.15), M.wax, [x, y + 0.03, z]); put(root, horn([[x, y + t, z], [x - 0.02, y + t + 0.16, z], [x + 0.02, y + t + 0.36, z]], 0.075), M.fire); }
  for (let i = 0; i < 9; i++) { const c = node(root, [0.6 + (i % 5) * 0.34, 0.68 - (i % 3) * 0.07, 2.2 + (i % 2) * 0.22], [0.4 * i, i * 1.3, 1.45]); put(c, cyl(0.075, 0.075, 0.34, 12), M.gold); put(c, cone(0.075, 0.13, 12), M.steel, [0, 0.23, 0]); }
    return root;
}

export function drawKeyArt(fontB64) {
  loadFont(Uint8Array.from(atob(fontB64), (c) => c.charCodeAt(0)).buffer);
  const page = document.createElement("canvas"); [page.width, page.height] = [W, H];
  const c = page.getContext("2d", { willReadFrequently: true });
  const lay = (root, view, x, y) => { const px = shoot(root, { base: 0.5, deep: 40, blot: 0.5, ...view })[0]; const t = document.createElement("canvas"); [t.width, t.height] = [view.w, view.h]; t.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px), view.w, view.h), 0, 0); c.drawImage(t, x, y); };
  sky(c, W, H, 1330, 470, 350);

  // The gunship on its way down, engines lit
  const ship = big(); ship.anims.ship[1](0, 1);
  // Door shut, legs in
  ship.root.traverse((o) => { const { x, y, z } = o.position; if (o.isMesh && (x === 1.6 || (x === 0.9 && z === 1.02) || (y < 0.5 && y > 0 && Math.abs(x) > 0.6 && Math.abs(x) < 0.8))) o.visible = false; });
  const s = node(null, [0, -0.6, 0], [0.1, -0.1, 0.2]); s.add(ship.root);
  glow(c, 1600, 250, 330, "#ff9a3c", 0.55);
  lay(s, { w: 960, h: 760, ppu: 116, pitch: 0.12, base: 0.4, line: 2.2, lit: { key: [-0.6, 0.7, 0.55], sun: "#ffd9a8", shade: "#4a4290", rim: "#ff7a34", rimDir: [0.9, -0.3], reach: 7, wob: 0.4, lamps: [] } }, 960, -30);

  rays(c, 480, 380, 22, 120, 640, "#ffb050", 0.13);
  // Smoke bank and streaks between far and near
  seed(5);
  c.globalCompositeOperation = "screen"; glow(c, 900, 900, 900, "#ff5a24", 0.5, 0.45); c.globalCompositeOperation = "source-over";
  for (let i = 0; i < 60; i++) { const x = rnd(0, W), y = rnd(60, 760), l = rnd(40, 170); c.strokeStyle = alpha(i % 3 ? "#ffd9a0" : "#ff8a3a", rnd(0.12, 0.4)); c.lineWidth = rnd(1, 3.4); c.beginPath(); c.moveTo(x, y); c.lineTo(x - l, y + l * 0.42); c.stroke(); }
  for (const [n, y, col] of [[16, 850, "#3c2350"], [18, 905, "#2a1a3e"]]) { c.fillStyle = col; c.strokeStyle = "#140f1c"; c.lineWidth = 6; c.beginPath(); c.moveTo(-20, H); for (let i = 0; i <= n; i++) c.lineTo((i / n) * (W + 40) - 20, y - rnd(0, 95) - (i % 4 === 1 ? 60 : 0)); c.lineTo(W + 20, H); c.closePath(); c.fill(); c.stroke(); }

  const heap = relics();
  // In two halves: one would be too large for the graphics card
  for (const k of [-1, 1]) lay(heap, { w: 1000, h: 800, off: [k * 480 - 220, 0], ppu: 104, pitch: 0.24, base: 0.2, line: 2.4, lit: { key: [-0.55, 0.75, 0.6], sun: "#ffe2bc", shade: "#51479a", rim: "#ff8a3c", rimDir: [0.8, 0.5], reach: 8, mid: [0, 2, 0], wob: 0.4, lamps: [[-3.2, 1.6, 2.4, 3.6, "#ffa040", 1.0], [4.8, 1.3, 2.0, 3.2, "#ffa040", 1.0], [1.6, 3.2, 1.6, 3.4, "#58c8ff", 0.7]] } }, k < 0 ? -20 : 940, 262);

  // The name in solid letters
  const T = { cream: mat("#fff4d8", "#f0d9a4", { id: 220 }), yellow: mat("#ffc820", "#eda012", { id: 221 }), dark: mat("#2a2236", "#1d1728", { id: 222 }), gold: gold(), red: mat("#d8372a", "#a62522", { id: 223 }) };
  const n = node(null, [0, 0, 0], [-0.1, 0.24, 0.05]);
  text(n, "WARDEN", 2.45, 0.7, T.yellow, [0, 0.75, 0]);
  put(n, plate([[-3.7, -0.62], [3.6, -0.5], [3.85, 0.5], [-3.5, 0.6]], 0.3, 0.05), T.red, [0.1, -1.35, 0.05]);
  text(n, "OF ULTRAMAR", 1.0, 0.24, T.cream, [0.12, -1.36, 0.3]);
  eagle(n, [0, 2.45, -0.2], 1.25, T.gold); skull(n, [0, 2.35, 0.6], 0.95);
  lay(n, { w: 960, h: 700, ppu: 92, pitch: 0.05, line: 3, lit: { key: [-0.4, 0.75, 0.6], sun: "#fff0d0", shade: "#7a4a78", rim: "#ff6a2a", rimDir: [0.8, 0.4], reach: 7, wob: 0.3, lamps: [] } }, 20, 45);

  // Printed dots in the shade and a dark foot for the bar
  const img = c.getImageData(0, 0, W, H); const d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; const l = d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11; const [u, v] = [(x + y) / 6.4, (x - y) / 6.4]; const dot = Math.hypot(u - Math.round(u), v - Math.round(v)); let m = l > 22 && l < 95 && dot < 0.36 * (1 - l / 95) + 0.06 ? 0.7 : 1; m *= 1 - 0.75 * Math.max(0, (y - 800) / 280); if (m < 1) for (let i = 0; i < 3; i++) d[o + i] *= m; }
  c.putImageData(img, 0, 0);
  for (let i = 0; i < 70; i++) { const [x, y, r] = [rnd(0, W), rnd(250, H), rnd(1.5, 5)]; c.fillStyle = i % 3 ? "#ffb03a" : "#ff6a1c"; c.beginPath(); c.moveTo(x, y - r * 1.6); c.lineTo(x + r, y); c.lineTo(x, y + r * 1.4); c.lineTo(x - r, y); c.fill(); }
  return page.toDataURL("image/png").split(",")[1];
}
