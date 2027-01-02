/**
 * Sword slash, shield bash and servo laser on the real room, without a network.
 * Run from server/:  npx tsx test/weapons.ts
 */
import { GameRoom } from "../src/rooms/GameRoom";
import { Player } from "../src/schema/Player";
import { Enemy } from "../src/schema/Enemy";
import { BASH, SERVO, SWORD } from "../src/config/weaponSkills";

let failed = 0;
const print = console.log;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; print(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
console.log = () => {};
const real = Date.now;
let ahead = 0;
Date.now = () => real() + ahead;
Math.random = () => 0.999; // no crits, and nothing else left to luck

function arena(skill = "", level = 1) {
  const room: any = new (GameRoom as any)();
  try { room.onCreate?.({}); } catch { /* needs a server only for its timers */ }
  room.clients.getById ??= () => undefined;
  const p = new Player();
  p.sessionId = "p0";
  p.initBaseStats();
  p.currentMapId = "lobby";
  room.state.players.set("p0", p);
  room.startRun();
  room.checkSpawnZones = () => {};
  room.chestSystem.update = () => {};
  room.state.enemies.clear();
  // An open stretch of ground to the right, wherever this map has one
  const open = (x: number, y: number) => { for (let d = -60; d <= 480; d += 12) for (const s of [-50, 0, 50]) { const q = room.mapSystem.resolveTileCollision(x + d, y + s, 14); if (Math.hypot(q.x - x - d, q.y - y - s) > 0.1) return false; } return true; };
  const size = [room.mapSystem.width, room.mapSystem.height];
  search: for (let y = 120; y < size[1] - 120; y += 40) for (let x = 120; x < size[0] - 540; x += 40) if (open(x, y)) { p.x = x; p.y = y; break search; }
  p.maxHealth = p.currentHealth = 1e6;
  p.shield = p.maxShield = 0;
  if (skill) Object.assign(p.equippedSlots[0], { skill, level });
  const said: string[] = [];
  const client = { sessionId: "p0", send: (t: string) => said.push(t) };
  let n = 0;
  const foe = (dx: number, dy = 0, type: any = "tyranid", lvl = 1) => {
    const e = new Enemy();
    e.init(type, lvl);
    Object.assign(e, { x: p.x + dx, y: p.y + dy, maxHealth: 1e6, currentHealth: 1e6, shield: 0, maxShield: 0, defence: 0, aggroRadius: 0, wanderUntil: Infinity, wanderX: p.x + dx, wanderY: p.y + dy });
    const id = `foe${n++}`;
    (e as any).__id = id;
    room.state.enemies.set(id, e);
    return e;
  };
  let tick = 0;
  return {
    room, p, foe, said, s: room.state,
    cast: (angle = 0, hold = false) => room.messages[1](client, { slot: 0, angle, hold }),
    run: (seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { ahead += 1000 / 60; each?.(); room.fixedTick(1000 / 60); } },
    input: (more: object = {}) => room.messages[0](client, { left: false, right: false, up: false, down: false, tick: ++tick, ...more }),
  };
}
const lost = (e: { maxHealth: number; currentHealth: number }) => Math.round(e.maxHealth - e.currentHealth);

{
  const { p, foe, cast, run, s } = arena("sword", 1);
  const [front, side, behind, far] = [foe(70), foe(50, 45), foe(-60), foe(200)];
  cast(); run(0.8);
  check("sword: cuts the cone, not behind and not far away", lost(front) > 0 && lost(side) > 0 && !lost(behind) && !lost(far), `${lost(front)} ${lost(side)} ${lost(behind)} ${lost(far)}`);
  check("sword: no flying arc at level 1", s.projectiles.size === 0);
  check("sword: on cooldown, then ready", p.isSlotReady(0));
}
{
  const { foe, cast, run } = arena("sword", 5);
  const [near, mid, end] = [foe(60), foe(170, 20), foe(262, -20)];
  cast(); const cut = lost(near); run(1);
  check("sword 5: the arc flies on, through bodies, weaker and weaker", cut > lost(mid) && lost(mid) > lost(end) && lost(end) > 0, `${cut} > ${lost(mid)} > ${lost(end)}`);
  check("sword 5: one swing never hits the same enemy twice", lost(near) === cut);
}
{
  const { p, foe, cast, run } = arena("bash", 1);
  const [e, elite] = [foe(60), foe(60, 20)];
  elite.isElite = true;
  const x = e.x;
  cast(); run(BASH.PUSH_SECONDS);
  const ex = elite.x;
  check("bash: hurts and throws back, but not an elite", lost(e) > 0 && e.x - x > 50 && lost(elite) > 0 && Math.abs(ex - p.x - 60) < 12, `${lost(e)} damage, ${Math.round(e.x - x)} back`);
}
{
  const { room, p, foe, cast, run, s } = arena("bash", 3);
  const e = foe(300, 0, "tau");
  const shoot = () => room.projectileSystem.castBolter("foe0", "enemy", p.x + 110, p.y, Math.PI, 100, 1, 1);
  shoot(); run(0.5);
  const hurt = lost(p);
  check("without the shield the bolt hits", hurt > 0, hurt);
  shoot(); run(0.05); cast(); run(1.2);
  check("bash: a bolt flies on through the blow, nothing goes back", lost(p) === hurt * 2 && !lost(e), lost(p));
}
{
  const { p, foe, cast, run, input } = arena("bash", 6);
  const e = foe(120);
  const x = p.x;
  cast(0, true);
  check("bash 6: holding starts a run, no blow yet", p.charging && !lost(e));
  run(1, () => input(p.charge ? { run: 0 } : {}));
  check("it runs its distance, shoves the enemy along, then strikes", !p.charging && Math.abs(p.x - x - BASH.chargeRange(6)) < 1 && lost(e) > 0 && e.x > p.x, `${Math.round(p.x - x)} px, ${lost(e)} damage`);
  p.slotCooldownRemaining[0] = 0;
  const [from, was] = [p.x, lost(e)];
  e.x = p.x + 60; e.y = p.y;
  cast(0, true);
  let n = 0;
  run(0.5, () => input(n++ < 6 ? { run: 0 } : {}));
  check("letting go early strikes at once", !p.charging && p.x - from > 20 && p.x - from < 80 && lost(e) > was, `${Math.round(p.x - from)} px`);
  p.slotCooldownRemaining[0] = 0;
  cast(0, true); run(BASH.CHARGE_SECONDS + 0.1);
  check("a lost connection ends the run", !p.charging);
}
{
  const { p, foe, cast, run, s, said } = arena("servo", 1);
  cast();
  check("servo: nobody in reach, no cooldown, the player is told", p.isSlotReady(0) && said.includes("noTarget") && !s.servos.size);
  const [aimed, other] = [foe(200), foe(0, 90)];
  cast(0);
  check("servo: three at level 1, one target", s.servos.get("p0")?.count === 3 && s.servos.get("p0")?.targetId === "foe0");
  run(SERVO.GATHER_SECONDS - 0.1);
  check("servo: they gather first", !lost(aimed));
  run(1.6);
  check("servo: high damage, on that one only", lost(aimed) >= 900 && !lost(other) && !s.servos.size, lost(aimed));
  check("servo: a long cooldown", !p.isSlotReady(0) && Math.round(p.slotCooldownRemaining[0]) >= 7, `${SERVO.cooldown} s`);
}
{
  const { p, foe, cast, run } = arena("servo", 10);
  const [first, next] = [foe(200), foe(240, 30)];
  first.currentHealth = 1;
  cast(0); run(1.5);
  check("servo: when the target falls they take the next one", lost(next) > 0, lost(next));
  void p;
}
{
  const { room, p, foe, run, s } = arena();
  const e = foe(200, 0, "necron");
  const old = new Enemy(); old.init("necron", 30);
  check("necron: bolter and pulse, never the servo laser", e.skillPool.join() === "bolter,pulse" && old.skillPool.join() === "bolter,pulse" && !e.servo);
  e.makeElite();
  check("elite necron: the servo laser too", e.skillPool.join() === "bolter,pulse,servo" && e.servo && e.skillLevels.get("servo" as any) === 1);
  const orck = new Enemy(); orck.init("orck", 10); orck.makeElite();
  check("other elites: no servo laser", !orck.skillPool.includes("servo" as any) && !orck.servo);
  room.enemySystem.useSkill(e, "servo", p);
  check("elite necron: six constructs", s.servos.get("foe0")?.count === 6);
  run(2);
  const hit = lost(p);
  check("elite necron: burns the player", hit > 300 && hit < 700, hit);
  e.startCooldown("servo" as any); room.enemySystem.useSkill(e, "servo", p);
  run(SERVO.ENEMY_GATHER_SECONDS / 2); p.x -= 400; run(2);
  check("elite necron: running out of reach saves the player", lost(p) === hit);
}
{
  const { room, p, foe, run, s } = arena();
  const e = foe(60, 0, "chaos");
  check("chaos marine: sword first, then bash and bolter", e.skillPool.join() === "sword,bash,bolter");
  const old = new Enemy(); old.init("chaos", 10);
  check("and later slam and shock", old.skillPool.join() === "sword,bash,bolter,slam,shock");
  room.enemySystem.useSkill(e, "sword", p);
  check("chaos marine: cuts the player", lost(p) > 0, lost(p));
  room.projectileSystem.castBolter("p0", "player", p.x + 5, p.y, 0, 100, 1, 1);
  const before = lost(p);
  room.enemySystem.useSkill(e, "bash", p);
  check("chaos marine: its shield does not turn the player's bolts around", ([...s.projectiles.values()][0] as any).faction === "player");
  check("chaos marine: the blow itself hurts", lost(p) > before);
  const c = foe(190, 0, "chaos", 1);
  c.skillLevels.set("bash" as any, 6);
  room.enemySystem.useSkill(c, "bash", p);
  check("chaos marine: runs in with a better shield bash", c.charging);
  run(1);
  check("and strikes when it arrives", !c.charging && c.x < p.x + 190);
}
{
  const { room, p, run, s } = arena();
  Math.random = () => 0.5; // before they spawn: their skills are rolled too
  for (const [i, t] of (["chaos", "necron", "chaos", "necron"] as const).entries()) ahead += 5, room.enemySystem.spawn(t, p.x + 120 + i * 50, p.y + (i - 1.5) * 20, 12);
  [...s.enemies.values()].filter((e: any) => e.typeId === "necron")[0].makeElite(); // the other one must do without
  const burning = new Set<string>();
  s.enemies.forEach((e: any) => (e.maxHealth = e.currentHealth = 1e6)); // the Necrons shoot the marines in the back
  const seen = new Set<string>();
  let n = 0;
  run(30, () => { if (n++ === 900) for (const e of s.enemies.values()) if (e.typeId === "necron") { p.x = e.x + 40; p.y = e.y; } s.skillCasts.forEach((c: any) => seen.add(c.skillId)); if (s.servos.size) seen.add("servo"); s.servos.forEach((_: any, id: string) => burning.add(id)); if (s.projectiles.size) seen.add("shots"); });
  check("left alone for 30 s, they use all of it", ["sword", "bash", "servo", "pulse", "shots"].every((k) => seen.has(k)), [...seen].join(" "));
  check("only the elite necron burns with servos", [...burning].every((id) => s.enemies.get(id)?.isElite), [...burning].join());
}
print(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
