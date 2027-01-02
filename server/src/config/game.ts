/**
 * Game Configuration
 * ==================
 * Central place for all tunable game values.
 * These are server-authoritative — the client never reads this file.
 */
export const GAME_CONFIG = {
  /** Server simulation tick rate (60 ticks per second) */
  FIXED_TIME_STEP_MS: 1000 / 60,

  /**
   * Max inputs processed per player per server tick.
   *
   * The primary speed-hack guard is the REAL-TIME bound in PlayerSystem
   * (a player can never advance further than real time has elapsed).
   * This cap only limits how large a single catch-up burst may be, so a
   * client that stalled (tab in the background / long GC) can catch up
   * over a few ticks instead of teleporting.
   */
  MAX_INPUTS_PER_TICK: 15,

  /**
   * Max number of unprocessed input packets kept per player.
   *
   * Packets are normally consumed 1:1 with server ticks (both sides run
   * at 60 Hz), so the queue only holds a few packets of network jitter.
   * The cap only matters for a malicious client flooding packets: the
   * OLDEST packets are dropped because they are the least valuable
   * (stale intent).
   */
  MAX_QUEUED_INPUTS: 60,

  /** Player settings */
  PLAYER: {
    SPEED: 165, // pixels per second
    COLLISION_RADIUS: 10,
  },

  /** Enemy settings */
  ENEMY: {
    /** Default level a freshly spawned enemy is created at. */
    DEFAULT_LEVEL: 1,
    /**
     * Per-tick chance (0..1) that an enemy attempts to use a skill.
     * Each tick the enemy rolls; on success it picks a random skill from
     * its pool and tries to cast (gated by cooldown). Tuned low so skills
     * don't fire every frame.
     */
    SKILL_ATTEMPT_CHANCE: 0.1,
    /** Enemies a spawn zone raises for each player in the run. */
    PER_ZONE: 2,
    /** Health and shield added for each player after the first (0.3 = +30%). */
    HEALTH_PER_EXTRA_PLAYER: 0.3,
    /**
     * Health for each level above the first: this share of the base on top, and everything times the
     * growth. The growth keeps up with attack, cards and crits multiplying each other. It stops after
     * GROWTH_LEVELS, because by then cards are as good as they get.
     */
    HEALTH_PER_LEVEL: 0.6,
    HEALTH_GROWTH: 1.06,
    BOSS_HEALTH_GROWTH: 1.08,
    GROWTH_LEVELS: 50,
    /** Levels never raise the crit chance above this. Cards and map bonuses come on top. */
    MAX_CRIT_RATE: 0.4,
    /** Most enemies alive at once, however large the party. Zones wait their turn. */
    MAX_ALIVE: 120,
  },

  /** Elite enemy settings (they come again and again, one at a time). */
  ELITE: {
    /** Levels added on top of the highest player level. */
    LEVEL_BONUS: 4,
    /** Extra HP and shield on top of the level-scaled base (0.2 = +20%). */
    HP_SHIELD_BONUS: 0.2,
    /** XP multiplier vs what the underlying enemy type would give. */
    XP_MULTIPLIER: 2.0,
    /** Killing this many opens the exit, on every map. So does any boss. */
    TO_LEAVE: 2,
    /** Share of the map's zone enemies to kill before an elite comes. TO_LEAVE times this must stay well below 1. */
    SPAWN_KILL_THRESHOLD: 0.25,
    /** Hitbox (and client sprite) size multiplier. */
    SIZE_MULTIPLIER: 1.6,
  },
};
