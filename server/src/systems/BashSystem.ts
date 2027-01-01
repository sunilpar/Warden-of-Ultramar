import { BOLTER_DEF, SLAM_DEF, applyCrit, computeSkillDamage } from "../config/skillDefs";
import { BASH, SWORD, inCone } from "../config/weaponSkills";
import type { Enemy } from "../schema/Enemy";
import type { Player } from "../schema/Player";
import type { RoomState } from "../schema/RoomState";
import { showCast } from "./CastBoard";
import type { CollisionResolver } from "./EnemySystem";
import type { Caster } from "./SwordSystem";

/** A run behind the shield. It hangs on the player or the enemy. */
export interface Charge {
  angle: number;
  /** World units still to go. 0: time for the blow. */
  left: number;
  level: number;
  until: number;
  /** Players: the first input of the run has arrived. */
  started?: boolean;
  /** Who casts the blow at the end, with the bonuses of the card. */
  by: Omit<Caster, "x" | "y">;
  /** Enemies: whom they run at. */
  targetId?: string;
}

interface Guard { owner: string; faction: "player" | "enemy"; x: number; y: number; angle: number; level: number; until: number }
interface Push { body: Player | Enemy; vx: number; vy: number; until: number }

/**
 * Shield bash: a cone that hurts, throws back, and turns shots, slams and flying arcs around.
 * With a charge the caster runs first, shield up, and shoves along whoever is in the way.
 */
export class BashSystem {
  private guards: Guard[] = [];
  private pushes: Push[] = [];

  constructor(private state: RoomState, private map: CollisionResolver) {}

  cast(by: Caster, angle: number, level: number): void {
    const damage = computeSkillDamage("bash", by.attack, level, by.power, by.faction);
    const hit = (t: Player | Enemy) =>
      inCone(by.x, by.y, angle, BASH.halfAngle(level), BASH.range(level), t.x, t.y, Math.max(t.hitboxW, t.hitboxH));
    this.state.enemies.forEach((e, id) => {
      if (id === by.id || e.isDead || !hit(e)) return;
      const c = applyCrit(damage, by.critRate, by.critDamage);
      e.takeDamage(c.damage, "bash", by.id, c.isCrit);
      if (!e.isElite) this.push(e, by, angle);
    });
    if (by.faction === "enemy") this.state.players.forEach((p) => {
      if (!p.isTarget || !hit(p)) return;
      const c = applyCrit(damage, by.critRate, by.critDamage);
      p.takeDamage(c.damage, "bash", undefined, c.isCrit);
      if (!p.isDead) this.push(p, by, angle);
    });
    showCast(this.state, "bash", by.x, by.y, angle, level, by.faction, BASH.range(level));
    this.guards.push({ owner: by.id, faction: by.faction, x: by.x, y: by.y, angle, level, until: Date.now() + BASH.GUARD_SECONDS * 1000 });
    this.turnShots();
  }

  /** Start to run. A player moves with their own input (PlayerSystem), an enemy from here. */
  charge(body: Player | Enemy, by: Charge["by"], angle: number, level: number, targetId?: string): void {
    body.charge = { angle, left: BASH.chargeRange(level), level, until: Date.now() + BASH.CHARGE_SECONDS * 1000, by, targetId };
    body.charging = true;
  }
  stop(body: Player | Enemy): void {
    body.charge = null;
    body.charging = false;
  }

  update(dt: number): void {
    const now = Date.now();
    this.guards = this.guards.filter((g) => g.until > now);
    this.pushes = this.pushes.filter((p) => {
      if (p.until <= now || p.body.isDead) return false;
      this.move(p.body, p.vx * dt, p.vy * dt, 10);
      return true;
    });
    this.state.players.forEach((p) => this.run(p, now));
    this.state.enemies.forEach((e) => {
      if (e.charge && !e.isDead) this.enemyRun(e, e.charge, dt);
      this.run(e, now);
    });
    this.turnShots();
  }

  /** Shove what is in the way, and end the run with the blow. */
  private run(body: Player | Enemy, now: number): void {
    const c = body.charge;
    if (!c) return;
    if (body.isDead) return this.stop(body);
    if (c.by.faction === "player") this.shove(body, c);
    if (c.left > 0 && now < c.until) return;
    this.stop(body);
    this.cast({ ...c.by, x: body.x, y: body.y }, c.angle, c.level);
  }

  private enemyRun(e: Enemy, c: Charge, dt: number): void {
    const step = Math.min(c.left, BASH.CHARGE_SPEED * 0.8 * dt);
    const [x, y] = [e.x, e.y];
    this.move(e, Math.cos(c.angle) * step, Math.sin(c.angle) * step, e.collisionRadius);
    c.left -= step;
    const prey = this.state.players.get(c.targetId ?? "");
    const stuck = Math.hypot(e.x - x, e.y - y) < step * 0.3;
    if (stuck || (prey && Math.hypot(prey.x - e.x, prey.y - e.y) < BASH.range(c.level) * 0.7)) c.left = 0;
  }

  /** Enemies met on the run are carried along in front of the shield. */
  private shove(body: Player | Enemy, c: Charge): void {
    const [cx, cy] = [Math.cos(c.angle), Math.sin(c.angle)];
    this.state.enemies.forEach((e) => {
      if (e.isDead || e.isElite) return;
      const reach = 30 + e.collisionRadius;
      const [dx, dy] = [e.x - body.x, e.y - body.y];
      const ahead = dx * cx + dy * cy;
      if (Math.hypot(dx, dy) > reach || ahead < -6) return;
      this.move(e, cx * (reach - ahead), cy * (reach - ahead), e.collisionRadius);
    });
  }

  private push(body: Player | Enemy, by: { x: number; y: number }, angle: number): void {
    const away = Math.hypot(body.x - by.x, body.y - by.y) > 4 ? Math.atan2(body.y - by.y, body.x - by.x) : angle;
    const v = BASH.PUSH / BASH.PUSH_SECONDS;
    this.pushes.push({ body, vx: Math.cos(away) * v, vy: Math.sin(away) * v, until: Date.now() + BASH.PUSH_SECONDS * 1000 });
  }
  private move(body: Player | Enemy, dx: number, dy: number, radius: number): void {
    const to = this.map.moveWithCollision(body.x, body.y, dx, dy, radius);
    body.x = Math.max(0, Math.min(this.map.width, to.x));
    body.y = Math.max(0, Math.min(this.map.height, to.y));
  }

  /** Everything that flies into a raised shield goes back where it came from, for the other side. */
  private turnShots(): void {
    const shields: Omit<Guard, "until">[] = [...this.guards];
    const running = (b: Player | Enemy) => { if (b.charge && !b.isDead) shields.push({ owner: b.charge.by.id, faction: b.charge.by.faction, x: b.x, y: b.y, angle: b.charge.angle, level: b.charge.level }); };
    this.state.players.forEach(running);
    this.state.enemies.forEach(running);
    for (const g of shields) {
      const at = this.state.players.get(g.owner) ?? this.state.enemies.get(g.owner) ?? g;
      const meets = (s: { x: number; y: number }, size: number) => inCone(at.x, at.y, g.angle, BASH.halfAngle(g.level), BASH.range(g.level), s.x, s.y, size);
      const back = (s: { x: number; y: number; ownerId: string; vx: number; vy: number }) => {
        const from = this.state.players.get(s.ownerId) ?? this.state.enemies.get(s.ownerId);
        const a = from && !from.isDead ? Math.atan2(from.y - s.y, from.x - s.x) : Math.atan2(-s.vy, -s.vx);
        const v = Math.hypot(s.vx, s.vy);
        [s.vx, s.vy] = [Math.cos(a) * v, Math.sin(a) * v];
        return a;
      };
      const more = BASH.reflect(g.level);
      this.state.projectiles.forEach((p) => {
        if (p.faction === g.faction || !meets(p, 8)) return;
        back(p);
        Object.assign(p, { faction: g.faction, ownerId: g.owner, hitSet: new Set([g.owner]), damage: p.damage * more });
        p.remainingRange = p.fullRange = p.skillId === "sword" ? SWORD.waveRange(Math.max(SWORD.WAVE_LEVEL, p.level)) : BOLTER_DEF.maxRange;
      });
      this.state.slams.forEach((s) => {
        if (s.faction === g.faction || !meets(s, s.halfHeight)) return;
        s.angle = back(s);
        Object.assign(s, { faction: g.faction, ownerId: g.owner, hitCooldowns: new Map(), damage: s.damage * more });
        s.remainingRange = SLAM_DEF.range(s.level);
      });
    }
  }
}
