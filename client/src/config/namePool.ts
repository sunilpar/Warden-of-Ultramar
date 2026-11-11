/**
 * Display Name Pool (client-side)
 * ===============================
 * The SAME pool the server draws from (server/src/config/namePool.ts).
 *
 * Why the client needs its own copy: in the idle lobby the player is
 * not in a room yet, so there is no `player.displayName` to read. The
 * client picks a random handle straight away, shows it over its
 * sprite, and sends it along when it finally joins a room - so the
 * name you see before joining is the name you keep.
 *
 * The server still owns the final say: if the requested name is
 * already taken in that room, it falls back to its own unique draw
 * (see GameRoom.onJoin).
 */
export const NAME_POOL: readonly string[] = [
  "Aquila",
  "Cassian",
  "Marius",
  "Tiberius",
  "Valerian",
  "Severus",
  "Octavian",
  "Decimus",
  "Maximus",
  "Aurelius",
  "Remus",
  "Lucian",
  "Corvin",
  "Hadrian",
  "Varro",
  "Cato",
  "Drusus",
  "Galen",
  "Titus",
  "Vespian",
  "Marcellus",
  "Quintus",
  "Acastus",
  "Leontus",
  "Castor",
  "Pollux",
  "Nerva",
  "Scipio",
  "Agrippa",
  "Ferrus",
  "Aegis",
  "Dominus",
  "Invictus",
  "Praetor",
  "Centurius",
  "Victorus",
  "Leonis",
  "Valens",
  "Regulus",
  "Asterion",
  "Helion",
  "Orion",
  "Magnus",
  "Veritus",
  "Justicar",
  "Fortis",
  "Gladius",
  "Imperius",
  "Ultion",
  "Vigilus",
  "Aurelian",
  "Corvus",
  "Livius",
  "Faustus",
  "Romulus",
  "Gaius",
  "Vindex",
  "Pelagius",
  "Solanus",
  "Aximand",
];

/** Draw a random handle from the pool. */
export function pickRandomName(): string {
  return NAME_POOL[Math.floor(Math.random() * NAME_POOL.length)];
}
