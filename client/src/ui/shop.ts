import type { ShopView } from "@server/config/shop";
import { cardElement, cardKey, cardText, gold, keyCap, rarityColor } from "./cards";
import type { Compare } from "./compare";
import { button, h, Once, onPress } from "./dom";
import { ICON, icon } from "./icons";

const xp = (n: number) => `${n.toLocaleString("en-US")} XP`;

export interface ShopActions { sell(inv: number[]): void; buy(index: number): void; reroll(): void; learn(): void; back(): void }

/** A cogwheel with something on it, in the colours of the style sheet. */
function cog(cls: string, teeth: number, mark = ""): SVGSVGElement {
  const at = (r: number, a: number) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
  const step = (Math.PI * 2) / teeth;
  const rim = Array.from({ length: teeth }, (_, i) => { const a = i * step; return [at(39, a - step * 0.3), at(48, a - step * 0.19), at(48, a + step * 0.19), at(39, a + step * 0.3)].join("L"); }).join("L");
  const box = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  box.setAttribute("viewBox", "0 0 100 100");
  box.setAttribute("class", `cog ${cls}`);
  box.ariaHidden = "true";
  box.innerHTML = `<g class="cog-turn"><path class="cog-rim" d="M${rim}Z"/><circle class="cog-well" cx="50" cy="50" r="30"/>${mark ? "" : `<path class="cog-rim" d="M46 18h8v64h-8zM18 46h64v8H18z"/><circle class="cog-well" cx="50" cy="50" r="8"/>`}</g>${mark ? `<path class="cog-mark" fill-rule="evenodd" transform="translate(27 26) scale(1.92)" d="${mark}"/>` : ""}`;
  return box;
}
/** The back of a card, seen while it turns over. */
const cardBack = () => h("div", "card-back", cog("", 12, ICON.skull));

/**
 * The tech-priest's shop. Pressing a card on the shelf chooses it to buy; pressing cards of the
 * inventory marks as many as you like to sell together. The right side describes the last one
 * pressed, and Compare puts it next to what the player wears. The one big button, always in the same place, does the deal.
 */
export class ShopWindow {
  readonly el = h("div", "shop");
  private view: ShopView | null = null;
  /** What the right side describes. */
  private seen: { from: "shelf" | "bag"; at: number } | null = null;
  /** Inventory slots marked to be sold. */
  private marked = new Set<number>();
  private shelf = h("div", "shop-shelf");
  private bag = h("div", "shop-bag");
  private about = h("div", "shop-about");
  private purse = h("b", "shop-purse");
  private why = h("p", "shop-why");
  private reroll = button("", "btn brass", () => this.fresh());
  private learn = button("", "btn brass", () => this.act.learn());
  private against = button("", "btn brass shop-vs", () => this.compare());
  private once = new Once();
  /** New cards are paid for and on their way. */
  private rolling = false;
  private all = button("", "btn brass", () => this.markAll());
  private go = button("", "btn deal", () => this.deal());

  constructor(private me: () => any, private act: ShopActions, private versus: Compare) {
    for (const [b, name] of [[this.reroll, "reroll"], [this.learn, "learn"], [this.against, "compare"], [this.all, "all"], [this.go, "deal"]] as const) b.dataset.nav = name;
  }

  /** Put together when it opens: the vendor's picture is ready only after loading. */
  open(face: HTMLElement): HTMLElement {
    this.seen = null;
    this.rolling = false;
    this.marked.clear();
    face.className = "shop-face";
    const back = button("", "close", () => this.act.back());
    back.ariaLabel = "Back to the ship";
    back.append(icon("cross"));
    this.el.replaceChildren(
      cog("big one", 16), cog("big two", 12),
      h("div", "shop-head", cog("seal", 12, ICON.skull), face, h("h2", "", "Tech-priest's shop"), h("div", "shop-wallet", h("span", "", "Your gold"), this.purse), back),
      h("div", "shop-plate", h("h3", "", "For sale")), this.shelf,
      h("div", "shop-plate", h("h3", "", "Your inventory"), this.all), this.bag,
      this.about,
      h("div", "shop-foot", this.reroll, this.learn, this.go));
    this.draw();
    return this.el;
  }

  update(view: ShopView): void {
    const old = this.view;
    this.view = view;
    if (!this.el.isConnected) return;
    this.draw();
    if (old && this.rolling && view.reroll > old.reroll) { this.rolling = false; this.flip(old); }
  }
  /** Called every frame: gold and inventory can change without a word from the shop. */
  tick(me: any): void {
    if (this.view && this.el.isConnected) this.once.run("me", [me?.gold, ...[...(me?.inventorySlots ?? [])].map(cardKey)].join(), () => this.draw());
  }
  /** The card the controller is on, else the one that is described, next to those in the hand. */
  compare(on = ""): void {
    const at = /^(shelf|bag)(\d+)$/.exec(on);
    const [from, i] = at ? [at[1], +at[2]] : [this.seen?.from, this.seen?.at ?? -1];
    const card = from === "shelf" ? this.view?.offers[i] : from === "bag" ? this.me()?.inventorySlots?.[i] : null;
    if (card) this.versus.show(card);
  }

  /** Buy what is chosen on the shelf, or sell what is marked. */
  deal(): void {
    if (this.go.disabled) return;
    if (this.seen?.from === "shelf") this.act.buy(this.seen.at);
    else if (this.marked.size) this.act.sell([...this.marked]);
  }
  fresh(): void { if (this.reroll.disabled) return; this.rolling = true; this.act.reroll(); }

  private markAll(): void {
    const sellable = [...(this.view?.worth ?? []).keys()].filter((i) => this.view!.worth[i] > 0);
    const clear = this.marked.size === sellable.length;
    this.marked = new Set(clear ? [] : sellable);
    this.seen = clear || !sellable.length ? null : { from: "bag", at: sellable[0] };
    this.draw();
  }

  private press(from: "shelf" | "bag", at: number): void {
    if (from === "shelf") this.marked.clear();
    else if (!this.marked.delete(at)) this.marked.add(at);
    // A mark taken off: back to one that is still marked
    const left = [...this.marked].at(-1);
    this.seen = from === "shelf" || this.marked.has(at) ? { from, at } : left === undefined ? null : { from, at: left };
    this.draw();
  }

  /** The old cards turn to their backs, and the new ones come round one after the other. */
  private flip(old: ShopView): void {
    [...this.shelf.children].forEach((el, i) => {
      const was = old.offers[i];
      const front = h("div", "flip-old", was && !was.sold ? cardElement(was) : cardBack());
      const back = h("div", "flip-back", cardBack());
      (el as HTMLElement).style.setProperty("--wait", `${i * 90}ms`);
      el.classList.add("flip");
      el.append(front, back);
      setTimeout(() => { front.remove(); back.remove(); el.classList.remove("flip"); }, 900 + i * 90);
    });
  }

  private draw(): void {
    const v = this.view;
    if (!v) return;
    const mine = [...(this.me()?.inventorySlots ?? [])];
    for (const i of this.marked) if (!v.worth[i]) this.marked.delete(i);
    const has = this.me()?.gold ?? 0;
    const s = this.seen;
    if (s && (s.from === "bag" ? !this.marked.has(s.at) : !v.offers[s.at] || v.offers[s.at].sold)) this.seen = null;

    const cell = (from: "shelf" | "bag", at: number, card: any, price: number, off: boolean) => {
      const on = from === "bag" ? this.marked.has(at) : this.seen?.from === "shelf" && this.seen.at === at;
      const el = h("div", `shop-card${on ? " chosen" : ""}${off ? " dear" : ""}`, cardElement(card), ...(from === "shelf" ? [h("span", "shop-price", gold(price))] : []));
      el.style.setProperty("--rarity", rarityColor(card));
      el.dataset.nav = from + at;
      onPress(el, () => this.press(from, at));
      return el;
    };
    this.shelf.replaceChildren(...v.offers.map((o, i) => (o.sold ? h("div", "shop-card gone", h("span", "", "Sold")) : cell("shelf", i, o, o.price, o.price > has))));
    const bag = mine.map((card, i) => (card?.skill && v.worth[i] ? cell("bag", i, card, v.worth[i], false) : null)).filter((e) => e !== null);
    this.bag.replaceChildren(...(bag.length ? bag : [h("p", "", "It is empty. Cards you wear cannot be sold here.")]));
    this.purse.replaceChildren(gold(has));
    this.reroll.replaceChildren(keyCap("", "Y"), "New cards", gold(v.reroll));
    this.reroll.disabled = has < v.reroll;
    this.all.textContent = bag.length && this.marked.size === bag.length ? "Clear" : "Select all";
    this.all.disabled = !bag.length;
    this.learn.replaceChildren(...(v.trade.gold ? ["Turn", gold(v.trade.gold), `into ${xp(v.trade.xp)}`] : ["No gold to turn into XP"]));
    this.learn.disabled = !v.trade.gold;
    this.describe(v, mine);
  }

  private describe(v: ShopView, mine: any[]): void {
    const s = this.seen;
    const has = this.me()?.gold ?? 0;
    const card = !s ? null : s.from === "shelf" ? v.offers[s.at] : mine[s.at];
    if (!card?.skill) this.about.replaceChildren(cog("idle", 12, ICON.skull), h("p", "", "Choose a card to buy, or mark cards of your own to sell."));
    else {
      const text = cardText(card, this.me());
      text.dataset.key = cardKey(card);
      this.about.replaceChildren(text, this.why, this.against);
    }
    this.against.replaceChildren(keyCap("", "X"), h("span", "", "Compare", h("i", "vs-long", " with yours")));
    let label: (string | HTMLElement)[] = ["Choose a card"];
    let why = "";
    if (card?.skill && s?.from === "shelf") {
      const price = v.offers[s.at].price;
      label = ["Buy for", gold(price)];
      why = price > has ? `You need ${(price - has).toLocaleString("en-US")} more gold. Sell something.` : mine.length > 0 && mine.every((m) => m?.skill) ? "Your inventory is full. Sell something." : "";
    } else if (this.marked.size) {
      const sum = [...this.marked].reduce((n, i) => n + v.worth[i], 0);
      label = [`Sell ${this.marked.size === 1 ? "card" : `${this.marked.size} cards`} for`, gold(sum)];
    }
    this.why.textContent = why;
    this.go.replaceChildren(keyCap("", "RB"), ...label);
    this.go.disabled = !!why || (!this.marked.size && s?.from !== "shelf");
  }
}
