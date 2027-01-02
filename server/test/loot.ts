/**
 * What cards roll (config/desirable.ts), what enemies' health grows to, and gold: who gets how much.
 * Run from server/:  npx tsx test/loot.ts
 */
import { GameRoom } from "../src/rooms/GameRoom";
import { Player } from "../src/schema/Player";
import { Enemy } from "../src/schema/Enemy";
import { CardInstance } from "../src/schema/CardInstance";
import { BossState } from "../src/schema/BossState";
import { RoomState } from "../src/schema/RoomState";
import { LootSystem, type Roll } from "../src/systems/LootSystem";
import { GoldSystem, type GoldDrop } from "../src/systems/GoldSystem";
import { DESIRABLE, type LootSource } from "../src/config/desirable";
import { CARD_MOD_DISPLAY } from "../src/config/cardMods";
import { MOD_TIER_RANGES } from "../src/config/lootTiers";
import { CARD_DROP } from "../src/config/loot";
import { GOLD, cardPrice, cardWorth } from "../src/config/gold";
import { healCooldown, type SkillId } from "../src/config/skillDefs";

let failed = 0;
const say = console.log;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; say(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
console.log = () => {};
const loot = new LootSystem(new RoomState());
const roll = (skill: SkillId, source: LootSource, level: number, more: Partial<Roll> = {}) => loot.roll({ skills: [skill], cardLevel: () => 7, level, source, ...more })!;

// ------------------------------------------------------------ stats
const skills = Object.keys(DESIRABLE) as SkillId[];
check("every listed stat is known, and listed once", skills.every((s) => new Set(DESIRABLE[s]).size === DESIRABLE[s].length && DESIRABLE[s].every((id) => id in CARD_MOD_DISPLAY && id in MOD_TIER_RANGES)));
{
  const wrong = new Set<string>();
  let count = true;
  for (const s of skills) for (const source of ["enemy", "chest", "shop", "boss"] as const) for (let i = 0; i < 300; i++) {
    const c = roll(s, source, 1 + (i % 50));
    for (const id of c.modIds) if (c.rarity !== "unique" && !DESIRABLE[s].includes(id as any)) wrong.add(`${s} ${id}`);
    if (c.modIds.length !== { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, unique: 1 }[c.rarity] || c.modValues.length !== c.modIds.length) count = false;
  }
  check("cards only roll stats of their list", !wrong.size, [...wrong].join());
  check("as many as the rarity says", count);
  check("no area on a small heal", Array.from({ length: 500 }, () => roll("heal", "boss", 1, { cardLevel: () => 5 })).every((c) => !c.modIds.includes("inc_aoe")));
}
{
  /** How often the first stat of the list comes up, and how good it is within its range. */
  const first = (source: LootSource, level: number) => {
    let [n, all, good] = [0, 0, 0];
    const r = MOD_TIER_RANGES.inc_atk_damage[Math.min(5, Math.floor(level / 10) + 1)];
    for (let i = 0; i < 12000; i++) {
      const c = roll("bolter", source, level, { least: "uncommon" });
      c.modIds.forEach((id, k) => { all++; if (id === "inc_atk_damage") { n++; good += (c.modValues[k] / CARD_DROP.STAT_BONUS[c.rarity as "rare"] - r.min) / (r.max - r.min); } });
    }
    return [n / all, good / n];
  };
  const seen = { "enemy, tier 1": first("enemy", 1), "enemy, tier 5": first("enemy", 45), "chest, tier 1": first("chest", 1), "shop, tier 1": first("shop", 1), "boss, tier 1": first("boss", 1), "boss, tier 5": first("boss", 45) };
  const v = Object.values(seen);
  const text = Object.entries(seen).map(([k, [a, b]]) => `${k} ${(a * 100).toFixed(0)}%/${b.toFixed(2)}`).join(", ");
  check("first stat: even odds from early enemies", Math.abs(v[0][0] - 0.25) < 0.02 && Math.abs(v[0][1] - 0.5) < 0.03, text);
  check("more often and better with tier and source", v[1][0] > v[0][0] && v[3][0] > v[2][0] && v[4][0] > v[3][0] && v[5][0] > v[4][0] && v[5][1] > v[4][1] && v[4][1] > v[2][1]);
}
check("heal cools down by time at every level", Array.from({ length: 10 }, (_, i) => healCooldown(i + 1)).every((s, i, a) => s > 0 && (!i || s <= a[i - 1])), healCooldown(1));

// ------------------------------------------------------------ health
{
  const hp = (type: any, level: number) => { const e = new Enemy(); e.init(type, level); return e.maxHealth; };
  const at = [1, 10, 20, 30, 40, 60, 100];
  for (const t of ["orck", "magos"]) check(`${t}: health grows ever faster up to level 51`, hp(t, 40) / hp(t, 20) > hp(t, 20) / hp(t, 10) * 0.9 && hp(t, 40) > 100 * hp(t, 1), at.map((l) => `${l}: ${hp(t, l)}`).join(", "));
}

// ------------------------------------------------------------ gold
{
  const state = new RoomState();
  state.mapId = "cinder";
  const gold = new GoldSystem(state);
  const join = (id: string, x: number) => { const p = new Player(); p.sessionId = id; p.initBaseStats(); p.currentMapId = "cinder"; p.x = x; p.y = 0; state.players.set(id, p); return p; };
  const fall = (damage: Record<string, number>, size: number, more: object = {}) => {
    const e = new Enemy();
    e.init("orck", 20);
    Object.assign(e, { x: 0, y: 0, currentHealth: 0 }, more);
    for (const [id, n] of Object.entries(damage)) e.damageTrackers.set(id, n);
    state.players.forEach((p) => { p.gold = 0; });
    gold.drop(e, size);
    return [...state.players.values()].map((p) => p.gold);
  };
  const a = join("a", 50);
  const [alone] = fall({ a: 100 }, 1);
  check("alone: all of it", alone === Math.round(GOLD.ENEMY * (1 + 19 * GOLD.PER_LEVEL)), alone);
  check("elites and bosses drop more", fall({ a: 1 }, 1, { isElite: true })[0] > alone * 10 && fall({ a: 1 }, 1, { boss: new BossState() })[0] > alone * 40);
  join("b", 50);
  const big = { isElite: true };
  const even = fall({ a: 100, b: 100 }, 2, big);
  check("two alike: the same", even[0] === even[1] && even[0] > alone * 6, even);
  const more = fall({ a: 300, b: 100 }, 2, big);
  check("more damage, more gold", more[0] > more[1] && more[1] > 0, more);
  const helper = fall({ a: 300 }, 2, big);
  check("being there counts a little", helper[1] > 0 && helper[1] < helper[0] / 3, helper);
  state.players.get("b")!.x = 5000;
  const away = fall({ a: 300 }, 2, big);
  check("far away and no damage: nothing", away[1] === 0 && away[0] > 0, away);
  const sniper = fall({ a: 100, b: 300 }, 2, big);
  check("far away but did the work: most of it", sniper[1] > sniper[0], sniper);
  check("nobody near, nobody hit it: nobody is paid", (a.x = 5000, fall({}, 2, big)).every((n) => n === 0));
  const sent: [string, GoldDrop[]][] = [];
  gold.flush((id, d) => sent.push([id, d]));
  const before = sent.length;
  gold.flush((id, d) => sent.push([id, d]));
  check("told once, in one message each", before === 2 && sent.length === 2 && sent[0][1].every((d) => d.length === 3 && d[2] > 0));
}
{
  const card = (rarity: string, level: number, values: number[]) => Object.assign(new CardInstance(), { rarity, level, modIds: values.map(() => "inc_atk_damage"), modValues: values }) as CardInstance;
  check("better cards are worth more", cardPrice(card("epic", 3, [0.05, 0.05, 0.05])) > cardPrice(card("rare", 3, [0.05, 0.05])) && cardPrice(card("epic", 3, [0.4, 0.4, 0.4])) > cardPrice(card("epic", 3, [0.05, 0.05, 0.05])) && cardPrice(card("epic", 9, [])) > cardPrice(card("epic", 3, [])));
  check("sold for less than bought", ["common", "rare", "legendary"].every((r) => cardWorth(card(r, 1, [])) < cardPrice(card(r, 1, []))));
}

// ------------------------------------------------------------ on the real room
{
  const r: any = new (GameRoom as any)();
  const got: [string, any][] = [];
  r.clients = { getById: () => ({ send: (t: string, m: any) => got.push([t, m]) }), length: 1 };
  r.broadcast = r.setMetadata = r.setSimulationInterval = () => {};
  r.onCreate({ maps: "volcano" });
  r.startMap = "cinder";
  const p = new Player();
  p.sessionId = "p0";
  p.initBaseStats();
  p.currentMapId = "lobby";
  r.state.players.set("p0", p);
  r.startRun();
  const id = r.enemySystem.spawn("orck", p.x + 60, p.y, 1);
  const e = r.state.enemies.get(id);
  e.takeDamage(1e6, "bolter", "p0");
  r.fixedTick(1000 / 60);
  const news = got.filter(([t]) => t === "gold");
  check("a kill pays and is told", p.gold > 0 && news.length === 1 && news[0][1][0][2] === p.gold, p.gold);
  r.sendPlayerToLobby(p);
  check("gone when the run is over", p.gold === 0);
}
say(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
