import { applyCrit, computeSkillDamage } from "../config/skillDefs";
import { SERVO } from "../config/weaponSkills";
import type { Enemy } from "../schema/Enemy";
import type { Player } from "../schema/Player";
import type { RoomState } from "../schema/RoomState";
import { ServoSwarm } from "../schema/ServoSwarm";
import type { CollisionResolver } from "./EnemySystem";
import type { Caster } from "./SwordSystem";

/** Servo laser: small servos gather around the caster, then all of them burn one target. */
export class ServoSystem {
  constructor(private state: RoomState, private map: CollisionResolver) {}

  /** False when nobody can be hit: then nothing is cast and no cooldown starts. */
  castPlayer(by: Caster, angle: number, level: number): boolean {
    const targetId = this.pick(by, angle, SERVO.range(level));
    if (!targetId || this.state.servos.has(by.id)) return false;
    return this.gather(by, level, targetId, SERVO.count(level), 1, SERVO.GATHER_SECONDS);
  }
  castEnemy(by: Caster, target: Player, level: number): boolean {
    if (this.state.servos.has(by.id)) return false;
    return this.gather(by, level, target.sessionId, SERVO.ENEMY_COUNT, SERVO.ENEMY_SHARE, SERVO.ENEMY_GATHER_SECONDS);
  }

  private gather(by: Caster, level: number, targetId: string, count: number, share: number, wait: number): boolean {
    const at = this.target(by.faction, targetId);
    if (!at) return false;
    const s = new ServoSwarm();
    const each = computeSkillDamage("servo", by.attack, level, by.power, by.faction) * share;
    Object.assign(s, {
      faction: by.faction, count, level, tx: at.x, ty: at.y, targetId, range: SERVO.range(level),
      damage: (each * count) / SERVO.VOLLEYS, critRate: by.critRate, critDamage: by.critDamage, nextAt: Date.now() + wait * 1000,
    });
    this.state.servos.set(by.id, s);
    return true;
  }

  update(): void {
    const now = Date.now();
    this.state.servos.forEach((s, id) => {
      const by = s.faction === "player" ? this.state.players.get(id) : this.state.enemies.get(id);
      if (!by || by.isDead) { this.state.servos.delete(id); return; }
      let t = this.target(s.faction, s.targetId);
      // The one they aimed at fell: a player's servos take the next one close to it
      if (!t && s.faction === "player") {
        s.targetId = this.pick(by, Math.atan2(s.ty - by.y, s.tx - by.x), s.range);
        t = this.target(s.faction, s.targetId);
      }
      if (!t) { this.state.servos.delete(id); return; }
      [s.tx, s.ty] = [t.x, t.y];
      if (now < s.nextAt) return;
      if (s.volley >= SERVO.VOLLEYS) { this.state.servos.delete(id); return; }
      s.firing = true;
      s.volley++;
      s.nextAt = now + SERVO.VOLLEY_SECONDS * 1000;
      s.blocked = Math.hypot(t.x - by.x, t.y - by.y) > s.range * 1.15 || !this.sees(by, t);
      if (s.blocked) return;
      const c = applyCrit(s.damage, s.critRate, s.critDamage);
      if (s.faction === "player") (t as Enemy).takeDamage(c.damage, "servo", id, c.isCrit);
      else (t as Player).takeDamage(c.damage, "servo", undefined, c.isCrit);
    });
  }

  private target(faction: string, id: string): Player | Enemy | null {
    const t = faction === "player" ? this.state.enemies.get(id) : this.state.players.get(id);
    return t && (faction === "player" ? !t.isDead : (t as Player).isTarget) ? t : null;
  }

  /** The enemy closest to where the player aims; being near counts a little too. */
  private pick(by: { x: number; y: number }, angle: number, range: number): string {
    let best = "";
    let least = Infinity;
    this.state.enemies.forEach((e, id) => {
      const d = Math.hypot(e.x - by.x, e.y - by.y);
      if (e.isDead || d > range) return;
      const off = Math.atan2(e.y - by.y, e.x - by.x) - angle;
      const cost = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 160 + d * 0.3;
      if (cost < least && this.sees(by, e)) { least = cost; best = id; }
    });
    return best;
  }

  private sees(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 16);
    for (let i = 1; i < n; i++) {
      const [x, y] = [a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n];
      const to = this.map.resolveSight(x, y, 2);
      if (Math.hypot(to.x - x, to.y - y) > 0.5) return false;
    }
    return true;
  }
}
