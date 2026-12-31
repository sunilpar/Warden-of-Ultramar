/**
 * Known gameplay bugs, each reproduced against the real systems.
 * Run from server/:  npx tsx test/known_issues.ts
 *
 * A line reads BUG while the problem exists and ok once it is fixed. Details
 * and suggested fixes are in docs/MECHANICS.md under the same numbers.
 * Exits 0 either way: this is a to-do list, not a gate.
 */
import { RoomState } from "../src/schema/RoomState";
import { Player } from "../src/schema/Player";
import { Enemy } from "../src/schema/Enemy";
import { LootSystem } from "../src/systems/LootSystem";
import { SlamSystem } from "../src/systems/SlamSystem";
import { EnemySystem } from "../src/systems/EnemySystem";
import { ClawSystem } from "../src/systems/ClawSystem";
import { PulseSystem } from "../src/systems/PulseSystem";
import { MapSystem } from "../src/systems/MapSystem";
import { MAPS } from "../src/config/mapRegistry";
import { applyActiveMapStatsToEnemy } from "../src/config/mapStats";

let open = 0;
function report(id: number, title: string, fixed: boolean, detail: string): void {
  if (!fixed) open++;
  console.log(`${fixed ? "ok " : "BUG"} ${id}. ${title} (${detail})`);
}

const map = new MapSystem(MAPS.map1.data);
const state = new RoomState();
const enemies = new EnemySystem(state, map);
enemies.setClawSystem(new ClawSystem(state));

const player = new Player();
player.initBaseStats();
player.x = 100;
player.y = 100;
player.currentMapId = "map1";
state.players.set("p", player);

const tyranid = state.enemies.get(enemies.spawn("tyranid", 120, 100, 1))!;
const pool = () => player.currentHealth + player.shield;
const before = pool();
(enemies as any).useSkill(tyranid, "claw", player);
report(1, "Enemies without a matching card deal no damage", before > pool(), `claw dealt ${before - pool()}`);

const loot = new LootSystem(state);
const lowLevel = new Enemy();
lowLevel.init("tyranid", 1);
const rolls = 20000;
const seen: Record<string, number> = {};
for (let i = 0; i < rolls; i++) {
  const { rarity } = loot.rollEnemyCardForced(lowLevel)!;
  seen[rarity] = (seen[rarity] ?? 0) + 1;
}
const legendary = (100 * (seen.legendary ?? 0)) / rolls;
report(2, "A 'common' roll produces a legendary card", (seen.common ?? 0) > 0,
  `${legendary.toFixed(0)}% legendary, ${seen.common ?? 0} common in ${rolls}`);

const caster = new Enemy();
caster.init("caster", 10);
let heals = 0;
let wrong = 0;
for (let i = 0; i < rolls; i++) {
  const card = loot.rollEnemyCardForced(caster)!;
  if (card.skill !== "heal") continue;
  heals++;
  if (card.modIds.some((id) => /crit|atk/.test(id))) wrong++;
}
report(3, "Mod categories are ignored when rolling cards", wrong === 0,
  `${((100 * wrong) / heals).toFixed(0)}% of heal cards carry damage or crit mods`);

const pulse = (attack: number, multiplier: number): number => {
  const room = new RoomState();
  const target = new Enemy();
  target.init("orck", 20);
  room.enemies.set("t", target);
  const caster = new Player();
  caster.initBaseStats();
  caster.attack = attack;
  caster.damageMultiplier = multiplier;
  new PulseSystem(room).castPlayerPulse(caster, "p", 1, 0, 1.5);
  return target.lastHitDamage;
};
report(4, "Attack and damage bonuses do nothing for pulse", pulse(1000, 2) > pulse(100, 1),
  `${pulse(100, 1)} vs ${pulse(1000, 2)} with 10x attack and 2x damage`);

new SlamSystem(state, map).castSlam("p", "player", 0, 0, 0, 1, 100, 1, 0, 1.5, 2);
const width = [...state.slams.values()][0].halfWidth;
report(5, "Area mods do nothing for slam", width > 40, `half-width ${width} at 2x area, base 40`);

player.currentMapId = "lobby";
report(6, "Map enemies hunt players who are in the lobby",
  (enemies as any).findNearestPlayer(tyranid) === null, "target search ignores currentMapId");

const mage = state.enemies.get(enemies.spawn("caster", 4000, 2000, 1))!;
mage.speedMultiplier = 1.3;
enemies.update(1 / 60);
report(7, "Casters lose their map speed bonus", mage.speedMultiplier >= 1.3, `1.3 became ${mage.speedMultiplier}`);

applyActiveMapStatsToEnemy(tyranid, [
  { goodEffect: "damage_mult", badEffect: "cooldown_reduction", badValue: 0.3 } as any,
]);
tyranid.startCooldown("claw");
const cooldown = tyranid.skillCooldownsRemaining.get("claw")!;
report(8, "The enemy cooldown map stat does nothing", cooldown < 1.5, `claw still ${cooldown}s with 30% reduction`);

console.log(`\n${open} open`);
process.exit(0);
