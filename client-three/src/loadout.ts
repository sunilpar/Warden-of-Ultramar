import { DEFAULT_LOADOUT, readLoadout } from "@server/config/loadout";
import type { SkillId } from "@client/config/skillDefs";

const KEY = "warden.loadout";
let picked: SkillId[] | null = null;

/** The five starter skills in slot order, kept in this browser. */
export function loadout(): SkillId[] {
  if (!picked) {
    try { picked = readLoadout(JSON.parse(localStorage.getItem(KEY) ?? "null")) as SkillId[] | null; } catch { /* private window */ }
    picked ??= [...DEFAULT_LOADOUT] as SkillId[];
  }
  return picked;
}
export function saveLoadout(skills: SkillId[]): void {
  if (!readLoadout(skills)) return;
  picked = [...skills];
  try { localStorage.setItem(KEY, JSON.stringify(picked)); } catch { /* lasts until the page closes */ }
}
