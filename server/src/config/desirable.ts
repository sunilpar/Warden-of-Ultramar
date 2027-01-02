/**
 * The stats each card can have, the most desirable first. Move an entry up or down to change what
 * good loot prefers; take it out and it never rolls on that card. Every stat listed has an effect on
 * that skill (see slot... and card... in schema/Player.ts).
 *
 * The order does two things, both more the higher the "favour" of the loot is:
 *   - stats near the top are picked more often,
 *   - and they roll closer to their best value.
 * Favour grows with the tier and with where the card comes from. At 0 every stat is as likely as the next.
 */
import type { SkillId } from "./skillDefs";
import type { CardModId } from "./cardMods";

export const DESIRABLE: Record<SkillId, CardModId[]> = {
  bolter: ["inc_atk_damage", "inc_crit_rate", "inc_crit_damage", "inc_cooldown"],
  claw: ["inc_crit_rate", "inc_crit_damage", "inc_atk_damage", "inc_cooldown"],
  sword: ["inc_atk_damage", "inc_crit_damage", "inc_crit_rate", "inc_cooldown"],
  bash: ["inc_cooldown", "inc_defence", "inc_atk_damage", "inc_crit_rate", "inc_crit_damage"],
  servo: ["inc_crit_rate", "inc_atk_damage", "inc_crit_damage", "inc_cooldown"],
  shock: ["inc_atk_damage", "inc_cooldown", "inc_crit_rate", "inc_crit_damage"],
  slam: ["inc_atk_damage", "inc_aoe", "inc_crit_damage", "inc_crit_rate", "inc_cooldown"],
  pulse: ["inc_aoe", "inc_atk_damage", "inc_cooldown", "inc_crit_rate", "inc_crit_damage"],
  vortex: ["inc_aoe", "inc_cooldown", "inc_atk_damage", "inc_crit_damage", "inc_crit_rate"],
  dash: ["inc_cooldown", "inc_defence", "inc_atk_damage", "inc_crit_rate", "inc_crit_damage"],
  heal: ["inc_cooldown", "inc_defence", "inc_aoe"],
  shield: ["inc_shield_amount", "inc_defence"],
};

/** Stats that do nothing below a skill level: cards below it never roll them. */
const FROM_LEVEL: Partial<Record<SkillId, Partial<Record<CardModId, number>>>> = {
  heal: { inc_aoe: 6 },
};

export type LootSource = "enemy" | "elite" | "chest" | "shop" | "boss";
export const FAVOUR = {
  /** For each tier above the first. */
  PER_TIER: 0.15,
  enemy: 0,
  elite: 0.3,
  chest: 0.3,
  shop: 0.6,
  boss: 1,
} as const;
/** A stat the card already has is this much less likely to come again. */
const REPEAT = 0.3;

export const favourOf = (source: LootSource, tier: number): number => FAVOUR[source] + FAVOUR.PER_TIER * (tier - 1);

export function statsFor(skill: SkillId, level: number): CardModId[] {
  return DESIRABLE[skill].filter((id) => level >= (FROM_LEVEL[skill]?.[id] ?? 1));
}

/** Choose `count` stats for a card. */
export function pickStats(skill: SkillId, level: number, count: number, favour: number): CardModId[] {
  const list = statsFor(skill, level);
  const out: CardModId[] = [];
  while (out.length < count) {
    const weights = list.map((id, rank) => (1 + favour) ** -rank * REPEAT ** out.filter((o) => o === id).length);
    let at = Math.random() * weights.reduce((a, b) => a + b, 0);
    const i = weights.findIndex((w) => (at -= w) < 0);
    out.push(list[i < 0 ? 0 : i]);
  }
  return out;
}

/** 0 to 1: where in its range a stat lands. `tries`: the best of so many rolls. */
export function rollShare(skill: SkillId, id: string, favour: number, tries: number): number {
  const list = DESIRABLE[skill] as string[];
  const rank = list.indexOf(id);
  const top = rank < 0 ? 0 : 1 - rank / list.length;
  return Math.random() ** (1 / (tries + favour * top));
}
