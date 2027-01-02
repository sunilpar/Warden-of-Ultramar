import { h } from "./dom";
import { ICON, type IconName } from "./icons";

interface Dot { x: number; y: number; knocked?: boolean }
export interface MapMarks {
  enemies: Iterable<Dot & { elite?: boolean; figure?: { boss?: boolean } }>;
  players: Iterable<Dot>;
  /** Where enemies still wait for somebody to come near. */
  waiting: Dot[];
  /** Closed chests, in the colour of their best card once that is known. */
  chests: (Dot & { rarity?: string; color?: number })[];
  /** Circles whose boss still waits below. */
  stages: Dot[];
  /** The way out, once it is open. */
  exit: Dot | null;
}

/** World units from the middle to the rim. */
const RANGE = 820;
/** Redraws per second. The dots are small: more is not visible. */
const RATE = 30;
/** Marks further off than the rim sit on it, this share of the way out. */
const RIM = 0.91;
const INK = "#140f1c";
/** Card colours are deep: a third of the way to white they show up at this size. */
const lighter = (c: number) => `rgb(${[16, 8, 0].map((s) => Math.round(((c >> s) & 255) + (255 - ((c >> s) & 255)) * 0.3)).join()})`;

/**
 * A round radar with the player in the middle: enemies red, elites an orange skull, bosses and
 * their stages a red crown, chests in the colour of their loot,
 * the exit and friends green. What lies outside it waits at the rim, in its direction.
 */
export class Minimap {
  readonly el = h("div", "minimap");
  private canvas = h("canvas");
  private pen = this.canvas.getContext("2d")!;
  private size = 0;
  private next = 0;
  private icons = Object.fromEntries(Object.entries(ICON).map(([k, d]) => [k, new Path2D(d)])) as Record<IconName, Path2D>;

  constructor(parent: HTMLElement) {
    this.el.append(this.canvas);
    parent.append(this.el);
    // The size follows the window, and asking the page for it every frame would be slow
    new ResizeObserver(([e]) => {
      this.size = Math.round(e.contentRect.width * Math.min(2, devicePixelRatio));
      this.canvas.width = this.canvas.height = this.size;
      this.next = 0;
    }).observe(this.canvas);
  }

  draw(now: number, me: Dot, marks: MapMarks): void {
    if (now < this.next || !this.size) return;
    this.next = now + 1000 / RATE - 4;
    const { pen, size } = this;
    const mid = size / 2;
    const k = mid / RANGE;
    pen.clearRect(0, 0, size, size);
    /** On the map, and how many times further than the rim it is. */
    const at = (p: Dot): [x: number, y: number, over: number] => {
      const [x, y] = [(p.x - me.x) * k, (p.y - me.y) * k];
      const over = Math.hypot(x, y) / (mid * RIM);
      return over > 1 ? [mid + x / over, mid + y / over, over] : [mid + x, mid + y, over];
    };
    const dot = (x: number, y: number, r: number, color: string) => {
      pen.lineWidth = size * 0.012;
      pen.strokeStyle = INK;
      pen.beginPath();
      pen.arc(x, y, r * size, 0, 6.284);
      pen.fillStyle = color;
      pen.fill();
      pen.stroke();
    };
    const badge = (p: Dot, r: number, color: string, icon: IconName) => {
      const [x, y, over] = at(p);
      const beat = over > 1 ? 1 + 0.1 * Math.sin(now / 170) : 1;
      const R = r * beat;
      dot(x, y, R, color);
      const s = (R * size * 1.5) / 24;
      pen.save();
      pen.translate(x - 12 * s, y - 12 * s);
      pen.scale(s, s);
      pen.fillStyle = INK;
      pen.fill(this.icons[icon], "evenodd");
      pen.restore();
    };

    // The far ones first and small, so that the near ones lie on top
    const elites: Dot[] = [];
    const bosses: Dot[] = [];
    const foe = (p: Dot) => {
      const [x, y, over] = at(p);
      dot(x, y, over > 1 ? Math.max(0.019, 0.028 - over * 0.003) : 0.028, "#ff4a3d");
    };
    for (const p of marks.waiting) foe(p);
    for (const e of marks.enemies) e.figure?.boss ? bosses.push(e) : e.elite ? elites.push(e) : foe(e);
    for (const c of marks.chests) badge(c, 0.056, c.rarity && c.color !== undefined ? lighter(c.color) : "#ffc928", "chest");
    for (const s of marks.stages) badge(s, 0.066, "#ff4a3d", "boss");
    if (marks.exit) badge(marks.exit, 0.066, "#4be36a", "ship");
    for (const e of elites) badge(e, 0.06, "#ff8a1f", "skull");
    for (const b of bosses) badge(b, 0.085, "#ff4a3d", "boss");
    for (const p of marks.players) {
      if (p === me) continue;
      const [x, y] = at(p);
      if (p.knocked) badge(p, 0.06, "#ffd23f", "aegis");
      else dot(x, y, 0.032, "#4be36a");
    }
    dot(mid, mid, 0.042, "#4be36a");
    pen.lineWidth = size * 0.014;
    pen.strokeStyle = "#fff3dc";
    pen.stroke();
  }
}
