/** The tech-priest's shop on the ship out. Only on the painted maps. systems/ShopSystem.ts runs it, prices are in gold.ts. */
import type { Rarity } from "./loot";
import { goldGrowth } from "./gold";

export const SHOP = {
  /** Standing in the exit this long opens the windows: nobody leaves by accident. ms. */
  EXIT_MS: 1500,
  /** Cards for sale, per player and map, by tier of the run. */
  OFFERS: [4, 5, 6, 7, 8],
  /** The least the first card is, and the others by tier of the run. */
  FIRST: "legendary" as Rarity,
  LEAST: ["rare", "rare", "epic", "epic", "epic"] as Rarity[],
  /** The stats of its cards are this many tiers above what the map drops, up to the highest. */
  TIERS_ABOVE: 1,
  /** New cards cost this at level 1, and twice as much each further time on the same map. */
  REROLL: 20,
} as const;

/** Price of the next reroll after `done` of them, for a party whose highest level is this. */
export const rerollPrice = (done: number, level: number): number => Math.round((SHOP.REROLL * goldGrowth(level)) / 5) * 5 * 2 ** done;

/** What one player sees: the message "shop". Their gold is in the synced state. */
export interface ShopView {
  offers: { skill: string; level: number; rarity: string; modIds: string[]; modValues: number[]; rollsWith: string; price: number; sold: boolean }[];
  /** What each inventory slot would bring; 0 when it is empty. */
  worth: number[];
  /** Gold for new cards. */
  reroll: number;
  /** Changing gold into XP: what the button takes and what it gives. Never more than the next level needs. */
  trade: { gold: number; xp: number };
}
