/**
 * The volcanic maps: `npm run maps`.
 *
 * A map is a list of smooth shapes (rock, lava, green ground, paths) plus things
 * standing on it. From those this script writes
 *   - <id>.json, the same file for server and client: walking grid, sight grid,
 *     start, exit, enemy zones and props;
 *   - public/ink/<id>.field.png, how far each point is from rock, lava, green
 *     and path. The ground shader paints the land from it at any resolution.
 * Macragge uses the same shapes for other things: lava is its water, green its
 * marble squares. Two more say where Chaos spoils the land and where the Orcks live.
 */
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const T = 32;
/** Tiles across and down, unless a map says otherwise. */
const SIZE = [160, 96];
const STEP = 8; // world units per field texel
/** Rock stands this high: it hides, and so blocks, a strip behind it. */
const CLIFF = 44;

const LAND = {
  cinder: {
    name: "Cinder Reach", seed: 11, spawn: [430, 1560], exit: [4640, 700],
    path: [[430, 1560], [1000, 1500], [1500, 1180], [2150, 1120], [2700, 1500], [3300, 1700], [3900, 1350], [4300, 900], [4640, 740]],
    side: [[[1500, 1180], [1500, 1900], [1950, 2420], [2600, 2500], [3200, 2300], [3300, 1700]], [[2150, 1120], [2500, 620], [3300, 560], [3900, 700], [4300, 900]]],
    green: [[2050, 2300, 900, 520], [1450, 2150, 420, 380], [2650, 2520, 420, 260]],
    lava: [[3750, 2330, 420, 300], [4250, 2050, 300, 330], [2900, 1010, 240, 170], [960, 2230, 230, 210], [1050, 780, 300, 200], [3560, 1060, 150, 120], [2180, 1610, 190, 120]],
    river: [[[3750, 2330], [4100, 2180], [4300, 1950]], [[960, 2230], [820, 2500], [700, 2800]], [[1050, 780], [1200, 520], [1250, 200]]],
    rock: [[1800, 700, 250, 150], [600, 1050, 190, 130], [3050, 2060, 170, 110], [4500, 1450, 210, 150], [2560, 1960, 120, 80], [3950, 1700, 130, 90], [3600, 260, 300, 110], [700, 1930, 130, 90]],
    camp: [2020, 2260],
  },
  sump: {
    name: "Rustgut Sump", seed: 29, spawn: [560, 620], exit: [4560, 2380],
    path: [[560, 620], [1100, 800], [1500, 1350], [1900, 1850], [2600, 1950], [3150, 1550], [3700, 1500], [4200, 1950], [4560, 2340]],
    side: [[[1100, 800], [1900, 620], [2700, 700], [3300, 900], [3700, 1500]], [[1500, 1350], [900, 1800], [1000, 2400], [1700, 2500], [2600, 1950]]],
    green: [[2800, 720, 850, 420], [3450, 980, 460, 380], [2250, 560, 420, 280]],
    lava: [[2250, 1250, 340, 210], [620, 1350, 220, 200], [1500, 2060, 190, 130], [3350, 2360, 420, 230], [4300, 1050, 300, 300], [2750, 2560, 260, 150]],
    river: [[[3350, 2360], [2950, 2500], [2750, 2560]], [[4300, 1050], [4600, 760], [4700, 300]], [[620, 1350], [350, 1300], [100, 1250]]],
    rock: [[1500, 320, 280, 120], [1950, 2300, 160, 110], [3200, 1900, 140, 90], [3900, 2050, 150, 100], [3850, 560, 170, 120], [1250, 1700, 120, 90], [650, 2200, 170, 200], [2850, 1450, 140, 80]],
    camp: [2830, 740],
  },
  // Chaos holds the west, the Necrons wake in the east ("green" is their stone), and they meet in the middle
  breach: {
    name: "Blackstone Breach", seed: 53, invasion: true, spawn: [480, 760], exit: [4600, 2260],
    path: [[480, 760], [1050, 900], [1500, 1420], [2150, 1620], [2650, 1400], [3250, 1380], [3800, 1850], [4250, 2200], [4600, 2260]],
    side: [[[1050, 900], [1750, 560], [2500, 620], [3150, 640], [3700, 900], [3250, 1380]], [[1500, 1420], [1000, 1950], [1250, 2480], [2100, 2520], [2800, 2350], [3300, 2380], [3800, 1850]]],
    green: [[4050, 1500, 1330, 1700]],
    lava: [[1950, 1080, 260, 170], [620, 1550, 230, 240], [1720, 2070, 300, 180], [2580, 1010, 210, 150], [2560, 1930, 250, 160], [3250, 1020, 200, 120], [3420, 1900, 210, 170], [4350, 1450, 300, 240], [4080, 560, 260, 150]],
    river: [[[620, 1550], [380, 1800], [160, 1900]], [[2580, 1010], [2700, 380], [2720, 100]], [[2560, 1930], [2480, 2700], [2480, 2950]], [[4350, 1450], [4700, 1300], [4990, 1280]]],
    rock: [[1350, 260, 260, 110], [2150, 2820, 260, 120], [1500, 1700, 90, 70], [3700, 2700, 300, 140], [2950, 1700, 130, 90], [3750, 1300, 110, 80], [700, 2550, 200, 160], [4650, 800, 170, 160]],
    shrine: [1020, 1560], monolith: [3820, 620],
  },
  // Green hills and white cities. The east, a fifth of the map, is the domain of the world boss: a land of
  // blood behind a ring of cliffs, with one causeway into it and his altar in the heart. The Orcks sit behind
  // a palisade with one gate in the south; the ship waits in the south-east, well away from both
  macragge: {
    name: "Macragge", seed: 71, eden: true, size: [192, 112], spawn: [440, 2420], exit: [5600, 2800],
    path: [[440, 2420], [900, 2330], [1350, 1950], [1900, 1720], [2560, 1760], [2620, 2200], [2760, 2720], [3180, 3200], [3950, 3290], [4560, 3180], [5060, 2920], [5600, 2830]],
    side: [[[1900, 1720], [1660, 1180], [1400, 850], [2050, 740], [2720, 790], [2900, 1100], [2560, 1760]], [[1350, 1950], [1900, 2200], [2260, 2500], [2760, 2720]], [[900, 2330], [640, 1750], [800, 1150], [1400, 850]], [[1900, 2200], [1700, 2800], [1950, 3200], [2600, 3240], [3180, 3200]], [[3950, 3290], [3950, 3060], [3950, 2760]],
      [[2560, 1760], [2960, 1660], [3180, 1520], [3440, 1380], [3760, 1270], [4250, 1180], [4800, 1130]],
      [[4250, 1180], [4160, 860], [4480, 560], [5000, 480], [5460, 720], [5560, 1200], [5340, 1620], [4800, 1760], [4340, 1540], [4250, 1180]], [[4560, 3180], [4700, 2700], [5060, 2920]]],
    green: [[2030, 1660, 520, 270], [4800, 1130, 620, 480], [2060, 640, 330, 190], [720, 1330, 260, 230], [2640, 2080, 200, 190], [1100, 2180, 210, 130], [5250, 2960, 420, 230], [1980, 3160, 330, 170]],
    lava: [[1330, 2650, 330, 190], [1230, 1420, 170, 190], [330, 1150, 230, 420], [2420, 1180, 230, 190], [3250, 1900, 260, 130], [1800, 2640, 190, 130], [800, 3200, 260, 150], [4700, 2560, 200, 120],
      // Blood, in the domain
      [4080, 1560, 190, 130], [4520, 1960, 250, 110], [5330, 1900, 200, 120], [5800, 1330, 150, 240], [5760, 760, 170, 130], [4760, 300, 260, 90], [3960, 960, 130, 130]],
    river: [[[1230, 1420], [1000, 1700], [960, 2000], [1330, 2650]], [[2420, 1180], [2300, 900], [2380, 500], [2340, 100]], [[3250, 1900], [3000, 1950], [2980, 2300], [3240, 2420]]],
    rock: [[1000, 560, 190, 130], [1750, 400, 170, 90], [3050, 520, 170, 190], [1650, 2450, 120, 80], [300, 2960, 220, 180], [2300, 2860, 220, 90], [3180, 2560, 90, 80], [5150, 2420, 260, 100], [1560, 1500, 90, 70], [420, 1900, 120, 110], [1250, 3100, 130, 90], [5900, 2380, 120, 120],
      [4520, 1660, 90, 60], [5050, 1930, 110, 60], [5720, 1020, 70, 60], [4330, 420, 110, 70], [5290, 360, 110, 70]],
    arena: [4800, 1130, 1120, 880], heart: [4800, 1130, 620, 480], altar: [4800, 1130], approach: [[2900, 1680], [3180, 1520], [3440, 1380], [3640, 1310]], door: [3590, 1320],
    fort: [3950, 2680, 560, 370], portals: [[1380, 590], [2720, 540], [2330, 2260], [4180, 620], [5480, 1010]],
    // [kind, drawing, x, y]
    sights: [["arch", 0, 3000, 1560], ["temple", 0, 2060, 1400], ["temple", 1, 2040, 530], ["temple", 1, 560, 1400], ["colossus", 0, 2330, 1560], ["ruin", 0, 1130, 2120], ["ruin", 1, 2420, 2010], ["ruin", 2, 1000, 1000], ["ruin", 1, 820, 2600], ["ruin", 0, 2810, 2030], ["ruin", 2, 1620, 2050], ["ruin", 0, 3080, 850], ["colossus", 1, 3330, 1010], ["temple", 0, 5240, 2760], ["ruin", 1, 4930, 3240], ["ruin", 2, 1480, 3330], ["temple", 1, 2240, 3060], ["colossus", 0, 5750, 2560]],
  },
};
/** One walks and shoots straight through these: what is small, and trees. Nobody should get stuck on a vase. */
const SMALL = new Set(["urn", "barrel", "crate", "skull", "skullpile", "banner", "brazier", "mushroom", "vent", "deadtree", "charred", "shard", "rubble", "fire", "totem", "spikes", "boulder", "cypress", "olive"]);
/** The gunship lands this far up and left of where players come out of it, or get back in. */
const SHIP = [-34, -92];

const frac = (v) => v - Math.floor(v);
const hash = (x, y) => frac(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
function noise(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const s = (v) => v * v * (3 - 2 * v);
  const [u, v] = [s(x - i), s(y - j)];
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const wave = (x, y, s) => (noise(x / 150 + s, y / 150) - 0.5) * 90 + (noise(x / 52 + s, y / 52 + 9) - 0.5) * 34;
/** Roughly the distance to an ellipse: negative inside. */
const oval = (x, y, [cx, cy, a, b]) => { const k = Math.hypot((x - cx) / a, (y - cy) / b); return (k - 1) * Math.min(a, b); };
function toLine(x, y, pts) {
  let d = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [[ax, ay], [bx, by]] = [pts[i], pts[i + 1]];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
  }
  return d;
}

async function build(id, L) {
  const s = L.seed;
  const [COLS, ROWS] = L.size ?? SIZE;
  const [W, H] = [COLS * T, ROWS * T];
  const lines = [L.path, ...L.side];
  const E = L.eden;
  // Shapes are worked out once per field texel, then looked up
  const [fw, fh] = [W / STEP, H / STEP];
  const grid = (f) => {
    const g = new Float32Array(fw * fh);
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) g[j * fw + i] = f((i + 0.5) * STEP, (j + 0.5) * STEP);
    return (x, y) => g[Math.max(0, Math.min(fh - 1, Math.floor(y / STEP))) * fw + Math.max(0, Math.min(fw - 1, Math.floor(x / STEP)))];
  };
  const path = grid((x, y) => Math.min(...lines.map((l) => toLine(x, y, l))));
  // Room for the ships and the landmarks: { where, radius }
  const sites = [[L.spawn[0] + SHIP[0], L.spawn[1] + SHIP[1] - 20, 230], [L.exit[0] + SHIP[0], L.exit[1] + SHIP[1] - 20, 230], ...(L.invasion ? [[...L.shrine, 250], [...L.monolith, 300]] : []), ...(E ? [[...L.altar, 430], ...L.portals.map(([a, b]) => [a, b + 40, 210]), ...L.sights.map(([k, , a, b]) => [a, b - 20, k === "ruin" ? 140 : 180])] : [])];
  // > 0 on or beside a path
  const clear = (x, y) => Math.max(78 - path(x, y), ...(E ? [-oval(x, y, L.heart), 75 - oval(x, y, L.fort)] : []), ...sites.map(([a, b, r]) => r - Math.hypot(x - a, (y - b) * 1.25))) + (noise(x / 60 + s, y / 60) - 0.5) * 24;
  const lava = grid((x, y) => Math.max(clear(x, y), Math.min(...L.lava.map((o) => oval(x, y, o)), ...L.river.map((r) => toLine(x, y, r) - 62), ...(E ? [toLine(x, y, L.approach) - 250] : [])) + wave(x, y, s)));
  const rock = grid((x, y) => {
    const edge = Math.min(x, W - x, y - 20, H - y) - 130;
    // Cliffs close the arena in
    const ring = E ? [Math.abs(oval(x, y, L.arena) - 95) - 85] : [];
    return Math.max(clear(x, y), Math.min(edge, ...ring, ...L.rock.map((o) => oval(x, y, o))) + wave(x, y, s + 40) * 0.9);
  });
  const green = grid((x, y) => Math.min(...L.green.map((o) => oval(x, y, o))) + wave(x, y, s + 80) * 1.2);

  const blight = E && grid((x, y) => Math.min(oval(x, y, L.arena) - 130, ...L.portals.map(([a, b]) => Math.hypot(x - a, (y - b - 50) * 1.2) - 300)) + wave(x, y, s + 120) * 1.5);
  const camp = E && grid((x, y) => oval(x, y, L.fort) - 20 + wave(x, y, s + 160) * 0.8);

  // Distance fields for the shader: left half rock, lava, green; right half path, and on Macragge blight and camp
  const field = Buffer.alloc(fw * 2 * fh * 3);
  const enc = (d, k) => Math.max(0, Math.min(255, Math.round(128 + d * k)));
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const [x, y] = [(i + 0.5) * STEP, (j + 0.5) * STEP];
      const o = (j * fw * 2 + i) * 3;
      field.set([enc(rock(x, y), 1), enc(lava(x, y), 1), enc(green(x, y), 0.6)], o);
      field[o + fw * 3] = enc(path(x, y) - 50, 1);
      if (E) { field[o + fw * 3 + 1] = enc(blight(x, y), 0.6); field[o + fw * 3 + 2] = enc(camp(x, y), 1); }
    }
  await sharp(field, { raw: { width: fw * 2, height: fh, channels: 3 } }).png().toFile(new URL(`../public/ink/${id}.field.png`, import.meta.url).pathname.replace(/^\/(\w:)/, "$1").replaceAll("%20", " "));

  const walk = new Uint8Array(COLS * ROWS);
  const sight = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const [x, y] = [(c + 0.5) * T, (r + 0.5) * T];
      const stone = Math.min(rock(x, y), rock(x, y + CLIFF * 0.5), rock(x, y + CLIFF)) < 0 || !r || !c || r === ROWS - 1 || c === COLS - 1;
      if (stone) sight[r * COLS + c] = 1;
      if (stone || lava(x, y) < 0) walk[r * COLS + c] = 1;
    }

  // Things standing around. `solid` = radius that blocks walking and shots.
  let seed = s * 7919;
  const rand = (a = 0, b = 1) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return a + (seed / 4294967296) * (b - a); };
  const pick = (n) => Math.floor(rand(0, n));
  const things = [];
  const open = (x, y, room) => rock(x, y) > room && rock(x, y + CLIFF) > room && lava(x, y) > room;
  const put = (kind, v, x, y, solid = 0, flip = rand() < 0.5) => {
    things.push([kind, v, Math.round(x), Math.round(y), flip ? 1 : 0]);
    if (solid && !SMALL.has(kind)) block(x, y, solid);
  };
  const block = (x, y, solid) => {
    for (let r = Math.floor((y - solid) / T); r <= (y + solid) / T; r++)
      for (let c = Math.floor((x - solid) / T); c <= (x + solid) / T; c++)
        if (Math.hypot((c + 0.5) * T - x, ((r + 0.5) * T - y) * 1.3) <= solid) walk[r * COLS + c] = sight[r * COLS + c] = 1;
  };
  const far = (x, y, d) => things.every(([, , a, b]) => Math.hypot(a - x, b - y) > d) && sites.every(([a, b, r]) => Math.hypot(a - x, b - y) > r);
  const scatter = (n, want, make) => { for (let i = 0, k = 0; i < n && k < n * 60; k++) { const [x, y] = [rand(100, W - 100), rand(100, H - 100)]; if (want(x, y)) { make(x, y); i++; } } };
  const snap = (v) => (Math.floor(v / T) + 0.5) * T;

  // The same gunship at both ends: nose to the lower left, ramp to the lower right
  const land = (v, [ax, ay]) => {
    const [x, y] = [ax + SHIP[0], ay + SHIP[1]];
    put("ship", v, x, y, 0, false);
    for (const [dx, dy, r] of [[-72, 32, 34], [-36, 14, 40], [0, -4, 40], [44, -24, 40], [84, -44, 34], [74, 2, 26], [-22, -44, 26]]) block(x + dx, y + dy, r);
  };
  const [ex, ey] = [snap(L.exit[0]), snap(L.exit[1]) + 35];
  land(0, L.spawn);
  land(1, [ex, ey - 20]);
  for (const [dx, dy] of [[-74, 62], [74, 62], [92, -8]]) put("beacon", 0, ex + dx, ey + dy, 0, false);
  if (L.invasion) {
    put("shrine", 0, ...L.shrine, 100, false);
    put("monolith", 0, ...L.monolith, 118, false);
    for (const k of [-1, 1]) { block(L.monolith[0] + k * 70, L.monolith[1] + 20, 56); put("pylon", 0, snap(L.monolith[0] + k * 200), snap(L.monolith[1] + 90), 22); put("brazier", 0, snap(L.shrine[0] + k * 170), snap(L.shrine[1] + 60), 18); put("banner", 0, snap(L.shrine[0] + k * 215), snap(L.shrine[1] - 20), 14); }
  }
  const inside = (x, y, o, k = 1) => Math.hypot((x - o[0]) / o[2], (y - o[1]) / o[3]) < k;
  const gate = E && [L.fort[0], L.fort[1] + L.fort[3]];
  if (E) {
    // What a large thing covers: [dx, dy, radius]
    const FOOT = { temple: [[-130, -20, 46], [-70, -20, 52], [0, -20, 52], [70, -20, 52], [130, -20, 46]], arch: [[-104, -6, 34], [104, -6, 34]], colossus: [[-30, -10, 46], [30, -10, 46]], ruin: [[-80, -16, 42], [-30, -20, 44], [30, -20, 44], [80, -16, 42]], portal: [[-112, -4, 38], [-56, -16, 34], [0, -18, 34], [56, -16, 34], [112, -4, 38]], gate: [[-122, 0, 42], [122, 0, 42]] };
    const big = (kind, v, x, y) => { put(kind, v, x, y, 0, false); for (const [dx, dy, r] of FOOT[kind]) block(x + dx, y + dy, r); };
    for (const [kind, v, x, y] of L.sights) big(kind, v, x, y);
    for (const [x, y] of L.portals) { big("portal", 0, x, y); for (const k of [-1, 1]) { put("banner", 0, snap(x + k * 205), snap(y + 30), 14); put("skullpile", 0, snap(x + k * 165), snap(y + 90), 20); } }
    // Stakes all round the stronghold, but for the gate
    big("gate", 0, ...gate);
    const [fx, fy, fa, fb] = L.fort;
    let at = null;
    for (let a = 0; a < 6.29; a += 0.002) {
      const [x, y] = [fx + Math.sin(a) * fa, fy + Math.cos(a) * fb];
      if (Math.abs(x - gate[0]) < 158 && y > fy) { at = null; continue; }
      if (at && Math.hypot(x - at[0], y - at[1]) < 42) continue;
      at = [x, y];
      put("palisade", things.length % 3, x, y, 32);
    }
    for (const [dx, dy, k, v, r] of [[-400, -60, "hut", 0, 56], [-190, -240, "hut", 0, 56], [205, -240, "hut", 0, 56], [405, -50, "hut", 0, 56], [0, -40, "fire", 0, 18], [-120, 60, "totem", 0, 18], [120, 60, "totem", 1, 18], [-330, 130, "crate", 0, 18], [330, 140, "barrel", 0, 16], [290, 160, "barrel", 1, 16], [-250, 190, "barricade", 0, 32], [255, 215, "barricade", 1, 32], [0, -270, "totem", 1, 18]]) put(k, v, snap(fx + dx), snap(fy + dy), r, false);
    for (const k of [-1, 1]) put("totem", k > 0 ? 1 : 0, snap(gate[0] + k * 210), snap(gate[1] + 84), 18, false);
    // Columns line the causeway and stand round the arena, some of them broken
    let walked = 0;
    const way = L.approach;
    for (let i = 0; i + 1 < way.length; i++) {
      const [[ax, ay], [bx, by]] = [way[i], way[i + 1]];
      const len = Math.hypot(bx - ax, by - ay);
      for (; walked < len; walked += 104) for (const k of [-1, 1]) { const t = walked / len; const [x, y] = [ax + (bx - ax) * t - ((by - ay) / len) * k * 92, ay + (by - ay) * t + ((bx - ax) / len) * k * 92]; if (Math.hypot(x - L.sights[0][2], y - L.sights[0][3]) > 190 && far(x, y, 60)) put("column", rand() < 0.6 ? 0 : 1, x, y, 15); }
      walked -= len;
    }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + 0.08; const [x, y] = [L.heart[0] + Math.cos(a) * L.heart[2], L.heart[1] + Math.sin(a) * L.heart[3]]; if (path(x, y) > 92 && far(x, y, 60)) put(i % 5 === 2 ? "brazier" : "column", i % 5 === 2 ? 0 : pick(3), x, y, i % 5 === 2 ? 18 : 17); }
    for (const [dx, dy] of [[-470, -60], [-300, -330], [300, -330], [470, 60], [-300, 330], [300, 330]]) put(dx % 20 ? "spikes" : "skullpile", 0, snap(L.altar[0] + dx), snap(L.altar[1] + dy), 22);
  }
  if (L.camp) {
  // Orck camp: huts round a fire, totems, scrap walls
  const [cx, cy] = L.camp;
  put("fire", 0, snap(cx), snap(cy), 18, false);
  for (const [k, v, a, d, r] of [["hut", 0, 3.6, 300, 60], ["hut", 0, 5.4, 320, 60], ["hut", 0, 0.5, 400, 60], ["totem", 0, 2.6, 210, 18], ["totem", 1, 5.9, 230, 18], ["barricade", 0, 1.3, 260, 34], ["barricade", 1, 2.0, 280, 34], ["crate", 0, 4.4, 170, 18], ["barrel", 1, 4.75, 190, 18], ["barrel", 0, 0.1, 210, 18], ["skull", 0, 3.1, 330, 18]]) {
    const [x, y] = [snap(cx + Math.cos(a) * d), snap(cy + Math.sin(a) * d * 0.72)];
    if (open(x, y, 40) && path(x, y) > r + 24) put(k, v, x, y, r, false);
  }
  }
  const wild = (x, y) => green(x, y) < -30;
  // Usual thing: open ground beside a path, some way from everything else
  const strew = (n, kind, kinds, solid, room, off, gap, where) => scatter(n, (x, y) => where(x, y) && open(x, y, room) && path(x, y) > off && far(x, y, gap), (x, y) => put(kind, pick(kinds), snap(x), snap(y), solid));
  if (L.invasion) {
    const [chaos, tomb] = [(x, y) => green(x, y) > 40, (x, y) => green(x, y) < -50];
    strew(12, "banner", 1, 14, 34, 64, 190, chaos);
    strew(12, "spikes", 1, 30, 40, 66, 170, (x, y) => green(x, y) > -120 && green(x, y) < 620);
    strew(9, "skullpile", 1, 22, 34, 66, 170, chaos);
    strew(8, "brazier", 1, 18, 34, 62, 200, chaos);
    strew(14, "spire", 4, 26, 44, 100, 140, chaos);
    strew(8, "vent", 2, 20, 24, 80, 130, chaos);
    strew(8, "deadtree", 3, 14, 24, 70, 120, chaos);
    strew(9, "pylon", 2, 22, 44, 76, 230, tomb);
    strew(13, "tomb", 1, 24, 40, 74, 150, tomb);
    strew(20, "shard", 3, 22, 34, 70, 120, tomb);
    strew(14, "boulder", 3, 22, 30, 80, 120, () => true);
    strew(6, "pillar", 2, 20, 30, 66, 160, () => true);
    strew(5, "ribs", 1, 0, 34, 0, 130, chaos);
  } else if (E) {
    // His domain: banners, skulls and fires of Chaos among dead trees and black rock
    const realm = (x, y) => inside(x, y, L.arena, 1) && !inside(x, y, L.heart, 1.12);
    strew(15, "banner", 1, 14, 34, 64, 210, realm);
    strew(15, "skullpile", 1, 22, 34, 66, 190, realm);
    strew(14, "spikes", 1, 30, 40, 68, 180, realm);
    strew(11, "brazier", 1, 18, 34, 62, 230, realm);
    strew(16, "charred", 2, 14, 30, 66, 130, realm);
    strew(12, "spire", 4, 26, 44, 96, 150, realm);
    strew(8, "rubble", 3, 24, 34, 66, 170, realm);
    strew(8, "ribs", 1, 0, 34, 0, 150, realm);
    const calm = (x, y) => !inside(x, y, L.arena, 1.2) && !inside(x, y, L.fort, 1.12);
    const meadow = (x, y) => calm(x, y) && green(x, y) > 30 && blight(x, y) > 30;
    const city = (x, y) => calm(x, y) && green(x, y) < 10;
    strew(18, "column", 3, 17, 30, 62, 130, (x, y) => city(x, y) || (calm(x, y) && green(x, y) < 150));
    strew(12, "statue", 3, 18, 34, 64, 230, (x, y) => calm(x, y) && green(x, y) < 120);
    strew(16, "rubble", 3, 24, 34, 66, 140, (x, y) => calm(x, y) && (green(x, y) < 130 || blight(x, y) < 120));
    strew(12, "urn", 2, 12, 24, 58, 120, (x, y) => calm(x, y) && green(x, y) < 60);
    strew(6, "fire", 1, 16, 30, 62, 240, (x, y) => calm(x, y) && green(x, y) < 160);
    strew(8, "spikes", 1, 30, 40, 66, 170, (x, y) => calm(x, y) && blight(x, y) < 160);
    strew(5, "skullpile", 1, 22, 34, 66, 190, (x, y) => calm(x, y) && blight(x, y) < 120);
    strew(7, "barricade", 2, 32, 40, 66, 200, (x, y) => calm(x, y) && x > 2900 && y > 2200);
    strew(54, "cypress", 3, 16, 34, 74, 92, meadow);
    strew(40, "olive", 3, 18, 40, 84, 125, meadow);
    strew(12, "boulder", 3, 22, 30, 80, 150, meadow);
    strew(5, "charred", 2, 14, 30, 66, 120, (x, y) => calm(x, y) && blight(x, y) < 90);
    scatter(95, (x, y) => meadow(x, y) && open(x, y, 18) && path(x, y) > 52 && far(x, y, 62), (x, y) => put("flowers", pick(4), x, y));
    scatter(42, (x, y) => meadow(x, y) && open(x, y, 20) && path(x, y) > 60 && far(x, y, 62), (x, y) => put("bush", pick(3), x, y));
    scatter(170, (x, y) => calm(x, y) && green(x, y) > 10 && blight(x, y) > 0 && open(x, y, 8) && far(x, y, 30), (x, y) => put("grass", pick(3), x, y));
    scatter(16, (x, y) => calm(x, y) && lava(x, y) < -24 && lava(x, y) > -110 && rock(x, y) > 40 && rock(x, y + CLIFF) > 40 && things.every(([, , a, b]) => Math.hypot(a - x, b - y) > 60), (x, y) => put("lily", pick(2), x, y));
  } else {
  scatter(20, (x, y) => wild(x, y) && open(x, y, 36) && path(x, y) > 80 && far(x, y, 120), (x, y) => put("mushroom", pick(3), snap(x), snap(y), 18));
  scatter(3, (x, y) => wild(x, y) && open(x, y, 60) && path(x, y) > 90 && far(x, y, 170), (x, y) => put("obelisk", 0, snap(x), snap(y), 22));
  scatter(26, (x, y) => !wild(x, y) && open(x, y, 44) && path(x, y) > 100 && far(x, y, 130), (x, y) => put("spire", pick(4), snap(x), snap(y), 26));
  scatter(14, (x, y) => !wild(x, y) && open(x, y, 40) && path(x, y) > 100 && far(x, y, 120), (x, y) => put("columns", pick(2), snap(x), snap(y), 30));
  scatter(22, (x, y) => open(x, y, 30) && path(x, y) > 80 && far(x, y, 110), (x, y) => put("boulder", pick(3), snap(x), snap(y), 22));
  scatter(12, (x, y) => !wild(x, y) && open(x, y, 20) && lava(x, y) < 130 && path(x, y) > 80 && far(x, y, 110), (x, y) => put("vent", pick(2), snap(x), snap(y), 20));
  scatter(20, (x, y) => !wild(x, y) && open(x, y, 24) && path(x, y) > 70 && far(x, y, 100), (x, y) => put("deadtree", pick(3), snap(x), snap(y), 14));
  scatter(9, (x, y) => !wild(x, y) && open(x, y, 30) && path(x, y) > 66 && path(x, y) < 150 && far(x, y, 150), (x, y) => put("pillar", pick(2), snap(x), snap(y), 20));
  scatter(9, (x, y) => open(x, y, 26) && path(x, y) > 60 && far(x, y, 110), (x, y) => put("barrel", 0, snap(x), snap(y), 14));
  scatter(6, (x, y) => open(x, y, 34) && far(x, y, 130), (x, y) => put("ribs", 0, x, y));
  scatter(5, (x, y) => !wild(x, y) && open(x, y, 34) && path(x, y) > 70 && far(x, y, 130), (x, y) => put("skull", 0, snap(x), snap(y), 18));
  scatter(60, (x, y) => wild(x, y) && open(x, y, 14) && far(x, y, 46), (x, y) => put("fern", pick(2), x, y));
  scatter(150, (x, y) => green(x, y) < 0 && open(x, y, 8) && far(x, y, 28), (x, y) => put("grass", pick(3), x, y));
  }

  // Notches one square deep only catch people: fill them, three times over
  for (let k = 0; k < 3; k++) for (let i = COLS + 1; i < walk.length - COLS - 1; i++) {
    const shut = [1, -1, COLS, -COLS].filter((d) => walk[i + d]);
    if (walk[i] || shut.length < 3) continue;
    walk[i] = 1;
    if (shut.every((d) => sight[i + d])) sight[i] = 1;
  }

  // Everything reachable must be reachable; pockets nobody can enter are filled in
  const reach = new Uint8Array(COLS * ROWS);
  const cell = (x, y) => Math.floor(y / T) * COLS + Math.floor(x / T);
  const queue = [cell(...L.spawn)];
  if (walk[queue[0]]) throw new Error(`${id}: start is blocked`);
  reach[queue[0]] = 1;
  while (queue.length) { const i = queue.pop(); for (const d of [1, -1, COLS, -COLS]) if (!walk[i + d] && !reach[i + d]) { reach[i + d] = 1; queue.push(i + d); } }
  if (!reach[cell(ex, ey)]) throw new Error(`${id}: exit cannot be reached`);
  for (let i = 0; i < walk.length; i++) if (!reach[i]) walk[i] = 1;
  if (E) {
    // One way in: with the gate shut nobody gets to the middle of the stronghold, nor round the causeway into the arena
    for (const [what, door, room, reachY] of [["stronghold", gate, L.fort, 60], ["domain", L.door, L.arena, 190]]) {
      const shut = Uint8Array.from(walk);
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (Math.abs((c + 0.5) * T - door[0]) < 150 && Math.abs((r + 0.5) * T - door[1]) < reachY) shut[r * COLS + c] = 1;
      const seen = new Uint8Array(walk.length);
      const todo = [cell(...L.spawn)];
      while (todo.length) { const i = todo.pop(); for (const d of [1, -1, COLS, -COLS]) if (!shut[i + d] && !seen[i + d]) { seen[i + d] = 1; todo.push(i + d); } }
      const mid = cell(room[0], room[1] + 100);
      if (walk[mid]) throw new Error(`${id}: the middle of the ${what} is blocked`);
      if (seen[mid]) throw new Error(`${id}: there is a second way into the ${what}`);
    }
  }

  // Enemy zones: free spots spread over the map. Green ones only raise orcks.
  const zones = [];
  const roomy = (x, y) => { for (const [a, b] of [[0, 0], [48, 0], [-48, 0], [0, 48], [0, -48], [36, 36], [-36, 36], [36, -36], [-36, -36]]) if (walk[cell(x + a, y + b)]) return false; return true; };
  const zone = (n, gap, want, enemies) => scatter(n, (x, y) => roomy(x, y) && Math.hypot(x - L.spawn[0], y - L.spawn[1]) > 620 && zones.every((z) => Math.hypot(z.x + 40 - x, z.y + 40 - y) > gap) && want(x, y), (x, y) => zones.push({ name: `enemy spawn ${zones.length + 1}`, x: Math.round(x - 40), y: Math.round(y - 40), width: 80, height: 80, ...(enemies ? { enemies } : {}) }));
  if (L.invasion) {
    zone(8, 270, (x, y) => Math.abs(green(x, y)) < 170, ["chaos", "necron"]);
    zone(10, 300, (x, y) => green(x, y) > 170, ["chaos"]);
    zone(10, 300, (x, y) => green(x, y) < -170, ["necron"]);
  } else if (E) {
    const at = (x, y, more) => zones.push({ name: `enemy spawn ${zones.length + 1}`, x: Math.round(x - 40), y: Math.round(y - 40), width: 80, height: 80, ...more });
    for (const [x, y] of L.portals) at(x, y + 110, { enemies: ["chaos"], portal: true, plain: true });
    const [fx, fy] = L.fort;
    for (const [dx, dy] of [[-300, -130], [0, -165], [300, -130]]) at(fx + dx, fy + dy, { enemies: ["orck"], chest: true });
    for (const [dx, dy] of [[-170, 130], [170, 130], [-420, 590], [330, 560]]) at(fx + dx, fy + dy, { enemies: ["orck"], plain: true });
    const calm = (x, y) => !inside(x, y, L.arena, 1.25) && !inside(x, y, L.fort, 1.25) && toLine(x, y, L.approach) > 200;
    zone(6, 300, (x, y) => calm(x, y) && Math.hypot(x - fx, y - fy) < 1500 && y > 2050, ["orck"]);
    zone(7, 330, (x, y) => calm(x, y) && Math.hypot(x - fx, y - fy) > 1200, ["chaos"]);
    zone(7, 330, calm, ["chaos", "orck"]);
    // Inside his domain, out of the way of the altar
    zone(6, 400, (x, y) => inside(x, y, L.arena, 0.95) && Math.hypot(x - L.altar[0], y - L.altar[1]) > 620, ["chaos"]);
  } else {
    zone(8, 200, wild, ["orck"]);
    zone(18, 330, (x, y) => green(x, y) > 60, ["tyranid", "tyranid", "tyranid", "mechanicus", "caster", "tau"]);
  }

  const rows = (g) => Array.from({ length: ROWS }, (_, r) => [...g.subarray(r * COLS, (r + 1) * COLS)].join(""));
  const json = JSON.stringify({
    id, name: L.name, tileSize: T, cols: COLS, rows: ROWS,
    spawn: { x: L.spawn[0], y: L.spawn[1] }, domain: E ? L.arena : undefined,
    exit: { x: snap(L.exit[0]) - 48, y: snap(L.exit[1]) - 10, width: 96, height: 90 },
    ...(L.invasion ? { invasion: true } : {}), ...(E ? { eden: true } : {}), zones, walk: rows(walk), sight: rows(sight), props: things,
  }, null, 1);
  for (const dir of ["../../client/src/maps/volcano/", "../../server/src/config/maps/volcano/"]) writeFileSync(new URL(`${id}.json`, new URL(dir, import.meta.url)), json);
  const free = reach.reduce((a, b) => a + b, 0) / reach.length;
  console.log(`${id}: ${zones.length} zones (${zones.filter((z) => z.enemies?.length === 1).length} of one kind), ${things.length} props, ${(free * 100).toFixed(0)}% walkable`);
}

// `npm run maps -- macragge` builds only that one
const only = process.argv.slice(2);
for (const [id, land] of Object.entries(LAND)) if (!only.length || only.includes(id)) await build(id, land);
