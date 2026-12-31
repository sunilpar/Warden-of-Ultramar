import { LOADOUT_SKILLS } from "@server/config/loadout";
import { PLAYER_STATS } from "@server/config/playerStats";
import type { SkillId } from "@client/config/skillDefs";
import { loadout, saveLoadout } from "../loadout";
import { cardElement, cardText, keyCap } from "./cards";
import { button, h, onPress } from "./dom";
import { SLOT_KEYS, SLOT_PADS } from "./hud";

const card = (skill: string) => ({ skill, level: 1, rarity: "common", modIds: [], modValues: [] });
/** A new marine, for the numbers in the description. */
const ROOKIE = { attack: PLAYER_STATS.BASE.ATTACK, critRate: PLAYER_STATS.BASE.CRIT_RATE, maxHealth: PLAYER_STATS.BASE.MAX_HEALTH, maxShield: PLAYER_STATS.SHIELD_STAT.BASE_AMOUNT };

/**
 * The lobby's Load out window. Always five different cards: a card and a slot are chosen one after
 * the other, in either order, or the card is dragged there. One that is already worn trades places.
 */
export function loadoutWindow(changed: () => void, close: () => void): HTMLElement {
  const slots = h("div", "lo-slots");
  const pool = h("div", "lo-pool");
  const about = h("div", "lo-about");
  const el = h("div", "picker", h("h2", "", "Load out"), h("p", "", "Pick five different cards to start with. All are level 1."), slots, pool, about, h("div", "actions", button("Done", "btn", close)));
  let slot = -1;
  let held: SkillId | "" = "";
  let shown: SkillId = loadout()[0];

  const put = (skill: SkillId, to: number) => {
    const next = [...loadout()];
    const from = next.indexOf(skill);
    if (from >= 0) next[from] = next[to];
    next[to] = skill;
    saveLoadout(next);
    [slot, held, shown] = [-1, "", skill];
    changed();
    draw();
    slots.children[to].classList.add("landed");
  };
  const pickSlot = (i: number) => {
    if (held) return put(held, i);
    if (slot >= 0 && slot !== i) return put(loadout()[slot], i);
    slot = slot === i ? -1 : i;
    shown = loadout()[i];
    draw();
  };
  const pickCard = (skill: SkillId) => {
    if (slot >= 0 && loadout()[slot] !== skill) return put(skill, slot);
    slot = -1;
    held = held === skill ? "" : skill;
    shown = skill;
    draw();
  };

  /** Pressed and moved: the card follows the finger or mouse to a slot. */
  const drags = (box: HTMLElement, skill: SkillId) => {
    box.onpointerdown = (e) => {
      if (e.button !== 0) return;
      let ghost: HTMLElement | null = null;
      const stop = new AbortController();
      const on = (type: string, run: (e: PointerEvent) => void) => addEventListener(type, (ev) => { if ((ev as PointerEvent).pointerId === e.pointerId) run(ev as PointerEvent); }, { signal: stop.signal });
      const end = () => { stop.abort(); ghost?.remove(); };
      on("pointermove", (m) => {
        if (!ghost && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 12) return;
        if (!ghost) document.body.append((ghost = h("div", "drag", cardElement(card(skill)))));
        ghost.style.translate = `${m.clientX}px ${m.clientY}px`;
      });
      on("pointerup", (u) => {
        const to = ghost && document.elementFromPoint(u.clientX, u.clientY)?.closest<HTMLElement>(".lo-slot");
        end();
        if (to) put(skill, [...slots.children].indexOf(to));
      });
      on("pointercancel", end);
    };
  };

  const draw = () => {
    const mine = loadout();
    slots.replaceChildren(...mine.map((skill, i) => {
      const b = h("div", `lo-slot${i === slot ? " chosen" : ""}`, cardElement(card(skill)), keyCap(SLOT_KEYS[i], SLOT_PADS[i]), h("span", "lo-num", String(i + 1)));
      b.dataset.nav = "slot" + i;
      onPress(b, () => pickSlot(i));
      drags(b, skill);
      return b;
    }));
    pool.replaceChildren(...(LOADOUT_SKILLS as SkillId[]).map((skill) => {
      const at = mine.indexOf(skill);
      const b = h("div", `lo-card${at >= 0 ? " worn" : ""}${skill === held ? " chosen" : ""}`, cardElement(card(skill)), ...(at >= 0 ? [h("span", "lo-num", String(at + 1))] : []));
      b.dataset.nav = skill;
      onPress(b, () => pickCard(skill));
      drags(b, skill);
      return b;
    }));
    el.classList.toggle("placing", !!held);
    el.classList.toggle("choosing-card", slot >= 0);
    about.replaceChildren(cardText(card(shown), ROOKIE), h("p", "lo-hint", held ? "Now choose the slot for it." : slot >= 0 ? "Now choose the card for this slot." : "Choose a card, then a slot. Or drag it."));
  };
  draw();
  return el;
}
