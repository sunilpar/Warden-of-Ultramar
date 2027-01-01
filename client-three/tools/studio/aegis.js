import { ball, box, cone, cyl, keys, lerp, mat, node, plate, put, ring, sin } from "./kit.js";
import { eagle, seal, skull } from "./cardmodels.js";

/**
 * The Emperor's blessing: the golden half-dome a comrade raises over a beaten marine.
 * It stands around him, so it is drawn twice: `*_back` goes behind him, `*_front` over him.
 *   form     grows out of the floor and locks together
 *   hold     stands
 *   hurt     still stands, just
 *   shatter  broken from outside
 *   bless    done: opens like wings and goes up as light
 * The game adds the golden glass, so the space between the ribs stays empty.
 */
const R = 1.08; // radius at the floor
const TOP = 2.1;
const TAU = Math.PI * 2;
const rand = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v) => Math.min(1, Math.max(0, v));
/** 0 to 1 with a little overshoot, for things that lock into place. */
const snap = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);
/** The dome's outline, 0 at the floor to about 1.5 at the crown, moved out by `o`. */
const arch = (a, o = 0) => [(R + o) * Math.cos(a) ** 0.62, 0.1 + (TOP - 0.1 + o) * Math.sin(a) ** 0.94];

export function aegis() {
  const M = {
    gold: mat("#f0ae38", "#bd7c22", { id: 10, gloss: 1 }), gold2: mat("#ffd05a", "#dc9c30", { id: 11, gloss: 1 }), gold3: mat("#d9922c", "#a5671d", { id: 12, gloss: 1 }),
    blue: mat("#2f63e6", "#2147b4", { id: 13, gloss: 1 }), blue2: mat("#2450c0", "#1a3a92", { id: 14, gloss: 1 }), ruby: mat("#e02838", "#a3152a", { id: 15, gloss: 1 }),
    wax: mat("#f4e8cf", "#d8c49c", { id: 16 }), dark: mat("#2a1d28", "#1a121c", { id: 40 }),
    glow: mat("#ffe27a", "#fff6c8", { id: 30, emit: 1, grain: 1.6 }), flame: mat("#ffb52e", "#fff0a0", { id: 31, emit: 1, grain: 1.8 }),
  };
  const root = node(null);
  const parts = [];
  /** One loose piece. `out` holds it in the world, `in` keeps its own facing. az = degrees from the front. */
  const part = (kind, back, at, turn = [0, 0, 0], more = {}) => {
    const out = node(root, at);
    const inner = node(out, [0, 0, 0], turn);
    parts.push({ kind, back, at, out, in: inner, n: parts.length, ...more });
    return inner;
  };
  const rad = (az) => (az / 180) * Math.PI;
  const spot = (az, r, y) => [Math.sin(rad(az)) * r, y, Math.cos(rad(az)) * r];

  // ------------------------------------------------------------ base ring
  const JOINTS = [-180, -150, -120, -90, -69, -48, -24, 0, 24, 48, 69, 90, 120, 150, 180];
  for (let i = 0; i < JOINTS.length - 1; i++) {
    const az = (JOINTS[i] + JOINTS[i + 1]) / 2;
    const broad = (JOINTS[i + 1] - JOINTS[i]) / 30;
    const back = Math.abs(az) > 90;
    const h = back ? 0.34 : 0.25;
    // A shield of enamel in a gold frame, leaning in, on a length of moulding
    const g = node(part("plate", back, spot(az, R, 0), [0, rad(az), 0], { az, i }));
    g.scale.x = broad;
    put(g, box(0.53, 0.07, 0.17, 0.02), M.gold3, [0, 0.035, 0]);
    put(g, box(0.5, 0.05, 0.12, 0.02), M.gold2, [0, 0.085, 0.01]);
    const lean = node(g, [0, 0.1, 0.01], [-0.2, 0, 0]);
    const crest = (k, w) => [[-w, 0], [-w, h * 0.62 * k], [-w * 0.55, h * 0.8 * k], [0, h * k], [w * 0.55, h * 0.8 * k], [w, h * 0.62 * k], [w, 0]];
    put(lean, plate(crest(1, 0.215), 0.05, 0.012), M.gold);
    put(lean, plate(crest(0.8, 0.165), 0.082, 0.006), i % 2 ? M.blue : M.blue2, [0, 0.015, 0]);
    // A fleur or a cross on the enamel
    if (i % 2) { put(lean, plate([[-0.02, 0], [0.02, 0], [0.028, h * 0.55], [-0.028, h * 0.55]], 0.11, 0.004), M.gold2, [0, 0.025, 0]); put(lean, box(0.13, 0.036, 0.112, 0.008), M.gold2, [0, h * 0.42, 0]); }
    else { put(lean, plate([[0, 0], [0.04, h * 0.3], [0, h * 0.62], [-0.04, h * 0.3]], 0.11, 0.004), M.gold2, [0, 0.02, 0]); for (const s of [-1, 1]) put(lean, plate([[0, 0], [s * 0.09, h * 0.2], [s * 0.1, h * 0.42], [s * 0.05, h * 0.24]], 0.108, 0.003), M.gold2, [s * 0.012, 0.02, 0]); }
  }
  // Posts where the plates meet; the ribs stand on eight of them
  for (const az of JOINTS.slice(1)) {
    if (az === 0) continue;
    const back = Math.abs(az) > 91;
    const g = part("post", back, spot(az, R + 0.02, 0), [0, rad(az), 0], { az });
    put(g, box(0.15, 0.1, 0.22, 0.025), M.gold, [0, 0.05, 0]);
    put(g, cyl(0.055, 0.068, 0.2, 12), M.gold3, [0, 0.19, 0]);
    put(g, ring(0.062, 0.018), M.gold2, [0, 0.14, 0], [Math.PI / 2, 0, 0]);
    put(g, ball(0.07, 0.05, 0.07), M.gold2, [0, 0.3, 0]);
    put(g, ball(0.034, 0.034, 0.02), M.ruby, [0, 0.055, 0.115]);
  }
  // The dead watch over the living: a skull in a laurel, low at the front
  {
    const g = part("relic", false, [0, 0, R + 0.03]);
    put(g, box(0.3, 0.09, 0.2, 0.03), M.gold3, [0, 0.045, 0]);
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const a = -1.25 + i * 0.37;
        const leaf = plate([[0, 0], [0.034, 0.055], [0, 0.14], [-0.034, 0.055]], 0.02, 0.006);
        put(g, leaf, i % 2 ? M.gold : M.gold2, [s * Math.cos(a) * 0.17, 0.2 + Math.sin(a) * 0.14, 0.05 - (i % 2) * 0.03], [0.15, 0, s * (a - 0.35 - (i % 2) * 0.5)]);
      }
    skull(g, [0, 0.19, 0.06], 0.4, [-0.25, 0, 0]);
  }
  // Votive candles
  for (const [az, r, tall] of [[36, 1.23, 0.9], [57, 1.24, 1], [63, 1.33, 0.6], [-35, 1.23, 0.62], [-56, 1.23, 0.95], [-63, 1.32, 0.7], [79, 1.27, 0.8], [-79, 1.27, 0.95], [108, 1.24, 0.9], [-106, 1.24, 0.75]]) {
    const h = 0.25 * tall;
    const g = part("candle", az > 90 || az < -90, spot(az, r, 0), [0, 0, 0], { az });
    put(g, cyl(0.066, 0.08, 0.03, 14), M.gold3, [0, 0.015, 0]);
    put(g, cyl(0.046, 0.052, h, 12), M.wax, [0, h / 2 + 0.02, 0]);
    put(g, ball(0.05, 0.026, 0.05), M.wax, [0.008, h + 0.015, 0]);
    put(g, ball(0.016, 0.05, 0.014), M.wax, [0.03, h * 0.72, 0.036]);
    const f = node(g, [0, h + 0.035, 0]);
    put(f, cone(0.034, 0.12, 10), M.flame, [0, 0.075, 0]);
    put(f, ball(0.034, 0.03, 0.034), M.flame, [0, 0.02, 0]);
    parts.at(-1).flame = f;
  }

  // ----------------------------------------------------------------- ribs
  const CUTS = [0, 0.48, 0.97, 1.43];
  for (const az of [48, -48, 90, -90, 120, -120, 150, -150])
    for (let k = 0; k < 3; k++) {
      const [a0, a1] = [CUTS[k] + (k ? 0.012 : 0), CUTS[k + 1] - 0.012];
      const line = (o, from = a0, to = a1, n = 9) => Array.from({ length: n }, (_, i) => arch(lerp(from, to, i / (n - 1)), o));
      const wide = 0.082 - k * 0.012;
      const [cx, cy] = arch((a0 + a1) / 2);
      const g = part("rib", Math.abs(az) > 91, spot(az, cx, cy + 0.2 * (1 - k * 0.5)), [0, rad(az) - Math.PI / 2, 0], { az, k });
      const geo = (pts, d, b) => plate(pts.map(([x, y]) => [x - cx, y - cy]), d, b);
      put(g, geo([...line(wide), ...line(-wide).reverse()], 0.075, 0.01), M.gold);
      const [b0, b1] = [lerp(a0, a1, 0.16), lerp(a0, a1, 0.84)];
      put(g, geo([...line(wide * 0.42, b0, b1), ...line(-wide * 0.42, b0, b1).reverse()], 0.112, 0.004), M.blue);
      // Line of light along the outside
      put(g, geo([...line(wide + 0.03, b0, b1), ...line(wide, b0, b1).reverse()], 0.022, 0), M.glow);
      // Collars at the joints, gothic leaves up the back
      for (const a of [a0 + 0.02, a1 - 0.02]) {
        const [x, y] = arch(a);
        const [x2, y2] = arch(a + 0.01);
        put(g, box(wide * 2 + 0.075, 0.055, 0.15, 0.015), M.gold2, [x - cx, y - cy, 0], [0, 0, Math.atan2(y2 - y, x2 - x) - Math.PI / 2]);
      }
      for (const u of k < 2 ? [0.32, 0.68] : [0.3]) {
        const a = lerp(a0, a1, u);
        const [x, y] = arch(a, wide + 0.02);
        put(g, plate([[0, -0.05], [0.09, 0.0], [0.12, 0.085], [0.05, 0.06], [0, 0.05]], 0.05, 0.008), M.gold2, [x - cx, y - cy, 0], [0, 0, a * 0.62]);
      }
      // Cracks, shown once it is failing
      const cracks = node(g);
      for (const u of [0.3, 0.72]) {
        const a = lerp(a0, a1, u + 0.1 * rand(az + k));
        const [x, y] = arch(a);
        put(cracks, plate([[-0.1, 0.012], [-0.035, 0.034], [-0.01, -0.012], [0.04, 0.03], [0.1, 0.0], [0.04, -0.016], [0.0, -0.05], [-0.04, 0.0]], 0.13, 0), M.dark, [x - cx, y - cy, 0], [0, 0, a * 0.7 + (rand(az * 3 + k) - 0.5)]);
      }
      parts.at(-1).cracks = cracks;
    }
  // A tie round the back holds the ribs together
  for (let i = 0; i < 3; i++) {
    const [r, y] = arch(0.9);
    const az = 120 + i * 60;
    const mid = spot(az, r, y + 0.1);
    const g = part("tie", true, mid, [0, 0, 0], { az });
    const geo = ring(r, 0.028, rad(56)).rotateX(-Math.PI / 2).rotateY(rad(az - 90 - 28)).translate(-mid[0], 0, -mid[2]);
    put(g, geo, M.gold3);
    put(g, ball(0.055), M.ruby);
  }

  // ----------------------------------------------------------------- halo
  // Stands behind him like the gold leaf on an icon, turned to the viewer
  const halo = { at: [0, 1.27, -0.86], tilt: -0.42 };
  const disc = (r, a, z = 0) => { // a point on it, in the world
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
    return [x, halo.at[1] + y * Math.cos(halo.tilt) - z * Math.sin(halo.tilt), halo.at[2] + y * Math.sin(halo.tilt) + z * Math.cos(halo.tilt)];
  };
  const HR = 0.98;
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    const g = part("arc", true, disc(HR, a), [halo.tilt, 0, 0], { a });
    const on = (geo) => geo.translate(-Math.cos(a) * HR, -Math.sin(a) * HR, 0);
    const span = TAU / 8 - 0.025;
    const band = (r0, r1, s = span, n = 9) => [...Array.from({ length: n }, (_, k) => [r1, k]), ...Array.from({ length: n }, (_, k) => [r0, n - 1 - k])].map(([r, k]) => { const q = a - s / 2 + (s * k) / (n - 1); return [Math.cos(q) * r, Math.sin(q) * r]; });
    put(g, on(plate(band(HR - 0.1, HR + 0.08), 0.06, 0.01)), M.gold);
    put(g, on(plate(band(HR - 0.05, HR + 0.03, span * 0.8), 0.085, 0.004)), i % 2 ? M.blue : M.blue2);
    put(g, on(plate(band(HR - 0.135, HR - 0.105), 0.03, 0)), M.glow);
    for (const q of [-0.5, 0.5]) put(g, ball(0.045, 0.045, 0.05), M.gold2, [Math.cos(a + q * span * 0.94) * HR - Math.cos(a) * HR, Math.sin(a + q * span * 0.94) * HR - Math.sin(a) * HR, 0.02]);
    put(g, ball(0.034, 0.034, 0.03), M.ruby, [Math.cos(a) * -0.01, Math.sin(a) * -0.01, 0.045]);
  }
  const RAYS = 32;
  for (let i = 0; i < RAYS; i++) {
    const a = ((i + 0.5) / RAYS) * TAU;
    if (Math.sin(a) < -0.5) continue; // these would only poke into the floor
    const big = i % 2 === 0;
    const len = big ? 0.44 : 0.27;
    const g = part("ray", true, disc(HR + 0.09, a), [halo.tilt, 0, 0], { a, i });
    const s = node(g, [0, 0, big ? 0 : -0.03], [0, 0, a - Math.PI / 2]);
    put(s, big ? plate([[-0.055, 0], [0.055, 0], [0.03, len * 0.45], [0, len], [-0.03, len * 0.45]], 0.035, 0.008) : plate([[-0.04, 0], [0.03, 0], [0.045, len * 0.3], [0.0, len * 0.55], [0.022, len * 0.78], [-0.012, len], [-0.02, len * 0.7], [-0.045, len * 0.5], [0.0, len * 0.25]], 0.03, 0.004), big ? M.gold2 : M.glow);
    if (big) put(s, plate([[-0.012, 0.03], [0.012, 0.03], [0, len * 0.72]], 0.06, 0), M.gold3);
    parts.at(-1).beam = s;
  }
  // Tracery inside: short teeth of light that wander round
  const teeth = Array.from({ length: 24 }, (_, i) => {
    const g = part("tooth", true, disc(HR - 0.15, (i / 24) * TAU), [halo.tilt, 0, 0], { a: (i / 24) * TAU });
    put(g, plate([[-0.03, 0], [0.03, 0], [0, -0.14]], 0.02, 0.002), i % 2 ? M.gold3 : M.gold, [0, 0, 0], [0, 0, (i / 24) * TAU - Math.PI / 2]);
    return parts.at(-1);
  });

  // ---------------------------------------------------------------- crown
  const CROWN = [0, TOP + 0.16, 0.12];
  {
    const boss = part("boss", false, [0, TOP + 0.07, 0.02]);
    put(boss, cyl(0.1, 0.2, 0.12, 18), M.gold3, [0, -0.02, 0]);
    put(boss, ring(0.175, 0.03), M.gold2, [0, -0.06, 0], [Math.PI / 2, 0, 0]);
    put(boss, ball(0.07, 0.07, 0.05), M.ruby, [0, 0.0, 0.16]);
    // The aquila, in three pieces so that it can lose a wing
    const whole = eagle(null, [0, 0, 0], 1, M.gold2);
    const wings = [-1, 1].map((s) => { const g = node(part("wing", false, CROWN, [-0.4, 0, 0], { side: s })); g.scale.setScalar(0.56); return g; });
    const body = node(part("bird", false, [...CROWN.slice(0, 2), CROWN[2] + 0.02], [-0.4, 0, 0]));
    body.scale.setScalar(0.56);
    whole.children.slice().forEach((m, i) => (i % 9 < 6 && i < 18 ? wings[i < 9 ? 0 : 1] : body).add(m));
    put(body, plate([[-0.13, 0.14], [0.13, 0.14], [0.12, -0.06], [0, -0.17], [-0.12, -0.06]], 0.06, 0.012), M.blue, [0, 0.0, 0.16]);
    put(body, ball(0.055, 0.06, 0.03), M.ruby, [0, 0.01, 0.2]);
  }
  // Purity seals on the front ribs
  for (const [az, a, size] of [[48, 0.44, 0.5], [-48, 0.36, 0.56], [90, 0.72, 0.42], [-90, 0.66, 0.42]]) {
    const [r, y] = arch(a, 0.07);
    const g = part("seal", false, [spot(az, r, 0)[0], y + 0.16, spot(az, r, 0)[2] + 0.06], [-0.1, rad(az) * 0.25, 0], { az });
    seal(g, [0, 0, 0], size);
    parts.at(-1).paper = g.children[0].children.slice(0, 8);
  }
  // Motes of light, only while it comes and goes
  for (let i = 0; i < 26; i++) {
    const az = rand(i * 3.3) * 360 - 180;
    const r = 0.55 + 0.6 * rand(i * 7.1);
    const g = part("mote", Math.abs(az) > 90, spot(az, r, 0.2 + 1.5 * rand(i * 1.7)), [-0.4, 0, rand(i) * 0.5], { az });
    const k = 0.05 + 0.05 * rand(i * 5.9);
    put(g, plate([[0, k * 1.7], [k * 0.26, k * 0.26], [k, 0], [k * 0.26, -k * 0.26], [0, -k * 1.7], [-k * 0.26, -k * 0.26], [-k, 0], [-k * 0.26, k * 0.26]], 0.02, 0), M.glow);
  }

  // ---------------------------------------------------------------- state
  const tint = Object.entries(M).map(([name, m]) => ({ m, a: m.uniforms.uA.value.clone(), b: m.uniforms.uB.value.clone(), lit: m.uniforms.uEmit.value > 0, name }));
  const dim = (k) => { for (const { m, a, b, lit } of tint) { const f = 1 - k * (lit ? 0.22 : 0.24); for (const [u, c] of [["uA", a], ["uB", b]]) m.uniforms[u].value.setRGB(c.r * f, c.g * f * (1 - k * (lit ? 0.14 : 0.13)), c.b * f * (1 - k * (lit ? 0.3 : 0))); } };
  const gone = (p) => (p.kind === "plate" && [2, 5, 8, 12].includes(p.i)) || (p.kind === "rib" && ((p.az === 48 && p.k === 1) || (p.az === -90 && p.k === 2) || (p.az === -120 && p.k === 1) || (p.az === 150 && p.k === 2)))
    || (p.kind === "ray" && [1, 2, 5, 8, 11, 12].includes(p.i)) || (p.kind === "arc" && p.a > 0.7 && p.a < 1.3) || (p.kind === "tooth" && p.a > 0.7 && p.a < 1.7) || (p.kind === "seal" && (p.az === 48 || p.az === -90)) || (p.kind === "tie" && p.az === 180) || (p.kind === "post" && p.az === -24);

  /** Everything where it belongs. wound: 0 whole, 1 failing. */
  const rest = (back, t, wound) => {
    dim(wound);
    for (const p of parts) {
      p.out.visible = p.back === back && p.kind !== "mote" && !(wound && gone(p));
      const [j, q, w] = [rand(p.n * 1.3) - 0.5, rand(p.n * 2.9) - 0.5, rand(p.n * 4.7) - 0.5];
      const bad = wound * (p.kind === "rib" ? 1 : p.kind === "arc" || p.kind === "plate" ? 0.8 : p.kind === "ray" ? 0.5 : p.kind === "post" || p.kind === "candle" ? 0.25 : 0);
      const shake = wound * Math.sin(t * TAU * 2 + p.n) * 0.006;
      p.out.position.set(p.at[0] + bad * j * 0.07 + shake, p.at[1] + (p.at[1] > 0.1 ? bad * q * 0.07 : 0), p.at[2] + bad * w * 0.05);
      p.out.rotation.set(bad * j * 0.25, bad * w * 0.25, bad * q * 0.3);
      p.out.scale.setScalar(1);
      if (p.cracks) p.cracks.visible = wound > 0;
      if (p.flame) { p.flame.visible = !(wound && p.n % 2); p.flame.scale.set(1 + 0.12 * sin(t + p.n * 0.37), 1 + 0.25 * sin(t * 2 + p.n * 0.31), 1); p.flame.rotation.z = 0.16 * sin(t + p.n * 0.21); }
      if (p.beam) p.beam.scale.y = (1 + 0.13 * sin(t - (p.i / RAYS) * 4)) * (wound ? 0.72 + 0.35 * rand(p.i) : 1);
      if (p.paper) p.paper.forEach((m, i) => { const late = t + p.n * 0.29 - (i > 0 ? 0 : 0.0); m.rotation.x = 0.16 + 0.2 * sin(i === 1 ? late - 0.2 : late); m.rotation.z = (i === 1 ? 0.2 : -0.11) + 0.1 * sin(i === 1 ? late - 0.35 : late - 0.15); if (i > 1) m.visible = false; });
      if (p.kind === "wing") { p.out.rotation.z += p.side * (0.03 * sin(t) - (wound && p.side > 0 ? 0.62 : 0)); if (wound && p.side > 0) p.out.position.y -= 0.05; }
    }
    teeth.forEach((p, i) => { const a = p.a + (t * TAU) / 12; p.out.position.set(...disc(HR - 0.15, a)); p.in.rotation.set(halo.tilt, 0, a - p.a); });
  };

  /** When each piece comes up, 0 to 1. */
  const born = (p) => ({ plate: -0.07 + 0.09 * rand(p.n), post: 0.06, relic: 0.1, candle: 0.5, rib: 0.16 + p.k * 0.17, tie: 0.55, arc: 0.3 + 0.16 * rand(p.n), tooth: 0.55, ray: 0.5 + 0.2 * (1 - Math.sin(p.a)) * 0.5, boss: 0.6, bird: 0.62, wing: 0.64, seal: 0.66, mote: 0.12 + 0.5 * rand(p.n) })[p.kind];
  const form = (back, t) => {
    rest(back, t * 0.999, 0);
    for (const p of parts) {
      const k = clamp((t * 1.03 - born(p) + 0.06) / 0.26);
      if (p.kind === "mote") { const m = Math.sin(clamp((t - born(p) + 0.1) / 0.4) * Math.PI); p.out.visible = p.back === back && m > 0.05; p.out.scale.setScalar(Math.max(0.01, m)); p.out.position.y = p.at[1] + t * 0.5; continue; }
      if (k <= 0) { p.out.visible = false; continue; }
      const s = snap(k);
      const low = { plate: 0, post: 0, relic: 0, candle: 0 }[p.kind] ?? 0.45 - 0.1 * (p.k ?? 0);
      p.out.position.y = Math.max(0, p.out.position.y - low * (1 - s));
      if (low === 0) p.out.scale.set(0.6 + 0.4 * s, Math.max(0.05, s), 0.6 + 0.4 * s);
      else p.out.scale.setScalar(Math.max(0.05, 0.35 + 0.65 * s));
      p.out.rotation.y += (1 - s) * (p.kind === "rib" ? 0.5 : 0);
      if (p.kind === "wing") p.out.rotation.z += -p.side * (1 - s) * 1.1;
    }
  };
  const shatter = (back, t) => {
    rest(back, 0, 1);
    const fly = t * 1.0;
    for (const p of parts) {
      if (!p.out.visible) continue;
      const [a, b, c] = [rand(p.n * 1.9 + 4), rand(p.n * 3.7 + 1), rand(p.n * 5.3 + 2)];
      const flat = Math.hypot(p.at[0], p.at[2]) || 1;
      const out = (0.42 + 0.55 * a) * (1 - (1 - fly) ** 2.2);
      const [x, z] = [p.out.position.x + (p.at[0] / flat) * out + (b - 0.5) * 0.5 * fly, p.out.position.z + (p.at[2] / flat) * out * 0.9 + (c - 0.5) * 0.3 * fly];
      // Thrown up, then down: small pieces lie still once they land
      const y = p.out.position.y + (0.9 + 1.3 * b) * fly - 5.8 * fly * fly * (0.85 + 0.3 * a);
      const floor = 0.05;
      const spin = y > floor ? fly : fly * 0.9;
      p.out.position.set(Math.max(-1.85, Math.min(1.85, x)), Math.max(floor, y), z);
      p.out.rotation.x += (a - 0.5) * 7 * spin;
      p.out.rotation.y += (b - 0.5) * 5 * spin;
      p.out.rotation.z += (c - 0.5) * 7 * spin;
      // Crumbling: most are gone at the end
      p.out.scale.setScalar(Math.max(0.01, keys(fly, [[0, 1], [0.25, 0.92], [1, 0.1 + 0.55 * c]])));
      if (p.flame) p.flame.visible = false;
      if (p.kind === "tooth" || (p.kind === "ray" && fly > 0.75 && c < 0.5)) p.out.visible = fly < 0.55;
    }
  };
  const bless = (back, t) => {
    rest(back, t * 0.999, 0);
    for (const p of parts) {
      const [a, b] = [rand(p.n * 1.9 + 4), rand(p.n * 3.7 + 1)];
      if (p.kind === "mote") {
        const m = Math.sin(clamp((t * 1.15 - b * 0.62) / 0.7) * Math.PI);
        p.out.visible = p.back === back && m > 0.05;
        p.out.scale.setScalar(Math.max(0.01, m * 1.5));
        p.out.position.y = p.at[1] + t * 1.1;
        continue;
      }
      if (!p.out.visible) continue;
      const open = keys(t, [[0, 0.0], [0.12, -0.04], [0.6, 1], [1, 1.25]]);
      // The low parts go first, the crown last
      const wait = { plate: 0.12, post: 0.18, relic: 0.14, candle: 0.1, rib: 0.3 + p.k * 0.12, tie: 0.24, tooth: 0.2, arc: 0.4, ray: 0.44, boss: 0.5, seal: 0.2, bird: 0.62, wing: 0.62 }[p.kind] + 0.14 * a;
      const fade = clamp((t - wait) / 0.42);
      const lift = 0.9 * t * t * (0.6 + 0.5 * a);
      let [x, y, z] = [p.out.position.x, p.out.position.y, p.out.position.z];
      if (p.kind === "rib" || p.kind === "seal" || p.kind === "tie") {
        // Each side swings out round its foot, like a wing
        const side = Math.sign(x) || 1;
        const turn = -side * 0.62 * open;
        const [px, py] = [side * 0.8, 0.15];
        const [dx, dy] = [x - px, y - py];
        x = px + dx * Math.cos(turn) - dy * Math.sin(turn);
        y = py + dx * Math.sin(turn) + dy * Math.cos(turn);
        p.out.rotation.z += turn;
      } else if (p.kind === "arc" || p.kind === "ray" || p.kind === "tooth") {
        const g = 1 + 0.14 * open;
        x *= g;
        y = halo.at[1] + (y - halo.at[1]) * g;
      } else if (p.kind === "wing") p.out.rotation.z += p.side * 0.3 * Math.sin(t * Math.PI * 2.5);
      const crown = ["wing", "bird", "boss"].includes(p.kind);
      p.out.position.set(x, y + (crown ? 0.42 * t * t : lift), z);
      const s = 1 - fade ** 1.4 * (crown ? 0.68 : 1);
      p.out.visible = s > 0.06;
      p.out.scale.setScalar(Math.max(0.01, s));
    }
  };

  const both = (name, pose) => [[`${name}_back`, [8, (t) => pose(true, t)]], [`${name}_front`, [8, (t) => pose(false, t)]]];
  return { root, anims: Object.fromEntries([...both("form", form), ...both("hold", (b, t) => rest(b, t, 0)), ...both("hurt", (b, t) => rest(b, t, 1)), ...both("shatter", shatter), ...both("bless", bless)]) };
}
