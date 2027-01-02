/**
 * Boss System
 * ===========
 * The stages of a map, and the bosses that rise from them. A boss winds up every move
 * with a warning on the ground, then strikes with the same skill systems as everybody else.
 * One instance per map, made in GameRoom.initMap(). Numbers: config/bosses.ts.
 */
import { RoomState } from "../schema/RoomState";
import { Stage } from "../schema/Stage";
import { BossState } from "../schema/BossState";
import type { Enemy } from "../schema/Enemy";
import type { Player } from "../schema/Player";
import { BOSS, BOSSES, bossPace, stageRadius, ROAMING_BOSSES, STAGE, WORLD_BOSS, type BossId, type BossMove } from "../config/bosses";
import { ENEMY_STATS } from "../config/enemyStats";
import type { LayeredMapData, StageDef } from "../config/mapRegistry";
import { BOLTER_DEF, MAX_SKILL_LEVEL, SLAM_DEF, dashRange, pulseRadius, shockRange } from "../config/skillDefs";
import { BASH, SERVO, SWORD, swordHasWave } from "../config/weaponSkills";
import type { BashSystem } from "./BashSystem";
import type { DashSystem } from "./DashSystem";
import type { EnemySystem } from "./EnemySystem";
import type { MapSystem } from "./MapSystem";
import type { ProjectileSystem } from "./ProjectileSystem";
import type { PulseSystem } from "./PulseSystem";
import type { ServoSystem } from "./ServoSystem";
import type { ShockSystem } from "./ShockSystem";
import type { SlamSystem } from "./SlamSystem";
import type { Caster, SwordSystem } from "./SwordSystem";

export interface BossTools {
  enemies: EnemySystem;
  shots: ProjectileSystem;
  slam: SlamSystem;
  pulse: PulseSystem;
  shock: ShockSystem;
  dash: DashSystem;
  sword: SwordSystem;
  bash: BashSystem;
  servo: ServoSystem;
  /** Level, party and map bonuses. */
  prepare: (boss: Enemy) => void;
  level: () => number;
  /** How far the run has come, 1 to 5. */
  tier: () => number;
}

interface Fight {
  stage: string;
  id: BossId;
  move: BossMove | null;
  level: number;
  began: number;
  /** When the next blow falls, and how many are left of this burst. */
  blowAt: number;
  blows: number;
  /** The warning before the burst, ms, and whether all of it comes once more. */
  windup: number;
  again: boolean;
  /** No new move before this. While entering or changing: the end of it. */
  freeAt: number;
  last: string;
}

export class BossSystem {
  private fights = new Map<string, Fight>();

  constructor(private state: RoomState, private map: MapSystem, private tools: BossTools, data: LayeredMapData, own: StageDef | undefined, extra: { bosses: number }) {
    state.stages.clear();
    if (own) this.place(own, false);
    for (let i = 0; i < extra.bosses; i++) this.placeExtra(data, ROAMING_BOSSES[(i + Math.floor(Math.random() * 2)) % ROAMING_BOSSES.length]);
  }

  private place(def: StageDef, extra: boolean): void {
    const s = new Stage();
    Object.assign(s, { x: def.x, y: def.y, boss: def.boss, summon: !!def.summon, extra, radius: stageRadius(def.boss) });
    this.state.stages.set(`stage_${this.state.stages.size}`, s);
  }

  /** On open ground in an enemy zone, away from other stages. A map without such a place gets none. */
  private placeExtra(data: LayeredMapData, boss: BossId): void {
    const open = (x: number, y: number, r: number) => {
      for (let ring = r; ring > 0; ring -= 30)
        for (let t = 0; t < 24; t++) {
          const a = (t / 24) * Math.PI * 2;
          if (this.map.isSolidAt(x + Math.cos(a) * ring, y + Math.sin(a) * ring)) return false;
        }
      return !this.map.isSolidAt(x, y);
    };
    const zones = data.enemySpawnZones.filter((z) => !z.chest && !z.portal).sort(() => Math.random() - 0.5);
    const taken = [data.spawnPoint, ...this.state.stages.values()];
    for (const [room, ease] of [[STAGE.RADIUS, 1], [STAGE.RADIUS * 0.8, 0.8], [STAGE.RADIUS * 0.6, 0.6]])
      for (const z of zones)
        for (const [ox, oy] of [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]]) {
          const [x, y] = [z.x + z.width / 2 + ox, z.y + z.height / 2 + oy];
          if (taken.some((t) => Math.hypot(t.x - x, t.y - y) < STAGE.APART * ease) || !open(x, y, room)) continue;
          return this.place({ x, y, boss }, true);
        }
  }

  /** The interaction button: a player on an altar calls its boss. */
  summon(p: Player): void {
    if (p.isDead) return;
    for (const s of this.state.stages.values()) {
      if (!s.summon || s.status !== "idle" || Math.hypot(p.x - s.x, p.y - s.y) > s.radius) continue;
      s.status = "calling";
      return;
    }
  }

  update(dt: number): void {
    const now = Date.now();
    this.state.stages.forEach((s, id) => {
      if (s.status === "calling") s.progress = Math.min(1, s.progress + dt / STAGE.SECONDS);
      else if (s.status === "idle" && !s.summon) {
        const on = this.players().some((p) => !p.isDead && Math.hypot(p.x - s.x, p.y - s.y) <= s.radius);
        s.progress = Math.max(0, Math.min(1, s.progress + (on ? dt : -dt) / STAGE.SECONDS));
      } else return;
      if (s.progress >= 1) this.rise(s, id, now);
    });
    for (const [id, f] of this.fights) {
      const e = this.state.enemies.get(id);
      if (e?.boss && !e.isDead) this.act(id, e, e.boss, f, now, dt);
    }
  }

  /** A boss is dead. */
  fell(id: string): void {
    const s = this.state.stages.get(this.fights.get(id)?.stage ?? "");
    if (s) s.status = "done";
    this.fights.delete(id);
  }

  private players(): Player[] {
    return [...this.state.players.values()].filter((p) => p.currentMapId === this.state.mapId);
  }

  private rise(s: Stage, stage: string, now: number): void {
    const boss = s.boss as BossId;
    s.status = "fight";
    s.progress = 0;
    const id = this.tools.enemies.spawn(boss, s.x, s.y, this.tools.level() + BOSS.LEVEL_BONUS);
    const e = this.state.enemies.get(id)!;
    const b = new BossState();
    Object.assign(b, { move: "enter", seq: 1, windup: BOSS.ENTER_MS, angle: Math.PI / 2 });
    e.boss = b;
    this.tools.prepare(e);
    e.invincibleUntil = now + BOSS.ENTER_MS;
    this.setFloor(e, 1, boss);
    this.fights.set(id, { stage, id: boss, move: null, level: 1, began: now, blowAt: 0, blows: 0, windup: 0, again: false, freeAt: now + BOSS.ENTER_MS, last: "" });
    console.log(`[BOSS] ${e.title} rises (level ${e.level}, ${e.maxHealth} health)`);
  }

  /** One hit never takes more than what is left of the phase. */
  private setFloor(e: Enemy, phase: number, id: BossId): void {
    e.healthFloor = e.maxHealth * (1 - phase / BOSSES[id].phases.length);
  }

  private act(id: string, e: Enemy, b: BossState, f: Fight, now: number, dt: number): void {
    const { phases, keep } = BOSSES[f.id];
    if (b.move === "enter" || b.move === "phase") {
      if (now < f.freeAt) return;
      if (b.move === "phase") {
        b.phase++;
        this.setFloor(e, b.phase, f.id);
        e.shield = Math.min(e.maxShield, e.shield + e.maxShield * BOSS.PHASE_SHIELD);
      }
      b.move = "";
      f.freeAt = now + 400;
      return;
    }
    if (b.phase < phases.length && e.currentHealth <= e.healthFloor + 0.01) {
      this.tools.bash.stop(e);
      f.move = null;
      Object.assign(b, { move: "phase", seq: b.seq + 1, windup: BOSS.PHASE_MS, reach: 0 });
      f.freeAt = e.invincibleUntil = now + BOSS.PHASE_MS;
      return;
    }
    const phase = phases[b.phase - 1];
    const prey = this.prey(e);
    if (f.move) return this.strike(id, e, b, f, f.move, phase.rest * bossPace(e.level), prey, now);
    if (!prey) return;
    const dist = Math.hypot(prey.x - e.x, prey.y - e.y);
    const angle = Math.atan2(prey.y - e.y, prey.x - e.x);
    e.facingRight = prey.x > e.x;
    if (now >= f.freeAt && this.begin(e, b, f, phase.moves, dist, angle, now)) return;
    if (dist < keep * 0.6) return; // it stands its ground
    if (dist > keep) this.tools.enemies.moveToward(e, prey.x, prey.y, (dt * phase.speed * (1 + BOSS.SPEED_PER_TIER * (this.tools.tier() - 1))) / bossPace(e.level));
  }

  private prey(e: Enemy): Player | null {
    let best: Player | null = null;
    let near: number = BOSS.SIGHT;
    for (const p of this.players()) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (p.isTarget && d < near) [best, near] = [p, d];
    }
    return best;
  }

  /** How far a move reaches as drawn, and from how far away it is worth starting. */
  private reach(m: BossMove, level: number): [reach: number, start: number] {
    switch (m.skill) {
      case "shock": return [shockRange(level), shockRange(level) * 0.85];
      case "pulse": return [pulseRadius(level), pulseRadius(level) * 0.85];
      case "servo": return [SERVO.range(level), SERVO.range(level) * 0.85];
      case "sword": return [SWORD.range(level), swordHasWave(level) ? SWORD.waveRange(level) * 0.7 : SWORD.range(level) * 0.9];
      case "bash": {
        const far = BASH.range(level) + (m.run ? BASH.chargeRange(level) : 0);
        return [far, far * 0.9];
      }
      case "slam": return [SLAM_DEF.range(level), SLAM_DEF.range(level) * 0.9];
      case "dash": return [dashRange(level), BOSS.SHOT_RANGE];
      default: return [BOLTER_DEF.maxRange, BOSS.SHOT_RANGE];
    }
  }

  private begin(e: Enemy, b: BossState, f: Fight, moves: BossMove[], dist: number, angle: number, now: number): boolean {
    const level = Math.min(MAX_SKILL_LEVEL, BOSSES[f.id].phases[b.phase - 1].cards + Math.floor(e.level / BOSS.PER_LEVEL));
    const can = moves.filter((m) => dist <= this.reach(m, level)[1] && !(m.skill === "dash" && dist < 140));
    if (!can.length) return false;
    const prey = this.prey(e);
    if (!prey || !this.tools.enemies.hasLineOfSight(e.x, e.y, prey.x, prey.y)) return false;
    // Not the same twice, when there is a choice
    const fresh = can.filter((m) => m.skill !== f.last);
    const from = fresh.length ? fresh : can;
    const m = from[Math.floor(Math.random() * from.length)];
    Object.assign(f, { level, last: m.skill, again: !!m.again });
    b.angle = angle;
    this.warn(e, b, f, m, m.windup, now);
    return true;
  }

  /** Show where the blow will fall, and count down to it. */
  private warn(e: Enemy, b: BossState, f: Fight, m: BossMove, windup: number, now: number): void {
    windup = Math.round(windup * bossPace(e.level));
    Object.assign(f, { move: m, began: now, windup, blowAt: now + windup, blows: m.times ?? 1 });
    Object.assign(b, { reach: this.reach(m, f.level)[0], windup, move: m.skill, seq: b.seq + 1 });
  }

  private strike(id: string, e: Enemy, b: BossState, f: Fight, m: BossMove, rest: number, prey: Player | null, now: number): void {
    // Once it strikes, or shortly before, the direction stays: whoever left the warning is safe
    if (prey && now < f.began + f.windup * BOSS.AIM_SHARE) b.angle = Math.atan2(prey.y - e.y, prey.x - e.x);
    if (f.blows > 0) {
      if (now < f.blowAt) return;
      this.blow(id, e, b.angle, f.level, m, prey);
      f.blows--;
      f.blowAt = now + (f.blows > 0 ? m.every ?? 400 : 450);
      return;
    }
    // Let the last blow (or the run) play out
    if (e.charge || now < f.blowAt) return;
    if (f.again) {
      f.again = false;
      return this.warn(e, b, f, m, m.again!, now);
    }
    f.move = null;
    b.move = "";
    f.freeAt = now + rest * (0.8 + Math.random() * 0.4);
  }

  private blow(id: string, e: Enemy, angle: number, level: number, m: BossMove, prey: Player | null): void {
    const t = this.tools;
    // Shock and pulse do not know the attack of an enemy: a boss brings its growth along
    const growth = e.damageMultiplier * (e.attack / ENEMY_STATS[e.typeId].attack);
    const by: Caster = { id, faction: "enemy", x: e.x, y: e.y, attack: e.attack, power: e.damageMultiplier, critRate: e.critRate, critDamage: e.critDamage };
    const fan = (shoot: (a: number) => void) => {
      const n = m.bolts ?? 1;
      for (let i = 0; i < n; i++) shoot(angle + (n > 1 ? (m.fan ?? 0) * (i / (n - 1) - 0.5) : 0));
    };
    switch (m.skill) {
      case "shock": t.shock.castEnemyShock(e, level, e.critRate, e.critDamage, angle, growth); break;
      case "pulse": t.pulse.castEnemyPulse(e, level, e.critRate, e.critDamage, 1, growth); break;
      case "dash": t.dash.castEnemyDash(e, level, angle, e.critRate, e.critDamage); break;
      case "bolter": fan((a) => t.shots.castBolter(id, "enemy", e.x, e.y, a, e.attack, level, e.damageMultiplier, e.critRate, e.critDamage)); break;
      case "slam": fan((a) => t.slam.castSlam(id, "enemy", e.x, e.y, a, level, e.attack, e.damageMultiplier, e.critRate, e.critDamage)); break;
      case "sword": t.sword.cast(by, angle, level); break;
      case "servo": if (prey) t.servo.castEnemy(by, prey, level); break;
      case "bash":
        if (m.run) t.bash.charge(e, by, angle, level, prey?.sessionId);
        else t.bash.cast(by, angle, level);
        break;
    }
  }
}
