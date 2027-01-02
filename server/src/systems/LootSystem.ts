/**
 * Loot System
 * ===========
 * Card loot lifecycle:
 *   1. rollEnemyCard()  - enemy spawn: 50% chance of a card of a skill it has.
 *   2. dropOnDeath()    - enemy death: uncommon+ cards drop to the ground.
 * Chests, elites, bosses and the shop call roll() themselves (ChestSystem).
 */

import { ArraySchema } from "@colyseus/schema";
import { RoomState } from "../schema/RoomState";
import { GroundCard } from "../schema/GroundCard";
import { CardInstance } from "../schema/CardInstance";
import { Enemy } from "../schema/Enemy";
import { CARD_DROP, DROP_RATE, RARITY_ORDER, STATS_BY_RARITY, UNIQUE_POOL, type Rarity } from "../config/loot";
import { favourOf, pickStats, rollShare, type LootSource } from "../config/desirable";
import { type SkillId } from "../config/skillDefs";
import { MOD_TIER_RANGES, tierForLevel } from "../config/lootTiers";

export interface Roll {
  /** One of these skills. */
  skills: readonly SkillId[];
  cardLevel: (skill: SkillId) => number;
  /** Decides the chance of each rarity, and the tier of the stats unless that is given. */
  level: number;
  tier?: number;
  /** Where it comes from: how much the order in desirable.ts counts. */
  source: LootSource;
  /** Not worse than this. */
  least?: Rarity;
}

export class LootSystem {
  constructor(private state: RoomState) {}

  /**
   * Room-supplied loot context. The room passes the highest player's
   * `dropRate` stat (0 by default) plus a per-rarity additive bias map
   * (for future "increased X rarity drop rate" mods).
   */
  setLootContext(ctx: {
    dropRate?: number;
    rarityBias?: Partial<Record<Rarity, number>>;
  }) {
    this.ctx = {
      dropRate: Math.max(
        0,
        Math.min(DROP_RATE.MAX, ctx.dropRate ?? DROP_RATE.DEFAULT),
      ),
      rarityBias: ctx.rarityBias ?? {},
    };
  }

  private ctx: {
    dropRate: number;
    rarityBias: Partial<Record<Rarity, number>>;
  } = { dropRate: DROP_RATE.DEFAULT, rarityBias: {} };

  // ============================================================
  // ROLLING
  // ============================================================

  /** Spawn: null when the enemy gets no card. It drops what it casts. */
  rollEnemyCard(enemy: Enemy): CardInstance | null {
    if (Math.random() > Math.min(1, CARD_DROP.SPAWN_WITH_CARD * (1 + this.ctx.dropRate))) return null;
    return this.rollEnemyCardForced(enemy);
  }
  /** Always a card, from the same table. */
  rollEnemyCardForced(enemy: Enemy): CardInstance | null {
    return this.roll({
      skills: enemy.skillPool.filter((s) => s !== "shield"),
      cardLevel: (s) => enemy.skillLevels.get(s) ?? 1,
      level: enemy.level,
      source: "enemy",
    });
  }

  roll(o: Roll): CardInstance | null {
    if (!o.skills.length) return null;
    const any = (list: readonly SkillId[]) => list[Math.floor(Math.random() * list.length)];
    let skill = any(o.skills);
    let rarity = this.rollRarity(o.level, o.least);
    if (rarity === "unique") {
      // Only some skills can have a unique effect. With none of them: the next best
      const fit = o.skills.filter((s) => UNIQUE_POOL.some((u) => u.appliesTo.includes(s)));
      if (!fit.length) rarity = o.least === "legendary" || o.least === "unique" ? "legendary" : "epic";
      else if (!fit.includes(skill)) skill = any(fit);
    }
    const card = new CardInstance();
    card.skill = skill;
    card.level = o.cardLevel(skill);
    card.rarity = rarity;
    const tier = o.tier ?? tierForLevel(o.level);
    const favour = favourOf(o.source, tier);
    const ids: string[] = rarity === "unique" ? [UNIQUE_POOL.find((u) => u.appliesTo.includes(skill))!.id] : pickStats(skill, card.level, STATS_BY_RARITY[rarity], favour);
    // Better sources roll every stat twice and keep the better one
    const tries = o.source === "enemy" ? 1 : 2;
    card.modIds = new ArraySchema<string>(...ids);
    card.modValues = new ArraySchema<number>(...ids.map((id) => {
      const range = MOD_TIER_RANGES[id]?.[tier];
      if (!range) return 1; // a unique effect has no number
      const v = range.min + rollShare(skill, id, favour, tries) * (range.max - range.min);
      return id === "inc_defence" ? v : v * CARD_DROP.STAT_BONUS[rarity];
    }));
    this.assignRollMode(card);
    return card;
  }

  /**
   * Rarity roll pipeline.
   *
   * finalWeight(r) = base + RARITY_PER_LEVEL[r] * max(0, level-1)
   *                + ctx.rarityBias[r]
   * Floored at 0 so a strong bias on one bucket cannot make negatives on
   * another (rare with no bias against still gets the level/global bonus).
   */
  private rollRarity(level: number, least: Rarity = "common"): Rarity {
    const w = CARD_DROP.RARITY_WEIGHTS;
    const above = Math.max(0, level - 1);
    const order: Rarity[] = [
      "unique",
      "legendary",
      "epic",
      "rare",
      "uncommon",
      "common",
    ];
    const weights: Record<Rarity, number> = {
      unique: 0,
      legendary: 0,
      epic: 0,
      rare: 0,
      uncommon: 0,
      common: 0,
    };
    let total = 0;
    for (const k of order) {
      const v =
        w[k] + CARD_DROP.RARITY_PER_LEVEL[k] * above + (this.ctx.rarityBias[k] ?? 0);
      weights[k] = RARITY_ORDER.indexOf(k) < RARITY_ORDER.indexOf(least) ? 0 : Math.max(0, v);
      total += weights[k];
    }
    if (total <= 0) return least;
    let r = Math.random() * total;
    for (const k of order) {
      r -= weights[k];
      if (r <= 0 && weights[k] > 0) return k;
    }
    return least;
  }

  /**
   * Assign a roll mode (advantage / disadvantage / normal) to a freshly
   * built card. For now the mode is randomly assigned — see CARD_DROP
   * docs. Future work: drive this from card mods / map affixes.
   */
  private assignRollMode(card: CardInstance): void {
    const pick = Math.random();
    if (pick < 0.1) card.rollsWith = "advantage";
    else if (pick < 0.2) card.rollsWith = "disadvantage";
    else card.rollsWith = "normal";
  }

  // ============================================================
  // DROPS
  // ============================================================

  /**
   * Enemy death: drop the enemy's card to the ground (uncommon+ only).
   * Returns the created GroundCard id or null.
   */
  dropOnDeath(enemy: Enemy, nextId: () => string): string | null {
    const card = enemy.card;
    if (!card) return null;
    if (CARD_DROP.DROP_ONLY_UNCOMMON_PLUS && card.rarity === "common") {
      return null;
    }
    const gc = new GroundCard();
    gc.skill = card.skill;
    gc.level = card.level;
    gc.x = enemy.x;
    gc.y = enemy.y;
    gc.card = card;
    gc.pickupLockUntil = Date.now() + 500;
    this.state.groundCards.set(nextId(), gc);
    return gc.skill;
  }
}
