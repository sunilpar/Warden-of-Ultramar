/**
 * Knocked players and the Emperor's Aegis, on the real room without a network.
 * Run from server/:  npx tsx test/revive.ts
 */
import { GameRoom } from "../src/rooms/GameRoom";
import { Player } from "../src/schema/Player";
import { Enemy } from "../src/schema/Enemy";
import { REVIVE } from "../src/config/revive";

let failed = 0;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
const print = console.log;
const real = Date.now;
let ahead = 0;
Date.now = () => real() + ahead;

function start(size: number) {
  console.log = () => {};
  const room: any = new (GameRoom as any)();
  try { room.onCreate?.({}); } catch { /* needs a server only for its timers */ }
  room.clients.getById ??= () => undefined;
  const ps: Player[] = [];
  for (let i = 0; i < size; i++) {
    const p = new Player();
    p.sessionId = "p" + i;
    p.initBaseStats();
    p.currentMapId = "lobby";
    room.state.players.set(p.sessionId, p);
    ps.push(p);
  }
  room.startRun();
  const say = (i: number, type: number, msg: any = {}) => room.messages[type]({ sessionId: "p" + i, send() {} }, msg);
  const wait = (s: number) => { for (let t = 0; t < s * 10; t++) { ahead += 100; room.reviveSystem.update(); } };
  console.log = print;
  return { room, ps, say, tick: () => room.fixedTick(1000 / 60), wait };
}
/** One hit never kills from full health: three do. */
const hits = (p: Player, damage: number) => { for (let i = 0; i < 3; i++) p.takeDamage(damage); };
const fall = (p: Player) => { p.invincibleUntil = 0; hits(p, 1e6); };
const quietly = <T>(run: () => T): T => { console.log = () => {}; const r = run(); console.log = print; return r; };

quietly(() => 0);
{
  const { ps: [a], room, tick } = start(1);
  fall(a); quietly(tick);
  check("alone: dead at once, back in the lobby", a.currentMapId === "lobby" && !a.knocked && !room.state.runInProgress);
}
{
  const { ps: [a, b], say, tick, wait } = start(2);
  a.applyBleed(50, 5);
  fall(a); tick();
  check("with a teammate: knocked where they fell", a.knocked && a.isDead && a.currentMapId !== "lobby");
  check("enemies leave a knocked player alone", !a.isTarget && a.takeDamage(500) === 0);
  a.heal(500);
  check("healing does not bring them back", a.isDead);
  const x = a.x;
  say(0, 0, { left: false, right: true, up: false, down: false, tick: 77 }); tick();
  check("they cannot walk, but the input is answered", a.x === x && a.tick === 77);
  wait(REVIVE.TIME_TO_HELP - 2);
  check("they wait for help", a.knocked, `${Math.round((a.downUntil - Date.now()) / 1000)} s left`);
  b.x = a.x + REVIVE.RANGE + 20; say(1, 24);
  check("too far away to help", !a.aegisEndsAt);
  b.x = a.x + 30; say(0, 24);
  check("nobody raises their own Aegis", !a.aegisEndsAt);
  say(1, 24);
  check("the Aegis is up, with health", a.aegis === a.maxHealth * REVIVE.AEGIS_HEALTH && a.isTarget, a.aegis);
  a.takeDamage(400);
  check("a hit lands on the Aegis", a.aegis === a.aegisMax - 400 && a.isDead);
  const left = a.aegisEndsAt; say(1, 24);
  check("pressing again changes nothing", a.aegis === a.aegisMax - 400 && a.aegisEndsAt === left);
  wait(REVIVE.SECONDS - 0.5);
  check("not up before time", a.knocked);
  wait(0.6);
  check("it held: back in the fight", !a.knocked && a.currentHealth === a.maxHealth * REVIVE.HEALTH && a.aegis === 0 && a.hitboxW === 9, a.currentHealth);
  check("safe for a moment", a.takeDamage(500) === 0);
  fall(a); tick(); say(1, 24);
  check("no limit on revives", a.knocked && a.aegis > 0);
  hits(a, 1e5); quietly(tick);
  check("the Aegis broke: dead for good", a.currentMapId === "lobby" && !a.knocked && b.currentMapId !== "lobby");
}
{
  const { ps: [a, b], room, say, tick, wait } = start(2);
  fall(a); tick(); b.x = a.x; say(1, 24); fall(b); tick();
  check("the helper falls too, but the Aegis is still up", a.knocked && b.knocked);
  wait(REVIVE.SECONDS + 0.1); b.x = a.x; say(0, 24);
  check("so they can help each other", !a.isDead && b.aegis > 0);
  fall(a); hits(b, 1e5); quietly(tick);
  check("nobody left to help: the run is over", a.currentMapId === "lobby" && b.currentMapId === "lobby" && !room.state.runInProgress);
}
{
  const { ps: [a, b], say, tick, wait } = start(2);
  fall(a); tick(); wait(REVIVE.TIME_TO_HELP - 1);
  b.x = a.x; b.y = a.y; say(1, 24); wait(2);
  check("an Aegis raised in the last second still counts", a.knocked && a.aegis > 0);
  wait(REVIVE.SECONDS);
  check("and brings them back", !a.isDead && a.downUntil === 0);
  fall(a); tick(); quietly(() => wait(REVIVE.TIME_TO_HELP + 0.2));
  check("nobody came in time: dead for good", a.currentMapId === "lobby" && !a.knocked && b.currentMapId !== "lobby");
}
{
  const { ps: [a], room, tick } = start(2);
  fall(a); tick();
  room.state.players.delete("p1"); quietly(tick);
  check("the last teammate left the game: dead", a.currentMapId === "lobby");
}
{
  const { ps: [a, b], room, tick, say } = start(2);
  fall(a); tick(); b.x = a.x + 500; b.y = a.y;
  const e = new Enemy(); e.x = a.x + 60; e.y = a.y; e.aggroRadius = 400;
  check("enemies hunt the one on their feet", room.enemySystem.findNearestPlayer(e) !== a);
  b.x = a.x; say(1, 24); b.x = a.x + 500;
  check("and turn on the Aegis", room.enemySystem.findNearestPlayer(e) === a);
  quietly(() => room.initMap(room.mapId));
  check("carried to the next map: up again", !a.knocked && a.currentHealth === a.maxHealth * REVIVE.HEALTH, a.currentHealth);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
