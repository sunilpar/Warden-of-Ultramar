/**
 * Enemy System
 * ============
 * Drives enemy AI each tick: targeting, movement, and skill use.
 *
 * SKILL USE
 *   Each tick: roll a random chance; on success pick a random skill from the
 *   enemy's pool. If it is on cooldown, the roll is wasted. If ready, the
 *   skill fires via the ProjectileSystem (for projectile skills like bolter)
 *   and starts its cooldown. Skills are SHARED with the player. The skill's
 *   level (driving damage) is read per-enemy from enemy.skillLevels.
 */
import { RoomState } from "../schema/RoomState";
import { Player } from "../schema/Player";
import { Enemy } from "../schema/Enemy";
import { GAME_CONFIG } from "../config/game";
import {
  type EnemyTypeId,
  type SkillId,
} from "../config/enemyStats";
import type { ProjectileSystem } from "./ProjectileSystem";
import type { ClawSystem } from "./ClawSystem";
import { SlamSystem } from "./SlamSystem";
import type { HealSystem } from "./HealSystem";
import type { DashSystem } from "./DashSystem";
import type { ShockSystem } from "./ShockSystem";
import type { VortexSystem } from "./VortexSystem";
import type { PulseSystem } from "./PulseSystem";
import type { SwordSystem } from "./SwordSystem";
import type { BashSystem } from "./BashSystem";
import type { ServoSystem } from "./ServoSystem";
import { BASH, SERVO, SWORD, bashCanCharge } from "../config/weaponSkills";
import { pulseRadius, shockRange } from "../config/skillDefs";

/** Collision resolver signature (implemented by MapSystem). */
export interface CollisionResolver {
  resolveTileCollision(
    x: number,
    y: number,
    radius: number,
  ): { x: number; y: number };
  /** The same test for shots and sight, which cross lava. */
  resolveSight(x: number, y: number, radius: number): { x: number; y: number };
  /**
   * Move by (dx, dy) with continuous collision detection.
   * Sub-stepped so a fast enemy can never tunnel through a wall, and
   * axis-separated so it slides along walls instead of sticking.
   */
  moveWithCollision(
    x: number,
    y: number,
    dx: number,
    dy: number,
    radius: number,
  ): { x: number; y: number };
  readonly width: number;
  readonly height: number;
}

export class EnemySystem {
  private projectileSystem: ProjectileSystem | null = null;
  private clawSystem: ClawSystem | null = null;
  private slamSystem: SlamSystem | null = null;
  private healSystem: HealSystem | null = null;
  private dashSystem: DashSystem | null = null;
  private shockSystem: ShockSystem | null = null;
  private vortexSystem: VortexSystem | null = null;
  private pulseSystem: PulseSystem | null = null;
  private sword: SwordSystem | null = null;
  private bash: BashSystem | null = null;
  private servo: ServoSystem | null = null;

  /** Per-enemy next-allowed-skill-trigger timestamp (tau pacing). */
  private nextSkillTriggerAt = new Map<string, number>();

  /** Pending slam casts (delayed until after attack animation). */
  private pendingSlams: {
    ownerId: string;
    x: number;
    y: number;
    angle: number;
    level: number;
    castAt: number;
    attack: number;
    damageMultiplier: number;
    critRate: number;
    critDamage: number;
  }[] = [];

  constructor(
    private state: RoomState,
    private mapSystem: CollisionResolver,
  ) {}

  /** Inject the ProjectileSystem (called by the room after both are created). */
  setProjectileSystem(ps: ProjectileSystem): void {
    this.projectileSystem = ps;
  }

  /** Inject the ClawSystem (called by the room after both are created). */
  setClawSystem(cs: ClawSystem): void {
    this.clawSystem = cs;
  }

  /** Inject the SlamSystem (called by the room after both are created). */
  setSlamSystem(ss: SlamSystem): void {
    this.slamSystem = ss;
  }

  /** Inject the HealSystem (called by the room after both are created). */
  setHealSystem(hs: HealSystem): void {
    this.healSystem = hs;
  }

  setDashSystem(ds: DashSystem): void {
    this.dashSystem = ds;
  }

  /** Inject the ShockSystem (called by the room after both are created). */
  setShockSystem(ss: ShockSystem): void {
    this.shockSystem = ss;
  }

  /** Inject the VortexSystem (called by the room after both are created). */
  setVortexSystem(vs: VortexSystem): void {
    this.vortexSystem = vs;
  }

  setWeaponSystems(sword: SwordSystem, bash: BashSystem, servo: ServoSystem): void {
    this.sword = sword;
    this.bash = bash;
    this.servo = servo;
  }

  /** Inject the PulseSystem (called by the room after both are created). */
  setPulseSystem(ps: PulseSystem): void {
    this.pulseSystem = ps;
  }

  /** Share of their health enemies heal each second (a map bonus). Bosses do not. */
  regen = 0;

  update(dt: number): void {
    // Process pending slam casts (delayed after attack animation).
    const now = Date.now();
    const ready = this.pendingSlams.filter((s) => s.castAt <= now);
    this.pendingSlams = this.pendingSlams.filter((s) => s.castAt > now);
    for (const s of ready) {
      if (this.slamSystem) {
        const enemy = this.state.enemies.get(s.ownerId);
        // Enemies with no card / no slam card get radiusMult=1.
        const radiusMult = enemy ? enemy.cardRadiusMult("slam") : 1;
        this.slamSystem.castSlam(
          s.ownerId,
          "enemy",
          s.x,
          s.y,
          s.angle,
          s.level,
          s.attack,
          s.damageMultiplier,
          s.critRate,
          s.critDamage,
          radiusMult,
        );
      }
    }

    this.state.enemies.forEach((enemy) => {
      enemy.tickShield(dt);
      enemy.tickCooldowns(dt);
      enemy.tickBleed(dt);
      if (this.regen && !enemy.boss && !enemy.isDead) enemy.heal(enemy.maxHealth * this.regen * dt);
      switch (enemy.typeId) {
        case "chaos":
          this.updateChaos(enemy, dt);
          break;
        case "tyranid":
          this.updateTyranid(enemy, dt);
          break;
        case "orck":
          this.updateOrck(enemy, dt);
          break;
        case "necron":
          this.updateNecron(enemy, dt);
          break;
        case "tau":
          this.updateTau(enemy, dt);
          break;
        case "mechanicus":
          this.updateMechanicus(enemy, dt);
          break;
          case "caster":
          this.updateCaster(enemy, dt);
          break;
        default:
          break;
      }
    });
  }

  // ============================================================
  // TYRANID
  // ============================================================

  /** Tyranid: find nearest player, move toward them, try skills.
   *  Stops ATTACK_RANGE_PX before the target and plays the attack animation. */
  private updateTyranid(enemy: Enemy, _dt: number): void {
    const now = Date.now();
    const isPaused = false; // hit-stun removed

    const target = this.findNearestPlayer(enemy);
    if (!target) {
      enemy.attacking = false;
      this.wander(enemy, _dt);
      return;
    }

    enemy.facingRight = target.x > enemy.x;

    if (isPaused) {
      // Hit-stun: don't move or attack while paused.
      enemy.attacking = false;
      return;
    }

    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    // Use BASE claw range (lvl 1: 60px) as the effective attack range.
    const BASE_CLAW_RANGE = 60;
    const EFFECTIVE_RANGE = BASE_CLAW_RANGE;
    // Attack animation flag: only true if attackingUntil > now (reuse 'now' from above)
    enemy.attacking = now < enemy.attackingUntil;

    if (dist <= EFFECTIVE_RANGE) {
      // In range: stop moving, attempt to use skill.
      this.tryUseSkill(enemy, target);
    } else {
      // Out of range: move toward target, don't attempt skills.
      this.moveToward(enemy, target.x, target.y, _dt);
    }
  }

  // ============================================================
  // ORCK
  // ============================================================

  /** Orck: same melee chase AI as the tyranid. Finds the nearest player,
   *  moves toward them, and plays the attack animation when in range.
   *  Orcks unlock slam at level 1 and claw at level 5+ (see potentialSkills). */
  private updateOrck(enemy: Enemy, _dt: number): void {
    const now = Date.now();
    const isPaused = false; // hit-stun removed

    const target = this.findNearestPlayer(enemy);
    if (!target) {
      enemy.attacking = false;
      this.wander(enemy, _dt);
      return;
    }

    enemy.facingRight = target.x > enemy.x;

    if (isPaused) {
      enemy.attacking = false;
      return;
    }

    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const ATTACK_RANGE = 100;
    enemy.attacking = now < enemy.attackingUntil;

    if (dist <= ATTACK_RANGE) {
      this.tryUseSkill(enemy, target);
    } else {
      this.moveToward(enemy, target.x, target.y, _dt);
    }
  }

  // ============================================================
  // TAU (ranged)
  // ============================================================

  /** Tau stop-range: holds position at ~300px and fires. */
  private static readonly TAU_ATTACK_RANGE = 300;
  /** Tau skill trigger interval: at most one skill attempt per second. */
  private static readonly TAU_TRIGGER_INTERVAL_MS = 1000;

  /** Tau AI: ranged unit. Advances until ~300px, holds position, and only
   *  fires when the target is in line of sight (raycast). Backs away when
   *  the player gets too close. */
  private updateTau(enemy: Enemy, _dt: number): void {
    const now = Date.now();
    const target = this.findNearestPlayer(enemy);
    if (!target) {
      enemy.attacking = false;
      this.wander(enemy, _dt);
      return;
    }

    enemy.facingRight = target.x > enemy.x;

    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    enemy.attacking = now < enemy.attackingUntil;

    // Too close: back away (ranged unit keeps distance).
    if (dist < 160) {
      const away = Math.atan2(-dy, -dx);
      this.moveToward(
        enemy,
        enemy.x + Math.cos(away) * 40,
        enemy.y + Math.sin(away) * 40,
        _dt,
      );
      return;
    }

    if (dist <= EnemySystem.TAU_ATTACK_RANGE) {
      // In range — but ONLY attempt skills with line of sight.
      if (this.hasLineOfSight(enemy.x, enemy.y, target.x, target.y)) {
        this.tryUseTauSkill(enemy, target, now);
      }
    } else {
      // Out of range: advance toward target.
      this.moveToward(enemy, target.x, target.y, _dt);
    }
  }

  /**
   * Tau skill attempt with a fixed 1-second trigger interval (independent
   * of per-skill cooldowns — it throttles how often ANY skill fires).
   */
  private tryUseTauSkill(enemy: Enemy, target: Player, now: number): void {
    const id = (enemy as any).__id as string | undefined;
    if (!id) return;
    const nextAt = this.nextSkillTriggerAt.get(id) ?? 0;
    if (now < nextAt) return;
    if (enemy.skillPool.length === 0) return;
    const skill: SkillId =
      enemy.skillPool[Math.floor(Math.random() * enemy.skillPool.length)];
    if (!enemy.isSkillReady(skill)) return;
    this.useSkill(enemy, skill, target);
    this.nextSkillTriggerAt.set(id, now + EnemySystem.TAU_TRIGGER_INTERVAL_MS);
  }

  /**
   * Cheap line-of-sight check: raymarch the segment enemy -> target against
   * the collision grid, sampling every ~16px. Returns true if unobstructed.
   */
  hasLineOfSight(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const stepSize = 16;
    const steps = Math.ceil(dist / stepSize);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      const res = this.mapSystem.resolveSight(px, py, 2);
      if (Math.hypot(res.x - px, res.y - py) > 0.5) return false; // wall hit
    }
    return true;
  }

  // ============================================================
  // MECHANICUS (support caster: shock / heal / vortex)
  // ============================================================

  /** Mechanicus stop-range: matches the shock skill's base range (200px). */
  private static readonly MECH_ATTACK_RANGE = 200;
  /** Mechanicus skill trigger interval: at most one skill attempt per second. */
  private static readonly MECH_TRIGGER_INTERVAL_MS = 1000;

  /** Mechanicus AI: mid-range support caster. Advances until shock range,
   *  holds position, backs away when the player closes in, and cycles its
   *  skill pool (shock primary, heal secondary, vortex third) with line of
   *  sight. */
  private updateMechanicus(enemy: Enemy, _dt: number): void {
    const now = Date.now();
    const target = this.findNearestPlayer(enemy);
    if (!target) {
      enemy.attacking = false;
      this.wander(enemy, _dt);
      return;
    }

    enemy.facingRight = target.x > enemy.x;

    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    enemy.attacking = now < enemy.attackingUntil;

    // Too close: back away (ranged unit keeps distance).
    if (dist < 120) {
      const away = Math.atan2(-dy, -dx);
      this.moveToward(
        enemy,
        enemy.x + Math.cos(away) * 40,
        enemy.y + Math.sin(away) * 40,
        _dt,
      );
      return;
    }

    if (dist <= EnemySystem.MECH_ATTACK_RANGE) {
      // In range — but ONLY attempt skills with line of sight.
      if (this.hasLineOfSight(enemy.x, enemy.y, target.x, target.y)) {
        this.tryUseMechanicusSkill(enemy, target, now);
      }
    } else {
      // Out of range: advance toward target.
      this.moveToward(enemy, target.x, target.y, _dt);
    }
  }

  /**
   * Mechanicus skill attempt with a fixed 1-second trigger interval
   * (reuses the tau-style random-pick + throttle pacing).
   */
  private tryUseMechanicusSkill(
    enemy: Enemy,
    target: Player,
    now: number,
  ): void {
    const id = (enemy as any).__id as string | undefined;
    if (!id) return;
    const nextAt = this.nextSkillTriggerAt.get(id) ?? 0;
    if (now < nextAt) return;
    if (enemy.skillPool.length === 0) return;
    const skill: SkillId =
      enemy.skillPool[Math.floor(Math.random() * enemy.skillPool.length)];
    if (!enemy.isSkillReady(skill)) return;
    this.useSkill(enemy, skill, target);
    this.nextSkillTriggerAt.set(id, now + EnemySystem.MECH_TRIGGER_INTERVAL_MS);
  }

  // ============================================================
  // CASTER (close-combat caster: vortex / heal / pulse)
  // ============================================================

  /** Caster close-combat skill range. */
  private static readonly CASTER_ATTACK_RANGE = 100;
  /** Within this radius of the target the caster surges +30% speed. */
  private static readonly CASTER_SURGE_RADIUS = 200;
  /** Speed multiplier applied while inside the surge radius. */
  private static readonly CASTER_SURGE_MULT = 1.3;
  /** Caster skill trigger interval: at most one skill attempt per second. */
  private static readonly CASTER_TRIGGER_INTERVAL_MS = 1000;

  /**
   * Caster AI: close-combat caster. Chases like a tyranid; once the target
   * is within 200px it surges +30% move speed and closes to melee range to
   * unleash vortex/pulse. Heals itself (or allies) via its skill pool.
   */
  private updateCaster(enemy: Enemy, _dt: number): void {
    const now = Date.now();
    const target = this.findNearestPlayer(enemy);
    if (!target) {
      enemy.attacking = false;
      enemy.speedMultiplier = 1; // no surge while wandering
      this.wander(enemy, _dt);
      return;
    }

    enemy.facingRight = target.x > enemy.x;

    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    enemy.attacking = now < enemy.attackingUntil;

    // Surge: +30% move speed while the target is within 200px.
    enemy.speedMultiplier =
      dist <= EnemySystem.CASTER_SURGE_RADIUS
        ? EnemySystem.CASTER_SURGE_MULT
        : 1;

    if (dist <= EnemySystem.CASTER_ATTACK_RANGE) {
      this.tryUseCasterSkill(enemy, target, now);
    } else {
      // Out of range: charge toward the target (with surge if close).
      this.moveToward(enemy, target.x, target.y, _dt);
    }
  }

  /**
   * Caster skill attempt with a fixed 1-second trigger interval
   * (reuses the tau/mechanicus random-pick + throttle pacing).
   */
  private tryUseCasterSkill(
    enemy: Enemy,
    target: Player,
    now: number,
  ): void {
    const id = (enemy as any).__id as string | undefined;
    if (!id) return;
    const nextAt = this.nextSkillTriggerAt.get(id) ?? 0;
    if (now < nextAt) return;
    if (enemy.skillPool.length === 0) return;
    const skill: SkillId =
      enemy.skillPool[Math.floor(Math.random() * enemy.skillPool.length)];
    if (!enemy.isSkillReady(skill)) return;
    this.useSkill(enemy, skill, target);
    this.nextSkillTriggerAt.set(
      id,
      now + EnemySystem.CASTER_TRIGGER_INTERVAL_MS,
    );
  }
  // ============================================================
  // CHAOS MARINE AND NECRON
  // ============================================================

  /** At most one skill in this time, whatever is ready. */
  private static readonly INVADER_PACE_MS = 900;

  /** From how far away an invader uses a skill. */
  private invaderReach(enemy: Enemy, skill: SkillId): number {
    const level = this.enemySkillLevel(enemy, skill);
    switch (skill) {
      case "sword": return SWORD.range(level) * 0.9;
      case "bash": return bashCanCharge(level) ? BASH.chargeRange(level) * 0.9 : BASH.range(level) * 0.9;
      case "slam": return 110;
      case "shock": return shockRange(level) * 0.9;
      case "pulse": return pulseRadius(level) * 0.9;
      case "servo": return SERVO.range(level) * 0.9;
      default: return EnemySystem.TAU_ATTACK_RANGE;
    }
  }

  /** Use one of the skills that are ready and reach the target. `first` goes before all others. */
  private tryInvaderSkill(enemy: Enemy, target: Player, dist: number, first?: SkillId): void {
    const id = (enemy as any).__id as string;
    const now = Date.now();
    if (now < (this.nextSkillTriggerAt.get(id) ?? 0)) return;
    const usable = enemy.skillPool.filter((s) => enemy.isSkillReady(s) && dist <= this.invaderReach(enemy, s));
    if (!usable.length || !this.hasLineOfSight(enemy.x, enemy.y, target.x, target.y)) return;
    const skill = first && usable.includes(first) ? first : usable[Math.floor(Math.random() * usable.length)];
    this.useSkill(enemy, skill, target);
    this.nextSkillTriggerAt.set(id, now + EnemySystem.INVADER_PACE_MS * (0.8 + Math.random() * 0.5));
  }

  /** Chaos marine: closes in, shooting on the way, and fights with sword and shield. */
  private updateChaos(enemy: Enemy, dt: number): void {
    if (enemy.charge) return; // BashSystem runs it
    const target = this.findNearestPlayer(enemy);
    enemy.attacking = !!target && Date.now() < enemy.attackingUntil;
    if (!target) return this.wander(enemy, dt);
    enemy.facingRight = target.x > enemy.x;
    const dist = Math.hypot(target.x - enemy.x, target.y - enemy.y);
    this.tryInvaderSkill(enemy, target, dist);
    if (dist > 56 && !enemy.attacking && !enemy.charge) this.moveToward(enemy, target.x, target.y, dt);
  }

  /** Necron: holds its distance like a Tau, pulses at whoever comes close, and lets its constructs burn the target. */
  private updateNecron(enemy: Enemy, dt: number): void {
    const target = this.findNearestPlayer(enemy);
    enemy.attacking = !!target && Date.now() < enemy.attackingUntil;
    if (!target) return this.wander(enemy, dt);
    enemy.facingRight = target.x > enemy.x;
    const dist = Math.hypot(target.x - enemy.x, target.y - enemy.y);
    const busy = this.state.servos.has(this.enemyOwnerId(enemy));
    if (!busy) this.tryInvaderSkill(enemy, target, dist, dist < 90 ? "pulse" : "servo");
    if (enemy.attacking || busy) return;
    if (dist < 160) this.moveToward(enemy, 2 * enemy.x - target.x, 2 * enemy.y - target.y, dt);
    else if (dist > EnemySystem.TAU_ATTACK_RANGE) this.moveToward(enemy, target.x, target.y, dt);
  }

  // ============================================================
  // SHARED AI HELPERS
  // ============================================================

  /** Find the nearest alive player within the enemy's aggro radius.
   *  Returns null if no player is close enough (enemy will wander). */
  private findNearestPlayer(enemy: Enemy): Player | null {
    let nearest: Player | null = null;
    let nearestDistSq = Infinity;
    const aggroSq = enemy.aggroRadius * enemy.aggroRadius;
    this.state.players.forEach((player) => {
      if (!player.isTarget) return;
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearest = player;
      }
    });
    // Only hunt if the nearest player is inside the aggro radius.
    if (nearest && nearestDistSq > aggroSq) return null;
    return nearest;
  }

  /**
   * Wander behavior for when no player is in aggro range: pick a random
   * nearby point (up to ~150px away) and walk toward it for a random
   * 1-3 second duration. Keeps idle enemies from looking frozen.
   */
  private wander(enemy: Enemy, dt: number): void {
    const now = Date.now();
    if (now >= enemy.wanderUntil) {
      // Choose a new random wander target + duration.
      const angle = Math.random() * Math.PI * 2;
      const dist = 50 + Math.random() * 100; // 50-150px
      enemy.wanderX = enemy.x + Math.cos(angle) * dist;
      enemy.wanderY = enemy.y + Math.sin(angle) * dist;
      enemy.wanderUntil = now + 1000 + Math.random() * 2000; // 1-3s
    }
    // Face the wander direction (uses same "facingRight" convention).
    enemy.facingRight = enemy.wanderX > enemy.x;
    this.moveToward(enemy, enemy.wanderX, enemy.wanderY, dt);
  }

  /**
   * Move an enemy toward a target point. Same normalized-direction *
   * effectiveSpeed * dt formula as the player, so base speed 60 == 1px/tick
   * and percentage buffs (speedMultiplier) apply via recalcDerivedStats.
   */
  moveToward(
    enemy: Enemy,
    targetX: number,
    targetY: number,
    dt: number,
  ): void {
    let dx = targetX - enemy.x;
    let dy = targetY - enemy.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length > 0.0001) {
      dx /= length;
      dy /= length;
    }
    enemy.recalcDerivedStats();
    const speed = enemy.moveSpeed;
    // Swept collision (same maths as the player): sub-stepped so a fast
    // enemy can never tunnel through a wall, and axis-separated so it
    // slides along walls instead of sticking to them.
    const moved = this.mapSystem.moveWithCollision(
      enemy.x,
      enemy.y,
      dx * speed * dt,
      dy * speed * dt,
      enemy.collisionRadius,
    );
    enemy.x = Math.max(0, Math.min(this.mapSystem.width, moved.x));
    enemy.y = Math.max(0, Math.min(this.mapSystem.height, moved.y));
  }

  /**
   * Attempt to use a skill this tick. Random roll; on success pick a random
   * skill from the pool. If on cooldown, the roll is wasted. If ready, fire.
   */
  private tryUseSkill(enemy: Enemy, target: Player): void {
    const chance = GAME_CONFIG.ENEMY.SKILL_ATTEMPT_CHANCE;
    if (Math.random() > chance) return;
    if (enemy.skillPool.length === 0) return;
    const skill: SkillId =
      enemy.skillPool[Math.floor(Math.random() * enemy.skillPool.length)];
    if (!enemy.isSkillReady(skill)) return;
    this.useSkill(enemy, skill, target);
  }

  /**
   * Execute a skill for an enemy, aimed at the target. Dispatches to the
   * ProjectileSystem for projectile skills. Shared with the player.
   */
  private useSkill(enemy: Enemy, skill: SkillId, target: Player): void {
    const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
    // Loot card mods: only apply when casting the card's own skill.
    const cardCrit =
      enemy.critRate + enemy.cardCritRateBonus(skill);
    const cardCritDmg =
      enemy.critDamage + enemy.cardCritDamageBonus(skill);
    const cardDmgMult =
      enemy.cardDamageBonus(skill) * enemy.cardUniqueDamageMult(skill);
    const cardRadiusMult = enemy.cardRadiusMult(skill);
    // Trigger attack animation EVERY time a skill is used.
    // Keep the flag true for 350ms (one full attack animation cycle).
    const now = Date.now();
    const atkDur =
      enemy.typeId === "orck"
        ? 500
        : enemy.typeId === "tau" || enemy.typeId === "necron"
          ? 400
          : enemy.typeId === "mechanicus" || enemy.typeId === "chaos"
            ? 400
            : enemy.typeId === "caster"
              ? 500
              : 350;
    enemy.attackingUntil = now + atkDur;
    enemy.attacking = true;
    if (skill === "bolter" && this.projectileSystem) {
      this.projectileSystem.castBolter(
        this.enemyOwnerId(enemy),
        "enemy",
        enemy.x,
        enemy.y,
        angle,
        enemy.attack,
        this.enemySkillLevel(enemy, skill),
        enemy.damageMultiplier * cardDmgMult,
        cardCrit,
        cardCritDmg,
      );
    } else if (skill === "claw" && this.clawSystem) {
      this.clawSystem.castClaw(
        this.enemyOwnerId(enemy),
        "enemy",
        enemy.x,
        enemy.y,
        angle,
        enemy.attack,
        this.enemySkillLevel(enemy, skill),
        enemy.damageMultiplier * cardDmgMult,
        enemy.collisionRadius,
        cardCrit,
        cardCritDmg,
      );
    } else if (skill === "slam" && this.slamSystem) {
      // Delay the slam hitbox until after the attack animation completes.
      // Orck attack anim = 5 frames @ 10fps = 500ms; add small extra delay.
      this.pendingSlams.push({
        ownerId: this.enemyOwnerId(enemy),
        x: enemy.x,
        y: enemy.y,
        angle,
        level: this.enemySkillLevel(enemy, skill),
        castAt: now + 500,
        attack: enemy.attack,
        damageMultiplier: enemy.damageMultiplier * cardDmgMult,
        critRate: cardCrit,
        critDamage: cardCritDmg,
      });
    } else if (skill === "heal" && this.healSystem) {
      this.healSystem.castEnemyHeal(enemy, this.enemySkillLevel(enemy, skill));
    } else if (skill === "shock" && this.shockSystem) {
      this.shockSystem.castEnemyShock(
        enemy,
        this.enemySkillLevel(enemy, skill),
        cardCrit,
        cardCritDmg,
        angle,
      );
    } else if (skill === "dash" && this.dashSystem) {
      // Enemy dashes AWAY from the target (evasion). Add some randomness.
      const escapeAngle = angle + Math.PI + (Math.random() - 0.5) * 0.8;
      this.dashSystem.castEnemyDash(
        enemy,
        this.enemySkillLevel(enemy, skill),
        escapeAngle,
        cardCrit,
        cardCritDmg,
      );
    } else if (skill === "vortex" && this.vortexSystem) {
      this.vortexSystem.castVortex(
        this.enemyOwnerId(enemy),
        "enemy",
        enemy.x,
        enemy.y,
        angle,
        this.enemySkillLevel(enemy, skill),
        enemy.attack,
        enemy.damageMultiplier,
        cardCrit,
        cardCritDmg,
        cardRadiusMult,
        cardDmgMult,
      );
    } else if (skill === "shield") {
      // Self-buff: instantly restore the shield to full capacity.
      if (enemy.maxShield > 0 && enemy.shield < enemy.maxShield) {
        enemy.shield = enemy.maxShield;
        enemy.shieldRechargeAt = 0;
      }
    } else if (skill === "pulse" && this.pulseSystem) {
      this.pulseSystem.castEnemyPulse(
        enemy,
        this.enemySkillLevel(enemy, skill),
        cardCrit,
        cardCritDmg,
        cardRadiusMult,
        cardDmgMult,
      );
    }
    else if (skill === "sword" || skill === "bash" || skill === "servo") {
      const level = this.enemySkillLevel(enemy, skill);
      const by = {
        id: this.enemyOwnerId(enemy), faction: "enemy" as const, x: enemy.x, y: enemy.y, attack: enemy.attack,
        power: enemy.damageMultiplier * cardDmgMult, critRate: cardCrit, critDamage: cardCritDmg,
      };
      if (skill === "sword") this.sword?.cast(by, angle, level);
      else if (skill === "servo") this.servo?.castEnemy(by, target, level);
      else if (Math.hypot(target.x - enemy.x, target.y - enemy.y) > BASH.range(level)) this.bash?.charge(enemy, by, angle, level, target.sessionId);
      else this.bash?.cast(by, angle, level);
    }
    enemy.startCooldown(skill);
  }

  /** Derive a stable owner id for an enemy. */
  private enemyOwnerId(enemy: Enemy): string {
    return (enemy as any).__id ?? `enemy_${enemy.typeId}`;
  }

  /** Enemy skill level — read from the per-enemy skillLevels map (1 if unset). */
  private enemySkillLevel(enemy: Enemy, skill: SkillId): number {
    return enemy.skillLevels.get(skill) ?? 1;
  }

  // ============================================================
  // SPAWNING
  // ============================================================

  /** Spawn one enemy of the given type at a position and level. */
  spawn(typeId: EnemyTypeId, x: number, y: number, level: number): string {
    const enemy = new Enemy();
    enemy.init(typeId, level);
    enemy.x = x;
    enemy.y = y;
    const id = `enemy_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    (enemy as any).__id = id;
    this.state.enemies.set(id, enemy);
    return id;
  }

  /** Remove a dead enemy by id. */
  remove(id: string): void {
    this.state.enemies.delete(id);
  }

  /**
   * Clean up all skill entities (slams, pending casts) owned by a
   * dead enemy so they despawn immediately when the caster dies.
   */
  cleanupOnEnemyDeath(ownerId: string): void {
    this.nextSkillTriggerAt.delete(ownerId);
    this.state.servos.delete(ownerId);
    // Cancel any pending slam casts that haven't fired yet.
    this.pendingSlams = this.pendingSlams.filter((s) => s.ownerId !== ownerId);
    // Remove in-flight slams owned by this enemy.
    const slamIds: string[] = [];
    this.state.slams.forEach((slam, sid) => {
      if (slam.ownerId === ownerId) slamIds.push(sid);
    });
    for (const sid of slamIds) this.state.slams.delete(sid);
    // Remove in-flight projectiles owned by this enemy.
    const projIds: string[] = [];
    this.state.projectiles.forEach((proj, pid) => {
      if (proj.ownerId === ownerId) projIds.push(pid);
    });
    for (const pid of projIds) this.state.projectiles.delete(pid);
  }
}
