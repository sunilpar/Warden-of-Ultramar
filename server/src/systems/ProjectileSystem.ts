/**
 * Projectile System
 * =================
 * Advances all projectiles each tick and resolves collisions.
 *
 * BOLTER behaviour (implemented):
 *   - castBolter() spawns a bullet; shared by players and enemies.
 *   - Player bullets (faction "player") hit ENEMIES ONLY.
 *   - Enemy bullets  (faction "enemy")  hit PLAYERS + OTHER ENEMIES.
 *   - On hit: apply damage. If chainRemaining > 0, halve damage and let the
 *     bullet continue (same direction) to seek the next target.
 *   - Bullets despawn on: wall hit, max range, or no chain left after a hit.
 *
 * DAMAGE
 *   Computed at cast time from the caster's attack, the skill level, and the
 *   caster's damageMultiplier (so a +200% damage buff on the player applies).
 *   Chain hits halve the carried damage each bounce.
 */
import { RoomState } from "../schema/RoomState";
import { Projectile, type ProjectileFaction } from "../schema/Projectile";
import {
  BOLTER_DEF,
  SKILL_DEFS,
  computeSkillDamage,
  applyCrit,
  bolterColorTier,
  chainDamageMultiplier,
  type SkillId,
} from "../config/skillDefs";
import { SWORD } from "../config/weaponSkills";
import type { CollisionResolver } from "./EnemySystem";
import type { Caster } from "./SwordSystem";

export class ProjectileSystem {
  /** Counter for unique projectile ids. */
  private nextId = 1;

  constructor(
    private state: RoomState,
    private mapSystem: CollisionResolver,
  ) {}

  update(dt: number): void {
    const toRemove: string[] = [];

    this.state.projectiles.forEach((proj, id) => {
      // Move
      const stepX = proj.vx * dt;
      const stepY = proj.vy * dt;
      proj.x += stepX;
      proj.y += stepY;
      proj.remainingRange -= Math.hypot(stepX, stepY);

      // Out of range -> despawn
      if (proj.remainingRange <= 0) {
        toRemove.push(id);
        return;
      }

      // Wall collision -> despawn (no pierce through walls)
      if (this.hitsWall(proj)) {
        toRemove.push(id);
        return;
      }

      // Target collision (faction-aware)
      const hitId = this.checkTargetHit(proj);
      if (hitId !== null) {
        // Apply damage already computed on the projectile; for chains the
        // damage was halved when the chain continued.
        this.applyDamage(proj, hitId);
        proj.hitSet.add(hitId);
        if (proj.half > 0) return; // a flying arc cuts through

        if (proj.chainRemaining > 0) {
          // Chain: halve carried damage, keep going.
          proj.chainRemaining -= 1;
          proj.damage *= chainDamageMultiplier(1);
        } else {
          toRemove.push(id);
        }
      }
    });

    for (const id of toRemove) this.state.projectiles.delete(id);
  }

  // ============================================================
  // CASTING
  // ============================================================

  /**
   * Cast the bolter skill. Shared by players and enemies.
   * `ownerId` is the caster's id (never hit self). `faction` decides who can
   * be hit. `attack` + `damageMultiplier` come from the caster's stats.
   * `angle` is the aim direction in radians.
   *
   * Returns true if a projectile was spawned, false otherwise (e.g. bad aim).
   */
  castBolter(
    ownerId: string,
    faction: ProjectileFaction,
    x: number,
    y: number,
    angle: number,
    attack: number,
    skillLevel: number,
    damageMultiplier: number,
    critRate: number = 0,
    critDamage: number = 1.5,
  ): boolean {
    const def = BOLTER_DEF;
    const speed =
      typeof def.projectileSpeed === "function"
        ? def.projectileSpeed(skillLevel)
        : def.projectileSpeed;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    if (Math.hypot(vx, vy) < 0.0001) return false;

    const proj = new Projectile();
    proj.skillId = "bolter";
    proj.x = x;
    proj.y = y;
    proj.vx = vx;
    proj.vy = vy;
    proj.level = skillLevel;
    proj.colorTier = bolterColorTier(skillLevel);
    proj.faction = faction;
    proj.ownerId = ownerId;
    proj.radius = def.projectileRadius;
    proj.remainingRange = def.maxRange;
    proj.chainRemaining = def.chainCount(skillLevel);
    proj.critRate = critRate;
    proj.critDamage = critDamage;
    proj.damage = computeSkillDamage(
      "bolter",
      attack,
      skillLevel,
      damageMultiplier,
      faction,
    );
    proj.hitSet = new Set([ownerId]); // never hit caster

    const id = `proj_${this.nextId++}_${Date.now()}`;
    this.state.projectiles.set(id, proj);
    return true;
  }

  /** The arc that leaves a sword. It passes through bodies, hits each once, and fades on its way. */
  castWave(by: Caster, angle: number, level: number, cut: number, spared: Set<string>): void {
    const p = new Projectile();
    Object.assign(p, {
      skillId: "sword", level, faction: by.faction, ownerId: by.id,
      x: by.x + Math.cos(angle) * 30, y: by.y + Math.sin(angle) * 30,
      vx: Math.cos(angle) * SWORD.WAVE_SPEED, vy: Math.sin(angle) * SWORD.WAVE_SPEED,
      half: SWORD.waveHalf(level), radius: 8, remainingRange: SWORD.waveRange(level), fullRange: SWORD.waveRange(level),
      damage: cut * SWORD.WAVE_START, critRate: by.critRate, critDamage: by.critDamage, hitSet: new Set([by.id, ...spared]),
    });
    this.state.projectiles.set(`wave_${this.nextId++}_${Date.now()}`, p);
  }

  /** Helper: skill cooldown for a given skill id. */
  skillCooldown(skill: SkillId): number {
    const def = (SKILL_DEFS as Record<string, { cooldown: number }>)[skill];
    return def ? def.cooldown : 0;
  }

  // ============================================================
  // COLLISION HELPERS
  // ============================================================

  /** True if the projectile center is inside a solid tile. */
  private hitsWall(proj: Projectile): boolean {
    // Sample the tile at the projectile center against the collision grid.
    const res = this.mapSystem.resolveSight(
      proj.x,
      proj.y,
      proj.radius,
    );
    // If resolution pushed the projectile, it was overlapping a wall.
    return Math.hypot(res.x - proj.x, res.y - proj.y) > 0.01;
  }

  /**
   * Find the first target the projectile overlaps, respecting faction rules.
   * Returns the target's id (player sessionId or enemy key) or null.
   */
  private checkTargetHit(proj: Projectile): string | null {
    const r = proj.radius;
    if (proj.half > 0) return this.checkWaveHit(proj);

    if (proj.faction === "player") {
      // Player bullets hit ENEMIES only
      let hit: string | null = null;
      this.state.enemies.forEach((enemy, id) => {
        if (hit !== null) return;
        if (proj.hitSet.has(id)) return;
        if (enemy.isDead) return;
        if (
          this.rectOverlap(
            proj.x,
            proj.y,
            r,
            r,
            enemy.x,
            enemy.y,
            enemy.hitboxW,
            enemy.hitboxH,
          )
        ) {
          hit = id;
        }
      });
      return hit;
    }

    // Enemy bullets hit PLAYERS + OTHER ENEMIES (never caster)
    let hit: string | null = null;
    this.state.players.forEach((player, id) => {
      if (hit !== null) return;
      if (proj.hitSet.has(id)) return;
      if (!player.isTarget) return;
      if (
        this.rectOverlap(
          proj.x,
          proj.y,
          r,
          r,
          player.x,
          player.y,
          player.hitboxW,
          player.hitboxH,
        )
      ) {
        hit = id;
      }
    });
    if (hit !== null) return hit;

    this.state.enemies.forEach((enemy, id) => {
      if (hit !== null) return;
      if (proj.hitSet.has(id)) return;
      if (enemy.isDead) return;
      if (
        this.rectOverlap(
          proj.x,
          proj.y,
          r,
          r,
          enemy.x,
          enemy.y,
          enemy.hitboxW,
          enemy.hitboxH,
        )
      ) {
        hit = id;
      }
    });
    return hit;
  }

  /** Wide across its flight, thin along it. */
  private checkWaveHit(proj: Projectile): string | null {
    const a = Math.atan2(proj.vy, proj.vx);
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    const meets = (t: { x: number; y: number; hitboxW: number; hitboxH: number }) => {
      const [dx, dy] = [t.x - proj.x, t.y - proj.y];
      const size = Math.max(t.hitboxW, t.hitboxH);
      return Math.abs(dx * cx + dy * cy) <= 12 + size && Math.abs(dy * cx - dx * cy) <= proj.half + size * 0.6;
    };
    if (proj.faction === "enemy") for (const [id, p] of this.state.players) if (p.isTarget && !proj.hitSet.has(id) && meets(p)) return id;
    for (const [id, e] of this.state.enemies) if (!e.isDead && !proj.hitSet.has(id) && meets(e)) return id;
    return null;
  }

  /** Apply the projectile's damage to a target id (player or enemy). */
  private applyDamage(proj: Projectile, targetId: string): void {
    const fade = proj.half > 0 ? (SWORD.WAVE_END + (SWORD.WAVE_START - SWORD.WAVE_END) * (proj.remainingRange / proj.fullRange)) / SWORD.WAVE_START : 1;
    const skill = proj.half > 0 ? "sword" : "bolter";
    const { damage, isCrit } = applyCrit(
      proj.damage * fade,
      proj.critRate,
      proj.critDamage,
    );
    const player = this.state.players.get(targetId);
    if (player) {
      player.takeDamage(damage, skill, undefined, isCrit);
      return;
    }
    const enemy = this.state.enemies.get(targetId);
    if (enemy) {
      enemy.takeDamage(damage, skill, proj.ownerId, isCrit);
    }
  }

  /**
   * AABB overlap test between two rectangles.
   * (ax,ay) center with half (aw,ah); (bx,by) center with half (bw,bh).
   */
  private rectOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number,
  ): boolean {
    return Math.abs(ax - bx) <= aw + bw && Math.abs(ay - by) <= ah + bh;
  }
}
