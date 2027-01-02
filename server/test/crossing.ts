/**
 * Dashing and running over lava, water and rock, and the peace a loading player gets.
 * Run from server/:  npx tsx test/crossing.ts
 */
import { GameRoom } from "../src/rooms/GameRoom";
import { MAPS, type GameMapId } from "../src/config/mapRegistry";
import { Player } from "../src/schema/Player";
import { CROSSING } from "../src/systems/movement";

let failed = 0;
const print = console.log;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; print(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
console.log = () => {};
const real = Date.now;
let ahead = 0;
Date.now = () => real() + ahead;

function start(map: GameMapId, skill: string, level: number) {
  const room: any = new (GameRoom as any)();
  try { room.onCreate?.({ maps: "volcano" }); } catch { /* needs a server only for its timers */ }
  room.clients.getById ??= () => undefined;
  const p = new Player();
  p.sessionId = "p0";
  p.initBaseStats();
  p.currentMapId = "lobby";
  room.state.players.set("p0", p);
  room.startRun();
  room.initMap(map);
  room.checkSpawnZones = () => {};
  room.state.enemies.clear();
  p.maxHealth = p.currentHealth = 1e6;
  Object.assign(p.equippedSlots[0], { skill, level });
  const client = { sessionId: "p0", send: () => {} };
  let tick = 0;
  const { data } = MAPS[map];
  const free = (x: number, y: number) => { const q = room.mapSystem.resolveTileCollision(x, y, 10); return Math.hypot(q.x - x, q.y - y) < 0.01; };
  return {
    room, p, data, free, client,
    ready: () => p.resetSlotCooldowns(),
    cast: (angle: number, hold = false) => room.messages[1](client, { slot: 0, angle, hold }),
    step: (more: object = {}) => { ahead += 1000 / 60; room.messages[0](client, { left: false, right: false, up: false, down: false, tick: ++tick, ...more }); room.fixedTick(1000 / 60); },
  };
}

/** Places to stand with lava or water to the right, and how wide it is. */
function banks({ data, free }: ReturnType<typeof start>) {
  const { cols, rows, tileSize: T, collisionGrid: walk, sightGrid: sight } = data;
  const out: { x: number; y: number; wide: number }[] = [];
  for (let r = 2; r < rows - 2; r++) for (let c = 2; c < cols - 2; c++) {
    if (walk[r * cols + c] || !walk[r * cols + c + 1]) continue;
    let e = c + 1;
    while (walk[r * cols + e] && !sight![r * cols + e]) e++;
    const [x, y] = [(c + 0.5) * T, (r + 0.5) * T];
    if (!walk[r * cols + e] && free(x, y) && free((e + 0.5) * T, y)) out.push({ x, y, wide: (e - c - 1) * T });
  }
  return out;
}

for (const map of ["cinder", "breach", "macragge"] as const) {
  const g = start(map, "dash", 1);
  const all = banks(g);
  const near = all.filter((b) => b.wide <= CROSSING.LIQUID - 60);
  let over = 0;
  for (const b of near) { Object.assign(g.p, { x: b.x, y: b.y }); g.ready(); g.cast(0); if (g.p.x > b.x + b.wide && g.free(g.p.x, g.p.y)) over++; }
  check(`${map}: a dash crosses every lake up to ${CROSSING.LIQUID - 60} wide`, near.length > 20 && over === near.length, `${over} of ${near.length}, ${all.length - near.length} are wider`);

  // Anywhere, any way: never left standing in something
  const spots = Array.from({ length: 900 }, () => ({ x: 64 + Math.random() * (g.data.widthPx - 128), y: 64 + Math.random() * (g.data.heightPx - 128), a: Math.random() * 6.28 })).filter((s) => g.free(s.x, s.y));
  const bad = spots.filter((s) => { Object.assign(g.p, { x: s.x, y: s.y }); g.ready(); g.cast(s.a); return !g.free(g.p.x, g.p.y); });
  check(`${map}: a dash always ends on free ground`, !bad.length, `${spots.length} tried`);

  const r = start(map, "bash", 6);
  let [ok, stuck, n] = [0, 0, 0];
  for (const b of near.filter((_, i) => i % 9 === 0)) {
    n++;
    Object.assign(r.p, { x: b.x, y: b.y });
    r.ready();
    r.cast(0, true);
    // Lets go of the key at once: over the lava it has to finish by itself
    let i = 0;
    for (; i < 150 && r.p.charging; i++) r.step(i < 12 ? { run: 0 } : {});
    if (r.p.x > b.x + b.wide) ok++;
    if (r.p.charging || !r.free(r.p.x, r.p.y)) stuck++;
  }
  check(`${map}: a shield run crosses too, and ends on the ground`, ok === n && !stuck, `${ok} of ${n}, ${stuck} stuck`);
}
{
  const g = start("cinder", "bash", 6);
  const b = banks(g).find((q) => q.wide > 200 && q.wide < 500)!;
  Object.assign(g.p, { x: b.x, y: b.y });
  g.cast(0, true);
  for (let i = 0; i < 20; i++) g.step({ run: 0 });
  const over = !g.free(g.p.x, g.p.y);
  g.room.bashSystem.stop(g.p);
  check("struck down over the lava: set down on the far side", over && g.free(g.p.x, g.p.y));
  const [x, y] = [g.p.x, g.p.y];
  Object.assign(g.p, { x: b.x, y: b.y });
  for (let i = 0; i < 40; i++) g.step({ right: true });
  check("walking is still stopped by lava", g.p.x < b.x + 30, `${Math.round(g.p.x - b.x)} (landed at ${Math.round(x)}, ${Math.round(y)})`);
}
{
  const { room, p, client } = start("cinder", "dash", 1);
  p.invincibleUntil = 0;
  room.messages[30](client, { on: true });
  p.takeDamage(500);
  check("loading: nobody aims at the player, nothing hurts them", !p.isTarget && p.currentHealth === 1e6);
  room.messages[30](client, { on: false });
  check("loaded: a target again, with three quiet seconds first", p.isTarget && room.state.spawnGraceUntil > Date.now() + 2500);
  ahead += 2000;
  p.shield = 0;
  p.takeDamage(500);
  check("loaded: and it can be hurt again", p.currentHealth < 1e6);
}
print(failed ? `\n${failed} failed` : "\nall fine");
process.exit(failed ? 1 : 0);
