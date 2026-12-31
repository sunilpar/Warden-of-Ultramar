import { DEFAULT_LOADOUT } from "../config/loadout";
import { CardInstance } from "../schema/CardInstance";
import type { Player } from "../schema/Player";

/** Put the player's starter cards, all common and level 1, in the empty slots, or in every slot. */
export function dealStarterCards(player: Player, all = false): void {
  (player.loadout ?? DEFAULT_LOADOUT).forEach((skill, i) => {
    if (!all && player.hasSlotCard(i)) return;
    const card = new CardInstance();
    card.skill = skill;
    card.level = 1;
    card.rarity = "common";
    player.equippedSlots[i] = card;
  });
}
