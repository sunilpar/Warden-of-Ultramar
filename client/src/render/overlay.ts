import { ICON, type IconName } from "../ui/icons";
import type { Stage } from "./stage";

const FONT = "Bangers, Impact, sans-serif";
const INK = "#140f1c";

interface Num { x: number; y: number; text: string; color: string; size: number; age: number; life: number; vx: number; tilt: number; burst: boolean; wide?: number }

/** Something worth walking to or watching out for. */
export interface Guide { x: number; y: number; icon: IconName; label: string; color: string; /** Also mark it while it is in view, this far above the point. */ above?: number }

export interface Bar {
  x: number; y: number; hp: number; /** Health before the last blow, on its way down. */ chip: number; max: number; shield: number; maxShield: number;
  name?: string; level?: number; elite?: boolean; friend?: boolean; showBar?: boolean;
  /** The Aegis over a knocked player: the share of its time still to go. */
  holy?: number;
}

/** Text and bars over the world, on a plain 2D canvas: always sharp. */
export class Overlay {
  private canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  private nums: Num[] = [];
  private icons = Object.fromEntries(Object.entries(ICON).map(([k, d]) => [k, new Path2D(d)])) as Record<IconName, Path2D>;
  private time = 0;
  /** Many enemies in view. */
  crowd = false;

  constructor(host: HTMLElement, private stage: Stage) {
    this.canvas.className = "overlay";
    host.append(this.canvas);
  }

  /** Draw the usual words once while loading: the first use of a font is slow. */
  warm(words: readonly string[]): void {
    const s = this.stage.height / 1080;
    this.dpr = Math.min(devicePixelRatio || 1, 1.5);
    for (const w of words) for (const size of [46, 58]) this.text(w, -999, -999, size * s, "#fffaf0", 0.22);
    this.text("0123456789!,", -999, -999, 25 * s, "#fff6e6", 0.26);
    for (const name of Object.keys(ICON) as IconName[]) this.badge(-999, -999, 32 * s, name, "#ff8a1f");
  }

  number(x: number, y: number, amount: number, crit: boolean, shielded: boolean): void {
    this.nums.push({
      x: x + (Math.random() - 0.5) * 18, y: y - 20,
      text: Math.round(amount).toLocaleString("en-US") + (crit ? "!" : ""),
      color: crit ? "#ffd21f" : shielded ? "#8fdcff" : "#fff6e6",
      size: crit ? 40 : 25, age: 0, life: crit ? 0.95 : 0.7, vx: (Math.random() - 0.5) * 40, tilt: (Math.random() - 0.5) * 0.3, burst: false,
    });
    // In a crowd the small ones make room
    if (this.nums.length > (this.crowd ? 16 : 32)) this.nums.splice(Math.max(0, this.nums.findIndex((n) => !n.burst && n.size < 40)), 1);
  }

  word(x: number, y: number, text: string, color: string, size = 52): void {
    // In a crowd two words at a time are enough, or they hide the fight
    if (this.crowd && this.nums.filter((n) => n.burst).length >= 2) return;
    this.nums.push({ x, y: y - 46, text, color, size, age: 0, life: 0.75, vx: 0, tilt: -0.12 + (Math.random() - 0.5) * 0.25, burst: true });
  }

  draw(dt: number, bars: Bar[], guides: Guide[], extra?: (g: CanvasRenderingContext2D) => void): void {
    this.time += dt;
    const { canvas, g, stage } = this;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    if (dpr !== this.dpr) { this.dpr = dpr; this.stamps.clear(); }
    const W = stage.width;
    const H = stage.height;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const s = H / 1080;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    for (const b of bars) this.bar(b, s);
    extra?.(g);
    for (const p of guides) this.guide(p, W, H, s);
    for (const n of this.nums) this.num(n, dt, s);
    this.nums = this.nums.filter((n) => n.age < n.life);
  }

  private stamps = new Map<string, HTMLCanvasElement>();
  /** Outlined letters are slow to draw, so each text is drawn once and then copied. */
  private text(t: string, x: number, y: number, size: number, color: string, line = 0.2): void {
    size = Math.max(1, Math.round(size));
    const key = `${t}|${size}|${color}|${line}`;
    let c = this.stamps.get(key);
    const dpr = this.dpr;
    if (!c) {
      // The oldest half goes when there are many
      if (this.stamps.size > 160) for (const k of [...this.stamps.keys()].slice(0, 80)) this.stamps.delete(k);
      this.g.font = `${size}px ${FONT}`;
      c = document.createElement("canvas");
      c.width = Math.ceil((this.g.measureText(t).width + size * (line + 0.3)) * dpr);
      c.height = Math.ceil(size * 1.6 * dpr);
      const g = c.getContext("2d", { willReadFrequently: true })!; // small and drawn once: not worth the graphics card
      g.scale(dpr, dpr);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      this.letters(g, t, c.width / dpr / 2, c.height / dpr / 2, size, color, line);
      this.stamps.set(key, c);
    }
    this.g.drawImage(c, x - c.width / dpr / 2, y - c.height / dpr / 2, c.width / dpr, c.height / dpr);
  }
  private dpr = 1;

  private letters(g: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, line: number): void {
    g.font = `${size}px ${FONT}`;
    g.lineWidth = size * line;
    g.strokeStyle = INK;
    g.strokeText(t, x, y);
    g.fillStyle = color;
    g.fillText(t, x, y);
  }

  private bar(b: Bar, s: number): void {
    const g = this.g;
    const [x, y] = this.stage.toScreen(b.x, b.y);
    const w = (b.elite ? 160 : b.holy !== undefined ? 120 : b.friend ? 104 : 78) * s;
    const h = (b.elite ? 13 : b.friend ? 11 : 9) * s;
    if (b.showBar !== false) {
      const skew = h * 0.7;
      const shape = (x0: number, y0: number, x1: number, y1: number) => {
        g.beginPath();
        g.moveTo(x0 + skew, y0);
        g.lineTo(x1 + skew, y0);
        g.lineTo(x1, y1);
        g.lineTo(x0, y1);
        g.closePath();
      };
      const l = x - w / 2;
      const p = 2.6 * s;
      g.fillStyle = INK;
      shape(l - p * 1.6, y - p, l + w + p * 1.6, y + h + p);
      g.fill();
      const k = Math.max(0, Math.min(1, b.hp / (b.max || 1)));
      const chip = Math.max(0, Math.min(1, b.chip / (b.max || 1)));
      if (chip > k) {
        g.fillStyle = "#ffffff";
        shape(l + w * k, y, l + w * chip, y + h);
        g.fill();
      }
      if (k > 0) {
        const [hi, lo] = b.holy !== undefined ? ["#ffe27a", "#e09a18"] : b.friend ? ["#7be04b", "#3f9a2c"] : b.elite ? ["#ffb52e", "#d96a10"] : ["#f2463c", "#a81824"];
        g.fillStyle = lo;
        shape(l, y, l + w * k, y + h);
        g.fill();
        g.fillStyle = hi;
        shape(l + skew * 0.45, y, l + skew * 0.45 + w * k - skew * 0.45, y + h * 0.55);
        g.fill();
      }
      if (b.maxShield > 0 && (b.shield > 0 || b.friend)) {
        const tall = b.friend ? h * 0.62 : h * 0.5;
        const top = y - p - tall;
        g.fillStyle = INK;
        shape(l + skew - p * 1.6, top - p, l + skew + w + p * 1.6, top + tall + p);
        g.fill();
        g.fillStyle = "#6fd3ff";
        shape(l + skew, top, l + skew + w * Math.max(0, Math.min(1, b.shield / b.maxShield)), top + tall);
        g.fill();
      }
      if (b.holy !== undefined) this.clock(l + w + 30 * s, y + h / 2, 21 * s, b.holy);
      if (b.elite) this.badge(l + w + 30 * s, y + h * 0.2, 19 * s, "skull", "#ff8a1f");
      if (b.level) this.text(String(b.level), l - 10 * s, y + h * 0.5, (b.elite ? 26 : 19) * s, b.elite ? "#ffd21f" : "#fff6e6");
    }
    if (b.name) this.text(b.name, x, y - (b.showBar === false ? 0 : (b.elite ? 26 : 22) * s), (b.elite ? 28 : 19) * s, b.elite ? "#ffd21f" : "#fff6e6");
  }

  /** Seconds the Aegis must still hold: a coin that fills with gold. */
  private clock(x: number, y: number, r: number, left: number): void {
    const g = this.g;
    g.fillStyle = INK;
    g.beginPath();
    g.arc(x, y, r * 1.22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffc928";
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + (1 - left) * Math.PI * 2);
    g.fill();
    this.text(String(Math.max(1, Math.ceil(left * 5))), x, y + r * 0.08, r * 1.5, "#fff6e6", 0.3);
  }

  private num(n: Num, dt: number, s: number): void {
    const g = this.g;
    n.age += dt;
    const t = n.age / n.life;
    n.x += n.vx * dt;
    const [x, y] = this.stage.toScreen(n.x, n.y - 34 * (1 - (1 - t) ** 3));
    // Overshoot, settle, then drop out by shrinking: no fading
    const pop = t < 0.12 ? 0.5 + (t / 0.12) * 0.95 : t < 0.24 ? 1.45 - ((t - 0.12) / 0.12) * 0.45 : t > 0.8 ? (1 - t) / 0.2 : 1;
    if (pop <= 0.02) return;
    g.save();
    g.translate(x, y);
    g.rotate(n.tilt);
    g.scale(pop, pop);
    if (n.burst) {
      if (!n.wide) { g.font = `${n.size * s}px ${FONT}`; n.wide = g.measureText(n.text).width; }
      const rw = n.wide * 0.72;
      const rh = n.size * s * 0.95;
      for (const [k, fill] of [[1.12, INK], [1, n.color]] as const) {
        g.beginPath();
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const r = (i % 2 ? 0.78 : 1.12 + 0.16 * Math.sin(i * 5.3)) * k;
          g.lineTo(Math.cos(a) * rw * r, Math.sin(a) * rh * r);
        }
        g.closePath();
        g.fillStyle = fill;
        g.fill();
      }
      this.text(n.text, 0, 2 * s, n.size * s, "#fffaf0", 0.22);
    } else this.text(n.text, 0, 0, n.size * s, n.color, 0.26);
    g.restore();
  }

  /** A round token with a picture in it. */
  private badge(x: number, y: number, r: number, name: IconName, color: string): void {
    const g = this.g;
    for (const [k, fill] of [[1.2, INK], [1, color], [0.84, INK]] as const) {
      g.beginPath();
      g.arc(x, y, r * k, 0, Math.PI * 2);
      g.fillStyle = fill;
      g.fill();
    }
    const k = (r * 1.16) / 24;
    g.save();
    g.translate(x - 12 * k, y - 12 * k);
    g.scale(k, k);
    g.fillStyle = color;
    g.fill(this.icons[name], "evenodd");
    g.restore();
  }

  /** The way to the elite or the ship: a token at the screen edge, or over the place itself. */
  private guide(p: Guide, W: number, H: number, s: number): void {
    const g = this.g;
    const beat = Math.sin(this.time * 5);
    const head = (x: number, y: number, a: number, size: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.moveTo(size, 0);
      g.lineTo(-size * 0.5, -size * 0.85);
      g.lineTo(-size * 0.5, size * 0.85);
      g.closePath();
      g.lineWidth = 7 * s;
      g.lineJoin = "round";
      g.strokeStyle = INK;
      g.stroke();
      g.fillStyle = p.color;
      g.fill();
      g.restore();
    };
    if (this.stage.isVisible(p.x, p.y, -30)) {
      if (p.above === undefined) return;
      const [x, y0] = this.stage.toScreen(p.x, p.y - p.above);
      const y = Math.max(120 * s, y0) + beat * 5 * s;
      head(x, y + 46 * s, Math.PI / 2, 15 * s);
      this.badge(x, y, 32 * s, p.icon, p.color);
      this.text(p.label, x, y - 54 * s, 27 * s, p.color);
      return;
    }
    const [tx, ty] = this.stage.toScreen(p.x, p.y);
    const a = Math.atan2(ty - H / 2, tx - W / 2);
    const m = 96 * s;
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
    const x = W / 2 + Math.cos(a) * k;
    const y = H / 2 + Math.sin(a) * k;
    const out = 56 + beat * 4;
    head(x + Math.cos(a) * out * s, y + Math.sin(a) * out * s, a, 17 * s);
    this.badge(x, y, 32 * s, p.icon, p.color);
    // Written on the inner side, clear of the arrow
    const metres = Math.round(Math.hypot(p.x - this.stage.view.x - this.stage.view.w / 2, p.y - this.stage.view.y - this.stage.view.h / 2) / 32);
    const ly = Math.sin(a) > 0.35 ? y - 58 * s : y + 56 * s;
    this.text(`${p.label} ${metres} m`, x, ly, 24 * s, p.color);
  }
}
