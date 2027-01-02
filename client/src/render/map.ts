import * as THREE from "three";
import tiles1 from "../assets/map_tileset_128.png";
import { LAYERED_MAP } from "../maps/layeredMapData";
import { LAYERED_MAP_2 } from "../maps/layeredMap2Data";
import tileset1 from "../maps/64Maps/BLtileshet1.json";
import breach from "../maps/volcano/breach.json";
import cinder from "../maps/volcano/cinder.json";
import hall from "../maps/volcano/hall.json";
import macragge from "../maps/volcano/macragge.json";
import sump from "../maps/volcano/sump.json";
import type { CircleGrid } from "../maps/movement";
import { PHONE } from "../device";
import { COMMON, LAYER, shared } from "./glsl";
import { HallView, type HallJson } from "./hall";
import { LandView, landData, type LandJson } from "./land";
import { InkSprite } from "./sprite";

export type MapId = "lobby" | "map1" | "map2" | "cinder" | "sump" | "breach" | "macragge";

/** What the game needs to know about any map. */
export interface MapBase {
  cols: number;
  rows: number;
  tileSize: number;
  widthPx: number;
  heightPx: number;
  collisionGrid: Uint8Array;
  /** Painted maps: only what stands high and stops shots. Where it is open but nobody can walk, there is lava or water. */
  sightGrid?: Uint8Array;
  spawnPoint: { x: number; y: number };
  exitPoint?: { x: number; y: number; width: number; height: number };
}

/** The older maps, made of tiles. */
export interface MapData extends MapBase {
  baselayer: number[][];
  interactiveLayer: number[][];
  tilesetColumns: number;
  firstgid: number;
}

/** A loaded map: its picture and the lights in it. */
export interface GameMap {
  readonly id: MapId;
  readonly data: MapBase;
  readonly group: THREE.Group;
  readonly lights: PropLight[];
  readonly embers?: { x: number; y: number; green?: boolean }[];
  /** How often one rises. */
  readonly emberRate?: number;
  readonly counts: { props: number; lights: number };
  update(view: { x: number; y: number; w: number; h: number }, actors: { x: number; feetY: number }[], dt: number): void;
  /** Work that needs the graphics card, done before the map is shown. */
  prepare?(renderer: THREE.WebGLRenderer): Promise<void>;
  dispose(): void;
}

interface MapArt {
  name: string;
  data: MapBase;
  /** Tile maps: the tile picture, and how much the ground is pushed back (1 = as painted). */
  tiles?: { data: MapData; url: string; ground: number };
  /** Painted maps. */
  land?: LandJson;
  hall?: HallJson;
  /** Colour grade for shadows and lights. */
  cool: number;
  warm: number;
}

export const MAPS: Record<MapId, MapArt> = {
  lobby: { name: hall.name, data: landData(hall), hall, cool: 0x2b2a5c, warm: 0xffe2b0 },
  map1: tiled("Map 1", LAYERED_MAP, tiles1, 0.86, 0x27305a, 0xffe6bd),
  map2: tiled("Map 2", LAYERED_MAP_2, "/ink/tiles_map2.webp", 1.0, 0x2e2450, 0xffdcb4),
  cinder: painted(cinder, 0x33204a, 0xffdfb8),
  sump: painted(sump, 0x2a2450, 0xffe6b8),
  breach: painted(breach, 0x24204c, 0xffdcc0),
  macragge: painted(macragge, 0x2c4a7a, 0xfff0c8),
};
function tiled(name: string, data: MapData, url: string, ground: number, cool: number, warm: number): MapArt {
  return { name, data, tiles: { data, url, ground }, cool, warm };
}
function painted(land: LandJson, cool: number, warm: number): MapArt {
  return { name: land.name, data: landData(land), land, cool, warm };
}

const maps = new Map<MapId, Promise<GameMap>>();
/** Built when somebody goes there. */
export function loadMap(id: MapId): Promise<GameMap> {
  const { data, land, hall } = MAPS[id];
  let m = maps.get(id);
  if (!m) maps.set(id, (m = hall ? HallView.load(id, hall, data) : land ? LandView.load(id, land, data) : MapView.load(id)));
  m.catch(() => maps.delete(id));
  return m;
}
/** Free a map that was left. The ground of one alone is some hundred megabytes on the graphics card. */
export function dropMap(id: MapId): void {
  void maps.get(id)?.then((m) => m.dispose(), () => {});
  maps.delete(id);
}

export function collisionWorld(m: MapBase): CircleGrid {
  return { grid: m.collisionGrid, cols: m.cols, rows: m.rows, tileSize: m.tileSize };
}

const GID_MASK = 0x0fffffff;

const loader = new THREE.TextureLoader();
const cache = new Map<string, Promise<THREE.Texture>>();
/** `half`: at half size on phones, for large pictures. Never for data such as the distance maps. */
export function loadTexture(url: string, half = false): Promise<THREE.Texture> {
  let t = cache.get(url);
  if (!t) {
    t = loader.loadAsync(url).then(async (tex) => {
      await (tex.image as HTMLImageElement).decode?.(); // now, not when it is first drawn
      if (half && PHONE) {
        const img = tex.image as HTMLImageElement;
        const c = document.createElement("canvas");
        c.width = img.width >> 1;
        c.height = img.height >> 1;
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        tex = new THREE.CanvasTexture(c);
      }
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    });
    cache.set(url, t);
    t.catch(() => cache.delete(url));
  }
  return t;
}

const groundVertex = /* glsl */ `
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  vUv = uv;
  vWorld = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const groundFragment = /* glsl */ `
${COMMON}
uniform sampler2D uMap;
uniform float uGround;
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  vec4 t = texture2D(uMap, vUv);
  vec3 c = t.rgb;
  float l = luma(c);
  if (uImpact > 0.5) {
    // Only the deepest painted ink survives on the page
    float ink = 1.0 - smoothstep(0.08, 0.16, l);
    vec3 rgb = mix(impactPage(), impactFigure(), ink * 0.55);
    gl_FragColor = vec4(rgb * t.a, t.a);
    return;
  }
  // Calm the floor so characters win: less colour, less contrast
  float hi = max(c.r, max(c.g, c.b));
  float sat = (hi - min(c.r, min(c.g, c.b))) / max(hi, 0.01);
  float glow = smoothstep(0.7, 0.95, hi) * smoothstep(0.5, 0.8, sat);
  c = mix(saturateColor(c, 0.88) * uGround, c * (1.08 + 0.16 * sin(uTime * 3.0 + noise(vWorld * 0.03) * 9.0)), glow);
  // Large painted patches break up tile repetition
  c *= 0.9 + 0.2 * noise(vWorld * 0.011);
  float dark = 1.0 - smoothstep(0.1, 0.32, l);
  c = mix(c, c * 0.62, dark * strokes(vWorld, 5.5, 0.5) * uHatch * 0.6);
  vec3 light = lightPools(vWorld, vec3(0.0, 0.0, 1.0));
  c += c * light * 1.5 + light * 0.05;
  gl_FragColor = vec4(c * t.a, t.a);
}`;

interface Quad { x: number; y: number; w: number; h: number; tx: number; ty: number }

export interface PropLight { x: number; y: number; radius: number; color: THREE.Color }

/** What each tile looks like, measured from a thumbnail of the sheet. */
function measureTiles(tex: THREE.Texture, cols: number, rows: number) {
  const S = 8;
  const canvas = document.createElement("canvas");
  canvas.width = cols * S;
  canvas.height = rows * S;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(tex.image as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return Array.from({ length: cols * rows }, (_, id) => {
    let solid = 0;
    let glow = 0;
    const c = [0, 0, 0];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const o = ((Math.floor(id / cols) * S + y) * canvas.width + (id % cols) * S + x) * 4;
        if (px[o + 3] > 110) solid++;
        const [r, g, b] = [px[o], px[o + 1], px[o + 2]];
        const hi = Math.max(r, g, b);
        // Orange, green and pink glow; blue armour and banners do not.
        if (px[o + 3] > 110 && hi > 175 && (hi - Math.min(r, g, b)) / hi > 0.6 && hi !== b) {
          glow++;
          c[0] += r; c[1] += g; c[2] += b;
        }
      }
    return { solid: solid / (S * S), glow: glow / (S * S), color: glow ? c.map((v) => v / glow / 255) : c };
  });
}

/** One loaded map: flat ground, standing props and the lights they give off. */
export class MapView implements GameMap {
  readonly group = new THREE.Group();
  readonly lights: PropLight[] = [];
  private props: { sprite: InkSprite; x: number; y: number; w: number; h: number }[] = [];

  private constructor(readonly id: MapId, readonly data: MapData, private tex: THREE.Texture) {}

  static async load(id: MapId): Promise<MapView> {
    const { data, url } = MAPS[id].tiles!;
    const view = new MapView(id, data, await loadTexture(url, true));
    view.build();
    return view;
  }

  private build(): void {
    const { data, tex } = this;
    const { cols, rows, tileSize: T, tilesetColumns: tc, firstgid } = data;
    const img = tex.image as { width: number; height: number };
    const tilePx = img.width / tc;
    const tr = Math.round(img.height / tilePx);
    const info = measureTiles(tex, tc, tr);

    const flat: Quad[] = [];
    const over: Quad[] = [];
    const tile = (id: number, c: number, r: number): Quad => ({
      x: c * T, y: r * T, w: 1, h: 1, tx: id % tc, ty: Math.floor(id / tc),
    });
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const id = ((data.baselayer[r][c] >>> 0) & GID_MASK) - firstgid;
        if (id >= 0) flat.push(tile(id, c, r));
      }

    // Props are stored as loose tiles. Neighbours that are also neighbours in
    // the tileset belong to one drawing, so join them back together.
    const grid = data.interactiveLayer.map((row) => row.map((g) => ((g >>> 0) & GID_MASK) - firstgid));
    const solidIds = new Set<number>();
    if (this.id === "map1")
      for (const t of (tileset1 as any).tiles)
        if (t.properties?.some((p: any) => p.name.trim().toLowerCase() === "collision" && p.value === true)) solidIds.add(t.id);
    const seen = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] < 0 || seen[r * cols + c]) continue;
        const part: [number, number][] = [];
        const stack: [number, number][] = [[c, r]];
        seen[r * cols + c] = 1;
        while (stack.length) {
          const [x, y] = stack.pop()!;
          part.push([x, y]);
          const id = grid[y][x];
          const next: [number, number, number, boolean][] = [
            [x + 1, y, id + 1, id % tc < tc - 1],
            [x - 1, y, id - 1, id % tc > 0],
            [x, y + 1, id + tc, true],
            [x, y - 1, id - tc, true],
          ];
          for (const [nx, ny, want, ok] of next) {
            if (!ok || nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[ny * cols + nx]) continue;
            if (grid[ny][nx] !== want) continue;
            seen[ny * cols + nx] = 1;
            stack.push([nx, ny]);
          }
        }
        this.addPart(part, grid, info, solidIds, over, tile);
      }

    this.group.add(this.quads(flat, tilePx, LAYER.ground), this.quads(over, tilePx, LAYER.ground + 1));
  }

  private addPart(
    part: [number, number][],
    grid: number[][],
    info: ReturnType<typeof measureTiles>,
    solidIds: Set<number>,
    over: Quad[],
    tile: (id: number, c: number, r: number) => Quad,
  ): void {
    const { tileSize: T, tilesetColumns: tc } = this.data;
    const xs = part.map((p) => p[0]);
    const ys = part.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;

    let glow = 0;
    const color = [0, 0, 0];
    let gx = 0;
    let gy = 0;
    for (const [x, y] of part) {
      const t = info[grid[y][x]];
      if (!t) continue;
      glow += t.glow;
      gx += (x + 0.5) * t.glow;
      gy += (y + 0.5) * t.glow;
      t.color.forEach((v, i) => (color[i] += v * t.glow));
    }
    if (glow > 0.3)
      this.lights.push({
        x: (gx / glow) * T,
        y: (gy / glow) * T,
        radius: 120 + Math.min(4, Math.sqrt(glow)) * 55,
        color: new THREE.Color(color[0] / glow, color[1] / glow, color[2] / glow),
      });

    const [ax, ay] = part[0];
    const firstId = grid[ay][ax] - (ax - x0) - (ay - y0) * tc;
    const has = new Set(part.map(([x, y]) => y * 1000 + x));
    let whole = true;
    let opaque = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const t = info[firstId + x + y * tc];
        if (has.has((y0 + y) * 1000 + x0 + x)) opaque += t?.solid ?? 0;
        else if ((t?.solid ?? 0) > 0.02) whole = false;
      }
    const standing = part.some(([x, y]) => solidIds.has(grid[y][x])) && whole && opaque / part.length < 0.97;
    if (!standing) {
      for (const [x, y] of part) over.push(tile(grid[y][x], x, y));
      return;
    }

    // Feet: the lowest tile row that has something in it.
    let last = h - 1;
    while (last > 0 && !Array.from({ length: w }, (_, x) => info[firstId + x + last * tc]?.solid ?? 0).some((s) => s > 0.08)) last--;
    const img = this.tex.image as { width: number; height: number };
    const tp = img.width / tc;
    const sprite = new InkSprite(
      { map: this.tex, cell: [w * tp, h * tp], size: [w * T, h * T], feet: (h - 1 - last) / h + 0.12 / h },
      { shadow: h / w >= 0.7, line: 1.5, grow: 4 },
    );
    const fx = firstId % tc;
    const fy = Math.floor(firstId / tc);
    const half = 0.5;
    sprite.u.uFrame.value.set(
      (fx * tp + half) / img.width,
      1 - ((fy + h) * tp - half) / img.height,
      (w * tp - 1) / img.width,
      (h * tp - 1) / img.height,
    );
    const feetY = (y0 + last + 1) * T - 0.12 * T;
    sprite.place((x0 + w / 2) * T, feetY);
    sprite.addTo(this.group);
    this.props.push({ sprite, x: (x0 + w / 2) * T, y: feetY, w: w * T, h: h * T });
  }

  private quads(list: Quad[], tilePx: number, order: number): THREE.Mesh {
    const T = this.data.tileSize;
    const img = this.tex.image as { width: number; height: number };
    const pos = new Float32Array(list.length * 12);
    const uv = new Float32Array(list.length * 8);
    const index = new Uint32Array(list.length * 6);
    list.forEach((q, i) => {
      const [l, r, t, b] = [q.x, q.x + T, -q.y, -q.y - T];
      pos.set([l, t, 0, r, t, 0, l, b, 0, r, b, 0], i * 12);
      const u0 = (q.tx * tilePx + 0.5) / img.width;
      const u1 = ((q.tx + 1) * tilePx - 0.5) / img.width;
      const v0 = 1 - (q.ty * tilePx + 0.5) / img.height;
      const v1 = 1 - ((q.ty + 1) * tilePx - 0.5) / img.height;
      uv.set([u0, v0, u1, v0, u0, v1, u1, v1], i * 8);
      index.set([0, 2, 1, 1, 2, 3].map((n) => n + i * 4), i * 6);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uMap: { value: this.tex }, uGround: { value: MAPS[this.id].tiles!.ground } },
        vertexShader: groundVertex,
        fragmentShader: groundFragment,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Hide props out of view and fade the ones that cover somebody. */
  update(view: { x: number; y: number; w: number; h: number }, actors: { x: number; feetY: number }[], dt: number): void {
    for (const p of this.props) {
      const on =
        p.x + p.w > view.x && p.x - p.w < view.x + view.w && p.y > view.y - 20 && p.y - p.h * 1.2 < view.y + view.h;
      p.sprite.visible = on;
      if (!on) continue;
      const hides = actors.some((o) => o.feetY < p.y && o.feetY > p.y - p.h * 0.85 && Math.abs(o.x - p.x) < p.w * 0.45);
      const a = p.sprite.u.uAlpha;
      a.value += ((hides ? 0.45 : 1) - a.value) * Math.min(1, dt * 8);
    }
  }

  get counts() {
    return { props: this.props.length, lights: this.lights.length };
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const p of this.props) p.sprite.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.index && m.renderOrder < LAYER.decal) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  }
}
