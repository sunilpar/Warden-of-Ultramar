/** Co-op revive: a beaten player kneels until a teammate raises the Emperor's Aegis over them. */
export const REVIVE = {
  /** How close the teammate must stand, world units. */
  RANGE: 90,
  /** The Aegis must hold this long. */
  SECONDS: 5,
  /** Without help within this time the knocked player dies. The clock does not matter once an Aegis is up. */
  TIME_TO_HELP: 60,
  /** Health of the Aegis, as a share of the fallen player's full health. Their defence does not help it. */
  AEGIS_HEALTH: 1.5,
  /** Half the width and height of the Aegis, for shots and blades that hit it. */
  AEGIS_SIZE: 38,
  /** Health the player comes back with, as a share of full health. */
  HEALTH: 0.5,
  /** Nothing hurts them for this long after they get up. */
  SAFE_SECONDS: 2,
};
