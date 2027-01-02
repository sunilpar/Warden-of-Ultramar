/**
 * The shop on the ship out. Every player has a shelf of their own; it stays the same until
 * they leave the map or pay for new cards. Everything is paid in the gold they carry.
 */
import type { CardInstance } from "../schema/CardInstance";
import type { Player } from "../schema/Player";
import { rerollPrice, type ShopView } from "../config/shop";
import { cardPrice, cardWorth, xpPerGold } from "../config/gold";

interface Shelf { cards: { card: CardInstance; price: number; sold: boolean }[]; rerolls: number }

export class ShopSystem {
  private shelves = new Map<string, Shelf>();

  constructor(private stock: () => CardInstance[], private level: () => number) {}

  private of(p: Player): Shelf {
    let s = this.shelves.get(p.sessionId);
    if (!s) this.shelves.set(p.sessionId, (s = { cards: this.fill(), rerolls: 0 }));
    return s;
  }
  private fill(): Shelf["cards"] {
    return this.stock().map((card) => ({ card, price: cardPrice(card), sold: false }));
  }

  view(p: Player): ShopView {
    const s = this.of(p);
    return {
      offers: s.cards.map(({ card: c, price, sold }) => ({ skill: c.skill, level: c.level, rarity: c.rarity, modIds: [...c.modIds], modValues: [...c.modValues], rollsWith: c.rollsWith, price, sold })),
      worth: Array.from({ length: p.inventorySlots.length }, (_, i) => { const c = p.inventoryCard(i); return c ? cardWorth(c) : 0; }),
      reroll: rerollPrice(s.rerolls, this.level()),
      trade: this.trade(p),
    };
  }

  /** One inventory slot, or several at once. */
  sell(p: Player, inv: number | number[]): void {
    for (const i of Array.isArray(inv) ? inv.slice(0, p.inventorySlots.length) : [inv]) {
      const card = Number.isInteger(i) ? p.clearInventoryCard(i) : null;
      if (card) p.gold += cardWorth(card);
    }
  }

  buy(p: Player, index: number): void {
    const o = Number.isInteger(index) ? this.of(p).cards[index] : undefined;
    const room = p.firstEmptyInventory();
    if (!o || o.sold || o.price > p.gold || room < 0) return;
    p.gold -= o.price;
    o.sold = true;
    p.setInventoryCard(room, o.card);
  }

  reroll(p: Player): void {
    const s = this.of(p);
    const price = rerollPrice(s.rerolls, this.level());
    if (p.gold < price) return;
    p.gold -= price;
    s.rerolls++;
    s.cards = this.fill();
  }

  /** As far as the next level, or as far as the gold goes. */
  private trade(p: Player): ShopView["trade"] {
    const rate = xpPerGold(p.level);
    const need = p.xpToLevelUp - p.currentXp;
    const gold = Math.min(p.gold, Math.ceil(need / rate));
    return { gold, xp: gold > 0 ? Math.max(1, Math.round(gold * rate)) : 0 };
  }
  /** Gold becomes XP. */
  learn(p: Player): void {
    const { gold, xp } = this.trade(p);
    if (gold < 1) return;
    p.gold -= gold;
    p.addXp(xp);
  }

  /** The player left the run: nothing of it stays. */
  forget(id: string): void {
    this.shelves.delete(id);
  }
}
