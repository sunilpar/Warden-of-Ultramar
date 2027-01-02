/**
 * Map Registry
 * ============
 * Single source of truth for all maps in the game.
 *
 * ONE ROOM = ONE GAME SESSION (one party of players). The room runs a
 * single GAMEPLAY map at a time (the "main" map, where enemies spawn).
 * Players also have a `currentMapId` field:
 *
 *   - "lobby"   = safe zone (no enemies). Each player can be in the
 *                 lobby independently; they can roam and click the
 *                 "Play" polygon to leave the lobby and join the
 *                 room's main gameplay map.
 *   - "map1" / "map2" = gameplay maps. The room's main gameplay map
 *                 is `state.mapId` and rotates map1 -> map2 -> map1
 *                 on exits (server-authoritative). Only players whose
 *                 `currentMapId === state.mapId` participate in the
 *                 enemy / pickup simulation.
 *
 * Rotation: map1 -> map2 -> map1 -> ... (see `next`).
 *
 * "cinder" and "breach" are painted maps:
 * cinder -> breach -> macragge -> cinder -> ... "sump" is a third one, out of the rotation
 * for now. They run in rooms created with `{ maps: "volcano" }`, which the
 * client always asks for.
 */
import { LAYERED_MAP } from "./layeredMap";
import { LAYERED_MAP_2 } from "./layeredMap2";
import { LOBBY_MAP } from "./lobbyMap";
import { BREACH_MAP, CINDER_MAP, HALL_MAP, MACRAGGE_MAP, SUMP_MAP } from "./volcanoMaps";
import type { BossId } from "./bosses";
import type { EnemyTypeId } from "./enemyStats";
import type { ModifierId } from "./modifiers";

export type MapId = "lobby" | "map1" | "map2" | "cinder" | "sump" | "breach" | "macragge";

/** Subset of MapIds used as the room's ROTATING gameplay map. */
export type GameMapId = Exclude<MapId, "lobby">;

/** The per-map data every room system needs to run a map. */
export interface MapDef {
  /** Collision grid + spawn/exit/zone data parsed from Tiled export. */
  data: LayeredMapData;
  /** Gameplay modifiers active on this map. */
  modifiers: ModifierId[];
  /** Display info (map info button tooltip). */
  info: { name: string; description: string };
  /** The gameplay map players go to when they clear this one. */
  next: GameMapId;
  /** The map's own boss. */
  stage?: StageDef;
}

/** Where a boss rises. Needs stageRadius() of open ground around it. */
export interface StageDef {
  x: number;
  y: number;
  boss: BossId;
  /** An altar: it comes only when called. */
  summon?: boolean;
}

/**
 * The subset of LayeredMapConfig/LayeredMap2Config the systems use.
 * Both layeredMap.ts and layeredMap2.ts must produce this shape
 * (exitPoint included). The lobby also produces this shape but with
 * empty enemySpawnZones and a zero-sized exitPoint.
 */
export interface LayeredMapData {
  tileSize: number;
  cols: number;
  rows: number;
  widthPx: number;
  heightPx: number;
  collisionGrid: Uint8Array;
  /**
   * What stops shots and blocks sight, when that differs from what stops
   * walking: nobody walks on lava, but shots fly over it.
   */
  sightGrid?: Uint8Array;
  spawnPoint: { x: number; y: number };
  exitPoint: { x: number; y: number; width: number; height: number };
  enemySpawnZones: {
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    /** Types this zone draws from. Without it: the usual spawn odds. */
    enemies?: EnemyTypeId[];
    /** A chest always stands here. */
    chest?: boolean;
    /** Never a chest here. */
    plain?: boolean;
    /** They come through a portal. */
    portal?: boolean;
  }[];
}

export const MAPS: Record<MapId, MapDef> = {
  lobby: {
    data: LOBBY_MAP as LayeredMapData,
    modifiers: [],
    info: {
      name: "Lobby",
      description: "Safe zone. Free movement, click Play to begin a run.",
    },
    // The lobby never rotates out - clicking Play always drops the
    // player onto the room's current gameplay map (or map1 by default).
    next: "map1",
  },
  map1: {
    data: LAYERED_MAP as LayeredMapData,
    modifiers: [],
    info: {
      name: "Sector 1: Outskirts",
      description: "The entrance to the hive. Tyranids and Orcks roam freely.",
    },
    next: "map2",
  },
  map2: {
    data: LAYERED_MAP_2 as LayeredMapData,
    modifiers: ["swift_movement"],
    info: {
      name: "Sector 2: Deep Hive",
      description: "The tunnels deepen. Swift movement is afoot.",
    },
    next: "map1",
  },
  cinder: {
    data: CINDER_MAP,
    modifiers: [],
    info: {
      name: "Cinder Reach",
      description: "Lava fields around an overgrown Orck camp.",
    },
    next: "breach",
    stage: { x: 4304, y: 864, boss: "magos" },
  },
  breach: {
    data: BREACH_MAP,
    modifiers: [],
    info: {
      name: "Blackstone Breach",
      description: "Chaos marines storm a waking Necron tomb. Both will turn on you.",
    },
    next: "macragge",
    stage: { x: 4128, y: 2096, boss: "overlord" },
  },
  macragge: {
    data: MACRAGGE_MAP,
    modifiers: [],
    info: {
      name: "Macragge",
      description: "Green hills and white cities. Chaos pours through the portals, and an altar waits for blood.",
    },
    next: "cinder",
    stage: { x: 4800, y: 1130, boss: "bloodsworn", summon: true },
  },
  sump: {
    data: SUMP_MAP,
    modifiers: ["swift_movement"],
    info: {
      name: "Rustgut Sump",
      description: "A greener, faster stretch of the volcano. Orck country.",
    },
    next: "cinder",
  },
};

/** Where the world boss has his domain. */
export const WORLD_BOSS_MAP: GameMapId = "macragge";

/** The first gameplay map a new room starts on. */
export const DEFAULT_MAP: GameMapId = "map1";

/** Lobby of a room, from the `maps` option it was created with. */
export const lobbyMap = (maps: unknown): LayeredMapData =>
  maps === "volcano" ? HALL_MAP : MAPS.lobby.data;

/** First map of a room, from the `maps` option it was created with. */
export const firstMap = (maps: unknown): GameMapId =>
  maps === "volcano" ? "cinder" : DEFAULT_MAP;
