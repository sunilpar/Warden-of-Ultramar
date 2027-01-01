/**
 * Party size, spawns and chests, on the real room without a network.
 * Run from server/:  npx tsx test/party.ts
 */
import { GameRoom } from "../src/rooms/GameRoom";
import { Player } from "../src/schema/Player";
import { MAPS } from "../src/config/mapRegistry";
import { CHESTS } from "../src/config/chests";
import { ENEMY_STATS } from "../src/config/enemyStats";
import { computeSkillDamage, pulseDamage } from "../src/config/skillDefs";
import { Enemy } from "../src/schema/Enemy";
import { RoomState } from "../src/schema/RoomState";
import { LootSystem } from "../src/systems/LootSystem";

let failed = 0;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
const quiet = console.log;

function run(size: number) {
  const room: any = new (GameRoom as any)();
  console.log = () => {};
  try { room.onCreate?.({}); } catch { /* needs a server only for its timers */ }
  for (let i = 0; i < size; i++) {
    const p = new Player();
    p.initBaseStats();
    p.currentMapId = "lobby";
    room.state.players.set("p" + i, p);
  }
  room.startRun();
  console.log = quiet;
  room.state.spawnGraceUntil = 0;
  const map = MAPS[room.mapId as keyof typeof MAPS].data;
  // Look at the whole map; kill what spawns until every zone has had its turn
  room.viewports.set("p0", { x: 0, y: 0, w: map.widthPx, h: map.heightPx });
  let total = 0;
  let most = 0;
  let health = 0;
  let tyranids = 0;
  let stuck = 0;
  for (let n = 0; n < 60 && room.spawnedZones.size < map.enemySpawnZones.length; n++) {
    room.checkSpawnZones();
    most = Math.max(most, room.state.enemies.size);
    total += room.state.enemies.size;
    room.state.enemies.forEach((e: any) => {
      if (room.mapSystem.isSolidAt(e.x, e.y)) stuck++;
      if (e.typeId === "orck") { tyranids++; health = e.maxHealth; }
    });
    room.state.enemies.clear();
  }
  return { room, map, total, most, health, stuck };
}

const [one, four] = [run(1), run(4)];
const zones = one.map.enemySpawnZones.length;
const guards = CHESTS.COUNT * CHESTS.GUARDS;
check("chests on the map", one.room.state.chests.size === CHESTS.COUNT, one.room.state.chests.size);
check("one player: two per zone, five per chest", one.total === (zones - CHESTS.COUNT) * 2 + guards, one.total);
check("four players: four times as many", four.total === one.total * 4, four.total);
check("never too many at once", four.most <= 120 + 20, four.most);
check("nobody spawns in rock", one.stuck + four.stuck === 0, one.stuck + four.stuck);
check("health grows with the party", Math.abs(four.health / one.health - 1.9) < 0.01, `${one.health} -> ${four.health}`);
check("kills for the elite grow too", four.room.state.eliteKillsNeeded === one.room.state.eliteKillsNeeded * 4, `${one.room.state.eliteKillsNeeded} -> ${four.room.state.eliteKillsNeeded}`);
check("the client knows every zone is done", one.room.state.zonesDone.length === zones);

for (const [name, { room }] of [["one", one], ["four", four]] as const) {
  const [id, chest]: any = [...room.state.chests.entries()][0];
  const p: any = room.state.players.get("p0");
  const kinds = room.chestSystem.kindsOf.get(id) as (keyof typeof ENEMY_STATS)[];
  [p.x, p.y] = [chest.x + 60, chest.y];
  const step = () => room.chestSystem.update(room.getHighestPlayerLevel(), room.runPartySize, () => room.nextGroundCardId());
  step();
  check(`${name}: stays shut from a distance`, !chest.opened);
  const before = p.currentXp;
  p.x = chest.x + 20;
  step();
  const cards: any[] = [...room.state.groundCards.values()];
  const skills = new Set(kinds.flatMap((k) => ENEMY_STATS[k].potentialSkills as string[]));
  check(`${name}: opens as a player walks over it`, chest.opened);
  check(`${name}: cards`, cards.length === (name === "one" ? 3 : 6), cards.map((c) => `${c.card.rarity} ${c.skill} ${c.level}`).join(", "));
  check(`${name}: skills of its guards`, cards.every((c) => skills.has(c.skill)), kinds.join());
  check(`${name}: nothing common, first at least rare`, cards.every((c) => c.card.rarity !== "common") && cards[0].card.rarity !== "uncommon");
  check(`${name}: XP`, chest.xp > 0 && p.currentXp - before === chest.xp, chest.xp);
  step();
  check(`${name}: only once`, room.state.groundCards.size === cards.length);
}

// An elite bursts like a chest
for (const [name, { room }, count] of [["one", one, 5], ["four", four, 8]] as const) {
  room.state.groundCards.clear();
  const elite: any = new Enemy();
  elite.init("orck", 6);
  const chest: any = [...room.state.chests.values()][0];
  Object.assign(elite, { x: chest.x, y: chest.y, isElite: true, currentHealth: 0 });
  room.state.enemies.set("boss", elite);
  console.log = () => {};
  room.cleanupDeadEnemies();
  console.log = quiet;
  const cards: any[] = [...room.state.groundCards.values()];
  check(`${name}: elite cards`, cards.length === count, cards.map((c) => `${c.card.rarity} ${c.skill} ${c.level}`).join(", "));
  check(`${name}: around the elite, first at least epic`, cards.every((c) => Math.hypot(c.x - elite.x, c.y - elite.y) < 110) && ["epic", "legendary", "unique"].includes(cards[0].card.rarity));
}

// Rare and epic are the everyday find, legendaries are not
for (const level of [1, 10, 25]) {
  const loot = new LootSystem(new RoomState());
  const seen: Record<string, number> = {};
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const e = new Enemy();
    e.init((["orck", "mechanicus", "tau", "caster"] as const)[i % 4], level);
    const { rarity } = loot.rollEnemyCardForced(e)!;
    seen[rarity] = (seen[rarity] ?? 0) + 100 / n;
  }
  const top = (seen.legendary ?? 0) + (seen.unique ?? 0);
  check(`level ${level}: legendaries scarce, rare and epic common`, top > 0.5 && top < 8 && seen.rare > 25 && seen.epic > 20, Object.entries(seen).map(([k, v]) => `${k} ${v.toFixed(1)}%`).join(", "));
}

// Players hit for a fifth less, enemies as hard as ever
check("skill damage", Math.abs(pulseDamage(1) - 240) < 1e-6 && pulseDamage(1, "enemy") === 300 && Math.abs(computeSkillDamage("slam", 100, 1, 1) - 80) < 1e-6 && computeSkillDamage("slam", 100, 1, 1, "enemy") === 100);

// Equip from the ground: the old card goes to the bag
{
  const { room } = one;
  const p: any = room.state.players.get("p0");
  const [gid, g]: any = [...room.state.groundCards.entries()][0];
  g.pickupLockUntil = 0;
  [p.x, p.y] = [g.x, g.y];
  const old = p.slotCard(0).skill;
  const bag = p.firstEmptyInventory();
  const n = room.state.groundCards.size;
  console.log = () => {};
  room.messages[11].call(room, { sessionId: "p0" }, { cardId: gid, slot: 0, stash: true });
  console.log = quiet;
  check("equip now: worn, and the old one in the bag", p.slotCard(0).skill === g.skill && p.inventorySlots[bag].skill === old && room.state.groundCards.size === n - 1);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
