import * as THREE from "three";
import { CARD_SHEET } from "../ui/cards";
import { cardFrameForLevel, rarityBaseFrame, RARITY_COLORS, asRarity, SKILL_CARDS, type SkillId } from "@client/config/skillDefs";
import { Kind, type Fx } from "../render/fx";
import { LAYER } from "../render/glsl";
import { loadMap, loadTexture, MAPS, type GameMap, type MapId } from "../render/map";
import type { Bar, Overlay } from "../render/overlay";
import { InkSprite, type SpriteArt } from "../render/sprite";
import type { Light, Stage } from "../render/stage";
import { Actor, FIGURES, typeOf, type ActorType } from "./actors";

const TRACER = { yellow: [0xffc928, 0xff7a1a], blue: [0x46b4ff, 0x1c5fd0], purple: [0xc36bff, 0x7a24d0] } as const;
const FOE = [0xff5a3c, 0xa81824] as const;
const GAUSS = [0x7dff6a, 0x16a03c] as const;
const VORTEX = { grey: [0xd8dbe6, 0x6b7186], brown: [0xe0a05a, 0x7d4420], purple: [0xd08bff, 0x6d22b8] } as const;
const CLAW = { player: [0xf4e7c9, 0xb8253a], enemy: [0xffc2ec, 0x7a1fa0] } as const;
const DUST = [0xd9ccb2, 0x9a8b74] as const;
const CRIT_WORDS = ["KRAK!", "BLAM!", "WHAM!", "THOK!"];
const KILL_WORDS = ["SPLAT!", "KRUNCH!", "SKRAK!"];
const tints = new Map<number, THREE.Color>();
const tint = (hex: number) => tints.get(hex) ?? tints.set(hex, new THREE.Color(hex)).get(hex)!;
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

interface CardDrop { base: InkSprite; art: InkSprite; beam: Fx; x: number; y: number; state: any; born: number }

/**
 * Turns the synced room state into pictures. It compares the state with what is
 * on screen every frame, so there are no listeners to leak between maps.
 */
export class World {
  map: GameMap | null = null;
  /** The loot the player is pointing at, drawn with a bright edge. */
  lootTarget = "";
  private beacon: Fx | null = null;
  readonly players = new Map<string, Actor>();
  readonly enemies = new Map<string, Actor>();
  readonly cards = new Map<string, CardDrop>();
  onElite: (enemy: any) => void = () => {};
  onEliteDown: () => void = () => {};

  private group = new THREE.Group();
  private dying: Actor[] = [];
  private ghosts: { sprite: InkSprite; age: number }[] = [];
  private shots = new Map<string, { fx: Fx; x: number; y: number; angle: number; color: readonly [number, number]; /** Path so far, speed, when it last moved, and where it is drawn. */ went: number; vx: number; vy: number; at: number; dx: number; dy: number }>();
  private slams = new Map<string, { x: number; y: number; travelled: number }>();
  private vortexes = new Map<string, { fx: Fx; exploded: boolean; radius: number; color: number }>();
  private seen = new Set<string>();
  private later: { at: number; run: () => void }[] = [];
  private cardTex!: THREE.Texture;
  private time = 0;
  private loadingId: MapId | null = null;
  /** Until when a teammate looks where it shot instead of where it walks. */
  private aims = new Map<string, number>();

  constructor(readonly stage: Stage, readonly overlay: Overlay) {
    stage.scene.add(this.group);
  }

  /** One of every kind of drawing, never shown and never thrown away: it keeps their shaders alive. */
  private samples = new THREE.Group();

  async preload(): Promise<void> {
    this.cardTex = await loadTexture(CARD_SHEET);
    const card = new InkSprite(this.cardArt(0).art, { shadow: true });
    card.addTo(this.samples);
    // A stock to draw from: whoever dies or is picked up goes back into it
    const stock: { dispose(): void }[] = [];
    for (const type of Object.keys(FIGURES) as ActorType[]) {
      const first = new Actor(type, -9999, -9999, false, this.samples);
      for (let i = 0; i < (type === "player" ? 4 : 12); i++) stock.push(new Actor(type, -9999, -9999, false, this.samples));
      if (type === "player") for (let i = 0; i < 6; i++) stock.push(first.ghost(this.samples, -9999, -9999, 0).sprite);
    }
    for (let i = 0; i < 24; i++) {
      const s = new InkSprite(this.cardArt(0).art, { shadow: i % 2 === 0 });
      s.addTo(this.samples);
      stock.push(s);
    }
    await this.stage.warm(this.samples);
    for (const s of stock) s.dispose();
    this.stage.fx.warm();
    await this.stage.warm(this.stage.fx.group);
    this.overlay.warm([...CRIT_WORDS, ...KILL_WORDS]);
    await this.stage.renderer.compileAsync(this.stage.postScene, new THREE.Camera());
    this.stage.render();
  }

  /** Load a map and get it ready to draw, long before anybody goes there. */
  async prepareMap(id: MapId): Promise<GameMap> {
    const map = await loadMap(id);
    await map.prepare?.(this.stage.renderer);
    if (!this.ready.has(id)) await this.stage.warm(map.group);
    this.ready.add(id);
    return map;
  }
  private ready = new Set<MapId>();

  /** Swap maps. Everything from the old one goes without death effects. */
  async setMap(id: MapId): Promise<boolean> {
    if (this.map?.id === id || this.loadingId === id) return false;
    this.loadingId = id;
    const next = await this.prepareMap(id);
    if (this.loadingId !== id) return false;
    this.loadingId = null;
    this.clear();
    this.map?.group.removeFromParent();
    this.map = next;
    this.stage.scene.add(next.group);
    this.stage.setMap(next.data.widthPx, next.data.heightPx, MAPS[id].cool, MAPS[id].warm);
    return true;
  }

  clear(): void {
    for (const m of [this.players, this.enemies]) {
      for (const a of m.values()) a.dispose();
      m.clear();
    }
    for (const a of this.dying) a.dispose();
    for (const g of this.ghosts) g.sprite.dispose();
    for (const c of this.cards.values()) { c.base.dispose(); c.art.dispose(); }
    this.dying = [];
    this.ghosts = [];
    this.later = [];
    this.cards.clear();
    this.beacon = null;
    this.shots.clear();
    this.slams.clear();
    this.vortexes.clear();
    this.seen.clear();
    this.stage.fx.clear();
  }

  addPlayer(id: string, x: number, y: number): Actor {
    const a = new Actor("player", x, y, false, this.group);
    this.players.set(id, a);
    return a;
  }

  /** Bring the picture in line with the room. */
  sync(state: any, localId: string): void {
    const me = state?.players?.get?.(localId);
    if (!me || !this.map || me.currentMapId !== this.map.id) return;
    const inLobby = this.map.id === "lobby";
    const local = this.players.get(localId);

    const present = new Set<string>();
    state.players.forEach((p: any, id: string) => {
      if (p.currentMapId !== me.currentMapId) return;
      present.add(id);
      const a = this.players.get(id) ?? this.addPlayer(id, p.x, p.y);
      this.readStats(a, p);
      a.name = p.displayName ?? "";
      if (id !== localId) {
        if (Math.hypot(p.x - a.tx, p.y - a.ty) > 0.5 && this.time > (this.aims.get(id) ?? 0)) a.face(Math.atan2(p.y - a.ty, p.x - a.tx));
        a.tx = p.x;
        a.ty = p.y;
      }
      this.checkHit(a, p, id === localId);
    });
    for (const [id, a] of this.players)
      if (!present.has(id)) { a.dispose(); this.players.delete(id); }
    if (inLobby) return;

    this.syncEnemies(state, local);
    this.syncShots(state, localId);
    this.syncCasts(state, localId);
    this.syncSlams(state);
    this.syncVortexes(state);
    this.syncCards(state);
  }

  private readStats(a: Actor, s: any): void {
    a.state = s;
    a.hp = s.currentHealth ?? 1;
    a.maxHp = s.maxHealth ?? 1;
    a.shield = s.shield ?? 0;
    a.maxShield = s.maxShield ?? 0;
    a.level = s.level ?? 1;
    a.shockedUntil = s.shockUntil ?? 0;
    a.invincibleUntil = s.invincibleUntil ?? 0;
  }

  private checkHit(a: Actor, s: any, isLocal: boolean): void {
    const seq = s.hitSeq ?? 0;
    if (seq === a.hitSeq) return;
    a.hitSeq = seq;
    const dmg = s.lastHitDamage ?? 0;
    const crit = !!s.lastHitCrit;
    const angle = this.hitAngle(a);
    const mid = a.y - 4;
    a.takeHit(angle, crit ? 11 : 7, 0xffffff);
    if (dmg > 0) this.overlay.number(a.x, a.topY + (a.elite ? -14 : 8), dmg, crit, !!s.lastHitShielded);
    if (isLocal) {
      this.stage.shake(crit ? 0.4 : 0.25);
      this.stage.shove(angle, crit ? 4 : 2);
      this.stage.splitPlates(crit ? 1 : 0.5);
    }
    // An ordinary hit is the white flash and the number, nothing more
    if (!crit) return;
    const [light, dark] = s.lastHitShielded ? [0x9be4ff, 0x2d8fe0] : a.figure.blood;
    for (let i = 0; i < 5; i++) this.chunk(a.x, mid, angle + (Math.random() - 0.5) * 1.6, light, dark, 4);
    if (!isLocal && Math.random() < 0.35) this.overlay.word(a.x, a.topY, pick(CRIT_WORDS), "#ff8a1f", 46);
  }

  /** Away from whoever most likely hit it: the nearest actor on the other side. */
  private hitAngle(a: Actor): number {
    const from = a.type === "player" ? this.enemies : this.players;
    let best = 400;
    let angle = Math.random() * 6.28;
    for (const o of from.values()) {
      const d = Math.hypot(a.x - o.x, a.y - o.y);
      if (d < best) { best = d; angle = Math.atan2(a.y - o.y, a.x - o.x); }
    }
    return angle;
  }

  private syncEnemies(state: any, local?: Actor): void {
    const present = new Set<string>();
    state.enemies?.forEach((e: any, id: string) => {
      present.add(id);
      let a = this.enemies.get(id);
      if (!a) {
        a = new Actor(typeOf(e.typeId), e.x, e.y, !!e.isElite, this.group);
        a.hitSeq = e.hitSeq ?? 0;
        this.enemies.set(id, a);
        this.puffs(a.x, a.feetY - 4, a.elite ? 9 : 4, a.elite ? 26 : 15);
        if (a.elite) {
          this.stage.fx.spawn(Kind.crack, { x: a.x, y: a.feetY, size: 90, life: 6, arc: 3.1, layer: LAYER.decal });
          this.stage.shake(0.5);
          this.onElite(e);
        }
      }
      // Eyes on the nearest player; the server only syncs left or right
      const prey = this.nearest(e.x, e.y, 700, false);
      if (prey) a.face(Math.atan2(prey.y - e.y, prey.x - e.x));
      else if (Math.hypot(e.x - a.tx, e.y - a.ty) > 0.5) a.face(Math.atan2(e.y - a.ty, e.x - a.tx));
      a.tx = e.x;
      a.ty = e.y;
      this.readStats(a, e);
      if (e.attacking && !a.wasAttacking) a.act("attack");
      a.wasAttacking = !!e.attacking;
      this.checkHit(a, e, false);
    });
    for (const [id, a] of this.enemies) {
      if (present.has(id)) continue;
      this.enemies.delete(id);
      this.kill(a, local);
    }
  }

  private kill(a: Actor, local?: Actor): void {
    const s = a.state ?? {};
    const angle = local ? Math.atan2(a.y - local.y, a.x - local.x) : this.hitAngle(a);
    const crit = !!s.lastHitCrit;
    const [light, dark] = a.figure.blood;
    if ((s.hitSeq ?? 0) !== a.hitSeq && s.lastHitDamage > 0) this.overlay.number(a.x, a.topY + 14, s.lastHitDamage, crit, false);
    a.die(angle);
    this.dying.push(a);
    const k = a.scale;
    this.stage.fx.spawn(Kind.splat, { x: a.x + Math.cos(angle) * 14, y: a.feetY - 4, size: [36 * k, 23 * k], angle: 0, life: 7, light: dark, dark: new THREE.Color(dark).multiplyScalar(0.55).getHex(), layer: LAYER.decal });
    if (a.elite) this.stage.fx.spawn(Kind.star, { x: a.x, y: a.y, size: 58 * k, life: 0.36, light: 0xffffff, dark: light });
    for (let i = 0; i < 7 * k; i++) this.chunk(a.x, a.y, angle + (Math.random() - 0.5) * 2.4, light, dark, 5 * k);
    this.puffs(a.x, a.feetY - 6, 4, 16 * k);
    if (a.elite) this.stage.shake(0.9);
    this.stage.shove(angle, a.elite ? 9 : 1.5);
    if (a.elite) {
      this.stage.impactFrame(a.x, a.y, true);
      this.overlay.word(a.x, a.topY, "KA-BOOM!", "#e0261f", 92);
      this.onEliteDown();
    } else if (crit || Math.random() < 0.2) this.overlay.word(a.x, a.topY, pick(KILL_WORDS), crit ? "#e0261f" : "#ff8a1f", crit ? 58 : 46);
  }

  private chunk(x: number, y: number, angle: number, light: number, dark: number, size: number): void {
    const v = 60 + Math.random() * 150;
    this.stage.fx.spawn(Kind.shard, {
      x, y: y + 12, size: size * (0.6 + Math.random() * 0.8), life: 0.55 + Math.random() * 0.3,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v * 0.6, up: 90 + Math.random() * 130, spin: 9, light, dark,
    });
  }

  private puffs(x: number, y: number, n: number, size: number, [light, dark]: readonly [number, number] = DUST): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random();
      this.stage.fx.spawn(Kind.puff, {
        x: x + Math.cos(a) * size * 0.5, y: y + Math.sin(a) * size * 0.3, size: size * (0.6 + Math.random() * 0.5), life: 0.42 + Math.random() * 0.25,
        vx: Math.cos(a) * 46, vy: Math.sin(a) * 26 - 10, light, dark, layer: LAYER.actor + y + 6,
      });
    }
  }

  private aim(a: Actor, angle: number, move: "shoot" | "slash" | "slam" | "cast" | "dash"): void {
    a.face(angle);
    a.act(move);
    for (const [id, p] of this.players) if (p === a) this.aims.set(id, this.time + 0.35);
  }

  /** The closest enemy or player to a point. With `toward`, those in that direction come first. */
  nearest(x: number, y: number, max: number, enemy: boolean, toward?: { x: number; y: number } | null): Actor | null {
    let best = toward ? max * 2 : max;
    const len = toward ? Math.hypot(toward.x, toward.y) : 1;
    let hit: Actor | null = null;
    for (const a of (enemy ? this.enemies : this.players).values()) {
      let d = Math.hypot(a.x - x, a.y - y);
      if (d >= max) continue;
      // Outside about 50 degrees to either side: only when nobody is inside
      if (toward && (a.x - x) * toward.x + (a.y - y) * toward.y < 0.64 * d * len) d += max;
      if (d < best) { best = d; hit = a; }
    }
    return hit;
  }

  /** Lasers run on between server updates, or they would hop along. */
  private flyShots(dt: number): void {
    for (const s of this.shots.values()) {
      const ahead = Math.min(0.08, this.time - s.at);
      const k = 1 - Math.exp(-30 * dt);
      s.dx += s.vx * dt;
      s.dy += s.vy * dt;
      s.dx += (s.x + s.vx * ahead - s.dx) * k;
      s.dy += (s.y + s.vy * ahead - s.dy) * k;
      const half = Math.min(42, 8 + s.went / 2); // grows out of the muzzle
      s.fx.resize(half, 9);
      s.fx.x = s.dx - Math.cos(s.angle) * (half - 8);
      s.fx.y = s.dy - Math.sin(s.angle) * (half - 8);
      s.fx.angle = s.angle;
    }
  }

  private syncShots(state: any, localId: string): void {
    const present = new Set<string>();
    state.projectiles?.forEach((p: any, id: string) => {
      present.add(id);
      let s = this.shots.get(id);
      if (!s) {
        const color = p.faction === "enemy" ? (this.nearest(p.x, p.y, 70, true)?.type === "necron" ? GAUSS : FOE) : TRACER[p.colorTier as keyof typeof TRACER] ?? TRACER.yellow;
        const shooter = this.nearest(p.x, p.y, 70, p.faction === "enemy");
        const angle = shooter ? Math.atan2(p.y - shooter.y, p.x - shooter.x) : 0;
        if (shooter) {
          if (shooter.type === "player") this.aim(shooter, angle, "shoot");
          else if (!shooter.state?.attacking) shooter.act("attack");
          const mine = shooter === this.players.get(localId);
          shooter.recoil(angle, shooter.type === "player" ? 11 : 6);
          if (mine) this.stage.shove(angle + Math.PI, 4);
          const mx = shooter.x + Math.cos(angle) * 38 * shooter.scale;
          const my = shooter.y + Math.sin(angle) * 38 * shooter.scale;
          // Muzzle: a hot lance forward and two short jets to the sides
          this.stage.fx.spawn(Kind.tracer, { x: mx + Math.cos(angle) * 16, y: my + Math.sin(angle) * 16, size: [30, 17], life: 0.09, angle, light: color[0], dark: color[1] });
          for (const side of [-1, 1]) this.stage.fx.spawn(Kind.tracer, { x: mx + Math.cos(angle + side * 1.1) * 9, y: my + Math.sin(angle + side * 1.1) * 9, size: [13, 8], life: 0.09, angle: angle + side * 1.1, light: color[0], dark: color[1] });
          this.stage.flash(mx, my, 150, color[0], 1.1, 0.1);
          this.chunk(shooter.x, shooter.y, angle + Math.PI + 0.6, 0xf0c060, 0x9a6a20, 2);
        }
        const fx = this.stage.fx.spawn(Kind.tracer, { x: p.x, y: p.y, size: [8, 9], life: 1, loop: true, angle, light: color[0], dark: color[1] });
        s = { fx, x: p.x, y: p.y, angle, color, went: 0, vx: 0, vy: 0, at: this.time, dx: p.x, dy: p.y };
        this.shots.set(id, s);
      }
      const step = Math.hypot(p.x - s.x, p.y - s.y);
      if (step > 0.5) {
        s.angle = Math.atan2(p.y - s.y, p.x - s.x);
        const dt = Math.max(0.008, this.time - s.at);
        [s.vx, s.vy, s.at] = [(p.x - s.x) / dt, (p.y - s.y) / dt, this.time];
        s.went += step;
      }
      s.x = p.x;
      s.y = p.y;
    });
    for (const [id, s] of this.shots) {
      if (present.has(id)) continue;
      this.shots.delete(id);
      s.fx.dead = true;
      // A body shows the hit itself; only a wall throws sparks
      if (this.nearest(s.x, s.y, 70, true) || this.nearest(s.x, s.y, 50, false)) continue;
      for (let i = 0; i < 3; i++) this.chunk(s.x, s.y - 8, s.angle + Math.PI + (Math.random() - 0.5) * 1.6, 0xffffff, s.color[0], 2);
      this.stage.flash(s.x, s.y, 70, s.color[0], 0.7, 0.1);
    }
  }

  private syncCasts(state: any, localId: string): void {
    const fx = this.stage.fx;
    state.skillCasts?.forEach((c: any, id: string) => {
      if (this.seen.has(id)) return;
      this.seen.add(id);
      const enemy = c.faction === "enemy";
      const who = this.nearest(c.x, c.y, 60, enemy);
      if (who && c.skillId !== "heal") who.recoil(c.skillId === "claw" ? c.angle + Math.PI : c.angle); // claws lunge forward
      if (who && !enemy) {
        const move = ({ claw: "slash", pulse: "cast", heal: "cast", dash: "dash" } as const)[c.skillId as string];
        if (move) this.aim(who, c.skillId === "claw" || c.skillId === "dash" ? c.angle : who.angle, move);
      }
      const mine = who === this.players.get(localId);
      switch (c.skillId) {
        case "claw": {
          const arc = c.tier === "big" ? 0.9 : c.tier === "mid" ? 0.7 : 0.5;
          fx.spawn(Kind.slash, { x: c.x, y: c.y, size: c.range || 60, life: 0.32, angle: c.angle, arc, light: CLAW[enemy ? "enemy" : "player"][0], dark: CLAW[enemy ? "enemy" : "player"][1] });
          break;
        }
        case "pulse": {
          const r = c.range || 80;
          const [l, d] = c.level >= 6 ? [0xd08bff, 0x7a24d0] : [0x8fe0ff, 0x2a78e0];
          fx.spawn(Kind.ring, { x: c.x, y: c.y, size: r / 0.97, life: 0.5, light: l, dark: d });
          fx.spawn(Kind.star, { x: c.x, y: c.y, size: r * 0.55, life: 0.3, light: l, dark: d });
          fx.spawn(Kind.crack, { x: c.x, y: c.y + 20, size: [r * 0.7, r * 0.5], life: 3, arc: 3.1, layer: LAYER.decal });
          this.stage.flash(c.x, c.y, r * 2.2, l, 1.4, 0.35);
          if (mine) this.stage.shake(0.35);
          break;
        }
        case "heal": {
          const r = c.range || 46;
          fx.spawn(Kind.plus, { x: c.x, y: c.y - 6, size: r, life: 0.9, light: 0x8bf05a, dark: 0x2f9a2c });
          fx.spawn(Kind.ring, { x: c.x, y: c.y + (c.range ? 0 : 24), size: c.range ? r / 0.97 : [r, r * 0.5], life: 0.45, light: 0xb8ff8a, dark: 0x3fae2a, layer: LAYER.groundFx });
          this.stage.flash(c.x, c.y, r * 2, 0x7be04b, 1, 0.5);
          break;
        }
        case "dash": {
          const len = c.range || 100;
          const [dx, dy] = [Math.cos(c.angle), Math.sin(c.angle)];
          fx.spawn(Kind.streaks, { x: c.x - (dx * len) / 2, y: c.y - (dy * len) / 2, size: [len * 0.62, 26], life: 0.32, angle: c.angle, light: 0x9fe0ff });
          this.puffs(c.x - dx * len, c.y - dy * len + 28, 4, 15);
          this.puffs(c.x, c.y + 28, 3, 12);
          if (who) for (let i = 1; i <= 3; i++) this.ghosts.push(who.ghost(this.group, c.x - dx * len * (i / 3.4), c.y - dy * len * (i / 3.4), enemy ? 0xff6a5a : 0x5ab8ff));
          break;
        }
        case "dash_ice": {
          const r = c.range || 50;
          fx.spawn(Kind.ring, { x: c.x, y: c.y, size: r / 0.97, life: 0.4, light: 0xe6fbff, dark: 0x62c4ff });
          for (let i = 0; i < 12; i++) this.chunk(c.x, c.y, (i / 12) * 6.28, 0xe6fbff, 0x62c4ff, 5);
          break;
        }
      }
    });

    state.shockCasts?.forEach((c: any, id: string) => {
      if (this.seen.has(id)) return;
      this.seen.add(id);
      const color = c.level >= 6 ? 0xb266ff : 0x3fa4ff;
      const who = this.nearest(c.x, c.y, 60, c.faction === "enemy");
      who?.recoil(c.aimAngle ?? 0);
      if (who?.type === "player") this.aim(who, c.aimAngle ?? 0, "cast");
      const [cx, cy] = [Math.cos(c.aimAngle ?? 0), Math.sin(c.aimAngle ?? 0)];
      fx.spawn(Kind.cone, { x: c.x, y: c.y, size: 200, life: 0.25, angle: c.aimAngle ?? 0, arc: 0.6, light: color, layer: LAYER.groundFx });
      fx.spawn(Kind.star, { x: c.x + cx * 26, y: c.y + cy * 26, size: 27, life: 0.18, light: 0xdff4ff, dark: color });
      this.stage.flash(c.x, c.y, 210, color, 1.3, 0.2);
      for (const part of String(c.segments || "").split(";")) {
        const [x1, y1, x2, y2, delay] = part.split(",").map(Number);
        if (!Number.isFinite(y2)) continue;
        this.after((delay || 0) / 1000, () => {
          const near = Math.hypot(x1 - c.x, y1 - c.y) < 5;
          fx.bolt(near ? c.x + cx * 26 : x1, near ? c.y + cy * 26 : y1, x2, y2, color);
          fx.spawn(Kind.star, { x: x2, y: y2, size: 30, life: 0.24, light: 0xdff4ff, dark: color });
          this.stage.flash(x2, y2, 150, color, 1.2, 0.2);
        });
      }
    });
    if (this.seen.size > 400) this.seen = new Set([...this.seen].slice(-200));
  }

  private syncSlams(state: any): void {
    const present = new Set<string>();
    state.slams?.forEach((s: any, id: string) => {
      present.add(id);
      const half = 40 * (s.level >= 3 ? 1.1 ** (s.level - 2) : 1); // same as the server hit box
      let m = this.slams.get(id);
      if (!m) {
        m = { x: s.x, y: s.y, travelled: 99 };
        this.slams.set(id, m);
        const who = this.nearest(s.x, s.y, 90, s.faction === "enemy");
        who?.recoil(s.angle);
        if (who?.type === "player") this.aim(who, s.angle, "slam");
        this.stage.shake(who && s.faction !== "enemy" ? 0.55 : 0.3);
        this.stage.fx.spawn(Kind.star, { x: s.x, y: s.y, size: half * 1.2, life: 0.26, light: 0xffe14a, dark: 0xff7a1a });
      }
      m.travelled += Math.hypot(s.x - m.x, s.y - m.y);
      m.x = s.x;
      m.y = s.y;
      if (m.travelled < 24) return;
      m.travelled = 0;
      const [nx, ny] = [-Math.sin(s.angle), Math.cos(s.angle)];
      this.stage.fx.spawn(Kind.crack, { x: s.x - Math.cos(s.angle) * 20, y: s.y - Math.sin(s.angle) * 20, size: half * 0.9, life: 3.5, angle: s.angle, arc: 0.9, layer: LAYER.decal });
      for (let i = -2; i <= 2; i += 2) {
        const [x, y] = [s.x + (nx * half * i) / 2.2, s.y + (ny * half * i) / 2.2];
        this.stage.fx.spawn(Kind.shard, { x, y: y + 8, size: 7 + Math.random() * 8, life: 0.5, up: 120 + Math.random() * 90, vx: Math.cos(s.angle) * 60, vy: Math.sin(s.angle) * 60, spin: 5, light: 0xb9ab92, dark: 0x6a5e50 });
        if (i) this.puffs(x, y, 1, 17);
      }
    });
    for (const id of this.slams.keys()) if (!present.has(id)) this.slams.delete(id);
  }

  private syncVortexes(state: any): void {
    const present = new Set<string>();
    state.vortexes?.forEach((v: any, id: string) => {
      present.add(id);
      let o = this.vortexes.get(id);
      if (!o) {
        const [light, dark] = VORTEX[v.colorTier as keyof typeof VORTEX] ?? VORTEX.grey;
        o = { fx: this.stage.fx.spawn(Kind.vortex, { x: v.x, y: v.y, size: v.radius / 0.95, life: 1, loop: true, light, dark, layer: LAYER.groundFx }), exploded: false, radius: v.radius, color: light };
        this.vortexes.set(id, o);
      }
      o.fx.x = v.x;
      o.fx.y = v.y;
      if (Math.random() < 0.3) {
        const a = Math.random() * 6.28;
        const r = v.radius * 0.95;
        this.stage.fx.spawn(Kind.streaks, { x: v.x + Math.cos(a) * r * 0.6, y: v.y + Math.sin(a) * r * 0.6, size: [30, 7], life: 0.28, angle: a + Math.PI, vx: -Math.cos(a) * 150, vy: -Math.sin(a) * 150, light: o.color });
      }
      if (v.phase === "explode" && v.explosionRadius > 0 && !o.exploded) {
        o.exploded = true;
        const R = v.explosionRadius;
        o.fx.dead = true;
        this.stage.fx.spawn(Kind.star, { x: v.x, y: v.y, size: R * 1.1, life: 0.45, light: 0xffe14a, dark: 0xff6a1a });
        this.stage.fx.spawn(Kind.ring, { x: v.x, y: v.y, size: R / 0.97, life: 0.5, light: 0xffb52e, dark: 0xe0401a });
        this.stage.fx.spawn(Kind.crack, { x: v.x, y: v.y, size: R, life: 6, arc: 3.1, layer: LAYER.decal });
        this.puffs(v.x, v.y, 12, R * 0.3, [0x6a6070, 0x3a3444]);
        for (let i = 0; i < 16; i++) this.chunk(v.x, v.y, Math.random() * 6.28, 0xffc04a, 0xd0501a, 6);
        this.stage.flash(v.x, v.y, R * 3, 0xff9a3a, 2, 0.45);
        this.stage.shake(0.7);
        this.stage.splitPlates(1);
        this.overlay.word(v.x, v.y - R * 0.3, "BOOM!", "#e0261f", 84);
      }
    });
    for (const [id, o] of this.vortexes)
      if (!present.has(id)) { o.fx.dead = true; this.vortexes.delete(id); }
  }

  private cardArt(frame: number): { art: SpriteArt; col: number; row: number } {
    return { art: { map: this.cardTex, cell: [256, 400], size: [21, 33], feet: 0 }, col: frame % 9, row: Math.floor(frame / 9) };
  }

  private syncCards(state: any): void {
    const present = new Set<string>();
    const exit = this.map?.data.exitPoint;
    if (state.exitUnlocked && exit && !this.beacon && this.map?.id !== "lobby") {
      const [x, y] = [exit.x + exit.width / 2, exit.y + exit.height];
      this.beacon = this.stage.fx.spawn(Kind.beam, { x, y: y - 150, size: [64, 150], life: 1, loop: true, light: 0x8bf05a, layer: LAYER.actor + y - 1 });
    }
    state.groundCards?.forEach((g: any, id: string) => {
      present.add(id);
      let c = this.cards.get(id);
      if (!c) {
        const rarity = asRarity(g.card?.rarity);
        const make = (frame: number, line: number, shadow: boolean) => {
          const { art, col, row } = this.cardArt(frame);
          const s = new InkSprite(art, { line, shadow, grow: 3 });
          s.setFrame(col, row, 9, 4);
          s.addTo(this.group);
          return s;
        };
        const skill = (g.skill in SKILL_CARDS ? g.skill : "bolter") as SkillId;
        const base = make(cardFrameForLevel(skill, g.level ?? 1), 1.4, true);
        const art = make(rarityBaseFrame(rarity), 0, false); // the metal border lies over the picture
        const color = RARITY_COLORS[rarity];
        const tall = { common: 34, uncommon: 52, rare: 66, epic: 82, legendary: 110, exotic: 110, unique: 110 }[rarity];
        const beam = this.stage.fx.spawn(Kind.beam, { x: g.x, y: g.y - tall, size: [17, tall], life: 1, loop: true, light: color, layer: LAYER.actor + g.y - 1 });
        c = { base, art, beam, x: g.x, y: g.y, state: g, born: this.time };
        this.cards.set(id, c);
      }
      c.x = g.x;
      c.y = g.y;
      const t = this.time - c.born;
      const hop = t < 0.4 ? Math.sin((t / 0.4) * Math.PI) * 34 : 0;
      const lift = 7 + hop + Math.sin(this.time * 3 + c.x) * 2.5;
      const turn = t < 0.4 ? Math.cos(t * 16) : 1;
      for (const s of [c.base, c.art]) {
        s.u.uLift.value = lift;
        s.u.uFlip.value = turn;
        s.place(c.x, c.y);
      }
      c.art.mesh.renderOrder += 0.5;
      c.base.u.uHaloSize.value = id === this.lootTarget ? 1.5 : 0;
      c.beam.x = c.x;
    });
    for (const [id, c] of this.cards) {
      if (present.has(id)) continue;
      c.base.dispose();
      c.art.dispose();
      c.beam.dead = true;
      this.cards.delete(id);
      this.stage.fx.spawn(Kind.star, { x: c.x, y: c.y - 16, size: 26, life: 0.22, light: 0xffffff, dark: RARITY_COLORS[asRarity(c.state.card?.rarity)] });
    }
  }

  private after(sec: number, run: () => void): void {
    this.later.push({ at: this.time + sec, run });
  }

  update(dt: number, now: number, localId: string): void {
    this.time += dt;
    const art = dt * this.stage.timeScale;
    this.flyShots(dt);
    if (this.later.length) {
      const due = this.later.filter((l) => l.at <= this.time);
      this.later = this.later.filter((l) => l.at > this.time);
      for (const l of due) l.run();
    }

    for (const [id, a] of this.players) {
      a.update(dt, art, id !== localId, now);
      if (a.footfall && this.map?.id !== "lobby") this.puffs(a.x + a.footfall * 8, a.feetY - 1, 2, 9);
    }
    const local = this.players.get(localId);
    for (const a of this.enemies.values()) {
      a.covers = !!local && a.feetY > local.feetY && a.feetY - local.feetY < 62 * a.scale && Math.abs(a.x - local.x) < 26 * a.scale;
      a.update(dt, art, true, now);
      a.sprite.visible = this.stage.isVisible(a.x, a.y, 120);
    }
    this.dying = this.dying.filter((a) => {
      a.update(dt, art, false, now);
      if (a.isDead) a.dispose();
      return !a.isDead;
    });
    this.ghosts = this.ghosts.filter((g) => {
      g.age += art;
      g.sprite.u.uDissolve.value = g.age / 0.35;
      if (g.age > 0.35) g.sprite.dispose();
      return g.age <= 0.35;
    });
    this.drift(dt);
    this.map?.update(this.stage.view, [...this.players.values(), ...this.enemies.values()], dt);
  }

  /** Embers over the lava. */
  private drift(dt: number): void {
    const from = this.map?.embers;
    if (!from?.length) return;
    for (let n = 0; n < 5; n++) {
      if (Math.random() > dt * 9) continue;
      const e = from[Math.floor(Math.random() * from.length)];
      // Only a few of the lava cells are on screen: try again next frame
      const near = from.length > 60 ? this.visibleEmber(from) : e;
      if (!near || !this.stage.isVisible(near.x, near.y, 60)) continue;
      this.stage.fx.spawn(Kind.shard, { x: near.x + (Math.random() - 0.5) * 60, y: near.y, size: 1.6 + Math.random() * 2, life: 1.5 + Math.random(), up: 60 + Math.random() * 60, vx: (Math.random() - 0.5) * 50, vy: -20, spin: 5, light: near.green ? 0xc4ffce : 0xffc23a, dark: near.green ? 0x2fd860 : 0xff5a14, layer: LAYER.air });
    }
  }

  private visibleEmber(from: { x: number; y: number; green?: boolean }[]): { x: number; y: number; green?: boolean } | null {
    for (let i = 0; i < 24; i++) {
      const e = from[Math.floor(Math.random() * from.length)];
      if (this.stage.isVisible(e.x, e.y, 60)) return e;
    }
    return null;
  }

  private lit: Light[] = [];
  lights(): Light[] {
    const out = this.lit;
    out.length = 0;
    for (const l of (this.map?.lights ?? []) as Light[]) {
      if (!this.stage.isVisible(l.x, l.y, l.radius)) continue;
      l.power = 0.75 + 0.12 * Math.sin(this.time * 6 + l.x);
      out.push(l);
    }
    for (const v of this.vortexes.values()) out.push({ x: v.fx.x, y: v.fx.y, radius: v.radius * 1.5, color: tint(v.color), power: 0.45 });
    for (const s of this.shots.values()) out.push({ x: s.x, y: s.y, radius: 80, color: tint(s.color[0]), power: 0.7 });
    const exit = this.beacon && this.map?.data.exitPoint;
    if (exit) out.push({ x: exit.x + exit.width / 2, y: exit.y + exit.height / 2, radius: 210, color: tint(0x8bf05a), power: 0.8 });
    for (const c of this.cards.values()) out.push({ x: c.x, y: c.y, radius: 48, color: tint(RARITY_COLORS[asRarity(c.state.card?.rarity)]), power: 0.35 });
    return out;
  }

  bars(localId: string): Bar[] {
    const inLobby = this.map?.id === "lobby";
    const out: Bar[] = [];
    for (const [id, a] of this.players)
      out.push({ x: a.x, y: a.topY - (inLobby ? 0 : 10), hp: a.hp, chip: a.chip, max: a.maxHp, shield: a.shield, maxShield: a.maxShield, name: inLobby || id !== localId ? a.name : "", friend: true, showBar: !inLobby && !a.justDied });
    for (const a of [...this.enemies.values(), ...this.dying.filter((d) => d.justDied)])
      if (this.stage.isVisible(a.x, a.y)) out.push({ x: a.x, y: a.topY - 8, hp: a.hp, chip: a.chip, max: a.maxHp, shield: a.shield, maxShield: a.maxShield, level: a.level, elite: a.elite, name: a.elite ? a.state?.title : undefined });
    return out;
  }
}
