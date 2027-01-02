import * as THREE from "three";
import { dropAtlas, framePicture, loadAtlas, type Atlas, type Frame } from "../render/atlas";
import { InkSprite, type SpriteArt } from "../render/sprite";

export type ActorType = "player" | "tyranid" | "orck" | "tau" | "mechanicus" | "caster" | "chaos" | "necron" | "magos" | "overlord" | "bloodsworn";

interface Figure {
  /** Feet below the server position, in world units. */
  feetY: number;
  /** Height from feet to the health bar. */
  tall: number;
  /** World units covered by one walk cycle, so feet do not slide. */
  stride: number;
  blood: [light: number, dark: number];
  /** A map boss: drawn at its full size, moved by Bosses. */
  boss?: boolean;
}

export const FIGURES: Record<ActorType, Figure> = {
  player: { feetY: 34, tall: 90, stride: 74, blood: [0xe0323a, 0x8c1220] },
  tyranid: { feetY: 22, tall: 56, stride: 54, blood: [0xc04ad8, 0x6a1f86] },
  orck: { feetY: 36, tall: 88, stride: 54, blood: [0x6fd13c, 0x2f7a22] },
  tau: { feetY: 36, tall: 78, stride: 48, blood: [0x5fd4e6, 0x1f7f9c] },
  mechanicus: { feetY: 36, tall: 86, stride: 46, blood: [0xe0323a, 0x571018] },
  chaos: { feetY: 34, tall: 94, stride: 61, blood: [0xd8302a, 0x5c0f14] },
  necron: { feetY: 34, tall: 88, stride: 38, blood: [0x7dff6a, 0x1f8a3a] },
  caster: { feetY: 34, tall: 92, stride: 42, blood: [0xf0596a, 0x8f1c3a] },
  magos: { feetY: 36, tall: 160, stride: 65, blood: [0xff7a3a, 0x571018], boss: true },
  overlord: { feetY: 34, tall: 180, stride: 73, blood: [0x7dff6a, 0x1f8a3a], boss: true },
  bloodsworn: { feetY: 34, tall: 168, stride: 76, blood: [0xff4a2a, 0x6a0c14], boss: true },
};

/** Frames per second of the moves that play once. Walking follows the distance covered. */
/** Blows that come so fast that one drawing cycle would be cut off by the next. */
const QUICK = new Set(["slash", "sword", "shoot"]);
/** The drawing with the arm stretched out. */
const ZAP_FRAME = 2;
const FPS: Record<string, number> = { halt: 14, shoot: 16, slash: 22, slam: 18, cast: 14, dash: 9, attack: 11, hit: 13, die: 14, kneel: 13, rise: 9, sword: 20, bash: 17 };
type Move = "halt" | "shoot" | "slash" | "slam" | "cast" | "dash" | "attack" | "hit" | "die" | "kneel" | "rise" | "sword" | "bash";

const atlases = new Map<ActorType, Atlas>();
/** Moves on a second sheet: the player's with sword and shield, the world boss as a daemon. */
const MORE: Partial<Record<ActorType, string>> = { player: "player_arms", bloodsworn: "bloodsworn_demon" };
const more = new Map<ActorType, Atlas>();

export const sheetsOf = (type: ActorType): string[] => [type, MORE[type]].filter((n): n is string => !!n);

/** To the graphics card now, not when the first one walks on screen. Then the unpacked pictures can go: several hundred MB. */
function upload(renderer: THREE.WebGLRenderer, { art }: Atlas): void {
  for (const t of [art.map, art.data!]) { renderer.initTexture(t); (t.image as ImageBitmap).close(); }
}
const coming = new Map<ActorType, Promise<void>>();
/** Load the drawings of these. `plain`: without the second sheet, which the lobby does not need. */
export async function loadActors(renderer: THREE.WebGLRenderer, types: readonly ActorType[], plain = false): Promise<void> {
  await Promise.all(types.map(async (type) => {
    const extra = plain ? undefined : MORE[type];
    if (!atlases.has(type)) {
      let p = coming.get(type);
      if (!p) {
        p = (async () => {
          const [a, b] = await Promise.all([loadAtlas(type), extra && loadAtlas(extra)]);
          portraits.set(type, framePicture(a, "idle_sw"));
          upload(renderer, a);
          if (b) { upload(renderer, b); more.set(type, b); }
          atlases.set(type, a);
        })().finally(() => coming.delete(type));
        coming.set(type, p);
      }
      await p;
    }
    if (!extra || more.has(type)) return;
    const b = await loadAtlas(extra);
    if (more.has(type)) return;
    upload(renderer, b);
    more.set(type, b);
  }));
}
export const hasActor = (type: ActorType): boolean => atlases.has(type);
/** Free the drawings of everybody who is not in `keep`. Returns their sheets, for who still draws with them. */
export function dropActors(keep: ReadonlySet<ActorType>): THREE.Texture[] {
  const gone: THREE.Texture[] = [];
  for (const [type, a] of atlases) {
    if (keep.has(type)) continue;
    gone.push(a.art.map, ...(more.has(type) ? [more.get(type)!.art.map] : []));
    atlases.delete(type);
    more.delete(type);
    for (const name of sheetsOf(type)) dropAtlas(name);
  }
  return gone;
}

const portraits = new Map<ActorType, HTMLCanvasElement>();
export const portrait = (type: ActorType) => portraits.get(type)!;

const DIRS = ["s", "sw", "w", "nw", "n"] as const;
const DEG = 180 / Math.PI;

export const typeOf = (id: string): ActorType => (id in FIGURES ? (id as ActorType) : "tyranid");

/** One character: where it is, what pose it holds, how it reacts to being hit. */
export class Actor {
  readonly sprite: InkSprite;
  readonly figure: Figure;
  readonly scale: number;
  x: number;
  y: number;
  /** Where the server says it is. Drawn position glides toward it. */
  tx: number;
  ty: number;
  /** Where it looks, screen angle (0 = right, 90° = down). */
  angle = Math.PI * 0.75;
  moving = false;
  hitSeq = 0;
  wasAttacking = false;
  shockedUntil = 0;
  invincibleUntil = 0;
  /** Health still shown in white after a blow, before it drains away. */
  chip = 1;
  private chipHold = 0;
  hp = 1; maxHp = 1; shield = 0; maxShield = 0; level = 1;
  name = "";
  /** Set when this one stands in front of the local player. */
  covers = false;
  /** Last synced server object, still readable after removal. */
  state: any = null;

  /** A boot came down in this frame: 0 = none, else -1 or 1 for the side. */
  footfall = 0;
  private walked = 0;
  private drag = 0;
  private lean = 0;

  /** A boss's move: which drawing of it is the blow, how long until that one, and how many blows follow. */
  private script: { anim: string; strike: number; windup: number; blows: number; every: number; at: number } | null = null;
  /** A boss that changes its body: what the names of its drawings now begin with. */
  form = "";
  /** The drawings of a move in the present form, or the plain ones. */
  private named(anim: string): string { return this.form && this.frames[`${this.form}${anim}_s`] ? this.form + anim : anim; }
  has(anim: string): boolean { return !!this.frames[`${anim}_s`]; }
  private count(anim: string): number { return this.frames[`${this.named(anim)}_s`]?.length ?? 1; }
  perform(anim: string, strike: number, windup: number, blows = 1, every = 0): void {
    if (this.dying < 0) this.script = { anim, strike, windup, blows, every, at: this.clock };
  }
  /** The drawing of the running script, or -1 once it is over. */
  private scripted(): number {
    const s = this.script!;
    const t = this.clock - s.at;
    if (t < s.windup) return Math.floor((t / s.windup) * s.strike);
    const blow = Math.min(s.blows - 1, s.every ? Math.floor((t - s.windup) / s.every) : 0);
    const since = t - s.windup - blow * s.every;
    // Between two blows it only draws back by one drawing
    if (blow < s.blows - 1) return since < s.every * 0.6 ? s.strike : s.strike - 1;
    const frame = s.strike + Math.floor(since * 9);
    return frame < this.count(s.anim) ? frame : -1;
  }
  private winceAt = 0;

  /** Runs behind a raised shield. */
  charging = false;

  private readonly frames: Record<string, Frame[]>;
  private readonly sheets: [main: SpriteArt, more?: SpriteArt];
  private clock = Math.random() * 10;
  private stepAt = Math.random();
  private px: number;
  private py: number;
  private still = 1;
  private dir = 1;
  private flip = false;
  private move: Move | null = null;
  private moveAt = 0;
  /** While shooting on the run the gun stays up. */
  private aimUntil = -1;
  private flash = 0;
  private hit = 0;
  private hitX = 0;
  private hitY = 0;
  private kickT = 0;
  private kickAngle = 0;
  private kickPower = 4;
  private dying = -1;
  /** On one knee until a teammate helps. */
  knocked = false;

  constructor(readonly type: ActorType, x: number, y: number, readonly elite = false, parent?: THREE.Object3D) {
    this.figure = FIGURES[type];
    this.scale = elite ? 1.6 : 1;
    const { art, frames } = atlases.get(type)!;
    const extra = more.get(type);
    this.frames = extra ? { ...frames, ...extra.frames } : frames;
    this.sheets = [art, extra?.art].map((s) => s && { ...s, unit: s.unit! * this.scale }) as [SpriteArt, SpriteArt?];
    this.onMore = extra ? new Set(Object.keys(extra.frames)) : null;
    this.sprite = new InkSprite(this.sheets[0], { shadow: true, line: elite || this.figure.boss ? 1.3 : 0.75 });
    if (elite) this.sprite.u.uHaloSize.value = 1.8;
    this.x = this.tx = this.px = x;
    this.y = this.ty = this.py = y;
    this.pose("idle", 0);
    if (parent) this.sprite.addTo(parent);
  }

  get feetY(): number { return this.y + this.figure.feetY * this.scale; }
  get topY(): number { return this.feetY - this.figure.tall * this.scale; }
  get isDead(): boolean { return this.dying >= 1; }
  /** Just struck down: the bar stays while its last piece drains. */
  get justDied(): boolean { return this.dying >= 0 && this.dying < 0.45; }

  /** Turn toward an angle. Small wobbles do not flip the drawing back and forth. */
  face(angle: number): void {
    this.angle = angle;
    const side = Math.cos(angle);
    const pitch = Math.atan2(Math.sin(angle), Math.abs(side)) * DEG; // 90 = down, -90 = up
    if (Math.abs(pitch - (90 - this.dir * 45)) > 29) this.dir = Math.max(0, Math.min(4, Math.round((90 - pitch) / 45)));
    if (Math.abs(side) > 0.12) this.flip = side > 0;
  }

  private readonly onMore: Set<string> | null;
  private pose(anim: string, frame: number): void {
    let name = `${this.named(anim)}_${DIRS[this.dir]}`;
    if (!this.frames[name]) name = `${this.named("idle")}_${DIRS[this.dir]}`;
    const list = this.frames[name];
    if (this.onMore) this.sprite.use(this.sheets[this.onMore.has(name) ? 1 : 0]!);
    this.sprite.show(list[Math.min(list.length - 1, Math.max(0, frame))]);
  }

  /** Play a move once, from its first drawing. */
  act(move: Move): void {
    if (this.dying >= 0 || this.knocked) return;
    if (this.figure.boss && move !== "die") {
      // Too big to stagger at every shot
      if (move !== "hit" || this.script || this.clock - this.winceAt < 1.6) return;
      this.winceAt = this.clock;
    }
    if ((this.move === "rise" || this.charging) && move === "hit") return;
    if (!this.frames[`${move}_s`] && this.frames.attack_s) move = "attack";
    if (move === "hit" && this.move && this.move !== "hit" && this.move !== "halt") return; // never cancels a swing
    if (move === "shoot") this.aimUntil = this.clock + 0.4;
    // The same blow again and again: each one is drawn to its end before the next
    const since = this.clock - this.moveAt;
    const length = this.count(move) / FPS[move];
    this.haste = move === this.lastMove && QUICK.has(move) && since < length + 0.1 ? Math.max(1, Math.min(1.8, length / Math.max(0.01, since))) : 1;
    this.lastMove = move;
    this.move = move;
    this.moveAt = this.clock;
  }
  private haste = 1;
  private lastMove: Move | null = null;

  private zapUntil = -1;
  /**
   * Lightning, which comes three times a second while its key is held. The arm stays out between two
   * of them, and walking goes on: starting the whole move again each time looks like stutter.
   * True when it was still at it.
   */
  zap(angle: number): boolean {
    const held = this.clock < this.zapUntil;
    if (this.type !== "player" || this.dying >= 0 || this.knocked) return false;
    this.face(angle);
    this.zapUntil = this.clock + 0.5;
    this.aimUntil = this.zapUntil;
    if (!this.moving && this.move !== "cast") this.act("cast");
    return held;
  }

  /** Down on one knee, or up again. */
  kneel(on: boolean): void {
    if (on === this.knocked) return;
    this.knocked = false; // or act() refuses
    this.move = null;
    this.act(on ? "kneel" : "rise");
    this.knocked = on;
  }

  /** Short backward snap when casting, harder for a gun. */
  recoil(angle: number, power = 4): void {
    this.kickT = 1;
    this.kickPower = power;
    this.kickAngle = angle + Math.PI;
  }

  takeHit(angle: number, power: number, color: number): void {
    this.hit = 1;
    this.flash = 1;
    this.hitX = Math.cos(angle) * power;
    this.hitY = Math.sin(angle) * power * 0.6;
    this.sprite.u.uFlashColor.value.set(color);
    this.chipHold = 0.3;
    this.act("hit");
  }

  /** The white part of the health bar: waits for the flash, then runs down. */
  private drain(dt: number): void {
    if (this.hp >= this.chip || this.chip > this.maxHp) { this.chip = Math.max(0, this.hp); this.chipHold = 0; return; }
    if ((this.chipHold -= dt) > 0) return;
    this.chip = Math.max(this.hp, this.chip - Math.max(this.maxHp * 0.5, (this.chip - this.hp) * 7) * dt);
  }

  die(angle: number): void {
    this.dying = 0;
    this.script = null;
    this.hp = 0;
    this.chipHold = 0.1;
    this.move = "die";
    // From the knee he only has to fall over
    this.moveAt = this.clock - (this.knocked ? 3 / FPS.die : 0);
    this.knocked = false;
    this.flash = 1;
    this.sprite.u.uFlashColor.value.set(0xffffff);
    this.face(angle + Math.PI); // falls away from the blow
    this.hitX = Math.cos(angle) * 14;
    this.hitY = Math.sin(angle) * 8;
  }

  private fromX = 0;
  private fromY = 0;
  private toX = NaN;
  private toY = NaN;
  private since = 0;
  /** Usual time between two server updates, s. */
  private every = 0.05;
  /**
   * The server speaks about 20 times a second. Walk at an even speed from the drawn place to
   * the new one and arrive as the next update comes: rushing there and waiting looks like stutter.
   */
  private glide(dt: number): void {
    if (this.tx !== this.toX || this.ty !== this.toY) {
      if (this.since < 0.2) this.every += (Math.max(0.012, this.since) - this.every) * 0.15;
      [this.fromX, this.fromY, this.toX, this.toY, this.since] = [this.x, this.y, this.tx, this.ty, 0];
      if (Math.hypot(this.tx - this.x, this.ty - this.y) > 160) [this.fromX, this.fromY] = [this.tx, this.ty];
    }
    this.since += dt;
    const k = Math.min(1, this.since / (this.every * 1.15));
    this.x = this.fromX + (this.toX - this.fromX) * k;
    this.y = this.fromY + (this.toY - this.fromY) * k;
  }

  /** `dt` runs always, `art` stops during hit-stop. `follow`: placed by the server, not by this client. */
  update(dt: number, art: number, follow: boolean, now: number): void {
    const u = this.sprite.u;
    if (follow) this.glide(dt);
    const went = Math.min(12, Math.hypot(this.x - this.px, this.y - this.py));
    if (follow) {
      // Network positions arrive in steps: a short pause is not a stop
      this.still = went > 0.15 ? 0 : this.still + dt;
      this.moving = this.still < 0.09;
    }
    if (this.knocked) this.moving = false;
    // Weight: the body leans into a start and rocks back on a stop
    const speed = dt > 0 ? Math.max(-260, Math.min(260, (this.x - this.px) / dt)) : 0;
    this.drag += (speed - this.drag) * Math.min(1, dt * 5);
    this.lean += ((speed - this.drag) * 0.00045 - this.lean) * Math.min(1, dt * 14);
    this.px = this.x;
    this.py = this.y;

    this.drain(dt);
    this.clock += art;
    // Every walk starts with a boot on the ground, and ends in a halt
    if (this.moving && !this.walked) this.stepAt = Math.round(this.stepAt * 2) / 2 + 0.04;
    if (!this.moving && this.walked > 0.3 && this.frames.halt_s && !this.move && this.clock >= this.aimUntil) this.act("halt");
    this.walked = this.moving ? this.walked + dt : 0;
    const before = Math.floor(this.stepAt * 2);
    this.stepAt += went / (this.figure.stride * this.scale);
    const beat = Math.floor(this.stepAt * 2);
    this.footfall = this.moving && beat !== before ? (beat % 2 ? 1 : -1) : 0;
    this.flash = Math.max(0, this.flash - art * 9);
    this.hit = Math.max(0, this.hit - art * 6);
    this.kickT = Math.max(0, this.kickT - art * 7);

    if (this.charging) this.script = null;
    const scene = this.script ? this.scripted() : -1;
    if (scene < 0) this.script = null;
    const count = (anim: string) => this.count(anim);
    if (this.script) {
      this.move = null;
      this.pose(this.script.anim, scene);
    } else if (this.charging && this.dying < 0) {
      this.move = null;
      this.pose("charge", Math.floor(((this.stepAt * 0.62) % 1) * count("charge")));
    } else if (this.move) {
      const fps = this.figure.boss && this.move === "die" ? 6 : FPS[this.move] * this.haste;
      const zap = this.move === "cast" && this.clock < this.zapUntil;
      if (zap) this.moveAt = Math.max(this.moveAt, this.clock - ZAP_FRAME / fps);
      const frame = Math.floor((this.clock - this.moveAt) * fps + 1e-4);
      if (frame >= count(this.move) && this.dying < 0) this.move = null;
      else if ((this.move === "shoot" || this.move === "halt" || zap) && this.moving) this.move = null; // the running version takes over
      else this.pose(this.move, frame);
    }
    if (!this.move && !this.charging && !this.script) {
      const walk = this.clock < this.aimUntil && this.frames.strafe_s ? "strafe" : "walk";
      if (this.knocked) this.pose("knocked", Math.floor(this.clock * 6) % count("knocked"));
      else if (this.moving) this.pose(walk, Math.floor((this.stepAt % 1) * count(walk)));
      else this.pose("idle", Math.floor(this.clock * 7) % count("idle"));
    }

    const kick = this.kickT * this.kickT; // snaps back at once, settles slowly
    let ox = this.hitX * this.hit + Math.cos(this.kickAngle) * kick * this.kickPower;
    let oy = this.hitY * this.hit + Math.sin(this.kickAngle) * kick * this.kickPower * 0.62;
    if (this.dying >= 0) {
      this.dying += art / (this.figure.boss ? 2.6 : 1.15);
      const out = 1 - (1 - Math.min(1, this.dying * 1.8)) ** 3;
      ox = this.hitX * 2.2 * out;
      oy = this.hitY * 1.6 * out;
      u.uDissolve.value = Math.max(0, (this.dying - 0.6) / 0.4);
    }

    // A heavy shot rocks the whole body back from the feet
    u.uLean.value = this.lean + (this.kickPower > 4 ? -Math.sign(Math.cos(this.kickAngle + Math.PI)) * Math.abs(Math.cos(this.kickAngle)) * kick * this.kickPower * 0.011 : 0);
    u.uFlip.value = this.flip ? -1 : 1; // drawings face left
    u.uFlash.value = this.flash > 0.45 ? 1 : 0;
    u.uFrost.value = now < this.shockedUntil ? 1 : 0;
    const alpha = this.move === "rise" ? 1 : this.figure.boss ? (this.covers ? 0.65 : 1) : now < this.invincibleUntil || this.covers ? 0.5 : 1;
    u.uAlpha.value += (alpha - u.uAlpha.value) * Math.min(1, dt * 12);
    this.sprite.place(this.x + ox, this.feetY + oy);
  }

  /** A flat-colour copy left behind by a dash. */
  ghost(parent: THREE.Object3D, x: number, y: number, color: number): { sprite: InkSprite; age: number } {
    const g = new InkSprite(this.sprite.art, { line: 1 });
    for (const k of ["uFrame", "uCell", "uSize", "uAnchor"]) g.u[k].value.copy(this.sprite.u[k].value);
    g.u.uFlip.value = this.sprite.u.uFlip.value;
    g.u.uFlash.value = 1;
    g.u.uFlashColor.value.set(color);
    g.place(x, y + this.figure.feetY * this.scale);
    g.mesh.renderOrder -= 2;
    g.addTo(parent);
    return { sprite: g, age: 0 };
  }

  dispose(): void { this.sprite.dispose(); }
}
