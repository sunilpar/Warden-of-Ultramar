import { h } from "./dom";

interface Dot { x: number; y: number }

/** World units from the middle to the rim. */
const RANGE = 820;
/** Redraws per second. The dots are small: more is not visible. */
const RATE = 30;

/** A round radar with the player in the middle: enemies red, players green. */
export class Minimap {
  readonly el = h("div", "minimap");
  private canvas = h("canvas");
  private pen = this.canvas.getContext("2d")!;
  private size = 0;
  private next = 0;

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

  draw(now: number, me: Dot, enemies: Iterable<Dot & { elite?: boolean }>, players: Iterable<Dot>): void {
    if (now < this.next || !this.size) return;
    this.next = now + 1000 / RATE - 4;
    const { pen, size } = this;
    const mid = size / 2;
    const k = mid / RANGE;
    pen.clearRect(0, 0, size, size);
    pen.lineWidth = size * 0.012;
    pen.strokeStyle = "#140f1c";
    const dot = (x: number, y: number, r: number, color: string) => {
      pen.beginPath();
      pen.arc(mid + x, mid + y, r * size, 0, 6.284);
      pen.fillStyle = color;
      pen.fill();
      pen.stroke();
    };
    for (const e of enemies) {
      const [x, y] = [(e.x - me.x) * k, (e.y - me.y) * k];
      if (Math.hypot(x, y) < mid * 0.96) dot(x, y, e.elite ? 0.044 : 0.024, "#ff3b30");
    }
    for (const p of players) {
      if (p === me) continue;
      // Friends further off wait at the rim
      let [x, y] = [(p.x - me.x) * k, (p.y - me.y) * k];
      const over = Math.hypot(x, y) / (mid * 0.92);
      if (over > 1) [x, y] = [x / over, y / over];
      dot(x, y, 0.032, "#4be36a");
    }
    dot(0, 0, 0.042, "#4be36a");
    pen.lineWidth = size * 0.014;
    pen.strokeStyle = "#fff3dc";
    pen.stroke();
  }
}
