/**
 * Warden map 1 (server authoritative), parsed from the 64 px Tiled export.
 * Keep its collision grid and object positions in step with
 * client/src/maps/layeredMapData.ts.
 */
import mapJson from "./maps/64Maps/BLmap1.json";
import tilesetJson from "./maps/64Maps/BLtileshet1.json";

export interface EnemySpawnZone {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayeredMapConfig {
  tileSize: number;
  cols: number;
  rows: number;
  widthPx: number;
  heightPx: number;
  collisionGrid: Uint8Array;
  spawnPoint: { x: number; y: number };
  exitPoint: { x: number; y: number; width: number; height: number };
  enemySpawnZones: EnemySpawnZone[];
}

const GID_MASK = 0x0fffffff;

type TiledObject = {
  id: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  polygon?: { x: number; y: number }[];
};
type TiledLayer = {
  name: string;
  type: string;
  data?: number[];
  objects?: TiledObject[];
};
type TiledTilesetTile = {
  id: number;
  properties?: { name: string; value: unknown }[];
};

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function stripGidFlags(gid: number): number {
  return (gid >>> 0) & GID_MASK;
}

function buildLayeredMap(): LayeredMapConfig {
  const tileSize = mapJson.tilewidth;
  const cols = mapJson.width;
  const rows = mapJson.height;
  const firstGid = mapJson.tilesets[0].firstgid;
  const layers = mapJson.layers as TiledLayer[];
  const baseLayer = layers.find((layer) => layer.name === "Base_tiles");
  const obstacleLayer = layers.find((layer) => layer.name === "Obstacles");
  const objectLayer = layers.find((layer) => layer.type === "objectgroup");
  if (!baseLayer?.data) throw new Error("BLmap1 is missing its Base_tiles layer");
  if (!obstacleLayer?.data) throw new Error("BLmap1 is missing its Obstacles layer");
  if (baseLayer.data.length !== cols * rows || obstacleLayer.data.length !== cols * rows) {
    throw new Error("BLmap1 tile layer dimensions do not match its map dimensions");
  }

  const collisionTileIds = new Set<number>();
  for (const tile of tilesetJson.tiles as TiledTilesetTile[]) {
    if (
      tile.properties?.some(
        (property) =>
          normalizeName(property.name) === "collision" && property.value === true,
      )
    ) {
      collisionTileIds.add(tile.id + firstGid);
    }
  }

  const collisionGrid = new Uint8Array(cols * rows);
  for (let index = 0; index < collisionGrid.length; index++) {
    const gid = stripGidFlags(obstacleLayer.data[index]);
    if (collisionTileIds.has(gid)) collisionGrid[index] = 1;
  }

  const objects = objectLayer?.objects ?? [];
  const worldWidth = cols * tileSize;
  const worldHeight = rows * tileSize;
  const clipToMap = (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => {
    const left = Math.max(0, rect.x);
    const top = Math.max(0, rect.y);
    const right = Math.min(worldWidth, rect.x + rect.width);
    const bottom = Math.min(worldHeight, rect.y + rect.height);
    if (right <= left || bottom <= top) return null;
    return { x: left, y: top, width: right - left, height: bottom - top };
  };
  const getObjectBounds = (object: TiledObject) => {
    if (object.polygon?.length) {
      const xs = object.polygon.map((point) => object.x + point.x);
      const ys = object.polygon.map((point) => object.y + point.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return {
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
      };
    }
    return { x: object.x, y: object.y, width: object.width, height: object.height };
  };
  const findNamed = (name: string) =>
    objects.find((object) => normalizeName(object.name) === normalizeName(name));

  const spawnObject = findNamed("Spawn point");
  const spawnBounds = spawnObject ? clipToMap(getObjectBounds(spawnObject)) : null;
  if (!spawnBounds) throw new Error("BLmap1 needs an in-bounds Spawn point rectangle");

  const exitObject = findNamed("Exit point");
  const exitPoint = exitObject ? clipToMap(getObjectBounds(exitObject)) : null;
  if (!exitPoint) throw new Error("BLmap1 needs an in-bounds Exit point rectangle");

  const enemySpawnZones: EnemySpawnZone[] = objects.flatMap((object) => {
    if (!normalizeName(object.name).startsWith("enemy spawn")) return [];
    const bounds = clipToMap(getObjectBounds(object));
    if (!bounds || bounds.width < 1 || bounds.height < 1) return [];
    return [{ name: object.name || `enemy_zone_${object.id}`, ...bounds }];
  });

  return {
    tileSize,
    cols,
    rows,
    widthPx: worldWidth,
    heightPx: worldHeight,
    collisionGrid,
    spawnPoint: {
      x: spawnBounds.x + spawnBounds.width / 2,
      y: spawnBounds.y + spawnBounds.height / 2,
    },
    exitPoint,
    enemySpawnZones,
  };
}

export const LAYERED_MAP = buildLayeredMap();
