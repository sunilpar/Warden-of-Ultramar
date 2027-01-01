/*
 * The painted part of the skill cards: backdrops, light, smoke, lightning, debris and frames.
 * Everything is drawn in 512 x 800 with flat tones and pen outlines, so it sits with the inked figures.
 */
const [W, H] = [512, 800];
const INK = "#140f1c";
const TAU = Math.PI * 2;
let q = 1;
export const seed = (n) => (q = n * 7919 + 13);
export const rnd = (a = 0, b = 1) => { q = (q * 16807) % 2147483647; return a + (b - a) * (q / 2147483647); };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const alpha = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
const sheet = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d", { willReadFrequently: true }); x.lineJoin = x.lineCap = "round"; return x; };

// ------------------------------------------------------------- noise
const grid = new Float32Array(65536);
{ let s = 99; for (let i = 0; i < 65536; i++) { s = (s * 16807) % 2147483647; grid[i] = s / 2147483647; } }
function noise(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [u, v] = [x - i, y - j];
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const g = (a, b) => grid[((b & 255) << 8) | (a & 255)];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}
export const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1 + 9, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 5) * 0.15 + noise(x * 9, y * 9) * 0.08;

/** Paint every pixel from a value 0..1 through flat colour steps with soft, brushy borders. */
function wash(c, colours, value, soft = 0.12) {
  const img = c.getImageData(0, 0, W, H);
  const list = colours.map(rgb);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = Math.min(0.9999, Math.max(0, value(x, y))) * (list.length - 1);
    const i = Math.floor(v);
    const k = Math.min(1, Math.max(0, (v - i - 0.5) / soft + 0.5));
    const o = (y * W + x) * 4;
    const dry = 1 + (noise(x * 0.5, y * 0.07) - 0.5) * 0.07; // brush hairs
    for (let n = 0; n < 3; n++) img.data[o + n] = (list[i][n] * (1 - k) + list[i + 1][n] * k) * dry;
    img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}
export function glow(c, x, y, r, colour, a = 1, sy = 1) {
  c.save(); c.translate(x, y); c.scale(1, sy);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, alpha(colour, a)); g.addColorStop(0.4, alpha(colour, a * 0.42)); g.addColorStop(1, alpha(colour, 0));
  c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); c.restore();
}
const shape = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
function inked(c, fill, w = 5, line = INK) { if (w) { c.lineWidth = w; c.strokeStyle = line; c.stroke(); } c.fillStyle = fill; c.fill(); }

/** Wedges of light or shadow shooting out of a point. */
export function rays(c, x, y, n, r0, r1, colour, a, wide = 1) {
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU + rnd(-0.5, 0.5) * (TAU / n);
    const w = rnd(0.12, 0.42) * (TAU / n) * wide;
    const s = r0 * rnd(0.8, 1.6);
    const e = r1 * rnd(0.75, 1.2);
    c.fillStyle = alpha(colour, a * rnd(0.45, 1));
    shape(c, [[x + Math.cos(t) * s, y + Math.sin(t) * s], [x + Math.cos(t - w) * e, y + Math.sin(t - w) * e], [x + Math.cos(t + w) * e, y + Math.sin(t + w) * e]]);
    c.fill();
  }
}
/** Speed lines along one direction. */
function streaks(c, n, angle, len, colours, a, box = [0, 0, W, H]) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  for (let i = 0; i < n; i++) {
    const [x, y, l, w] = [rnd(box[0], box[2]), rnd(box[1], box[3]), len * rnd(0.4, 1.3), rnd(1.2, 7)];
    c.fillStyle = alpha(colours[i % colours.length], a * rnd(0.4, 1));
    shape(c, [[x, y], [x + dx * l * 0.3 - dy * w, y + dy * l * 0.3 + dx * w], [x + dx * l, y + dy * l], [x + dx * l * 0.3 + dy * w, y + dy * l * 0.3 - dx * w]]);
    c.fill();
  }
}
/** Lightning as a drawn shape: dark edge, colour, white heart, with side branches. */
function bolt(c, a, b, w, tone, { wild = 0.2, kids = 3, ink = 6, steps = 7 } = {}) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dy);
  const [nx, ny] = [-dy / len, dx / len];
  const mid = [a];
  for (let i = 1; i < steps; i++) { const t = (i + rnd(-0.25, 0.25)) / steps; const o = (i % 2 ? 1 : -1) * rnd(0.35, 1) * len * wild * (0.4 + Math.sin(t * Math.PI) * 0.6); mid.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o]); }
  mid.push(b);
  const outline = (k) => { const l = []; const r = []; mid.forEach(([x, y], i) => { const t = i / (mid.length - 1); const v = w * k * (i === mid.length - 1 ? 0.04 : 1 - t * 0.72) * (i ? rnd(0.85, 1.15) : 0.7); l.push([x + nx * v, y + ny * v]); r.unshift([x - nx * v, y - ny * v]); }); return [...l, ...r]; };
  for (let i = 0; i < kids; i++) { const m = mid[1 + Math.floor(rnd(0, mid.length - 2))]; const t = Math.atan2(dy, dx) + (rnd() > 0.5 ? 1 : -1) * rnd(0.35, 1.0); const l = len * rnd(0.18, 0.4); bolt(c, m, [m[0] + Math.cos(t) * l, m[1] + Math.sin(t) * l], w * 0.42, tone, { wild: wild * 1.1, kids: l > 90 ? 1 : 0, ink: ink * 0.65, steps: 5 }); }
  const keep = q;
  c.save(); c.shadowColor = tone[0]; c.shadowBlur = w * 3.2; q = keep; shape(c, outline(1.3)); c.fillStyle = alpha(tone[0], 0.9); c.fill(); c.fill(); c.restore();
  if (ink) { q = keep; shape(c, outline(1.25)); c.lineWidth = ink; c.strokeStyle = INK; c.stroke(); }
  q = keep; shape(c, outline(1.25)); c.fillStyle = tone[0]; c.fill();
  q = keep; shape(c, outline(0.86)); c.fillStyle = tone[1]; c.fill();
  q = keep; shape(c, outline(0.42)); c.fillStyle = "#ffffff"; c.fill();
}
/** Comic blast: a spiky cloud in nested tones. */
export function blast(c, x, y, r, tones, { n = 15, spike = 0.45, ink = 7, turn = 0, sy = 1 } = {}) {
  const lobes = Array.from({ length: n * 2 }, (_, i) => (i % 2 ? rnd(0.52, 0.66) : 1 + rnd(-spike, spike)));
  tones.forEach((t, k) => {
    const s = r * (1 - k * (0.8 / tones.length));
    c.beginPath();
    const at = (i) => { const m = lobes[((i % (n * 2)) + n * 2) % (n * 2)]; const a = (i / (n * 2)) * TAU + turn; const v = s * (i % 2 ? m : 0.62 + (m - 0.62) * (1 - k * 0.12)); return [x + Math.cos(a) * v, y + Math.sin(a) * v * sy]; };
    for (let i = 0; i <= n * 2; i += 2) { const p = at(i); if (!i) c.moveTo(...p); else { const v = at(i - 1); c.quadraticCurveTo(v[0], v[1], p[0], p[1]); } }
    c.closePath();
    inked(c, t, k ? 0 : ink);
  });
}
function puff(c, x, y, r, base, dark, light, ink = 5) {
  const blobs = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * TAU + rnd(-0.3, 0.3); return [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.5, r * rnd(0.42, 0.62)]; });
  blobs.push([x, y, r * 0.72]);
  if (ink) { c.fillStyle = INK; for (const [a, b, s] of blobs) { c.beginPath(); c.arc(a, b, s + ink, 0, TAU); c.fill(); } }
  for (const [k, ox, oy, col] of [[1, 0, 0, dark], [0.94, -0.07, -0.1, base], [0.62, -0.18, -0.26, light]]) { c.fillStyle = col; for (const [a, b, s] of blobs) { c.beginPath(); c.arc(a + r * ox, b + r * oy, s * k, 0, TAU); c.fill(); } }
}
function spark(c, x, y, r, colour) { shape(c, [[x, y - r], [x + r * 0.24, y - r * 0.24], [x + r, y], [x + r * 0.24, y + r * 0.24], [x, y + r], [x - r * 0.24, y + r * 0.24], [x - r, y], [x - r * 0.24, y - r * 0.24]]); c.save(); c.shadowColor = colour; c.shadowBlur = r * 1.6; c.fillStyle = colour; c.fill(); c.restore(); shape(c, [[x, y - r * 0.5], [x + r * 0.5, y], [x, y + r * 0.5], [x - r * 0.5, y]]); c.fillStyle = "#fff"; c.fill(); }
function rock(c, x, y, r, tones, ink = 4) {
  const n = 7; const t0 = rnd(0, TAU);
  const p = Array.from({ length: n }, (_, i) => { const a = t0 + (i / n) * TAU; const v = r * rnd(0.72, 1.12); return [x + Math.cos(a) * v, y + Math.sin(a) * v]; });
  shape(c, p); inked(c, tones[1], ink);
  const m = [x - r * 0.12, y - r * 0.18];
  p.forEach((a, i) => { const b = p[(i + 1) % n]; const nx = (a[0] + b[0]) / 2 - x; const ny = (a[1] + b[1]) / 2 - y; const l = (-nx - ny * 1.3) / r; shape(c, [m, a, b]); c.fillStyle = l > 0.45 ? tones[2] : l < -0.5 ? tones[0] : tones[1]; c.fill(); });
}
/** A ring on the ground, brushed so it breaks up. */
function wave(c, x, y, r, w, tone, sy, gaps = 0.3, ink = 5) {
  const n = 40;
  for (const [k, col] of ink ? [[1.9, INK], [1.25, tone[0]], [0.55, tone[1]]] : [[1.25, tone[0]], [0.55, tone[1]]]) {
    const s = q;
    c.fillStyle = col;
    let i = 0;
    while (i < n) {
      const len = 3 + Math.floor(rnd(0, 9));
      if (rnd() > gaps) { const [a0, a1] = [(i / n) * TAU, (Math.min(n + 1, i + len) / n) * TAU]; const out = []; const inn = []; for (let j = 0; j <= 14; j++) { const t = j / 14; const a = a0 + (a1 - a0) * t; const v = w * k * Math.sin(Math.PI * (0.06 + t * 0.88)); out.push([x + Math.cos(a) * (r + v), y + Math.sin(a) * (r + v) * sy]); inn.unshift([x + Math.cos(a) * (r - v), y + Math.sin(a) * (r - v) * sy]); } shape(c, [...out, ...inn]); c.fill(); }
      i += len;
    }
    q = s;
  }
  for (let i = 0; i < 40; i++) rnd();
}
/** Printed dots that grow toward dark corners. */
function dots(c, colour, a, size) { c.fillStyle = alpha(colour, a); const s = 11; for (let j = 0; j * s * 0.87 < H + s; j++) for (let i = 0; i * s < W + s; i++) { const [x, y] = [i * s + (j % 2) * s * 0.5, j * s * 0.87]; const r = size(x / W, y / H) * s * 0.62; if (r > 0.7) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } } }
/** Pen strokes creeping in from the edges. */
function corners(c, a = 0.8) {
  const g = c.createRadialGradient(W / 2, H * 0.46, 210, W / 2, H * 0.46, 520); g.addColorStop(0, "rgba(20,12,34,0)"); g.addColorStop(1, `rgba(16,9,28,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) { const side = i % 4; const t = rnd(); const [x, y] = side === 0 ? [t * W, 0] : side === 1 ? [t * W, H] : side === 2 ? [0, t * H] : [W, t * H]; const ang = Math.atan2(H * 0.46 - y, W / 2 - x) + rnd(-0.12, 0.12); const l = rnd(26, 105); const w = rnd(1.2, 4); c.fillStyle = alpha(INK, 0.75); shape(c, [[x - Math.sin(ang) * w, y + Math.cos(ang) * w], [x + Math.cos(ang) * l, y + Math.sin(ang) * l], [x + Math.sin(ang) * w, y - Math.cos(ang) * w]]); c.fill(); }
}
/** One claw or blade swipe. */
function swipe(c, a, m, b, w, tones, ink = 7) {
  const at = (t, k) => { const x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * m[0] + t * t * b[0]; const y = (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * m[1] + t * t * b[1]; const dx = 2 * (1 - t) * (m[0] - a[0]) + 2 * t * (b[0] - m[0]); const dy = 2 * (1 - t) * (m[1] - a[1]) + 2 * t * (b[1] - m[1]); const l = Math.hypot(dx, dy) || 1; const v = w * k * Math.sin(Math.PI * t ** 0.7) ** 0.9; return [x - (dy / l) * v, y + (dx / l) * v]; };
  tones.forEach((col, i) => { const k = 1 - i * 0.32; const p = []; for (let j = 0; j <= 26; j++) p.push(at(j / 26, k)); for (let j = 26; j >= 0; j--) p.push(at(j / 26, -k * 0.35)); shape(c, p); if (!i) { c.save(); c.shadowColor = col; c.shadowBlur = 26; c.fillStyle = col; c.fill(); c.restore(); inked(c, col, ink); } else { c.fillStyle = col; c.fill(); } });
}
function shell(c, x, y, r, t) { c.save(); c.translate(x, y); c.rotate(t); c.beginPath(); c.roundRect(-r, -r * 0.42, r * 1.7, r * 0.84, r * 0.12); inked(c, "#c98524", 5); c.fillStyle = "#ffd977"; c.fillRect(-r * 0.9, -r * 0.3, r * 1.4, r * 0.2); c.fillStyle = "#7d4d15"; c.fillRect(-r * 0.75, -r * 0.42, r * 0.14, r * 0.84); c.restore(); }
function drops(c, list) { for (const [x, y, r, t] of list) { c.save(); c.translate(x, y); c.rotate(t); c.beginPath(); c.moveTo(0, -r * 2.3); c.quadraticCurveTo(r * 1.05, -r * 0.3, r * 0.86, r * 0.3); c.arc(0, r * 0.25, r * 0.87, 0, Math.PI); c.quadraticCurveTo(-r * 1.05, -r * 0.3, 0, -r * 2.3); inked(c, "#c5142a", 5); c.fillStyle = "#ff6a6e"; c.beginPath(); c.ellipse(-r * 0.32, r * 0.1, r * 0.16, r * 0.36, 0.3, 0, TAU); c.fill(); c.restore(); } }
/** Cracks running out over the ground. */
function cracks(c, x, y, r, n, sy, hot) { for (let i = 0; i < n; i++) { let a = (i / n) * TAU + rnd(-0.2, 0.2); let [px, py] = [x, y]; const pts = [[px, py]]; const l = r * rnd(0.6, 1.15); for (let k = 0; k < 5; k++) { a += rnd(-0.42, 0.42); px += Math.cos(a) * l * 0.2; py += Math.sin(a) * l * 0.2 * sy; pts.push([px, py]); } for (const [w, col] of [[15, INK], [7, hot[0]], [2.6, hot[1]]]) for (let k = 1; k < pts.length; k++) { c.beginPath(); c.moveTo(...pts[k - 1]); c.lineTo(...pts[k]); c.lineWidth = w * (1.15 - k * 0.2); c.strokeStyle = col; c.stroke(); } } }

const polar = (x, y, cx, cy, sy = 1) => { const [dx, dy] = [x - cx, (y - cy) / sy]; return [Math.hypot(dx, dy), Math.atan2(dy, dx)]; };

/** name -> tier -> layers "backdrop", "behind", "front" */
const SCENES = {
  sword(t, back, behind, front) {
    const [cx, cy] = [150, 640];
    wash(back, t ? ["#0a0f30", "#14286a", "#1f4fae", "#3a8fe8", "#8fdcff", "#f2feff"] : ["#10163a", "#1a2e68", "#285398", "#4a88c8", "#98cdea"], (x, y) => { const [r, a] = polar(x, y, cx, cy); return (t ? 0.98 : 0.9) - Math.abs(r - 430) / 420 + (fbm(a * 5 + 4, r * 0.012) - 0.5) * 0.7; });
    for (const [n, col, o] of [[44, "#eafcff", 0.5], [30, "#0c1438", 0.6]]) for (let i = 0; i < n; i++) { const [r, a0, len, w] = [rnd(190, 760), rnd(-2.2, 0.1), rnd(0.15, 0.6), rnd(1.5, 7)]; const p = []; const q2 = []; for (let k = 0; k <= 12; k++) { const a = a0 + (len * k) / 12; const v = w * Math.sin((k / 12) * Math.PI); p.push([cx + Math.cos(a) * (r + v), cy + Math.sin(a) * (r + v)]); q2.unshift([cx + Math.cos(a) * (r - v), cy + Math.sin(a) * (r - v)]); } shape(back, [...p, ...q2]); back.fillStyle = alpha(col, o * rnd(0.4, 1)); back.fill(); }
    dots(back, "#0a1030", 0.5, (x, y) => Math.max(0, x * 0.5 + y * 0.75 - 0.72)); corners(back, 0.72);
    glow(behind, 280, 330, 300, "#58c8ff", t ? 0.75 : 0.45);
    swipe(behind, [20, 250], [330, 20], [500, 560], t ? 64 : 46, ["#1f78f0", "#6fd4ff", "#f4feff"]);
    if (t) { // and the arc that flies on
      swipe(behind, [200, 60], [520, 60], [506, 400], 34, ["#1f78f0", "#8fe2ff", "#ffffff"]);
      swipe(front, [-10, 560], [170, 790], [470, 690], 40, ["#1f78f0", "#6fd4ff", "#f4feff"]);
      swipe(front, [60, 700], [200, 820], [400, 770], 16, ["#1f78f0", "#b8f2ff", "#ffffff"], 5);
      for (const [a, b] of [[[330, 90], [470, 250]], [[90, 560], [30, 380]]]) bolt(front, a, b, 7, ["#37b7ff", "#c8f6ff"], { wild: 0.18, kids: 1 });
    } else swipe(front, [30, 640], [180, 780], [420, 700], 20, ["#1f78f0", "#8fe2ff", "#ffffff"], 6);
    streaks(front, t ? 18 : 9, -0.8, 120, ["#ffffff", "#9fe6ff"], 0.85, [200, 40, W, 420]);
    for (let i = 0; i < (t ? 26 : 13); i++) spark(front, rnd(20, 492), rnd(30, 770), rnd(4, t ? 14 : 10), "#9fe6ff");
  },
  bash(t, back, behind, front) {
    const [hx, hy] = [104, 372]; const T = t ? ["#ff9a2a", "#ffe9a8"] : ["#4ab8ff", "#dff8ff"];
    wash(back, t ? ["#160f2c", "#3c1c3c", "#8a3430", "#dc6a24", "#ffb648", "#fff2b4"] : ["#0e1436", "#1a2f66", "#2b5a9a", "#5398cc", "#a6dcf0", "#f4feff"], (x, y) => { const [r, a] = polar(x, y, hx, hy); return 1.0 - r / 640 + (fbm(a * 3.6 + 2, r * 0.005) - 0.5) * 0.62; });
    rays(back, hx, hy, 28, 90, 950, T[1], 0.36); rays(back, hx, hy, 18, 200, 950, "#120c28", 0.42);
    dots(back, "#120c28", 0.5, (x, y) => Math.max(0, x * 0.72 + Math.abs(y - 0.5) * 0.8 - 0.62)); corners(back, 0.66);
    if (t) behind.ghosts = [[150, 0, 0.45], [84, 0, 0.7]];
    for (const [r, w] of t ? [[150, 12], [232, 17]] : [[166, 11]]) wave(behind, hx + 20, hy, r, w, T, 1.5, 0.3);
    blast(behind, hx + 18, hy, t ? 190 : 140, t ? ["#c8321a", "#ff7a1f", "#ffc23f", "#fff3b8", "#ffffff"] : ["#1c6ed0", "#4ab8ff", "#b8ecff", "#ffffff"], { n: 13, spike: 0.42, ink: 8 });
    // Shots thrown back the way they came
    for (const [x, y, a, k] of t ? [[70, 120, -2.5, 1.2], [30, 250, -2.9, 0.9], [60, 620, 2.4, 1.1], [160, 50, -2.0, 0.8]] : [[62, 170, -2.5, 1], [48, 580, 2.5, 0.9]]) { front.save(); front.translate(x, y); front.rotate(a); shape(front, [[58 * k, 0], [20 * k, -15 * k], [-96 * k, 0], [20 * k, 15 * k]]); inked(front, "#ff6a24", 6); shape(front, [[48 * k, 0], [18 * k, -7 * k], [-50 * k, 0], [18 * k, 7 * k]]); front.fillStyle = "#fff0b0"; front.fill(); front.restore(); }
    for (const [x, y, r] of [[60, 750, 60], [190, 772, 52], [330, 766, 58], [460, 748, 62]]) puff(front, x, y, r, t ? "#b87a5a" : "#9ccbe6", t ? "#6a4048" : "#5b87b4", t ? "#f0c08a" : "#e8f8ff");
    streaks(front, t ? 26 : 12, 0.03, 240, ["#ffffff", T[1]], 0.8, [250, 90, 640, 740]);
    for (let i = 0; i < (t ? 22 : 12); i++) { const a = rnd(1.7, 4.6); const d = rnd(90, t ? 260 : 200); rock(front, hx + 60 + Math.cos(a) * d, hy + Math.sin(a) * d * 1.3, rnd(5, t ? 20 : 15), t ? ["#4a2c38", "#8a5a50", "#e0a878"] : ["#2a3358", "#5a6a9c", "#b0c4e4"]); }
    for (let i = 0; i < 16; i++) spark(front, rnd(20, 330), rnd(60, 700), rnd(4, 13), T[1]);
  },
  servo(t, back, behind, front) {
    const aim = [t ? 214 : 226, 690];
    wash(back, t ? ["#1a0820", "#431030", "#8a1c34", "#d6402c", "#ff8a4a", "#ffe6b8"] : ["#1a1030", "#38204a", "#6a2f54", "#a84a4c", "#e08a58"], (x, y) => { const [r, a] = polar(x, y, aim[0], aim[1]); return (t ? 1.0 : 0.92) - r / 640 + (fbm(a * 3 + 9, r * 0.005) - 0.5) * 0.6; });
    rays(back, aim[0], aim[1], 24, 70, 900, "#ffd8a0", t ? 0.32 : 0.2); rays(back, aim[0], aim[1], 14, 200, 900, "#160a24", 0.42);
    // Cogs of the machine cult, half in the dark
    for (const [x, y, r, n] of [[430, 120, 150, 14], [60, 250, 104, 11]]) { const p = []; for (let i = 0; i < n * 4; i++) { const a = (i / (n * 4)) * TAU; const k = i % 4 < 2 ? r : r * 0.82; p.push([x + Math.cos(a) * k, y + Math.sin(a) * k]); } shape(back, p); back.lineWidth = 7; back.strokeStyle = alpha(INK, 0.6); back.stroke(); back.fillStyle = alpha("#2a1230", 0.55); back.fill(); back.beginPath(); back.arc(x, y, r * 0.5, 0, TAU); back.stroke(); back.fillStyle = alpha("#ff9a5a", 0.16); back.fill(); }
    dots(back, "#160a24", 0.5, (x, y) => Math.max(0, Math.hypot(x - 0.45, (y - 0.8) * 0.9) * 1.4 - 0.62)); corners(back, 0.74);
    glow(front, aim[0], aim[1], 170, "#ff6a3a", 0.8);
    const beam = (c, a, w) => { const d = Math.hypot(aim[0] - a[0], aim[1] - a[1]); const [nx, ny] = [-(aim[1] - a[1]) / d, (aim[0] - a[0]) / d]; c.save(); c.shadowColor = "#ff3a22"; c.shadowBlur = 26; for (const [k, col] of [[1.9, INK], [1.3, "#ff2f1c"], [0.75, "#ff9a5a"], [0.34, "#ffffff"]]) { shape(c, [[a[0] + nx * w * k, a[1] + ny * w * k], [aim[0] + nx * w * k * 0.7, aim[1] + ny * w * k * 0.7], [aim[0] - nx * w * k * 0.7, aim[1] - ny * w * k * 0.7], [a[0] - nx * w * k, a[1] - ny * w * k]]); c.fillStyle = col; c.fill(); c.shadowBlur = 0; } c.restore(); };
    beam(behind, [116, 216], 8); beam(behind, [372, 196], 8);
    if (t) { beam(behind, [84, 372], 7); beam(behind, [412, 344], 7); }
    beam(front, t ? [196, 484] : [196, 484], 11);
    blast(front, aim[0], aim[1], t ? 112 : 80, ["#c8281a", "#ff6a24", "#ffc23f", "#fff3b8", "#ffffff"], { n: 12, spike: 0.46, ink: 7 });
    for (const [x, y, r] of [[50, 776, 52], [360, 782, 50], [474, 760, 60]]) puff(front, x, y, r, "#6a4048", "#43273a", "#a8665a");
    streaks(front, t ? 22 : 12, -1.3, 110, ["#fff0b8", "#ff9a4a"], 0.9, [60, 520, 400, 760]);
    for (let i = 0; i < (t ? 24 : 14); i++) spark(front, aim[0] + rnd(-190, 220), aim[1] + rnd(-210, 90), rnd(4, 13), i % 2 ? "#ffd060" : "#ff7a4a");
  },
  bolter(t, back, behind, front) {
    const [mx, my] = [432, 205];
    wash(back, t ? ["#1d0f24", "#4a1524", "#8f2320", "#d64a1c", "#f58a25", "#ffd069"] : ["#1c1730", "#3a2140", "#6e2a3c", "#b0402f", "#e2702a", "#f7b04e"], (x, y) => { const [r, a] = polar(x, y, mx, my); return 1.02 - r / 680 + (fbm(a * 3.4 + 7, r * 0.004) - 0.5) * 0.7; });
    rays(back, mx, my, 26, 60, 900, t ? "#ffe08a" : "#ffc06a", 0.34); rays(back, mx, my, 20, 180, 900, "#1a0d22", 0.4);
    dots(back, "#1a0d22", 0.5, (x, y) => Math.max(0, (1 - x) * 0.55 + y * 0.62 - 0.55));
    corners(back, 0.7);
    for (const [x, y, r] of [[60, 700, 92], [180, 752, 84], [330, 760, 98], [470, 700, 82]]) puff(behind, x, y, r, "#6a4048", "#43273a", "#97605a");
    if (t) for (const [x, y, r] of [[40, 560, 60], [486, 560, 58]]) puff(behind, x, y, r, "#8a4a3c", "#542c38", "#c4774c");
    streaks(front, t ? 34 : 18, -0.9, 150, ["#fff0b8", "#ffb347"], 0.9, [250, 0, W, 420]);
    blast(front, mx, my, t ? 176 : 122, ["#d2331a", "#ff7a1f", "#ffc23f", "#fff3b8", "#ffffff"], { n: 11, spike: 0.38, turn: -0.4 });
    if (t) { for (const [x, y, k] of [[470, 40, 1], [330, 60, 0.7]]) blast(front, x, y, 52 * k, ["#ff7a1f", "#ffd257", "#fff"], { n: 8, ink: 5 }); }
    const casing = t ? [[250, 250, 26, -0.6], [196, 178, 24, 0.5], [128, 236, 22, 1.4], [112, 120, 20, -0.2], [214, 84, 17, 2.1], [48, 170, 17, 0.8]] : [[230, 226, 25, -0.5], [160, 158, 21, 0.7], [92, 218, 18, 1.6]];
    for (const s of casing) shell(front, ...s);
    for (let i = 0; i < (t ? 24 : 12); i++) spark(front, rnd(270, 505), rnd(20, 410), rnd(4, 13), i % 2 ? "#ffcf5a" : "#ff8a2a");
  },
  shield(t, back, behind, front) {
    wash(back, t ? ["#0a1030", "#12245c", "#1c4a9c", "#2b86d2", "#62c8f2", "#c8f6ff"] : ["#0e1434", "#182a5a", "#24487f", "#3372a8", "#58a6cf"], (x, y) => { const [r, a] = polar(x, y, 256, 400, 1.35); return (t ? 1.02 : 0.95) - r / 420 + (fbm(a * 2.6 + 3, r * 0.006) - 0.5) * 0.45; });
    rays(back, 256, 390, 30, 130, 800, "#c8f4ff", t ? 0.3 : 0.18);
    dots(back, "#0a0f2c", 0.55, (x, y) => Math.max(0, Math.hypot(x - 0.5, (y - 0.5) * 1.1) * 1.5 - 0.42));
    corners(back, 0.75);
    // Force field: hexagons on a dome, brightest at the rim
    const hex = (c, R, a0, a1) => { const s = 46; for (let j = -10; j <= 10; j++) for (let i = -7; i <= 7; i++) { const [x, y] = [256 + (i + (j & 1) * 0.5) * s * 1.732, 400 + j * s * 1.5]; const d = Math.hypot((x - 256) / R, (y - 400) / (R * 1.32)); if (d > 1) continue; const p = Array.from({ length: 6 }, (_, k) => [x + Math.sin((k * TAU) / 6) * s * 0.93, y + Math.cos((k * TAU) / 6) * s * 0.93]); shape(c, p); const e = d ** 3; c.fillStyle = alpha(rnd() > 0.82 ? "#d8fbff" : "#4cc4ff", (a0 + (a1 - a0) * e) * rnd(0.5, 1)); c.fill(); c.lineWidth = 3.4; c.strokeStyle = alpha("#bdf3ff", 0.2 + 0.65 * e); c.stroke(); } };
    hex(behind, 285, 0.06, 0.5);
    behind.lineWidth = 15; behind.strokeStyle = INK; behind.beginPath(); behind.ellipse(256, 400, 268, 368, 0, 0, TAU); behind.stroke(); behind.lineWidth = 8; behind.strokeStyle = t ? "#e6fdff" : "#7fdcff"; behind.stroke();
    glow(behind, 256, 380, 330, "#6fd8ff", t ? 0.6 : 0.35, 1.3);
    if (t) { const T = ["#37b7ff", "#b8f2ff"]; for (const [a, b] of [[[30, 60], [150, 330]], [[486, 90], [372, 300]], [[20, 690], [150, 520]], [[498, 700], [360, 560]]]) bolt(front, a, b, 11, T, { wild: 0.16, kids: 2 }); blast(front, 118, 330, 48, ["#37b7ff", "#b8f2ff", "#fff"], { n: 9, ink: 5 }); blast(front, 392, 548, 42, ["#37b7ff", "#b8f2ff", "#fff"], { n: 9, ink: 5 }); }
    else { swipe(front, [66, 640], [30, 330], [206, 98], 13, ["#8fe6ff", "#ffffff"], 0); }
    for (let i = 0; i < (t ? 20 : 9); i++) spark(front, rnd(20, 492), rnd(30, 770), rnd(4, t ? 13 : 9), "#8fe9ff");
  },
  dash(t, back, behind, front) {
    const A = 0.1;
    wash(back, t ? ["#0c1438", "#143070", "#1f5cb4", "#3a9ee6", "#93e2ff", "#f0fdff"] : ["#121a3c", "#1d3566", "#2f5f98", "#5a96c4", "#a8d4e6"], (x, y) => { const v = (y - 400) * Math.cos(A) - (x - 256) * Math.sin(A); return (t ? 0.88 : 0.82) - Math.abs(v) / 520 + (fbm(x * 0.0035, v * 0.035) - 0.5) * 0.75; });
    streaks(back, 46, Math.PI + A, 420, ["#eafcff", "#8fdcff"], 0.6, [150, 0, 700, H]); streaks(back, 26, Math.PI + A, 380, ["#0c1438"], 0.6, [150, 0, 700, H]);
    dots(back, "#0a1030", 0.5, (x, y) => Math.max(0, Math.abs(y - 0.5) * 1.7 - 0.45)); corners(back, 0.65);
    behind.ghosts = t ? [[172, -18, 0.5], [104, -10, 0.72], [44, -4, 0.9]] : [[112, -10, 0.4], [52, -5, 0.62]];
    streaks(front, t ? 26 : 14, Math.PI + A, 300, ["#ffffff", "#9fe6ff"], 0.85, [260, 90, 720, 760]);
    for (const [x, y, r] of t ? [[450, 706, 74], [352, 742, 62], [240, 762, 54], [140, 772, 40]] : [[440, 730, 60], [340, 758, 48], [236, 774, 36]]) puff(front, x, y, r, "#9ccbe6", "#5b87b4", "#e8f8ff");
    for (let i = 0; i < (t ? 15 : 9); i++) rock(front, rnd(190, 500), rnd(620, 760), rnd(5, 17), ["#3c4468", "#66709a", "#a3aed0"]);
    if (t) { const T = ["#37b7ff", "#c8f6ff"]; bolt(front, [506, 260], [300, 330], 9, T, { wild: 0.14, kids: 2 }); bolt(front, [506, 560], [318, 486], 9, T, { wild: 0.14, kids: 2 }); }
  },
  pulse(t, back, behind, front) {
    const P = t ? ["#a23bff", "#efc8ff"] : ["#2f8dff", "#c2ecff"];
    const cy = 505;
    wash(back, t ? ["#12082c", "#2c1160", "#54209c", "#8b3bdc", "#c47bff", "#f3d6ff"] : ["#0a1030", "#14265c", "#21489a", "#3a7fd6", "#7cc4f6", "#dcf6ff"], (x, y) => { const [r, a] = polar(x, y, 256, cy, 0.8); return 0.95 - r / 560 + Math.sin(r * 0.045) * 0.07 + (fbm(a * 3, r * 0.006) - 0.5) * 0.55; });
    rays(back, 256, cy - 60, 28, 90, 900, P[1], 0.24); corners(back, 0.75);
    glow(behind, 256, cy, 300, P[0], 0.85, 0.6);
    cracks(behind, 256, cy + 60, 300, 11, 0.5, P);
    for (const [r, w] of t ? [[104, 9], [176, 15], [262, 21], [352, 17]] : [[110, 8], [190, 13], [286, 14]]) wave(behind, 256, cy + 50, r, w, P, 0.5, 0.16);
    const n = t ? 9 : 6;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.35; const [c, s] = [Math.cos(a), Math.sin(a)]; bolt(s > 0 ? front : behind, [256 + c * 82, cy - 40 + s * 46], [256 + c * rnd(230, 300), cy - 30 + s * rnd(230, 380)], t ? 13 : 10, P, { wild: 0.15, kids: 2 }); }
    wave(front, 256, cy + 66, t ? 214 : 224, t ? 12 : 9, P, 0.5, 0.62);
    for (let i = 0; i < (t ? 20 : 12); i++) { const a = rnd(0, TAU); const d = rnd(150, 300); rock(front, 256 + Math.cos(a) * d, cy + Math.sin(a) * d * 0.75 - 20, rnd(6, t ? 24 : 17), t ? ["#33234e", "#64508a", "#b49cd8"] : ["#26315a", "#546698", "#a4b8dc"]); }
    for (let i = 0; i < 14; i++) spark(front, rnd(20, 492), rnd(40, 760), rnd(4, 11), P[1]);
  },
  vortex(t, back, behind, front) {
    const [cx, cy] = [256, 400];
    const spin = (x, y, k) => { const [r, a] = polar(x, y, cx, cy); return [r, a + Math.log(r + 14) * 2.5 + k]; };
    wash(back, ["#04120f", "#08302c", "#0d5a49", "#169068", "#3cd08c", "#b4ffd2"], (x, y) => { const [r, a] = spin(x, y, 0); const arm = Math.sin(a * 3) * 0.5 + 0.5; const fine = Math.sin(a * 11 + noise(x * 0.012, y * 0.012) * 7) * 0.5 + 0.5; const hole = Math.min(1, Math.max(0, (r - 48) / 62)); return (0.10 + arm * 0.42 + fine * 0.16 + (fbm(a * 2, r * 0.012) - 0.5) * 0.42 + Math.max(0, 1 - r / 230) * 0.42) * hole * (1 - r / 900); }, 0.2);
    for (let i = 0; i < 34; i++) { // ink along the arms
      const a0 = rnd(0, TAU); const r0 = rnd(70, 190); const p = []; const o = []; const span = rnd(0.5, 1.3); const w = rnd(1.5, 5.5);
      for (let k = 0; k <= 16; k++) { const r = r0 * (1 + (k / 16) * span * 1.4); const a = a0 - Math.log(r / r0) * 2.5; const v = w * Math.sin((k / 16) * Math.PI); p.push([cx + Math.cos(a) * (r + v), cy + Math.sin(a) * (r + v)]); o.unshift([cx + Math.cos(a) * (r - v), cy + Math.sin(a) * (r - v)]); }
      shape(back, [...p, ...o]); back.fillStyle = i % 3 ? alpha(INK, 0.75) : "#c8ffdc"; back.fill();
    }
    corners(back, 0.72);
    glow(behind, cx, cy, 190, "#4dffa8", 0.8);
    behind.fillStyle = "#020807"; behind.beginPath(); behind.arc(cx, cy, 58, 0, TAU); behind.fill();
    behind.lineWidth = 9; behind.strokeStyle = "#d8ffe6"; behind.stroke(); behind.lineWidth = 3; behind.strokeStyle = "#3cd08c"; behind.beginPath(); behind.arc(cx, cy, 72, 0, TAU); behind.stroke();
    if (t) {
      glow(front, cx, cy, 330, "#ff8a2a", 0.85);
      blast(front, cx, cy, 236, ["#b3231a", "#f25a1c", "#ffa42e", "#ffe07a", "#ffffff"], { n: 14, spike: 0.36, ink: 9 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4; puff(behind, cx + Math.cos(a) * 214, cy + Math.sin(a) * 226, 52, "#7a3a34", "#3c2134", "#c46a3c"); }
      streaks(front, 26, -1.2, 90, ["#ffe38a", "#ff8a2a"], 0.9, [40, 90, 470, 760]);
      for (let i = 0; i < 20; i++) spark(front, rnd(20, 492), rnd(40, 760), rnd(5, 14), i % 2 ? "#ffd060" : "#ff8a2a");
    } else { const T = ["#1fd68a", "#d6ffe6"]; for (const a of [0.4, 2.3, 4.4]) bolt(front, [cx + Math.cos(a) * 58, cy + Math.sin(a) * 58], [cx + Math.cos(a) * 250, cy + Math.sin(a) * 300], 8, T, { wild: 0.16, kids: 1 }); for (let i = 0; i < 14; i++) spark(front, rnd(20, 492), rnd(40, 760), rnd(4, 11), "#7dffba"); }
  },
  claw(t, back, behind, front) {
    wash(back, t ? ["#1a0510", "#430a1a", "#7d1020", "#b91c26", "#e5472f", "#ff9a63"] : ["#1e0f2e", "#3c1a48", "#6a2750", "#a03c4c", "#d6673f", "#f2a860"], (x, y) => { const v = (x - 512) * 0.62 + (y - 0) * 0.78; const [r, a] = polar(x, y, 170, 560); return 0.86 - r / 760 + (fbm(v * 0.004, (x * 0.78 - y * 0.62) * 0.02 + 40) - 0.5) * 0.8 + Math.sin(a * 5) * 0.03; });
    streaks(back, 30, 2.25, 430, ["#ffd0a0", "#ff8a5a"], 0.36); streaks(back, 24, 2.25, 420, ["#1a0818"], 0.6);
    dots(back, "#1a0818", 0.55, (x, y) => Math.max(0, x * 0.8 + y * 0.62 - 0.82)); corners(back, 0.72);
    const tones = t ? ["#c80f2a", "#ff5a4e", "#ffe6d8"] : ["#e0503a", "#ffb27a", "#fff6e4"];
    for (let i = 0; i < 4; i++) swipe(behind, [300 + i * 62, 60 + i * 46], [8 + i * 58, 330 + i * 26], [34 + i * 96, 742 - i * 8], 19 + (i === 1 || i === 2 ? 7 : 0), tones);
    if (t) { drops(front, [[96, 700, 26, 0.2], [196, 742, 19, 0.1], [306, 704, 15, -0.1], [58, 604, 13, 0.4], [386, 748, 21, -0.2], [446, 660, 12, -0.3], [150, 640, 9, 0]]); for (let i = 0; i < 26; i++) { front.fillStyle = "#c5142a"; front.beginPath(); front.arc(rnd(20, 490), rnd(470, 780), rnd(2, 7), 0, TAU); front.fill(); } }
    else for (let i = 0; i < 12; i++) spark(front, rnd(20, 400), rnd(420, 770), rnd(4, 12), "#ffc27a");
  },
  slam(t, back, behind, front) {
    const [cx, cy] = [330, 640]; const T = ["#2aa6f0", "#c4f4ff"];
    wash(back, t ? ["#081030", "#10285e", "#1a549c", "#3096d6", "#7cdcf6", "#eefeff"] : ["#0e1636", "#1a2e60", "#2a5490", "#4a8cbe", "#92cce2"], (x, y) => { const [r, a] = polar(x, y, cx, cy); return (t ? 1.04 : 0.94) - r / 720 + (fbm(a * 4, r * 0.005) - 0.5) * 0.6; });
    rays(back, cx, cy, 30, 120, 1000, "#dffaff", t ? 0.36 : 0.22); rays(back, cx, cy, 16, 200, 1000, "#081030", 0.4); corners(back, 0.7);
    // Ground giving way
    behind.fillStyle = "#1c2140"; shape(behind, [[0, 660], [120, 636], [250, 662], [400, 640], [512, 660], [512, 800], [0, 800]]); inked(behind, "#2b3158", 8); shape(behind, [[0, 676], [120, 652], [250, 678], [400, 656], [512, 676], [512, 700], [0, 712]]); behind.fillStyle = "#4b5688"; behind.fill();
    cracks(behind, cx, 700, 340, 12, 0.34, T);
    const ice = (c, x, y, h, w, a) => { c.save(); c.translate(x, y); c.rotate(a); shape(c, [[-w, 0], [-w * 0.55, -h * 0.62], [0, -h], [w * 0.7, -h * 0.5], [w, 0]]); inked(c, "#46b6ea", 7); shape(c, [[-w, 0], [-w * 0.55, -h * 0.62], [0, -h], [-w * 0.1, 0]]); c.fillStyle = "#b9f0ff"; c.fill(); shape(c, [[w * 0.3, 0], [0, -h], [w * 0.7, -h * 0.5], [w, 0]]); c.fillStyle = "#237fc4"; c.fill(); shape(c, [[-w * 0.6, -h * 0.1], [-w * 0.35, -h * 0.55], [-w * 0.15, -h * 0.7], [-w * 0.38, -h * 0.1]]); c.fillStyle = "#fff"; c.fill(); c.restore(); };
    const spikes = t ? [[40, 760, 250, 40, -0.42], [120, 770, 200, 36, -0.26], [474, 760, 240, 42, 0.36], [408, 776, 176, 34, 0.2]] : [[44, 768, 160, 34, -0.36], [468, 768, 170, 36, 0.32]];
    for (const s of spikes) ice(behind, ...s);
    blast(front, cx - 30, 690, t ? 150 : 104, ["#1c7ed0", "#58ccff", "#c8f6ff", "#ffffff"], { n: 13, spike: 0.42, sy: 0.5, ink: 8 });
    for (const [x, y, r] of [[60, 752, 54], [160, 776, 46], [380, 778, 48], [474, 756, 56]]) puff(front, x, y, r, "#8fbcdc", "#4f78a8", "#e4f7ff");
    if (t) for (const s of [[214, 800, 150, 30, -0.1], [322, 806, 176, 32, 0.12]]) ice(front, ...s);
    for (let i = 0; i < (t ? 22 : 13); i++) { const a = rnd(-3.0, -0.14); const d = rnd(130, t ? 400 : 290); rock(front, cx - 30 + Math.cos(a) * d, 690 + Math.sin(a) * d, rnd(6, t ? 24 : 18), ["#2a3358", "#5a6a9c", "#b0c4e4"]); }
    if (t) { bolt(front, [60, 40], [236, 560], 12, T, { wild: 0.12, kids: 3 }); bolt(front, [492, 60], [420, 560], 10, T, { wild: 0.12, kids: 2 }); }
    for (let i = 0; i < 14; i++) spark(front, rnd(20, 492), rnd(330, 740), rnd(4, 12), "#a8efff");
  },
  shock(t, back, behind, front) {
    const T = t ? ["#3a7bff", "#c6e8ff"] : ["#2f8dff", "#bfe6ff"]; const hand = [246, 372];
    wash(back, ["#070b24", "#0e1a48", "#18367e", "#2a62bc", "#5aa4ee", "#d2f0ff"], (x, y) => { const [r, a] = polar(x, y, hand[0], hand[1] - 60); const cloud = fbm(x * 0.008, y * 0.011 + 20); return (y < 300 ? cloud * 0.5 * (1 - y / 420) : 0) + (t ? 0.86 : 0.76) - r / 520 + (fbm(a * 2.4, r * 0.007) - 0.5) * 0.5; });
    rays(back, hand[0], hand[1], 26, 90, 900, "#d8f2ff", t ? 0.26 : 0.18); corners(back, 0.78);
    for (const [x, y, r] of [[40, 40, 88], [170, 14, 96], [320, 22, 100], [466, 44, 90]]) puff(behind, x, y, r, "#33467c", "#1a2450", "#6a86c0");
    glow(behind, hand[0], hand[1], 260, "#7fd0ff", 0.9);
    bolt(behind, [300, 30], hand, t ? 34 : 28, T, { wild: 0.13, kids: 4, ink: 9 });
    if (t) { bolt(behind, [90, 40], [40, 640], 15, T, { wild: 0.1, kids: 4 }); bolt(behind, [452, 50], [476, 660], 15, T, { wild: 0.1, kids: 4 }); }
    blast(front, hand[0], hand[1] - 12, t ? 104 : 78, ["#2f8dff", "#9fdcff", "#ffffff"], { n: 12, spike: 0.5, ink: 7 });
    const n = t ? 9 : 6;
    for (let i = 0; i < n; i++) { const a = -2.9 + (i / (n - 1)) * 5.9 - 0.1; bolt(front, [hand[0] + Math.cos(a) * 40, hand[1] + Math.sin(a) * 34], [hand[0] + Math.cos(a) * rnd(150, 232), hand[1] + Math.sin(a) * rnd(150, 250)], t ? 9 : 7, T, { wild: 0.2, kids: 1 }); }
    for (let i = 0; i < (t ? 22 : 12); i++) spark(front, rnd(20, 492), rnd(170, 760), rnd(4, 12), "#a8dcff");
  },
  heal(t, back, behind, front) {
    const [cx, cy] = [256, 372];
    wash(back, t ? ["#07231c", "#0d4a34", "#1a7d4c", "#3cba66", "#9cf08e", "#fbffd2"] : ["#0a2622", "#12463a", "#1f6e52", "#3aa06a", "#86d890"], (x, y) => { const [r, a] = polar(x, y, cx, cy, 1.15); return (t ? 1.03 : 0.95) - r / 480 + (fbm(a * 2.6 + 11, r * 0.006) - 0.5) * 0.42; });
    rays(back, cx, cy, 24, 130, 900, t ? "#fff6b8" : "#d8ffd0", t ? 0.42 : 0.26);
    dots(back, "#07231c", 0.5, (x, y) => Math.max(0, Math.hypot(x - 0.5, (y - 0.47) * 1.1) * 1.6 - 0.5)); corners(back, 0.7);
    glow(behind, cx, cy, 330, t ? "#fff0a0" : "#a8ffb8", 0.75);
    for (const [r, w] of t ? [[232, 9], [300, 6]] : [[238, 7]]) wave(behind, cx, cy, r, w, t ? ["#ffd65a", "#fffbe0"] : ["#4be08a", "#e6ffe8"], 1.12, 0.12, 4);
    // Rising signs of life
    const plus = (c, x, y, r) => { const a = r * 0.36; shape(c, [[x - a, y - r], [x + a, y - r], [x + a, y - a], [x + r, y - a], [x + r, y + a], [x + a, y + a], [x + a, y + r], [x - a, y + r], [x - a, y + a], [x - r, y + a], [x - r, y - a], [x - a, y - a]]); inked(c, "#4bea86", 6); c.save(); c.scale(1, 1); c.fillStyle = "#e6ffe8"; c.fillRect(x - a * 0.45, y - r * 0.72, a * 0.9, r * 1.44); c.fillRect(x - r * 0.72, y - a * 0.45, r * 1.44, a * 0.9); c.restore(); };
    for (const p of t ? [[80, 640, 30], [160, 724, 22], [430, 650, 32], [352, 730, 24], [256, 690, 36], [60, 520, 16], [462, 520, 17], [300, 768, 15], [96, 756, 14]] : [[96, 666, 24], [412, 680, 26], [256, 716, 30], [176, 760, 15], [340, 766, 16]]) plus(front, ...p);
    for (let i = 0; i < 26; i++) { const [x, y, h] = [rnd(30, 482), rnd(520, 780), rnd(30, 100)]; const g = front.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, "rgba(214,255,216,0)"); g.addColorStop(1, "rgba(150,255,176,.75)"); front.fillStyle = g; front.fillRect(x, y - h, rnd(2, 5), h); }
    for (let i = 0; i < (t ? 22 : 12); i++) spark(front, rnd(20, 492), rnd(30, 770), rnd(4, 13), t ? "#ffe88a" : "#b6ffc4");
  },
};

/** Backdrop, behind and front of one card, as canvases. `subject` is only used for after-images. */
export function scene(name, tier, subject) {
  seed(name.length * 31 + name.charCodeAt(0) + tier * 7);
  const [back, behind, front] = [sheet(), sheet(), sheet()];
  SCENES[name](tier, back, behind, front);
  for (const [dx, dy, a] of behind.ghosts ?? []) {
    const g = sheet(); g.drawImage(subject, dx, dy); g.globalCompositeOperation = "source-in"; const l = g.createLinearGradient(0, 0, W, 0); l.addColorStop(0, "#d6f6ff"); l.addColorStop(1, "#3b8fe6"); g.fillStyle = l; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 26; i++) { const y = rnd(0, H); g.fillRect(rnd(200, 420), y, W, rnd(2, 9)); }
    behind.globalAlpha = a; behind.drawImage(g.canvas, 0, 0); behind.globalAlpha = 1;
  }
  return { backdrop: back.canvas, behind: behind.canvas, front: front.canvas };
}

// ------------------------------------------------------------- frames
const RARITY = [ // metal dark, metal, metal light, glow, ornament 0..3
  ["#4a4d58", "#9296a3", "#e4e7ee", "#ffffff", 0], ["#0f4a2c", "#2a9a54", "#a8f0b0", "#5cffa0", 0], ["#143a86", "#2f74e0", "#a8d4ff", "#59b4ff", 1], ["#431a80", "#8c3ce0", "#e0b4ff", "#c46aff", 1], ["#7a4410", "#e09a26", "#fff0a8", "#ffd84a", 2],
  ["#6a0f18", "#cf2430", "#ffaaa0", "#ff5a4a", 2], ["#0e5a74", "#20b4d8", "#fff0a8", "#6ff4ff", 3], ["#8a3a78", "#e07ab8", "#fff0c8", "#ffb4ea", 3], ["#3c4048", "#7a808c", "#d4b48a", "#ffd0a0", 1],
];
/** A cast metal border with a clear window; the plate at the bottom holds the level. */
export function frame(i) {
  const [dark, mid, light, lit, rank] = RARITY[i];
  const c = sheet(); seed(i + 3);
  const cut = (m, k) => [[m + k, m], [W - m - k, m], [W - m, m + k], [W - m, H - m - k], [W - m - k, H - m], [m + k, H - m], [m, H - m - k], [m, m + k]];
  const trace = (pts) => { pts.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  const band = (a, ka, b, kb, fill) => { c.beginPath(); trace(cut(a, ka)); trace(cut(b, kb).reverse()); c.fillStyle = fill; c.fill(); };
  const metal = c.createLinearGradient(0, 0, W * 0.75, H); for (const [s, col] of [[0, light], [0.12, mid], [0.3, dark], [0.36, light], [0.42, mid], [0.62, dark], [0.7, mid], [0.76, light], [0.84, mid], [1, dark]]) metal.addColorStop(s, col);
  band(2, 34, 44, 40, INK); band(9, 33, 37, 39, metal);
  // Bevel: light on the upper left, shade on the lower right
  c.lineWidth = 4; c.strokeStyle = light; c.beginPath(); c.moveTo(12, H - 50); c.lineTo(12, 46); c.lineTo(46, 12); c.lineTo(W - 46, 12); c.stroke();
  c.strokeStyle = alpha(INK, 0.6); c.beginPath(); c.moveTo(W - 13, 50); c.lineTo(W - 13, H - 46); c.lineTo(W - 46, H - 13); c.lineTo(50, H - 13); c.stroke();
  c.strokeStyle = alpha(lit, 0.9); c.lineWidth = 3; c.beginPath(); trace(cut(40, 40)); c.stroke();
  for (let k = 0; k < 60; k++) { const side = k % 4; const t = rnd(0.1, 0.9); const [x, y] = [side < 2 ? t * W : side === 2 ? rnd(12, 34) : W - rnd(12, 34), side === 0 ? rnd(12, 34) : side === 1 ? H - rnd(12, 34) : t * H]; c.fillStyle = alpha(k % 3 ? INK : light, 0.4); c.fillRect(x, y, rnd(2, 10), rnd(1.5, 3)); } // scratches
  // Corner plates
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
    c.save(); c.translate(x, y); c.scale(sx, sy);
    shape(c, rank ? [[40, 4], [118, 4], [98, 26], [66, 34], [34, 66], [26, 98], [4, 118], [4, 40]] : [[38, 4], [92, 4], [76, 30], [30, 76], [4, 92], [4, 38]]);
    const g = c.createLinearGradient(0, 0, 90, 90); g.addColorStop(0, light); g.addColorStop(0.45, mid); g.addColorStop(1, dark); inked(c, g, 7);
    if (rank > 1) { shape(c, [[64, 40], [104, 34], [150, 40], [108, 50], [80, 60], [60, 80], [50, 108], [40, 150], [34, 104], [40, 64]]); inked(c, mid, 6); shape(c, [[64, 44], [104, 39], [130, 41], [100, 46], [70, 58]]); c.fillStyle = light; c.fill(); }
    c.beginPath(); c.arc(36, 36, rank ? 15 : 10, 0, TAU); inked(c, rank ? lit : dark, 6); c.fillStyle = "#fff"; c.beginPath(); c.arc(sx > 0 ? 31 : 41, sy > 0 ? 31 : 41, rank ? 5 : 3, 0, TAU); c.fill();
    c.restore();
  }
  // Side studs
  for (const s of [0, 1]) for (const y of rank ? [260, 400, 540] : [400]) { const x = s ? W - 23 : 23; shape(c, [[x, y - 26], [x + 13, y], [x, y + 26], [x - 13, y]]); inked(c, y === 400 && rank ? lit : light, 6); }
  // Crest at the top
  if (rank > 0) { const p = [[W / 2 - 74, 6], [W / 2 + 74, 6], [W / 2 + 50, 34], [W / 2 + 22, 42], [W / 2, 60], [W / 2 - 22, 42], [W / 2 - 50, 34]]; shape(c, p); const g = c.createLinearGradient(0, 0, 0, 60); g.addColorStop(0, light); g.addColorStop(1, dark); inked(c, g, 7); shape(c, [[W / 2, 12], [W / 2 + 15, 28], [W / 2, 48], [W / 2 - 15, 28]]); inked(c, lit, 5); c.fillStyle = "#fff"; shape(c, [[W / 2 - 4, 18], [W / 2 + 2, 24], [W / 2 - 5, 33], [W / 2 - 9, 27]]); c.fill(); }
  if (rank > 1) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { shape(c, [[W / 2 + s * (60 + k * 6), 14 + k * 9], [W / 2 + s * (158 - k * 20), 16 + k * 11], [W / 2 + s * (142 - k * 20), 25 + k * 12], [W / 2 + s * (56 + k * 6), 24 + k * 9]]); inked(c, k % 2 ? mid : light, 5); }
  // Level plate
  const [lx, ly] = [W / 2, H - 52]; const hexa = (r) => Array.from({ length: 6 }, (_, k) => [lx + Math.sin((k * TAU) / 6) * r * 1.12, ly + Math.cos((k * TAU) / 6) * r]);
  for (const s of [-1, 1]) { shape(c, [[lx + s * 44, ly - 22], [lx + s * 128, ly + 6], [lx + s * 150, ly + 36], [lx + s * 40, ly + 40]]); inked(c, mid, 7); shape(c, [[lx + s * 46, ly - 14], [lx + s * 122, ly + 10], [lx + s * 108, ly + 14], [lx + s * 46, ly - 2]]); c.fillStyle = light; c.fill(); }
  shape(c, hexa(66)); inked(c, metal, 8); shape(c, hexa(66)); const g2 = c.createLinearGradient(0, ly - 60, 0, ly + 60); g2.addColorStop(0, light); g2.addColorStop(0.5, mid); g2.addColorStop(1, dark); c.fillStyle = g2; c.fill(); shape(c, hexa(50)); inked(c, "#1c1628", 5);
  c.save(); shape(c, hexa(48)); c.clip(); glow(c, lx, ly + 40, 70, lit, 0.55); c.restore();
  return c.canvas;
}
