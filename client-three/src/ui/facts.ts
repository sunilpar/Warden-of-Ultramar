import { PLAYER_STATS } from "@server/config/playerStats";
import * as S from "@server/config/skillDefs";

type Me = { attack: number; critRate: number; maxHealth: number; maxShield: number };

/** Numbers for the tooltip, read from the server's own tables so they are never out of date. */
export function skillFacts(skill: string, level: number, me: Me | null): [label: string, value: string][] {
  if (skill === "shield") {
    const c = PLAYER_STATS.SHIELD_CARD;
    const wait = Math.max(c.MIN_RECOVERY_DELAY, c.BASE_RECOVERY_DELAY - c.RECOVERY_DELAY_REDUCTION_PER_LEVEL * (level - 1));
    return [["Shield", String(Math.round(me?.maxShield ?? PLAYER_STATS.SHIELD_STAT.BASE_AMOUNT))], ["Recovers after", `${wait} s`], ["Refill", `${c.RECHARGE_RATE * 100}% per second`]];
  }
  const def = S.SKILL_DEFS[skill];
  if (!def) return [];
  const sec = (v: number) => `${+v.toFixed(1)} s`;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const n = (v: number) => String(Math.round(v));
  const attack = me?.attack ?? 100;
  const hit = () => n(S.computeSkillDamage(skill as S.SkillId, attack, level, 1));
  const crit: [string, string] = ["Crit chance", pct(S.skillCritRate(skill as S.SkillId, level, me?.critRate ?? 0.1))];
  switch (skill) {
    case "bolter":
      return [["Damage", hit()], ["Cooldown", sec(def.cooldown)], crit, ["Range", n(S.BOLTER_DEF.maxRange)], ["Chains to", `${S.BOLTER_DEF.chainCount(level)} more`]];
    case "claw":
      return [["Damage", hit()], ["Cooldown", sec(def.cooldown)], crit, ["Reach", n(S.getClawRange(level))], ...(S.clawInflictsBleed(level) ? [["Bleed", sec(S.getClawBleedDuration(level))] as [string, string]] : [])];
    case "slam":
      return [["Damage", hit()], ["Cooldown", sec(def.cooldown)], crit, ["Range", n(S.SLAM_DEF.range(level))], ["Width", n(S.getSlamHalfWidth(level) * 2)], ...(S.slamBypassesWalls(level) ? [["Walls", "Passes through"] as [string, string]] : [])];
    case "pulse":
      return [["Damage", n(S.pulseDamage(level))], ["Cooldown", sec(S.pulseCooldown(level))], crit, ["Radius", n(S.pulseRadius(level))], ...(S.pulseShockChance(level) ? [["Shock chance", pct(S.pulseShockChance(level))] as [string, string]] : [])];
    case "shock":
      return [["Damage", n(S.shockDamage(level))], ["Cooldown", sec(def.cooldown)], crit, ["Range", n(S.shockRange(level))], ["Targets", n(S.shockTargets(level))], ["Chains", n(S.shockChains(level))]];
    case "dash":
      return [["Distance", n(S.dashRange(level))], ["Cooldown", sec(S.dashCooldown(level))], ...(S.dashHasIceBlast(level) ? [["Ice blast", n(S.dashIceBlastDamage(level))], ["Blast radius", n(S.dashIceBlastRadius(level))]] as [string, string][] : [])];
    case "vortex":
      return [["Pull radius", n(S.vortexRadius(level))], ["Cooldown", sec(def.cooldown)], ["Pull time", sec(S.VORTEX_DEF.pullDuration)], ...(S.vortexHasExplosion(level) ? [["Explosion", n(S.vortexExplosionDamage(level))], ["Blast radius", n(S.vortexExplosionRadius(level))]] as [string, string][] : [])];
    case "heal":
      return [["Heals", `${n(S.healAmount(level, me?.maxHealth ?? 1000))} (${pct(S.healPercent(level))})`],
        S.healCooldown(level) ? ["Cooldown", sec(S.healCooldown(level))] : ["Recharge", `${S.healKillsToRecharge(level)} kills`],
        ...(S.healRadius(level) ? [["Radius", n(S.healRadius(level))] as [string, string]] : [])];
  }
  return [];
}
