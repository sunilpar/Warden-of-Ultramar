import { applyCrit, computeSkillDamage } from "../config/skillDefs";
import { SWORD, inCone, swordHasWave } from "../config/weaponSkills";
import type { RoomState } from "../schema/RoomState";
import { showCast } from "./CastBoard";
import type { ProjectileSystem } from "./ProjectileSystem";

/** Who casts, and with what: the same for players and enemies. */
export interface Caster {
  id: string;
  faction: "player" | "enemy";
  x: number;
  y: number;
  attack: number;
  /** All damage bonuses multiplied. */
  power: number;
  critRate: number;
  critDamage: number;
}

/** Sword slash: everyone in the cone is cut at once. Later the arc leaves the blade. */
export class SwordSystem {
  constructor(private state: RoomState, private projectiles: ProjectileSystem) {}

  cast(by: Caster, angle: number, level: number): void {
    const damage = computeSkillDamage("sword", by.attack, level, by.power, by.faction);
    const hit = (t: { x: number; y: number; hitboxW: number; hitboxH: number }) =>
      inCone(by.x, by.y, angle, SWORD.halfAngle(level), SWORD.range(level), t.x, t.y, Math.max(t.hitboxW, t.hitboxH));
    const cut = new Set<string>();
    this.state.enemies.forEach((e, id) => {
      if (id === by.id || e.isDead || !hit(e)) return;
      const c = applyCrit(damage, by.critRate, by.critDamage);
      e.takeDamage(c.damage, "sword", by.id, c.isCrit);
      cut.add(id);
    });
    if (by.faction === "enemy") this.state.players.forEach((p, id) => {
      if (!p.isTarget || !hit(p)) return;
      const c = applyCrit(damage, by.critRate, by.critDamage);
      p.takeDamage(c.damage, "sword", undefined, c.isCrit);
      cut.add(id);
    });
    showCast(this.state, "sword", by.x, by.y, angle, level, by.faction, SWORD.range(level));
    // Who was cut is not hit again by the same swing
    if (swordHasWave(level)) this.projectiles.castWave(by, angle, level, damage, cut);
  }
}
