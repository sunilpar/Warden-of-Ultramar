/** Xbox button numbers in the browser's standard layout. */
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, Up: 12, Down: 13, Left: 14, Right: 15 } as const;

/** Card slot -> button: left click, right click, space, 1, 2. */
export const SLOT_BUTTONS = [BTN.RB, BTN.RT, BTN.B, BTN.X, BTN.Y];

const MOVE_DEAD = 0.28;
const AIM_DEAD = 0.25;
/** Aim turning speed, radians per second, at a light push and at full tilt. */
const TURN_SLOW = 1.4;
const TURN_FAST = 6.5;
/** How softly the aim eases into its target. Lower is lazier. */
const TURN_EASE = 8;
/** Held direction in a menu: wait, then repeat, ms. */
const FIRST = 340;
const REPEAT = 130;

/** A stick as WASD: the server moves in eight directions. */
export function eightWay({ x, y }: { x: number; y: number }) {
  const a = Math.round(Math.atan2(y, x) / (Math.PI / 4));
  const on = !!(x || y);
  return { right: on && Math.abs(a) <= 1, left: on && Math.abs(a) >= 3, down: on && a >= 1 && a <= 3, up: on && a <= -1 && a >= -3 };
}

/** Reads the first connected controller once per frame. */
export class Pad {
  /** True while the controller is what the player last touched. */
  using = false;
  move = { x: 0, y: 0 };
  /** Right stick direction, or null at rest. */
  aim: { x: number; y: number } | null = null;
  private now: boolean[] = [];
  private before: boolean[] = [];
  /** Buttons that opened or answered a menu must be let go before they act again. */
  private spent = new Set<number>();
  private nav = { x: 0, y: 0, at: 0 };

  constructor() {
    const off = () => this.use(false);
    addEventListener("keydown", off);
    addEventListener("pointerdown", off);
    addEventListener("pointermove", (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) off(); });
  }

  private use(on: boolean): void {
    if (this.using === on) return;
    this.using = on;
    document.body.classList.toggle("pad", on);
  }

  poll(): void {
    const g = document.hasFocus() ? [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === "standard") : null;
    this.before = this.now;
    this.now = g ? g.buttons.map((b) => b.pressed || b.value > 0.4) : [];
    const stick = (i: number, dead: number) => {
      const [x, y] = [g?.axes[i] ?? 0, g?.axes[i + 1] ?? 0];
      return Math.hypot(x, y) > dead ? { x, y } : null;
    };
    this.move = stick(0, MOVE_DEAD) ?? { x: 0, y: 0 };
    this.aim = stick(2, AIM_DEAD);
    for (const b of this.spent) if (!this.now[b]) this.spent.delete(b);
    if (this.aim || this.move.x || this.move.y || this.now.some(Boolean)) this.use(true);
  }

  held(b: number): boolean { return !!this.now[b] && !this.spent.has(b); }
  pressed(b: number): boolean { return this.held(b) && !this.before[b]; }
  /** Pressed, and used up: nothing else sees this press. */
  take(b: number): boolean {
    if (!this.pressed(b)) return false;
    this.spent.add(b);
    return true;
  }
  /** Ignore everything held right now until it is released. */
  release(): void { this.now.forEach((on, b) => on && this.spent.add(b)); }

  get keys() { return eightWay(this.move); }

  /** One menu step from the D-pad or left stick, with repeat while held. */
  step(time: number): { x: number; y: number } | null {
    const { x: mx, y: my } = this.move;
    const strong = Math.hypot(mx, my) > 0.55;
    const wide = Math.abs(mx) >= Math.abs(my);
    const x = this.now[BTN.Right] ? 1 : this.now[BTN.Left] ? -1 : strong && wide ? Math.sign(mx) : 0;
    const y = x ? 0 : this.now[BTN.Down] ? 1 : this.now[BTN.Up] ? -1 : strong && !wide ? Math.sign(my) : 0;
    const n = this.nav;
    if (!x && !y) { n.x = n.y = 0; return null; }
    const fresh = x !== n.x || y !== n.y;
    if (!fresh && time < n.at) return null;
    Object.assign(n, { x, y, at: time + (fresh ? FIRST : REPEAT) });
    return { x, y };
  }
}

/** One frame of aiming: swings toward the stick, slowly for a light push. */
export function turnAim(from: number, stick: { x: number; y: number }, dt: number): number {
  const push = Math.min(1, Math.max(0, (Math.hypot(stick.x, stick.y) - AIM_DEAD) / (0.95 - AIM_DEAD)));
  const off = Math.atan2(Math.sin(Math.atan2(stick.y, stick.x) - from), Math.cos(Math.atan2(stick.y, stick.x) - from));
  const most = (TURN_SLOW + (TURN_FAST - TURN_SLOW) * push * push) * dt;
  return from + Math.max(-most, Math.min(most, off * (1 - Math.exp(-TURN_EASE * dt))));
}

/** Which button of an open menu the controller is on. */
export class PadFocus {
  private name = "";
  private at = { x: 0, y: 0 };
  private marked: HTMLElement | null = null;

  /** Keeps a valid choice in `box`, or clears it when no menu is open. */
  current(box: HTMLElement | null): HTMLElement | null {
    const all = box ? this.items(box) : [];
    // Panels rebuild their contents, so find the same item again by name, else the nearest
    const el = all.find((e) => nameOf(e) === this.name) ?? all.sort((a, b) => this.far(a) - this.far(b))[0] ?? null;
    if (el !== this.marked) {
      this.marked?.classList.remove("focus");
      this.marked = el;
    }
    if (el) {
      el.classList.add("focus");
      this.name = nameOf(el);
      this.at = middle(el);
    }
    return el;
  }

  /** Start at a given item, e.g. when a menu opens. */
  jump(name = "", x = 0, y = 0): void { this.name = name; this.at = { x, y }; }

  move(box: HTMLElement, dx: number, dy: number): void {
    const from = this.current(box);
    if (!from) return;
    const o = middle(from);
    let best: HTMLElement | null = null;
    let score = Infinity;
    for (const el of this.items(box)) {
      const p = middle(el);
      const ahead = (p.x - o.x) * dx + (p.y - o.y) * dy;
      const aside = Math.abs((p.x - o.x) * dy) + Math.abs((p.y - o.y) * dx);
      if (el === from || ahead < 4 || ahead + aside * 2.5 >= score) continue;
      score = ahead + aside * 2.5;
      best = el;
    }
    if (best) { this.name = nameOf(best); this.current(box); }
  }

  private items(box: HTMLElement): HTMLElement[] {
    return [...box.querySelectorAll<HTMLElement>("[data-nav], button, input")].filter((e) => e.offsetParent !== null);
  }
  private far(el: HTMLElement): number { const p = middle(el); return Math.hypot(p.x - this.at.x, p.y - this.at.y); }
}
const nameOf = (e: HTMLElement) => e.dataset.nav ?? e.ariaLabel ?? e.textContent ?? "";
const middle = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
