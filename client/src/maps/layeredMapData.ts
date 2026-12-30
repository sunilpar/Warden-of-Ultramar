/**
 * Warden map 1, parsed from the 64 px Tiled map and its tileset metadata.
 * The server builds the same collision and object data in
 * server/src/config/layeredMap.ts.
 */
import mapJson from "./64Maps/BLmap1.json";
import tilesetJson from "./64Maps/BLtileshet1.json";

export interface EnemySpawnZone {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayeredMapData {
  id: string;
  name: string;
  tileSize: number;
  cols: number;
  rows: number;
  widthPx: number;
  heightPx: number;
  /** Tiled global tile IDs, including any flip flags needed by the renderer. */
  baselayer: number[][];
  /** The visible obstacle layer, also used to build the collision grid. */
  interactiveLayer: number[][];
  /** Flat collision grid: 1 = blocked, 0 = walkable. */
  collisionGrid: Uint8Array;
  tilesetColumns: number;
  tilesetKey: string;
  firstgid: number;
  spawnPoint: { x: number; y: number };
  exitPoint: { x: number; y: number; width: number; height: number };
  enemySpawnZones: EnemySpawnZone[];
}

const TILE_SIZE = mapJson.tilewidth;
const COLS = mapJson.width;
const ROWS = mapJson.height;
const FIRST_GID = mapJson.tilesets[0].firstgid;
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

function objectBounds(object: TiledObject) {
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

  return {
    x: object.x,
    y: object.y,
    width: object.width,
    height: object.height,
  };
}

function clipToMap(rect: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  const left = Math.max(0, rect.x);
  const top = Math.max(0, rect.y);
  const right = Math.min(COLS * TILE_SIZE, rect.x + rect.width);
  const bottom = Math.min(ROWS * TILE_SIZE, rect.y + rect.height);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function toRows(data: number[], cols: number, name: string): number[][] {
  if (data.length !== cols * ROWS) {
    throw new Error(`${name} layer has ${data.length} gids; expected ${cols * ROWS}`);
  }
  return Array.from({ length: ROWS }, (_, row) =>
    data.slice(row * cols, (row + 1) * cols),
  );
}

const layers = mapJson.layers as TiledLayer[];
const baseLayer = layers.find((layer) => layer.name === "Base_tiles");
const obstacleLayer = layers.find((layer) => layer.name === "Obstacles");
const objectLayer = layers.find((layer) => layer.type === "objectgroup");
if (!baseLayer?.data) throw new Error("BLmap1 is missing its Base_tiles layer");
if (!obstacleLayer?.data) throw new Error("BLmap1 is missing its Obstacles layer");

const baselayer = toRows(baseLayer.data, COLS, "Base_tiles");
const interactiveLayer = toRows(obstacleLayer.data, COLS, "Obstacles");

const collisionTileIds = new Set<number>();
for (const tile of tilesetJson.tiles as TiledTilesetTile[]) {
  if (
    tile.properties?.some(
      (property) =>
        normalizeName(property.name) === "collision" && property.value === true,
    )
  ) {
    collisionTileIds.add(tile.id + FIRST_GID);
  }
}

function stripGidFlags(gid: number): number {
  return (gid >>> 0) & GID_MASK;
}

const collisionGrid = new Uint8Array(COLS * ROWS);
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const gid = stripGidFlags(interactiveLayer[row][col]);
    if (collisionTileIds.has(gid)) collisionGrid[row * COLS + col] = 1;
  }
}

const objects = objectLayer?.objects ?? [];
function findNamedObject(name: string) {
  const wanted = normalizeName(name);
  return objects.find((object) => normalizeName(object.name) === wanted);
}

const spawnObject = findNamedObject("Spawn point");
const spawnBounds = spawnObject ? objectBounds(spawnObject) : null;
const clippedSpawn = spawnBounds ? clipToMap(spawnBounds) : null;
if (!clippedSpawn) throw new Error("BLmap1 needs an in-bounds Spawn point rectangle");

const exitObject = findNamedObject("Exit point");
const exitBounds = exitObject ? objectBounds(exitObject) : null;
const exitPoint = exitBounds ? clipToMap(exitBounds) : null;
if (!exitPoint) throw new Error("BLmap1 needs an in-bounds Exit point rectangle");

const enemySpawnZones: EnemySpawnZone[] = objects.flatMap((object) => {
  if (!normalizeName(object.name).startsWith("enemy spawn")) return [];
  const bounds = objectBounds(object);
  const clipped = clipToMap(bounds);
  if (!clipped || clipped.width < 1 || clipped.height < 1) return [];
  return [{ name: object.name || `enemy_zone_${object.id}`, ...clipped }];
});

export const LAYERED_MAP: LayeredMapData = {
  id: "map_layered_1_64",
  name: "Sector 1: Outskirts",
  tileSize: TILE_SIZE,
  cols: COLS,
  rows: ROWS,
  widthPx: COLS * TILE_SIZE,
  heightPx: ROWS * TILE_SIZE,
  baselayer,
  interactiveLayer,
  collisionGrid,
  tilesetColumns: tilesetJson.columns,
  tilesetKey: "bl_map1_tiles_64",
  firstgid: FIRST_GID,
  spawnPoint: {
    x: clippedSpawn.x + clippedSpawn.width / 2,
    y: clippedSpawn.y + clippedSpawn.height / 2,
  },
  exitPoint,
  enemySpawnZones,
};
