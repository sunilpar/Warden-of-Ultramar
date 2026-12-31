import { formatModLine, getCardModDisplay } from "@client/config/cardMods";
import { asRarity, cardFrameForLevel, RARITY_COLORS, RARITY_NAMES, rarityBaseFrame, SKILL_CARDS, type SkillId } from "@client/config/skillDefs";
import { arrive, leave, pin } from "./flight";
import { h } from "./dom";
import { skillFacts } from "./facts";

export type Where = { kind: "slot"; index: number } | { kind: "inv"; index: number } | { kind: "ground"; id: string };

const css = (n: number) => "#" + n.toString(16).padStart(6, "0");
/** This client's own card paintings, laid out like the shared sheet: npm run cards. */
export const CARD_SHEET = "/ink/cards.webp";
const face = (frame: number) => `background-image:url("${CARD_SHEET}");background-position:${((frame % 9) / 8) * 100}% ${(Math.floor(frame / 9) / 3) * 100}%`;
export const nameOf = (skill: string) => (SKILL_CARDS as any)[skill]?.title ?? skill[0].toUpperCase() + skill.slice(1);

export const rarityColor = (c: any): string => css(RARITY_COLORS[asRarity(c?.rarity)]);
export const cardKey = (c: any): string => (c?.skill ? `${c.skill}|${c.level}|${c.rarity}|${[...(c.modIds ?? [])].join()}` : "");

export function cardElement(c: any): HTMLElement {
  const rarity = asRarity(c.rarity);
  const art = h("div", "card-face");
  art.style.cssText = face(cardFrameForLevel(c.skill as SkillId, c.level));
  const border = h("div", "card-face");
  border.style.cssText = face(rarityBaseFrame(rarity));
  const el = h("div", "card", art, border, h("b", "card-level", String(c.level)));
  el.style.setProperty("--rarity", css(RARITY_COLORS[rarity]));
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
/** Time to move from the loot to the button beside it, ms. */
const LINGER = 220;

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

const BAG_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7V5a4 4 0 0 1 8 0v2h1a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9a3 3 0 0 1 3-3zm2 0h4V5a2 2 0 0 0-4 0zm1 4v2H9v2h2v2h2v-2h2v-2h-2v-2z" fill="currentColor" fill-rule="evenodd"/></svg>';

export interface Loot { id: string; /** Can be taken now. */ near: boolean; /** Out of reach. */ far: boolean; /** Middle of the card on screen. */ x: number; y: number }
interface Tip { card: any; hint: string; x: number; y: number; loot?: Loot; brief?: boolean }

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
  private stashButton = h("button", "stash");
  private shown = "";
  private lootId = "";
  /** The loot the mouse rests on, before its description opens. */
  over = "";
  private overSince = 0;
  private awaySince = 0;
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
      /** Held over a place, to show what would move where. Null when let go. */
      preview(from: Where | null, to: Where | null): void;
    },
  ) {
    this.stashButton.type = "button";
    this.stashButton.ariaLabel = "Add to inventory";
    this.stashButton.innerHTML = BAG_ICON;
    this.stashButton.append(h("span", "", keyCap("RIGHT CLICK", "A"), "Add to inventory"));
    // A finger answers on the way down: no click comes while another finger is on a stick
    this.stashButton.onpointerdown = (e) => { if (e.pointerType === "touch" && this.lootId) act.stash(this.lootId); };
    this.stashButton.onclick = (e) => { this.stashButton.blur(); if ((e as PointerEvent).pointerType !== "touch" && this.lootId) act.stash(this.lootId); };
    this.tip.onpointerdown = (e) => { if (e.button === 2 && this.lootId && !this.stashButton.disabled) act.stash(this.lootId); };
    root.append(this.tip);
    addEventListener("pointermove", (e) => { this.under_ = e.target as Element; this.askedAt = performance.now(); }, { capture: true, passive: true });
    addEventListener("pointerdown", (e) => { this.lastDown = { id: e.pointerId, touch: e.pointerType === "touch" }; }, { capture: true });
    addEventListener("pointermove", (e) => {
      if (!this.from || e.pointerId !== this.pointer) return;
      if (!this.ghost && Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > (this.lastDown.touch ? 12 : 6)) {
        this.stopReading();
        const c = this.cardAt(this.from);
        if (!c?.skill) return void (this.from = null);
        this.ghost = h("div", "drag", cardElement(c));
        document.body.append(this.ghost);
        document.body.classList.add("holding");
      }
      if (!this.ghost) return;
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
      if (!this.ghost) {
        const read = this.read;
        this.cancel();
        return read ? undefined : act.click(from);
      }
      const to = this.hit(e.clientX, e.clientY);
      if (to) pin(cardKey(this.cardAt(from)), this.ghost.getBoundingClientRect());
      this.cancel();
      act.drop(from, to, e.clientX, e.clientY);
    });
    addEventListener("pointercancel", (e) => { if (e.pointerId === this.pointer) this.cancel(); });
    addEventListener("blur", () => this.cancel());
  }

  get dragging(): boolean { return !!this.from; }
  /** The loot a finger is on, before it is let go or dragged. */
  get touching(): string { return this.lastDown.touch && this.from?.kind === "ground" && !this.ghost ? this.from.id : ""; }
  /** The loot the tooltip is about. */
  get loot(): string { return this.lootId; }

  private stopReading(): void {
    clearTimeout(this.reading);
    if (this.read) { this.read = false; this.show(null); }
  }
  private cancel(): void {
    this.stopReading();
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
    if (!this.cardAt(from)?.skill) return;
    this.from = from;
    this.start = { x, y };
    this.pointer = this.lastDown.id;
    clearTimeout(this.reading);
    // Touching loot is meant: it is taken as the finger lifts, however long that took. Only owned cards can be read by holding
    if (this.lastDown.touch && from.kind !== "ground") this.reading = window.setTimeout(() => {
      if (!this.from || this.ghost) return;
      this.read = true;
      this.show({ card: this.cardAt(from), hint: "", x, y });
    }, 350);
  }

  /** Mouse: called every frame, since loot can move under a mouse that stands still. */
  hover(x: number, y: number, busy: boolean): void {
    if (this.ghost) return this.show(null);
    const now = performance.now();
    const over = this.under(x, y, now);
    // Stay open while the mouse goes from the loot to the button
    if (this.lootId && over?.closest(".tip")) {
      this.awaySince = now;
      return this.showLoot(this.lootAt(x, y, this.lootId));
    }
    const at = this.hit(x, y, over);
    if (at) {
      this.over = "";
      const hint = (over as HTMLElement).closest(".bag") ? "Click for options, or drag it to a slot." : "Equipped. Drag to move it.";
      return this.show({ card: this.cardAt(at), hint, x, y });
    }
    const loot = over?.closest("#game") ? this.lootAt(x, y) : null;
    if ((loot?.id ?? "") !== this.over) { this.over = loot?.id ?? ""; this.overSince = now; }
    if (loot && loot.id === this.lootId) { this.awaySince = now; return this.showLoot(loot); }
    if (busy) this.overSince = now; // fighting, not reading
    if (loot && now - this.overSince >= READ_AFTER) { this.awaySince = now; return this.showLoot(loot); }
    if (this.lootId && !busy && now - this.awaySince < LINGER) return this.showLoot(this.lootAt(x, y, this.lootId));
    this.show(null);
  }

  showLoot(loot: Loot | null, brief = false): void {
    if (!loot) return this.show(null);
    this.show({ card: this.cardAt({ kind: "ground", id: loot.id }), hint: loot.near ? "" : "Move closer to pick it up.", x: loot.x, y: loot.y, loot, brief });
  }

  /** Controller: beside the chosen item of a panel. */
  showBeside(el: HTMLElement, card: any): void {
    const r = el.getBoundingClientRect();
    this.show({ card, hint: "", x: r.left - 10, y: r.top + r.height / 2 });
  }

  private under_: Element | null = null;
  private askedAt = 0;
  /** What the mouse is on. Mouse events say so for free; asking the page is slow, so only now and then. */
  private under(x: number, y: number, now: number): Element | null {
    if (now - this.askedAt > 300 || !this.under_?.isConnected) {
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
    this.lootId = (c && t?.loot?.id) || "";
    const key = c ? [cardKey(c), [...(c.modValues ?? [])].join(), t!.hint, this.lootId, t!.loot?.near, t!.brief, this.touching, me?.attack, me?.critRate, me?.maxHealth, me?.maxShield].join("|") : "";
    if (key !== this.shown) {
      this.shown = key;
      this.tip.className = `tip${key ? " on" : ""}${this.lootId ? " loot" : ""}${t?.brief ? " brief" : ""}${this.touching ? " held" : ""}`;
      if (c) {
        const text = cardText(c, me);
        if (t!.hint) text.append(h("small", "", t!.hint));
        this.tip.style.setProperty("--rarity", css(RARITY_COLORS[asRarity(c.rarity)]));
        this.stashButton.disabled = !t!.loot?.near;
        this.tip.replaceChildren(cardElement(c), text, ...(this.lootId ? [this.stashButton] : []));
      }
    }
    if (!c) return;
    const { x, y } = t!;
    const r = this.tip.getBoundingClientRect();
    if (this.lootId && this.lastDown.touch) {
      // Fingers: above the loot
      const u = Math.min(innerWidth * 0.0125, innerHeight * 0.025);
      const above = y - r.height - u * 3;
      // No room above or below: beside it, clear of the finger and of the cards on the right
      const beside = above < 8 && y + u * 3 + r.height > innerHeight - 8;
      const left = !beside ? x - r.width / 2 : x - r.width - u * 6 > 8 ? x - r.width - u * 6 : x + u * 6;
      this.tip.style.left = `${Math.max(8, Math.min(innerWidth - 8 - r.width, left))}px`;
      this.tip.style.top = `${beside ? Math.max(8, Math.min(innerHeight - 8 - r.height, y - r.height / 2)) : above > 8 ? above : y + u * 3}px`;
      return;
    }
    const gap = this.lootId ? 26 : 22;
    const left = x + gap + r.width > innerWidth - 8 ? x - r.width - gap : x + gap;
    this.tip.style.left = `${Math.max(8, left)}px`;
    // Over the HUD it goes above the slots instead of covering them
    const hud = document.elementFromPoint(x, y)?.closest(".hud")?.getBoundingClientRect().top ?? innerHeight;
    this.tip.style.top = `${Math.max(8, Math.min(hud - r.height - 8, y - r.height * 0.6))}px`;
  }
}
