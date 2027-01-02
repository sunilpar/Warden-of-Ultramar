/**
 * The bosses: what they do and when. Their health, attack and speed are in enemyStats.ts.
 * The Three.js client reads this file too: it draws the warnings from the same numbers.
 * systems/BossSystem.ts runs the fight.
 */
import type { SkillId } from "./enemyStats";

export type BossId = "magos" | "overlord" | "bloodsworn";

/** The one that is called at an altar. */
export const WORLD_BOSS: BossId = "bloodsworn";
/** Those that can turn up on any painted map through a map bonus. */
export const ROAMING_BOSSES: BossId[] = ["magos", "overlord"];

export const BOSS = {
  /** Levels above the highest player. */
  LEVEL_BONUS: 2,
  /** Its skills rise by one for this many of its levels, on top of the phase's `cards`. Never above 10. */
  PER_LEVEL: 4,
  /** Rising from the stage, and changing into the next phase. It cannot be hurt meanwhile, ms. */
  ENTER_MS: 2400,
  PHASE_MS: 2600,
  /** Share of its shield it gets back with a new phase. */
  PHASE_SHIELD: 0.5,
  /** It hunts players this close. */
  SIGHT: 1100,
  /** Share of a warning during which it still turns after its target. Then the direction is fixed, and the warning flashes fast. */
  AIM_SHARE: 0.5,
  /**
   * Bosses are slow and clear early on. Warnings and rests start at START of the lengths below. From
   * level FROM to level TO of the boss they shrink to FASTEST, and it walks faster by as much.
   */
  PACE: { START: 0.82, FROM: 12, TO: 32, FASTEST: 0.55 },
  /** It walks faster by this share for each tier of the run (1 to 5, a tier every two maps). */
  SPEED_PER_TIER: 0.15,
  /** Farthest it starts to shoot from, px. */
  SHOT_RANGE: 520,
} as const;

/** Times every warning and rest of a boss of this level. */
export const bossPace = (level: number): number => {
  const { START, FROM, TO, FASTEST } = BOSS.PACE;
  return START - (START - FASTEST) * Math.max(0, Math.min(1, (level - FROM) / (TO - FROM)));
};

/** The circle a boss rises from. */
export const STAGE = {
  /** As drawn. */
  RADIUS: 180,
  /** The altar of the world boss. */
  WORLD_RADIUS: 360,
  /** Standing on it this long wakes the boss. At an altar: the time to get off it. */
  SECONDS: 4,
  /** Map bonuses put further stages at least this far from other stages and from the arrival, px. */
  APART: 800,
} as const;

export const stageRadius = (boss: BossId): number => (boss === WORLD_BOSS ? STAGE.WORLD_RADIUS : STAGE.RADIUS);

export interface BossMove {
  skill: SkillId;
  /** Warning before the blow, ms. */
  windup: number;
  /** A burst: so many blows in the same direction, and the time between them, ms. */
  times?: number;
  every?: number;
  /** It does all of it once more, after a new warning of this length, ms. */
  again?: number;
  /** Shots or slams side by side, spread over this angle, radians. */
  bolts?: number;
  fan?: number;
  /** Shield bash: it runs first. */
  run?: boolean;
}
export interface BossPhase {
  /** Level of its skills in this phase, before PER_LEVEL. */
  cards: number;
  /** Times its walking speed. */
  speed: number;
  /** Rest between two moves, ms. */
  rest: number;
  /** One entry per skill: the client finds a move by its skill. */
  moves: BossMove[];
}

/** Every phase has an equal share of the health. Warnings and rests are for early bosses, see BOSS.PACE. */
export const BOSSES: Record<BossId, { line: string; keep: number; phases: BossPhase[] }> = {
  magos: {
    line: "Flesh fails. You will be improved.",
    /** Distance it likes to keep, px. */
    keep: 150,
    phases: [
      { cards: 2, speed: 1, rest: 2000, moves: [
        { skill: "shock", windup: 1900 },
        { skill: "bolter", windup: 1700, times: 3, every: 260 },
        { skill: "dash", windup: 1300 },
        { skill: "pulse", windup: 2000 },
      ] },
      { cards: 4, speed: 1.15, rest: 1600, moves: [
        { skill: "shock", windup: 1700, again: 1300 },
        { skill: "bolter", windup: 1700, times: 3, every: 260, bolts: 3, fan: 0.6 },
        { skill: "dash", windup: 1200 },
        { skill: "pulse", windup: 1800, again: 1300 },
      ] },
    ],
  },
  overlord: {
    line: "Sixty million years of sleep. You are the noise.",
    keep: 190,
    phases: [
      { cards: 2, speed: 1, rest: 2000, moves: [
        { skill: "bolter", windup: 1800, times: 2, every: 400, bolts: 3, fan: 0.6 },
        { skill: "servo", windup: 1700 },
        { skill: "shock", windup: 1900 },
        { skill: "pulse", windup: 2000 },
      ] },
      { cards: 5, speed: 1.15, rest: 1600, moves: [
        { skill: "bolter", windup: 1800, times: 2, every: 400, bolts: 5, fan: 1.1 },
        { skill: "servo", windup: 1500 },
        { skill: "shock", windup: 1700, again: 1300 },
        { skill: "pulse", windup: 1800, again: 1300 },
      ] },
    ],
  },
  bloodsworn: {
    line: "Skulls for the throne. Yours will do.",
    keep: 60,
    phases: [
      { cards: 3, speed: 1, rest: 1900, moves: [
        { skill: "bolter", windup: 1700, times: 3, every: 240, bolts: 2, fan: 0.25 },
        { skill: "bash", windup: 1800, run: true },
      ] },
      { cards: 5, speed: 1.4, rest: 1500, moves: [
        { skill: "sword", windup: 1600, again: 1200 },
        { skill: "pulse", windup: 1900 },
      ] },
      { cards: 6, speed: 1.3, rest: 1300, moves: [
        { skill: "sword", windup: 1500, again: 1100 },
        { skill: "bash", windup: 1600, run: true },
        { skill: "slam", windup: 1800, bolts: 5, fan: 1.5 },
        { skill: "pulse", windup: 1800, again: 1300 },
      ] },
    ],
  },
};
