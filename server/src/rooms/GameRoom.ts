/**
 * Game Room
 * =========
 * The authoritative server room. ONE ROOM = ONE GAME SESSION (one party
 * of players). Maps are DATA (config/mapRegistry.ts): when this map's
 * elite is dead and ALL alive players reach the exit, the SAME room
 * swaps to the next map in place — connections and Player objects
 * (cards/XP/inventory) are never torn down. Rotation: map1 -> map2 -> map1...
 *
 * Handles:
 *   - Player join/leave
 *   - Movement input (message type 0)
 *   - Skill cast by HUD SLOT (message type 1)
 *   - Skill upgrade (message type 2)
 *   - Fixed timestep simulation (60 ticks/sec)
 *   - Enemy AI + projectile simulation
 *
 * MESSAGE TYPES:
 *   0: Movement input { left, right, up, down, tick }
 *   1: Cast slot      { slot: number (0..4), angle: number }
 *   2: Upgrade skill  { skill: SkillId }
 *   3: Viewport rect  { x, y, w, h } (camera world view)
 *   4: Respawn
 *   5: Map transition XP
 *   6: Stat point spend { stat }
 *   7: Card upgrade    { skill }
 *   8: Grant skill point (debug)
 *   9: Force level-up (debug)
 *  10: Drop slot card  { slot: number }
 *  11: Pick up card    { cardId, slot: number }
 *  12: Move ground card{ cardId, x, y }
 *  22: Lobby "Play" — starts a run for everyone in the lobby (blocked
 *      while a run is in progress; nobody joins a map mid-run)
 *
 * CARD MODEL
 * The player HUD is `player.equippedSlots` — a synced array of 5 card
 * slots (null = empty). Each slot is a pure skill TRIGGER: message 1 names
 * the SLOT, and the card in that slot casts its skill with ITS OWN mods.
 * Duplicates of the same skill are allowed (each slot independent).
 */
import { Room, Client, matchMaker } from "colyseus";
import { RoomState } from "../schema/RoomState";
import { GroundCard } from "../schema/GroundCard";
import { CardInstance } from "../schema/CardInstance";
import { LootSystem } from "../systems/LootSystem";
import { ChestSystem } from "../systems/ChestSystem";
import {
  Player,
  InputData,
  NUM_CARD_SLOTS,
  NUM_INVENTORY_SLOTS,
} from "../schema/Player";
import { GAME_CONFIG } from "../config/game";
import { MapSystem } from "../systems/MapSystem";
import { PlayerSystem } from "../systems/PlayerSystem";
import { EnemySystem } from "../systems/EnemySystem";
import type { Enemy } from "../schema/Enemy";
import { ProjectileSystem } from "../systems/ProjectileSystem"; // basically bolter system
import { ClawSystem } from "../systems/ClawSystem";
import { SlamSystem } from "../systems/SlamSystem";
import { HealSystem } from "../systems/HealSystem";
import { PulseSystem } from "../systems/PulseSystem";
import { ShockSystem } from "../systems/ShockSystem";
import { DashSystem } from "../systems/DashSystem";
import { VortexSystem } from "../systems/VortexSystem";
import { SwordSystem, type Caster } from "../systems/SwordSystem";
import { BashSystem } from "../systems/BashSystem";
import { ServoSystem } from "../systems/ServoSystem";
import { BASH, SERVO, SWORD, bashCanCharge } from "../config/weaponSkills";
import { ReviveSystem } from "../systems/ReviveSystem";
import { BossSystem } from "../systems/BossSystem";
import { ShopSystem } from "../systems/ShopSystem";
import { SHOP } from "../config/shop";
import { MAX_TIER } from "../config/lootTiers";
import { GoldSystem } from "../systems/GoldSystem";
import { dealStarterCards } from "../systems/starterCards";
import { readLoadout } from "../config/loadout";
import {
  MAPS,
  DEFAULT_MAP,
  firstMap,
  lobbyMap,
  WORLD_BOSS_MAP,
  type MapId,
  type GameMapId,
} from "../config/mapRegistry";
import { type EnemyTypeId } from "../config/enemyStats";
import { WORLD_BOSS } from "../config/bosses";
import { spawnSlots } from "../config/lobbyMap";
import {
  SKILL_DEFS,
  MAX_SKILL_LEVEL,
  skillCritRate,
  pulseCooldown,
  dashCooldown,
  healCooldown,
  type SkillId,
} from "../config/skillDefs";
import {
  MODIFIER_DEFS,
  applyPlayerModifiers,
  applyEnemyModifiers,
  type ModifierId,
} from "../config/modifiers";
import { cardModMetadata } from "../config/cardMods";
import {
  rollThreeOffers,
  tierForMapsCleared,
  rolledMapStatId,
  readAppliedStats,
  getActiveDropRateMult,
  getActiveRarityBias,
  applyActiveMapStatsToPlayer,
  applyActiveMapStatsToEnemy,
  tierForLevel,
  getMapBonuses,
  type RolledMapStat,
} from "../config/mapStats";
import { MapStat } from "../schema/MapStat";
import { pickUniqueName } from "../config/namePool";
import {
  unregisterLobby,
  setLeaderInLobby,
  setLobbyLeader,
} from "../lobbyRegistry";

/** Serialized map-stat offer sent over the wire to the picker UI. */
export interface SerializedMapStatOffer {
  index: number;
  defId: string;
  goodName: string;
  badName: string;
  goodEffect: string;
  badEffect: string;
  goodValue: number;
  badValue: number;
  durationMaps: number;
}

/**
 * Stable per-browser identifier the client persists in localStorage
 * and re-sends on every join. The server uses it to give the same
 * player the same display name across rooms (within one process).
 */
const CLIENT_PLAYER_ID_KEY = "clientPlayerId";

/**
 * Minimum distance (in pixels) between two lobby players standing on
 * their own spawn slot. One tile is 32px, so this keeps two players
 * from sharing a tile.
 */
const LOBBY_SPAWN_MIN_GAP = 32;

/**
 * How long (ms) a code-lobby room may sit EMPTY before it is thrown
 * away.
 *
 * A code lobby is minted over HTTP (`POST /api/lobby/create`) and the
 * creator joins it a moment later. Colyseus arms a 15s auto-dispose
 * timer on every new room (its `seatReservationTimeout`), so a lobby
 * that nobody had joined yet was silently destroyed 15 seconds after
 * it was created - the code then resolved to a dead room and joiners
 * got "No lobby with that code".
 *
 * Code lobbies therefore turn the auto-dispose off and expire
 * themselves (see onCreate). Once somebody joins, the room lives on
 * until the leader leaves, which disposes it for real.
 */
const LOBBY_EMPTY_GRACE_MS = 5 * 60 * 1000;


/** Longest time a player is left in peace while their screen loads a map. */
const LOADING_MS = 90 * 1000;
/** A cast this much too early waits for its slot, s. */
const EARLY_CAST = 0.15;

export class GameRoom extends Room {
  state = new RoomState();
  fixedTimeStep = GAME_CONFIG.FIXED_TIME_STEP_MS;

  private mapSystem!: MapSystem;
  private playerSystem!: PlayerSystem;
  /** Lobby-side PlayerSystem: processes movement for players whose
   *  currentMapId === "lobby" using the lobby's MapSystem. */
  private lobbyPlayerSystem!: PlayerSystem;
  /** Lobby MapSystem - never changes; used by lobbyPlayerSystem for
   *  movement collision against the lobby's collision grid. */
  private lobbyMapSystem!: MapSystem;
  /** Where players may appear in the lobby, best first. */
  private lobbySlots: ReadonlyArray<{ x: number; y: number }> = [];
  private enemySystem!: EnemySystem;
  private lootSystem!: LootSystem;
  private chestSystem!: ChestSystem;
  private projectileSystem!: ProjectileSystem;
  private clawSystem!: ClawSystem;
  private slamSystem!: SlamSystem;
  private healSystem!: HealSystem;
  private pulseSystem!: PulseSystem;
  private shockSystem!: ShockSystem;
  private dashSystem!: DashSystem;
  private vortexSystem!: VortexSystem;
  private swordSystem!: SwordSystem;
  private bashSystem!: BashSystem;
  private servoSystem!: ServoSystem;
  private reviveSystem!: ReviveSystem;
  private bossSystem!: BossSystem;
  private shopSystem!: ShopSystem;
  private goldSystem!: GoldSystem;
  /** What the map bonuses in effect change about this map. */
  private bonus = getMapBonuses([]);
  /** Since when each player stands in the exit. */
  private atExitSince = new Map<string, number>();
  /** Spawn zones that have already triggered (one-time spawn each). */
  private spawnedZones = new Set<number>();
  /** Enemies killed so far this map (drives the elite spawn threshold). */
  private enemiesKilled: number = 0;
  /** True once this map's single elite enemy has spawned. */
  private mapId: GameMapId = DEFAULT_MAP;
  /** Which set of maps this room plays, and the one its runs start on. */
  private maps: string = "";
  private startMap: GameMapId = DEFAULT_MAP;
  private activeModifiers: ModifierId[] = [];
  /** True while a map transition is in progress (blocks re-trigger). */
  private transitioning: boolean = false;
  /**
   * Snapshot of the map stats that were in effect on the map being left
   * (taken BEFORE expiry deletions). initMap undoes exactly these from
   * players, then re-applies only what is still active - so expired
   * stats are fully removed and nothing compounds across transitions.
   */
  /** Per-player pending 3 offers sent to each player at the exit point. */
  private currentMapStatOffers = new Map<string, SerializedMapStatOffer[]>();
  /** Count of alive players who have a picker open. 0 = no picker active. */
  private mapStatPickersOpen: number = 0;
  /** Last reported viewport (world rect) per player session. */
  private viewports = new Map<
    string,
    { x: number; y: number; w: number; h: number }
  >();
  /**
   * How many players are in the CURRENT run. Used to scale the number
   * of map-stat offers each player sees at the exit (base = 3 per
   * player, multiplied by the party size so a 4-player party gets 4x
   * the choice of mods).
   *   - Set in `startRun()` to the lobby count at run start.
   *   - Incremented in `joinExistingRun()` for late joiners.
   *   - Reset in `endRunIfNeeded()` so the next run starts clean.
   */
  private runPartySize: number = 0;
  /**
   * Sticky name assignment cache: maps a client's persistent
   * `clientPlayerId` to the display name the server gave them.
   * Cleared when the room is disposed (process restart).
   */
  private nameByClientId = new Map<string, string>();
  /**
   * Names currently in use by ANY player connected to THIS room
   * (across the live roster). Updated on join + leave so freshly
   * joining players don't collide with current neighbours.
   */
  private namesInUse = new Set<string>();
  /**
   * Set when this room was created by `spawnSoloRunFor` (matches the
   * `soloRun: true` option passed to `matchMaker.createRoom`). When
   * true, the FIRST player that joins is auto-teleported to map1 by
   * `startRun()` so the dead-loner Play press takes them straight to
   * the map without requiring a second click on the new room's lobby.
   */
  private isSoloRun = false;
  /**
   * 6-character lobby code or empty string. Populated in onCreate
   * from options.lobbyCode. When non-empty this room is a joinable
   * code lobby - registered in the lobby registry so the HTTP join
   * route can route other players into it. Empty means private/solo.
   */
  private lobbyCode: string = "";
  /**
   * Expiry timer for a code-lobby that nobody joined yet (see
   * LOBBY_EMPTY_GRACE_MS). Cleared as soon as the first player joins.
   */
  private lobbyExpiryTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * sessionId of the FIRST player to join the room. The leader is
   * the gatekeeper for new joiners (only they being in the lobby
   * state allows HTTP join calls to succeed). On leader disconnect
   * the entire room is destroyed - the lobby loses its identity.
   */
  private leaderId: string = "";
  /**
   * Mirror of leader Player.currentMapId === "lobby". Updated in
   * onJoin, sendPlayerToLobby and startRun so the registry always
   * answers the join gate without racing against a player schema.
   */
  private leaderInLobby: boolean = false;

  onCreate(options?: any) {
    // The lobby is a permanent, never-rotating map. Its MapSystem +
    // PlayerSystem live for the entire lifetime of the room.
    this.maps = options?.maps === "volcano" ? "volcano" : "";
    this.lobbyMapSystem = new MapSystem(lobbyMap(this.maps));
    this.lobbySlots = spawnSlots(lobbyMap(this.maps));
    this.lobbyPlayerSystem = new PlayerSystem(
      this.state,
      this.lobbyMapSystem,
      "lobby",
    );
    // The gameplay map is initialized up front (map1). Its systems
    // reset on every map transition (map1 -> map2 etc).
    this.startMap = firstMap(this.maps);
    this.initMap(this.startMap);
    this.startSimulation();
    // Solo-run flag: carried from matchMaker.createRoom options.
    if (options && options.soloRun) {
      this.isSoloRun = true;
      console.log("[ROOM] Solo-run room created - first join will auto-start");
    }
    // Lobby code: carried from matchMaker.createRoom options. When
    // present this room is a public code lobby; registration with
    // the registry happens in onJoin (needs leader sessionId) and
    // teardown happens automatically in onDispose.
    if (
      options &&
      typeof options.lobbyCode === "string" &&
      options.lobbyCode.length > 0
    ) {
      this.lobbyCode = options.lobbyCode;
      this.state.lobbyCode = this.lobbyCode;
      // Keep the (still empty) lobby alive until somebody joins it.
      // Colyseus would otherwise dispose the room 15s after creation
      // (seatReservationTimeout) - see LOBBY_EMPTY_GRACE_MS.
      this.autoDispose = false;
      this.lobbyExpiryTimer = setTimeout(() => {
        this.lobbyExpiryTimer = null;
        // Somebody joined in the meantime -> the room is alive and
        // will be disposed when its last player leaves.
        if (this.clients.length > 0) return;
        console.log(
          "[ROOM] Code-lobby " + this.lobbyCode + " expired - nobody joined",
        );
        unregisterLobby(this.roomId);
        void this.disconnect();
      }, LOBBY_EMPTY_GRACE_MS);
      console.log("[ROOM] Code-lobby room created with code " + this.lobbyCode);
    }
  }

  /** Fixed timestep simulation loop (started once, on room create). */
  startSimulation() {
    let elapsedTime = 0;
    this.setSimulationInterval((deltaTime) => {
      elapsedTime += deltaTime;
      while (elapsedTime >= this.fixedTimeStep) {
        elapsedTime -= this.fixedTimeStep;
        this.fixedTick(this.fixedTimeStep);
      }
    });
  }

  /**
   * (Re)initialize everything that is PER-MAP. Player objects are NEVER
   * touched here — cards, XP, skill points and inventory carry over.
   * Called on room creation (first map) and on every map transition.
   */
  private initMap(mapId: GameMapId): void {
    this.mapId = mapId;
    const def = MAPS[mapId];
    this.activeModifiers = def.modifiers;
    this.bonus = getMapBonuses(readAppliedStats(this.state.activeMapStats.values()));

    // ---- Per-map systems (fresh instances = zero stale state) ----
    this.mapSystem = new MapSystem(def.data);
    this.playerSystem = new PlayerSystem(this.state, this.mapSystem, mapId);
    this.enemySystem = new EnemySystem(this.state, this.mapSystem);
    this.lootSystem = new LootSystem(this.state);
    this.projectileSystem = new ProjectileSystem(this.state, this.mapSystem);
    this.clawSystem = new ClawSystem(this.state);
    this.slamSystem = new SlamSystem(this.state, this.mapSystem);
    this.healSystem = new HealSystem(this.state);
    this.pulseSystem = new PulseSystem(this.state);
    this.shockSystem = new ShockSystem(this.state, this.mapSystem);
    this.dashSystem = new DashSystem(this.state, this.mapSystem);
    this.vortexSystem = new VortexSystem(this.state, this.mapSystem);
    this.swordSystem = new SwordSystem(this.state, this.projectileSystem);
    this.bashSystem = new BashSystem(this.state, this.mapSystem);
    this.servoSystem = new ServoSystem(this.state, this.mapSystem);
    this.enemySystem.setWeaponSystems(this.swordSystem, this.bashSystem, this.servoSystem);
    this.reviveSystem = new ReviveSystem(this.state, (p) => this.closeMapStatPicker(p), (p) => {
      this.sendPlayerToLobby(p);
      this.endRunIfNeeded();
    });
    // Cross-link: enemies can fire projectiles + claws.
    this.enemySystem.setProjectileSystem(this.projectileSystem);
    this.enemySystem.setClawSystem(this.clawSystem);
    this.enemySystem.setSlamSystem(this.slamSystem);
    this.enemySystem.setHealSystem(this.healSystem);
    this.enemySystem.setShockSystem(this.shockSystem);
    this.enemySystem.setDashSystem(this.dashSystem);
    this.enemySystem.setVortexSystem(this.vortexSystem);
    this.enemySystem.setPulseSystem(this.pulseSystem);
    this.enemySystem.regen = this.bonus.regen;
    this.bossSystem = new BossSystem(this.state, this.mapSystem, {
      enemies: this.enemySystem, shots: this.projectileSystem, slam: this.slamSystem, pulse: this.pulseSystem, shock: this.shockSystem,
      dash: this.dashSystem, sword: this.swordSystem, bash: this.bashSystem, servo: this.servoSystem,
      prepare: (boss) => this.prepareEnemy(boss),
      level: () => this.getHighestPlayerLevel(),
      tier: () => tierForMapsCleared(this.state.mapsCleared),
    }, def.data, def.stage, this.bonus);
    // After the stages: chests keep away from them
    this.chestSystem = new ChestSystem(this.state, this.mapSystem, this.lootSystem, def.data, (only) => this.pickEnemyType(only), this.bonus.chests);
    this.shopSystem = new ShopSystem(() => this.shopStock(), () => this.getHighestPlayerLevel());
    this.goldSystem = new GoldSystem(this.state);

    // ---- Per-map bookkeeping + synced state reset ----
    // Clear any lingering picker state so the next exit opens a
    // fresh picker (defensive: pickMapStatAndTransition already
    // clears this on a successful pick, but if a player dropped
    // the room mid-pick or the pick was never sent we still want
    // the next exit to work).
    this.currentMapStatOffers.clear();
    this.mapStatPickersOpen = 0;
    this.spawnedZones.clear();
    this.state.zonesDone.clear();
    this.enemiesKilled = 0;
    this.atExitSince.clear();
    this.transitioning = false;
    this.state.mapId = mapId;
    this.state.enemies.clear();
    this.state.projectiles.clear();
    this.state.skillCasts.clear();
    this.state.slams.clear();
    this.state.shockCasts.clear();
    this.state.vortexes.clear();
    this.state.servos.clear();
    this.state.groundCards.clear();
    this.state.eliteAlive = false;
    this.state.exitUnlocked = false;
    this.state.elitesKilled = 0;
    this.state.elitesToLeave = GAME_CONFIG.ELITE.TO_LEAVE;
    this.state.eliteKills = 0;
    this.state.eliteKillsNeeded = this.eliteKillThreshold();
    // Enemy spawn grace: no spawns for the first 5 seconds after the map
    // loads (gives arriving players a safe window).
    this.state.spawnGraceUntil = Date.now() + 5000;

    // ---- Reposition existing players at the new map's spawn ----
    // Only players ON A GAMEPLAY MAP move with the room (their
    // currentMapId is updated to the new map). Lobby players stay
    // where they are - they rejoin only when a new run starts.
    const spawn = this.mapSystem.getSpawnPoint();
    const stillActive = readAppliedStats(this.state.activeMapStats.values());
    this.state.players.forEach((p) => {
      // Lobby players are not part of the run - skip them entirely.
      if (p.currentMapId === "lobby") return;
      // Teammates carry the knocked aboard: they are up again on arrival
      if (p.isDead) this.reviveSystem.revive(p);
      p.currentMapId = mapId;
      this.bashSystem.stop(p);
      p.x = spawn.x;
      p.y = spawn.y;
      p.inputQueue.length = 0;
      // Trade the bonuses of the last map for those of this one. What the
      // player has from levels and points stays as it is.
      p.mapSpeed = 1;
      applyPlayerModifiers(p, this.activeModifiers);
      applyActiveMapStatsToPlayer(p, stillActive);
    });

    // ---- Map metadata for client display ----
    this.setMetadata({
      mapName: def.info.name,
      mapDescription: def.info.description,
      modifiers: this.activeModifiers.map((id) => {
        const d = MODIFIER_DEFS[id];
        return d
          ? { id, title: d.title, description: d.description }
          : { id, title: id, description: "" };
      }),
      /**
       * Card mod display metadata (label/color/kind/fallback) lives in
       * `config/cardMods.ts`. Sending it here means the client never needs
       * hardcoded per-mod strings - a new mod shows up automatically.
       */
      cardMods: cardModMetadata(),
    });
    console.log(
      `[MAP] Map "${mapId}" initialized: ${def.data.cols}x${def.data.rows} tiles, ` +
        `${this.state.players.size} player(s) repositioned`,
    );
  }

  //core cycle
  fixedTick(timeStepMs: number) {
    const dt = timeStepMs / 1000;
    // Process movement for ALL players across ALL maps. Each system
    // filters internally by targetMapId so lobby players get lobby
    // collision and gameplay players get gameplay collision.
    this.lobbyPlayerSystem.update(dt);
    this.playerSystem.update(dt);
    this.enemySystem.update(dt);
    this.bossSystem.update(dt);
    this.bashSystem.update(dt);
    this.projectileSystem.update(dt);
    this.servoSystem.update();
    this.clawSystem.update(dt);
    this.slamSystem.update(dt);
    this.vortexSystem.update(dt);
    // Tick player skill cooldowns + bleed DoT + handle death.
    // Lobby players don't tick skills (they have nothing to cast and
    // can't take damage in the safe zone). When a gameplay-map player
    // dies, the server moves them to the lobby automatically and the
    // client tears down its scene on the next patch.
    this.state.players.forEach((p) => {
      // Lobby players: only their movement input is being processed by
      // PlayerSystem (already done above). Skip skill/shield ticks.
      if (p.currentMapId !== this.mapId) return;
      p.tickSlotCooldowns(dt);
      p.queued.forEach((cast, i) => {
        if (!p.isSlotReady(i)) return;
        delete p.queued[i];
        cast();
      });
      if (p.isDead) return;
      p.tickShield(dt);
      p.tickBleed(dt);
    });
    // 0 health: knocked while a teammate can help, else back to the lobby
    this.reviveSystem.update();
    // Clean up dead enemies
    this.cleanupDeadEnemies();
    this.goldSystem.flush((id, drops) => this.clients.getById(id)?.send("gold", drops));
    // Viewport-activated spawning
    this.checkSpawnZones();
    this.chestSystem.update(this.getHighestPlayerLevel(), this.runPartySize, () => this.nextGroundCardId());
    // Server-authoritative map exit check
    this.checkMapExit();
  }

  /**
   * Returns the highest level among all currently connected players.
   * Falls back to GAME_CONFIG.ENEMY.DEFAULT_LEVEL (1) if no players.
   * Used to scale enemy stats on spawn.
   */
  private getHighestPlayerLevel(): number {
    let maxLevel = GAME_CONFIG.ENEMY.DEFAULT_LEVEL;
    this.state.players.forEach((p) => {
      if (p.level > maxLevel) maxLevel = p.level;
    });
    return maxLevel;
  }

  /**
   * Highest `dropRate` stat across all connected players. The room's
   * LootSystem uses this to scale the SPAWN_WITH_CARD gate (so a player
   * stacking increased drop rate makes the whole party see more cards).
   */
  private getHighestPlayerDropRate(): number {
    let max = 0;
    this.state.players.forEach((p) => {
      if (p.dropRate > max) max = p.dropRate;
    });
    return max;
  }

  /**
   * Push the current room-level loot context (drop rate + per-rarity
   * bias) into LootSystem. Called before each enemy card roll and after
   * any player stat change.
   */
  private refreshLootContext(): void {
    const applied = readAppliedStats(this.state.activeMapStats.values());
    const base = this.getHighestPlayerDropRate();
    const plunder = getActiveDropRateMult(applied); // additive 0..1
    // rarityBias: a flat additive weight shift toward better rarities.
    // We model it by shifting the rarities from 'rare' upward.
    const rb = getActiveRarityBias(applied);
    const rarityBias: Partial<
      Record<
        "common" | "uncommon" | "rare" | "epic" | "legendary" | "unique",
        number
      >
    > = {
      rare: rb,
      epic: rb * 0.7,
      legendary: rb * 0.2,
      unique: rb * 0.1,
    };
    this.lootSystem.setLootContext({
      dropRate: base + plunder,
      rarityBias,
    });
  }

  /**
   * Most enemies alive at once: 20 base + 1 per 2 player levels (highest in
   * the room), times enemies per zone and party size, up to MAX_ALIVE.
   */
  private getTargetEnemyCount(): number {
    // Base scales with the highest player level; TOTAL scales with the
    // party size so a 4-player lobby faces 4x the enemies of a solo
    // run (see checkSpawnZones).
    const base = 20 + Math.floor(this.getHighestPlayerLevel() / 2);
    return Math.min(GAME_CONFIG.ENEMY.MAX_ALIVE, base * this.perZone());
  }

  /** Enemies one spawn zone raises. With a map bonus it can be a fraction: then some zones raise one more. */
  private perZone(): number {
    return GAME_CONFIG.ENEMY.PER_ZONE * Math.max(1, this.runPartySize) * this.bonus.enemies;
  }

  /** Party size, map modifiers and map bonuses, for an enemy that has just spawned. */
  private prepareEnemy(e: Enemy): void {
    e.toughen(this.partyToughness());
    applyEnemyModifiers(e, this.activeModifiers);
    applyActiveMapStatsToEnemy(e, readAppliedStats(this.state.activeMapStats.values()));
  }

  /** Cards for one shelf of the shop: any skill, and stats better than what the map drops. */
  private shopStock(): CardInstance[] {
    this.refreshLootContext();
    const level = this.getHighestPlayerLevel();
    const run = tierForMapsCleared(this.state.mapsCleared);
    const tier = Math.min(MAX_TIER, Math.max(run, tierForLevel(level)) + SHOP.TIERS_ABOVE);
    return this.chestSystem.roll({ source: "shop", level, tier, count: SHOP.OFFERS[run - 1], first: SHOP.FIRST, others: SHOP.LEAST[run - 1] });
  }

  /** The shop is open to whoever has the windows at the exit open. */
  private shopping(client: Client, deal: (p: Player) => void): void {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.isDead || !this.maps || !this.currentMapStatOffers.has(client.sessionId)) return;
    deal(p);
    client.send("shop", this.shopSystem.view(p));
  }

  /** How much tougher every enemy is for a larger party. */
  private partyToughness(): number {
    return 1 + GAME_CONFIG.ENEMY.HEALTH_PER_EXTRA_PLAYER * (Math.max(1, this.runPartySize) - 1);
  }

  /** Drop a rolled card instance to the ground at the player's position. */
  private dropCardToGround(player: Player, card: CardInstance): GroundCard {
    const gc = new GroundCard();
    gc.card = card;
    gc.skill = card.skill;
    gc.level = card.level;
    gc.x = player.x;
    gc.y = player.y;
    gc.pickupLockUntil = Date.now() + 500;
    this.state.groundCards.set(this.nextGroundCardId(), gc);
    return gc;
  }

  /** Monotonic id counter for dropped ground cards. */
  private groundCardSeq: number = 0;
  private nextGroundCardId(): string {
    this.groundCardSeq += 1;
    return `gc_${Date.now().toString(36)}_${this.groundCardSeq}`;
  }

  /**
   * Pick an enemy type by spawn ratio: 40% tyranid / 30% mechanicus /
   * 20% tau / 10% orck.
   */
  private pickEnemyType(only?: EnemyTypeId[]): EnemyTypeId {
    if (only?.length) return only[Math.floor(Math.random() * only.length)];
    const r = Math.random();
    if (r < 0.4) return "tyranid";
    if (r < 0.55) return "mechanicus"; // halved 30% -> 15%, rest moved to caster
    if (r < 0.7) return "caster"; // 15% (taken from mechanicus)
    if (r < 0.9) return "tau";
    return "orck";
  }

  /**
   * SERVER-AUTHORITATIVE MAP EXIT (per-player picker).
   * When the way is open (`exitUnlocked`), ANY alive player who stands
   * inside the exit zone (on the painted maps for SHOP.EXIT_MS) gets their own
   * map-stat picker (with their own 3 rolled offers). Stepping off
   * the exit closes only THAT player's picker; everyone else's stays
   * open. Picking resolves at the room level: the chosen stat is
   * added to `activeMapStats` and the whole room transitions to the
   * next map. No "wait for everyone" gating.
   */
  private checkMapExit(): void {
    if (this.transitioning) return;
    if (!this.state.exitUnlocked) return;
    const def = MAPS[this.mapId];
    const ex = def.data.exitPoint;
    // Per-player: walk every alive player on the map and toggle
    // their picker individually based on whether they are inside
    // the exit zone right now.
    this.state.players.forEach((p) => {
      // Only gameplay-map, alive players are eligible. Lobby and
      // dead players are skipped entirely (they have no business
      // holding a picker open).
      if (p.currentMapId !== this.mapId) return;
      if (p.isDead) return;
      const inside =
        p.x >= ex.x &&
        p.x <= ex.x + ex.width &&
        p.y >= ex.y &&
        p.y <= ex.y + ex.height;
      const hasOffer = this.currentMapStatOffers.has(p.sessionId);
      if (!inside) this.atExitSince.delete(p.sessionId);
      else if (!hasOffer && this.maps) {
        const since = this.atExitSince.get(p.sessionId) ?? Date.now();
        this.atExitSince.set(p.sessionId, since);
        if (Date.now() - since < SHOP.EXIT_MS) return;
      }
      if (inside && !hasOffer) {
        // Player just stepped onto the exit: roll THEIR OWN set of
        // offers and ship them only to this player's client.
        // tierForLevel uses the highest-level player in the room,
        // so a level-100 player in the party still lifts the
        // offers to tier-5 instead of base-tier for everyone else.
        //
        // Offer count scales with party size: base = 3 per player,
        // multiplied by runPartySize so a 4-player party sees 12
        // offers each (4x the choice of a solo run).
        const tier = tierForLevel(this.getHighestPlayerLevel());
        const partySize = Math.max(1, this.runPartySize);
        const targetCount = 3 * partySize;
        const allRolled: RolledMapStat[] = [];
        while (allRolled.length < targetCount) {
          // The next map may have an altar of its own
          const altar = MAPS[def.next].stage?.boss === WORLD_BOSS;
          allRolled.push(...rollThreeOffers(tier, !!this.maps, altar ? "world_boss" : undefined));
        }
        const serialized = allRolled.map((o, i) => ({
          index: i,
          defId: rolledMapStatId(o),
          goodName: o.good.name,
          badName: o.bad.name,
          goodEffect: o.good.effect,
          badEffect: o.bad.effect,
          goodValue: o.goodValue,
          badValue: o.badValue,
          durationMaps: o.durationMaps,
        }));
        this.currentMapStatOffers.set(p.sessionId, serialized);
        this.mapStatPickersOpen++;
        // Colyseus 0.17: `this.clients` is a ClientArray with a
        // getById(sessionId) lookup (NOT a Map - .get doesn't exist).
        const client = this.clients.getById(p.sessionId);
        if (client) {
          client.send("mapStatOffer", {
            tier,
            offers: serialized,
            playerCount: partySize,
          });
          if (this.maps) client.send("shop", this.shopSystem.view(p));
        }
      } else if (!inside && hasOffer) {
        // Player stepped off the exit (or cancelled): close ONLY
        // their picker. Other players with their own pickers open
        // are untouched.
        this.closeMapStatPicker(p);
      }
    });
  }

  /** Take one player's picker at the exit away. */
  private closeMapStatPicker(p: Player): void {
    if (!this.currentMapStatOffers.delete(p.sessionId)) return;
    this.mapStatPickersOpen--;
    this.clients.getById(p.sessionId)?.send("mapStatCancelled", {});
  }

  /**
   * Apply the picked map stat to the room and trigger the transition.
   * Called when a player sends message 20.
   */
  private pickMapStatAndTransition(
    client: { sessionId: string },
    offerIndex: number,
  ): void {
    if (this.transitioning) return;
    // Per-player offers: each player's own 3 rolled offers, keyed by
    // their sessionId (not a shared "__shared__" key anymore).
    const offers = this.currentMapStatOffers.get(client.sessionId);
    // -1 = "no mods" (transition without applying a stat).
    // Otherwise: validate the index is in range.
    if (offerIndex !== -1) {
      if (!offers || offerIndex < 0 || offerIndex >= offers.length) return;
    }
    const offer = offerIndex === -1 ? null : offers![offerIndex];

    // Key of the newly picked stat (empty when "no mods"). Used below
    // to skip it during the duration decrement.
    let newStatKey = "";

    // Add the picked stat to the room's active list (if any).
    if (offer) {
      const stat = new MapStat();
      stat.defId = offer.defId;
      stat.goodName = offer.goodName;
      stat.badName = offer.badName;
      stat.goodEffect = offer.goodEffect;
      stat.badEffect = offer.badEffect;
      stat.goodValue = offer.goodValue;
      stat.badValue = offer.badValue;
      stat.durationMaps = offer.durationMaps;
      // Pick a key that won't collide if an earlier stat just expired.
      // We use Date.now() + a random suffix so two picks in the same
      // tick don't overwrite each other, and post-expiration picks
      // never reuse a stale id.
      newStatKey = `stat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      this.state.activeMapStats.set(newStatKey, stat);
      console.log(
        `[MAPSTAT] Added ${newStatKey}: ${stat.goodName}+${stat.badName} dur=${stat.durationMaps}`,
      );
      this.broadcast("mapStatPicked", {
        pickerId: client.sessionId,
        defId: offer.defId,
        goodName: offer.goodName,
        badName: offer.badName,
        goodValue: offer.goodValue,
        badValue: offer.badValue,
        durationMaps: offer.durationMaps,
      });
    } else {
      this.broadcast("mapStatPicked", {
        pickerId: client.sessionId,
        defId: "none",
        goodName: "(no mods)",
        badName: "",
        goodValue: 0,
        badValue: 0,
        durationMaps: 0,
      });
    }
    this.currentMapStatOffers.clear();
    this.mapStatPickersOpen = 0;

    // ---- Decrement remaining duration on PRE-EXISTING stats only ----
    // The stat picked just now (if any) counts the NEXT map as its
    // first, so it must NOT be decremented (identified by the unique
    // statKey captured above). Stats whose timer hits 0 expire
    // immediately (and won't affect the next map).
    const expired: string[] = [];
    this.state.activeMapStats.forEach((st, sid) => {
      if (sid === newStatKey) return; // skip the newly picked one
      st.durationMaps -= 1;
      if (st.durationMaps <= 0) expired.push(sid);
    });
    for (const sid of expired) this.state.activeMapStats.delete(sid);
    // One more map cleared -> the next picker tier scales up.
    this.state.mapsCleared += 1;

    // ---- Everyone is on the exit: transition now ----
    this.transitioning = true;
    // A world boss is only ever met in his own domain
    const nextMapId = offer?.goodEffect === "world_boss" ? WORLD_BOSS_MAP : MAPS[this.mapId].next;
    const modLabel = offer ? `${offer.goodName}+${offer.badName}` : "(no mods)";
    console.log(
      `[MAP] Exit picked ${modLabel} — transitioning ${this.mapId} -> ${nextMapId}`,
    );

    // Transition XP reward (was client-driven message 5). map2 -> map1
    // awards 1000 XP, map1 -> map2 awards 500 XP (previous behavior).
    const transitionXp = this.mapId === "map2" ? 1000 : 500;
    this.state.players.forEach((p) => {
      if (!p.isDead) p.addXp(transitionXp);
    });

    // Tell clients to swap maps (they rebuild tilemap + entities locally).
    this.broadcast("mapTransition", { from: this.mapId, to: nextMapId });

    // Swap all per-map state + systems (initMap resets `transitioning`).
    this.initMap(nextMapId);
  }

  /**
   * Spawn one enemy at the center of each spawn zone the FIRST time any
   * player's viewport touches it. Each zone spawns exactly once.
   */
  private checkSpawnZones(): void {
    // Spawn grace: block all zone spawning during the grace period.
    if (Date.now() < this.state.spawnGraceUntil) return;
    const zones = MAPS[this.mapId].data.enemySpawnZones;
    if (zones.length === 0 || this.viewports.size === 0) return;
    const enemyLevel = this.getHighestPlayerLevel();
    for (let i = 0; i < zones.length; i++) {
      if (this.spawnedZones.has(i)) continue;
      const z = zones[i];
      let touched = false;
      for (const vp of this.viewports.values()) {
        if (
          vp.x < z.x + z.width &&
          vp.x + vp.w > z.x &&
          vp.y < z.y + z.height &&
          vp.y + vp.h > z.y
        ) {
          touched = true;
          break;
        }
      }
      if (touched) {
        // Too many alive already: this zone waits, so its enemies are
        // late but never missing.
        if (this.state.enemies.size >= this.getTargetEnemyCount()) return;
        // Each zone spawns PER_ZONE enemies per player. One with a chest
        // raises the chest's guards instead, in a ring around it.
        const guards = this.chestSystem.guardsOf(i);
        const many = guards ? guards.length * Math.max(1, this.runPartySize) * this.bonus.enemies : this.perZone();
        const spawns = Math.floor(many + Math.random());
        if (guards) {
          this.refreshLootContext();
          this.chestSystem.fill(i, enemyLevel, this.runPartySize);
        }
        const turn = Math.random() * Math.PI * 2;
        for (let s = 0; s < spawns; s++) {
          const at = this.mapSystem.reach(
            z.x + z.width / 2,
            z.y + z.height / 2,
            turn + (s / spawns) * Math.PI * 2,
            guards ? 80 + (s % 2) * 40 : spawns < 2 ? 0 : 22 + spawns * 6 + (s % 2) * 24,
            16,
          );
          const spawnId = this.enemySystem.spawn(
            guards ? guards[s % guards.length] : this.pickEnemyType(z.enemies),
            at.x,
            at.y,
            enemyLevel,
          );
          const spawnedEnemy = this.state.enemies.get(spawnId);
          if (spawnedEnemy) {
            this.prepareEnemy(spawnedEnemy);
            // Loot roll: may attach a modded card to this enemy.
            this.refreshLootContext();
            const card = this.lootSystem.rollEnemyCard(spawnedEnemy);
            if (card) spawnedEnemy.card = card;
          }
        }
        this.spawnedZones.add(i);
        this.state.zonesDone.push(i);
      }
    }
  }

  /**
   * Award XP for a killed enemy.
   * The killer (last attacker) gets 100% XP.
   * Other players who damaged the enemy get 50% XP each.
   * Falls back to equal split if no damage was tracked.
   */
  private awardKillXp(enemy: Enemy): void {
    enemy.xpReward = Math.round(enemy.xpReward * this.bonus.xp);
    const trackers = enemy.damageTrackers;
    if (trackers.size === 0) {
      // No damage tracked — split among all alive players.
      let alive = 0;
      this.state.players.forEach((p) => {
        if (!p.isDead) alive++;
      });
      if (alive > 0) {
        const share = Math.floor(enemy.xpReward / alive);
        this.state.players.forEach((p) => {
          if (!p.isDead) p.addXp(share);
        });
      }
      return;
    }

    // Find the killer: the player who dealt the most damage.
    let killerId: string | null = null;
    let maxDmg = 0;
    for (const [pid, dmg] of trackers) {
      if (dmg > maxDmg) {
        maxDmg = dmg;
        killerId = pid;
      }
    }

    // Killer gets 100%.
    if (killerId) {
      const killer = this.state.players.get(killerId);
      if (killer && !killer.isDead) {
        killer.addXp(enemy.xpReward);
        if (this.bonus.killHeal) killer.heal(killer.maxHealth * this.bonus.killHeal);
      }
    }

    // Other damagers get 50%.
    const halfXp = Math.floor(enemy.xpReward * 0.5);
    for (const pid of trackers.keys()) {
      if (pid === killerId) continue;
      const teammate = this.state.players.get(pid);
      if (teammate && !teammate.isDead) {
        teammate.addXp(halfXp);
      }
    }
  }

  /** Remove dead enemies from state. */
  private cleanupDeadEnemies(): void {
    const dead: string[] = [];
    this.state.enemies.forEach((enemy, id) => {
      if (enemy.isDead) dead.push(id);
    });
    for (const id of dead) {
      const enemy = this.state.enemies.get(id);
      if (enemy) {
        // Award XP: killer gets 100%, other damagers get 50%.
        this.awardKillXp(enemy);
        this.goldSystem.drop(enemy, this.runPartySize);
        // Loot drop: uncommon+ cards drop to the ground.
        // An elite bursts like a chest instead, and a boss leaves one.
        if (enemy.isElite || enemy.boss) this.refreshLootContext();
        if (enemy.boss) this.chestSystem.leave(enemy, this.runPartySize, tierForMapsCleared(this.state.mapsCleared));
        else if (enemy.isElite) this.chestSystem.burst(enemy, this.runPartySize, () => this.nextGroundCardId());
        else this.lootSystem.dropOnDeath(enemy, () => this.nextGroundCardId());
        // Kill bookkeeping: elite threshold + exit unlock.
        this.onEnemyKilled(enemy, id);
      }
      // Despawn any slams/projectiles owned by this enemy.
      if (this.enemySystem) this.enemySystem.cleanupOnEnemyDeath(id);
      this.state.enemies.delete(id);
    }
  }

  /**
   * Kill bookkeeping. Two elites (ELITE.TO_LEAVE) open the exit on every map,
   * and so does any boss. Other kills count towards the next elite, also while
   * one is alive: zone enemies never come back, so none may be wasted.
   */
  private onEnemyKilled(enemy: Enemy, id: string): void {
    if (enemy.boss) {
      this.bossSystem.fell(id);
      this.state.exitUnlocked = true;
      console.log(`[BOSS] ${enemy.title} defeated`);
      return;
    }
    if (enemy.isElite) {
      this.state.eliteAlive = false;
      if (++this.state.elitesKilled >= this.state.elitesToLeave) this.state.exitUnlocked = true;
      console.log(`[ELITE] Elite defeated (${this.state.elitesKilled} of ${this.state.elitesToLeave} to leave)`);
      // Kills made meanwhile may already be enough for the next one
      this.maybeSpawnElite();
      return;
    }
    this.enemiesKilled++;
    this.state.eliteKills = this.enemiesKilled;
    this.maybeSpawnElite();
  }

  /**
   * Kills that bring out the elite. Based on the map's ACTUAL spawnable pool
   * (enemies per zone times zones, which never respawn) - NOT getTargetEnemyCount(),
   * which can exceed the pool on maps with few zones (e.g. map2's 15 zones
   * vs a 20+ target), making the elite unreachable and locking the exit.
   */
  private eliteKillThreshold(): number {
    return Math.ceil(
      MAPS[this.mapId].data.enemySpawnZones.length *
        this.perZone() *
        GAME_CONFIG.ELITE.SPAWN_KILL_THRESHOLD *
        this.bonus.eliteKills,
    );
  }

  /**
   * Spawn an ELITE enemy once players have killed enough since the last
   * one. Only one is alive at a time. The elite is a random type drawn from
   * the normal enemy pool, ELITE.LEVEL_BONUS levels above the highest
   * player, with +20% HP/shield and double XP on top of that. It spawns
   * at the center of a random enemy spawn zone.
   */
  private maybeSpawnElite(): void {
    if (this.state.eliteAlive) return;
    const zones = MAPS[this.mapId].data.enemySpawnZones;
    if (zones.length === 0) return;
    // The number the players see: somebody joining late does not move it
    if (this.enemiesKilled < this.state.eliteKillsNeeded) return;
    const zone = zones[Math.floor(Math.random() * zones.length)];
    const eliteLevel =
      this.getHighestPlayerLevel() + GAME_CONFIG.ELITE.LEVEL_BONUS;
    const spawnId = this.enemySystem.spawn(
      this.pickEnemyType(zone.enemies),
      zone.x + zone.width / 2,
      zone.y + zone.height / 2,
      eliteLevel,
    );
    const elite = this.state.enemies.get(spawnId);
    if (!elite) return;
    elite.toughen(this.partyToughness());
    elite.makeElite(
      GAME_CONFIG.ELITE.HP_SHIELD_BONUS,
      GAME_CONFIG.ELITE.XP_MULTIPLIER,
      GAME_CONFIG.ELITE.SIZE_MULTIPLIER,
    );
    // Elites always carry a card (no spawn-with-card gate), maybe of a skill only elites have.
    this.refreshLootContext();
    const eliteCard = this.lootSystem.rollEnemyCardForced(elite);
    if (eliteCard) elite.card = eliteCard;
    applyEnemyModifiers(elite, this.activeModifiers);
    applyActiveMapStatsToEnemy(
      elite,
      readAppliedStats(this.state.activeMapStats.values()),
    );
    this.state.eliteAlive = true;
    this.enemiesKilled = this.state.eliteKills = 0;
    console.log(
      `[ELITE] Spawned elite ${elite.typeId} (level ${elite.level}) at ` +
        `(${Math.round(elite.x)}, ${Math.round(elite.y)})`,
    );
  }

  /** A player with the bonuses of the card in this slot. */
  private casterOf(p: Player, slot: number, skill: SkillId, level: number): Caster {
    return {
      id: p.sessionId, faction: "player", x: p.x, y: p.y, attack: p.attack,
      power: p.damageMultiplier * p.slotDamageBonus(slot),
      critRate: skillCritRate(skill, level, p.critRate) + p.slotCritRateBonus(slot),
      critDamage: p.critDamage + p.slotCritDamageBonus(slot),
    };
  }

  // ============================================================
  // MESSAGE HANDLERS
  // ============================================================

  messages = {
    // Movement input
    0: (client: Client, input: InputData) => {
      const player = this.state.players.get(client.sessionId);
      if (player) player.inputQueue.push(input);
    },

    // Cast the card in a HUD slot. { slot: 0..4, angle }. hold: the key stays down, which makes a shield bash run first
    1: (client: Client, msg: { slot: number; angle: number; hold?: boolean }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const slot = msg?.slot | 0;
      if (slot < 0 || slot >= NUM_CARD_SLOTS) return;
      // The slot IS the skill trigger: cast its card with ITS mods.
      const card = player.slotCard(slot);
      if (!card) return; // empty slot — nothing to cast
      const skill = card.skill as SkillId;
      // THIS card's own level — duplicates never share cast power.
      const level = Math.max(1, Math.floor(card.level || 1));
      if (!player.isSlotReady(slot)) {
        // A held key asks a little early: it goes off the moment the slot is ready, however slow the line is
        if (player.slotWait(slot) <= EARLY_CAST) player.queued[slot] = () => this.messages[1](client, msg);
        return;
      }
      if (player.charge) return; // both hands are on the shield

      if (skill === "heal") {
        if (this.healSystem.castPlayerHeal(player, slot)) player.startSlotCooldown(slot, healCooldown(level));
        return;
      }

      if (skill === "bolter") {
        const fired = this.projectileSystem.castBolter(
          client.sessionId,
          "player",
          player.x,
          player.y,
          msg.angle,
          player.attack,
          level,
          player.damageMultiplier * player.slotDamageBonus(slot),
          skillCritRate("bolter", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
        );
        if (fired) {
          player.startSlotCooldown(slot, SKILL_DEFS.bolter.cooldown);
        }
      } else if (skill === "claw") {
        this.clawSystem.castClaw(
          client.sessionId,
          "player",
          player.x,
          player.y,
          msg.angle,
          player.attack,
          level,
          player.damageMultiplier * player.slotDamageBonus(slot),
          10,
          skillCritRate("claw", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
        );
        player.startSlotCooldown(slot, SKILL_DEFS.claw.cooldown);
      } else if (skill === "slam") {
        this.slamSystem.castSlam(
          client.sessionId,
          "player",
          player.x,
          player.y,
          msg.angle,
          level,
          player.attack,
          player.damageMultiplier * player.slotDamageBonus(slot),
          skillCritRate("slam", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
          player.slotRadiusMult(slot),
        );
        player.startSlotCooldown(slot, SKILL_DEFS.slam.cooldown);
      } else if (skill === "pulse") {
        this.pulseSystem.castPlayerPulse(
          player,
          client.sessionId,
          level,
          skillCritRate("pulse", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
          player.slotRadiusMult(slot),
          player.damageMultiplier * player.slotDamageBonus(slot) * player.slotUniqueDamageMult(slot),
        );
        player.startSlotCooldown(slot, pulseCooldown(level));
      } else if (skill === "shock") {
        this.shockSystem.castPlayerShock(
          player,
          client.sessionId,
          level,
          skillCritRate("shock", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
          msg.angle,
          player.damageMultiplier * player.slotDamageBonus(slot),
        );
        player.startSlotCooldown(slot, SKILL_DEFS.shock.baseCooldown);
      } else if (skill === "dash") {
        this.dashSystem.castPlayerDash(
          player,
          client.sessionId,
          level,
          msg.angle,
          skillCritRate("dash", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
          player.damageMultiplier * player.slotDamageBonus(slot),
        );
        player.startSlotCooldown(slot, dashCooldown(level));
      } else if (skill === "vortex") {
        this.vortexSystem.castVortex(
          client.sessionId,
          "player",
          player.x,
          player.y,
          msg.angle,
          level,
          player.attack,
          player.damageMultiplier,
          skillCritRate("vortex", level, player.critRate) +
            player.slotCritRateBonus(slot),
          player.critDamage + player.slotCritDamageBonus(slot),
          player.slotRadiusMult(slot),
          player.slotDamageBonus(slot) * player.slotUniqueDamageMult(slot),
        );
        player.startSlotCooldown(slot, SKILL_DEFS.vortex.cooldown);
      } else if (skill === "sword") {
        this.swordSystem.cast(this.casterOf(player, slot, skill, level), msg.angle, level);
        player.startSlotCooldown(slot, SWORD.cooldown);
      } else if (skill === "bash") {
        const by = this.casterOf(player, slot, skill, level);
        if (msg.hold && bashCanCharge(level)) this.bashSystem.charge(player, by, msg.angle, level);
        else this.bashSystem.cast(by, msg.angle, level);
        player.startSlotCooldown(slot, BASH.cooldown);
      } else if (skill === "servo") {
        if (this.servoSystem.castPlayer(this.casterOf(player, slot, skill, level), msg.angle, level)) player.startSlotCooldown(slot, SERVO.cooldown);
        else client.send("noTarget", { slot });
      } else if (skill === "shield") {
        // Shield has no active cast — it's a passive equipped card.
        return;
      }
    },

    // Upgrade a skill (debug "0" key). { skill }
    2: (client: Client, msg: { skill: SkillId }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const skill = msg.skill;
      const cur = player.getSkillLevel(skill);
      if (cur <= 0) {
        // Not owned — can only be gained by equipping a card now.
        return;
      } else if (cur < MAX_SKILL_LEVEL) {
        player.upgradeSkill(skill);
      }
    },

    // Viewport rect { x, y, w, h } — the client's camera world view.
    3: (
      client: Client,
      msg: { x: number; y: number; w: number; h: number },
    ) => {
      this.viewports.set(client.sessionId, msg);
    },

    // Respawn request (player pressed Respawn button).
    4: (client: Client, _msg: any) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      // In the lobby era: "respawn" means "send me back to the lobby".
      // The server already auto-teleports a dead player to the lobby in
      // fixedTick(), so this handler is mostly defensive - it lets the
      // client force a teleport if it gets stuck on the death screen
      // for any reason. It works whether the player is currently on a
      // gameplay map (dead or alive - no-op for alive) or already in
      // the lobby (no-op).
      if (player.currentMapId === "lobby") return;
      this.sendPlayerToLobby(player);
      // The run may now be over (this was the last player on the map).
      this.endRunIfNeeded();
    },

    // (5 was "map transition XP" — transitions are now fully
    // server-authoritative; see checkMapExit(). Number reserved.)

    // ---- Spend skill point on a stat upgrade ----
    6: (client: Client, msg: { stat: string }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.skillPoints <= 0) return;
      if (msg?.stat !== "shield") {
        player.raiseStat(msg?.stat);
        return;
      }
      // Faster recovery, NOT more shield: that grows with the level by itself.
      if (player.shieldCardLevel >= Player.MAX_SHIELD_CARD_LEVEL) return;
      player.upgradeShieldSlot();
      player.skillPoints -= 1;
    },

    // ---- Spend skill point on ONE card upgrade ----
    // msg: { slot } preferred (the CARD is upgraded, not the skill —
    // duplicates in other slots keep their own level). Legacy { skill }
    // still works: it upgrades the FIRST slot holding that skill.
    7: (client: Client, msg: { slot?: number; skill?: SkillId }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.skillPoints <= 0) return;
      let slot = typeof msg?.slot === "number" ? msg.slot | 0 : -1;
      if (slot < 0 || slot >= NUM_CARD_SLOTS || !player.hasSlotCard(slot)) {
        // Legacy fallback: first slot with the named skill.
        const skill = msg?.skill as SkillId | undefined;
        if (!skill) return;
        slot = player.firstSlotWithSkill(skill);
        if (slot < 0) return;
      }
      const card = player.slotCard(slot);
      if (!card || card.level >= MAX_SKILL_LEVEL) return;
      if (player.upgradeSlotCard(slot)) {
        player.skillPoints -= 1;
      }
    },

    // ---- Test: grant a skill point (debug key 9) ----
    8: (client: Client, _msg: any) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      player.skillPoints += 1;
      console.log(
        `Player ${client.sessionId} granted test skill point (total: ${player.skillPoints})`,
      );
    },

    // ---- Debug: force a level-up (press 0) ----
    9: (client: Client, _msg: any) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      player.addXp(player.xpToLevelUp);
      console.log(
        `Player ${client.sessionId} forced level-up (now level ${player.level})`,
      );
    },

    // ---- Batch upgrade from the C tab (SAVE button) ----
    // Applies ALL of a player's pending point allocations in one shot,
    // after the single confirmation popup. Caps (PLAYER_STATS.POINT_CAPS,
    // shield card L10, card L10) hold here: points above them are kept.
    // msg: {
    //   stats:    { [statId]: count, ... }   // health/attack/defence/critRate/critDamage/moveSpeed
    //   shieldLevels: number                  // shield card slot upgrades
    //   cards:    { slot: number, levels: number }[]   // per HUD slot
    // }
    21: (
      client: Client,
      msg: {
        stats?: Record<string, number>;
        shieldLevels?: number;
        cards?: { slot: number; levels: number }[];
      },
    ) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;

      // ---- Count requested points ----
      let requested = 0;
      const stats = msg?.stats ?? {};
      for (const v of Object.values(stats)) {
        if (typeof v === "number" && v > 0) requested += v;
      }
      const shieldReq = Math.max(0, Math.floor(msg?.shieldLevels ?? 0));
      requested += shieldReq;
      const cards = Array.isArray(msg?.cards) ? msg.cards : [];
      for (const c of cards) {
        if (c && typeof c.levels === "number" && c.levels > 0)
          requested += c.levels;
      }
      // Not enough skill points -> reject the whole batch.
      if (requested <= 0) return;
      if (requested > player.skillPoints) return;

      // ---- Apply stat upgrades ----
      for (const [stat, raw] of Object.entries(stats)) {
        const count = Math.max(0, Math.floor(raw ?? 0));
        // Pays for itself, and stops at a cap
        for (let i = 0; i < count; i++) if (!player.raiseStat(stat)) break;
      }

      // ---- Apply shield slot upgrades (cap at MAX_SHIELD_CARD_LEVEL = 10) ----
      for (let i = 0; i < shieldReq; i++) {
        if (player.shieldCardLevel >= Player.MAX_SHIELD_CARD_LEVEL) break;
        player.upgradeShieldSlot();
        player.skillPoints--;
      }

      // ---- Apply per-slot card upgrades (each card caps at level 10) ----
      for (const c of cards) {
        const slot = (c?.slot ?? -1) | 0;
        const levels = Math.max(0, Math.floor(c?.levels ?? 0));
        if (slot < 0 || slot >= NUM_CARD_SLOTS || levels <= 0) continue;
        for (let i = 0; i < levels; i++) {
          if (!player.upgradeSlotCard(slot)) break; // already at card L10
          player.skillPoints--;
        }
      }

      console.log(
        `[UPGRADE] ${client.sessionId} applied batch (${requested} SP asked) ` +
          `stats=${JSON.stringify(stats)} shield=${shieldReq} cards=${JSON.stringify(cards)}`,
      );
    },

    // ---- Drop the card in a HUD slot to the ground ----
    // msg: { slot: number }
    10: (client: Client, msg: { slot: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const slot = msg?.slot | 0;
      if (slot < 0 || slot >= NUM_CARD_SLOTS) return;
      // Empty slot: nothing to drop, no-op (fixes the "empty card drop" bug).
      if (!player.hasSlotCard(slot)) return;
      const card = player.clearSlotCard(slot);
      if (!card) return;
      this.dropCardToGround(player, card);
      console.log(
        `[GROUND] ${client.sessionId} dropped slot ${slot} (${card.skill} ` +
          `L${card.level}) at (${Math.round(player.x)}, ${Math.round(player.y)})`,
      );
    },

    // ---- Pick up a ground card into a HUD slot ----
    // msg: { cardId: string, slot: number }
    // The picked card lands EXACTLY in `slot` — no shifting. The
    // previous occupant of that slot (if any) drops to the ground at the
    // player's feet. Reordering/shifting is a separate drag-only action
    // (message 13), never a side effect of equipping from the ground.
    // With `stash` the replaced card goes to the bag while there is room.
    11: (client: Client, msg: { cardId: string; slot: number; stash?: boolean }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const gc = this.state.groundCards.get(msg?.cardId ?? "");
      if (!gc) return;
      if (Date.now() < gc.pickupLockUntil) return;
      const slot = msg?.slot | 0;
      if (slot < 0 || slot >= NUM_CARD_SLOTS) return;
      const card = gc.card;
      if (!card || !card.skill) return;
      // Equip into the exact slot; the replaced card (if any) drops.
      const old = player.setSlotCard(slot, card);
      const bag = old && msg.stash ? player.firstEmptyInventory() : -1;
      if (old && bag >= 0) player.setInventoryCard(bag, old);
      else if (old) this.dropCardToGround(player, old);
      // Remove from the ground.
      this.state.groundCards.delete(msg.cardId);
      console.log(
        `[GROUND] ${client.sessionId} picked up ${card.skill} L${card.level} ` +
          `into slot ${slot}` +
          (old ? ` (${bag >= 0 ? "stashed" : "dropped"} ${old.skill} L${old.level})` : ""),
      );
    },

    // ---- Move (re-drop) a grabbed ground card to a new map position ----
    // msg: { cardId: string, x: number, y: number }
    12: (client: Client, msg: { cardId: string; x: number; y: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const card = this.state.groundCards.get(msg?.cardId ?? "");
      if (!card) return;
      if (!msg || typeof msg.x !== "number" || typeof msg.y !== "number")
        return;
      // Reach: 3 tiles (~160px) from the player.
      const dx = msg.x - player.x;
      const dy = msg.y - player.y;
      if (dx * dx + dy * dy > 160 * 160) return;
      // Clamp to map bounds so the card never leaves the map.
      const map = MAPS[this.mapId].data;
      card.x = Math.max(16, Math.min(map.widthPx - 16, msg.x));
      card.y = Math.max(16, Math.min(map.heightPx - 16, msg.y));
      card.pickupLockUntil = Date.now() + 500; // re-arm pickup grace
    },

    // ---- Reorder the card in one HUD slot to another slot ----
    // msg: { from: number, to: number }
    // The dragged card lands in 'to'; the cards between shift by one to
    // fill the freed slot (no swap: untouched cards keep their order).
    13: (client: Client, msg: { from: number; to: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const from = msg?.from | 0;
      const to = msg?.to | 0;
      if (from === to) return;
      player.moveSlotCard(from, to);
    },
    // ---- Store the HUD card of slot X into inventory slot Y ----
    // msg: { slot: number, inv: number }
    14: (client: Client, msg: { slot: number; inv: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const slot = msg?.slot | 0;
      const inv = msg?.inv | 0;
      if (slot < 0 || slot >= NUM_CARD_SLOTS) return;
      if (inv < 0 || inv >= NUM_INVENTORY_SLOTS) return;
      const card = player.slotCard(slot);
      if (!card) return;
      // Target inventory slot occupied: refuse (no silent card loss).
      if (player.hasInventoryCard(inv)) return;
      player.setInventoryCard(inv, player.clearSlotCard(slot)!);
    },

    // ---- Take a card from inventory slot X into HUD slot Y ----
    // msg: { inv: number, slot: number }
    15: (client: Client, msg: { inv: number; slot: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const inv = msg?.inv | 0;
      const slot = msg?.slot | 0;
      if (inv < 0 || inv >= NUM_INVENTORY_SLOTS) return;
      if (slot < 0 || slot >= NUM_CARD_SLOTS) return;
      const card = player.inventoryCard(inv);
      if (!card) return;
      // Equip into that HUD slot; the displaced HUD card (if any)
      // lands in the freed inventory slot - no card is ever lost.
      const displaced = player.setSlotCard(slot, card);
      player.clearInventoryCard(inv);
      if (displaced) player.setInventoryCard(inv, displaced);
      console.log(
        `[INVENTORY] ${client.sessionId} equipped ${card.skill} L${card.level} from inv ${inv} into slot ${slot}`,
      );
    },

    // ---- Drop an inventory card to the ground ----
    // msg: { inv: number }
    16: (client: Client, msg: { inv: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const inv = msg?.inv | 0;
      if (inv < 0 || inv >= NUM_INVENTORY_SLOTS) return;
      const card = player.clearInventoryCard(inv);
      if (!card) return;
      this.dropCardToGround(player, card);
      console.log(
        `[INVENTORY] ${client.sessionId} dropped ${card.skill} L${card.level} from inv ${inv}`,
      );
    },

    // ---- Pick a ground card up into the inventory ----
    // msg: { cardId: string, inv: number }
    17: (client: Client, msg: { cardId: string; inv: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const gc = this.state.groundCards.get(msg?.cardId ?? "");
      if (!gc) return;
      if (Date.now() < gc.pickupLockUntil) return;
      const inv = msg?.inv | 0;
      if (inv < 0 || inv >= NUM_INVENTORY_SLOTS) return;
      const card = gc.card;
      if (!card || !card.skill) return;
      // Pickup should NEVER silently fail — if the target inventory slot
      // is occupied, drop the old card to the ground and equip the new
      // one in its place (swap semantics). Same rule as HUD pickup (11).
      if (player.hasInventoryCard(inv)) {
        const old = player.clearInventoryCard(inv);
        if (old) this.dropCardToGround(player, old);
      }
      player.setInventoryCard(inv, card);
      this.state.groundCards.delete(msg.cardId);
      console.log(
        `[INVENTORY] ${client.sessionId} stashed ${card.skill} L${card.level} into inv ${inv}`,
      );
    },

    // ---- Reorder inside the inventory ----
    // msg: { from: number, to: number } (insert-shift into empty,
    // swap when both slots hold cards)
    18: (client: Client, msg: { from: number; to: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const from = msg?.from | 0;
      const to = msg?.to | 0;
      if (from === to) return;
      if (from < 0 || to < 0) return;
      if (from >= NUM_INVENTORY_SLOTS || to >= NUM_INVENTORY_SLOTS) return;
      if (player.hasInventoryCard(to) && player.hasInventoryCard(from)) {
        player.swapInventoryCards(from, to);
      } else {
        player.moveInventoryCard(from, to);
      }
    },

    // ---- Swap HUD slot card <-> inventory slot card ----
    // msg: { slot: number, inv: number }
    19: (client: Client, msg: { slot: number; inv: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.isDead) return;
      const slot = msg?.slot | 0;
      const inv = msg?.inv | 0;
      if (slot < 0 || slot >= NUM_CARD_SLOTS) return;
      if (inv < 0 || inv >= NUM_INVENTORY_SLOTS) return;
      const invCard = player.inventoryCard(inv);
      const hudCard = player.slotCard(slot);
      // Nothing to swap: plain take-out / put-in handled by 14/15.
      if (!invCard && !hudCard) return;
      if (invCard && hudCard) {
        player.setInventoryCard(inv, player.setSlotCard(slot, invCard)!);
      } else if (invCard && !hudCard) {
        player.setSlotCard(slot, player.clearInventoryCard(inv)!);
      } else if (!invCard && hudCard) {
        player.setInventoryCard(inv, player.clearSlotCard(slot)!);
      }
    },

    // ---- Pick one of the map-stat offers (sent at the exit picker) ----
    // msg: { index: number } (0..2 into the per-player offer list)
    20: (client: Client, msg: { index: number }) => {
      this.pickMapStatAndTransition(client, msg?.index | 0);
    },

    // ---- Lobby: player pressed "Play" (clicked the Play polygon) ----
    // msg: {}  (no payload). Starts a NEW RUN for the whole lobby group:
    // every player currently in the lobby is teleported to the (fresh)
    // gameplay map together.
    //
    // Three scenarios this handler distinguishes:
    //
    //   (a) GROUP press — 2+ lobby players. The press waits until the
    //       current run ends (so the new group doesn't split the
    //       existing run-in-progress).
    //
    //   (b) LATE JOIN — exactly 1 lobby player, BUT a run is currently
    //       active with other players on the map. The lobby player is
    //       teleported straight onto the active map so they can join
    //       the existing group (this is the bug-fix: previously the
    //       late joiner was spun off into a separate solo room and
    //       could never see/touch the group's map-stat picker).
    //
    //   (c) TRULY SOLO press — exactly 1 lobby player AND no one else
    //       is on the map (run ended or freshly created room). Spin
    //       up a brand new GameRoom via matchMaker so the solo player
    //       gets their own clean run with no cross-talk.
    22: (client: Client, _msg: any) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      if (player.currentMapId !== "lobby") return;
      if (this.state.runInProgress) {
        // Count how many players are still in THIS room's lobby AND on
        // the active gameplay map. The lobby count alone is misleading
        // because the FIRST player to press Play already left the
        // lobby - they are now on the map, mid-run, and a late-joining
        // second player should join THEM, not spin off into a solo room.
        let lobbyCount = 0;
        let onMapCount = 0;
        this.state.players.forEach((p) => {
          if (p.currentMapId === "lobby") lobbyCount++;
          else if (p.currentMapId === this.mapId && !p.isDead) onMapCount++;
        });
        if (lobbyCount >= 2) {
          // (a) Group press while a run is active: must wait for it to
          // finish. Tell the client so its status text can show this.
          client.send("playRejected", { reason: "run_in_progress" });
          return;
        }
        if (onMapCount > 0) {
          // (b) Late join: drop the player straight onto the active
          // map so they share the same exit, picker, and map-stat
          // offers as the rest of the group. No solo redirect, no
          // duplicate room.
          this.joinExistingRun(player);
          return;
        }
        // (c) Solo press while a run is in progress but no one is on
        // the map (e.g. everyone died and runInProgress hasn't been
        // cleared yet). Spin up a fresh GameRoom for this player.
        void this.spawnSoloRunFor(client);
        return;
      }
      this.startRun();
    },

    // Load out: the starter cards picked in the lobby. { skills: 5 different ones }
    23: (client: Client, msg: { skills: unknown }) => {
      const player = this.state.players.get(client.sessionId);
      const picked = readLoadout(msg?.skills);
      if (!player || !picked || player.currentMapId !== "lobby") return;
      player.loadout = picked;
      dealStarterCards(player, true);
      player.recomputeSkillLevels();
      player.recomputeShield();
    },

    // Interaction button: raise the Aegis over a knocked teammate close by.
    24: (client: Client, _msg: any) => {
      const player = this.state.players.get(client.sessionId);
      if (player && player.currentMapId === this.mapId) this.reviveSystem.raise(player);
    },

    // The shop at the exit. Each answers with "shop".
    // Sell an inventory card. { inv }
    25: (client: Client, msg: { inv: number | number[] }) => this.shopping(client, (p) => this.shopSystem.sell(p, msg?.inv)),
    // Buy a card into the inventory. { index }
    26: (client: Client, msg: { index: number }) => this.shopping(client, (p) => this.shopSystem.buy(p, msg?.index)),
    // New cards on the shelf, for gold.
    27: (client: Client, _msg: any) => this.shopping(client, (p) => this.shopSystem.reroll(p)),
    // Change gold into XP, as far as the next level.
    28: (client: Client, _msg: any) => this.shopping(client, (p) => this.shopSystem.learn(p)),

    // Interaction button on an altar: call its boss.
    29: (client: Client, _msg: any) => {
      const player = this.state.players.get(client.sessionId);
      if (player && player.currentMapId === this.mapId) this.bossSystem.summon(player);
    },

    // The client loads the next map ({ on: true }), or has it on screen ({ on: false }).
    // ---- What time is it here? Cooldowns and timers are times of this clock ----
    31: (client: Client, msg: { at: number }) => client.send("clock", { at: msg?.at, time: Date.now() }),

    30: (client: Client, msg: any) => {
      const player = this.state.players.get(client.sessionId);
      const on = !!msg?.on;
      if (!player || on === player.loadingUntil > 0) return;
      // A client that never answers is safe for a while, not for ever
      player.loadingUntil = on ? Date.now() + LOADING_MS : 0;
      player.invincibleUntil = Date.now() + (on ? LOADING_MS : 1500);
      // What it saw on the last map must not raise enemies on this one
      if (on) this.viewports.delete(client.sessionId);
      else if (player.currentMapId === this.mapId && this.state.enemies.size === 0) this.state.spawnGraceUntil = Math.max(this.state.spawnGraceUntil, Date.now() + 3000);
    },
  };

  // ============================================================
  // CONNECTION LIFECYCLE
  // ============================================================

  onJoin(client: Client, options?: any) {
    console.log("Player joined GameRoom:", client.sessionId);

    // The lobby has its first player - it no longer needs the
    // "nobody joined yet" expiry timer.
    if (this.lobbyExpiryTimer) {
      clearTimeout(this.lobbyExpiryTimer);
      this.lobbyExpiryTimer = null;
    }

    const player = new Player();
    // Bind the owning client's session id so server-side code can do
    // this.clients.get(player.sessionId) lookups (per-player messages
    // like the map-stat picker offer). See Player.sessionId docs.
    player.sessionId = client.sessionId;
    // Fresh player: starter cards fill all 5 slots. (There is no longer
    // any client-supplied playerState to restore — progression lives in
    // the room and survives map transitions server-side.)
    player.initBaseStats();
    player.loadout = readLoadout(options?.loadout);
    dealStarterCards(player, true);
    player.recomputeSkillLevels();
    player.recomputeShield();
    applyPlayerModifiers(player, this.activeModifiers);
    // Apply the room's ACTIVE map stats (picked at map exits) so
    // mid-session joiners carry the same bonuses as everyone else.
    applyActiveMapStatsToPlayer(
      player,
      readAppliedStats(this.state.activeMapStats.values()),
    );
    // ---- Assign a sticky display name ----
    // Three sources, in priority order:
    //   1. The cached name for this browser (same client reconnects,
    //      or the player already joined this room earlier).
    //   2. The name the CLIENT picked for itself - in the idle lobby
    //      the player has no room yet, so it draws a random handle and
    //      shows it; sending it along means the name the player sees
    //      before joining is the name they keep.
    //   3. A fresh unique draw from the pool.
    // Whatever we end up with becomes the cached name, so the handle
    // sticks for this browser in this room.
    const clientId =
      (options && typeof options[CLIENT_PLAYER_ID_KEY] === "string"
        ? (options[CLIENT_PLAYER_ID_KEY] as string)
        : client.sessionId) || client.sessionId;
    const requested = sanitizeDisplayName(options?.displayName);
    const cached = this.nameByClientId.get(clientId);
    let name: string;
    if (cached && !this.namesInUse.has(cached)) {
      // Cached but free (e.g. previous connection dropped) - reuse.
      name = cached;
    } else if (requested && !this.namesInUse.has(requested)) {
      // The client's own handle - free in this room, so honour it.
      name = requested;
    } else {
      // No cache, the requested name is taken, or another live
      // connection already owns it -> draw fresh and rebind this
      // client to the new name (sticky from now on).
      name = pickUniqueName(this.namesInUse, clientId);
    }
    this.nameByClientId.set(clientId, name);
    this.namesInUse.add(name);
    player.displayName = name;
    console.log(
      `[NAME] ${client.sessionId} (${clientId.slice(0, 8)}...) -> "${name}"`,
    );
    // ---- LOBBY SPAWN ----
    // Every player joins in the lobby (safe zone). They have to click
    // the "Play" polygon to join the room's main gameplay map.
    player.currentMapId = "lobby";
    this.assignLobbySpawn(player);

    this.state.players.set(client.sessionId, player);

    // ---- LEADER TRACKING ----
    // The first player to join a code-lobby room is the leader:
    //   - They are the gatekeeper (new joiners only allowed when
    //     leader is in the lobby state).
    //   - If they disconnect, the entire room is destroyed - the
    //     lobby identity dies with the leader.
    // For private / solo rooms there is no leader - the room is
    // throwaway and never enters the registry.
    if (this.lobbyCode && this.leaderId === "") {
      this.leaderId = client.sessionId;
      this.leaderInLobby = true;
      // The code was already registered at room-create time (see
      // /api/lobby/create in app.config.ts) so second players can
      // find the lobby before our `joinById` handshake even
      // completes. All we need to do here is stamp the leader's
      // sessionId so onLeave can detect a leader-disconnect.
      setLobbyLeader(this.roomId, this.leaderId);
      console.log(
        "[ROOM] Code-lobby " +
          this.lobbyCode +
          " leader joined: " +
          this.leaderId,
      );
    }

    // ---- SOLO RUN: auto-start the run on first join ----
    // The room was created via matchMaker with `soloRun: true`. The
    // player who joined is the dead-loner; take them straight to map1
    // (no second Play click needed in the new room). We use a small
    // timeout so the client's joinById handshake completes + the
    // initial state is in their hands before we mutate the player.
    if (this.isSoloRun) {
      console.log(
        `[RUN] Solo-run room auto-starting run for ${client.sessionId}`,
      );
      setTimeout(() => {
        // Guard: re-check the flag in case the room got disposed.
        if (this.isSoloRun && this.state.players.has(client.sessionId)) {
          this.startRun();
        }
      }, 100);
    }
  }

  /**
   * Place a player on their OWN walkable lobby tile.
   *
   * Everybody used to land on the single spawn pixel, which made a
   * late joiner render exactly underneath the host - present in the
   * room but impossible to see or move independently. We now walk the
   * pre-computed list of walkable slots (nearest the centre first)
   * and take the first one that no other lobby player occupies.
   */
  private assignLobbySpawn(player: Player): void {
    let fallback: { x: number; y: number } | null = null;
    for (const slot of this.lobbySlots) {
      if (!fallback) fallback = slot;
      let free = true;
      this.state.players.forEach((other) => {
        if (other === player) return;
        if (other.currentMapId !== "lobby") return;
        if (
          Math.abs(other.x - slot.x) < LOBBY_SPAWN_MIN_GAP &&
          Math.abs(other.y - slot.y) < LOBBY_SPAWN_MIN_GAP
        ) {
          free = false;
        }
      });
      if (free) {
        player.x = slot.x;
        player.y = slot.y;
        return;
      }
    }
    // Every slot taken (very crowded lobby) - fall back to the
    // original spawn point so the player is still placed legally.
    const { spawnPoint } = lobbyMap(this.maps);
    player.x = fallback ? fallback.x : spawnPoint.x;
    player.y = fallback ? fallback.y : spawnPoint.y;
  }

  /**
   * TELEPORT a player to the lobby with a fresh loadout.
   * Used by both the auto-death flow (server-authoritative) and the
   * "respawn" handler (message 4, defensive). Player must currently
   * be on a gameplay map; lobby players are a no-op.
   */
  private sendPlayerToLobby(player: Player): void {
    if (player.currentMapId === "lobby") return;
    // Halve XP, then wipe loadout (initBaseStats resets XP to 0 anyway,
    // but we call die() so the existing XP-loss behaviour stays).
    player.die();
    player.freshLoadout();
    this.shopSystem.forget(player.sessionId);
    this.atExitSince.delete(player.sessionId);
    // Re-apply room-level bonuses so the player keeps map-stat
    // modifiers + active map modifiers when they re-enter the gameplay
    // map (freshLoadout zeroes damageMultiplier etc.).
    applyPlayerModifiers(player, this.activeModifiers);
    applyActiveMapStatsToPlayer(
      player,
      readAppliedStats(this.state.activeMapStats.values()),
    );
    // Clean up any pending map-stat offers for this player (they
    // can't pick from a hospital bed). Without this, the per-player
    // picker key would leak and mapStatPickersOpen would drift up.
    if (this.currentMapStatOffers.delete(player.sessionId)) {
      this.mapStatPickersOpen = Math.max(0, this.mapStatPickersOpen - 1);
    }
    player.currentMapId = "lobby";
    this.assignLobbySpawn(player);
    // Leader just returned to lobby -> flip registry flag so new
    // joiners can be accepted again.
    if (player.sessionId === this.leaderId && this.lobbyCode) {
      this.leaderInLobby = true;
      setLeaderInLobby(this.roomId, true);
    }
  }

  /**
   * START A RUN: every player currently in the lobby joins the room's
   * gameplay map together. The map is re-initialized (fresh enemies,
   * fresh spawn grace) so the whole group starts clean from map1's
   * spawn. Only lobby players participate; late joiners (connected
   * after the run started) must wait in the lobby until the run ends.
   */
  private startRun(): void {
    // Collect everyone who is in the lobby RIGHT NOW — they are the
    // run's fixed roster. Players still connecting are out of luck.
    const lobbyPlayers: Player[] = [];
    this.state.players.forEach((p) => {
      if (p.currentMapId === "lobby") lobbyPlayers.push(p);
    });
    if (lobbyPlayers.length === 0) return;
    // Leader just left the lobby for a map -> mark them out so
    // the join endpoint rejects new drop-ins mid-run. The leader
    // must lead.
    if (this.lobbyCode) {
      this.leaderInLobby = false;
      setLeaderInLobby(this.roomId, false);
    }

    // Fresh map for the new run: resets per-map state (enemies, zones,
    // exit gate, spawn counters) and re-arms the 5s spawn grace. The
    // room always restarts runs on its first map so mid-run joins
    // can't inherit a half-cleared deeper map.
    // Party size = whoever was in the lobby when the run started. It sets
    // enemy numbers and health, the kills for the elite, and the offers at
    // the exit (3 * size), so it comes before initMap().
    this.runPartySize = lobbyPlayers.length;
    this.initMap(this.startMap);

    this.state.runInProgress = true;
    console.log(
      `[RUN] Started with ${lobbyPlayers.length} player(s) from the lobby`,
    );

    const spawn = this.mapSystem.getSpawnPoint();
    for (const p of lobbyPlayers) {
      // Reset stat-derived fields to a clean base BEFORE re-applying the
      // room's bonuses. Players already carry one application from their
      // lobby entry (onJoin / sendPlayerToLobby) — applying again without
      // resetting would double every map-stat bonus. initBaseStats is
      // safe here: death already zeroed level/XP (freshLoadout) and
      // fresh joiners are at base stats anyway.
      p.initBaseStats();
      // Refill starter cards (lobby state has them already but be
      // explicit in case a future change clears them).
      dealStarterCards(p);
      p.recomputeSkillLevels();
      p.recomputeShield();
      applyPlayerModifiers(p, this.activeModifiers);
      applyActiveMapStatsToPlayer(
        p,
        readAppliedStats(this.state.activeMapStats.values()),
      );
      p.currentMapId = this.mapId;
      p.x = spawn.x;
      p.y = spawn.y;
      p.inputQueue.length = 0;
    }
  }

  /**
   * LATE-JOIN: drop a lobby player straight onto the currently active
   * gameplay map so they share the same exit / picker / map-stat
   * offers as the rest of the group. Used by message 22 when the
   * solo-press branch used to send players off into their own room
   * (the old behaviour stranded them with no way to interact with
   * the group's run).
   *
   * This does NOT call `initMap()` - the map is in flight and stays
   * exactly as it is. It only repositions the joining player at the
   * map's spawn point, applies the room's active bonuses, and flips
   * their `currentMapId` so the GameScene transition fires.
   */
  private joinExistingRun(player: Player): void {
    const spawn = this.mapSystem.getSpawnPoint();
    // Reset stat-derived fields to a clean base BEFORE re-applying
    // bonuses. The player already carried one application from their
    // lobby entry (onJoin) - applying again without resetting would
    // double every map-stat bonus.
    player.initBaseStats();
    // Refill starter cards (lobby state has them already but be
    // explicit in case a future change clears them).
    dealStarterCards(player);
    player.recomputeSkillLevels();
    player.recomputeShield();
    applyPlayerModifiers(player, this.activeModifiers);
    applyActiveMapStatsToPlayer(
      player,
      readAppliedStats(this.state.activeMapStats.values()),
    );
    player.currentMapId = this.mapId;
    player.x = spawn.x;
    player.y = spawn.y;
    player.inputQueue.length = 0;
    // Late joiner counts toward the party size so they get the same
    // scaled offer count as everyone else when they reach the exit.
    this.runPartySize++;
    console.log(
      `[RUN] Late-join: ${player.displayName ?? "(no name)"} dropped onto ` +
        `${this.mapId} at (${Math.round(spawn.x)}, ${Math.round(spawn.y)}) ` +
        `(party size now ${this.runPartySize})`,
    );
  }

  /**
   * SPAWN A NEW ROOM for a solo player who's the only one in the
   * lobby while another run is active. The new room has its OWN
   * GameRoom state (fresh `initMap(DEFAULT_MAP)` on its first
   * `startRun()` call), so the solo player starts a clean run that
   * doesn't disturb the original group's run.
   *
   * Implementation note: Colyseus does NOT await user message
   * handlers, so we kick off the async create and rely on the
   * client to `room.leave()` + `client.joinById(roomId)` once it
   * receives the `playRedirected` message. If the create fails
   * the client falls back to the regular lobby-waiting state.
   */
  private async spawnSoloRunFor(client: Client): Promise<void> {
    try {
      // Mark the new room as a solo-run room so onCreate flips the
      // auto-start flag. The FIRST player to join it (our dead-loner)
      // will be teleported to map1 automatically — they don't have to
      // press Play a second time inside the new room's lobby.
      const cache = await matchMaker.createRoom("game_room", {
        soloRun: true,
        maps: this.maps,
      });
      // Hand the new room id back to the client. It will leave this
      // room and joinById the new one (see client LobbyScene).
      client.send("playRedirected", {
        reason: "solo_run",
        roomId: cache.roomId,
      });
      console.log(
        `[RUN] Solo redirect for ${client.sessionId} -> ${cache.roomId}`,
      );
    } catch (e) {
      console.error("[RUN] Failed to create solo room:", e);
      client.send("playRejected", { reason: "spawn_failed" });
    }
  }

  /**
   * END THE RUN: called when the last player leaves the gameplay map
   * (death -> lobby or disconnect). Resets the room's run flag so the
   * next "Play" press in the lobby can start a fresh group run.
   * Per-map state is NOT reset here — startRun() re-initializes the
   * map when the next run begins.
   */
  private endRunIfNeeded(): void {
    if (!this.state.runInProgress) return;
    let onMap = 0;
    this.state.players.forEach((p) => {
      if (p.currentMapId !== "lobby") onMap++;
    });
    if (onMap === 0) {
      this.state.runInProgress = false;
      // Reset party size so the next run starts fresh (otherwise
      // a 4-player wipe would still scale offers as if 4 were here).
      this.runPartySize = 0;
      console.log("[RUN] Ended (no players left on the gameplay map)");
    }
  }
  onLeave(client: Client, _code: number) {
    console.log("Player left:", client.sessionId);

    // ---- LEADER DISCONNECT -> ROOM DEAD ----
    // If the leader drops, the lobby loses its identity. Anyone
    // still connected gets disconnected (Colyseus sends the
    // standard leave code on dispose) and the registry entry is
    // cleared by onDispose. We unregister synchronously here so a
    // concurrent join attempt for this code gets a 404 instead of
    // being routed to a room that is about to be torn down.
    if (this.lobbyCode && client.sessionId === this.leaderId) {
      console.log(
        "[ROOM] Leader of code-lobby " +
          this.lobbyCode +
          " left - destroying room",
      );
      unregisterLobby(this.roomId);
      try {
        this.disconnect();
      } catch (e) {
        console.warn("[ROOM] disconnect() after leader-leave failed:", e);
      }
      return;
    }
    // Free the display name so a future join from this same browser
    // (same localStorage id) re-binds to it instead of drawing fresh.
    const player = this.state.players.get(client.sessionId);
    if (player && player.displayName) {
      this.namesInUse.delete(player.displayName);
    }
    // Clean up any pending per-player map-stat offers so the
    // counters stay accurate after a disconnect mid-pick.
    if (this.currentMapStatOffers.delete(client.sessionId)) {
      this.mapStatPickersOpen = Math.max(0, this.mapStatPickersOpen - 1);
    }
    this.state.players.delete(client.sessionId);
    this.shopSystem.forget(client.sessionId);
    this.atExitSince.delete(client.sessionId);
    this.viewports.delete(client.sessionId);
    // A disconnect can empty the gameplay map -> run over.
    this.endRunIfNeeded();
  }

  onDispose() {
    console.log("GameRoom disposed:", this.roomId);
    if (this.lobbyExpiryTimer) {
      clearTimeout(this.lobbyExpiryTimer);
      this.lobbyExpiryTimer = null;
    }
    // Clear the lobby code registry too (the leader-leave path
    // unregisters synchronously above; this is the catch-all for
    // every other dispose route). Idempotent.
    if (this.lobbyCode) {
      unregisterLobby(this.roomId);
      console.log("[ROOM] Code-lobby " + this.lobbyCode + " disposed");
    }
  }
}

/**
 * Clean up a display name that a client sent along with its join
 * options. In the idle lobby the client draws its own handle (there is
 * no room yet, so no server-assigned name to read) and sends it when
 * it finally joins - we only accept a short, printable name.
 *
 * Returns "" for anything unusable, which makes the caller fall back
 * to a name from the pool.
 */
function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[^\w \-.]/g, "")
    .trim()
    .slice(0, 24);
}
