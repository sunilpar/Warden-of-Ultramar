import type * as THREE from "three";
import { loadAtlas, type Atlas } from "../render/atlas";
import { Kind } from "../render/fx";
import { LAYER } from "../render/glsl";
import { InkSprite } from "../render/sprite";
import type { World } from "./world";

/** Pictures per second on the way up and on the way down. */
const UP = 26;
const DOWN = 13;
/** How long they stand, seconds. */
const STAND = 0.42;
/** Distance between two rows, px. */
const ROW = 24;
/** The ground lies this far below the server's position, which is a body's middle. */
const FEET = 24;
/** The sheet has these five views; the other three are mirrored. */
const DIRS = ["s", "sw", "w", "nw", "n"];

interface Spike { sprite: InkSprite; name: string; dir: string; age: number; stand: number; x: number; y: number }
interface Wave { x: number; y: number; angle: number; half: number; enemy: boolean; left: number; rows: number }

/** Slam: slanted rock breaks out of the ground along the path of the server's hit box. */
export class Spikes {
  private atlas!: Atlas;
  private all: Spike[] = [];
  private waves = new Map<string, Wave>();

  constructor(private world: World, private group: THREE.Object3D) {}

  async preload(renderer: THREE.WebGLRenderer): Promise<void> {
    this.atlas = await loadAtlas("spikes");
    renderer.initTexture(this.atlas.art.map);
    renderer.initTexture(this.atlas.art.data!);
  }
  make(scale = 1, parent = this.group): InkSprite {
    const { art, frames } = this.atlas;
    const s = new InkSprite({ ...art, unit: art.unit! * scale }, { shadow: true, line: 0.9 });
    s.show(frames.rise_a_w[0]);
    s.addTo(parent);
    return s;
  }

  clear(): void {
    for (const s of this.all) s.sprite.dispose();
    this.all = [];
    this.waves.clear();
  }

  /** A shield sent this slam back: new direction, other side. */
  turn(id: string, angle: number, enemy: boolean): boolean {
    const w = this.waves.get(id);
    if (!w || w.enemy === enemy) return false;
    Object.assign(w, { angle, enemy });
    return true;
  }

  /** `half` is half the width of the hit box. Returns true when the slam is new. */
  follow(id: string, x: number, y: number, angle: number, half: number, enemy: boolean): boolean {
    const w = this.waves.get(id);
    if (!w) {
      this.waves.set(id, { x, y, angle, half, enemy, left: ROW, rows: 0 });
      return true;
    }
    // Evenly spaced, however far the slam came since the last message
    let far = Math.hypot(x - w.x, y - w.y);
    const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
    while (far >= w.left) {
      far -= w.left;
      w.x += cx * w.left;
      w.y += cy * w.left;
      w.left = ROW;
      this.row(w);
    }
    w.left -= far;
    [w.x, w.y] = [x, y];
    return false;
  }
  /** Slams that are over end in one great spike. */
  keep(present: Set<string>): void {
    for (const [id, w] of this.waves) {
      if (present.has(id)) continue;
      this.waves.delete(id);
      if (!w.rows) continue;
      this.raise(w, "big", 0, 0.12);
      this.world.puffs(w.x, w.y + FEET, 6, 26 * (w.half / 40));
      this.world.stage.fx.spawn(Kind.crack, { x: w.x, y: w.y + FEET, size: [w.half * 1.3, w.half * 0.85], life: 4, arc: 3.1, layer: LAYER.decal });
      this.world.stage.flash(w.x, w.y, 130, 0xff8a2a, 1.1, 0.25);
      this.world.stage.shake(w.enemy ? 0.2 : 0.35);
    }
  }

  private row(w: Wave): void {
    const { fx } = this.world.stage;
    const [cx, cy] = [Math.cos(w.angle), Math.sin(w.angle)];
    // By turns two at the sides and a taller one in the middle
    for (const side of w.rows % 2 ? [0] : [-1, 1]) {
      const across = side * w.half * (0.46 + Math.random() * 0.14);
      const along = (Math.random() - 0.5) * 12;
      this.raise(w, side > 0 ? "b" : "a", side ? across : (Math.random() - 0.5) * 10, side > 0 ? 0.03 : 0, along, side ? 1.05 : 1.35);
      const [x, y] = [w.x - cy * across, w.y + cx * across + FEET];
      fx.spawn(Kind.shard, { x, y, size: 5 + Math.random() * 6, life: 0.5, up: 130 + Math.random() * 110, vx: cx * 70 + (Math.random() - 0.5) * 60, vy: cy * 60, spin: 7, light: 0xd8c8aa, dark: 0x7d6c5c });
    }
    this.world.puffs(w.x, w.y + FEET, 2, 15);
    if (w.rows++ % 2 === 0) fx.spawn(Kind.crack, { x: w.x, y: w.y + FEET, size: w.half * 0.9, life: 3.5, angle: w.angle, arc: 0.9, layer: LAYER.decal });
  }

  private raise(w: Wave, name: string, across: number, late: number, along = 0, size = 1.1): void {
    const [cx, cy] = [Math.cos(w.angle), Math.sin(w.angle)];
    const [x, y] = [w.x - cy * across + cx * along, w.y + cx * across + cy * along + FEET];
    if (!this.world.stage.isVisible(x, y, 140)) return;
    const sprite = this.make((w.half / 40) * size * (0.92 + Math.random() * 0.16));
    // 0 = toward the viewer, 4 = away
    const dir = DIRS[Math.round((Math.acos(Math.max(-1, Math.min(1, cy))) / Math.PI) * 4)];
    sprite.u.uFlip.value = cx > 0 ? -1 : 1;
    if (w.enemy) { sprite.u.uHalo.value.set(0xff3b2e); sprite.u.uHaloSize.value = 1.4; }
    sprite.visible = false;
    sprite.place(x, y);
    this.all.push({ sprite, name, dir, age: -late, stand: name === "big" ? STAND + 0.2 : STAND, x, y });
  }

  update(dt: number): void {
    const { frames } = this.atlas;
    this.all = this.all.filter((s) => {
      s.age += dt;
      if (s.age < 0) return true;
      const rise = frames[`rise_${s.name}_${s.dir}`];
      const fall = frames[`fall_${s.name}_${s.dir}`];
      const sunk = Math.floor((s.age - rise.length / UP - s.stand) * DOWN);
      if (sunk >= fall.length) { s.sprite.dispose(); return false; }
      s.sprite.visible = true;
      s.sprite.show(sunk >= 0 ? fall[sunk] : rise[Math.min(rise.length - 1, Math.floor(s.age * UP))]);
      s.sprite.u.uFlash.value = s.age < 0.06 ? 0.8 : 0;
      return true;
    });
  }

  lights(add: (x: number, y: number, radius: number, color: number, power: number) => void): void {
    for (const w of this.waves.values()) add(w.x, w.y, 120, 0xff8a2a, 0.9);
  }
}
