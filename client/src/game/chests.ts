import type * as THREE from "three";
import { loadAtlas, type Atlas } from "../render/atlas";
import { asRarity, RARITY_COLORS } from "../config/skillDefs";
import { Kind, type Fx } from "../render/fx";
import { LAYER } from "../render/glsl";
import { InkSprite } from "../render/sprite";
import type { World } from "./world";

const GOLD = [0xffe27a, 0xf0a020] as const;
/** Chest pictures per second. */
const FPS = 16;
/** From the first crouch until the lid flies open, seconds. */
const BURST = 0.29;
/** First card out, and the time between two, seconds. */
const FIRST = 0.46;
const NEXT = 0.17;
/** The ground point sits this far below the server's position, as a player's feet do. */
const FEET = 30;

interface Box {
  x: number; y: number; /** What a boss leaves: a chest of its own. */ boss: boolean; sprite: InkSprite; beam: Fx | null; opened: boolean;
  /** Seconds into the rattle or the opening, or -1. */
  rarity: string; color: number;
  /** Not to be seen before this. */
  born: number;
  at: number; rattleAt: number; openedAt: number; burst: boolean; cards: number; xp: number;
}
/** An elite about to burst: it swells for `wait` seconds, then its cards fly. */
interface Pinata { x: number; y: number; at: number; burst: boolean; cards: number }
/** Colours of the paper scraps: one per rarity. */
const SCRAPS = [[0x7dffb0, 0x1fae5c], [0x8fc2ff, 0x2979ff], [0xdc9bff, 0xaa00ff], [0xffe27a, 0xf0a020], [0xff8f8f, 0xd50000]] as const;
/** How long a dead elite holds together, seconds. */
export const SWELL = 0.42;
interface Mote { fx: Fx; vx: number; vy: number; age: number }

/** The guarded chests: they rattle, burst open under the player's feet and throw out their cards. */
export class Chests {
  readonly all = new Map<string, Box>();
  private atlas!: Atlas;
  private bossAtlas!: Atlas;
  private motes: Mote[] = [];
  private pinatas: Pinata[] = [];
  private time = 0;
  /** Who gets the XP sparks. */
  private taker: { x: number; y: number; topY: number } | null = null;
  private payout = 0;
  onXp: () => void = () => {};

  constructor(private world: World) {}

  async preload(renderer: THREE.WebGLRenderer): Promise<InkSprite> {
    [this.atlas, this.bossAtlas] = await Promise.all([loadAtlas("chest"), loadAtlas("bosschest")]);
    for (const { art } of [this.atlas, this.bossAtlas]) {
      renderer.initTexture(art.map);
      renderer.initTexture(art.data!);
    }
    return this.make(false);
  }
  private make(boss: boolean): InkSprite {
    const atlas = boss ? this.bossAtlas : this.atlas;
    const s = new InkSprite(atlas.art, { shadow: true, line: 1 });
    s.show(atlas.frames.shut[0]);
    return s;
  }

  clear(): void {
    for (const c of this.all.values()) c.sprite.dispose();
    this.all.clear();
    this.motes = [];
    this.pinatas = [];
  }

  sync(state: any, group: THREE.Object3D, me: { x: number; y: number; topY: number } | undefined): void {
    this.taker = me ?? null;
    state.chests?.forEach((c: any, id: string) => {
      let b = this.all.get(id);
      if (!b) {
        const boss = !!c.boss;
        const sprite = this.make(boss);
        sprite.place(c.x, c.y + FEET);
        sprite.addTo(group);
        const born = this.time - this.held.at < 2 && Math.hypot(this.held.x - c.x, this.held.y - c.y) < 500 ? this.held.until : 0;
        b = { born, x: c.x, y: c.y, boss, sprite, beam: null, rarity: "", color: GOLD[0], opened: c.opened, at: -1, rattleAt: this.time + 1 + Math.random() * 3, openedAt: -99, burst: true, cards: 0, xp: 0 };
        if (c.opened) sprite.show((boss ? this.bossAtlas : this.atlas).frames.looted[0]);
        else b.beam = this.world.stage.fx.spawn(Kind.beam, { x: c.x, y: c.y - (boss ? 104 : 74), size: boss ? [46, 134] : [30, 104], life: 1, loop: true, delay: Math.max(0, born - this.time), light: boss ? 0xff5a2a : GOLD[0], alpha: 0.55, layer: LAYER.actor + c.y + FEET - 1 });
        this.all.set(id, b);
      }
      // What is inside is rolled when its guards appear; from then on the chest shows its best card
      if (!b.opened && this.time >= b.born && c.rarity && c.rarity !== b.rarity) this.mark(b, c.rarity);
      if (c.opened && !b.opened) this.open(b, c.xp ?? 0);
    });
  }

  private held = { x: 0, y: 0, at: -99, until: 0 };
  /** A boss falls: the chest it leaves shows only once it is gone. */
  hold(x: number, y: number, sec: number): void { this.held = { x, y, at: this.time, until: this.time + sec }; }

  private mark(b: Box, rarity: string): void {
    b.rarity = rarity;
    b.color = RARITY_COLORS[asRarity(rarity)];
    b.sprite.u.uHalo.value.set(b.color);
    b.sprite.u.uHaloSize.value = 2.4;
    b.beam?.u.uA.value.set(b.color);
    if (b.beam) b.beam.u.uAlpha.value = 0.85;
    const { stage } = this.world;
    if (!stage.isVisible(b.x, b.y)) return;
    stage.fx.spawn(Kind.star, { x: b.x, y: b.y, size: 62, life: 0.35, light: 0xffffff, dark: b.color });
    stage.fx.spawn(Kind.ring, { x: b.x, y: b.y + FEET - 4, size: [70, 46], life: 0.45, light: 0xffffff, dark: b.color, layer: LAYER.groundFx });
    stage.flash(b.x, b.y, 200, b.color, 1.4, 0.35);
  }

  /** An elite died here (server position): it bursts like a chest, only wilder. */
  pinata(x: number, y: number): void {
    this.pinatas.push({ x, y, at: 0, burst: false, cards: 0 });
    for (let i = 0; i < 4; i++) this.world.stage.fx.spawn(Kind.ring, { x, y: y + 6, size: [96 - i * 14, 64 - i * 9], life: 0.16, delay: i * 0.1, light: GOLD[0], dark: GOLD[1], layer: LAYER.groundFx });
  }

  /** The chest or elite a new card comes out of, and how long it still waits inside. */
  source(x: number, y: number): { x: number; y: number; wait: number } | null {
    for (const b of this.all.values())
      if (this.time - b.openedAt < 0.5 && Math.hypot(b.x - x, b.y - y) < 110) return { x: b.x, y: b.y + FEET - 6, wait: FIRST + NEXT * b.cards++ };
    for (const p of this.pinatas)
      if (p.at < 0.5 && Math.hypot(p.x - x, p.y - y) < 110) return { x: p.x, y: p.y + FEET - 6, wait: Math.max(0, SWELL - p.at) + 0.05 + 0.09 * p.cards++ };
    return null;
  }

  private open(b: Box, xp: number): void {
    Object.assign(b, { opened: true, at: 0, openedAt: this.time, burst: false, cards: 0, xp });
    if (b.beam) b.beam.dead = true;
    b.beam = null;
    b.sprite.u.uHaloSize.value = 0;
    this.world.puffs(b.x, b.y + FEET, 6, 30);
    this.world.stage.shake(0.2);
  }

  /** The lid is off, or the elite is in pieces: everything that says "this is good". */
  private spill(b: { x: number; y: number; xp: number; rarity?: string; color?: number }, wild = false): void {
    const glow = b.rarity ? b.color! : GOLD[1];
    const { stage, overlay } = this.world;
    const [x, y] = [b.x, b.y - 6];
    const over = LAYER.actor + b.y + FEET;
    stage.fx.spawn(Kind.star, { x, y: y - 10, size: 92, life: 0.42, light: 0xfff3b0, dark: GOLD[1], layer: over - 0.4 });
    stage.fx.spawn(Kind.ring, { x, y: y + 22, size: [128, 84], life: 0.5, light: GOLD[0], dark: glow, layer: LAYER.groundFx });
    stage.fx.spawn(Kind.crack, { x, y: y + 34, size: [84, 58], life: 7, arc: 3.1, layer: LAYER.decal });
    // A pillar of light, then a thinner one inside it
    stage.fx.spawn(Kind.beam, { x, y: y - 168, size: [74, 190], life: 1.5, light: glow, layer: over - 0.5 });
    stage.fx.spawn(Kind.beam, { x, y: y - 190, size: [34, 212], life: 2.1, light: 0xfff0b0, layer: over - 0.45 });
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * (0.08 + (0.84 * i) / 9);
      stage.fx.spawn(Kind.streaks, { x: x + Math.cos(a) * 74, y: y - 14 + Math.sin(a) * 74, size: [40, 7], life: 0.34, angle: a, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, light: GOLD[0] });
    }
    // Coins, and scraps in the colours of the loot
    for (let i = 0; i < (wild ? 30 : 0); i++) {
      const a = Math.random() * 6.28;
      const v = 70 + Math.random() * 210;
      const [light, dark] = SCRAPS[i % SCRAPS.length];
      stage.fx.spawn(Kind.shard, { x, y: y + 6, size: 5 + Math.random() * 5, life: 1 + Math.random() * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.55, up: 230 + Math.random() * 260, spin: 16, light, dark, delay: Math.random() * 0.1 });
    }
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28;
      const v = 40 + Math.random() * 130;
      stage.fx.spawn(Kind.shard, { x: x + Math.cos(a) * 14, y: y + 20, size: 3.5 + Math.random() * 3.5, life: 0.8 + Math.random() * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.55, up: 190 + Math.random() * 190, spin: 12, light: 0xfff0a0, dark: 0xe0901a, delay: Math.random() * 0.12 });
    }
    stage.flash(x, y, 340, 0xffc23a, 2.1, 0.7);
    stage.hitStop(wild ? 90 : 70);
    stage.shake(wild ? 0.9 : 0.55);
    stage.splitPlates(1);
    overlay.word(x, y - 82, wild ? "JACKPOT!" : "LOOT!", "#ffb01f", wild ? 96 : 84);
    // XP: sparks that burst out and then chase the player
    this.payout = b.xp;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28;
      const fx = stage.fx.spawn(Kind.shard, { x, y: y - 16, size: 6, life: 1, loop: true, spin: 10, light: 0xd8fbff, dark: 0x46b4ff, layer: LAYER.air });
      this.motes.push({ fx, vx: Math.cos(a) * (150 + Math.random() * 120), vy: Math.sin(a) * 120 - 90, age: -i * 0.035 });
    }
  }

  update(dt: number, art: number): void {
    this.time += dt;
    for (const b of this.all.values()) {
      const { frames } = b.boss ? this.bossAtlas : this.atlas;
      const seen = this.world.stage.isVisible(b.x, b.y, 120);
      b.sprite.visible = seen && (b.opened || this.time >= b.born);
      if (b.opened) {
        if (b.at < 0) continue;
        b.at += art;
        if (!b.burst && b.at >= BURST) { b.burst = true; this.spill(b, b.boss); }
        const i = Math.floor(b.at * FPS);
        b.sprite.show(frames.open[Math.min(i, frames.open.length - 1)]);
        b.sprite.u.uFlash.value = b.burst && b.at < BURST + 0.08 ? 0.7 : 0;
        // The last card is out: only a few coins are left
        if (b.at > FIRST + NEXT * b.cards + 0.5) { b.at = -1; b.sprite.show(frames.looted[0]); }
      } else if (b.at >= 0) {
        b.at += art;
        const i = Math.floor(b.at * FPS);
        const done = i >= frames.rattle.length;
        b.sprite.show(done ? frames.shut[0] : frames.rattle[i]);
        if (done) b.at = -1;
      } else if (this.time > b.rattleAt) {
        // It grows restless as somebody comes near
        const near = !!this.taker && Math.hypot(this.taker.x - b.x, this.taker.y - b.y) < 260;
        b.rattleAt = this.time + (near ? 0.7 : 2.6) + Math.random() * (near ? 0.5 : 2.5);
        if (!seen) continue;
        b.at = 0;
        const [sx, sy] = [b.x + (Math.random() - 0.5) * 56, b.y - 6 - Math.random() * 26];
        this.world.stage.fx.spawn(Kind.star, { x: sx, y: sy, size: 13, life: 0.3, light: 0xffffff, dark: GOLD[0], layer: LAYER.actor + b.y + FEET + 1 });
        if (near) this.world.puffs(b.x, b.y + FEET, 2, 12);
      }
    }
    this.pinatas = this.pinatas.filter((p) => {
      p.at += dt;
      if (!p.burst && p.at >= SWELL) { p.burst = true; this.spill({ x: p.x, y: p.y, xp: 0 }, true); }
      return p.at < 2;
    });
    this.fly(dt);
  }

  private fly(dt: number): void {
    const to = this.taker;
    this.motes = this.motes.filter((m) => {
      m.age += dt;
      if (m.fx.dead || !to) { m.fx.dead = true; return false; }
      const [dx, dy] = [to.x - m.fx.x, to.y - 6 - m.fx.y];
      const d = Math.hypot(dx, dy) || 1;
      if (m.age > 0.38) {
        const v = 260 + (m.age - 0.38) * 1500;
        m.vx += ((dx / d) * v - m.vx) * Math.min(1, dt * 14);
        m.vy += ((dy / d) * v - m.vy) * Math.min(1, dt * 14);
      } else { m.vx *= 1 - 3 * dt; m.vy *= 1 - 3 * dt; }
      m.fx.x += m.vx * dt;
      m.fx.y += m.vy * dt;
      if (m.age < 0.38 || d > 20) return true;
      m.fx.dead = true;
      this.world.stage.flash(to.x, to.y, 90, 0x6fd3ff, 0.8, 0.12);
      this.onXp();
      if (this.payout) this.world.overlay.word(to.x, to.topY - 6, `+${this.payout.toLocaleString("en-US")} XP`, "#2f8fe6", 56);
      this.payout = 0;
      return false;
    });
  }

  lights(add: (x: number, y: number, radius: number, color: number, power: number) => void): void {
    for (const b of this.all.values()) {
      if (!b.opened) this.time >= b.born && add(b.x, b.y, b.rarity ? 150 : 120, b.rarity ? b.color : GOLD[1], 0.5 + 0.14 * Math.sin(this.time * 3.2 + b.x));
      else if (b.at >= 0) add(b.x, b.y - 10, 210, GOLD[0], 0.9);
    }
    for (const p of this.pinatas) add(p.x, p.y, 230, GOLD[0], p.burst ? 1 - p.at / 2 : p.at * 2);
  }
}
