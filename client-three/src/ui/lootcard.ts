import { asRarity, RARITY_NAMES } from "@client/config/skillDefs";
import { cardElement, cardKey, cardText, keyCap, nameOf, rarityColor, type Loot } from "./cards";
import { button, h } from "./dom";
import { compareCards, skillFacts } from "./facts";

/** A finger that rests this long on the card reads all of it, ms. */
const HOLD = 300;
/** Sliding this far shows the next one, px. */
const SWIPE = 26;

/** The best card with this skill the player already wears. */
function worn(me: any, skill: string): any {
  return [...(me?.equippedSlots ?? [])].filter((c: any) => c?.skill === skill).sort((a: any, b: any) => b.level - a.level)[0];
}

/**
 * The card on the ground the player is looking at, always in the same place: under the minimap.
 * Made to be read at a glance: only what changes if it replaces the same card in the hand.
 * It also says what to do while a card is carried to a slot.
 * On a phone it says only better, mixed or worse: holding it opens the numbers, sliding it goes to the next card nearby.
 */
export class LootCard {
  readonly el = h("aside", "loot-card");
  private key = "";
  private equip: HTMLButtonElement;
  private add: HTMLButtonElement;
  private note = h("p", "lc-note");
  private body = h("div", "lc-body");
  private full = h("div", "lc-full");
  /** Which of the cards nearby this is. */
  private count = h("b");
  private more = h("div", "lc-more");
  private holding = 0;

  constructor(parent: HTMLElement, act: { equip(): void; stash(): void; close(): void; browse(by: number): void }) {
    this.equip = button("", "btn lc-equip", act.equip);
    this.equip.ariaLabel = "Equip now";
    this.add = button("", "btn quiet lc-add", act.stash);
    this.add.ariaLabel = "Add to inventory";
    this.add.append(keyCap("E", "A"), h("span", "", h("i", "lc-long", "Add to "), "inventory"));
    const x = button("", "lc-close", act.close);
    x.ariaLabel = "Close";
    x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4L4 20" stroke="currentColor" stroke-width="5" fill="none"/></svg>';
    const step = (by: number, name: string, pad: string) => {
      const b = button("", "lc-step", () => act.browse(by));
      b.ariaLabel = name;
      b.append(h("i"), keyCap("", pad));
      return b;
    };
    this.more.append(step(-1, "Previous card", "◀"), h("span", "", this.count, h("span", "for-keys", keyCap("Q", ""))), step(1, "Next card", "▶"));
    this.el.append(this.body, this.more, h("div", "lc-acts", this.equip, this.add), this.note, x, this.full);
    parent.append(this.el);
    this.fingers(act.browse);
  }

  /** Hold to read, slide to browse. */
  private fingers(browse: (by: number) => void): void {
    let from: PointerEvent | null = null;
    const end = () => {
      from = null;
      clearTimeout(this.holding);
      this.el.classList.remove("reading");
      this.el.style.removeProperty("--slide");
    };
    this.el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || from || this.el.classList.contains("carrying")) return;
      from = e;
      if (!(e.target as Element).closest("button")) this.holding = window.setTimeout(() => this.el.classList.add("reading"), HOLD);
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerId !== from?.pointerId || this.el.classList.contains("reading")) return;
      const dx = e.clientX - from.clientX;
      if (Math.hypot(dx, e.clientY - from.clientY) > 10) clearTimeout(this.holding);
      if (this.more.hidden) return;
      this.el.style.setProperty("--slide", `${(dx * 0.5).toFixed(0)}px`);
      if (Math.abs(dx) < SWIPE) return;
      end();
      browse(dx < 0 ? 1 : -1);
    });
    for (const type of ["pointerup", "pointercancel"] as const) addEventListener(type, (e) => { if (e.pointerId === from?.pointerId) end(); });
  }

  /** The picture, to start a carried card from. */
  get art(): DOMRect | undefined { return this.el.querySelector(".lc-art .card")?.getBoundingClientRect(); }

  /** Called every frame: only touches the page when something changed. */
  show(loot: Loot | null, card: any, me: any, carrying: boolean, full: boolean, place: { at: number; of: number; by: number }): void {
    const on = !!loot && !!card?.skill;
    const old = on ? worn(me, card.skill) : null;
    const key = on ? [loot!.id, loot!.near, loot!.far, carrying, full, place.at, place.of, cardKey(card), cardKey(old), me?.attack, me?.critRate, me?.maxHealth, me?.maxShield].join("|") : "";
    if (key === this.key) return;
    const other = !this.key.startsWith((loot?.id ?? "-") + "|");
    this.key = key;
    this.el.classList.toggle("on", on);
    this.el.classList.toggle("carrying", on && carrying);
    if (!on) { this.el.classList.remove("reading"); return; }
    this.more.hidden = carrying || place.of < 2;
    this.count.textContent = `${place.at + 1} / ${place.of}`;
    this.el.style.setProperty("--from", String(place.by));
    this.el.style.setProperty("--rarity", rarityColor(card));
    this.equip.disabled = !loot!.near;
    this.add.disabled = !loot!.near || full;
    this.note.textContent = carrying ? "" : loot!.far ? "Move closer to take it" : full ? "Your inventory is full" : "";
    this.draw(card, old, me, carrying);
    if (!other) return;
    // Another card: it is dealt anew
    this.el.classList.remove("deal");
    void this.el.offsetWidth;
    this.el.classList.add("deal");
  }

  private draw(card: any, old: any, me: any, carrying: boolean): void {
    this.equip.ariaLabel = carrying ? "Cancel" : "Equip now";
    this.equip.replaceChildren(...(carrying ? [keyCap("Esc", "B"), "Cancel"] : [keyCap("F", "▲"), h("span", "", "Equip", h("i", "lc-long", " now"))]));
    const title = h("strong", "", nameOf(card.skill));
    if (carrying) {
      this.body.replaceChildren(h("header", "", title), h("p", "lc-pick",
        h("span", "for-keys", "Click the card to replace"), h("span", "for-touch", "Tap the card to replace"),
        h("span", "for-pad", keyCap("", "◀"), keyCap("", "▶"), " choose, ", keyCap("", "A"), " place"),
        h("small", "", "The old one goes to your inventory")));
      return;
    }
    const { gains, losses, worth } = compareCards(card, old, me);
    const [tone, verdict] = !old ? ["new", "New card"] : worth > 0.6 ? ["up", "Better"] : worth < -0.6 ? ["down", "Weaker"] : gains.length || losses.length ? ["", "Mixed"] : ["", "Same as yours"];
    // A skill the player does not wear has nothing to compare with: its two main numbers, then its bonuses
    const basics = old ? [] : skillFacts(card.skill, card.level, me).slice(0, 2).map(([label, value]) => h("li", "plain", label, h("b", "", value)));
    this.body.replaceChildren(
      h("div", "lc-art", cardElement(card)),
      h("header", "", title, h("em", "", `${RARITY_NAMES[asRarity(card.rarity)]} ${card.level}`), h("span", `lc-tag ${tone}`, verdict)),
      h("ul", "", ...basics, ...gains.map((g) => h("li", "", g))),
      h("p", "lc-worse", losses.length ? losses.join(", ") : ""));
    const against = old ? [h("h4", "", "Against yours"), h("ul", "lc-vs", ...gains.map((g) => h("li", "", g)), ...losses.map((l) => h("li", "bad", l)), ...(gains.length || losses.length ? [] : [h("li", "", "No difference")]))] : [];
    this.full.replaceChildren(cardText(card, me), ...against);
  }
}
