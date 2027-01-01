import * as THREE from "three";
import { loadAtlas, type Atlas, type Frame } from "../render/atlas";
import { Kind } from "../render/fx";
import { BLEND, COMMON, LAYER, shared } from "../render/glsl";
import type { Actor } from "./actors";
import type { World } from "./world";

/** Skulls fly in for the player who calls them; splinters always hang around a necron that has the laser. */
const KINDS = {
  skull: { light: 0xff6a3a, dark: 0xd8281a, size: 0.82 },
  splinter: { light: 0x7dff6a, dark: 0x16a03c, size: 0.56 },
} as const;
type KindName = keyof typeof KINDS;
/** How many splinters a necron carries, as on the server (SERVO.ENEMY_COUNT). */
const IDLE = 6;
const MOST = 220;
/** A volley stays visible this long, s. */
const BURN = 0.12;
/** Pictures per second while hovering. */
const FPS = 9;
/** The sheet has these five views; the other three are mirrored. */
const DIRS = ["s", "sw", "w", "nw", "n"];

interface Servo { x: number; y: number; alpha: number; seed: number }
interface Swarm {
  kind: KindName; actor: Actor; all: Servo[]; spin: number;
  /** The synced attack, while there is one. */
  shot: any; volley: number; burn: number; age: number; tx: number; ty: number; leaving: boolean; seen: boolean;
}

/** Many quads in one draw call. `n` numbers per quad, split over the named attributes. */
function batch(names: Record<string, number>, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, order: number) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute("position", plane.attributes.position);
  const lists = Object.entries(names).map(([name, size]) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  });
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader, fragmentShader, side: THREE.DoubleSide, ...BLEND }));
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  let n = 0;
  return {
    mesh,
    begin(): void { n = 0; },
    add(...rows: number[][]): void {
      if (n >= MOST) return;
      lists.forEach((a, i) => a.array.set(rows[i], n * a.itemSize));
      n++;
    },
    end(): void {
      g.instanceCount = n;
      mesh.visible = n > 0;
      for (const a of lists) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    },
  };
}

const bodyVertex = /* glsl */ `
attribute vec4 iPlace; // middle on screen, half size
attribute vec4 iFrame;
attribute vec2 iLook;  // mirrored, opacity
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec2 q = position.xy * 2.0;
  vUv = iFrame.xy + (position.xy + 0.5) * iFrame.zw;
  vAlpha = iLook.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(iPlace.x + q.x * iPlace.z * iLook.x, -iPlace.y + q.y * iPlace.w, 0.0, 1.0);
}`;
const bodyFragment = /* glsl */ `
${COMMON}
uniform sampler2D uMap, uData;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 art = texture2D(uMap, vUv);
  float d = (texture2D(uData, vUv).b * 255.0 - 128.0) / 6.0;
  float px = max(fwidth(d), 0.4);
  float a = max(art.a, 1.0 - smoothstep(3.2 - px, 3.2 + px, -d)); // pen outline
  vec3 c = mix(INK, art.rgb * 1.12, art.a);
  if (uImpact > 0.5) c = mix(impactFigure(), impactPage(), art.a * (1.0 - smoothstep(0.1, 0.2, luma(art.rgb))));
  a *= vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c * a, a);
}`;
const beamVertex = /* glsl */ `
attribute vec4 iLine;  // from, to
attribute vec4 iInk;   // colour, strength
attribute float iWide;
varying vec2 vP;
varying vec4 vInk;
void main() {
  vec2 a = vec2(iLine.x, -iLine.y), b = vec2(iLine.z, -iLine.w);
  vec2 dir = normalize(b - a + vec2(0.0001, 0.0));
  vP = vec2(position.x + 0.5, position.y * 2.0);
  vInk = iInk;
  gl_Position = projectionMatrix * viewMatrix * vec4(mix(a, b, vP.x) + vec2(-dir.y, dir.x) * vP.y * iWide, 0.0, 1.0);
}`;
const beamFragment = /* glsl */ `
${COMMON}
varying vec2 vP;
varying vec4 vInk;
void main() {
  float y = abs(vP.y);
  float core = 1.0 - smoothstep(0.12, 0.24, y);
  float sheath = 1.0 - smoothstep(0.34, 0.46, y);
  float glow = pow(1.0 - y, 2.0) * 0.5;
  vec3 c = vInk.rgb * (sheath + glow) + vec3(core);
  float a = max(core, sheath);
  if (uImpact > 0.5) c = impactFigure() * a;
  gl_FragColor = vec4(c, a) * vInk.a;
}`;

/** Servo laser: small machines around a head that burn one point together. The server picks the target and the moment. */
export class Servos {
  private atlas!: Atlas;
  private swarms = new Map<string, Swarm>();
  private bodies!: ReturnType<typeof batch>;
  private beams!: ReturnType<typeof batch>;
  private time = 0;
  private color = new THREE.Color();

  constructor(private world: World, private group: THREE.Object3D) {}

  async preload(renderer: THREE.WebGLRenderer): Promise<void> {
    this.atlas = await loadAtlas("servos");
    const { map, data } = this.atlas.art;
    renderer.initTexture(map);
    renderer.initTexture(data!);
    this.beams = batch({ iLine: 4, iInk: 4, iWide: 1 }, beamVertex, beamFragment, {}, LAYER.air + 4);
    this.bodies = batch({ iPlace: 4, iFrame: 4, iLook: 2 }, bodyVertex, bodyFragment, { uMap: { value: map }, uData: { value: data } }, LAYER.air - 2);
    // One of each far away, so the shaders are built while the game loads
    this.body("skull", -9999, -9999, 0, 1, 0);
    this.beams.add([-9999, -9999, -9990, -9990], [1, 1, 1, 1], [1]);
    this.bodies.end();
    this.beams.end();
    this.group.add(this.beams.mesh, this.bodies.mesh);
  }

  clear(): void { this.swarms.clear(); }

  sync(state: any): void {
    for (const s of this.swarms.values()) s.seen = false;
    for (const [id, a] of this.world.enemies) if (a.state?.servo) this.swarm(id, a, "splinter", IDLE).seen = true;
    state.servos?.forEach((v: any, id: string) => {
      const enemy = v.faction === "enemy";
      const a = (enemy ? this.world.enemies : this.world.players).get(id);
      if (!a) return;
      const s = this.swarm(id, a, enemy ? "splinter" : "skull", v.count);
      if (s.shot !== v) Object.assign(s, { shot: v, volley: v.volley, age: 0, leaving: false });
      s.seen = true;
      [s.tx, s.ty] = [v.tx, v.ty];
      if (v.volley === s.volley) return;
      s.volley = v.volley;
      s.burn = BURN;
      const { light, dark } = KINDS[s.kind];
      a.recoil(Math.atan2(v.ty - a.y, v.tx - a.x), 2);
      this.world.stage.flash(a.x, a.topY, 130, light, 0.8, 0.1);
      if (v.blocked) return;
      const { fx } = this.world.stage;
      fx.spawn(Kind.star, { x: v.tx, y: v.ty - 4, size: 24 + Math.random() * 12, life: 0.15, light: 0xffffff, dark: light });
      for (let i = 0; i < 2; i++) this.world.chunk(v.tx, v.ty, Math.random() * 6.28, light, dark, 2.5);
      this.world.stage.flash(v.tx, v.ty, 150, light, 1.3, 0.12);
    });
    for (const [id, s] of this.swarms) {
      if (s.shot && !state.servos?.has(id)) s.shot = null;
      if (s.seen && (s.shot || s.kind === "splinter")) continue;
      s.leaving = true;
    }
  }

  private swarm(id: string, actor: Actor, kind: KindName, count: number): Swarm {
    let s = this.swarms.get(id);
    if (!s || s.kind !== kind || (s.leaving && kind === "skull" && s.all.length !== count)) {
      // Skulls drop in from above, from all sides; splinters are simply there
      const all = Array.from({ length: count }, (_, i) => {
        const a = (i / count) * 6.283 + Math.random() * 0.6;
        return { x: actor.x + (kind === "skull" ? Math.cos(a) * 150 : 0), y: actor.topY - (kind === "skull" ? 110 + Math.random() * 70 : 0), alpha: 0, seed: Math.random() };
      });
      s = { kind, actor, all, spin: Math.random() * 6, shot: null, volley: 0, burn: 0, age: 0, tx: 0, ty: 0, leaving: false, seen: true };
      this.swarms.set(id, s);
    }
    s.actor = actor;
    return s;
  }

  update(dt: number): void {
    this.time += dt;
    this.bodies.begin();
    this.beams.begin();
    for (const [id, s] of this.swarms) {
      const a = s.actor;
      const k = a.scale;
      s.age += dt;
      s.burn = Math.max(0, s.burn - dt);
      s.spin += dt * (s.shot ? 0.5 : 0.8);
      const n = s.all.length;
      const shown = this.world.stage.isVisible(a.x, a.y, 260);
      const { light, size } = KINDS[s.kind];
      this.color.set(light);
      let gone = true;
      s.all.forEach((o, i) => {
        // Idle: a slow ring over the head. Attacking: a fan to both sides, every one with a clear line
        const turn = s.spin + (i / n) * 6.283;
        let [x, y] = [Math.cos(turn) * 33, Math.sin(turn) * 9 - 2];
        if (s.shot) {
          const fan = Math.PI * (n > 1 ? i / (n - 1) : 0.5);
          x = -Math.cos(fan) * 47;
          y = 20 - Math.sin(fan) * 34;
        }
        y += Math.sin(this.time * 3.4 + o.seed * 6.28) * 2.5;
        if (s.leaving) y -= 190;
        const ease = 1 - Math.exp(-dt * (s.leaving ? 3.5 : s.kind === "skull" ? 13 : 10));
        o.x += (a.x + x * k - o.x) * ease;
        o.y += (a.topY + y * k - o.y) * ease;
        o.alpha += ((s.leaving ? 0 : 1) - o.alpha) * (1 - Math.exp(-dt * (s.leaving ? 6 : 11)));
        if (o.alpha > 0.03) gone = false;
        if (!shown) return;
        const at = s.shot ? Math.atan2(s.ty - o.y, s.tx - o.x) : a.angle;
        // A kick back with every shot
        const kick = s.burn > 0 ? (s.burn / BURN) * 4 : 0;
        this.body(s.kind, o.x - Math.cos(at) * kick, o.y - Math.sin(at) * kick, at, size * k, o.alpha, Math.floor(this.time * FPS + o.seed * 6));
        if (!s.shot) return;
        const [mx, my] = [o.x + Math.cos(at) * 9 * k, o.y + 3 + Math.sin(at) * 6 * k];
        const { r, g, b } = this.color;
        if (s.burn > 0) this.beams.add([mx, my, s.tx, s.ty - 4], [r, g, b, (s.shot.blocked ? 0.35 : 1) * Math.min(1, s.burn / (BURN * 0.6))], [7.5]);
        // Before the first shot: thin lines show who is meant
        else if (!s.shot.firing) this.beams.add([mx, my, s.tx, s.ty - 4], [r, g, b, Math.min(0.5, s.age * 0.9) * (0.7 + 0.3 * Math.sin(this.time * 40 + i))], [2.2]);
      });
      if (s.leaving && gone) this.swarms.delete(id);
    }
    this.bodies.end();
    this.beams.end();
  }

  private body(kind: KindName, x: number, y: number, angle: number, size: number, alpha: number, picture = 0): void {
    const { frames, art } = this.atlas;
    const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
    const list: Frame[] = frames[`${kind}_${DIRS[Math.round((Math.acos(Math.max(-1, Math.min(1, cy))) / Math.PI) * 4)]}`];
    const [fx, fy, w, h] = list[picture % list.length];
    const [W, H] = art.sheet!;
    const unit = (art.unit! * size) / 2;
    this.bodies.add([x, y, w * unit, h * unit], [fx / W, 1 - (fy + h) / H, w / W, h / H], [cx > 0 ? -1 : 1, alpha]);
  }

  lights(add: (x: number, y: number, radius: number, color: number, power: number) => void): void {
    for (const s of this.swarms.values()) if (s.shot) add(s.actor.x, s.actor.topY, 90, KINDS[s.kind].light, 0.5);
  }
}
