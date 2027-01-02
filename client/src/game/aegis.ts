import type * as THREE from "three";
import { loadAtlas, type Atlas } from "../render/atlas";
import { Kind, type Fx } from "../render/fx";
import { LAYER } from "../render/glsl";
import { InkSprite } from "../render/sprite";
import type { Actor } from "./actors";
import type { World } from "./world";

const GOLD = [0xffe9a0, 0xf0a020] as const;
/** Pictures per second of each part. */
const FPS = { form: 16, hold: 8, hurt: 9, shatter: 14, bless: 9 } as const;
type Part = keyof typeof FPS;
/** Half the glass, world units, and how high its middle sits above the feet. */
const GLASS = [49, 50] as const;
const RAISED = 39;
/** Below this share of its health it looks badly damaged. */
const HURT = 0.5;

interface Dome {
  back: InkSprite; front: InkSprite; glass: Fx; part: Part; age: number; x: number; y: number;
  health: number; /** White flash after a hit. */ flash: number; motes: number;
}

/** The Emperor's Aegis: the half-dome a teammate raises over a knocked player. The server owns its health and its clock. */
export class Aegis {
  private atlas!: Atlas;
  private domes = new Map<string, Dome>();
  private over: Dome[] = [];

  constructor(private world: World, private group: THREE.Object3D) {}

  async preload(renderer: THREE.WebGLRenderer): Promise<void> {
    this.atlas = await loadAtlas("aegis");
    renderer.initTexture(this.atlas.art.map);
    renderer.initTexture(this.atlas.art.data!);
  }
  make(shadow: boolean, parent = this.group): InkSprite {
    const s = new InkSprite(this.atlas.art, { shadow, line: 0.9 });
    s.show(this.atlas.frames.form_back[0]);
    s.addTo(parent);
    return s;
  }

  clear(): void {
    for (const d of [...this.domes.values(), ...this.over]) this.drop(d);
    this.domes.clear();
    this.over = [];
  }
  private drop(d: Dome): void {
    d.back.dispose();
    d.front.dispose();
    d.glass.dead = true;
  }

  sync(id: string, a: Actor, p: any): void {
    const up = p.aegisEndsAt > 0;
    let d = this.domes.get(id);
    if (up && !d) {
      const { fx } = this.world.stage;
      const [x, y] = [a.x, a.feetY];
      d = { back: this.make(false), front: this.make(true), part: "form", age: 0, x, y, health: 1, flash: 0, motes: 0,
        glass: fx.spawn(Kind.dome, { x, y: y - RAISED, size: [GLASS[0], GLASS[1]], life: 1, loop: true, light: GOLD[0], dark: GOLD[1], alpha: 0, arc: 1 }) };
      this.domes.set(id, d);
      fx.spawn(Kind.ring, { x, y, size: [92, 58], life: 0.5, light: 0xffffff, dark: GOLD[1], layer: LAYER.groundFx });
      fx.spawn(Kind.beam, { x, y: y - 190, size: [46, 200], life: 0.7, light: GOLD[0], alpha: 0.9 });
      for (const side of [-46, 46]) this.world.puffs(x + side, y + 4, 2, 10);
      this.world.stage.flash(x, y - 30, 260, GOLD[1], 1.6, 0.5);
      this.world.stage.shake(0.25);
    }
    if (!d) return;
    if (!up) return this.end(id, p.knocked ? "shatter" : "bless");
    d.health = p.aegis / Math.max(1, p.aegisMax);
  }

  /** A blow on the dome. */
  hit(id: string, angle: number): void {
    const d = this.domes.get(id);
    if (!d) return;
    d.flash = 1;
    const [x, y] = [d.x - Math.cos(angle) * 44, d.y - 34 - Math.sin(angle) * 30];
    const { fx } = this.world.stage;
    fx.spawn(Kind.star, { x, y, size: 24, life: 0.2, light: 0xfff6d8, dark: GOLD[1] });
    for (let i = 0; i < 2; i++) this.shard(x, y, 130);
  }

  /** It ends: in triumph, or in pieces. */
  end(id: string, how: "bless" | "shatter"): void {
    const d = this.domes.get(id);
    if (!d) return;
    this.domes.delete(id);
    this.over.push(d);
    d.part = how;
    d.age = 0;
    const { stage, overlay } = this.world;
    if (how === "shatter") {
      for (let i = 0; i < 16; i++) this.shard(d.x + (Math.random() - 0.5) * 70, d.y - 20 - Math.random() * 50, 260);
      stage.fx.spawn(Kind.star, { x: d.x, y: d.y - 36, size: 84, life: 0.26, light: 0xfff6d8, dark: 0xd5401a });
      stage.shake(0.55);
      overlay.word(d.x, d.y - 90, "BROKEN!", "#ff6a4a", 54);
      return;
    }
    // His blessing comes down as light
    stage.fx.spawn(Kind.beam, { x: d.x, y: d.y - 260, size: [64, 270], life: 1.1, light: GOLD[0], alpha: 1 });
    stage.fx.spawn(Kind.ring, { x: d.x, y: d.y, size: [150, 95], life: 0.6, light: 0xffffff, dark: GOLD[1], layer: LAYER.groundFx });
    stage.fx.spawn(Kind.star, { x: d.x, y: d.y - 40, size: 76, life: 0.3, light: 0xffffff, dark: GOLD[0] });
    for (let i = 0; i < 12; i++) this.mote(d, 1);
    stage.flash(d.x, d.y - 30, 420, 0xffd870, 2.2, 0.9);
    stage.shake(0.3);
    overlay.word(d.x, d.y - 104, "THE EMPEROR PROTECTS!", "#ffd23f", 46);
  }

  private shard(x: number, y: number, speed: number): void {
    const a = Math.random() * 6.28;
    const gold = Math.random() < 0.7;
    this.world.stage.fx.spawn(Kind.shard, { x, y, size: 3 + Math.random() * 5, life: 0.6 + Math.random() * 0.3, up: 60 + Math.random() * speed, vx: Math.cos(a) * speed * 0.7, vy: Math.sin(a) * speed * 0.35, spin: 9, light: gold ? GOLD[0] : 0x6fa4ff, dark: gold ? GOLD[1] : 0x2450b0 });
  }
  private mote(d: Dome, power: number): void {
    const a = Math.random() * 6.28;
    this.world.stage.fx.spawn(Kind.shard, { x: d.x + Math.cos(a) * 44, y: d.y + Math.sin(a) * 18 - Math.random() * 20, size: 1.8 + Math.random() * 2, life: 0.8 + Math.random() * 0.5, vy: -50 - Math.random() * 90 * power, vx: (Math.random() - 0.5) * 16, spin: 4, light: 0xfff6d8, dark: GOLD[1] });
  }

  update(dt: number): void {
    for (const d of this.domes.values()) {
      if (d.part === "form" && d.age * FPS.form >= this.atlas.frames.form_back.length) { d.part = "hold"; d.age = 0; }
      else if (d.part === "hold" && d.health < HURT) d.part = "hurt";
      if ((d.motes -= dt) < 0) { d.motes = 0.11; this.mote(d, 0.3); }
      this.draw(d, dt);
      const seen = d.part === "form" ? Math.min(1, d.age * 3) : 1;
      d.glass.u.uAlpha.value = seen * (0.85 + d.flash * 0.15);
    }
    this.over = this.over.filter((d) => {
      this.draw(d, dt);
      d.glass.u.uAlpha.value = Math.max(0, 1 - d.age * (d.part === "shatter" ? 12 : 3));
      const gone = Math.max(0, (d.age * FPS[d.part]) / 8 - 0.7) / 0.3;
      d.back.u.uDissolve.value = d.front.u.uDissolve.value = gone;
      if (d.age * FPS[d.part] < this.atlas.frames[`${d.part}_back`].length) return true;
      this.drop(d);
      return false;
    });
  }
  private draw(d: Dome, dt: number): void {
    d.age += dt;
    d.flash = Math.max(0, d.flash - dt * 7);
    const loops = d.part === "hold" || d.part === "hurt";
    for (const [s, side, over] of [[d.back, "back", -0.4], [d.front, "front", 0.4]] as const) {
      const list = this.atlas.frames[`${d.part}_${side}`];
      const i = Math.floor(d.age * FPS[d.part]);
      s.show(list[loops ? i % list.length : Math.min(list.length - 1, i)]);
      s.u.uFlash.value = d.flash > 0.5 ? 0.75 : 0;
      s.place(d.x, d.y);
      s.mesh.renderOrder += over;
    }
    d.glass.mesh!.renderOrder = d.front.mesh.renderOrder - 0.1;
    d.glass.u.uArc.value = d.health;
  }

  lights(add: (x: number, y: number, radius: number, color: number, power: number) => void): void {
    for (const d of this.domes.values()) add(d.x, d.y - 20, 190, 0xffc247, 1);
  }
}
