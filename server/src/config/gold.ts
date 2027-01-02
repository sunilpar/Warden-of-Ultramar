/**
 * Gold: what enemies drop, what cards are worth and how the shop changes it into XP.
 * systems/GoldSystem.ts hands it out. No imports of synced state, so the client reads it too.
 */
import { PLAYER_STATS } from "./playerStats";
import { MAX_TIER, MOD_TIER_RANGES } from "./lootTiers";

export const GOLD = {
  /** An enemy of level 1, for one player. */
  ENEMY: 3,
  /** More per level of the enemy. */
  PER_LEVEL: 0.12,
  ELITE: 12,
  BOSS: 50,
  /** Each further player adds this share to the whole. */
  PER_EXTRA_PLAYER: 0.6,
  /** In a party: this part is shared by damage done, the rest by how close everyone is. */
  BY_DAMAGE: 0.7,
  /** Further away than this, being close counts for nothing, px. */
  NEAR: 900,
  /** What a whole level costs in the shop at player level 1. Grows like the gold enemies drop. */
  LEVEL_COST: 300,
  /** Price of a plain level 1 card. */
  PRICE: { common: 20, uncommon: 40, rare: 90, epic: 200, legendary: 450, unique: 500 } as Record<string, number>,
  /** Each further level of the card adds this share, and a stat at the best value of the top tier this. */
  PRICE_PER_LEVEL: 0.25,
  PRICE_PER_STAT: 0.5,
  /** What the priest pays for a card, as a share of its price. */
  SELL: 0.3,
} as const;

/** How much more gold is about at this level than at level 1. */
export const goldGrowth = (level: number): number => 1 + GOLD.PER_LEVEL * (Math.max(1, level) - 1);

interface Card { rarity: string; level: number; modIds?: Iterable<string>; modValues?: Iterable<number> }
/** Round enough to read: 7, 45, 380, 2150. */
const tidy = (v: number): number => { const step = v < 50 ? 1 : v < 200 ? 5 : v < 1000 ? 10 : 50; return Math.round(v / step) * step; };

export function cardPrice(c: Card): number {
  const values = [...(c.modValues ?? [])];
  let stats = 0;
  [...(c.modIds ?? [])].forEach((id, i) => { const best = MOD_TIER_RANGES[id]?.[MAX_TIER].max; if (best) stats += (values[i] ?? 0) / best; });
  return tidy((GOLD.PRICE[c.rarity] ?? GOLD.PRICE.common) * (1 + GOLD.PRICE_PER_LEVEL * (Math.max(1, c.level) - 1)) * (1 + GOLD.PRICE_PER_STAT * stats));
}
/** What the shop pays for it: the gold value shown on every card. */
export const cardWorth = (c: Card): number => Math.max(1, tidy(cardPrice(c) * GOLD.SELL));

/** XP for one gold at this player level. */
export const xpPerGold = (level: number): number => PLAYER_STATS.LEVELING.xpForNextLevel(level) / (GOLD.LEVEL_COST * goldGrowth(level));
