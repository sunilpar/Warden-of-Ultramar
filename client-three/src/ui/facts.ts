import { PLAYER_STATS } from "@server/config/playerStats";
import * as S from "@server/config/skillDefs";
import { BASH, bashCanCharge, SERVO, SWORD, swordHasWave } from "@server/config/weaponSkills";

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
  const sec = (v: number) => `${+v.toFixed(2)} s`;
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
      return [["Damage", n(S.pulseDamage(level, "player", attack))], ["Cooldown", sec(S.pulseCooldown(level))], crit, ["Radius", n(S.pulseRadius(level))], ...(S.pulseShockChance(level) ? [["Shock chance", pct(S.pulseShockChance(level))] as [string, string]] : [])];
    case "shock":
      return [["Damage", n(S.shockDamage(level))], ["Cooldown", sec(def.cooldown)], crit, ["Range", n(S.shockRange(level))], ["Targets", n(S.shockTargets(level))], ["Chains", n(S.shockChains(level))]];
    case "sword":
      return [["Damage", hit()], ["Cooldown", sec(SWORD.cooldown)], crit, ["Reach", n(SWORD.range(level))], ...(swordHasWave(level) ? [["Flying arc", `${pct(SWORD.WAVE_START)} to ${pct(SWORD.WAVE_END)} damage`], ["Arc flies", n(SWORD.waveRange(level))]] as [string, string][] : [])];
    case "bash":
      return [["Damage", hit()], ["Cooldown", sec(BASH.cooldown)], crit, ["Reach", n(BASH.range(level))], ["Turned shots", `${pct(BASH.reflect(level))} damage`], ...(bashCanCharge(level) ? [["Hold to run", n(BASH.chargeRange(level))] as [string, string]] : [])];
    case "servo":
      return [["Damage", n(S.computeSkillDamage("servo", attack, level, 1) * SERVO.count(level))], ["Cooldown", sec(SERVO.cooldown)], crit, ["Servo-skulls", n(SERVO.count(level))], ["Range", n(SERVO.range(level))]];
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

/** Skills whose damage and size the server really changes by a card's bonuses. The rest ignore them. */
const DAMAGE_MOD = new Set(["bolter", "claw", "slam", "pulse", "vortex", "sword", "bash", "servo"]);
const AREA_MOD = new Set(["slam", "pulse", "vortex", "heal"]);

type Card = { skill: string; level: number; modIds?: Iterable<string>; modValues?: Iterable<number> };
/** What a number means. "x": compared as a share of the old one. "%": in percent points. "n": counted. "yes": has it or not. */
const STATS = {
  damage: ["x", "damage"], heal: ["%", "health healed"], crit: ["%", "crit chance"], critDamage: ["%", "crit damage"],
  cooldown: ["x", "cooldown", true], kills: ["n", "kill{s} to recharge", true],
  chains: ["n", "chain{s}"], targets: ["n", "target{s}"], range: ["x", "range"], area: ["x", "area"], distance: ["x", "distance"],
  blast: ["x", "blast damage"], blasts: ["yes", "explodes"], bleed: ["yes", "causes bleeding"], shocks: ["%", "shock chance"], walls: ["yes", "goes through walls"], wide: ["yes", "heals an area"],
  servos: ["n", "servo-skull{s}"], arc: ["x", "flying arc range"], flies: ["yes", "throws a flying arc"], reflect: ["%", "damage of turned shots"], run: ["x", "running distance"], runs: ["yes", "runs while held"],
  shield: ["n", "shield"], recovery: ["x", "recovery time", true], defence: ["%", "defence"],
} as const satisfies Record<string, readonly ["x" | "%" | "n" | "yes", string, true?]>;
type Stats = Partial<Record<keyof typeof STATS, number>>;

/** What this card does in a slot, its own bonuses included, as the server works it out. */
function stats(card: Card, me: Me | null): Stats {
  const { skill, level } = card;
  const ids = [...(card.modIds ?? [])];
  const values = [...(card.modValues ?? [])];
  const mod = (id: string, fallback: number) => ids.reduce((sum, m, i) => (m === id ? sum + (values[i] > 0 ? values[i] : fallback) : sum), 0);
  const wide = ids.includes("wide_sweep") && AREA_MOD.has(skill);
  const more = DAMAGE_MOD.has(skill) ? (1 + mod("inc_atk_damage", 0.03)) * (wide ? 0.5 : 1) : 1;
  const area = AREA_MOD.has(skill) ? (1 + mod("inc_aoe", 0)) * (wide ? 2 : 1) : 1;
  const wait = (s: number) => s * (1 - Math.min(0.6, mod("inc_cooldown", 0)));
  const out: Stats = { defence: mod("inc_defence", 0) };
  if (skill === "shield") {
    const c = PLAYER_STATS.SHIELD_CARD;
    return { ...out, shield: mod("inc_shield_amount", 60), recovery: Math.max(c.MIN_RECOVERY_DELAY, c.BASE_RECOVERY_DELAY - c.RECOVERY_DELAY_REDUCTION_PER_LEVEL * (level - 1)) };
  }
  const def = S.SKILL_DEFS[skill];
  if (!def) return out;
  const hit = () => S.computeSkillDamage(skill as S.SkillId, me?.attack ?? 100, level, 1) * more;
  const crits = { crit: S.skillCritRate(skill as S.SkillId, level, me?.critRate ?? 0.1) + mod("inc_crit_rate", 0.03), critDamage: mod("inc_crit_damage", 0.3) };
  const yes = (v: unknown) => (v ? 1 : 0);
  switch (skill) {
    case "bolter": return { ...out, ...crits, damage: hit(), cooldown: wait(def.cooldown), chains: S.BOLTER_DEF.chainCount(level) };
    case "claw": return { ...out, ...crits, damage: hit(), cooldown: wait(def.cooldown), range: S.getClawRange(level), bleed: yes(S.clawInflictsBleed(level)) };
    case "slam": return { ...out, ...crits, damage: hit(), cooldown: wait(def.cooldown), range: S.SLAM_DEF.range(level), area: S.getSlamHalfWidth(level) * area, walls: yes(S.slamBypassesWalls(level)) };
    case "pulse": return { ...out, ...crits, damage: S.pulseDamage(level, "player", me?.attack) * more, cooldown: wait(S.pulseCooldown(level)), area: S.pulseRadius(level) * area, shocks: S.pulseShockChance(level) };
    case "shock": return { ...out, ...crits, damage: S.shockDamage(level), cooldown: wait(def.cooldown), range: S.shockRange(level), targets: S.shockTargets(level), chains: S.shockChains(level) };
    case "sword": return { ...out, ...crits, damage: hit(), cooldown: wait(SWORD.cooldown), range: SWORD.range(level), flies: yes(swordHasWave(level)), arc: swordHasWave(level) ? SWORD.waveRange(level) : 0 };
    case "bash": return { ...out, ...crits, damage: hit(), cooldown: wait(BASH.cooldown), range: BASH.range(level), reflect: BASH.reflect(level), runs: yes(bashCanCharge(level)), run: bashCanCharge(level) ? BASH.chargeRange(level) : 0 };
    case "servo": return { ...out, ...crits, damage: hit() * SERVO.count(level), cooldown: wait(SERVO.cooldown), range: SERVO.range(level), servos: SERVO.count(level) };
    case "dash": {
      const ice = S.dashHasIceBlast(level);
      return { ...out, ...(ice ? crits : {}), distance: S.dashRange(level), cooldown: wait(S.dashCooldown(level)), blasts: yes(ice), blast: ice ? S.dashIceBlastDamage(level) : 0 };
    }
    case "vortex": {
      const boom = S.vortexHasExplosion(level);
      return { ...out, ...(boom ? crits : {}), cooldown: wait(def.cooldown), area: S.vortexRadius(level) * area, blasts: yes(boom), blast: boom ? S.vortexExplosionDamage(level) * more : 0 };
    }
    case "heal": {
      const timed = S.healCooldown(level);
      return { ...out, heal: S.healPercent(level), wide: yes(S.healRadius(level)), area: S.healRadius(level) * area, ...(timed ? { cooldown: wait(timed) } : { kills: S.healKillsToRecharge(level) }) };
    }
  }
  return out;
}

/** What gets better and what gets worse with `card` in place of `old`: "+19% damage". Without `old`: what its bonuses add. */
export function compareCards(card: Card, old: Card | null, me: Me | null): { gains: string[]; losses: string[]; /** -1 worse to 1 better, by how much changes. */ worth: number } {
  const [a, b] = [stats(card, me), stats(old ?? { skill: card.skill, level: card.level }, me)];
  const out = { gains: [] as string[], losses: [] as string[], worth: 0 };
  const sum = { up: 0, down: 0 };
  const add = (good: boolean, text: string, weight: number) => { (good ? out.gains : out.losses).push(text); sum[good ? "up" : "down"] += weight; };
  for (const key of Object.keys(STATS) as (keyof typeof STATS)[]) {
    const [kind, label, less] = STATS[key] as readonly [string, string, true?];
    const [now, was] = [a[key], b[key]];
    if (kind === "yes") {
      if (!!now !== !!was) add(!!now, now ? label[0].toUpperCase() + label.slice(1) : `no longer ${label}`, 15);
      continue;
    }
    if (now === undefined || was === undefined || (kind === "x" && !(now && was))) continue; // not the same thing: nothing to compare
    const diff = Math.round(kind === "n" ? now - was : kind === "%" ? (now - was) * 100 : (now / was - 1) * 100);
    if (!diff) continue;
    const text = `${diff > 0 ? "+" : "−"}${Math.abs(diff)}${kind === "n" ? "" : "%"} ${label.replace("{s}", Math.abs(diff) === 1 ? "" : "s")}`;
    add(diff > 0 === !less, text, Math.abs(diff) * (kind === "n" && key !== "shield" ? 15 : 1));
  }
  out.worth = (sum.up - sum.down) / (sum.up + sum.down || 1);
  return out;
}
