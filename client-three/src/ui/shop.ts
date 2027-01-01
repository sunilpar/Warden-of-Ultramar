import type { ShopView } from "@server/config/shop";
import { cardElement, cardKey, cardText, rarityColor } from "./cards";
import { button, h, onPress } from "./dom";
import { icon } from "./icons";

const xp = (n: number) => `${n.toLocaleString("en-US")} XP`;

export interface ShopActions { sell(inv: number): void; buy(index: number): void; reroll(): void; take(): void; back(): void }

/**
 * The tech-priest's shop. One card is chosen, from the shelf or from the bag; the right side
 * describes it and holds the button that buys or sells it. Every answer of the server redraws it.
 */
export class ShopWindow {
  readonly el = h("div", "shop");
  private view: ShopView | null = null;
  private chosen: { from: "shelf" | "bag"; at: number } | null = null;
  private shelf = h("div", "shop-shelf");
  private bag = h("div", "shop-bag");
  private about = h("div", "shop-about");
  private purse = h("b", "shop-purse");
  private reroll: HTMLButtonElement;
  private take: HTMLButtonElement;

  constructor(private me: () => any, private act: ShopActions) {
    this.reroll = button("", "btn", () => this.act.reroll());
    this.reroll.dataset.nav = "reroll";
    this.take = button("", "btn", () => this.act.take());
    this.take.dataset.nav = "take";
  }

  /** Put together when it opens: the vendor's picture is ready only after loading. */
  open(face: HTMLElement): HTMLElement {
    this.chosen = null;
    face.className = "shop-face";
    this.el.replaceChildren(
      h("div", "shop-head", face, h("div", "", h("h2", "", "Tech-priest's shop"), h("p", "", "Sell cards from your inventory. Spend the XP here, or take it for your level.")), h("div", "shop-wallet", h("span", "", "To spend"), this.purse)),
      h("h3", "", "For sale"), this.shelf, h("h3", "", "Your inventory"), this.bag, this.about,
      h("div", "actions", this.reroll, this.take, button("Back to the ship", "btn quiet", () => this.act.back())));
    this.draw();
    return this.el;
  }

  update(view: ShopView): void {
    this.view = view;
    if (this.el.isConnected) this.draw();
  }

  private draw(): void {
    const v = this.view;
    if (!v) return;
    const mine = [...(this.me()?.inventorySlots ?? [])];
    const c = this.chosen;
    // Sold: on to the next card, so that one button empties the bag
    if (c?.from === "bag" && !v.worth[c.at]) {
      const next = [...v.worth.keys()].filter((i) => v.worth[i] > 0).sort((a, b) => +(a < c.at) - +(b < c.at) || a - b)[0];
      this.chosen = next === undefined ? null : { from: "bag", at: next };
    }
    if (c?.from === "shelf" && (!v.offers[c.at] || v.offers[c.at].sold)) this.chosen = null;
    const cell = (from: "shelf" | "bag", at: number, card: any, price: number, off: boolean) => {
      const on = this.chosen?.from === from && this.chosen.at === at;
      const el = h("div", `shop-card${on ? " chosen" : ""}${off ? " dear" : ""}`, cardElement(card), h("span", "shop-price", xp(price)));
      el.style.setProperty("--rarity", rarityColor(card));
      el.dataset.nav = from + at;
      onPress(el, () => { this.chosen = { from, at }; this.draw(); });
      return el;
    };
    this.shelf.replaceChildren(...v.offers.map((o, i) => (o.sold ? h("div", "shop-card gone", h("span", "", "Sold")) : cell("shelf", i, o, o.price, o.price > v.credit))));
    const bag = mine.map((card, i) => (card?.skill && v.worth[i] ? cell("bag", i, card, v.worth[i], false) : null)).filter((e) => e !== null);
    this.bag.replaceChildren(...(bag.length ? bag : [h("p", "", "It is empty. Cards you wear cannot be sold here.")]));
    this.purse.textContent = xp(v.credit);
    this.reroll.textContent = `New cards (${v.rerolls} left)`;
    this.reroll.disabled = v.rerolls < 1;
    this.take.textContent = v.credit ? `Take ${xp(v.credit)} for your level` : "No XP to take";
    this.take.disabled = !v.credit;
    this.describe(v, mine);
  }

  private describe(v: ShopView, mine: any[]): void {
    const c = this.chosen;
    const card = !c ? null : c.from === "shelf" ? v.offers[c.at] : mine[c.at];
    if (!c || !card?.skill) return this.about.replaceChildren(h("div", "shop-icon", icon("shop")), h("p", "", "Choose a card to buy or sell."));
    const full = mine.length > 0 && mine.every((m) => m?.skill);
    const price = c.from === "shelf" ? v.offers[c.at].price : v.worth[c.at];
    const why = c.from === "bag" ? "" : price > v.credit ? `You need ${xp(price - v.credit)} more. Sell something.` : full ? "Your inventory is full. Sell something." : "";
    const go = button(c.from === "shelf" ? `Buy for ${xp(price)}` : `Sell for ${xp(price)}`, "btn", () => (c.from === "shelf" ? this.act.buy(c.at) : this.act.sell(c.at)));
    go.dataset.nav = "deal";
    go.disabled = !!why;
    const text = cardText(card, this.me());
    text.dataset.key = cardKey(card);
    this.about.replaceChildren(text, h("p", "shop-why", why), go);
  }
}
