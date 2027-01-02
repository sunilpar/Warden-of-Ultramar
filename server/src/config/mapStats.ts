import { MAX_TIER, tierForLevel } from "./lootTiers";

export type StatTarget = "player" | "enemy";
export type StatPolarity = "good" | "bad";

export type StatEffect =
  | "damage_mult"
  | "crit_rate"
  | "crit_damage"
  | "move_speed_mult"
  | "max_health_mult"
  | "defence"
  | "cooldown_reduction"
  | "rarity_bias"
  | "drop_rate_mult"
  // Painted maps only, see PAINTED_GOOD and PAINTED_BAD
  | "xp_mult"
  | "kill_heal"
  | "elite_rate"
  | "chest_count"
  | "boss_count"
  | "world_boss"
  | "enemy_count"
  | "enemy_regen"
  | "enemy_shield"
  | "elite_health";

export interface StatComponentDef {
  name: string;
  target: StatTarget;
  effect: StatEffect;
  tierMin: [number, number, number, number, number];
  tierMax: [number, number, number, number, number];
  /** A number of things: no fractions. */
  whole?: boolean;
  /** Only for the next map, whatever the tier. */
  once?: boolean;
}

export interface RolledMapStat {
  good: StatComponentDef;
  bad: StatComponentDef;
  goodValue: number;
  badValue: number;
  durationMaps: number;
}

export interface AppliedMapStat {
  defId: string;
  goodName: string;
  badName: string;
  goodEffect: StatEffect;
  badEffect: StatEffect;
  goodValue: number;
  badValue: number;
  durationMaps: number;
}

export const GOOD_POOL: StatComponentDef[] = [
  { name: "Furious", target: "player", effect: "damage_mult",
    tierMin: [0.01, 0.10, 0.20, 0.30, 0.40], tierMax: [0.10, 0.20, 0.30, 0.40, 0.50] },
  { name: "Precise", target: "player", effect: "crit_rate",
    tierMin: [0.01, 0.10, 0.20, 0.30, 0.40], tierMax: [0.10, 0.20, 0.30, 0.40, 0.50] },
  { name: "Focused", target: "player", effect: "crit_damage",
    tierMin: [0.10, 0.40, 0.80, 1.20, 1.60], tierMax: [0.40, 0.80, 1.20, 1.60, 2.00] },
  { name: "Fast", target: "player", effect: "move_speed_mult",
    tierMin: [0.01, 0.05, 0.10, 0.15, 0.20], tierMax: [0.05, 0.10, 0.15, 0.20, 0.25] },
  { name: "Vigorous", target: "player", effect: "max_health_mult",
    tierMin: [0.05, 0.10, 0.15, 0.20, 0.25], tierMax: [0.10, 0.15, 0.20, 0.25, 0.30] },
  { name: "Tanky", target: "player", effect: "defence",
    tierMin: [0.01, 0.03, 0.06, 0.12, 0.18], tierMax: [0.03, 0.06, 0.12, 0.18, 0.25] },
  { name: "Rejuvinated", target: "player", effect: "cooldown_reduction",
    tierMin: [0.05, 0.10, 0.15, 0.20, 0.25], tierMax: [0.10, 0.15, 0.20, 0.25, 0.30] },
  { name: "Potential Fortune", target: "player", effect: "rarity_bias",
    tierMin: [1, 5, 10, 15, 20], tierMax: [5, 10, 15, 20, 25] },
  { name: "Plunder", target: "player", effect: "drop_rate_mult",
    tierMin: [0.01, 0.03, 0.06, 0.12, 0.18], tierMax: [0.03, 0.06, 0.12, 0.18, 0.25] },
];

export const BAD_POOL: StatComponentDef[] = [
  { name: "Furious", target: "enemy", effect: "damage_mult",
    tierMin: [0.01, 0.10, 0.20, 0.30, 0.40], tierMax: [0.10, 0.20, 0.30, 0.40, 0.50] },
  { name: "Precise", target: "enemy", effect: "crit_rate",
    tierMin: [0.01, 0.10, 0.20, 0.30, 0.40], tierMax: [0.10, 0.20, 0.30, 0.40, 0.50] },
  { name: "Focused", target: "enemy", effect: "crit_damage",
    tierMin: [0.10, 0.40, 0.80, 1.20, 1.60], tierMax: [0.40, 0.80, 1.20, 1.60, 2.00] },
  { name: "Fast", target: "enemy", effect: "move_speed_mult",
    tierMin: [0.01, 0.05, 0.10, 0.15, 0.20], tierMax: [0.05, 0.10, 0.15, 0.20, 0.25] },
  { name: "Vigorous", target: "enemy", effect: "max_health_mult",
    tierMin: [0.05, 0.10, 0.15, 0.20, 0.25], tierMax: [0.10, 0.15, 0.20, 0.25, 0.30] },
  { name: "Tanky", target: "enemy", effect: "defence",
    tierMin: [0.01, 0.03, 0.06, 0.12, 0.18], tierMax: [0.03, 0.06, 0.12, 0.18, 0.25] },
  { name: "Rejuvinated", target: "enemy", effect: "cooldown_reduction",
    tierMin: [0.05, 0.10, 0.15, 0.20, 0.25], tierMax: [0.10, 0.15, 0.20, 0.25, 0.30] },
];

/** More bonuses for the painted maps. The old maps have no bosses or chests, so these are never offered there. */
export const PAINTED_GOOD: StatComponentDef[] = [
  { name: "Seasoned", target: "player", effect: "xp_mult",
    tierMin: [0.10, 0.20, 0.30, 0.40, 0.50], tierMax: [0.20, 0.30, 0.40, 0.50, 0.70] },
  { name: "Bloodthirsty", target: "player", effect: "kill_heal",
    tierMin: [0.01, 0.015, 0.02, 0.025, 0.03], tierMax: [0.015, 0.02, 0.025, 0.03, 0.04] },
  { name: "Hunting", target: "player", effect: "elite_rate",
    tierMin: [0.10, 0.15, 0.20, 0.30, 0.40], tierMax: [0.15, 0.20, 0.30, 0.40, 0.50] },
  { name: "Treasured", target: "player", effect: "chest_count", whole: true,
    tierMin: [1, 1, 1, 2, 2], tierMax: [1, 2, 2, 3, 3] },
  { name: "Challenging", target: "player", effect: "boss_count", whole: true, once: true,
    tierMin: [1, 1, 1, 1, 2], tierMax: [1, 1, 2, 2, 2] },
  { name: "Bloodsworn", target: "player", effect: "world_boss", whole: true, once: true,
    tierMin: [1, 1, 1, 1, 1], tierMax: [1, 1, 1, 1, 1] },
];

export const PAINTED_BAD: StatComponentDef[] = [
  { name: "Swarming", target: "enemy", effect: "enemy_count",
    tierMin: [0.10, 0.15, 0.20, 0.30, 0.40], tierMax: [0.15, 0.20, 0.30, 0.40, 0.50] },
  { name: "Undying", target: "enemy", effect: "enemy_regen",
    tierMin: [0.005, 0.01, 0.015, 0.02, 0.025], tierMax: [0.01, 0.015, 0.02, 0.025, 0.03] },
  { name: "Warded", target: "enemy", effect: "enemy_shield",
    tierMin: [0.10, 0.15, 0.20, 0.25, 0.30], tierMax: [0.15, 0.20, 0.25, 0.30, 0.40] },
  { name: "Towering", target: "enemy", effect: "elite_health",
    tierMin: [0.10, 0.20, 0.30, 0.40, 0.50], tierMax: [0.20, 0.30, 0.40, 0.50, 0.60] },
];

/** What the bonuses in effect change about a map itself. Shares are added up. */
export function getMapBonuses(active: AppliedMapStat[]) {
  const sum = (effect: StatEffect) =>
    active.reduce((n, s) => n + (s.goodEffect === effect ? s.goodValue : 0) + (s.badEffect === effect ? s.badValue : 0), 0);
  return {
    xp: 1 + sum("xp_mult"),
    killHeal: sum("kill_heal"),
    /** Times the kills until the next elite. */
    eliteKills: 1 - Math.min(0.75, sum("elite_rate")),
    chests: sum("chest_count"),
    bosses: sum("boss_count"),
    enemies: 1 + sum("enemy_count"),
    regen: sum("enemy_regen"),
  };
}

// Duration in maps: tier N rolls between N-1 and N maps, so tier 1
// always lasts exactly 1 map and tier 5 (the ceiling) rolls 4-5.
const DURATION_TIER_MIN: [number, number, number, number, number] = [1, 1, 2, 3, 4];
const DURATION_TIER_MAX: [number, number, number, number, number] = [1, 2, 3, 4, 5];

function clampTier(t: number): number {
  return Math.max(1, Math.min(MAX_TIER, Math.floor(t)));
}

export function rollStatTierValue(def: StatComponentDef, tier: number): number {
  const t = clampTier(tier);
  const v = def.tierMin[t - 1] + Math.random() * (def.tierMax[t - 1] - def.tierMin[t - 1]);
  return def.whole ? Math.round(v) : v;
}

export function rollDurationMaps(tier: number): number {
  const t = clampTier(tier);
  return Math.round(DURATION_TIER_MIN[t - 1] + Math.random() * (DURATION_TIER_MAX[t - 1] - DURATION_TIER_MIN[t - 1]));
}

export function rollMapStat(tier: number): RolledMapStat {
  const good = GOOD_POOL[Math.floor(Math.random() * GOOD_POOL.length)];
  const bad = BAD_POOL[Math.floor(Math.random() * BAD_POOL.length)];
  return {
    good,
    bad,
    goodValue: rollStatTierValue(good, tier),
    badValue: rollStatTierValue(bad, tier),
    durationMaps: rollDurationMaps(tier),
  };
}

/** `painted`: with the bonuses only the painted maps know. `without`: one that would do nothing. */
export function rollThreeOffers(tier: number, painted = false, without?: StatEffect): RolledMapStat[] {
  const goods = (painted ? [...GOOD_POOL, ...PAINTED_GOOD] : GOOD_POOL).filter((g) => g.effect !== without);
  const bads = painted ? [...BAD_POOL, ...PAINTED_BAD] : BAD_POOL;
  const out: RolledMapStat[] = [];
  const usedGood = new Set<number>();
  const usedBad = new Set<number>();
  while (out.length < 3) {
    const gi = Math.floor(Math.random() * goods.length);
    const bi = Math.floor(Math.random() * bads.length);
    if (usedGood.has(gi) || usedBad.has(bi)) continue;
    usedGood.add(gi);
    usedBad.add(bi);
    const good = goods[gi];
    const bad = bads[bi];
    out.push({
      good,
      bad,
      goodValue: rollStatTierValue(good, tier),
      badValue: rollStatTierValue(bad, tier),
      durationMaps: good.once ? 1 : rollDurationMaps(tier),
    });
  }
  return out;
}

export function rolledMapStatId(rs: RolledMapStat): string {
  return rs.good.name + "-but-" + rs.bad.name;
}

export function tierForMapsCleared(mapsCleared: number): number {
  return Math.max(1, Math.min(MAX_TIER, Math.floor((mapsCleared + 1) / 2)));
}

export { tierForLevel };

export function getActivePlayerMults(active: AppliedMapStat[]) {
  const out = {
    damageMult: 1, critRate: 0, critDamage: 1,
    moveSpeedMult: 1, maxHealthMult: 1,
    defence: 0, cooldownReduction: 0,
  };
  for (const s of active) {
    if (s.goodEffect === "damage_mult") out.damageMult += s.goodValue;
    else if (s.goodEffect === "crit_rate") out.critRate += s.goodValue;
    else if (s.goodEffect === "crit_damage") out.critDamage += s.goodValue;
    else if (s.goodEffect === "move_speed_mult") out.moveSpeedMult += s.goodValue;
    else if (s.goodEffect === "max_health_mult") out.maxHealthMult += s.goodValue;
    else if (s.goodEffect === "defence") out.defence += s.goodValue;
    else if (s.goodEffect === "cooldown_reduction") out.cooldownReduction += s.goodValue;
  }
  return out;
}

export function getActiveEnemyMults(active: AppliedMapStat[]) {
  const out = {
    damageMult: 1, critRate: 0, critDamage: 1,
    moveSpeedMult: 1, maxHealthMult: 1,
    defence: 0, cooldownReduction: 0,
  };
  for (const s of active) {
    if (s.badEffect === "damage_mult") out.damageMult += s.badValue;
    else if (s.badEffect === "crit_rate") out.critRate += s.badValue;
    else if (s.badEffect === "crit_damage") out.critDamage += s.badValue;
    else if (s.badEffect === "move_speed_mult") out.moveSpeedMult += s.badValue;
    else if (s.badEffect === "max_health_mult") out.maxHealthMult += s.badValue;
    else if (s.badEffect === "defence") out.defence += s.badValue;
    else if (s.badEffect === "cooldown_reduction") out.cooldownReduction += s.badValue;
  }
  return out;
}

export function getActiveDropRateMult(active: AppliedMapStat[]): number {
  let m = 0;
  for (const s of active) {
    if (s.goodEffect === "drop_rate_mult") m += s.goodValue;
  }
  return m;
}

export function getActiveRarityBias(active: AppliedMapStat[]): number {
  let b = 0;
  for (const s of active) {
    if (s.goodEffect === "rarity_bias") b += s.goodValue;
  }
  return b;
}

export function readAppliedStats(
  active: Iterable<{
    defId: string;
    goodName: string;
    badName: string;
    goodEffect: string;
    badEffect: string;
    goodValue: number;
    badValue: number;
    durationMaps: number;
  }>,
): AppliedMapStat[] {
  const out: AppliedMapStat[] = [];
  for (const s of active) {
    out.push({
      defId: s.defId,
      goodName: s.goodName,
      badName: s.badName,
      goodEffect: s.goodEffect as StatEffect,
      badEffect: s.badEffect as StatEffect,
      goodValue: s.goodValue,
      badValue: s.badValue,
      durationMaps: s.durationMaps,
    });
  }
  return out;
}


// ============================================================
// APPLY MAP STATS TO ENTITIES
// ============================================================

import type { Player } from "../schema/Player";
import type { Enemy } from "../schema/Enemy";

/**
 * Give a player the GOOD half of every active map stat, in place of what
 * earlier ones gave. Safe to call again at any time: nothing adds up twice.
 * Better rarity and drop rate belong to the loot, not to the player.
 */
export function applyActiveMapStatsToPlayer(
  player: Player,
  active: AppliedMapStat[],
): void {
  const sum = (effect: StatEffect) => active.reduce((n, s) => n + (s.goodEffect === effect ? s.goodValue : 0), 0);
  player.setMapGains({
    damage: sum("damage_mult"),
    speed: sum("move_speed_mult"),
    critRate: sum("crit_rate"),
    critDamage: sum("crit_damage"),
    defence: sum("defence"),
    health: active.reduce((n, s) => n * (s.goodEffect === "max_health_mult" ? 1 + s.goodValue : 1), 1),
  });
  player.mapCooldownReduction = sum("cooldown_reduction");
  player.recomputeShield();
}

/**
 * Apply every active map-stat's BAD component to an enemy. Mirror of
 * applyActiveMapStatsToPlayer but operating on enemy stat fields.
 */
export function applyActiveMapStatsToEnemy(
  enemy: Enemy,
  active: AppliedMapStat[],
): void {
  let hpMult = 1.0;
  let shield = 0;
  for (const s of active) {
    const e = s.badEffect;
    const v = s.badValue;
    switch (e) {
      case "damage_mult":
        enemy.damageMultiplier += v;
        break;
      case "crit_rate":
        enemy.critRate += v;
        break;
      case "crit_damage":
        enemy.critDamage += v;
        break;
      case "move_speed_mult":
        enemy.speedMultiplier += v;
        break;
      case "max_health_mult":
        hpMult *= 1 + v;
        break;
      case "defence":
        enemy.defence = Math.min(0.9, Math.max(0, enemy.defence + v));
        break;
      case "elite_health":
        if (enemy.isElite || enemy.boss) hpMult *= 1 + v;
        break;
      case "enemy_shield":
        shield += v;
        break;
      default:
        break;
    }
  }
  if (hpMult !== 1.0) {
    const newMax = Math.round(enemy.maxHealth * hpMult);
    if (newMax !== enemy.maxHealth) {
      const ratio = enemy.maxHealth > 0 ? newMax / enemy.maxHealth : 1;
      enemy.maxHealth = newMax;
      enemy.currentHealth = Math.min(
        enemy.maxHealth,
        Math.max(1, Math.round(enemy.currentHealth * ratio)),
      );
    }
  }
  if (shield > 0) {
    enemy.maxShield += Math.round(enemy.maxHealth * shield);
    enemy.shield = enemy.maxShield;
  }
  enemy.recalcDerivedStats();
}
