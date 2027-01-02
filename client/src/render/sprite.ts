import * as THREE from "three";
import type { Frame } from "./atlas";
import { batch, type Batch } from "./batch";
import { BLEND, COMMON, LAYER, shared } from "./glsl";

/** A cut-out drawing standing on the ground: a character or a tall prop. */
export interface SpriteArt {
  map: THREE.Texture;
  /** Normals and silhouette distance from the studio. Old map tiles have none. */
  data?: THREE.Texture;
  /** Size of one frame in texels. */
  cell: [number, number];
  /** Size of one frame in world units. */
  size: [number, number];
  /** Height of the feet inside the frame, 0 = bottom edge. */
  feet: number;
  /** Sheets of loose frames: sheet size in texels and world units per texel. */
  sheet?: [number, number];
  unit?: number;
}

const geometry = new THREE.PlaneGeometry(1, 1);

const vertexShader = /* glsl */ `
uniform vec2 uPos, uSize, uSquash, uGrow, uAnchor;
uniform float uFlip, uLean, uRot, uLift;
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  // Grow the card a little so the outline has room, and let uv run past 0..1.
  vUv = (uv - 0.5) * (1.0 + uGrow) + 0.5;
  vec2 l = (vUv - uAnchor) * uSize;
  l.x *= uFlip;
  l *= uSquash;
  l.x += l.y * uLean;
  float c = cos(uRot), s = sin(uRot);
  l = mat2(c, s, -s, c) * l;
  l.y += uLift;
  vec2 w = vec2(uPos.x, -uPos.y) + l;
  vWorld = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 0.0, 1.0);
}`;

const fragmentShader = /* glsl */ `
${COMMON}
uniform sampler2D uMap;
#ifdef HAS_DATA
uniform sampler2D uData;
#endif
uniform vec4 uFrame;   // left, bottom, width, height in texture space
uniform vec2 uCell;    // frame size in texels
uniform float uTexel;  // texels per world unit
uniform float uFlip, uAlpha, uFlash, uDissolve, uSeed, uLine, uFrost;
uniform vec3 uFlashColor, uRim, uHalo;
uniform float uHaloSize, uRimPower;
varying vec2 vUv;
varying vec2 vWorld;

vec4 tex(vec2 uv) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(INK, 0.0);
  return texture2D(uMap, uFrame.xy + uv * uFrame.zw);
}

void main() {
  vec4 art = tex(vUv);
  vec2 p = vUv * uCell;
  float px = max(fwidth(p.y), 0.0001);
  float solid = art.a;

  vec3 n = vec3(0.0, 0.0, 1.0);
  float d; // texels to the silhouette, positive inside
#ifdef HAS_DATA
  vec3 data = texture2D(uData, uFrame.xy + clamp(vUv, 0.001, 0.999) * uFrame.zw).rgb;
  n.xy = (data.rg - 0.502) * 2.0;
  n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
  n.x *= uFlip;
  d = (data.b * 255.0 - 128.0) / 6.0;
#else
  // Props: look around for the nearest solid texel.
  float near = 0.0;
  float far = 0.0;
  float reach = uLine * uTexel * uOutline;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    near = max(near, tex(vUv + vec2(cos(a), sin(a)) * reach / uCell).a);
    if (uHaloSize > 0.0) far = max(far, tex(vUv + vec2(cos(a), sin(a)) * (reach + uHaloSize * uTexel) / uCell).a);
  }
  d = near > 0.5 ? -0.5 * reach : far > 0.5 ? -(reach + 0.2 * uHaloSize * uTexel) : -100.0;
#endif

  // --- Outline: thicker on the shadow side, uneven, redrawn a few times a second
  float wobble = noise(p * 0.07 + uBoil * 17.0 + uSeed);
  float side = dot(n.xy, normalize(vec2(0.6, -0.8)));
  float lineW = uLine * uTexel * uOutline * (0.7 + 0.5 * wobble + 0.4 * max(side, 0.0));
#ifdef HAS_DATA
  float line = 1.0 - smoothstep(lineW - px, lineW + px, -d);
#else
  float line = near;
#endif
  if (uOutline < 0.01) line = 0.0;
  float haloW = uHaloSize * uTexel;
  float halo = haloW > 0.0 ? 1.0 - smoothstep(lineW + haloW - px, lineW + haloW + px, -d) : 0.0;

  // --- Cel light: one key light from the upper left, in flat steps
  vec3 c = art.rgb;
  float inkness = 1.0 - smoothstep(0.1, 0.2, luma(c));
#ifdef HAS_DATA
  float key = dot(n, normalize(vec3(-0.55, 0.62, 0.56)));
  key += (noise(p * 0.05 + 3.0) - 0.5) * 0.12;
  // The drawing already has its hatching and worn edges; this only adds the big
  // light and dark shapes, which must follow the light when a figure is mirrored.
  float shade = 1.0 - smoothstep(0.14, 0.2, key);
  float shine = smoothstep(0.84, 0.88, key);
  c = c * 1.1 + 0.015;
  c = mix(c, c * vec3(0.62, 0.57, 0.8), shade * (1.0 - inkness));
  c = mix(c, c * 1.16 + vec3(0.05, 0.042, 0.025), shine * (1.0 - inkness));
  // Rim light from behind: a clean bright edge that lifts figures off the floor
  float rim = step(0.35, dot(n.xy, normalize(vec2(0.75, 0.66)))) * (1.0 - smoothstep(5.0, 7.0, d)) * smoothstep(1.5, 2.8, d);
  c = mix(c, uRim, rim * uRimPower);
#else
  c = saturateColor(c, 1.08);
  float dark = 1.0 - smoothstep(0.12, 0.34, luma(c));
  c = mix(c, c * 0.6, dark * strokes(vWorld, 5.0, 0.5) * uHatch * 0.7);
#endif
  // Fire, lava and glowing glass keep their own light
  float hi = max(c.r, max(c.g, c.b));
  float glow = smoothstep(0.72, 0.95, hi) * smoothstep(0.5, 0.8, (hi - min(c.r, min(c.g, c.b))) / max(hi, 0.01));
  c *= 1.0 + glow * 0.22 * sin(uTime * 5.0 + vWorld.x * 0.05);
  if (solid > 0.0) {
    vec3 light = lightPools(vWorld, n);
    c += c * light * 0.6 + light * 0.1;
  }
  c = mix(c, mix(vec3(luma(c)), vec3(0.62, 0.36, 1.0), 0.6) * 1.15, uFrost * 0.38);

  // --- Hit flash keeps the ink lines, so the pose stays readable
  c = mix(c, mix(uFlashColor, INK, inkness * 0.9), uFlash);

  vec3 rgb = mix(INK, c, solid);
  float a = max(solid, line);

  // --- Death: ink eats the drawing from the edges of a noise pattern
  if (uDissolve > 0.0) {
    float k = noise(p * 0.045 + uSeed) * 0.7 + noise(p * 0.13) * 0.3;
    float cut = uDissolve * 1.15;
    a *= smoothstep(cut - 0.02, cut, k);
    rgb = mix(INK, rgb, smoothstep(cut + 0.03, cut + 0.1, k));
  }

  if (uImpact > 0.5) {
    vec3 fig = impactFigure();
    rgb = mix(fig, impactPage(), solid * inkness);
    a = max(solid, line);
  } else if (halo > a) {
    rgb = mix(uHalo, rgb, a);
    a = halo;
  }
  a *= uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(rgb * a, a);
}`;

const shadowVertex = /* glsl */ `
attribute vec4 iPlace;  // feet, size
attribute vec4 iShape;  // width and height with sign and squash, lean, lift
attribute vec4 iAnchor; // anchor, opacity, turn
attribute vec4 iFrame;
varying vec2 vUv;
varying vec2 vWorld;
varying float vAlpha;
void main() {
  vUv = iFrame.xy + uv * iFrame.zw;
  vAlpha = iAnchor.z;
  vec2 l = (uv - iAnchor.xy) * iPlace.zw * iShape.xy;
  l.x += l.y * iShape.z;
  float c = cos(iAnchor.w), s = sin(iAnchor.w);
  l = mat2(c, s, -s, c) * l;
  l.y += iShape.w;
  vWorld = vec2(iPlace.x, -iPlace.y) + vec2(l.x + l.y * 0.8, l.y * 0.36);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 0.0, 1.0);
}`;
/** Cast shadow: flat, with pen strokes instead of a blur. */
const shadowFragment = /* glsl */ `
${COMMON}
uniform sampler2D uMap;
varying vec2 vUv;
varying vec2 vWorld;
varying float vAlpha;
void main() {
  float a = texture2D(uMap, vUv).a * vAlpha;
  if (a < 0.01 || uImpact > 0.5) discard;
  a *= mix(0.42, 0.42 + 0.28 * strokes(vWorld, 4.5, 0.85), uHatch);
  gl_FragColor = vec4(INK * a, a);
}`;

/** Everybody who casts a shadow. */
const casting = new Set<InkSprite>();
/** All shadows: one draw for each sheet. */
export class Shadows {
  readonly group = new THREE.Group();
  private sheets = new Map<number, Batch>();

  /** Collect the shadows of what stands in the scene and is in view. */
  update(): void {
    for (const b of this.sheets.values()) b.begin();
    for (const s of casting) {
      // Two steps up is the scene, or nothing for what is kept in stock
      if (!s.mesh.visible || !(s.mesh.parent?.parent as THREE.Scene | null | undefined)?.isScene) continue;
      const { uPos: { value: p }, uSize: { value: z }, uSquash: { value: q }, uAnchor: { value: a }, uFrame: { value: f }, uFlip, uLean, uLift, uAlpha, uRot } = s.u;
      this.sheet(s.art.map).add([p.x, p.y, z.x, z.y], [uFlip.value * q.x, q.y, uLean.value, uLift.value], [a.x, a.y, uAlpha.value, uRot.value], [f.x, f.y, f.z, f.w]);
    }
    for (const b of this.sheets.values()) b.end();
  }
  private sheet(map: THREE.Texture): Batch {
    let b = this.sheets.get(map.id);
    if (!b) {
      b = batch({ iPlace: 4, iShape: 4, iAnchor: 4, iFrame: 4 }, shadowVertex, shadowFragment, { uMap: { value: map } }, LAYER.shadow, 400);
      this.sheets.set(map.id, b);
      this.group.add(b.mesh);
    }
    return b;
  }
  /** Before a sheet is first needed: builds the shader. */
  warm(map: THREE.Texture): void {
    const b = this.sheet(map);
    b.begin();
    b.add([-9999, -9999, 1, 1], [1, 1, 0, 0], [0, 0, 1, 0], [0, 0, 1, 1]);
    b.end();
  }
  forget(map: THREE.Texture): void {
    this.sheets.get(map.id)?.dispose();
    this.sheets.delete(map.id);
  }
}

interface Parts { u: Record<string, THREE.IUniform>; mesh: THREE.Mesh }
/** Sprites that are done, by picture. Making a new one costs time in the middle of a fight. */
const spare = new Map<string, Parts[]>();
/** A sheet that is about to be thrown away: so are the sprites kept for it. */
export function forgetSprites(map: THREE.Texture): void {
  for (const p of spare.get(`${map.id}`) ?? []) (p.mesh.material as THREE.Material).dispose();
  spare.delete(`${map.id}`);
}

export class InkSprite {
  private readonly kind: string;
  private readonly casts: boolean;
  readonly mesh: THREE.Mesh;
  readonly u: Record<string, THREE.IUniform>;

  constructor(
    public art: SpriteArt,
    opts: { shadow?: boolean; line?: number; grow?: number } = {},
  ) {
    const grow = opts.grow ?? 0;
    this.u = {
      ...shared,
      uMap: { value: art.map },
      uFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
      uCell: { value: new THREE.Vector2(...art.cell) },
      uTexel: { value: art.unit ? 1 / art.unit : art.cell[1] / art.size[1] },
      uPos: { value: new THREE.Vector2() },
      uSize: { value: new THREE.Vector2(...art.size) },
      uGrow: { value: new THREE.Vector2((grow * 2) / art.size[0], (grow * 2) / art.size[1]) },
      uAnchor: { value: new THREE.Vector2(0.5, art.feet) },
      uFlip: { value: 1 },
      uSquash: { value: new THREE.Vector2(1, 1) },
      uLean: { value: 0 },
      uRot: { value: 0 },
      uLift: { value: 0 },
      uAlpha: { value: 1 },
      uFlash: { value: 0 },
      uFlashColor: { value: new THREE.Color(1, 1, 1) },
      uFrost: { value: 0 },
      uDissolve: { value: 0 },
      uSeed: { value: Math.random() * 50 },
      uLine: { value: opts.line ?? 1.15 },
      uRim: { value: new THREE.Color(1, 0.93, 0.78) },
      uRimPower: { value: 0.4 },
      uHalo: { value: new THREE.Color(1, 0.76, 0.1) },
      uHaloSize: { value: 0 },
    };
    const defines: Record<string, string> = {};
    if (art.data) {
      this.u.uData = { value: art.data };
      defines.HAS_DATA = "";
    }
    this.casts = !!opts.shadow;
    this.kind = `${art.map.id}`;
    const old = spare.get(this.kind)?.pop();
    if (old) {
      for (const k in this.u) if (!(k in shared)) old.u[k].value = this.u[k].value;
      this.u = old.u;
      this.mesh = old.mesh;
      this.visible = true;
      return;
    }
    const make = (uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ uniforms, defines, vertexShader, fragmentShader, side: THREE.DoubleSide, ...BLEND }); // mirrored sprites show their back
    this.mesh = new THREE.Mesh(geometry, make(this.u));
    this.mesh.frustumCulled = false; // the shader places it
  }

  /** Frame by column and row, counted from the top left of the sheet. */
  setFrame(col: number, row: number, cols: number, rows: number): void {
    this.u.uFrame.value.set(col / cols, 1 - (row + 1) / rows, 1 / cols, 1 / rows);
  }

  /** Draw from another sheet of loose frames from now on. */
  use(art: SpriteArt): void {
    if (art.map === this.art.map) return;
    this.art = art;
    this.u.uMap.value = art.map;
    this.u.uData.value = art.data;
  }

  /** One loose frame of a packed sheet. */
  show([x, y, w, h, ax, ay]: Frame): void {
    const [W, H] = this.art.sheet!;
    const unit = this.art.unit!;
    this.u.uFrame.value.set(x / W, 1 - (y + h) / H, w / W, h / H);
    this.u.uCell.value.set(w, h);
    this.u.uSize.value.set(w * unit, h * unit);
    this.u.uAnchor.value.set(ax / w, 1 - ay / h);
  }

  /** Put the feet at a world position (y down, as on the server). */
  place(x: number, feetY: number): void {
    this.u.uPos.value.set(x, feetY);
    this.mesh.renderOrder = LAYER.actor + feetY;
  }

  addTo(scene: THREE.Object3D): void {
    scene.add(this.mesh);
    if (this.casts) casting.add(this);
  }

  set visible(v: boolean) {
    this.mesh.visible = v;
  }

  private gone = false;
  dispose(): void {
    this.mesh.removeFromParent();
    casting.delete(this);
    if (this.gone) return;
    this.gone = true;
    const list = spare.get(this.kind) ?? [];
    list.push({ u: this.u, mesh: this.mesh });
    spare.set(this.kind, list);
  }
}
