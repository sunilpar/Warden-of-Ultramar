import * as THREE from "three";
import { BOLTER_DEF, getSlamHalfWidth } from "@server/config/skillDefs";
import { BASH, SWORD } from "@server/config/weaponSkills";
import { RARITY_COLORS, RARITY_NAMES, asRarity } from "../config/skillDefs";
import { serverNow } from "../net/clock";
import { Kind, type Fx } from "../render/fx";
import { LAYER } from "../render/glsl";
import { dropMap, loadMap, MAPS, type GameMap, type MapId } from "../render/map";
import type { Bar, Overlay } from "../render/overlay";
import { FEET } from "../render/landTools";
import { lootArt } from "../render/lootcards";
import { forgetSprites, InkSprite } from "../render/sprite";
import type { Light, Stage } from "../render/stage";
import { Actor, dropActors, FIGURES, hasActor, loadActors, typeOf, type ActorType } from "./actors";
import { Aegis } from "./aegis";
import { Bosses } from "./bosses";
import { Chests, SWELL } from "./chests";
import { Coins } from "./coins";
import { Servos } from "./servos";
import { Spikes } from "./spikes";
import { Vendor } from "./vendor";

const TRACER = { yellow: [0xffc928, 0xff7a1a], blue: [0x46b4ff, 0x1c5fd0], purple: [0xc36bff, 0x7a24d0] } as const;
const FOE = [0xff5a3c, 0xa81824] as const;
const GAUSS = [0x7dff6a, 0x16a03c] as const;
/** Sword and shield: the Emperor's blue, or the red of chaos. */
const STEEL = { player: [0x6fd0ff, 0x1f6ae8], enemy: [0xff5a42, 0xa80f1c] } as const;
const VORTEX = { grey: [0xd8dbe6, 0x6b7186], brown: [0xe0a05a, 0x7d4420], purple: [0xd08bff, 0x6d22b8] } as const;
const CLAW = { player: [0xf4e7c9, 0xb8253a], enemy: [0xffc2ec, 0x7a1fa0] } as const;
const DUST = [0xd9ccb2, 0x9a8b74] as const;
const CRIT_WORDS = ["KRAK!", "BLAM!", "WHAM!", "THOK!"];
const KILL_WORDS = ["SPLAT!", "KRUNCH!", "SKRAK!"];
const tints = new Map<number, THREE.Color>();
const tint = (hex: number) => tints.get(hex) ?? tints.set(hex, new THREE.Color(hex)).get(hex)!;
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

interface CardDrop { sprite: InkSprite; beam: Fx; x: number; y: number; state: any; born: number; /** Thrown out of a chest: where it started, until it lands. */ from: { x: number; y: number } | null }
interface Shot {
  fx: Fx; x: number; y: number; angle: number; color: readonly [number, number]; faction: string;
  /** A flying arc: half its width and how far it gets. */
  arc: { half: number; range: number } | null;
  /** Path so far, speed, when it last moved, and where it is drawn. */
  went: number; vx: number; vy: number; at: number; dx: number; dy: number;
  /** Whom it has met on screen, how many it can go through, and where the last of them stopped it. */
  met: Set<Actor>; chains: number; spent: { x: number; y: number } | null;
}
/** With more enemies than this in view, each of them gets simpler effects. */
const CROWD = 22;
/** Seconds a card is in the air on its way out of a chest. */
const THROW = 0.55;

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
  readonly chests: Chests = new Chests(this);
  readonly coins: Coins = new Coins();
  onElite: (enemy: any) => void = () => {};
  onEliteDown: () => void = () => {};

  onBossDown: (boss: Actor) => void = () => {};

  private group = new THREE.Group();
  readonly bosses: Bosses = new Bosses(this, this.group);
  readonly vendor: Vendor = new Vendor(this, this.group);
  /** The way out is open. */
  private open = false;
  private dying: Actor[] = [];
  private ghosts: { sprite: InkSprite; age: number }[] = [];
  private shots = new Map<string, Shot>();
  private crowd = false;
  private vortexes = new Map<string, { fx: Fx; exploded: boolean; radius: number; color: number }>();
  private seen = new Set<string>();
  private spikes: Spikes;
  readonly aegis: Aegis;
  private servos: Servos;
  /** The local player runs behind the shield: known here before the server answers. */
  running = false;
  private later: { at: number; run: () => void }[] = [];
  private time = 0;
  /** Until when a teammate looks where it shot instead of where it walks. */
  private aims = new Map<string, number>();

  constructor(readonly stage: Stage, readonly overlay: Overlay) {
    stage.scene.add(this.group);
    this.spikes = new Spikes(this, this.group);
    this.aegis = new Aegis(this, this.group);
    this.servos = new Servos(this, this.group);
  }

  /** One of every kind of drawing, never shown and never thrown away: it keeps their shaders alive. */
  private samples = new THREE.Group();

  /** The little the lobby needs: people walking about, sparks over the fires. */
  async preloadLobby(): Promise<void> {
    await loadActors(this.stage.renderer, ["player"], true);
    const one = new Actor("player", -9999, -9999, false, this.samples);
    const { shadows, fx } = this.stage;
    shadows.warm(one.sprite.art.map);
    fx.warm([Kind.shard, Kind.puff]);
    await Promise.all([this.samples, shadows.group, fx.group].map((g) => this.stage.warm(g)).concat(this.stage.renderer.compileAsync(this.stage.postScene, new THREE.Camera()).then(() => {})));
  }

  private common: Promise<void> | null = null;
  /** What every map needs, loaded on the way to the first. */
  preloadGame(): Promise<void> {
    return (this.common ??= this.loadCommon().catch((e) => { this.common = null; throw e; }));
  }
  private async loadCommon(): Promise<void> {
    const { renderer, fx } = this.stage;
    const [chest] = await Promise.all([this.chests.preload(renderer), this.spikes.preload(renderer), this.aegis.preload(renderer), this.servos.preload(renderer), this.bosses.preload(renderer, this.samples), this.vendor.preload(renderer), loadActors(renderer, ["player"])]);
    chest.addTo(this.samples);
    this.coins.preload(this.group);
    const { art } = lootArt("bolter", "common");
    new InkSprite(art, { shadow: true }).addTo(this.samples);
    this.spikes.make(1, this.samples);
    // A stock to draw from: whoever dies or is picked up goes back into it
    const stock: { dispose(): void }[] = [];
    const first = new Actor("player", -9999, -9999, false, this.samples);
    stock.push(first);
    for (let i = 0; i < 3; i++) stock.push(new Actor("player", -9999, -9999, false, this.samples));
    for (let i = 0; i < 6; i++) stock.push(first.ghost(this.samples, -9999, -9999, 0).sprite);
    for (let i = 0; i < 16; i++) { const s = new InkSprite(art, { shadow: true }); s.addTo(this.samples); stock.push(s); }
    for (let i = 0; i < 48; i++) stock.push(this.spikes.make(1, this.samples));
    for (let i = 0; i < 6; i++) stock.push(this.aegis.make(i % 2 === 0, this.samples));
    fx.warm();
    await this.stage.warm(this.samples);
    await this.stage.warm(this.group);
    await this.stage.warm(fx.group);
    for (const s of stock) s.dispose();
    this.overlay.warm([...CRIT_WORDS, ...KILL_WORDS, "LOOT!", "JACKPOT!", "BROKEN!", "THE EMPEROR PROTECTS!"]);
  }

  /** The enemies of one map and nobody else's. */
  async cast(types: readonly ActorType[]): Promise<void> {
    for (const map of dropActors(new Set<ActorType>(["player", ...types]))) { forgetSprites(map); this.stage.shadows.forget(map); }
    const fresh = types.filter((t) => !hasActor(t));
    await loadActors(this.stage.renderer, types);
    const box = new THREE.Group();
    const stock = fresh.flatMap((t) => Array.from({ length: FIGURES[t].boss ? 1 : 12 }, () => new Actor(t, -9999, -9999, false, box)));
    if (stock.length) await this.stage.warm(box);
    for (const a of stock) a.dispose();
  }

  private left = false;
  /** Empty the stage before another map is loaded, so the two are never in memory together. */
  leaveMap(): void {
    if (this.left) return;
    this.left = true;
    this.clear();
    const old = this.map?.id;
    this.map?.group.removeFromParent();
    if (old && old !== "lobby") dropMap(old);
  }

  /** Load a map, get it ready to draw and go there. */
  async setMap(id: MapId): Promise<void> {
    const next = await loadMap(id);
    await next.prepare?.(this.stage.renderer);
    await this.stage.warm(next.group);
    this.leaveMap();
    this.left = false;
    this.map = next;
    this.stage.scene.add(next.group);
    if (MAPS[id].land) this.vendor.arrive(next.data.exitPoint);
    this.stage.setMap(next.data.widthPx, next.data.heightPx, MAPS[id].cool, MAPS[id].warm);
  }

  clear(): void {
    for (const m of [this.players, this.enemies]) {
      for (const a of m.values()) a.dispose();
      m.clear();
    }
    for (const a of this.dying) a.dispose();
    for (const g of this.ghosts) g.sprite.dispose();
    for (const c of this.cards.values()) c.sprite.dispose();
    this.dying = [];
    this.ghosts = [];
    this.later = [];
    this.cards.clear();
    this.chests.clear();
    this.coins.clear();
    this.aegis.clear();
    this.servos.clear();
    this.bosses.clear();
    this.vendor.clear();
    this.open = false;
    this.beacon = null;
    this.shots.clear();
    this.spikes.clear();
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
      this.checkHit(a, p, id === localId, id);
      a.charging = !!p.charging || (id === localId && this.running);
      a.kneel(!!p.knocked);
      this.aegis.sync(id, a, p);
    });
    for (const [id, a] of this.players) {
      if (present.has(id)) continue;
      this.players.delete(id);
      if (inLobby || !a.knocked) { a.dispose(); continue; }
      this.lose(id, a);
      this.dying.push(a);
    }
    if (inLobby) return;

    this.open = !!state.exitUnlocked;
    this.bosses.syncStages(state);
    this.syncEnemies(state, local);
    this.syncShots(state, localId);
    this.syncCasts(state, localId);
    this.syncSlams(state);
    this.syncVortexes(state);
    this.servos.sync(state);
    this.chests.sync(state, this.group, local); // before the cards that come out of them
    this.syncCards(state);
  }

  /** A knocked player nobody saved. */
  lose(id: string, a: Actor): void {
    this.aegis.end(id, "shatter");
    a.die(0);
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

  private checkHit(a: Actor, s: any, isLocal: boolean, id = ""): void {
    const seq = s.hitSeq ?? 0;
    if (seq === a.hitSeq) return;
    a.hitSeq = seq;
    const dmg = s.lastHitDamage ?? 0;
    const crit = !!s.lastHitCrit;
    const angle = this.hitAngle(a);
    const mid = a.y - 4;
    if (s.knocked) {
      this.aegis.hit(id, angle);
      return this.overlay.number(a.x, a.topY - 6, dmg, crit, false);
    }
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

  /** The gates to the warp on this map. */
  private portals(): { x: number; y: number }[] {
    const land = this.map && MAPS[this.map.id].land;
    return (land?.zones ?? []).filter((z) => z.portal).map((z) => ({ x: z.x + z.width / 2, y: z.y + z.height / 2 }));
  }

  private syncEnemies(state: any, local?: Actor): void {
    const present = new Set<string>();
    state.enemies?.forEach((e: any, id: string) => {
      present.add(id);
      let a = this.enemies.get(id);
      if (!a) {
        // Nobody this map is known for, so not loaded with it: comes into view as soon as it is
        if (!hasActor(typeOf(e.typeId))) return void loadActors(this.stage.renderer, [typeOf(e.typeId)]).catch(() => {});
        a = new Actor(typeOf(e.typeId), e.x, e.y, !!e.isElite, this.group);
        a.hitSeq = e.hitSeq ?? 0;
        this.enemies.set(id, a);
        // A marine that came through a portal
        if (e.typeId === "chaos" && this.portals().some((p) => Math.hypot(p.x - e.x, p.y - e.y) < 260)) {
          this.stage.fx.spawn(Kind.ring, { x: a.x, y: a.feetY, size: 70, life: 0.45, light: 0xff7a2a, dark: 0x9c1414, layer: LAYER.groundFx });
          this.stage.fx.spawn(Kind.star, { x: a.x, y: a.y, size: 62, life: 0.3, light: 0xffe0a0, dark: 0xff3a1a });
          this.stage.flash(a.x, a.y, 170, 0xff4a20, 1.4, 0.3);
        }
        if (!a.figure.boss) this.puffs(a.x, a.feetY - 4, a.elite ? 9 : 4, a.elite ? 26 : 15);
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
      if (e.boss) this.bosses.sync(id, a, e);
      if (e.attacking && !a.wasAttacking) a.act("attack");
      a.wasAttacking = !!e.attacking;
      a.charging = !!e.charging;
      this.checkHit(a, e, false);
    });
    for (const [id, a] of this.enemies) {
      if (present.has(id)) continue;
      this.enemies.delete(id);
      if (a.figure.boss) this.bosses.fall(id, a);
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
    for (let i = 0; i < (this.crowd ? 3 : 7) * k; i++) this.chunk(a.x, a.y, angle + (Math.random() - 0.5) * 2.4, light, dark, 5 * k);
    this.puffs(a.x, a.feetY - 6, 4, 16 * k);
    if (a.elite) this.stage.shake(0.9);
    // Many at once are one push, not one each
    this.stage.shove(angle, a.elite ? 9 : 1.5, a.elite ? 9 : 2);
    if (a.elite) {
      this.stage.impactFrame(a.x, a.y, true);
      this.overlay.word(a.x, a.topY, "KA-BOOM!", "#e0261f", 92);
      this.chests.pinata(a.tx, a.ty);
      // Nothing is left of it once the loot is out
      this.after(SWELL, () => {
        if (!this.dying.includes(a)) return;
        this.dying = this.dying.filter((d) => d !== a);
        a.dispose();
      });
      this.after(1.8, () => this.onEliteDown()); // once the show is over
    } else if (a.figure.boss) {
      this.stage.shake(1);
      this.after(2.2, () => this.onBossDown(a));
    } else if (crit || Math.random() < 0.2) this.overlay.word(a.x, a.topY, pick(KILL_WORDS), crit ? "#e0261f" : "#ff8a1f", crit ? 58 : 46);
  }

  chunk(x: number, y: number, angle: number, light: number, dark: number, size: number): void {
    const v = 60 + Math.random() * 150;
    this.stage.fx.spawn(Kind.shard, {
      x, y: y + 12, size: size * (0.6 + Math.random() * 0.8), life: 0.55 + Math.random() * 0.3,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v * 0.6, up: 90 + Math.random() * 130, spin: 9, light, dark,
    });
  }

  puffs(x: number, y: number, n: number, size: number, [light, dark]: readonly [number, number] = DUST): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random();
      this.stage.fx.spawn(Kind.puff, {
        x: x + Math.cos(a) * size * 0.5, y: y + Math.sin(a) * size * 0.3, size: size * (0.6 + Math.random() * 0.5), life: 0.42 + Math.random() * 0.25,
        vx: Math.cos(a) * 46, vy: Math.sin(a) * 26 - 10, light, dark, layer: LAYER.actor + y + 6,
      });
    }
  }

  private aim(a: Actor, angle: number, move: "shoot" | "slash" | "slam" | "cast" | "dash" | "sword" | "bash"): void {
    a.face(angle);
    a.act(move);
    this.aimed(a);
  }
  /** It looks where it aims for a moment, not where it walks. */
  private aimed(a: Actor): void {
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
      if (s.spent) {
        // Not stopped after all, says the server: it flies on
        if (Math.hypot(s.x - s.spent.x, s.y - s.spent.y) < 80) continue;
        s.spent = null;
        s.fx.u.uAlpha.value = 1;
      }
      const ahead = Math.min(0.08, this.time - s.at);
      const k = 1 - Math.exp(-30 * dt);
      s.dx += s.vx * dt;
      s.dy += s.vy * dt;
      s.dx += (s.x + s.vx * ahead - s.dx) * k;
      s.dy += (s.y + s.vy * ahead - s.dy) * k;
      if (s.arc) {
        const left = Math.max(0, 1 - s.went / s.arc.range);
        s.fx.resize(s.arc.half, s.arc.half);
        s.fx.u.uArc.value = left;
        s.fx.u.uAlpha.value = 0.35 + 0.65 * Math.min(1, left * 1.6);
        [s.fx.x, s.fx.y, s.fx.angle] = [s.dx, s.dy, s.angle];
        continue;
      }
      if (this.meets(s)) {
        s.spent = { x: s.dx, y: s.dy };
        s.fx.u.uAlpha.value = 0;
        continue;
      }
      const half = Math.min(42, 8 + s.went / 2); // grows out of the muzzle
      s.fx.resize(half, 9);
      s.fx.x = s.dx - Math.cos(s.angle) * (half - 8);
      s.fx.y = s.dy - Math.sin(s.angle) * (half - 8);
      s.fx.angle = s.angle;
    }
  }

  /**
   * The shot reached somebody on screen. The server's word comes a moment later, and until then it would
   * be seen flying out of their back. True once it has met the last one it can hit.
   */
  private meets(s: Shot): boolean {
    if (!this.stage.isVisible(s.dx, s.dy, 20)) return false;
    const touch = (a: Actor) => {
      const k = a.figure.boss ? 2.4 : a.scale;
      if (Math.abs(a.x - s.dx) > 17 * k || Math.abs(a.y - s.dy) > 26 * k || s.met.has(a) || a.knocked) return false;
      s.met.add(a);
      this.stage.fx.spawn(Kind.star, { x: s.dx, y: s.dy, size: 17, life: 0.13, light: 0xffffff, dark: s.color[0] });
      return s.met.size > s.chains;
    };
    for (const a of this.enemies.values()) if (touch(a)) return true;
    if (s.faction === "enemy") for (const a of this.players.values()) if (touch(a)) return true;
    return false;
  }

  /** How far it is to rock along an angle, or -1 when nothing stands within `range`. */
  private rockAhead(x: number, y: number, angle: number, range: number): number {
    const m = this.map?.data;
    const sight = m?.sightGrid;
    if (!sight) return -1;
    for (let d = 0; d <= range; d += 8) {
      const [c, r] = [Math.floor((x + Math.cos(angle) * d) / m.tileSize), Math.floor((y + Math.sin(angle) * d) / m.tileSize)];
      if (c < 0 || r < 0 || c >= m.cols || r >= m.rows || sight[r * m.cols + c]) return d;
    }
    return -1;
  }
  /** A skill breaks on rock: a flat burst, splinters back the way it came, a little dust. Then it is gone. */
  private breakOn(x: number, y: number, angle: number, light: number, dark: number, size = 1): void {
    if (!this.stage.isVisible(x, y, 40)) return;
    const { fx } = this.stage;
    fx.spawn(Kind.star, { x, y, size: [11 * size, 22 * size], life: 0.16, angle, light: 0xffffff, dark: light });
    for (let i = 0; i < (this.crowd ? 2 : 4); i++) this.chunk(x, y - 8, angle + Math.PI + (Math.random() - 0.5) * 1.8, i % 2 ? light : 0xb9a892, i % 2 ? dark : 0x5f5364, 2.4 * size);
    this.puffs(x, y + 4, 2, 9 * size);
    this.stage.flash(x, y, 80 * size, light, 0.7, 0.1);
  }
  /** The same for a blow that reaches rock within its range. */
  private strikeRock(c: { x: number; y: number; angle: number }, range: number, light: number, dark: number): void {
    const d = this.rockAhead(c.x, c.y, c.angle, range);
    if (d >= 0) this.breakOn(c.x + Math.cos(c.angle) * d, c.y + Math.sin(c.angle) * d, c.angle, light, dark);
  }

  private rubbedAt = 0;
  /** The local player pushes against something at this angle: a scuff where the body touches it. */
  rub(a: Actor, toward: number, radius: number): void {
    if (this.time - this.rubbedAt < 0.11 || this.map?.id === "lobby") return;
    this.rubbedAt = this.time;
    const m = this.map!.data;
    const [cx, cy] = [Math.cos(toward), Math.sin(toward)];
    const [x, y] = [a.x + cx * (radius + 2), a.y + cy * (radius + 2)];
    const rock = !m.sightGrid || this.rockAhead(x, y, toward, 24) >= 0;
    const land = MAPS[this.map!.id].land;
    const [light, dark] = rock ? DUST : land?.eden ? [0xd8f6ff, 0x4aa8e0] : [0xffc04a, 0xff5a14];
    const { fx } = this.stage;
    for (let i = 0; i < 2; i++) fx.spawn(Kind.shard, { x: x - cy * (Math.random() - 0.5) * 14, y: y + FEET, size: 2.2 + Math.random() * 1.4, life: 0.3, up: 50 + Math.random() * 40, vx: -cx * 40 + (Math.random() - 0.5) * 40, vy: -cy * 24, spin: 9, light, dark });
    if (rock) fx.spawn(Kind.puff, { x, y: y + FEET - 2, size: 9, life: 0.3, vx: -cx * 14, vy: -cy * 10, light, dark, layer: LAYER.air });
  }

  private syncShots(state: any, localId: string): void {
    const present = new Set<string>();
    state.projectiles?.forEach((p: any, id: string) => {
      present.add(id);
      let s = this.shots.get(id);
      if (!s) {
        const sword = p.skillId === "sword";
        const color = sword ? STEEL[p.faction === "enemy" ? "enemy" : "player"] : p.faction === "enemy" ? (["necron", "overlord"].includes(this.nearest(p.x, p.y, 70, true)?.type ?? "") ? GAUSS : FOE) : TRACER[p.colorTier as keyof typeof TRACER] ?? TRACER.yellow;
        const shooter = this.nearest(p.x, p.y, 110, p.faction === "enemy");
        const angle = shooter ? Math.atan2(p.y - shooter.y, p.x - shooter.x) : 0;
        if (shooter && !sword) {
          if (shooter.type === "player") this.aim(shooter, angle, "shoot");
          else if (!shooter.state?.attacking) shooter.act("attack");
          const mine = shooter === this.players.get(localId);
          shooter.recoil(angle, shooter.type === "player" ? 11 : 6);
          const plain = this.crowd && shooter.type !== "player";
          if (mine) this.stage.shove(angle + Math.PI, 4);
          const arm = shooter.figure.boss ? 66 : 38 * shooter.scale;
          const mx = shooter.x + Math.cos(angle) * arm;
          const my = shooter.y + Math.sin(angle) * arm;
          // Muzzle: a hot lance forward and two short jets to the sides
          this.stage.fx.spawn(Kind.tracer, { x: mx + Math.cos(angle) * 16, y: my + Math.sin(angle) * 16, size: [30, 17], life: 0.09, angle, light: color[0], dark: color[1] });
          if (!plain) for (const side of [-1, 1]) this.stage.fx.spawn(Kind.tracer, { x: mx + Math.cos(angle + side * 1.1) * 9, y: my + Math.sin(angle + side * 1.1) * 9, size: [13, 8], life: 0.09, angle: angle + side * 1.1, light: color[0], dark: color[1] });
          if (!plain) {
            this.stage.flash(mx, my, 150, color[0], 1.1, 0.1);
            this.chunk(shooter.x, shooter.y, angle + Math.PI + 0.6, 0xf0c060, 0x9a6a20, 2);
          }
        }
        const arc = sword ? { half: SWORD.waveHalf(p.level), range: SWORD.waveRange(p.level) } : null;
        const fx = this.stage.fx.spawn(arc ? Kind.arc : Kind.tracer, { x: p.x, y: p.y, size: arc?.half ?? [8, 9], life: 1, loop: true, angle, light: color[0], dark: color[1] });
        s = { fx, faction: p.faction, arc, x: p.x, y: p.y, angle, color, went: 0, vx: 0, vy: 0, at: this.time, dx: p.x, dy: p.y, met: new Set(shooter ? [shooter] : []), chains: BOLTER_DEF.chainCount(p.level), spent: null };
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
      // Did rock stop it, or has it just come to its end?
      const ahead = this.rockAhead(s.x - Math.cos(s.angle) * 12, s.y - Math.sin(s.angle) * 12, s.angle, 52);
      if (s.arc) {
        if (ahead >= 0) this.breakOn(s.x, s.y, s.angle, s.color[0], s.color[1], 1.6);
        for (let i = 0; i < 4; i++) this.chunk(s.x, s.y - 8, s.angle + (Math.random() - 0.5) * 2, s.color[0], s.color[1], 2.5);
        continue;
      }
      // A body shows the hit itself; only rock throws sparks
      if (s.spent || ahead < 0) continue;
      this.breakOn(s.x + Math.cos(s.angle) * (ahead - 12), s.y + Math.sin(s.angle) * (ahead - 12), s.angle, s.color[0], s.color[1]);
    }
  }

  private syncCasts(state: any, localId: string): void {
    const fx = this.stage.fx;
    state.skillCasts?.forEach((cast: any, id: string) => {
      if (this.seen.has(id)) return;
      this.seen.add(id);
      let c = cast;
      const enemy = c.faction === "enemy";
      // A boss that dashed is still drawn where it came from
      const who = this.nearest(c.x, c.y, 60, enemy) ?? (enemy && c.skillId === "dash" ? [...this.enemies.values()].find((a) => a.figure.boss && Math.hypot(a.tx - c.x, a.ty - c.y) < 60) : undefined);
      if (who && c.skillId !== "heal") who.recoil(["claw", "sword", "bash"].includes(c.skillId) ? c.angle + Math.PI : c.angle, c.skillId === "bash" ? 9 : 4); // claws, swords and shields lunge forward
      if (who && !enemy) {
        const move = ({ claw: "slash", pulse: "cast", heal: "cast", dash: "dash", sword: "sword", bash: "bash" } as const)[c.skillId as string];
        if (move) this.aim(who, ["claw", "dash", "sword", "bash"].includes(c.skillId) ? c.angle : who.angle, move);
      }
      else if (who && (c.skillId === "sword" || c.skillId === "bash")) { who.charging = false; who.face(c.angle); if (who.figure.boss) { if (c.skillId === "bash") who.perform("bash", 2, 0.01); } else who.act(c.skillId); }
      const mine = !!who && who === this.players.get(localId);
      // The server saw the player a few steps ago: while running, the blow would hang behind the body
      if (mine && !String(c.skillId).startsWith("dash")) c = { skillId: c.skillId, level: c.level, tier: c.tier, range: c.range, angle: c.angle, faction: c.faction, x: who.x, y: who.y };
      switch (c.skillId) {
        case "claw": {
          const arc = c.tier === "big" ? 0.9 : c.tier === "mid" ? 0.7 : 0.5;
          fx.spawn(Kind.slash, { x: c.x, y: c.y, size: c.range || 60, life: 0.32, angle: c.angle, arc, light: CLAW[enemy ? "enemy" : "player"][0], dark: CLAW[enemy ? "enemy" : "player"][1] });
          this.strikeRock(c, c.range || 60, 0xffe0a0, 0xc07a30);
          break;
        }
        case "sword": {
          const [l, d] = STEEL[enemy ? "enemy" : "player"];
          const reach = c.range || SWORD.range(c.level);
          fx.spawn(Kind.cut, { x: c.x, y: c.y, size: reach / 0.97, life: 0.34, angle: c.angle, arc: SWORD.halfAngle(c.level), light: l, dark: d });
          this.stage.flash(c.x + Math.cos(c.angle) * 40, c.y + Math.sin(c.angle) * 40, reach * 1.7, l, 1, 0.16);
          this.strikeRock(c, reach, l, d);
          if (mine) this.stage.shove(c.angle, 3);
          break;
        }
        case "bash": {
          const [l, d] = enemy ? STEEL.enemy : ([0xbfeaff, 0x2f7df0] as const);
          const reach = c.range || BASH.range(c.level);
          const [cx, cy] = [Math.cos(c.angle), Math.sin(c.angle)];
          const half = reach * Math.sin(BASH.halfAngle(c.level));
          fx.spawn(Kind.cone, { x: c.x, y: c.y, size: reach, life: 0.3, angle: c.angle, arc: BASH.halfAngle(c.level), light: l, layer: LAYER.groundFx });
          // A wall of force, as wide as the cone, stops where the blow ends
          fx.spawn(Kind.arc, { x: c.x + cx * reach * 0.35, y: c.y + cy * reach * 0.35, size: half, life: 0.2, angle: c.angle, arc: 1, light: l, dark: d, vx: (cx * reach * 0.3) / 0.2, vy: (cy * reach * 0.3) / 0.2 });
          fx.spawn(Kind.star, { x: c.x + cx * 34, y: c.y + cy * 34, size: 40, life: 0.2, light: 0xffffff, dark: l });
          this.puffs(c.x + cx * 30, c.y + cy * 30 + 26, 5, 15);
          for (let i = 0; i < 6; i++) this.chunk(c.x + cx * 40, c.y + cy * 40, c.angle + (Math.random() - 0.5) * 1.6, l, d, 3.5);
          this.stage.flash(c.x + cx * 34, c.y + cy * 34, 190, l, 1.4, 0.2);
          this.strikeRock(c, reach, l, d);
          if (mine) { this.stage.shake(0.45); this.stage.shove(c.angle, 7); }
          break;
        }
        case "pulse": {
          const r = c.range || 80;
          const tomb = enemy && (who?.type === "necron" || who?.type === "overlord");
          if (tomb) for (let i = 0; i < 14; i++) this.chunk(c.x + Math.cos(i * 0.45) * r * 0.5, c.y + Math.sin(i * 0.45) * r * 0.4, i * 0.45, 0xd8ffce, GAUSS[1], 4);
          const [l, d] = tomb ? GAUSS : c.level >= 6 ? [0xd08bff, 0x7a24d0] : [0x8fe0ff, 0x2a78e0];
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
          if (len < 60) this.strikeRock(c, 40, 0x9fe0ff, 0x2a78e0);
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
      const who = this.nearest(c.x, c.y, 60, c.faction === "enemy");
      const held = !!who?.zap(c.aimAngle ?? 0);
      const color = who?.type === "overlord" ? 0x4be36a : c.level >= 6 ? 0xb266ff : 0x3fa4ff;
      const hand = who?.figure.boss ? 62 : 26;
      if (!held) who?.recoil(c.aimAngle ?? 0);
      if (who) this.aimed(who);
      const [cx, cy] = [Math.cos(c.aimAngle ?? 0), Math.sin(c.aimAngle ?? 0)];
      // Out of the hand as it is drawn: the server's place is a few steps behind somebody who runs
      const from = () => who ?? c;
      fx.spawn(Kind.star, { x: from().x + cx * hand, y: from().y + cy * hand, size: hand, life: 0.18, light: 0xdff4ff, dark: color });
      this.stage.flash(c.x, c.y, 210, color, 1.3, 0.2);
      for (const [n, part] of String(c.segments || "").split(";").entries()) {
        const [x1, y1, x2, y2, delay] = part.split(",").map(Number);
        if (!Number.isFinite(y2)) continue;
        this.after((delay || 0) / 1000, () => {
          const near = Math.hypot(x1 - c.x, y1 - c.y) < 5;
          fx.bolt(near ? from().x + cx * hand : x1, near ? from().y + cy * hand : y1, x2, y2, color);
          fx.spawn(Kind.star, { x: x2, y: y2, size: 30, life: 0.24, light: 0xdff4ff, dark: color });
          // One light is enough. Many at once push out those of the lava, and the whole ground flickers
          if (!n) this.stage.flash(x2, y2, 150, color, 1.2, 0.2);
        });
      }
    });
    if (this.seen.size > 400) this.seen = new Set([...this.seen].slice(-200));
  }

  private syncSlams(state: any): void {
    const present = new Set<string>();
    state.slams?.forEach((s: any, id: string) => {
      present.add(id);
      const enemy = s.faction === "enemy";
      const half = getSlamHalfWidth(s.level) * (s.size ?? 1);
      if (!this.spikes.follow(id, s.x, s.y, s.angle, half, enemy)) return;
      const who = this.nearest(s.x, s.y, 90, enemy);
      who?.recoil(s.angle);
      if (who?.type === "player") this.aim(who, s.angle, "slam");
      this.stage.shake(who && !enemy ? 0.55 : 0.3);
      this.stage.fx.spawn(Kind.star, { x: s.x, y: s.y, size: half * 1.2, life: 0.26, light: 0xffe14a, dark: 0xff7a1a });
    });
    this.spikes.keep(present, (x, y, angle) => { if (this.rockAhead(x, y, angle, 60) >= 0) this.breakOn(x + Math.cos(angle) * 24, y + Math.sin(angle) * 24, angle, 0xffb04a, 0x8a5a3a, 1.8); });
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
        const { art, col, row, cols, rows } = lootArt(g.skill, rarity);
        const sprite = new InkSprite(art, { line: 1, shadow: true, grow: 3 });
        sprite.setFrame(col, row, cols, rows);
        sprite.addTo(this.group);
        const color = RARITY_COLORS[rarity];
        const tall = { common: 34, uncommon: 52, rare: 66, epic: 82, legendary: 110, exotic: 110, unique: 110 }[rarity];
        const from = this.chests.source(g.x, g.y);
        const beam = this.stage.fx.spawn(Kind.beam, { x: g.x, y: g.y - tall, size: [17, tall], life: 1, loop: true, delay: from ? from.wait + THROW : 0, light: color, layer: LAYER.actor + g.y - 1 });
        c = { sprite, beam, x: g.x, y: g.y, state: g, born: this.time + (from?.wait ?? 0), from };
        this.cards.set(id, c);
      }
      c.x = g.x;
      c.y = g.y;
      let t = this.time - c.born;
      if (c.from) {
        const k = Math.max(0, t / THROW);
        c.sprite.visible = t >= 0;
        c.sprite.u.uLift.value = 22 * (1 - k) + 7 * k + Math.sin(k * Math.PI) * 92;
        c.sprite.u.uFlip.value = Math.cos(k * 18.85);
        c.sprite.place(c.from.x + (g.x - c.from.x) * k, c.from.y + (g.y - c.from.y) * k);
        if (k < 1) return;
        c.from = null;
        c.born = this.time - 0.18; // half a hop more
        t = 0.18;
        this.landed(c);
      }
      const hop = t < 0.4 ? Math.sin((t / 0.4) * Math.PI) * 34 : 0;
      const lift = 7 + hop + Math.sin(this.time * 3 + c.x) * 2.5;
      const turn = t < 0.4 ? Math.cos(t * 16) : 1;
      c.sprite.visible = this.stage.isVisible(c.x, c.y, 130);
      c.sprite.u.uLift.value = lift;
      c.sprite.u.uFlip.value = turn;
      c.sprite.place(c.x, c.y);
      c.sprite.u.uHaloSize.value = id === this.lootTarget ? 1.5 : 0;
      c.beam.x = c.x;
    });
    for (const [id, c] of this.cards) {
      if (present.has(id)) continue;
      c.sprite.dispose();
      c.beam.dead = true;
      this.cards.delete(id);
      this.stage.fx.spawn(Kind.star, { x: c.x, y: c.y - 16, size: 26, life: 0.22, light: 0xffffff, dark: RARITY_COLORS[asRarity(c.state.card?.rarity)] });
    }
  }

  /** A card from a chest hits the ground: the better it is, the harder. */
  private landed(c: CardDrop): void {
    const rarity = asRarity(c.state.card?.rarity);
    const color = RARITY_COLORS[rarity];
    const great = rarity === "legendary" || rarity === "exotic" || rarity === "unique";
    this.stage.fx.spawn(Kind.ring, { x: c.x, y: c.y, size: great ? [70, 46] : [44, 29], life: 0.4, light: 0xffffff, dark: color, layer: LAYER.groundFx });
    this.stage.fx.spawn(Kind.star, { x: c.x, y: c.y - 14, size: great ? 52 : 30, life: 0.26, light: 0xffffff, dark: color });
    this.puffs(c.x, c.y + 4, 4, 13);
    this.stage.flash(c.x, c.y, great ? 200 : 120, color, great ? 1.6 : 1, 0.3);
    this.stage.shake(great ? 0.3 : 0.12);
    if (great) this.overlay.word(c.x, c.y - 34, `${RARITY_NAMES[rarity].toUpperCase()}!`, "#" + color.toString(16).padStart(6, "0"), 54);
  }
  /** Still in the air: not there to be taken yet. */
  flying(id: string): boolean { return !!this.cards.get(id)?.from; }

  after(sec: number, run: () => void): void {
    this.later.push({ at: this.time + sec, run });
  }

  update(dt: number, now: number, localId: string): void {
    this.time += dt;
    const art = dt * this.stage.timeScale;
    this.flyShots(dt);
    if (this.map?.id !== "lobby") { // their drawings come with the first map
      this.chests.update(dt, art);
      this.spikes.update(art);
      this.aegis.update(dt);
      this.servos.update(art);
      this.bosses.update(dt);
    }
    const mine = this.players.get(localId);
    if (this.map?.id !== "lobby") this.coins.update(dt, mine);
    this.vendor.update(dt, mine, this.open && !mine?.knocked);
    if (this.later.length) {
      const due = this.later.filter((l) => l.at <= this.time);
      this.later = this.later.filter((l) => l.at > this.time);
      for (const l of due) l.run();
    }

    for (const [id, a] of this.players) {
      a.update(dt, art, id !== localId, now);
      if (a.charging && Math.random() < dt * 26) this.rush(a);
      if (a.footfall && this.map?.id !== "lobby") this.puffs(a.x + a.footfall * 8, a.feetY - 1, 2, 9);
    }
    const local = this.players.get(localId);
    let close = 0;
    for (const a of this.enemies.values()) {
      a.covers = !!local && a.feetY > local.feetY && a.feetY - local.feetY < 62 * a.scale && Math.abs(a.x - local.x) < 26 * a.scale;
      a.update(dt, art, true, now);
      if (a.charging && Math.random() < dt * 26) this.rush(a);
      a.sprite.visible = this.stage.isVisible(a.x, a.y, a.figure.boss ? 240 : 120);
      if (a.sprite.mesh.visible) close++;
    }
    this.crowd = this.overlay.crowd = close > CROWD;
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

  /** Dust and speed lines behind somebody who runs with the shield up. */
  private rush(a: Actor): void {
    const [cx, cy] = [Math.cos(a.angle), Math.sin(a.angle)];
    const light = a.type === "player" ? 0x9fe0ff : 0xff8a6a;
    this.stage.fx.spawn(Kind.streaks, { x: a.x - cx * 44, y: a.y - cy * 44 + 6, size: [46, 24], life: 0.2, angle: a.angle, light });
    this.puffs(a.x - cx * 14, a.feetY - 3, 2, 13);
  }

  /** Embers over the lava. */
  private drift(dt: number): void {
    const from = this.map?.embers;
    if (!from?.length) return;
    for (let n = 0; n < 5; n++) {
      if (Math.random() > dt * (this.map?.emberRate ?? 9)) continue;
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
    for (const s of this.shots.values()) if (!s.spent) out.push({ x: s.x, y: s.y, radius: 80, color: tint(s.color[0]), power: 0.7 });
    this.spikes.lights((x, y, radius, color, power) => out.push({ x, y, radius, color: tint(color), power }));
    this.servos.lights((x, y, radius, color, power) => out.push({ x, y, radius, color: tint(color), power }));
    this.aegis.lights((x, y, radius, color, power) => out.push({ x, y, radius, color: tint(color), power }));
    this.bosses.lights((x, y, radius, color, power) => out.push({ x, y, radius, color: tint(color), power }));
    this.chests.lights((x, y, radius, color, power) => out.push({ x, y, radius, color: tint(color), power }));
    const exit = this.beacon && this.map?.data.exitPoint;
    if (exit) out.push({ x: exit.x + exit.width / 2, y: exit.y + exit.height / 2, radius: 210, color: tint(0x8bf05a), power: 0.8 });
    for (const c of this.cards.values()) out.push({ x: c.x, y: c.y, radius: 48, color: tint(RARITY_COLORS[asRarity(c.state.card?.rarity)]), power: 0.35 });
    return out;
  }

  bars(localId: string): Bar[] {
    const inLobby = this.map?.id === "lobby";
    const out: Bar[] = [];
    for (const [id, a] of this.players)
      if (a.knocked) {
        const left = (a.state.aegisEndsAt - serverNow()) / 5000;
        out.push({ x: a.x, y: a.topY - 34, hp: a.state.aegis, chip: a.state.aegis, max: a.state.aegisMax, shield: 0, maxShield: 0, name: id === localId || !a.state.aegisEndsAt ? "" : a.name, holy: Math.max(0, Math.min(1, left)), showBar: a.state.aegisEndsAt > 0 });
      } else out.push({ x: a.x, y: a.topY - (inLobby ? 0 : 10), hp: a.hp, chip: a.chip, max: a.maxHp, shield: a.shield, maxShield: a.maxShield, name: inLobby || id !== localId ? a.name : "", friend: true, showBar: !inLobby && !a.justDied });
    for (const a of [...this.enemies.values(), ...this.dying.filter((d) => d.justDied)])
      if (!a.figure.boss && this.stage.isVisible(a.x, a.y)) out.push({ x: a.x, y: a.topY - 8, hp: a.hp, chip: a.chip, max: a.maxHp, shield: a.shield, maxShield: a.maxShield, level: a.level, elite: a.elite, name: a.elite ? a.state?.title : undefined });
    return out;
  }
}
