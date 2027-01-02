/**
 * Player stats: what points, level-ups, maps and cards do to them, and how hard enemies hit at
 * high level. On the real room without a network.
 * Run from server/:  npx tsx test/stats.ts
 */
import { GameRoom } from "../src/rooms/GameRoom";
import { Player } from "../src/schema/Player";
import { Enemy } from "../src/schema/Enemy";
import { MapStat } from "../src/schema/MapStat";
import { GAME_CONFIG } from "../src/config/game";
import { PLAYER_STATS } from "../src/config/playerStats";
import { ENEMY_STATS, type EnemyTypeId } from "../src/config/enemyStats";
import { dashIceBlastDamage, pulseDamage, shockDamage, vortexExplosionDamage } from "../src/config/skillDefs";

let failed = 0;
const say = console.log;
const check = (what: string, ok: boolean, detail: unknown = "") => { if (!ok) failed++; say(`${ok ? "ok  " : "FAIL"} ${what} ${detail}`); };
console.log = () => {};
const near = (a: number, b: number, by = 1e-6) => Math.abs(a - b) <= by;

const player = () => { const p = new Player(); p.sessionId = "p0"; p.initBaseStats(); return p; };
const room = (map = "cinder") => {
  const r: any = new (GameRoom as any)();
  const client = { sessionId: "p0", send() {} };
  r.clients = { getById: () => client, length: 1 };
  r.broadcast = r.setMetadata = r.setSimulationInterval = () => {};
  r.onCreate({ maps: "volcano" });
  r.startMap = map;
  const p = player();
  p.currentMapId = "lobby";
  r.state.players.set("p0", p);
  r.startRun();
  return { r, p, client };
};
const bonus = (r: any, key: string, goodEffect: string, goodValue: number) => {
  const s = new MapStat();
  Object.assign(s, { goodEffect, goodValue, badEffect: "", badValue: 0, durationMaps: 9 });
  r.state.activeMapStats.set(key, s);
};

// ------------------------------------------------------------ one point each
{
  const { POINTS, POINT_CAPS } = PLAYER_STATS;
  const { r, p, client } = room();
  const spend = (stat: string, times = 1) => { for (let i = 0; i < times; i++) r.messages[6](client, { stat }); };
  const read = { health: () => p.maxHealth, attack: () => p.attack, critRate: () => p.critRate, critDamage: () => p.critDamage, defence: () => p.defence };
  for (const [stat, get] of Object.entries(read)) {
    p.skillPoints = 1;
    const before = get();
    spend(stat, 2);
    check(`a point in ${stat}`, near(get() - before, POINTS[stat as keyof typeof POINTS]) && p.skillPoints === 0, `${before} -> ${get()}`);
  }
  p.skillPoints = 1;
  const slow = p.moveSpeed;
  spend("moveSpeed", 2);
  check("a point in moveSpeed", near(p.moveSpeed - slow, p.baseMoveSpeed * POINTS.moveSpeed, 0.01) && p.skillPoints === 0, `${slow} -> ${p.moveSpeed}`);

  p.skillPoints = 200;
  spend("defence", 100);
  check("defence stops at 50%", near(p.defence, POINT_CAPS.defence) && p.capped === "defence", p.defence);
  const left = p.skillPoints;
  spend("defence", 5);
  spend("nonsense");
  spend("constructor");
  check("points above a cap are kept", p.skillPoints === left, left);
  spend("moveSpeed", 100);
  check("speed stops at 300", near(p.moveSpeed, POINT_CAPS.moveSpeed, 0.01) && p.capped === "defence moveSpeed", p.moveSpeed);

  const two = room();
  two.p.skillPoints = 90;
  two.r.messages[21](two.client, { stats: { defence: 60, attack: 2 } });
  check("the same in one go", near(two.p.defence, POINT_CAPS.defence) && two.p.attack === p.attack - POINTS.attack + 2 * POINTS.attack, `${two.p.defence}, ${two.p.skillPoints} points left`);
  const used = Math.ceil((POINT_CAPS.defence - player().defence) / POINTS.defence - 1e-6) + 2;
  check("and only used points are paid", two.p.skillPoints === 90 - used, two.p.skillPoints);
}

// ------------------------------------------------------------ map bonuses come and go without a trace
{
  const { r, p, client } = room();
  p.skillPoints = 300;
  for (let i = 0; i < 100; i++) r.messages[6](client, { stat: "defence" });
  const now = () => [p.maxHealth, p.defence, p.critRate, p.critDamage, p.damageMultiplier, p.moveSpeed, p.attack].map((n) => +n.toFixed(4)).join();
  const plain = now();
  for (const [e, v] of [["defence", 0.3], ["max_health_mult", 0.5], ["crit_rate", 0.2], ["crit_damage", 0.5], ["damage_mult", 0.4], ["move_speed_mult", 0.2]] as const) bonus(r, e, e, v);
  r.initMap("breach");
  check("map bonuses count", p.damageMultiplier > 1.39 && near(p.defence, 0.8) && p.maxHealth > 1.49 * +plain.split(",")[0], now());
  const first = now();
  r.initMap("macragge");
  check("they do not add up from map to map", now() === first);
  r.state.activeMapStats.clear();
  r.initMap("cinder");
  check("nothing is lost when they end", now() === plain, `${plain} / ${now()}`);

  bonus(r, "h", "max_health_mult", 0.5);
  r.initMap("breach");
  r.messages[6](client, { stat: "health" });
  p.addXp(p.xpToLevelUp);
  r.state.activeMapStats.clear();
  r.initMap("cinder");
  const want = +plain.split(",")[0] + PLAYER_STATS.POINTS.health + PLAYER_STATS.LEVELING.GROWTH.MAX_HEALTH;
  check("health won meanwhile stays whole", Math.abs(p.maxHealth - want) <= 2, `${p.maxHealth}, expected ${want}`);
}

// ------------------------------------------------------------ attack counts for every skill
for (const [name, f] of Object.entries({ shockDamage, pulseDamage, dashIceBlastDamage, vortexExplosionDamage }))
  check(`${name} grows with attack`, near(f(7, "player", 300) / f(7, "player", 100), 3, 0.05) && f(7, "enemy") === f(7, "enemy", 100));

// ------------------------------------------------------------ level 150 against the most defence
{
  const hero = () => {
    const p = player();
    while (p.level < 150) p.addXp(p.xpToLevelUp);
    p.defence = 0.95;
    p.currentHealth = p.maxHealth;
    p.shield = p.maxShield;
    return p;
  };
  const p = hero();
  const pool = p.maxHealth + p.maxShield;
  for (const type of Object.keys(ENEMY_STATS) as EnemyTypeId[]) {
    const e = new Enemy();
    e.init(type, 150);
    check(`${type}: crits stay below ${GAME_CONFIG.ENEMY.MAX_CRIT_RATE * 100}%`, e.critRate <= Math.max(GAME_CONFIG.ENEMY.MAX_CRIT_RATE, ENEMY_STATS[type].critRate ?? 0), `${Math.round(e.critRate * 100)}%`);
  }
  const hit = (crit: boolean) => { const h = hero(); return h.takeDamage(10000, "bolter", undefined, crit); };
  check("defence counts against crits too", near(hit(true), hit(false)) && near(hit(true), 5000, 1), hit(true));
  const big = hero();
  big.takeDamage(1e9, "bolter", undefined, true);
  check("no hit takes more than its share", !big.isDead && near((pool - big.currentHealth - big.shield) / pool, PLAYER_STATS.COMBAT.MAX_HIT, 0.01), `${Math.round(pool - big.currentHealth - big.shield)} of ${pool}`);
}

say(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
