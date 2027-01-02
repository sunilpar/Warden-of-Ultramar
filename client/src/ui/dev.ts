import { CLAW_DEF, getSlamHalfHeight, getSlamHalfWidth } from "@server/config/skillDefs";
import { BASH, SWORD } from "@server/config/weaponSkills";
import type { World } from "../game/world";
import type { Stage } from "../render/stage";
import { button, h } from "./dom";

const HISTORY = 120;
type Room = { state?: any; id: string };

/**
 * F9: frame times and the server's hit areas. The boxes come from the synced
 * state, never from the drawings, so they show what the server really tests.
 */
export class DevMode {
  on = false;
  private boxes = true;
  private times = new Float32Array(HISTORY);
  private at = 0;
  private nextText = 0;
  private graph = h("canvas");
  private text = h("pre");
  private toggleBoxes = button("", "btn", () => this.setBoxes(!this.boxes));
  private el = h("div", "dev", h("strong", "", "Dev mode"), this.graph, this.text, this.toggleBoxes, h("small", "", "F9 closes this, H switches hitboxes"));

  constructor(private parent: HTMLElement, private stage: Stage, private world: World) {
    this.graph.width = HISTORY * 2;
    this.graph.height = 60;
    this.setBoxes(true);
  }

  toggle(): void {
    this.on = !this.on;
    this.on ? this.parent.append(this.el) : this.el.remove();
  }
  setBoxes(on = !this.boxes): void {
    this.boxes = on;
    this.toggleBoxes.textContent = `Hitboxes: ${on ? "on" : "off"}`;
    this.toggleBoxes.classList.toggle("quiet", !on);
  }

  /** `ms` is the time since the last frame. */
  frame(ms: number, now: number): void {
    this.times[this.at++ % HISTORY] = ms;
    if (!this.on || now < this.nextText) return;
    this.nextText = now + 250;
    const seen = [...this.times.subarray(0, Math.min(this.at, HISTORY))];
    const mean = seen.reduce((a, b) => a + b, 0) / seen.length;
    const slow = [...seen].sort((a, b) => b - a)[Math.floor(seen.length * 0.01)];
    const { info } = this.stage.renderer;
    this.text.textContent = [
      `${(1000 / mean).toFixed(0)} fps   ${mean.toFixed(1)} ms`,
      `slowest ${slow.toFixed(1)} ms`,
      `${info.render.calls} draws   ${this.stage.fx.count} effects`,
      `${this.world.enemies.size} enemies   ${info.memory.textures} textures`,
      `resolution ${Math.round(this.stage.quality * 100)}%${this.stage.pace > 1 ? "   half rate" : ""}`,
    ].join("\n");
    const g = this.graph.getContext("2d")!;
    g.clearRect(0, 0, this.graph.width, 60);
    for (let i = 0; i < seen.length; i++) {
      const v = this.times[(this.at + i) % seen.length];
      g.fillStyle = v < 18 ? "#7be04b" : v < 34 ? "#ffcf24" : "#ff4a3a";
      const tall = Math.min(60, v * 1.2);
      g.fillRect(i * 2, 60 - tall, 2, tall);
    }
    g.fillStyle = "#fff8";
    g.fillRect(0, 60 - 16.7 * 1.2, this.graph.width, 1);
  }

  /** Drawn over the world, on the overlay's canvas. */
  draw(g: CanvasRenderingContext2D, { state, id: me }: Room): void {
    const map = this.world.map;
    if (!this.on || !this.boxes || !map) return;
    const stage = this.stage;
    const k = stage.height / stage.view.h;
    g.lineWidth = 1.5;
    g.font = "11px monospace";
    const box = (x: number, y: number, hw: number, hh: number, color: string) => {
      const [sx, sy] = stage.toScreen(x, y);
      g.strokeStyle = color;
      g.fillStyle = color + "30";
      g.fillRect(sx - hw * k, sy - hh * k, hw * 2 * k, hh * 2 * k);
      g.strokeRect(sx - hw * k, sy - hh * k, hw * 2 * k, hh * 2 * k);
    };
    const round = (x: number, y: number, r: number, color: string, a = 0, b = Math.PI * 2) => {
      const [sx, sy] = stage.toScreen(x, y);
      g.strokeStyle = color;
      g.beginPath();
      if (b - a < 6.28) g.moveTo(sx, sy);
      g.arc(sx, sy, r * k, a, b);
      g.closePath();
      g.stroke();
    };
    // Walls
    const { cols, rows, tileSize, collisionGrid } = map.data;
    const v = stage.view;
    g.fillStyle = "#ff40ff2e";
    for (let r = Math.max(0, Math.floor(v.y / tileSize)); r <= Math.min(rows - 1, (v.y + v.h) / tileSize); r++)
      for (let c = Math.max(0, Math.floor(v.x / tileSize)); c <= Math.min(cols - 1, (v.x + v.w) / tileSize); c++) {
        if (!collisionGrid[r * cols + c]) continue;
        const [x, y] = stage.toScreen(c * tileSize, r * tileSize);
        g.fillRect(x, y, tileSize * k, tileSize * k);
      }
    const exit = map.data.exitPoint;
    if (exit) box(exit.x + exit.width / 2, exit.y + exit.height / 2, exit.width / 2, exit.height / 2, "#7be04b");
    if (!state) return;
    state.players?.forEach((p: any, id: string) => {
      if (p.currentMapId !== map.id) return;
      box(p.x, p.y, p.hitboxW ?? 9, p.hitboxH ?? 20, "#46b4ff");
      if (id !== me) return;
      const drawn = this.world.players.get(id);
      if (drawn) round(drawn.x, drawn.y, 10, "#ffffff"); // where this client predicts the player, wall radius
    });
    if (map.id === "lobby") return;
    state.enemies?.forEach((e: any) => box(e.x, e.y, e.hitboxW ?? 12, e.hitboxH ?? 12, "#ff4a3a"));
    state.projectiles?.forEach((p: any) => box(p.x, p.y, 6, 6, "#ffcf24"));
    state.slams?.forEach((s: any) => box(s.x, s.y, getSlamHalfWidth(s.level) * (s.size ?? 1), getSlamHalfHeight(s.level) * (s.size ?? 1), "#ffcf24"));
    state.vortexes?.forEach((w: any) => round(w.x, w.y, w.phase === "explode" ? w.explosionRadius : w.radius, "#c36bff"));
    state.skillCasts?.forEach((c: any) => {
      if (!c.range || c.skillId === "dash") return;
      if (!["claw", "sword", "bash"].includes(c.skillId)) return round(c.x, c.y, c.range, "#ffcf24");
      const arc = c.skillId === "sword" ? SWORD.halfAngle(c.level) : c.skillId === "bash" ? BASH.halfAngle(c.level) : CLAW_DEF.coneHalfAngle(c.level);
      round(c.x, c.y, c.range, "#ffcf24", c.angle - arc, c.angle + arc);
    });
  }
}
