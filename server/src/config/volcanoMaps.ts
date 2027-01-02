/**
 * The volcanic maps, made by client/tools/build-maps.mjs. The same JSON
 * is used by the client (client/src/maps/volcano), so both walk the same grid.
 */
import breach from "./maps/volcano/breach.json";
import cinder from "./maps/volcano/cinder.json";
import hall from "./maps/volcano/hall.json";
import macragge from "./maps/volcano/macragge.json";
import sump from "./maps/volcano/sump.json";
import type { LayeredMapData } from "./mapRegistry";

type VolcanoJson = typeof cinder;

function load(map: VolcanoJson): LayeredMapData {
  const grid = (rows: string[]) => Uint8Array.from(rows.join(""), Number);
  return {
    tileSize: map.tileSize,
    cols: map.cols,
    rows: map.rows,
    widthPx: map.cols * map.tileSize,
    heightPx: map.rows * map.tileSize,
    collisionGrid: grid(map.walk),
    sightGrid: grid(map.sight),
    spawnPoint: map.spawn,
    exitPoint: map.exit,
    enemySpawnZones: map.zones as LayeredMapData["enemySpawnZones"],
  };
}

export const CINDER_MAP = load(cinder);
export const SUMP_MAP = load(sump as VolcanoJson);
/** Their lobby, made by client/tools/build-lobby.mjs. */
export const HALL_MAP = load(hall as unknown as VolcanoJson);
export const BREACH_MAP = load(breach as VolcanoJson);
export const MACRAGGE_MAP = load(macragge as unknown as VolcanoJson);
