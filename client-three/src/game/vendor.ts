import type * as THREE from "three";
import { SHOP } from "@server/config/shop";
import { framePicture, loadAtlas, type Atlas } from "../render/atlas";
import { Kind, type Fx } from "../render/fx";
import { LAYER } from "../render/glsl";
import { InkSprite } from "../render/sprite";
import type { World } from "./world";

const FEET = 34;
/** He puts the torch down for a player this close. */
const NEAR = 190;

/** The tech-priest who mends the ship at the exit, and the clock that runs while a player waits there. */
export class Vendor {
  private atlas!: Atlas;
  private sprite: InkSprite | null = null;
  private dial: Fx | null = null;
  private at = { x: 0, y: 0 };
  private clock = 0;
  private waited = 0;
  private spark = 0;
  /** For the shop window. */
  portrait!: HTMLCanvasElement;

  constructor(private world: World, private group: THREE.Object3D) {}

  async preload(renderer: THREE.WebGLRenderer): Promise<void> {
    this.atlas = await loadAtlas("vendor");
    this.portrait = framePicture(this.atlas, "talk_sw");
    renderer.initTexture(this.atlas.art.map);
    renderer.initTexture(this.atlas.art.data!);
  }

  clear(): void {
    this.sprite?.dispose();
    this.sprite = this.dial = null;
    this.waited = 0;
  }

  /** He stands beside the ramp, in front of the ship. Only the painted maps have one. */
  arrive(exit?: { x: number; y: number; width: number; height: number }): void {
    if (!exit) return;
    this.at = { x: exit.x - 44, y: exit.y + exit.height * 0.55 };
    this.sprite = new InkSprite(this.atlas.art, { shadow: true, line: 0.9 });
    this.sprite.show(this.atlas.frames.work_n[0]);
    this.sprite.place(this.at.x, this.at.y + FEET);
    this.sprite.addTo(this.group);
  }

  update(dt: number, me: { x: number; y: number } | undefined, open: boolean): void {
    const s = this.sprite;
    if (!s) return;
    const { stage } = this.world;
    this.clock += dt;
    const exit = this.world.map?.data.exitPoint;
    const inside = open && !!me && !!exit && me.x >= exit.x && me.x <= exit.x + exit.width && me.y >= exit.y && me.y <= exit.y + exit.height;
    this.waited = inside ? this.waited + dt : 0;
    const share = Math.min(1, (this.waited * 1000) / SHOP.EXIT_MS);
    if (exit && share > 0 && share < 1) {
      this.dial ??= stage.fx.spawn(Kind.dial, { x: 0, y: 0, size: 46, life: 1, loop: true, arc: 0, light: 0x8bf05a, layer: LAYER.groundFx });
      [this.dial.x, this.dial.y] = [me!.x, me!.y + FEET];
      this.dial.u.uArc.value = share;
    } else if (this.dial) { this.dial.dead = true; this.dial = null; }

    s.visible = stage.isVisible(this.at.x, this.at.y, 120);
    const d = me ? Math.hypot(me.x - this.at.x, me.y - this.at.y) : 9999;
    if (d < NEAR) {
      const side = me!.x - this.at.x;
      const pitch = (Math.atan2(me!.y - this.at.y, Math.abs(side)) * 180) / Math.PI;
      const dir = ["s", "sw", "w", "nw", "n"][Math.max(0, Math.min(4, Math.round((90 - pitch) / 45)))];
      s.u.uFlip.value = side > 0 ? -1 : 1; // drawings face left
      const f = this.atlas.frames[`talk_${dir}`];
      s.show(f[Math.floor(this.clock * 8) % f.length]);
    } else {
      s.u.uFlip.value = 1;
      const f = this.atlas.frames.work_nw;
      const i = Math.floor(this.clock * 9) % f.length;
      s.show(f[i]);
      if (i >= 5 && s.mesh.visible && (this.spark -= dt) < 0) {
        this.spark = 0.05;
        const a = -Math.PI * Math.random();
        stage.fx.spawn(Kind.shard, { x: this.at.x - 20, y: this.at.y + 20, size: 2, life: 0.4, vx: Math.cos(a) * 90, vy: Math.sin(a) * 20, up: 60 + Math.random() * 90, spin: 9, light: 0xfff6c0, dark: 0xffa02a });
        if (Math.random() < 0.3) stage.flash(this.at.x - 20, this.at.y, 110, 0x9fe0ff, 0.9, 0.07);
      }
    }
    s.place(this.at.x, this.at.y + FEET);
  }
}
