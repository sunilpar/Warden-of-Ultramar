/**
 * The volcanic maps: `npm run maps`.
 *
 * A map is a list of smooth shapes (rock, lava, green ground, paths) plus things
 * standing on it. From those this script writes
 *   - <id>.json, the same file for server and client: walking grid, sight grid,
 *     start, exit, enemy zones and props;
 *   - public/ink/<id>.field.png, how far each point is from rock, lava, green
 *     and path. The ground shader paints the land from it at any resolution.
 */
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const T = 32;
const [COLS, ROWS] = [160, 96];
const [W, H] = [COLS * T, ROWS * T];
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
};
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
  const lines = [L.path, ...L.side];
  // Shapes are worked out once per field texel, then looked up
  const [fw, fh] = [W / STEP, H / STEP];
  const grid = (f) => {
    const g = new Float32Array(fw * fh);
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) g[j * fw + i] = f((i + 0.5) * STEP, (j + 0.5) * STEP);
    return (x, y) => g[Math.max(0, Math.min(fh - 1, Math.floor(y / STEP))) * fw + Math.max(0, Math.min(fw - 1, Math.floor(x / STEP)))];
  };
  const path = grid((x, y) => Math.min(...lines.map((l) => toLine(x, y, l))));
  // Room for the ships and the landmarks: { where, radius }
  const sites = [[L.spawn[0] + SHIP[0], L.spawn[1] + SHIP[1] - 20, 230], [L.exit[0] + SHIP[0], L.exit[1] + SHIP[1] - 20, 230], ...(L.invasion ? [[...L.shrine, 250], [...L.monolith, 300]] : [])];
  // > 0 on or beside a path
  const clear = (x, y) => Math.max(78 - path(x, y), ...sites.map(([a, b, r]) => r - Math.hypot(x - a, (y - b) * 1.25))) + (noise(x / 60 + s, y / 60) - 0.5) * 24;
  const lava = grid((x, y) => Math.max(clear(x, y), Math.min(...L.lava.map((o) => oval(x, y, o)), ...L.river.map((r) => toLine(x, y, r) - 62)) + wave(x, y, s)));
  const rock = grid((x, y) => {
    const edge = Math.min(x, W - x, y - 20, H - y) - 130;
    return Math.max(clear(x, y), Math.min(edge, ...L.rock.map((o) => oval(x, y, o))) + wave(x, y, s + 40) * 0.9);
  });
  const green = grid((x, y) => Math.min(...L.green.map((o) => oval(x, y, o))) + wave(x, y, s + 80) * 1.2);

  // Distance fields for the shader: left half rock, lava, green; right half path
  const field = Buffer.alloc(fw * 2 * fh * 3);
  const enc = (d, k) => Math.max(0, Math.min(255, Math.round(128 + d * k)));
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const [x, y] = [(i + 0.5) * STEP, (j + 0.5) * STEP];
      const o = (j * fw * 2 + i) * 3;
      field.set([enc(rock(x, y), 1), enc(lava(x, y), 1), enc(green(x, y), 0.6)], o);
      field[o + fw * 3] = enc(path(x, y) - 50, 1);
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
  const things = [];
  const open = (x, y, room) => rock(x, y) > room && rock(x, y + CLIFF) > room && lava(x, y) > room;
  const put = (kind, v, x, y, solid = 0, flip = rand() < 0.5) => {
    things.push([kind, v, Math.round(x), Math.round(y), flip ? 1 : 0]);
    if (solid) block(x, y, solid);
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
  const pick = (n) => Math.floor(rand(0, n));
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

  // Everything reachable must be reachable; pockets nobody can enter are filled in
  const reach = new Uint8Array(COLS * ROWS);
  const cell = (x, y) => Math.floor(y / T) * COLS + Math.floor(x / T);
  const queue = [cell(...L.spawn)];
  if (walk[queue[0]]) throw new Error(`${id}: start is blocked`);
  reach[queue[0]] = 1;
  while (queue.length) { const i = queue.pop(); for (const d of [1, -1, COLS, -COLS]) if (!walk[i + d] && !reach[i + d]) { reach[i + d] = 1; queue.push(i + d); } }
  if (!reach[cell(ex, ey)]) throw new Error(`${id}: exit cannot be reached`);
  for (let i = 0; i < walk.length; i++) if (!reach[i]) walk[i] = 1;

  // Enemy zones: free spots spread over the map. Green ones only raise orcks.
  const zones = [];
  const roomy = (x, y) => { for (const [a, b] of [[0, 0], [48, 0], [-48, 0], [0, 48], [0, -48], [36, 36], [-36, 36], [36, -36], [-36, -36]]) if (walk[cell(x + a, y + b)]) return false; return true; };
  const zone = (n, gap, want, enemies) => scatter(n, (x, y) => roomy(x, y) && Math.hypot(x - L.spawn[0], y - L.spawn[1]) > 620 && zones.every((z) => Math.hypot(z.x + 40 - x, z.y + 40 - y) > gap) && want(x, y), (x, y) => zones.push({ name: `enemy spawn ${zones.length + 1}`, x: Math.round(x - 40), y: Math.round(y - 40), width: 80, height: 80, ...(enemies ? { enemies } : {}) }));
  if (L.invasion) {
    zone(8, 270, (x, y) => Math.abs(green(x, y)) < 170, ["chaos", "necron"]);
    zone(10, 300, (x, y) => green(x, y) > 170, ["chaos"]);
    zone(10, 300, (x, y) => green(x, y) < -170, ["necron"]);
  } else {
    zone(8, 200, wild, ["orck"]);
    zone(18, 330, (x, y) => green(x, y) > 60, ["tyranid", "tyranid", "tyranid", "mechanicus", "caster", "tau"]);
  }

  const rows = (g) => Array.from({ length: ROWS }, (_, r) => [...g.subarray(r * COLS, (r + 1) * COLS)].join(""));
  const json = JSON.stringify({
    id, name: L.name, tileSize: T, cols: COLS, rows: ROWS,
    spawn: { x: L.spawn[0], y: L.spawn[1] },
    exit: { x: snap(L.exit[0]) - 48, y: snap(L.exit[1]) - 10, width: 96, height: 90 },
    ...(L.invasion ? { invasion: true } : {}), zones, walk: rows(walk), sight: rows(sight), props: things,
  }, null, 1);
  for (const dir of ["../../client/src/maps/volcano/", "../../server/src/config/maps/volcano/"]) writeFileSync(new URL(`${id}.json`, new URL(dir, import.meta.url)), json);
  const free = reach.reduce((a, b) => a + b, 0) / reach.length;
  console.log(`${id}: ${zones.length} zones (${zones.filter((z) => z.enemies?.length === 1).length} of one kind), ${things.length} props, ${(free * 100).toFixed(0)}% walkable`);
}

for (const [id, land] of Object.entries(LAND)) await build(id, land);
