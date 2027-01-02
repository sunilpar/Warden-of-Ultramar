/**
 * Bosses, stages, the shop, repeated elites and the map bonuses, on the real room without a network.
 * Time is simulated, so a whole fight takes a moment.
 * Run from server/:  npx tsx test/bosses.ts
 */
import { ArraySchema, Encoder } from "@colyseus/schema";
import { GameRoom } from "../src/rooms/GameRoom";
import { Player } from "../src/schema/Player";
import { CardInstance } from "../src/schema/CardInstance";
import { MapStat } from "../src/schema/MapStat";
import { MAPS, WORLD_BOSS_MAP, type GameMapId } from "../src/config/mapRegistry";
import { BOSS, BOSSES, STAGE, bossPace, type BossId } from "../src/config/bosses";
import { CHESTS } from "../src/config/chests";
import { SHOP, rerollPrice } from "../src/config/shop";
import { BAD_POOL, GOOD_POOL, PAINTED_BAD, PAINTED_GOOD, rollThreeOffers } from "../src/config/mapStats";
import { cardPrice, cardWorth } from "../src/config/gold";

let failed = 0;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; say(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
const say = console.log;
console.log = () => {};

let now = Date.now();
Date.now = () => now;
const STEP = 1000 / 60;
const tick = (room: any, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds * 1000; t += STEP) { now += STEP; room.fixedTick(STEP); each?.(); }
};

/** A running game on this map, with everything each client was sent. */
function play(map: GameMapId, size = 1, bonuses: [good: string, value: number, bad?: string, badValue?: number][] = []) {
  const room: any = new (GameRoom as any)();
  const sent: Record<string, [string, any][]> = {};
  room.clients = { getById: (id: string) => ({ sessionId: id, send: (t: string, m: any) => (sent[id] ??= []).push([t, m]) }), length: size };
  room.broadcast = () => {};
  room.setMetadata = () => {};
  room.setSimulationInterval = () => {};
  room.onCreate({ maps: "volcano" });
  bonuses.forEach(([goodEffect, goodValue, badEffect = "", badValue = 0], i) => {
    const s = new MapStat();
    Object.assign(s, { goodEffect, goodValue, badEffect, badValue, durationMaps: 2 });
    room.state.activeMapStats.set("t" + i, s);
  });
  room.startMap = map;
  const players: Player[] = [];
  for (let i = 0; i < size; i++) {
    const p = new Player();
    p.sessionId = "p" + i;
    p.initBaseStats();
    p.currentMapId = "lobby";
    room.state.players.set(p.sessionId, p);
    players.push(p);
  }
  room.startRun();
  const client = (i = 0) => room.clients.getById("p" + i);
  const stage = () => [...room.state.stages.values()] as any[];
  const boss = () => [...room.state.enemies.values()].find((e: any) => e.boss) as any;
  return { room, players, sent, client, stage, boss, p: players[0] };
}
const put = (p: any, at: { x: number; y: number }, dx = 0, dy = 0) => { p.x = at.x + dx; p.y = at.y + dy; };
const exitOf = (map: GameMapId) => { const e = MAPS[map].data.exitPoint; return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; };

// ------------------------------------------------------------ every map boss, from stage to chest
for (const map of ["cinder", "breach", "macragge"] as GameMapId[]) {
  const g = play(map);
  const [s] = g.stage();
  const id = s.boss as BossId;
  const def = BOSSES[id];
  let open = true;
  for (let r = 20; r <= s.radius + 20; r += 20) for (let a = 0; a < 6.28; a += 0.2) if (g.room.mapSystem.isSolidAt(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r)) open = false;
  check(`${id}: open ground all over the stage`, open);
  check(`${id}: the exit is shut`, !g.room.state.exitUnlocked && !g.room.state.stages.get("stage_0").extra);
  put(g.p, s, 60);
  tick(g.room, STAGE.SECONDS / 2);
  if (s.summon) {
    check(`${id}: standing on the altar does nothing`, s.progress === 0 && s.status === "idle");
    g.room.messages[29](g.client(), {});
    check(`${id}: calling him does`, s.status === "calling");
  } else {
    check(`${id}: half woken`, Math.abs(s.progress - 0.5) < 0.03, s.progress.toFixed(2));
    put(g.p, s, s.radius + 60);
    tick(g.room, 1);
    check(`${id}: sleeps on when left alone`, s.progress < 0.3, s.progress.toFixed(2));
    put(g.p, s, 60);
  }
  tick(g.room, STAGE.SECONDS + 0.2);
  const e = g.boss();
  check(`${id}: risen, and safe while it rises`, e?.boss.move === "enter" && s.status === "fight" && e.takeDamage(1000) === 0);
  tick(g.room, BOSS.ENTER_MS / 1000 + 0.1);
  g.p.maxHealth = g.p.currentHealth = 1e6; // outlives several blows in one tick

  // Each phase: survive it, see every move, then take a hit far too large
  const n = def.phases.length;
  const early: string[] = [];
  const swung: string[] = [];
  let shortest = Infinity;
  for (let phase = 1; phase <= n; phase++) {
    const seen = new Set<string>();
    let hurt = 0;
    let seq = e.boss.seq;
    let began = now;
    let flying = 0;
    let t = 0;
    let held = 0;
    tick(g.room, 200, () => {
      t += STEP;
      // Near, then far, then near
      const d = 50 + 150 * (1 + Math.sin(t / 2500));
      const a = t / 4000;
      const to = { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
      if (!g.room.mapSystem.isSolidAt(to.x, to.y)) put(g.p, to);
      if (e.boss.seq !== seq) { seq = e.boss.seq; began = now; if (e.boss.move) { seen.add(e.boss.move); shortest = Math.min(shortest, e.boss.windup); } }
      // After the aiming part the direction never changes again
      if (now - began <= e.boss.windup * BOSS.AIM_SHARE + STEP) held = e.boss.angle;
      else if (e.boss.move && e.boss.angle !== held) swung.push(e.boss.move);
      const pool = g.p.currentHealth + g.p.shield;
      const full = g.p.maxHealth + g.p.maxShield;
      if (pool < full) {
        hurt += full - pool;
        if (["shock", "pulse", "sword"].includes(e.boss.move) && flying === 0 && g.room.state.servos.size === 0 && now - began < e.boss.windup - STEP * 2) early.push(e.boss.move);
      }
      flying = g.room.state.projectiles.size; // one that hits now is gone afterwards
      g.p.currentHealth = g.p.maxHealth;
      g.p.shield = g.p.maxShield;
      g.p.bleedUntil = 0;
    });
    const want = def.phases[phase - 1].moves.map((m) => m.skill);
    check(`${id}: phase ${phase} uses ${want.join(", ")}`, e.boss.phase === phase && want.every((w) => seen.has(w)), [...seen].join());
    check(`${id}: phase ${phase} hurts`, hurt > 500, `${Math.round(hurt / 200)} a second standing still`);
    e.invincibleUntil = 0;
    e.shield = 0;
    e.takeDamage(1e7, "slam", "p0");
    if (phase === n) break;
    check(`${id}: one blow ends only phase ${phase}`, Math.abs(e.currentHealth / e.maxHealth - (1 - phase / n)) < 0.001, (e.currentHealth / e.maxHealth).toFixed(2));
    tick(g.room, 0.1);
    check(`${id}: changes, still as phase ${phase}`, e.boss.move === "phase" && e.boss.phase === phase && e.takeDamage(1000) === 0);
    tick(g.room, BOSS.PHASE_MS / 1000 + 0.1);
    check(`${id}: now phase ${phase + 1}`, e.boss.phase === phase + 1);
  }
  check(`${id}: no blow before its warning ends`, early.length === 0, early.join());
  check(`${id}: nobody is followed once the direction is fixed`, swung.length === 0, swung.join());
  check(`${id}: every blow announced in good time`, shortest >= 850, `${shortest} ms at least`);
  check(`${id}: dead`, e.isDead);
  const chests = g.room.state.chests.size;
  put(g.p, e, 400);
  tick(g.room, 0.1);
  check(`${id}: gone, stage done, exit open`, !g.boss() && s.status === "done" && g.room.state.exitUnlocked);
  const chest = [...g.room.state.chests.entries()].find(([k]) => (k as string).startsWith("chest_boss"))?.[1] as any;
  check(`${id}: left a chest`, g.room.state.chests.size === chests + 1 && ["legendary", "unique"].includes(chest?.rarity) && chest.boss, chest?.rarity);
  put(g.p, chest);
  tick(g.room, 1);
  check(`${id}: chest shut while it falls`, !chest.opened);
  const cards = g.room.state.groundCards.size;
  tick(g.room, 2);
  check(`${id}: then it opens`, chest.opened && g.room.state.groundCards.size === cards + CHESTS.BOSS_CARDS, g.room.state.groundCards.size - cards);

  // ---------------------------------------------------------- the way out
  put(g.p, MAPS[map].data.spawnPoint); // the chest may have fallen right at the exit
  tick(g.room, 0.1);
  g.sent.p0 = [];
  put(g.p, exitOf(map));
  tick(g.room, SHOP.EXIT_MS / 1000 - 0.2);
  const got = () => (g.sent.p0 ?? []).map(([t]) => t);
  check(`${map}: no window yet`, !got().includes("mapStatOffer"));
  tick(g.room, 0.4);
  check(`${map}: offers and shop`, got().includes("mapStatOffer") && got().includes("shop"));
  g.room.messages[20](g.client(), { index: -1 });
  check(`${map}: on to ${MAPS[map].next}`, g.room.state.mapId === MAPS[map].next && !g.boss());
}
check("the loop is cinder, breach, macragge", MAPS.cinder.next === "breach" && MAPS.breach.next === "macragge" && MAPS.macragge.next === "cinder");

// ------------------------------------------------------------ party and levels
{
  const health = (size: number, bonus: any[] = []) => {
    const g = play("cinder", size, bonus);
    put(g.p, g.stage()[0]);
    tick(g.room, STAGE.SECONDS + 0.2);
    return g.boss();
  };
  const [one, four, tall] = [health(1), health(4), health(1, [["xp_mult", 0.1, "elite_health", 0.5]])];
  check("four players: a tougher boss", Math.abs(four.maxHealth / one.maxHealth - 1.9) < 0.01, `${one.maxHealth} -> ${four.maxHealth}`);
  check("bonus: bosses with more health", Math.abs(tall.maxHealth / one.maxHealth - 1.5) < 0.01);
  check("early bosses slow, later ones faster", bossPace(1) === BOSS.PACE.START && bossPace(BOSS.PACE.FROM) === BOSS.PACE.START && bossPace(22) < BOSS.PACE.START && Math.abs(bossPace(99) - BOSS.PACE.FASTEST) < 1e-9);
  const late = (cleared: number) => {
    const g = play("cinder");
    g.room.state.mapsCleared = cleared;
    put(g.p, g.stage()[0]);
    tick(g.room, STAGE.SECONDS + 0.2 + BOSS.ENTER_MS / 1000);
    const e = g.boss();
    put(e, g.stage()[0]);
    put(g.p, e, -700);
    e.boss.move = "";
    const x = e.x;
    let most = 0, last = x;
    tick(g.room, 1, () => { most = Math.max(most, Math.abs(e.x - last)); last = e.x; });
    const before = g.room.state.groundCards.size;
    e.invincibleUntil = 0;
    while (!e.isDead) { e.invincibleUntil = 0; e.shield = 0; e.takeDamage(1e8, "slam", "p0"); tick(g.room, 3); }
    const chest = [...g.room.state.chests.entries()].find(([k]) => (k as string).startsWith("chest_boss"))![1] as any;
    put(g.p, chest);
    tick(g.room, 4);
    return { most, cards: g.room.state.groundCards.size - before };
  };
  const [early, deep] = [late(0), late(9)];
  check("later in the run: bosses walk faster", Math.abs(deep.most / early.most - (1 + 4 * BOSS.SPEED_PER_TIER)) < 0.02, `${(early.most * 60).toFixed(0)} -> ${(deep.most * 60).toFixed(0)} a second`);
  check("and leave more", deep.cards === early.cards + 2, `${early.cards} -> ${deep.cards}`);
  check("the world boss has twice the stage", play("macragge").stage()[0].radius === 2 * STAGE.RADIUS);
  check("level", one.level === 1 + BOSS.LEVEL_BONUS, one.level);
}

// ------------------------------------------------------------ shop
{
  const g = play("cinder");
  const last = () => g.sent.p0.filter(([t]) => t === "shop").at(-1)![1];
  const card = new CardInstance();
  Object.assign(card, { skill: "slam", level: 3, rarity: "legendary", modIds: new ArraySchema<string>("inc_aoe"), modValues: new ArraySchema<number>(0.1) });
  g.p.setInventoryCard(0, card);
  g.room.messages[25](g.client(), { inv: 0 });
  check("shop: shut away from the exit", g.p.hasInventoryCard(0));
  g.room.state.exitUnlocked = true;
  put(g.p, exitOf("cinder"));
  tick(g.room, SHOP.EXIT_MS / 1000 + 0.1);
  const v = last();
  check("shop: shelf", v.offers.length === SHOP.OFFERS[0] && ["legendary", "unique"].includes(v.offers[0].rarity) && v.offers.every((o: any) => o.price > 0 && !o.sold && o.rarity !== "common" && o.rarity !== "uncommon"), v.offers.map((o: any) => `${o.rarity} ${o.skill} ${o.level}: ${o.price}`).join(", "));
  check("shop: worth of the bag", v.worth[0] === cardWorth(card) && v.worth[1] === 0 && cardWorth(card) < cardPrice(card), v.worth[0]);
  g.room.messages[26](g.client(), { index: 0 });
  check("shop: nothing without gold", !last().offers[0].sold);
  g.room.messages[25](g.client(), { inv: 0 });
  check("shop: sold", g.p.gold === cardWorth(card) && !g.p.hasInventoryCard(0), g.p.gold);
  for (const bad of [-1, 99, 0.5, "x", null, undefined]) { g.room.messages[25](g.client(), { inv: bad }); g.room.messages[26](g.client(), { index: bad }); }
  check("shop: nonsense changes nothing", g.p.gold === cardWorth(card));
  for (const i of [3, 4, 5]) { const c = new CardInstance(); Object.assign(c, { skill: "claw", level: i, rarity: "rare" }); g.p.setInventoryCard(i, c); }
  const both = cardWorth(g.p.inventoryCard(3)!) + cardWorth(g.p.inventoryCard(5)!);
  g.room.messages[25](g.client(), { inv: [3, 5, 5, 99, -1, "x", null] });
  check("shop: several at once, each paid once", g.p.gold === cardWorth(card) + both && !g.p.hasInventoryCard(3) && g.p.hasInventoryCard(4) && !g.p.hasInventoryCard(5), both);
  g.p.clearInventoryCard(4);
  g.p.gold = 1e5;
  g.room.messages[26](g.client(), { index: 1 });
  check("shop: bought", last().offers[1].sold && g.p.inventoryCard(0)?.skill === v.offers[1].skill && g.p.gold === 1e5 - v.offers[1].price);
  g.room.messages[26](g.client(), { index: 1 });
  check("shop: only once", g.p.gold === 1e5 - v.offers[1].price);
  for (let i = 0; i < g.p.inventorySlots.length; i++) { const c = new CardInstance(); c.skill = "claw"; g.p.setInventoryCard(i, c); }
  g.room.messages[26](g.client(), { index: 2 });
  check("shop: not into a full bag", !last().offers[2].sold);
  const paid: number[] = [];
  for (let i = 0; i < 4; i++) { const before = g.p.gold; g.room.messages[27](g.client(), {}); paid.push(before - g.p.gold); }
  check("shop: new cards, twice the price each time", paid.every((n, i) => n === SHOP.REROLL * 2 ** i) && !last().offers[1].sold && last().reroll === rerollPrice(4, 1), paid.join());
  g.p.gold = last().reroll - 1;
  const shelf = JSON.stringify(last().offers);
  g.room.messages[27](g.client(), {});
  check("shop: no new cards without the gold", JSON.stringify(last().offers) === shelf && g.p.gold === last().reroll - 1);
  put(g.p, g.stage()[0], 300);
  tick(g.room, 0.1);
  put(g.p, exitOf("cinder"));
  tick(g.room, SHOP.EXIT_MS / 1000 + 0.1);
  check("shop: stepping off changes nothing", last().reroll === rerollPrice(4, 1) && JSON.stringify(last().offers) === shelf);
  g.p.gold = 1e4;
  const { level } = g.p;
  const { gold, xp } = last().trade.gold === 1e4 ? last().trade : (g.room.messages[25](g.client(), { inv: -1 }), last().trade);
  g.room.messages[28](g.client(), {});
  check("shop: gold for one level, no more", g.p.level === level + 1 && g.p.gold === 1e4 - gold && gold < 1000, `${gold} gold for ${xp} XP`);
  g.p.gold = 10;
  g.room.messages[28](g.client(), {});
  check("shop: or as far as it goes", g.p.gold === 0 && g.p.currentXp > 0, g.p.currentXp);
  g.room.messages[28](g.client(), {});
  g.p.gold = 77;
  g.room.messages[20](g.client(), { index: -1 });
  check("gold goes along to the next map", g.room.mapId === "breach" && g.p.gold === 77, g.room.mapId);
  g.room.state.mapsCleared = 99;
  check("shop: more and better cards later in the run", g.room.shopStock().length === SHOP.OFFERS.at(-1) && g.room.shopStock().every((c: any) => ["epic", "legendary", "unique"].includes(c.rarity)));
}

// ------------------------------------------------------------ elites again and again
{
  const g = play("cinder");
  const need = g.room.state.eliteKillsNeeded;
  const kill = () => { const e: any = g.room.state.enemies.get(g.room.enemySystem.spawn("orck", 900, 1500, 1)); e.currentHealth = 0; g.room.cleanupDeadEnemies(); };
  for (let round = 1; round <= 2; round++) {
    for (let i = g.room.state.eliteKills; i < need; i++) kill();
    const elite = [...g.room.state.enemies.values()].find((e: any) => e.isElite) as any;
    check(`elite ${round} after ${need} kills`, !!elite && g.room.state.eliteAlive);
    kill();
    elite.currentHealth = 0;
    g.room.cleanupDeadEnemies();
    check(`elite ${round} dead: ${round < 2 ? "one more to go" : "exit open"}`, g.room.state.elitesKilled === round && g.room.state.eliteKills === 1 && !g.room.state.eliteAlive && g.room.state.exitUnlocked === (round === 2));
  }
  const fast = play("cinder", 1, [["elite_rate", 0.5]]);
  check("bonus: fewer kills for an elite", fast.room.state.eliteKillsNeeded === Math.ceil((need * 2) / 4) || fast.room.state.eliteKillsNeeded < need * 0.6, `${need} -> ${fast.room.state.eliteKillsNeeded}`);
}

// ------------------------------------------------------------ map bonuses
{
  const g = play("macragge", 1, [["chest_count", 2, "enemy_count", 0.5], ["boss_count", 2, "enemy_regen", 0.02], ["kill_heal", 0.1, "enemy_shield", 0.3], ["xp_mult", 0.5]]);
  const zones = MAPS.macragge.data.enemySpawnZones;
  const at = (i: number) => g.room.chestSystem.guardsOf(i);
  check("bonus: more chests", g.room.state.chests.size === CHESTS.COUNT + 2, g.room.state.chests.size);
  check("chests where the map wants them", zones.every((z, i) => (!z.chest || at(i)) && !(z.plain && at(i))));
  check("bonus: more bosses", g.stage().filter((s) => s.extra).length === 2, g.stage().map((s) => `${s.boss} ${Math.round(s.x)},${Math.round(s.y)}`).join(" | "));
  g.room.viewports.set("p0", { x: 0, y: 0, w: MAPS.macragge.data.widthPx, h: MAPS.macragge.data.heightPx });
  now += 6000;
  let total = 0;
  for (let n = 0; n < 60 && g.room.spawnedZones.size < zones.length; n++) { g.room.checkSpawnZones(); total += g.room.state.enemies.size; if (n < 59) g.room.state.enemies.clear(); }
  const plain = (zones.length - 5) * 2 + 5 * CHESTS.GUARDS;
  check("bonus: half as many enemies again", Math.abs(total / plain - 1.5) < 0.15, `${plain} -> ${total}`);
  check("chests show their best card", [...g.room.state.chests.values()].every((c: any) => ["rare", "epic", "legendary", "unique"].includes(c.rarity)));
  const e: any = g.room.state.enemies.get(g.room.enemySystem.spawn("chaos", 900, 2400, 1));
  const bare = e.maxShield;
  g.room.prepareEnemy(e);
  check("bonus: extra shield", e.maxShield === bare + Math.round(e.maxHealth * 0.3) && e.shield === e.maxShield);
  e.currentHealth = 100;
  for (let i = 0; i < 60; i++) { now += STEP; g.room.enemySystem.update(1 / 60); }
  check("bonus: they heal", Math.abs(e.currentHealth - 100 - e.maxHealth * 0.02) < 1, e.currentHealth.toFixed(1));
  g.p.currentHealth = 500;
  const [xp, reward] = [g.p.currentXp, e.xpReward];
  e.damageTrackers.set("p0", 1);
  g.room.awardKillXp(e);
  check("bonus: a kill heals and gives more XP", g.p.currentHealth === 600 && g.p.currentXp === xp + Math.round(reward * 1.5));

  for (const map of ["cinder", "breach"] as GameMapId[]) {
    const w = play(map);
    w.room.currentMapStatOffers.set("p0", [{ defId: "", goodName: "", badName: "", goodEffect: "world_boss", badEffect: "", goodValue: 1, badValue: 0, durationMaps: 1 }]);
    w.room.pickMapStatAndTransition({ sessionId: "p0" }, 0);
    check(`bonus: from ${map} to the world boss's own domain`, w.room.state.mapId === WORLD_BOSS_MAP && w.stage()[0].boss === "bloodsworn", w.room.state.mapId);
  }
  {
    const { room: r } = play("cinder", 1, [["boss_count", 2]]);
    const s: any = [...r.state.stages.values()].find((t: any) => t.extra);
    const p: any = r.state.players.get("p0");
    put(p, s);
    tick(r, STAGE.SECONDS + 0.2 + BOSS.ENTER_MS / 1000);
    const e: any = [...r.state.enemies.values()].find((b: any) => b.boss);
    while (!e.isDead) { e.invincibleUntil = 0; e.shield = 0; e.takeDamage(1e8, "slam", "p0"); tick(r, 3); }
    tick(r, 0.1);
    check("any boss opens the exit", r.state.exitUnlocked);
  }
  check("never two altars", play("macragge", 1, [["world_boss", 1]]).stage().length === 1);

  const effects = (painted: boolean) => new Set(Array.from({ length: 2000 }, () => rollThreeOffers(3, painted)).flat().flatMap((o) => [o.good.effect, o.bad.effect]));
  check("no altar offered where one stands", !Array.from({ length: 2000 }, () => rollThreeOffers(3, true, "world_boss")).flat().some((o) => o.good.effect === "world_boss"));
  const fresh = [...PAINTED_GOOD, ...PAINTED_BAD].map((d) => d.effect);
  check("painted maps offer them all", fresh.every((f) => effects(true).has(f)));
  check("the old maps none", fresh.every((f) => !effects(false).has(f)) && effects(false).size === new Set([...GOOD_POOL, ...BAD_POOL].map((d) => d.effect)).size);
}

// ------------------------------------------------------------ what goes over the wire
{
  const g = play("macragge");
  put(g.p, g.stage()[0]);
  g.room.messages[29](g.client(), {});
  tick(g.room, STAGE.SECONDS + 0.2);
  const bytes = new Encoder(g.room.state).encodeAll().length;
  check("the state can be sent", bytes > 0 && !!g.boss(), `${bytes} bytes`);
}

say(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
