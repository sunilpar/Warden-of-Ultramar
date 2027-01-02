/**
 * Card Loot Configuration
 * =======================
 * Rarity tiers and drop rules. Which stats a card can have, and which are wanted most, is in
 * desirable.ts; how strong they roll is in lootTiers.ts.
 *
 * A card's rarity is its number of stats: common 0, uncommon 1, rare 2, epic 3, legendary 4.
 * A unique card has one fixed effect and nothing else.
 */

import { type SkillId } from "./skillDefs";

export type Rarity =
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary"
  | "unique";

/** Unique effects, and the skills that can have them. */
export const UNIQUE_POOL: { id: string; appliesTo: SkillId[] }[] = [{ id: "wide_sweep", appliesTo: ["pulse", "vortex"] }];

/** Stats on a card of this rarity. */
export const STATS_BY_RARITY: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, unique: 1 };
export const RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary", "unique"];

/** Rarity colors (0xRRGGBB) used by the client drop visuals. */
export const RARITY_COLORS: Record<Rarity, number> = {
  common: 0x9e9e9e,
  uncommon: 0x00c853,
  rare: 0x2979ff,
  epic: 0xaa00ff,
  legendary: 0xffd700,
  unique: 0x00e5ff,
};

/** Rarity display names (client). */
export const RARITY_NAMES: Record<Rarity, string> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
  unique: "Unique",
};

/**
 * Drop rules for card loot.
 * Values are per-enemy-spawn chances (not per-kill).
 *
 * RARITY ROLL PIPELINE (LootSystem.rollRarity)
 *   finalWeight(r) = max(0, baseWeight(r) + levelBonus + rarityBias(r) + dropRateBias(r))
 *   - baseWeight(r):   normalized base weights below (sum to 100)
 *   - levelBonus:      +2 per enemy level, applied to EVERY rarity equally
 *   - rarityBias(r):   per-rarity additive bonus from the enemy's profile
 *                      (e.g. +20 to epic for "all enemies get +20% epic")
 *   - dropRateBias(r): per-rarity additive bonus from the room's drop rate
 *                      (e.g. a +10% epic drop-rate mod adds +10 to epic)
 *   Result is then re-normalized and rolled.
 *
 * DROP RATE STAT (room-level)
 *   The room carries a `dropRate` value sourced from the highest player's
 *   "increased drop rate" stat. It multiplies the SPAWN_WITH_CARD gate
 *   (so a player with +50% drop rate sees 50% more cards spawn).
 *
 * ADVANTAGE / DISADVANTAGE (TODO — wiring reserved)
 *   CardInstance.rollsWith stores whether the card was rolled with
 *   advantage ("roll twice, take highest") or disadvantage ("roll twice,
 *   take lowest"). For now it is assigned randomly at roll time; later
 *   it will be driven by card mods / map affixes. The damage numeric
 *   on each mod will be the (highest|lowest) of two modValue rolls.
 */
export const CARD_DROP = {
  /** Chance an enemy spawns WITH a card in its skill pool. */
  SPAWN_WITH_CARD: 0.5,
  /**
   * Chance of each rarity at enemy level 1, in percent. Rare and epic are the
   * everyday find; a legendary can drop from the first enemy, but seldom does.
   */
  RARITY_WEIGHTS: {
    common: 12,
    uncommon: 25,
    rare: 36,
    epic: 24,
    legendary: 1.5,
    unique: 1.5,
  },
  /** Drop on death: only uncommon+ cards drop (common cards stay hidden). */
  DROP_ONLY_UNCOMMON_PLUS: true,
  /** Added to each weight per enemy level above 1. Never below 0. */
  RARITY_PER_LEVEL: {
    common: -1,
    uncommon: -1,
    rare: 0,
    epic: 1,
    legendary: 0.15,
    unique: 0.1,
  },
  /**
   * Rolled stats are this much stronger than the ranges in lootTiers.ts.
   * Defence is left out: it adds up over five cards.
   */
  STAT_BONUS: {
    common: 1,
    uncommon: 1.25,
    rare: 1.5,
    epic: 1.75,
    legendary: 2,
    unique: 1,
  },
} as const;

/**
 * DROP_RATE constant (room stat)
 * ===============================
 * Players carry a `dropRate` stat (added by items/skills later). The
 * room tracks the HIGHEST player's drop rate and uses it as a scalar
 * on the SPAWN_WITH_CARD gate:
 *
 *   effectiveSpawnChance = clamp(SPAWN_WITH_CARD * (1 + roomDropRate), 0, 1)
 *
 * Also exposed as a per-rarity additive bias (`dropRateBias`) so future
 * "increased X rarity drop rate" mods can add weight to one bucket
 * specifically (e.g. +10% epic chance -> +10 to epic weight).
 */
export const DROP_RATE = {
  /** Default room drop rate when no player has the stat. */
  DEFAULT: 0,
  /** Hard ceiling on the room drop rate scalar. */
  MAX: 2.0, // 200% -> SPAWN_WITH_CARD can max out at 1.0
} as const;
