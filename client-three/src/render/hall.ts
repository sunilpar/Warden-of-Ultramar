import * as THREE from "three";
import { COMMON, LAYER, shared } from "./glsl";
import { loadTexture, type GameMap, type MapBase, type MapId, type PropLight } from "./map";

/** The lobby made by tools/build-lobby.mjs: one picture, and pieces of it that people can stand behind. */
export interface HallJson {
  signs: Record<"play" | "coop" | "loadout", { at: number[]; zones: number[][] }>;
  lamps: (string | number)[][];
  fires: number[][];
  /** [x, y, w, h] on the sheet, [x, y] in the world, and where it stands. */
  over: number[][];
  sheet: number[];
  scale: number;
}

const vertexShader = /* glsl */ `
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  vUv = uv;
  vWorld = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
/** Light is already in the painting: here lamps only flicker and what glows breathes. */
const fragmentShader = /* glsl */ `
${COMMON}
uniform sampler2D uMap;
uniform float uAlpha;
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * uAlpha;
  vec3 c = t.rgb;
  float l = luma(c);
  if (uImpact > 0.5) {
    gl_FragColor = vec4(mix(impactPage(), impactFigure(), 1.0 - smoothstep(0.08, 0.16, l)) * a, a);
    return;
  }
  float hi = max(c.r, max(c.g, c.b));
  float glow = smoothstep(0.75, 0.95, hi) * smoothstep(0.45, 0.8, (hi - min(c.r, min(c.g, c.b))) / max(hi, 0.01));
  c = mix(c * 0.9, c, glow); // the game grades it brighter
  c *= 1.0 + glow * 0.13 * sin(uTime * 2.6 + noise(vWorld * 0.02) * 12.0);
  c += c * lightPools(vWorld, vec3(0.0, 0.0, 1.0)) * 0.3;
  gl_FragColor = vec4(c * a, a);
}`;

interface Piece { mesh: THREE.Mesh; alpha: { value: number }; x: number; y: number; w: number; h: number; feet: number }

export class HallView implements GameMap {
  readonly group = new THREE.Group();
  readonly lights: PropLight[];
  readonly embers: { x: number; y: number }[];
  readonly emberRate = 1.5;
  private pieces: Piece[] = [];

  private constructor(readonly id: MapId, readonly data: MapBase, json: HallJson) {
    this.lights = json.lamps.map(([x, y, radius, color]) => ({ x: +x, y: +y, radius: +radius, color: new THREE.Color(color) }));
    this.embers = json.fires.map(([x, y]) => ({ x, y }));
  }

  static async load(id: MapId, json: HallJson, data: MapBase): Promise<HallView> {
    const [full, over] = await Promise.all([loadTexture("/ink/hall.webp", true), loadTexture("/ink/hall.over.webp", true)]);
    const view = new HallView(id, data, json);
    view.quad(full, 0, 0, data.widthPx, data.heightPx, [0, 1, 1, 0], LAYER.ground);
    const [sw, sh] = json.sheet;
    for (const [u, v, w, h, x, y, feet] of json.over) {
      const [ww, wh] = [w / json.scale, h / json.scale];
      const { mesh, alpha } = view.quad(over, x, y, ww, wh, [u / sw, 1 - v / sh, (u + w) / sw, 1 - (v + h) / sh], LAYER.actor + feet);
      view.pieces.push({ mesh, alpha, x, y, w: ww, h: wh, feet });
    }
    return view;
  }

  private quad(map: THREE.Texture, x: number, y: number, w: number, h: number, [u0, v0, u1, v1]: number[], order: number) {
    const geometry = new THREE.PlaneGeometry(w, h).translate(x + w / 2, -y - h / 2, 0);
    (geometry.attributes.uv as THREE.BufferAttribute).set([u0, v0, u1, v0, u0, v1, u1, v1]);
    const alpha = { value: 1 };
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: map }, uAlpha: alpha }, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, alpha };
  }

  async compile(renderer: THREE.WebGLRenderer): Promise<void> {
    await renderer.compileAsync(this.group, new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10));
  }

  /** Large pieces fade while they hide somebody. */
  update(_view: unknown, actors: { x: number; feetY: number }[], dt: number): void {
    for (const p of this.pieces) {
      const hides = p.h > 100 && actors.some((o) => o.feetY < p.feet && o.feetY > p.y + 30 && o.x > p.x + 6 && o.x < p.x + p.w - 6);
      p.alpha.value += ((hides ? 0.45 : 1) - p.alpha.value) * Math.min(1, dt * 8);
    }
  }

  get counts() {
    return { props: this.pieces.length, lights: this.lights.length };
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}
