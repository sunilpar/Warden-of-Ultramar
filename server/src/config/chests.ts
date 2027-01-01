/** Treasure chests: how many, who guards them and what they give. */
export const CHESTS = {
  /** Per map. */
  COUNT: 3,
  /** Closest a chest may be to where players arrive, and to another chest, px. */
  FROM_SPAWN: 900,
  APART: 1100,
  /** Walking this close opens it, px. */
  OPEN_RANGE: 44,
  /** Guards per player, in place of the spawn zone's usual number. */
  GUARDS: 5,
  /** Cards for one player, and for each further one. */
  CARDS: 3,
  CARDS_PER_EXTRA_PLAYER: 1,
  /** The cards are rolled as if the guards were this many levels higher. */
  LEVEL_BONUS: 2,
  /** XP for everyone, as a share of what the highest player's level takes. */
  XP_SHARE: 0.3,
  /** An elite bursts into this many cards; the first is at least epic. */
  ELITE_CARDS: 5,
  /** Cards cannot be taken before they have landed, ms. */
  PICKUP_LOCK_MS: 1500,
} as const;
