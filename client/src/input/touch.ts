import { PHONE } from "../device";
import { h } from "../ui/dom";
import { icon } from "../ui/icons";

type Vec = { x: number; y: number };

/** One on-screen stick. It comes to the finger that starts it, and goes home when that finger lifts. */
class Stick {
  readonly el: HTMLElement;
  private knob = h("i");
  private finger = -1;
  private from: Vec = { x: 0, y: 0 };
  private reach = 1;
  /** Direction and strength up to 1, or null at rest. */
  value: Vec | null = null;

  constructor(cls: string) { this.el = h("div", `stick ${cls}`, this.knob); }
  get held(): boolean { return this.finger >= 0; }

  /** Is this inside the circle? */
  covers(e: PointerEvent): boolean {
    const r = this.el.getBoundingClientRect();
    return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) <= r.width / 2;
  }
  begin(e: PointerEvent): void {
    if (this.held) return;
    this.finger = e.pointerId;
    const r = this.el.getBoundingClientRect();
    this.reach = r.width * 0.42;
    this.from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!this.covers(e)) {
      this.el.style.translate = `${e.clientX - this.from.x}px ${e.clientY - this.from.y}px`;
      this.from = { x: e.clientX, y: e.clientY };
    }
    this.el.classList.add("on");
    this.move(e);
  }
  move(e: PointerEvent): void {
    if (e.pointerId !== this.finger) return;
    const [dx, dy] = [e.clientX - this.from.x, e.clientY - this.from.y];
    const k = 1 / Math.max(this.reach, Math.hypot(dx, dy));
    const v = { x: dx * k, y: dy * k };
    this.knob.style.translate = `${v.x * this.reach}px ${v.y * this.reach}px`;
    this.value = Math.hypot(v.x, v.y) > 0.22 ? v : null;
  }
  end(id = this.finger): void {
    if (id !== this.finger) return;
    this.finger = -1;
    this.value = null;
    this.knob.style.translate = "0 0";
    this.el.style.translate = "";
    this.el.classList.remove("on");
  }
}

/** How much of the screen, from the left, starts a walk. */
const WALK_ZONE = 0.4;
/** Dragging this far off a card aims it, in pixels. Back inside, the game aims again. */
const DRAG = 16;
type Shot = { slot: number; aim: Vec | null };
/** A card held this long is held on purpose, ms. */
const HOLD = 220;

/**
 * Fingers: the left of the screen to walk, the cards at the bottom right, and buttons for the bag
 * and the character on the minimap. Two fingers spread on the world: full screen. Pinched: back. A card goes off when the finger lets go of it, so
 * it can be aimed first. The cards are the HUD's own slots, moved by style.css.
 */
export class Touch {
  /** True while a finger is what the player last used. */
  using = false;
  private left = new Stick("walk");
  private cards = new Map<number, Shot & { x: number; y: number; at: number; /** Already went off while held. */ spent: boolean }>();
  private shots: Shot[] = [];

  /** The last fingers put down on the world itself. */
  private spread = new Map<number, Vec & { at: number }>();
  private apart = 0;
  private wish: boolean | null = null;
  private badge = h("b", "badge");

  constructor(root: HTMLElement, act: { bag(): void; sheet(): void; full(on: boolean): void }) {
    const corner = (cls: string, label: string, name: "bag" | "person") => {
      const b = h("button", `corner ${cls}`, icon(name));
      b.type = "button";
      b.ariaLabel = label;
      return b;
    };
    // Not onclick: that never comes while another finger is down
    const now = (b: HTMLElement, run: () => void) => { b.onpointerdown = (e) => { e.stopPropagation(); run(); }; return b; };
    const bag = now(corner("to-bag", "Inventory", "bag"), act.bag);
    bag.dataset.bag = "";
    root.prepend(h("div", "touch-ui", this.left.el));
    const sheet = now(corner("to-sheet", "Character", "person"), act.sheet);
    sheet.append(this.badge);
    root.append(bag, sheet, h("div", "turn-phone", "Turn your phone sideways"));
    this.use(PHONE);
    addEventListener("pointerdown", (e) => {
      this.use(e.pointerType === "touch");
      if (e.pointerType === "touch" && (e.target as Element).closest?.("#game") && !this.left.covers(e)) this.pinchDown(e);
    }, { capture: true });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.use(false);
      this.left.move(e);
      this.pinchMove(e);
      const c = this.cards.get(e.pointerId);
      if (!c) return;
      const [x, y] = [e.clientX - c.x, e.clientY - c.y];
      c.aim = Math.hypot(x, y) > DRAG ? { x, y } : null;
    });
    addEventListener("pointerup", (e) => {
      this.left.end(e.pointerId);
      // As the finger lifts: browsers refuse the full screen before that
      if (this.wish !== null) act.full(this.wish);
      this.pinchEnd(e);
      const c = this.cards.get(e.pointerId);
      if (c && !c.spent) this.shots.push({ slot: c.slot, aim: c.aim });
      this.cards.delete(e.pointerId);
    });
    addEventListener("pointercancel", (e) => { this.left.end(e.pointerId); this.pinchEnd(e); this.cards.delete(e.pointerId); });
    addEventListener("blur", () => this.release());
  }

  /** Two fingers put down on the world, off the stick, at nearly the same time. */
  private pinchDown(e: PointerEvent): void {
    const now = performance.now();
    this.spread.set(e.pointerId, { x: e.clientX, y: e.clientY, at: now });
    const [a, b] = [...this.spread.values()];
    if (this.spread.size !== 2 || Math.abs(a.at - b.at) > 350) return;
    this.apart = Math.max(30, Math.hypot(a.x - b.x, a.y - b.y));
    for (const id of this.spread.keys()) this.left.end(id);
  }
  private pinchMove(e: PointerEvent): void {
    const f = this.spread.get(e.pointerId);
    if (!f) return;
    [f.x, f.y] = [e.clientX, e.clientY];
    if (!this.apart) return;
    const [a, b] = [...this.spread.values()];
    const k = Math.hypot(a.x - b.x, a.y - b.y) / this.apart;
    this.wish = k > 1.25 ? true : k < 0.8 ? false : null;
  }
  private pinchEnd(e: PointerEvent): void {
    if (!this.spread.delete(e.pointerId)) return;
    this.apart = 0;
    this.wish = null;
  }

  use(on: boolean): void {
    if (this.using === on) return;
    this.using = on;
    document.body.classList.toggle("touch", on);
    if (!on) this.release();
  }
  /** Let go of everything without using it, e.g. when a window opens. */
  release(): void {
    this.left.end();
    this.cards.clear();
    this.shots.length = 0;
  }

  /** Skill points to spend, on the character button. */
  points(n: number): void {
    this.badge.textContent = n > 9 ? "9+" : String(n);
    this.badge.classList.toggle("on", n > 0);
  }

  /** Is this finger on the stick itself? Then nothing under it gets the touch. */
  onStick(e: PointerEvent): boolean { return this.left.covers(e); }
  /** A finger on the world, on nothing else: on the left it starts to walk. */
  walk(e: PointerEvent): boolean {
    if (this.apart || (!this.left.covers(e) && e.clientX > innerWidth * WALK_ZONE)) return false;
    this.left.begin(e);
    return true;
  }
  press(slot: number, e: PointerEvent): void { this.cards.set(e.pointerId, { slot, x: e.clientX, y: e.clientY, aim: null, at: performance.now(), spent: false }); }

  get move(): Vec { return this.left.value ?? { x: 0, y: 0 }; }
  /** The card being aimed right now. */
  get aiming(): { slot: number; aim: Vec } | null {
    for (const { slot, aim } of this.cards.values()) if (aim) return { slot, aim };
    return null;
  }
  /** The slot under a finger, or -1. */
  get holding(): number { return this.cards.values().next().value?.slot ?? -1; }
  /** Is a finger still on this card? */
  holds(slot: number): boolean { return [...this.cards.values()].some((c) => c.slot === slot); }
  /** The card a finger has rested on for a while, or null. `use` it, and letting go does nothing more. */
  get rested(): (Shot & { use(): void }) | null {
    const now = performance.now();
    for (const c of this.cards.values()) if (!c.spent && now - c.at > HOLD) return { slot: c.slot, aim: c.aim, use: () => { c.spent = true; } };
    return null;
  }
  /** Cards let go since the last frame. */
  take(): Shot[] { return this.shots.splice(0); }
}
