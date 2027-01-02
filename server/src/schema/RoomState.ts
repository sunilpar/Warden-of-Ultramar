/**
 * Room State Schema
 * =================
 * The top-level state object that gets synced to all clients.
 * Colyseus automatically detects changes to @type fields and
 * sends only the changed values to clients (bandwidth optimization).
 */
import { Schema, type, ArraySchema, MapSchema } from "@colyseus/schema";
import { Player } from "./Player";
import { Enemy } from "./Enemy";
import { Projectile } from "./Projectile";
import { SkillCast } from "./SkillCast";
import { Slam } from "./Slam";
import { Vortex } from "./Vortex";
import { GroundCard } from "./GroundCard";
import { Chest } from "./Chest";
import { ShockCast } from "./ShockCast";
import { ServoSwarm } from "./ServoSwarm";
import { MapStat } from "./MapStat";
import { Stage } from "./Stage";

export class RoomState extends Schema {
  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: Enemy }) enemies = new MapSchema<Enemy>();
  @type({ map: Projectile }) projectiles = new MapSchema<Projectile>();
  @type({ map: SkillCast }) skillCasts = new MapSchema<SkillCast>();
  @type({ map: Slam }) slams = new MapSchema<Slam>();
  @type({ map: ShockCast }) shockCasts = new MapSchema<ShockCast>();
  @type({ map: Vortex }) vortexes = new MapSchema<Vortex>();
  /** Servo lasers at work, by the id of their caster. */
  @type({ map: ServoSwarm }) servos = new MapSchema<ServoSwarm>();
  /** Cards dropped onto the map ground (loot-ready). */
  @type({ map: GroundCard }) groundCards = new MapSchema<GroundCard>();
  @type({ map: Chest }) chests = new MapSchema<Chest>();
  /** Circles that bosses rise from. */
  @type({ map: Stage }) stages = new MapSchema<Stage>();
  /** Enemy zones that have spawned. In the others enemies still wait: the minimap points at them. */
  @type(["number"]) zonesDone = new ArraySchema<number>();
  /**
   * The map this room is currently running ("map1" | "map2" | ...).
   * One room = one game session; maps swap INSIDE the room (no room
   * change). Clients watch this field to rebuild their tilemap.
   */
  @type("string") mapId: string = "map1";
  /**
   * True while a run is active (someone pressed Play and the group is
   * playing the gameplay maps). While true, players in the lobby CANNOT
   * press Play to join mid-run — only the players that were in the
   * lobby when the run started participate until the map empties.
   */
  @type("boolean") runInProgress: boolean = false;
  /** Server timestamp (ms) until which enemy spawning is disabled
   *  (grace period after map start). 0 = spawning allowed. */
  @type("number") spawnGraceUntil: number = 0;
  /**
   * Exit gate: false until a boss or enough elites of this map are dead.
   * The exit transition is fully server-authoritative.
   */
  @type("boolean") exitUnlocked: boolean = false;
  /** Kills towards the next elite, and how many bring it out. */
  @type("number") eliteKills: number = 0;
  @type("number") eliteKillsNeeded: number = 0;
  /** True while this map's elite enemy is alive (client boss HUD). */
  @type("boolean") eliteAlive: boolean = false;
  /** Elites killed on this map, and how many open the exit. */
  @type("number") elitesKilled: number = 0;
  @type("number") elitesToLeave: number = 0;
  /**
   * Map stats carried over from prior transitions (each one good+bad,
   * with a remaining duration in maps). The LootSystem + enemy/player
   * systems query this list at runtime to apply their bonuses.
   */
  @type({ map: MapStat }) activeMapStats = new MapSchema<MapStat>();
  /**
   * How many maps this room has cleared so far. Used by the picker
   * to compute the offer tier (every 2 clears bumps the tier).
   */
  @type("number") mapsCleared: number = 0;
  /**
   * 6-char alphanumeric lobby code ("ABC123") or empty string when
   * the room is private / solo (no other player can join it). Set
   * once in `onCreate` from the createRoom options; clients read it
   * to display "share this code with a friend" in the HUD.
   *
   * Lives on the state schema so it survives room-rebind races
   * (solo-redirect swap, etc.) without a second message round-trip.
   */
  @type("string") lobbyCode: string = "";
}
