/**
 * Starter cards. The player may pick them in the lobby; whatever arrives from a client is
 * checked here. No imports from the schema: the Three.js client reads this file too.
 */
import type { SkillId } from "./skillDefs";

/** Every skill that can be picked. Shield is missing: it has no cast, and at level 1 it adds nothing. */
export const LOADOUT_SKILLS: readonly SkillId[] = ["bolter", "claw", "sword", "bash", "servo", "shock", "slam", "pulse", "vortex", "dash", "heal"];

/** Handed out when nothing (valid) was picked, in slot order. */
export const DEFAULT_LOADOUT: readonly SkillId[] = ["shock", "pulse", "dash", "heal", "vortex"];

/** The picked skills in slot order: exactly five, all different. Null for anything else. */
export function readLoadout(picked: unknown): SkillId[] | null {
  if (!Array.isArray(picked) || picked.length !== DEFAULT_LOADOUT.length) return null;
  if (new Set(picked).size !== picked.length) return null;
  return picked.every((s) => LOADOUT_SKILLS.includes(s)) ? (picked as SkillId[]) : null;
}
