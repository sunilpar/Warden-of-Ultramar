import { formatModLine, getCardModDisplay } from "../config/cardMods";
import { asRarity, cardFrameForLevel, RARITY_COLORS, RARITY_NAMES, rarityBaseFrame, SKILL_CARDS, type SkillId } from "../config/skillDefs";
import { cardWorth } from "@server/config/gold";
import { arrive, leave, pin } from "./flight";
import { h } from "./dom";
import { icon } from "./icons";
import { skillFacts } from "./facts";
import { LootCard } from "./lootcard";

export type Where = { kind: "slot"; index: number } | { kind: "inv"; index: number } | { kind: "ground"; id: string };

const css = (n: number) => "#" + n.toString(16).padStart(6, "0");
/** This client's own card paintings, laid out like the shared sheet: npm run cards. */
export const CARD_SHEET = "/ink/cards.webp";
export const CARD_ROWS = 5;
/** Skills newer than the shared sheet. Their paintings are in a fifth row: three base cards, then three upgraded ones. */
const NEWER = ["sword", "bash", "servo"];
export function artFrame(skill: string, level: number): number {
  const shared = cardFrameForLevel(skill as SkillId, level);
  const at = NEWER.indexOf(skill);
  return at < 0 ? shared : 4 * 9 + at + (shared >= 3 * 9 ? NEWER.length : 0);
}
const face = (frame: number) => `background-image:url("${CARD_SHEET}");background-position:${((frame % 9) / 8) * 100}% ${(Math.floor(frame / 9) / (CARD_ROWS - 1)) * 100}%`;
export const nameOf = (skill: string) => (SKILL_CARDS as any)[skill]?.title ?? skill[0].toUpperCase() + skill.slice(1);

export const rarityColor = (c: any): string => css(RARITY_COLORS[asRarity(c?.rarity)]);
export const cardKey = (c: any): string => (c?.skill ? `${c.skill}|${c.level}|${c.rarity}|${[...(c.modIds ?? [])].join()}` : "");

export function cardElement(c: any): HTMLElement {
  const rarity = asRarity(c.rarity);
  const art = h("div", "card-face");
  art.style.cssText = face(artFrame(c.skill, c.level));
  const border = h("div", "card-face");
  border.style.cssText = face(rarityBaseFrame(rarity));
  const el = h("div", "card", art, border, h("b", "card-level", String(c.level)), worthOf(c));
  el.style.setProperty("--rarity", css(RARITY_COLORS[rarity]));
  return el;
}

/** An amount of gold, with its coin. */
export const gold = (n: number): HTMLElement => h("span", "gold", icon("coin"), n.toLocaleString("en-US"));
/** What the shop pays for this card. On the corner of every card the player can look through. */
export function worthOf(c: any): HTMLElement {
  const el = gold(cardWorth(c));
  el.classList.add("worth");
  return el;
}

/** Name, numbers and bonuses of a card, for the tooltip and the equip screen. */
export function cardText(c: any, me: any): HTMLElement {
  const rarity = asRarity(c.rarity);
  const mods = [...(c.modIds ?? [])].map((id: string, i: number) => {
    const d = getCardModDisplay(id);
    const li = h("li", "", formatModLine(d, c.modValues?.[i]));
    li.style.color = d.color;
    return li;
  });
  const el = h("div", "card-text",
    h("strong", "", nameOf(c.skill)),
    h("em", "", `${RARITY_NAMES[rarity]} · Level ${c.level}`),
    h("p", "", (SKILL_CARDS as any)[c.skill]?.description ?? ""),
    h("dl", "", ...skillFacts(c.skill, c.level, me).flatMap(([k, v]) => [h("dt", "", k), h("dd", "", v)])),
    ...(mods.length ? [h("ul", "", ...mods)] : []));
  el.style.setProperty("--rarity", css(RARITY_COLORS[rarity]));
  return el;
}

/** A key cap that shows the keyboard or the controller button, whichever is in use. */
export function keyCap(key: string, pad: string): HTMLElement {
  const k = h("kbd");
  k.dataset.key = key;
  k.dataset.pad = pad;
  return k;
}

/** Loot is read on purpose: the mouse rests on it this long first, ms. */
const READ_AFTER = 400;
/** Time to move from the loot to its description under the minimap, ms. */
const LINGER = 2500;
/** How long a card opened with the browse key stays, ms. */
const BROWSE_LINGER = 6000;

/** Put a card in its place on screen, and let it glide there from where it was. */
export function deal(box: HTMLElement, c: any, ...extra: Node[]): void {
  const old = box.querySelector<HTMLElement>(":scope > .card");
  if (old) leave(old);
  if (!c?.skill) return box.replaceChildren();
  const el = cardElement(c);
  el.dataset.key = cardKey(c);
  box.replaceChildren(el, ...extra);
  arrive(el);
}

export interface Loot { id: string; /** Fresh loot cannot be taken for a moment. */ ready: boolean; distance: number }
/** Loot this far off can still be read, and what can be read can be taken, world units. */
export const READ_RANGE = 760;
interface Tip { card: any; hint: string; x: number; y: number }

/** Where a card can be put down. */
const PLACES = "[data-slot],[data-inv],[data-bag]";
/** First empty place in the bag, or -1. */
export const freeSpot = (me: any): number => Array.from({ length: 20 }, (_, i) => i).find((i) => !me?.inventorySlots?.[i]?.skill) ?? -1;

/** Drag and drop plus the tooltip, shared by the HUD, the panels and loot on the ground. */
export class CardHands {
  private ghost: HTMLElement | null = null;
  private from: Where | null = null;
  private start = { x: 0, y: 0 };
  private tip = h("div", "tip");
  private panel: LootCard;
  private shown = "";
  private lootId = "";
  /** Picked up with "Equip now": it follows the mouse, or waits over the hand, until it gets a place. */
  private carried = false;
  /** The slot a controller has chosen for it. */
  pick = 0;
  /** The loot the mouse rests on, before its description opens. */
  over = "";
  private overSince = 0;
  private awaySince = 0;
  /** Where the card being read stands among those nearby, and which way the last step went. */
  among = { at: 0, of: 1, by: 1 };
  private target: HTMLElement | null = null;
  /** The finger or mouse that holds the card: others must not move it. */
  private pointer = 0;
  private lastDown = { id: 0, touch: false };
  private reading = 0;
  /** A finger rests on a card: its description stays open until it lifts. */
  read = false;

  constructor(
    root: HTMLElement,
    private cardAt: (w: Where) => any,
    /** The card lying in the world under the mouse, or the one with this id. */
    private lootAt: (x: number, y: number, id?: string) => Loot | null,
    private me: () => any,
    private act: {
      drop(from: Where, to: Where | null, x: number, y: number): void;
      /** Pressed and let go without dragging. */
      click(on: Where): void;
      stash(id: string): void;
      /** The description of this card was closed by hand. */
      dismiss(id: string): void;
      /** Go to the next card nearby, or the one before. */
      browse(by: number): void;
      /** Held over a place, to show what would move where. Null when let go. */
      preview(from: Where | null, to: Where | null): void;
    },
  ) {
    this.panel = new LootCard(root, {
      equip: () => (this.carried ? this.cancel() : this.carry(this.lootId)),
      stash: () => this.lootId && act.stash(this.lootId),
      browse: (by) => act.browse(by),
      close: () => { act.dismiss(this.lootId); this.cancel(); this.lootId = ""; },
    });
    root.append(this.tip);
    addEventListener("pointermove", (e) => { this.under_ = e.target as Element; this.askedAt = performance.now(); }, { capture: true, passive: true });
    addEventListener("pointerdown", (e) => {
      this.lastDown = { id: e.pointerId, touch: e.pointerType === "touch" };
      if (this.carried) this.putDown(e);
    }, { capture: true });
    addEventListener("pointermove", (e) => {
      if (!this.from || (e.pointerId !== this.pointer && !(this.carried && e.pointerType === "mouse"))) return;
      if (!this.ghost && Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > (this.lastDown.touch ? 12 : 6)) {
        this.stopReading();
        const c = this.cardAt(this.from);
        if (!c?.skill) return void (this.from = null);
        this.lift(c);
      }
      if (!this.ghost) return;
      this.ghost.classList.remove("home");
      this.ghost.style.translate = `${e.clientX}px ${e.clientY}px`;
      const to = this.hit(e.clientX, e.clientY);
      const el = to && document.elementFromPoint(e.clientX, e.clientY)!.closest<HTMLElement>(PLACES);
      if (el === this.target) return;
      this.aim(el);
      act.preview(this.from, to);
    });
    addEventListener("pointerup", (e) => {
      const from = this.from;
      if (!from || e.pointerId !== this.pointer) return;
      if (this.carried) {
        // Let go over a card: that is the place. Anywhere else it goes back over the hand
        const to = this.hit(e.clientX, e.clientY);
        this.pointer = -1;
        return to ? this.place(to) : this.home();
      }
      if (!this.ghost) {
        const read = this.read;
        this.cancel();
        return read ? undefined : act.click(from);
      }
      const to = this.hit(e.clientX, e.clientY);
      if (to) this.place(to);
      else { this.cancel(); act.drop(from, null, e.clientX, e.clientY); }
    });
    addEventListener("pointercancel", (e) => { if (e.pointerId === this.pointer) this.carried ? this.home() : this.cancel(); });
    addEventListener("blur", () => this.cancel());
  }

  get dragging(): boolean { return !!this.from; }
  get carrying(): boolean { return this.carried; }

  /** Take a card from the ground in hand: the next slot chosen gets it. */
  carry(id: string): void {
    const c = this.cardAt({ kind: "ground", id });
    if (!c?.skill || this.from) return;
    const start = this.panel.art;
    this.lootId = id;
    this.from = { kind: "ground", id };
    this.carried = true;
    this.pointer = -1;
    this.lift(c);
    // Start where it most likely goes: over the same skill, else an empty place
    const mine = [...(this.me()?.equippedSlots ?? [])];
    const same = mine.findIndex((s: any) => s?.skill === c.skill);
    this.pick = Math.max(0, same >= 0 ? same : mine.findIndex((s: any) => !s?.skill));
    document.body.classList.add("carrying");
    if (this.lastDown.touch || document.body.classList.contains("pad")) {
      if (start) this.ghost!.style.translate = `${start.left + start.width / 2}px ${start.bottom}px`;
      void this.ghost!.offsetWidth;
      this.home();
    } else this.ghost!.style.translate = `${this.start.x}px ${this.start.y}px`;
  }
  /** Give the held card its place. */
  place(to: Where): void {
    const from = this.from;
    if (!from || !this.ghost) return;
    const r = this.ghost.getBoundingClientRect();
    pin(cardKey(this.cardAt(from)), r);
    this.cancel();
    this.act.drop(from, to, r.left, r.top);
  }
  /** Fingers and controllers have no pointer: the card waits above the hand. */
  private home(): void {
    if (document.body.classList.contains("pad")) return this.choose(this.pick);
    const slot = document.querySelector('[data-slot="1"]')?.getBoundingClientRect();
    if (!slot || !this.ghost) return;
    this.ghost.classList.add("home");
    this.ghost.style.translate = `${slot.left + slot.width / 2}px ${slot.top}px`;
    this.aim(null);
    this.act.preview(null, null);
  }
  /** Controller: hold the card over this slot, the old one makes room. */
  choose(i: number): void {
    this.pick = (i + 5) % 5;
    const el = document.querySelector<HTMLElement>(`[data-slot="${this.pick}"]`);
    if (!el || !this.ghost) return;
    const r = el.getBoundingClientRect();
    this.ghost.classList.add("home");
    this.ghost.style.translate = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    this.aim(el);
    this.act.preview(this.from, { kind: "slot", index: this.pick });
  }
  /** A press while a card is carried. Nothing else may see it, except walking and the panel's own buttons. */
  private putDown(e: PointerEvent): void {
    const on = e.target as Element;
    if (on.closest(".loot-card")) return;
    if (e.pointerType === "touch") {
      if (on.closest("#game") && e.clientX < innerWidth * 0.4) return;
      this.pointer = e.pointerId;
      this.act.preview(this.from, this.hit(e.clientX, e.clientY));
      return e.stopPropagation();
    }
    e.stopPropagation();
    const to = e.button === 0 ? this.hit(e.clientX, e.clientY) : null;
    if (to) this.place(to);
    else this.cancel();
  }
  private lift(c: any): void {
    this.ghost = h("div", "drag", cardElement(c));
    document.body.append(this.ghost);
    document.body.classList.add("holding");
  }

  /** The loot the panel is about. */
  get loot(): string { return this.lootId; }

  private stopReading(): void {
    clearTimeout(this.reading);
    if (this.read) { this.read = false; this.show(null); }
  }
  /** Let go of whatever is held, without doing anything with it. */
  cancel(): void {
    this.stopReading();
    this.carried = false;
    document.body.classList.remove("carrying");
    this.ghost?.remove();
    this.ghost = this.from = null;
    this.aim(null);
    document.body.classList.remove("holding");
    this.act.preview(null, null);
  }
  private aim(el: HTMLElement | null): void {
    this.target?.classList.remove("target");
    el?.classList.add("target");
    this.target = el;
  }

  grab(from: Where, x: number, y: number): void {
    if (this.carried || !this.cardAt(from)?.skill) return;
    this.from = from;
    this.start = { x, y };
    this.pointer = this.lastDown.id;
    clearTimeout(this.reading);
    if (this.lastDown.touch && from.kind !== "ground") this.reading = window.setTimeout(() => {
      if (!this.from || this.ghost) return;
      this.read = true;
      this.show({ card: this.cardAt(from), hint: "", x, y });
    }, 350);
  }

  /** Mouse: called every frame, since loot can move under a mouse that stands still. */
  hover(x: number, y: number, busy: boolean): void {
    this.start = this.from && !this.carried ? this.start : { x, y };
    if (this.ghost) { this.show(null); return this.look(this.lootId); }
    const now = performance.now();
    const over = this.under(x, y, now, busy);
    const at = over?.closest(".loot-card") ? null : this.hit(x, y, over);
    const hint = at && (over!.closest(".bag") ? "Click for options, or drag it to a slot." : "Equipped. Drag to move it.");
    this.show(at ? { card: this.cardAt(at), hint: hint!, x, y } : null);

    const loot = over?.closest("#game") ? this.lootAt(x, y) : null;
    if ((loot?.id ?? "") !== this.over) { this.over = loot?.id ?? ""; this.overSince = now; }
    if (busy && loot?.id !== this.lootId) this.overSince = now; // fighting, not reading
    if (loot && (loot.id === this.lootId || now - this.overSince >= READ_AFTER)) { this.lootId = loot.id; this.awaySince = now; }
    // It stays while the mouse goes over to it, and as long as the mouse is on it
    else if (over?.closest(".loot-card")) this.awaySince = now;
    else if (busy || now - this.awaySince > LINGER) this.lootId = "";
    this.look(this.lootId);
  }

  /** Read this one without pointing at it. With a mouse it closes by itself after a while, or with the first shot. */
  open(id: string): void {
    this.lootId = id;
    this.awaySince = performance.now() + BROWSE_LINGER - LINGER;
  }

  /** Describe this card from the ground under the minimap. Called every frame. */
  look(id: string): void {
    const loot = id ? this.lootAt(0, 0, id) : null;
    this.lootId = loot && loot.distance < READ_RANGE ? id : "";
    if (this.carried && !loot) this.cancel();
    this.panel.show(this.lootId ? loot : null, this.lootId ? this.cardAt({ kind: "ground", id }) : null, this.me(), this.carried, freeSpot(this.me()) < 0, this.among);
  }

  /** Controller: the chosen card of a panel, next to the panel so that it hides no other. */
  showBeside(el: HTMLElement, panel: HTMLElement, card: any): void {
    const r = el.getBoundingClientRect();
    this.show({ card, hint: "", x: panel.getBoundingClientRect().right - 12, y: r.top + r.height / 2 });
  }

  private under_: Element | null = null;
  private askedAt = 0;
  /** What the mouse is on. Mouse events say so for free; asking the page is slow, so only now and then, and never while a button is held: in a fight that would be a hitch three times a second. */
  private under(x: number, y: number, now: number, busy: boolean): Element | null {
    if (!this.under_?.isConnected || (!busy && now - this.askedAt > 300)) {
      this.askedAt = now;
      this.under_ = document.elementFromPoint(x, y);
    }
    return this.under_;
  }

  private hit(x: number, y: number, on = document.elementFromPoint(x, y)): Where | null {
    const el = on?.closest<HTMLElement>(PLACES);
    if (!el) return null;
    if (el.dataset.bag !== undefined) return { kind: "inv", index: freeSpot(this.me()) };
    return el.dataset.slot ? { kind: "slot", index: +el.dataset.slot } : { kind: "inv", index: +el.dataset.inv! };
  }

  show(t: Tip | null): void {
    const me = this.me();
    const c = t?.card?.skill ? t.card : null;
    const key = c ? [cardKey(c), [...(c.modValues ?? [])].join(), t!.hint, me?.attack, me?.critRate, me?.maxHealth, me?.maxShield].join("|") : "";
    if (key !== this.shown) {
      this.shown = key;
      this.tip.className = key ? "tip on" : "tip";
      if (c) {
        const text = cardText(c, me);
        if (t!.hint) text.append(h("small", "", t!.hint));
        this.tip.style.setProperty("--rarity", css(RARITY_COLORS[asRarity(c.rarity)]));
        this.tip.replaceChildren(cardElement(c), text);
      }
    }
    if (!c) return;
    const { x, y } = t!;
    const r = this.tip.getBoundingClientRect();
    const gap = 22;
    const left = x + gap + r.width > innerWidth - 8 ? x - r.width - gap : x + gap;
    this.tip.style.left = `${Math.max(8, left)}px`;
    // Over the HUD it goes above the slots instead of covering them
    const hud = document.elementFromPoint(x, y)?.closest(".hud")?.getBoundingClientRect().top ?? innerHeight;
    this.tip.style.top = `${Math.max(8, Math.min(hud - r.height - 8, y - r.height * 0.6))}px`;
  }
}
