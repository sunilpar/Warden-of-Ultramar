/**
 * Enemy Schema
 * ============
 * The synced state for a single enemy.
 *
 * Stat model mirrors the player (see Player.ts):
 *   1. BASE stats      — level-grown values (maxHealth, baseMoveSpeed, attack)
 *   2. MULTIPLIERS     — transient (speedMultiplier, damageMultiplier,
 *                        incomingDamageMultiplier). Default 1.0.
 *   3. EFFECTIVE stats — computed = base * multiplier (moveSpeed is synced so
 *                        the client can interpolate/render).
 *
 * Level determines base damage, move speed, hp, skill cooldowns, etc. Skills
 * are drawn from a shared pool (same SkillId space as the player) and gated
 * by per-skill cooldowns tracked server-side.
 *
 * SKILL POOL & SKILL LEVELS
 *   The config declares an ORDERED `potentialSkills` list. At init, the enemy
 *   unlocks the first `1 + floor(level / 5)` entries into `skillPool`. The
 *   enemy's level is then distributed randomly across the unlocked skills as
 *   per-skill levels (each capped at MAX_SKILL_LEVEL). `skillLevels` maps a
 *   SkillId to its current level; EnemySystem reads it when casting.
 */
import { Schema, type } from "@colyseus/schema";
import { CardInstance } from "./CardInstance";
import {
  type SkillId,
  getSkillHitFeedback,
  MAX_SKILL_LEVEL,
} from "../config/skillDefs";
import { BossState } from "./BossState";
import type { Charge } from "../systems/BashSystem";
import { ENEMY_STATS, type EnemyTypeId } from "../config/enemyStats";
import { GAME_CONFIG } from "../config/game";
import { BOSSES } from "../config/bosses";

export class Enemy extends Schema {
  // ---- Identity (synced) ----
  /** Enemy type id (e.g. "tyranid"). Client uses this to pick the sprite. */
  @type("string") typeId: EnemyTypeId = "tyranid";
  /** Display title. */
  @type("string") title: string = "";
  /** Description. */
  @type("string") description: string = "";

  // ---- Position (synced) ----
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") tick: number = 0;

  // ---- Level (synced) — drives damage, move speed, hp, skill cooldowns ----
  @type("number") level: number = 1;

  // ---- Health (synced) ----
  @type("number") maxHealth: number = 0;
  @type("number") currentHealth: number = 0;

  // ---- Shield (synced) — absorbs damage before health. 0 for now. ----
  @type("number") shield: number = 0;
  /** Maximum shield capacity (drives the floating shield bar). 0 = no shield. */
  @type("number") maxShield: number = 0;
  /** Server timestamp (ms) before which a broken shield will not recharge. */
  shieldRechargeAt: number = 0;
  /** Shield slot level (distributed from enemy level alongside skills). Synced for HUD. */
  @type("number") shieldLevel: number = 1;

  // ---- Movement (synced) — effective speed (base * speedMultiplier) ----
  @type("number") moveSpeed: number = 0;

  // ---- Combat (synced) ----
  @type("number") attack: number = 0;
  /** Defence, fraction 0..1 (0.1 = take 10% less damage). Ignored on crits. */
  @type("number") defence: number = 0;
  /** Crit chance, fraction 0..1 (0.2 = 20%). */
  @type("number") critRate: number = 0;
  /** Crit damage multiplier (1.5 = 150% of base damage). */
  @type("number") critDamage: number = 1.5;
  /** XP awarded when this enemy is killed. */
  @type("number") xpReward: number = 0;

  // ---- Elite (synced) - true for the map's elite (buffed boss variant). ----
  @type("boolean") isElite: boolean = false;

  /**
   * Loot card this enemy spawned with (skill + mods). When this enemy
   * dies, the card drops to the ground (if uncommon+). The enemy's
   * casts of the card's skill use the card's mods.
   */
  card: CardInstance | null = null;

  // ---- Facing (synced) — true = facing right, false = facing left.
  //      The tyranid sprite faces LEFT by default; the client flips when
  //      this is true. Synced so all clients render the same facing. ----
  @type("boolean") facingRight: boolean = false;

  // ---- Visual state (synced) ----
  /** Server timestamp (ms) until which the enemy flashes white (recent hit). */
  @type("number") hitFlashUntil: number = 0;
  /** Last damage taken (for floating damage numbers on client). */
  @type("number") lastHitDamage: number = 0;
  /** Whether the last hit was a critical hit. */
  @type("boolean") lastHitCrit: boolean = false;
  /** Whether the last hit was fully absorbed by the shield (blue flash on client). */
  @type("boolean") lastHitShielded: boolean = false;
  /** Monotonic counter — increments every time damage is taken (so client can detect new hits). */
  @type("number") hitSeq: number = 0;
  /** True while the enemy is playing its attack animation. */
  @type("boolean") attacking: boolean = false;
  /** Server timestamp (ms) until which the attack animation is considered active. */
  @type("number") attackingUntil: number = 0;

  /** Server timestamp (ms) until which the enemy is bleeding (DoT). */
  @type("number") bleedUntil: number = 0;
  /** Server timestamp (ms) until which the enemy is shocked (takes more damage, slowed). */
  @type("number") shockUntil: number = 0;

  /** Server timestamp (ms) until which the enemy is invincible (dash i-frames). */
  @type("number") invincibleUntil: number = 0;

  /** Running behind the shield, before the bash. */
  @type("boolean") charging: boolean = false;
  charge: Charge | null = null;

  /** Only bosses have one: phase, move and warning. */
  @type(BossState) boss: BossState | null = null;
  /** Health cannot drop below this: the share of the boss's later phases. */
  healthFloor: number = 0;

  /** It can use the servo laser: constructs circle it. */
  @type("boolean") servo: boolean = false;

  // ---- Base stats (NOT synced — server-authoritative source of truth) ----
  baseMoveSpeed: number = 0;

  // ---- Debuff / buff multipliers (NOT synced; server-only) ----
  speedMultiplier: number = 1.0;
  damageMultiplier: number = 1.0;
  incomingDamageMultiplier: number = 1.0;

  // ---- AI / skill state (NOT synced; server-only) ----
  /** Collision radius (used by tile resolution). */
  collisionRadius: number = 9;
  /** Hitbox half-width (rectangle, synced for debug overlay). */
  @type("number") hitboxW: number = 12;
  /** Hitbox half-height (rectangle, synced for debug overlay). */
  @type("number") hitboxH: number = 12;
  /** Unlocked skills this enemy may cast (subset of config potentialSkills). */
  skillPool: SkillId[] = [];
  /**
   * Per-skill level for each unlocked skill (1..MAX_SKILL_LEVEL). Drives
   * damage scaling when the EnemySystem casts that skill. Built once at init.
   */
  skillLevels: Map<SkillId, number> = new Map();
  /**
   * Remaining cooldown in SECONDS for each skill. When <= 0 the skill is
   * ready. Set back to the skill's cooldown after it is used.
   */
  skillCooldownsRemaining: Map<SkillId, number> = new Map();

  /** Server timestamp (ms) until which the enemy is paused (hit-stun). */
  pausedUntil: number = 0;
  /** Server timestamp (ms) until which the enemy can attack again. */
  attackCooldownUntil: number = 0;
  /** Bleed damage per second (server-only; applied while bleedUntil > now). */
  bleedDps: number = 0;
  /** Attacker who applied the bleed (for XP credit on kill). */
  bleedAttackerId: string = "";
  /** Damage per bleed tick (10% of claw damage). */
  bleedTickDamage: number = 0;
  /** Whether the bleed is a critical bleed (from crit claw hit). */
  bleedIsCrit: boolean = false;
  /** Accumulator for 0.5-second bleed ticks. */
  bleedTickAccum: number = 0;

  /** Tracks total damage dealt by each player (sessionId -> damage). */
  damageTrackers: Map<string, number> = new Map();

  /** Aggro radius (px): hunt players only within this distance (server-only). */
  aggroRadius: number = 500;

  // ---- Wander state (server-only; used when no player is in aggro range) ----
  /** Current wander target x (world px). */
  wanderX: number = 0;
  /** Current wander target y (world px). */
  wanderY: number = 0;
  /** Timestamp (ms) until which the enemy keeps wandering to the current target. */
  wanderUntil: number = 0;
  // ============================================================
  // LIFECYCLE
  // ============================================================

  /**
   * Initialize this enemy from its type config at the given level.
   * Applies level-based growth to base stats, unlocks skills from the
   * potential pool, and randomly distributes the enemy's level as per-skill
   * levels across the unlocked skills.
   */
  init(typeId: EnemyTypeId, level: number): void {
    const cfg = ENEMY_STATS[typeId];
    if (!cfg) throw new Error(`Unknown enemy type: ${typeId}`);

    this.typeId = typeId;
    this.title = cfg.title;
    this.description = cfg.description;
    this.level = level;

    // ---- Percentage-based scaling per level ----
    // Each stat scales as: base * (1 + rate * extraLevels)
    // Defence scales additively and is capped at 0.75 (75%).
    // MoveSpeed scales by percentage (always relative to base).
    const extraLevels = Math.max(0, level - 1);
    const { HEALTH_PER_LEVEL, HEALTH_GROWTH, BOSS_HEALTH_GROWTH, GROWTH_LEVELS } = GAME_CONFIG.ENEMY;
    const hpMult = (1 + HEALTH_PER_LEVEL * extraLevels) * (typeId in BOSSES ? BOSS_HEALTH_GROWTH : HEALTH_GROWTH) ** Math.min(GROWTH_LEVELS, extraLevels);
    const atkMult = 1 + 0.1 * extraLevels; // +10% ATK per level
    const xpMult = Math.pow(level, 1.5) / 4; // scales with player XP curve (~20 kills per level)
    // Move speed does NOT scale with level — stays at base.

    this.maxHealth = Math.round(cfg.maxHealth * hpMult);
    this.currentHealth = this.maxHealth;
    this.baseMoveSpeed = cfg.moveSpeed;
    this.attack = Math.round(cfg.attack * atkMult);
    this.defence = Math.min(0.75, (cfg.defence ?? 0) + 0.005 * extraLevels);
    this.critRate = Math.max(cfg.critRate ?? 0, Math.min(GAME_CONFIG.ENEMY.MAX_CRIT_RATE, (cfg.critRate ?? 0) + 0.02 * extraLevels));
    this.critDamage = cfg.critDamage ?? 1.5;
    this.xpReward = Math.round(cfg.xpReward * xpMult);
    this.collisionRadius = cfg.collisionRadius;
    this.hitboxW = cfg.hitboxW ?? cfg.collisionRadius;
    this.hitboxH = cfg.hitboxH ?? cfg.collisionRadius;
    this.aggroRadius = cfg.aggroRadius ?? 500;

    // ---- Skill pool + skill-level distribution (includes shield slot) ----
    this.buildSkillPool(cfg.potentialSkills, level, cfg.startSkills);
    this.servo = this.skillPool.includes("servo");

    // ---- Shield: base + growth from distributed shield level ----
    // Each shield level point adds 20 shield (mirrors player SHIELD.AMOUNT_PER_LEVEL).
    this.maxShield = cfg.shield + (this.shieldLevel - 1) * 20;
    this.shield = this.maxShield;
    this.shieldRechargeAt = 0;

    // Reset transient multipliers
    this.speedMultiplier = 1.0;
    this.damageMultiplier = 1.0;
    this.incomingDamageMultiplier = 1.0;

    // Reset visual / AI state
    this.hitFlashUntil = 0;
    this.attacking = false;
    this.attackingUntil = 0;
    this.pausedUntil = 0;
    this.attackCooldownUntil = 0;
    this.bleedUntil = 0;
    this.bleedDps = 0;
    this.shockUntil = 0;
    this.invincibleUntil = 0;
    this.damageTrackers.clear();

    this.recalcDerivedStats();
  }

  // ============================================================
  // LOOT CARD MODIFIER HELPERS
  // ============================================================

  /** True if the enemy has a card for the given skill. */
  hasCardFor(skill: SkillId): boolean {
    return !!this.card && this.card.skill === skill;
  }

  /**
   * Crit-rate bonus from the card (sums all inc_crit_rate mods).
   * Applies ONLY when casting the card's own skill.
   */
  /**
   * Sum the ROLLED values of every mod with the given id on this
   * enemy's card. Falls back to 'fallback * count' for legacy cards
   * without stored values (approximates tier-1).
   */
  private sumModValues(modId: string, fallback: number): number {
    const c = this.card!;
    let total = 0;
    let count = 0;
    for (let i = 0; i < c.modIds.length; i++) {
      if (c.modIds[i] !== modId) continue;
      count++;
      const v = c.modValues[i];
      total += typeof v === "number" && v > 0 ? v : fallback;
    }
    if (count === 0) return 0;
    return total > 0 ? total : fallback * count;
  }

  cardCritRateBonus(skill: SkillId): number {
    if (!this.hasCardFor(skill)) return 0;
    return this.sumModValues("inc_crit_rate", 0.03);
  }

  /** Crit-damage bonus from the card (inc_crit_damage). */
  cardCritDamageBonus(skill: SkillId): number {
    if (!this.hasCardFor(skill)) return 0;
    return this.sumModValues("inc_crit_damage", 0.3);
  }

  /** Skill-damage multiplier (inc_atk_damage). 1 without a card for the skill. */
  cardDamageBonus(skill: SkillId): number {
    if (!this.hasCardFor(skill)) return 1;
    return 1 + this.sumModValues("inc_atk_damage", 0.03);
  }

  /**
   * Radius multiplier (inc_aoe rolled values * unique wide_sweep 2x).
   * Mirrors Player.slotRadiusMult so enemy cast radii scale the same way.
   */
  cardRadiusMult(skill: SkillId): number {
    if (!this.hasCardFor(skill)) return 1;
    let mult = 1 + this.sumModValues("inc_aoe", 0);
    if (this.card!.modIds.includes("wide_sweep")) mult *= 2.0;
    return mult;
  }

  /** Additive defence bonus from this enemy's card (sums inc_defence). */
  cardDefenceBonus(skill: SkillId): number {
    if (!this.hasCardFor(skill)) return 0;
    return this.sumModValues("inc_defence", 0);
  }

  /** Damage multiplier from the unique wide_sweep (0.5 when present). */
  cardUniqueDamageMult(skill: SkillId): number {
    if (!this.hasCardFor(skill)) return 1;
    return this.card!.modIds.includes("wide_sweep") ? 0.5 : 1;
  }

  /** More health and shield, for larger parties. Call right after init(). */
  toughen(mult: number): void {
    this.maxHealth = Math.round(this.maxHealth * mult);
    this.currentHealth = this.maxHealth;
    this.maxShield = Math.round(this.maxShield * mult);
    this.shield = this.maxShield;
  }

  /**
   * Turn this enemy into the map's ELITE variant. Call AFTER init() -
   * init() must already be given the boosted level (highest player level
   * + ELITE.LEVEL_BONUS) so level scaling applies; this then layers the
   * unique elite buffs on top:
   *   - +20% HP and shield
   *   - double XP vs the underlying enemy type
   *   - bigger combat hitbox (client also renders a bigger sprite)
   *
   * NOTE: collisionRadius (tile collision) is intentionally NOT grown so
   * the elite can still navigate 1-tile corridors.
   */
  makeElite(
    hpBonus: number = 0.2,
    xpMultiplier: number = 2.0,
    sizeMultiplier: number = 1.6,
  ): void {
    this.isElite = true;
    this.learnEliteSkills();
    this.title = `Elite ${this.title}`;
    const hpMult = 1 + hpBonus;
    this.maxHealth = Math.round(this.maxHealth * hpMult);
    this.currentHealth = this.maxHealth;
    this.maxShield = Math.round(this.maxShield * hpMult);
    this.shield = this.maxShield;
    this.xpReward = Math.round(this.xpReward * xpMultiplier);
    this.hitboxW = Math.round(this.hitboxW * sizeMultiplier);
    this.hitboxH = Math.round(this.hitboxH * sizeMultiplier);
  }

  /** Add the skills only elites of this type have, at an even share of its level. */
  learnEliteSkills(): void {
    for (const skill of ENEMY_STATS[this.typeId as EnemyTypeId].eliteSkills ?? []) {
      if (this.skillPool.includes(skill)) continue;
      this.skillPool.push(skill);
      // One share for each skill and one for the shield
      const share = Math.floor(this.level / (this.skillPool.length + 1));
      this.skillLevels.set(skill, Math.max(1, Math.min(MAX_SKILL_LEVEL, share)));
      this.skillCooldownsRemaining.set(skill, 0);
    }
    this.servo = this.skillPool.includes("servo");
  }

  /**
   * Unlock the first `1 + floor(level / 5)` entries of `potentialSkills` into
   * `skillPool`, then randomly distribute the enemy's level as per-skill
   * levels across those unlocked skills (each capped at MAX_SKILL_LEVEL).
   *
   * Distribution (no per-level loop — at most ~3 skills): for every skill
   * except the last, pick a random amount in [1, remaining - skillsLeftAfter]
   * so each later skill still gets at least 1; the last skill receives all
   * remaining points. Each pick is clamped to MAX_SKILL_LEVEL.
   */
  private buildSkillPool(potential: SkillId[], level: number, start = 1): void {
    // How many skills are unlocked: 1 at lvl 1-4, 2 at 5-9, 3 at 10-14, ...
    const unlockedCount = Math.min(potential.length, start + Math.floor(level / 5));

    this.skillPool = potential.slice(0, unlockedCount);
    this.skillLevels = new Map();
    this.skillCooldownsRemaining = new Map();
    if (unlockedCount === 0) return;

    // Total recipients = unlocked skills + 1 shield slot.
    const totalSlots = unlockedCount + 1;

    let remaining = level;
    // Distribute across unlocked skills first; shield gets the remainder last.
    for (let i = 0; i < unlockedCount; i++) {
      const skill = this.skillPool[i];
      const slotsAfterThis = totalSlots - 1 - i;
      let lvl: number;
      if (slotsAfterThis === 0) {
        lvl = Math.min(MAX_SKILL_LEVEL, remaining);
      } else {
        const minForOthers = slotsAfterThis; // 1 each for remaining slots
        const maxAllowed = Math.min(MAX_SKILL_LEVEL, remaining - minForOthers);
        const lo = Math.max(1, Math.min(maxAllowed, 1));
        const hi = Math.max(lo, maxAllowed);
        lvl = lo + Math.floor(Math.random() * (hi - lo + 1));
      }
      this.skillLevels.set(skill, lvl);
      remaining -= lvl;
      this.skillCooldownsRemaining.set(skill, 0);
    }
    // Shield slot: takes whatever remains (clamped to MAX_SKILL_LEVEL, min 1).
    this.shieldLevel = Math.max(1, Math.min(MAX_SKILL_LEVEL, remaining));
  }

  // ============================================================
  // DERIVED-STAT RECOMPUTE
  // ============================================================

  /**
   * Recompute effective stats from base + multipliers. Call whenever a base
   * stat or multiplier changes. moveSpeed is synced; attack currently has no
   * multiplier but the hook is here for symmetry with the player.
   */
  recalcDerivedStats(): void {
    let speed = this.speedMultiplier;
    if (Date.now() < this.shockUntil) speed *= 0.5;
    this.moveSpeed = this.baseMoveSpeed * speed;
  }

  // ============================================================
  // HEALTH / SHIELD
  // ============================================================

  /**
   * Apply damage to the enemy. Shield absorbs first, then health.
   * Respects incomingDamageMultiplier. Returns actual damage applied
   * (shield + health).
   */
  takeDamage(
    rawDamage: number,
    sourceSkillId?: SkillId,
    attackerId?: string,
    isCrit: boolean = false,
  ): number {
    if (Date.now() < this.invincibleUntil) return 0;
    // Defence reduces incoming damage. Crits bypass only 50% of defence.
    // Shock reduces defence by 20% (can go negative = bonus damage).
    // Card bonus (inc_defence) adds on top, capped at 0.95.
    const isShocked = Date.now() < this.shockUntil;
    const shockMod = isShocked ? -0.2 : 0.0;
    const baseDefence = Math.min(0.95, this.defence + this.cardDefenceBonus(sourceSkillId!));
    const effectiveDefence =
      (isCrit ? baseDefence * 0.5 : baseDefence) + shockMod;
    const mitigated = rawDamage * (1.0 - effectiveDefence);
    let dmg = mitigated * this.incomingDamageMultiplier;
    let shieldAbsorbed = 0;
    // Shield absorbs first
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      shieldAbsorbed = absorbed;
      this.shield -= absorbed;
      dmg -= absorbed;
      // ANY shield damage re-arms the recovery delay.
      if (absorbed > 0 && this.maxShield > 0) {
        this.shieldRechargeAt = Date.now() + 30000;
      }
      if (this.shield <= 0) {
        this.shield = 0;
      }
    }
    this.currentHealth = Math.max(this.healthFloor, this.currentHealth - dmg);

    // Track damage contribution for XP rewards.
    if (attackerId) {
      this.damageTrackers.set(
        attackerId,
        (this.damageTrackers.get(attackerId) ?? 0) + dmg,
      );
    }

    // Hit feedback: white flash + brief hit-stun pause.
    // Duration scales with skill power (e.g. slam > claw > bolter).
    const fbMs = Math.max(
      150,
      sourceSkillId ? getSkillHitFeedback(sourceSkillId) : 150,
    );
    const now = Date.now();
    this.hitFlashUntil = Math.max(this.hitFlashUntil, now + fbMs);
    // Hit-stun removed — only flash, no movement freeze.

    // Record last hit for client-side damage numbers.
    const totalDmg = mitigated * this.incomingDamageMultiplier;
    this.lastHitDamage = Math.round(totalDmg);
    this.lastHitCrit = isCrit;
    this.lastHitShielded = shieldAbsorbed > 0 && totalDmg - shieldAbsorbed <= 0;
    (this as any).lastShieldDamage = shieldAbsorbed;
    (this as any).lastHpDamage = totalDmg - shieldAbsorbed;
    this.hitSeq += 1;
    return totalDmg;
  }

  /** Heal the enemy (clamped to maxHealth). Returns amount healed. */
  heal(amount: number): number {
    const before = this.currentHealth;
    this.currentHealth = Math.min(this.maxHealth, before + amount);
    return this.currentHealth - before;
  }

  get isDead(): boolean {
    return this.currentHealth <= 0;
  }

  // ============================================================
  // SKILL COOLDOWNS
  // ============================================================

  /**
   * Advance bleed DoT: apply bleedTickDamage every 0.5s while active.
   * Returns true if the enemy died from bleed this tick.
   */
  tickBleed(dt: number): boolean {
    if (this.bleedUntil <= 0) {
      this.bleedTickAccum = 0;
      return false;
    }
    const now = Date.now();
    if (now >= this.bleedUntil) {
      this.bleedUntil = 0;
      this.bleedDps = 0;
      this.bleedTickDamage = 0;
      this.bleedTickAccum = 0;
      return false;
    }
    // Tick bleed damage twice per second (every 0.5s).
    // BLEED BYPASSES SHIELD â€” damages HP directly.
    this.bleedTickAccum += dt;
    if (this.bleedTickAccum >= 0.5) {
      this.bleedTickAccum -= 0.5;
      this.currentHealth = Math.max(
        this.healthFloor,
        this.currentHealth - this.bleedTickDamage,
      );
      // Track damage for XP attribution
      if (this.bleedAttackerId) {
        this.damageTrackers.set(
          this.bleedAttackerId,
          (this.damageTrackers.get(this.bleedAttackerId) ?? 0) +
            this.bleedTickDamage,
        );
      }
      this.lastHitCrit = this.bleedIsCrit;
      this.lastHitDamage = this.bleedTickDamage;
      this.hitSeq += 1;
      this.hitFlashUntil = Math.max(this.hitFlashUntil, Date.now() + 100);
      this.lastHitShielded = false;
      return this.isDead;
    }
    return false;
  }

  /** Inflict bleed: set tick damage + crit status + until timestamp. */
  applyBleed(
    tickDamage: number,
    durationSec: number,
    attackerId?: string,
    isCritBleed?: boolean,
  ): void {
    this.bleedTickDamage = tickDamage;
    this.bleedDps = tickDamage * 2; // backwards compat (dps = tickDamage * 2 ticks/sec)
    this.bleedIsCrit = isCritBleed ?? false;
    this.bleedUntil = Date.now() + durationSec * 1000;
    this.bleedTickAccum = 0;
    if (attackerId) this.bleedAttackerId = attackerId;
  }

  /**
   * Advance shield recovery by `dt` seconds. A broken shield (0) recharges
   * after a 30s delay, refilling 20% of maxShield per second until full.
   */
  tickShield(dt: number): void {
    if (this.maxShield <= 0) return;
    if (this.shield >= this.maxShield) {
      this.shield = this.maxShield;
      return;
    }
    if (Date.now() < this.shieldRechargeAt) return;
    const recharge = this.maxShield * 0.2 * dt;
    this.shield = Math.min(this.maxShield, this.shield + recharge);
  }

  /** Advance all skill cooldowns by `dt` seconds (clamped at 0). */
  tickCooldowns(dt: number): void {
    for (const [skill, cd] of this.skillCooldownsRemaining) {
      this.skillCooldownsRemaining.set(skill, Math.max(0, cd - dt));
    }
  }

  /** True if the given skill is off cooldown. */
  isSkillReady(skill: SkillId): boolean {
    return (this.skillCooldownsRemaining.get(skill) ?? 0) <= 0;
  }

  /** Put a skill on cooldown based on its configured cooldown duration. */
  startCooldown(skill: SkillId): void {
    const cfg = ENEMY_STATS[this.typeId];
    const cd = cfg.skillCooldown[skill] ?? 0;
    this.skillCooldownsRemaining.set(skill, cd);
  }
}
