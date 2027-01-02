import { cardElement, cardText, keyCap, nameOf, rarityColor } from "./cards";
import { button, h, onPress } from "./dom";
import { compareCards } from "./facts";
import { icon } from "./icons";
import { SLOT_KEYS, SLOT_PADS } from "./hud";

/** This much turning of the mouse wheel is one card: a notch of a wheel, a short stroke on a touchpad. */
const NOTCH = 60;

/** What to call a card that differs this way from the one in the hand. */
export function verdict(card: any, old: any, me: any) {
  const c = compareCards(card, old, me);
  const [tone, word] = old && old.skill !== card.skill ? ["", "Different skill"] : !old ? ["new", "New card"] : c.worth > 0.25 ? ["up", "Better"] : c.worth < -0.25 ? ["down", "Weaker"] : c.gains.length || c.losses.length ? ["", "Mixed"] : ["", "Same as yours"];
  return { ...c, tone, word };
}

/** The verdict and what changes, in one row. */
export function summary(card: any, old: any, me: any): HTMLElement {
  const { gains, losses, tone, word } = verdict(card, old, me);
  const say = (list: string[], cls: string) => list.map((t) => h("li", cls, t));
  return h("div", "vs-sum", h("span", `lc-tag ${tone}`, word), h("ul", "", ...say(gains, "good"), ...say(losses, "bad"), ...(gains.length || losses.length ? [] : [h("li", "", old ? "No difference" : "No bonuses of its own")])));
}

/**
 * A card next to one the player wears. It starts with the same skill, if there is one;
 * the wheel, the D-pad or a press in the row at the side goes to another.
 */
export class Compare {
  readonly el = h("div", "versus");
  private card: any = null;
  private slot = 0;
  private sum = 0;
  private equip: ((slot: number) => void) | null = null;
  private onClose: () => void = () => {};

  constructor(parent: HTMLElement, private me: () => any) {
    parent.append(this.el);
    this.el.addEventListener("pointerdown", (e) => { e.stopPropagation(); if (e.target === this.el) this.close(); });
    addEventListener("wheel", (e) => {
      if (!this.open) return;
      this.sum += e.deltaMode ? e.deltaY * 30 : e.deltaY;
      if (Math.abs(this.sum) < NOTCH) return;
      this.turn(Math.sign(this.sum));
      this.sum = 0;
    }, { passive: true });
  }

  get open(): boolean { return !!this.card; }

  /** `equip`: puts the card in the slot that is shown. Without it there is no such button. */
  show(card: any, onClose: () => void = () => {}, equip: ((slot: number) => void) | null = null): void {
    if (!card?.skill) return;
    const mine = [...(this.me()?.equippedSlots ?? [])];
    const same = mine.findIndex((c: any) => c?.skill === card.skill);
    Object.assign(this, { card, onClose, equip, sum: 0, slot: Math.max(0, same >= 0 ? same : mine.findIndex((c: any) => c?.skill)) });
    this.draw();
    this.el.classList.add("on");
  }
  close(): void {
    if (!this.card) return;
    this.card = null;
    this.el.classList.remove("on");
    this.onClose();
  }
  turn(by: number): void { this.pick((this.slot + by + 5) % 5); }
  accept(): void {
    const [equip, slot] = [this.equip, this.slot];
    if (!equip) return;
    this.close();
    equip(slot);
  }
  private pick(slot: number): void { this.slot = slot; this.draw(); }

  private draw(): void {
    const me = this.me();
    const worn = me?.equippedSlots ?? [];
    const old = worn[this.slot]?.skill ? worn[this.slot] : null;
    const side = (title: string, c: any) => {
      const el = h("div", "vs-side", h("small", "", title), ...(c ? [cardElement(c), cardText(c, me)] : [h("p", "", "Nothing in this slot.")]));
      if (c) el.style.setProperty("--rarity", rarityColor(c));
      return el;
    };
    const row = h("div", "vs-row", ...[0, 1, 2, 3, 4].map((i) => {
      const c = worn[i];
      const el = h("div", i === this.slot ? "here" : "", c?.skill ? cardElement(c) : h("div", "card none"), keyCap(SLOT_KEYS[i], SLOT_PADS[i]));
      el.title = c?.skill ? nameOf(c.skill) : "Empty slot";
      onPress(el, () => this.pick(i));
      return el;
    }));
    const x = button("", "close", () => this.close());
    x.ariaLabel = "Close";
    x.append(icon("cross"));
    this.el.replaceChildren(h("div", "vs-box",
      h("h2", "", "Compare"), x,
      side("This card", this.card), side(`Equipped, slot ${this.slot + 1}`, old), row,
      summary(this.card, old, me),
      h("div", "vs-foot",
        h("span", "for-keys", "Mouse wheel: other equipped card"), h("span", "for-touch", "Tap a card at the side to compare with it"),
        h("span", "for-pad", keyCap("", "▲"), keyCap("", "▼"), " other equipped card"),
        ...(this.equip ? [this.equipButton()] : []))));
  }
  private equipButton(): HTMLButtonElement {
    const b = button("", "btn", () => this.accept());
    b.append(keyCap("", "A"), "Equip in this slot");
    return b;
  }
}
