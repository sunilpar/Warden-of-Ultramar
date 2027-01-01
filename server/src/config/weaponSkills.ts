/**
 * Numbers for the sword slash, the shield bash and the servo laser. Shared by players and enemies.
 * No imports: skillDefs.ts registers these, and the Three.js client reads them to draw the real reach.
 * Damage is attack x (1 + attackFactor) x level growth x SKILL_POWER, as for every skill.
 */
const level = (lvl: number) => Math.max(1, Math.min(10, Math.floor(lvl) || 1));

/** A wide cut. From WAVE_LEVEL the arc also flies on, and fades as it goes. */
export const SWORD = {
  id: "sword" as const,
  cooldown: 0.6,
  attackFactor: 1.0,
  damageMultiplierPerLevel: 0.15,
  baseCritRate: 0.15,
  critRatePerLevel: 0.01,
  hitFeedbackMs: 120,
  /** Half the angle of the cone, radians. */
  halfAngle: (lvl: number) => 0.85 + 0.035 * (level(lvl) - 1),
  range: (lvl: number) => 82 + 4 * (level(lvl) - 1),
  WAVE_LEVEL: 5,
  WAVE_SPEED: 460,
  waveRange: (lvl: number) => 240 + 35 * (level(lvl) - 5),
  /** Half the width of the flying arc. */
  waveHalf: (lvl: number) => 40 + 3 * (level(lvl) - 5),
  /** Share of the cut's damage the arc deals as it leaves the blade, and at the end of its flight. */
  WAVE_START: 0.75,
  WAVE_END: 0.2,
};

/** A blow with the shield. What flies at it turns around. From CHARGE_LEVEL, holding the skill runs first. */
export const BASH = {
  id: "bash" as const,
  cooldown: 3,
  attackFactor: 1.5,
  damageMultiplierPerLevel: 0.15,
  baseCritRate: 0.1,
  critRatePerLevel: 0.01,
  hitFeedbackMs: 200,
  halfAngle: (lvl: number) => 0.8 + 0.03 * (level(lvl) - 1),
  range: (lvl: number) => 78 + 3 * (level(lvl) - 1),
  /** After the blow the shield still turns shots around for this long. */
  GUARD_SECONDS: 0.35,
  /** A turned shot hits this much harder. */
  reflect: (lvl: number) => 1 + 0.1 * (level(lvl) - 1),
  /** Everything hit is thrown back this far, over this time. Elites stand firm. */
  PUSH: 70,
  PUSH_SECONDS: 0.16,
  CHARGE_LEVEL: 5,
  CHARGE_SPEED: 430,
  chargeRange: (lvl: number) => 190 + 20 * (level(lvl) - 5),
  /** A run ends by now even if the player's connection hangs. */
  CHARGE_SECONDS: 1.6,
};

/** Servo-skulls (or Necron constructs) gather around the caster and fire at one target together. */
export const SERVO = {
  id: "servo" as const,
  cooldown: 10,
  /** All shots of one servo together. */
  attackFactor: 3.0,
  baseCritRate: 0.1,
  critRatePerLevel: 0.01,
  hitFeedbackMs: 60,
  count: (lvl: number) => 3 + Math.floor((level(lvl) - 1) * 0.56), // 3 at level 1, 8 at level 10
  range: (lvl: number) => 260 + 18 * (level(lvl) - 1),
  /** They fly into place, then fire this many times. Out of range or behind a wall, a volley is lost. */
  GATHER_SECONDS: 0.35,
  VOLLEYS: 6,
  VOLLEY_SECONDS: 0.13,
  /** Enemies always have six. They aim longer, as a warning, and each one is weaker. */
  ENEMY_COUNT: 6,
  ENEMY_GATHER_SECONDS: 0.8,
  ENEMY_SHARE: 0.13,
};

export const swordHasWave = (lvl: number) => lvl >= SWORD.WAVE_LEVEL;
export const bashCanCharge = (lvl: number) => lvl >= BASH.CHARGE_LEVEL;

/** Is a body of this size inside the cone? The size makes hits at the edge feel fair. */
export function inCone(ox: number, oy: number, angle: number, half: number, range: number, px: number, py: number, size = 0): boolean {
  const [dx, dy] = [px - ox, py - oy];
  const dist = Math.hypot(dx, dy);
  if (dist > range + size) return false;
  if (dist < 1) return true;
  const off = Math.atan2(dy, dx) - angle;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= half + Math.atan2(size, dist);
}
