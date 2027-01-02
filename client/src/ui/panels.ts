import { WORLD_BOSS } from "@server/config/bosses";
import { ENEMY_STATS } from "@server/config/enemyStats";
import { look, LOOK_DEFAULTS, saveLook, type Look } from "../look";
import { icon } from "./icons";
import { summary, type Compare } from "./compare";
import { cardElement, cardKey, deal, keyCap, nameOf, type CardHands } from "./cards";
import { button, h, onPress, Once } from "./dom";
import { SLOT_KEYS, SLOT_PADS } from "./hud";

type Send = (type: number, message: unknown) => void;

/**
 * I key or the Menu button: the 20 bag slots. Choosing a card offers Equip, Compare and
 * Discard; Equip holds it over the five equipped cards to pick the one it replaces.
 */
export class Inventory {
  readonly el = h("section", "panel bag");
  private cells: HTMLElement[] = [];
  private once = new Once();
  private menu = h("div", "card-menu");
  private tray = h("div", "tray");
  private chosen = -1;
  private slot = 0;
  private equipping = false;
  private me: any = null;

  constructor(parent: HTMLElement, hands: CardHands, private send: Send, private versus: Compare) {
    const grid = h("div", "grid");
    for (let i = 0; i < 20; i++) {
      const c = h("div", "cell");
      c.dataset.inv = String(i);
      c.dataset.nav = "inv" + i;
      c.onpointerdown = (e) => { if (e.button === 0) hands.grab({ kind: "inv", index: i }, e.clientX, e.clientY); };
      this.cells.push(c);
      grid.append(c);
    }
    this.menu.append(button("Equip", "btn", () => this.equip()), button("Compare", "btn", () => this.compare(this.chosen)), button("Discard", "btn quiet", () => this.discard()));
    this.el.append(h("h2", "", "Inventory"), grid, h("p", "bag-help", h("span", "for-keys", "Click a card for options, or drag it to a slot."), h("span", "for-touch", "Tap a card for options, hold it to read it, or drag it to a slot."),
      h("span", "for-pad", keyCap("", "A"), " Options ", keyCap("", "Y"), " Details ", keyCap("", "X"), " Compare")), this.menu, this.tray, closeButton(() => this.toggle(false)));
    // A click elsewhere in the panel puts the menu away
    this.el.addEventListener("pointerdown", (e) => { if (!this.equipping && !(e.target as Element).closest(".card-menu")) this.back(); });
    parent.append(this.el);
  }

  get open(): boolean { return this.el.classList.contains("on"); }
  toggle(on = !this.open): void {
    this.el.classList.toggle("on", on);
    if (!on) this.reset();
  }
  /** The card its menu is about, or -1. */
  get picked(): number { return this.chosen; }
  /** The part the controller moves around in. */
  get focusBox(): HTMLElement { return this.chosen >= 0 ? this.menu : this.el; }

  /** A card was clicked, or chosen with A. */
  choose(i: number): void {
    if (this.equipping || !this.me?.inventorySlots?.[i]?.skill) return;
    this.chosen = i;
    const cell = this.cells[i];
    this.menu.style.left = `${cell.offsetLeft + cell.offsetWidth / 2}px`;
    this.menu.style.top = `${cell.offsetTop + cell.offsetHeight / 2}px`;
    this.paint();
  }
  /** One step back. False when there was nothing to go back from. */
  back(): boolean {
    if (this.chosen < 0) return false;
    if (this.equipping) this.equipping = false;
    else this.chosen = -1;
    this.paint();
    return true;
  }
  /** Next to the cards in the hand. Equipping from there takes the slot that is shown. */
  compare(i: number): void {
    const card = this.me?.inventorySlots?.[i];
    if (this.equipping || !card?.skill) return;
    this.chosen = i;
    this.paint();
    this.versus.show(card, () => this.reset(), (slot) => this.send(15, { inv: i, slot }));
  }
  private reset(): void {
    this.chosen = -1;
    this.equipping = false;
    this.paint();
    this.versus.close();
  }
  private discard(): void {
    this.send(16, { inv: this.chosen });
    this.reset();
  }
  private equip(): void {
    const mine = this.me?.inventorySlots?.[this.chosen]?.skill;
    const slots = [0, 1, 2, 3, 4].map((i) => this.me?.equippedSlots?.[i]?.skill);
    // Start at the same skill, else an empty slot
    this.slot = Math.max(0, slots.includes(mine) ? slots.indexOf(mine) : slots.findIndex((s) => !s));
    this.equipping = true;
    this.paint();
  }
  /** Choosing the slot for a card. */
  get busy(): boolean { return this.open && this.equipping; }
  /** Controller: hold the card over the next slot. */
  slide(dx: number): void { this.point(Math.max(0, Math.min(4, this.slot + dx))); }
  private point(slot: number): void {
    if (slot === this.slot) return;
    this.slot = slot;
    this.paint();
  }
  confirm(): void {
    if (!this.equipping) return;
    this.send(15, { inv: this.chosen, slot: this.slot }); // the replaced card takes this card's place in the bag
    this.reset();
  }

  private paint(): void {
    this.el.classList.toggle("choosing", this.chosen >= 0 && !this.equipping);
    this.el.classList.toggle("equipping", this.equipping);
    this.cells.forEach((c, i) => c.classList.toggle("chosen", i === this.chosen));
    if (this.equipping) this.drawTray();
  }

  private drawTray(): void {
    const card = this.me?.inventorySlots?.[this.chosen];
    if (!card?.skill) return this.reset();
    const old = this.me.equippedSlots?.[this.slot];
    const float = h("div", "float", cardElement(card));
    float.style.gridColumn = String(this.slot + 1);
    const slots = [0, 1, 2, 3, 4].map((i) => {
      const c = this.me.equippedSlots?.[i];
      const el = h("div", i === this.slot ? "spot here" : "spot", c?.skill ? cardElement(c) : h("div", "card none"), keyCap(SLOT_KEYS[i], SLOT_PADS[i]));
      el.onpointerenter = () => this.point(i);
      onPress(el, () => { this.slot = i; this.confirm(); });
      return el;
    });
    this.tray.replaceChildren(
      h("h3", "", "Choose the slot"),
      h("div", "spots", float, ...slots),
      summary(card, old?.skill ? old : null, this.me),
      h("p", "", old?.skill ? `${nameOf(old.skill)} goes to your inventory.` : "This slot is empty."),
      h("div", "actions", button("Equip here", "btn", () => this.confirm()), button("Back", "btn quiet", () => this.back())));
  }

  update(me: any): void {
    this.me = me;
    if (!this.open || !me) return;
    this.cells.forEach((cell, i) => {
      const c = me.inventorySlots?.[i];
      this.once.run("c" + i, cardKey(c), () => {
        deal(cell, c);
        // The chosen card changed under an open menu: do not act on another one
        if (i === this.chosen) this.reset();
      });
    });
    this.once.run("worn", [0, 1, 2, 3, 4].map((i) => cardKey(me.equippedSlots?.[i])).join(), () => { if (this.equipping) this.paint(); });
  }
}

/** The X in the corner of a window. */
function closeButton(run: () => void): HTMLButtonElement {
  const b = button("", "close", run);
  b.ariaLabel = "Close";
  b.append(icon("cross"));
  return b;
}

const STATS: [id: string, label: string, show: (p: any) => string, gain: string][] = [
  ["health", "Max health", (p) => String(Math.round(p.maxHealth)), "+500"],
  ["attack", "Attack", (p) => String(Math.round(p.attack)), "+20"],
  ["critRate", "Crit rate", (p) => `${Math.round(p.critRate * 100)}%`, "+2%"],
  ["critDamage", "Crit damage", (p) => `${Math.round(p.critDamage * 100)}%`, "+20%"],
  ["moveSpeed", "Move speed", (p) => String(Math.round(p.moveSpeed)), "+5%"],
  ["defence", "Defence", (p) => `${Math.round(p.defence * 100)}%`, "+2%"],
];

/** C key or the View button: spend skill points on stats, the shield and equipped cards. */
export class Character {
  readonly el = h("section", "panel sheet");
  private once = new Once();
  constructor(parent: HTMLElement, private send: Send, private hands: CardHands) { parent.append(this.el); }
  get open(): boolean { return this.el.classList.contains("on"); }
  toggle(on = !this.open): void { this.el.classList.toggle("on", on); }
  update(me: any): void {
    if (!this.open || !me) return;
    const cards = [0, 1, 2, 3, 4].map((i) => me.equippedSlots?.[i]);
    const capped = (me.capped ?? "").split(" ");
    const key = [me.level, me.skillPoints, me.shieldCardLevel, me.capped, ...STATS.map((s) => s[2](me)), ...cards.map(cardKey)].join();
    this.once.run("all", key, () => {
      const plus = (run: () => void, label: string, off = false) => {
        const b = button("+", "plus", run);
        b.disabled = me.skillPoints <= 0 || off;
        b.ariaLabel = label;
        return b;
      };
      const slot = (c: any, i: number) => {
        const el = h("div", "thumb", ...(c?.skill ? [cardElement(c)] : [h("div", "card none")]));
        el.dataset.slot = String(i);
        el.onpointerdown = (e) => { if (e.button === 0) this.hands.grab({ kind: "slot", index: i }, e.clientX, e.clientY); };
        return el;
      };
      this.el.replaceChildren(
        h("header", "", h("h2", "", `Level ${me.level}`),
          h("p", me.skillPoints > 0 ? "has" : "", me.skillPoints > 0 ? `${me.skillPoints} skill point${me.skillPoints > 1 ? "s" : ""} to spend` : "No skill points. Level up to earn one.")),
        h("div", "stats-list",
          ...STATS.map(([id, label, show, gain]) => h("div", "row", h("span", "", label), h("b", "", show(me)), h("small", "", capped.includes(id) ? "max" : gain), plus(() => this.send(6, { stat: id }), `Raise ${label}`, capped.includes(id)))),
          h("div", "row", h("span", "", "Shield recovery"), h("b", "", `Lv ${me.shieldCardLevel ?? 1}`), h("small", "", "faster"), plus(() => this.send(6, { stat: "shield" }), "Raise shield recovery", me.shieldCardLevel >= 10))),
        h("div", "upgrades", ...cards.map((c, i) => h("div", "upgrade", slot(c, i),
          h("div", "", h("b", "", c?.skill ? nameOf(c.skill) : "Empty slot"), h("span", "", c?.skill ? `Level ${c.level}${c.level >= 10 ? " (max)" : ""}` : "Equip a card here")),
          ...(c?.skill ? [plus(() => this.send(7, { slot: i }), `Upgrade card ${i + 1}`, c.level >= 10)] : [])))),
        closeButton(() => this.toggle(false)),
      );
    });
  }
}

const EFFECT: Record<string, string> = {
  damage_mult: "damage", crit_rate: "crit rate", crit_damage: "crit damage", move_speed_mult: "move speed", max_health_mult: "max health",
  defence: "defence", cooldown_reduction: "cooldown reduction", rarity_bias: "better rarity", drop_rate_mult: "drop rate",
  xp_mult: "XP from kills",
};
/** Mods that need more than "+20% of something". */
const SAYS: Record<string, (v: number, pct: string) => string> = {
  rarity_bias: (v) => `You: +${v.toFixed(0)} better rarity`,
  kill_heal: (_, pct) => `You: each kill heals ${pct} of your health`,
  elite_rate: (_, pct) => `Elites: ${pct} fewer kills until the next`,
  chest_count: (v) => `Map: ${v} more chest${v === 1 ? "" : "s"}`,
  boss_count: (v) => `Next map: ${v} boss${v === 1 ? "" : "es"}`,
  world_boss: () => `Next map: the domain of ${ENEMY_STATS[WORLD_BOSS].title}, a world boss`,
  enemy_count: (_, pct) => `Enemies: ${pct} more of them`,
  enemy_regen: (_, pct) => `Enemies: heal ${pct} of their health a second`,
  enemy_shield: (_, pct) => `Enemies: extra shield, ${pct} of their health`,
  elite_health: (_, pct) => `Elites and bosses: +${pct} max health`,
};
function modText(who: string, effect: string, v: number): string {
  // The small ones need their decimal
  const pct = `${v < 0.05 ? Math.round(v * 1000) / 10 : Math.round(v * 100)}%`;
  return SAYS[effect]?.(v, pct) ?? `${who}: +${pct} ${EFFECT[effect] ?? effect}`;
}

/** Everything that opens over the game: exit choice, death, co-op, load out, style. */
/** The way into the shop, with its sign. */
function shopSign(run: () => void): HTMLElement {
  const b = button("", "shop-sign", run);
  b.ariaLabel = "Shop";
  b.append(icon("shop"), h("span", "", h("strong", "", "Shop"), h("small", "", "The best cards, for gold")));
  return b;
}

export class Dialogs {
  readonly el = h("div", "modal");
  private kind = "";
  constructor(parent: HTMLElement) {
    parent.append(this.el);
  }
  get open(): string { return this.kind; }
  close(kind?: string): void {
    if (kind && kind !== this.kind) return;
    this.kind = "";
    this.el.className = "modal";
    this.el.replaceChildren();
  }
  show(kind: string, ...children: (Node | string)[]): void {
    this.kind = kind;
    this.el.className = `modal on ${kind}`;
    this.el.replaceChildren(...children);
  }

  offers(msg: any, pick: (index: number) => void, shop?: () => void): void {
    const choose = (i: number) => { this.close(); pick(i); };
    this.show("offers",
      h("h2", "", "Choose the next map"),
      h("div", "choices", ...(msg.offers ?? []).map((o: any) => {
        const b = button("", "choice", () => choose(o.index));
        b.append(
          h("strong", "", `${o.goodName} and ${o.badName}`),
          h("span", "good", modText("You", o.goodEffect, o.goodValue)),
          h("span", "bad", modText("Enemies", o.badEffect, o.badValue)),
          h("small", "", `Lasts ${o.durationMaps} map${o.durationMaps === 1 ? "" : "s"}`),
        );
        return b;
      })),
      ...(shop ? [shopSign(shop)] : []),
      h("div", "actions", button("No changes, just go", "btn", () => choose(-1)), button("Stay here", "btn quiet", () => this.close())),
    );
  }

  /** Asks first: a run cannot be taken up again. */
  leave(friends: boolean, go: () => void): void {
    this.show("leave",
      h("h2", "", "Leave the run?"),
      h("p", "", `Your level and your cards are lost. ${friends ? "Your friends fight on without you." : "The fight goes on while you read this."}`),
      h("div", "actions", button("Keep playing", "btn", () => this.close()), button("Back to the lobby", "btn quiet", () => { this.close(); go(); })));
  }

  death(back: () => void): void {
    this.show("death", h("h1", "", "You died"), button("Back to the lobby", "btn", () => { this.close(); back(); }));
  }

  coop(code: string, act: { create(): Promise<string>; join(code: string): Promise<void> }): void {
    const note = h("p", "note");
    const busy = async (run: () => Promise<void>) => {
      note.textContent = "Connecting…";
      try { await run(); } catch (e) { note.textContent = (e as Error).message; }
    };
    if (code) {
      this.show("coop", h("h2", "", "Your room code"), h("div", "code", code), h("p", "", "Friends enter this code here. Press Play when everyone is in."), h("div", "actions", button("Close", "btn", () => this.close())));
      return;
    }
    const input = h("input", "code");
    input.placeholder = "Code";
    input.maxLength = 8;
    input.ariaLabel = "Room code";
    input.autocomplete = "off";
    const join = () => busy(async () => { await act.join(input.value.trim().toUpperCase()); this.close(); });
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") join(); if (e.key === "Escape") this.close(); };
    this.show("coop",
      h("h2", "", "Play together"),
      h("div", "actions", button("Create a room", "btn", () => busy(async () => this.coop(await act.create(), act)))),
      h("div", "actions", input, button("Join", "btn", join)), note,
      h("div", "actions", button("Close", "btn quiet", () => this.close())));
  }

  style(): void {
    if (this.kind === "style") return this.close();
    const labels: Record<keyof Look, string> = { outline: "Outline", hatching: "Ink hatching", halftone: "Halftone dots", impactFrames: "Impact frames", shake: "Screen shake", grade: "Colour grade" };
    const rows = (Object.keys(labels) as (keyof Look)[]).map((k) => {
      const i = h("input");
      i.type = "range";
      i.min = "0";
      i.max = k === "impactFrames" ? "1" : "2";
      i.step = k === "impactFrames" ? "1" : "0.05";
      if (k === "grade") i.max = "1";
      i.value = String(look[k]);
      i.oninput = () => { look[k] = +i.value; saveLook(); };
      return h("label", "", h("span", "", labels[k]), i);
    });
    this.show("style", h("h2", "", "Style"), ...rows, h("div", "actions",
      button("Reset", "btn quiet", () => { Object.assign(look, LOOK_DEFAULTS); saveLook(); this.close(); this.style(); }),
      button("Close", "btn", () => this.close())));
  }
}
