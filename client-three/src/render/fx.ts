import * as THREE from "three";
import { FX_FPS } from "../look";
import { BLEND, COMMON, LAYER, shared } from "./glsl";

/** Drawn shapes. The number selects the branch in the shader. */
export const Kind = {
  star: 0, ring: 1, slash: 2, vortex: 3, puff: 4, tracer: 5, splat: 6,
  crack: 7, beam: 8, streaks: 9, plus: 10, shard: 11, cone: 12, dome: 13, cut: 14, arc: 15, warn: 16, dial: 17,
} as const;
export type KindId = (typeof Kind)[keyof typeof Kind];

const vertexShader = /* glsl */ `
uniform vec2 uPos, uScale;
uniform float uAngle;
varying vec2 vP;
varying vec2 vWorld;
void main() {
  vP = position.xy * 2.0;
  float c = cos(uAngle), s = sin(uAngle);
  vec2 l = mat2(c, s, -s, c) * (vP * uScale);
  vWorld = vec2(uPos.x, -uPos.y) + l;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 0.0, 1.0);
}`;

const fragmentShader = /* glsl */ `
${COMMON}
uniform vec2 uScale;
uniform float uT, uSeed, uArc, uAlpha, uAngle;
uniform vec3 uA, uB; // light tone, dark tone
varying vec2 vP;
varying vec2 vWorld;
const float TAU = 6.28318;
float r1(float n) { return hash1(n + uSeed); }

void main() {
  vec2 p = vP;
  float r = length(p), a = atan(p.y, p.x), t = uT;
  float unit = 1.0 / uScale.y;         // one world unit in p space
  float d = 1.0;                       // distance to the shape, negative inside
  float inkW = min(2.0 * unit, 0.3);             // border width
  vec3 fill = uA;
  float alpha = uAlpha;

#if KIND == 0 // impact star: uneven spikes, white heart, hollow at the end
  float N = 11.0, s = (a / TAU + 0.5) * N;
  float tri = 1.0 - abs(fract(s) - 0.5) * 2.0;
  float grow = 1.0 - pow(1.0 - min(t * 2.2 + 0.35, 1.0), 3.0);
  float R = (0.26 + (0.28 + 0.42 * r1(floor(s))) * pow(tri, 1.7)) * grow;
  d = max(r - R, smoothstep(0.45, 1.0, t) * 0.75 * grow - r) * 0.7;
  fill = r < R * 0.55 ? vec3(1.0, 0.99, 0.93) : r < R * 0.8 ? uA : uB;
#elif KIND == 1 // shock ring: 1.0 is the real hit radius
  float R = mix(0.2, 0.97, 1.0 - pow(1.0 - t, 3.0));
  float brush = noise(vec2(a * 5.0 + uSeed, t * 3.0));
  float w = (0.13 * (1.0 - t) + 0.012) * (0.5 + brush);
  d = abs(r - R) - w;
  float ray = abs(fract(a / TAU * 26.0 + uSeed) - 0.5) - 0.12 * (1.0 - t);
  float rays = max(ray * r * 0.3, max(r - R + 0.02, R * (0.55 + 0.3 * r1(floor(a / TAU * 26.0 + uSeed))) - r));
  d = min(d, rays);
  fill = r > R ? uA : uB;
#elif KIND == 2 // bare claws: four torn furrows inside the real cone
  d = 9.0;
  float sweep = mix(-uArc, uArc * 1.7, min(t * 2.4, 1.0));
  float tail = mix(-uArc * 1.4, uArc, smoothstep(0.35, 1.0, t));
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float ri = 0.46 + f * 0.155 + sin(a * 2.0 + f) * 0.025;
    float k = clamp(1.0 - pow(abs(a + 0.12 * (f - 1.5)) / uArc, 2.0), 0.0, 1.0);
    // Thin where the claw bites in, ragged along the lower lip
    float w = 0.058 * k * (0.7 + 0.6 * r1(f)) * mix(0.5, 1.25, smoothstep(-uArc, uArc, a));
    float tear = r < ri ? noise(vec2(a * 22.0, f * 7.0 + uSeed)) * 0.04 * k : 0.0;
    float cut = max(abs(r - ri) - w - tear, max(a - sweep, tail - a) * r);
    if (cut < d) { d = cut; fill = r > ri - w * 0.3 ? uA : uB; }
  }
#elif KIND == 3 // vortex: ink spiral turning into a dark eye
  float s = fract(a / TAU * 3.0 + pow(r, 0.7) * 1.9 + t * 9.0);
  float w = mix(0.34, 0.1, r);
  float arm = (abs(s - 0.5) - w) * 0.35 * max(r, 0.15);
  float edge = r - 0.95 - 0.04 * noise(vec2(a * 6.0, uBoil * 5.0));
  d = max(arm, edge);
  if (r < 0.16) { d = r - 0.16; fill = INK; }
  else fill = s < 0.5 ? uA : uB;
  float body = (1.0 - smoothstep(0.9, 0.96, r)) * 0.4;
  vec3 deep = uB * 0.35;
  float aa0 = fwidth(d);
  float line0 = 1.0 - smoothstep(-aa0, aa0, d);
  float in0 = 1.0 - smoothstep(-aa0, aa0, d + inkW);
  vec3 c0 = mix(deep, mix(INK, fill, in0), line0);
  float a0 = max(line0 * 0.62, body) * alpha; // fighters stay visible inside
  if (uImpact > 0.5) c0 = impactFigure();
  gl_FragColor = vec4(c0 * a0, a0);
  return;
#elif KIND == 4 // smoke: a clump of circles in two tones
  d = 9.0;
  float lit = 9.0;
  float s = 1.0 - smoothstep(0.35, 1.0, t);
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    vec2 o = vec2(r1(f) - 0.5, r1(f + 9.0) - 0.5) * 0.95;
    float R = (0.3 + 0.25 * r1(f + 4.0)) * s;
    d = min(d, length(p - o * (0.6 + t * 0.6)) - R);
    lit = min(lit, length(p - o * (0.6 + t * 0.6) - vec2(-0.1, 0.13)) - R * 0.72);
  }
  fill = lit < 0.0 ? uA : uB;
#elif KIND == 5 // laser: white-hot core in a coloured sheath, light rather than ink
  float along = p.x * 0.5 + 0.5;
  float taper = smoothstep(0.0, 0.55, along) * (1.0 - smoothstep(0.94, 1.0, along));
  float y = abs(p.y);
  float core = 1.0 - smoothstep(0.13 * taper, 0.13 * taper + 0.07, y);
  float sheath = 1.0 - smoothstep(0.3 * taper, 0.3 * taper + 0.08, y);
  float glow = pow(max(0.0, 1.0 - y), 2.2) * taper * 0.55;
  float a5 = max(core, sheath) * taper;
  vec3 c5 = mix(uB, uA, sheath) * (glow + sheath * 0.8) + vec3(core);
  if (uImpact > 0.5) { c5 = impactFigure() * a5; glow = 0.0; }
  gl_FragColor = vec4(c5 * taper, a5) * uAlpha; // low alpha over bright colour adds light
  return;
#elif KIND == 6 // splat: blot plus thrown drops, lies on the floor
  float s = min(1.0, t * 14.0 + 0.4);
  float R = (0.3 + 0.24 * noise(vec2(a * 1.6 + 7.0, uSeed)) + 0.16 * pow(noise(vec2(a * 4.0, uSeed + 3.0)), 3.0)) * s;
  d = r - R;
  for (int i = 0; i < 7; i++) {
    float f = float(i), an = r1(f) * TAU;
    vec2 o = vec2(cos(an), sin(an)) * (0.45 + 0.45 * r1(f + 5.0)) * s;
    d = min(d, length(p - o) - 0.03 - 0.07 * r1(f + 2.0));
  }
  fill = noise(p * 5.0 + uSeed) > 0.55 ? uA : uB;
  alpha *= 1.0 - smoothstep(0.75, 1.0, t);
#elif KIND == 7 // cracked ground, running toward +x
  d = 9.0;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float an = (f / 5.0 - 0.5) * uArc * 2.0 + (r1(f) - 0.5) * 0.3;
    float bend = (noise(vec2(r * 7.0, f * 5.0 + uSeed)) - 0.5) * 0.55;
    float len = (0.6 + 0.4 * r1(f + 3.0)) * min(1.0, t * 12.0 + 0.3);
    float da = abs(atan(sin(a - an - bend), cos(a - an - bend)));
    float w = 0.032 * (1.0 - r / len);
    d = min(d, max(da * r - w, r - len));
  }
  fill = INK;
  alpha *= 0.85 * (1.0 - smoothstep(0.6, 1.0, t));
#elif KIND == 8 // loot beam: rises from the card
  float y = p.y * 0.5 + 0.5;
  float w = (0.34 + 0.05 * sin(uTime * 4.0)) * (1.0 - y * 0.55);
  float bands = step(0.5, fract(y * 7.0 - uTime * 0.9 + p.x * 0.6));
  float in_ = 1.0 - smoothstep(w - 0.06, w, abs(p.x));
  float core = 1.0 - smoothstep(w * 0.3, w * 0.36, abs(p.x));
  float a1 = in_ * pow(1.0 - y, 1.3) * mix(0.42, 0.62, bands) * uAlpha + core * pow(1.0 - y, 2.0) * 0.6 * uAlpha;
  if (uImpact > 0.5) a1 = 0.0;
  gl_FragColor = vec4(mix(uA, vec3(1.0), core * 0.7) * a1, a1);
  return;
#elif KIND == 9 // speed lines along x
  float rows = 9.0;
  float row = floor((p.y * 0.5 + 0.5) * rows);
  float y = fract((p.y * 0.5 + 0.5) * rows) - 0.5;
  float x0 = mix(-1.0, 0.5, r1(row)) + t * 0.7;
  float len = 0.7 + 0.9 * r1(row + 3.0);
  float k = clamp((p.x - x0) / len, 0.0, 1.0);
  float w = 0.4 * sin(k * 3.1416) * (1.0 - t);
  d = (abs(y) - w) / rows * 2.0;
  if (k <= 0.0 || k >= 1.0) d = 1.0;
  fill = r1(row + 6.0) > 0.4 ? vec3(1.0) : uA;
  inkW *= 0.6;
#elif KIND == 10 // healing crosses drifting up inside the radius
  vec2 g = p * 3.2 + vec2(0.0, -t * 2.2);
  vec2 id = floor(g);
  vec2 q = fract(g) - 0.5 - (vec2(hash2(id + uSeed), hash2(id + uSeed + 7.0)) - 0.5) * 0.4;
  float s = (0.16 + 0.16 * hash2(id + 3.0)) * step(0.45, hash2(id + uSeed + 1.0)) * (1.0 - smoothstep(0.6, 1.0, t));
  float w = s * 0.38;
  d = min(max(abs(q.x) - s, abs(q.y) - w), max(abs(q.x) - w, abs(q.y) - s)) / 3.2;
  if (r > 0.95 || s < 0.02) d = 1.0;
#elif KIND == 11 // flying chunk
  float spin = uAngle;
  float s = floor((a / TAU + 0.5) * 5.0);
  float c5 = (fract((a / TAU + 0.5) * 5.0) - 0.5) * TAU / 5.0;
  d = r * cos(c5) - (0.42 + 0.3 * r1(s)) * (1.0 - smoothstep(0.7, 1.0, t));
  fill = sin(a + spin) + cos(a + spin) * 0.4 > 0.0 ? uA : uB;
#elif KIND == 12 // aimed blast area, e.g. shock
  float k = 1.0 - smoothstep(0.0, 1.0, t);
  float in_ = step(abs(a), uArc) * step(r, 0.98);
  float pen = strokes(vWorld, 7.0, 0.35 * k);
  float a2 = in_ * pen * k * 0.75 * uAlpha;
  if (uImpact > 0.5) a2 = 0.0;
  gl_FragColor = vec4(uA * a2, a2);
  return;
#elif KIND == 13 // half-dome of golden light over the ground. uArc is its health: it dims and cracks
  float y = p.y + 0.72;                 // 0 on the ground line
  float round_ = y > 0.0 ? y / 1.66 : -y / 0.24;
  float R = length(vec2(p.x / 0.94, round_));
  float in_ = 1.0 - smoothstep(0.985, 1.0, R);
  // Plates of light that follow the curve
  float bulge = 1.0 / sqrt(max(0.08, 1.0 - R * R * 0.9));
  vec2 g = vec2(p.x, y) * 5.2 * mix(1.0, bulge, 0.35);
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 q = abs(fract(g) - 0.5);
  float seam = smoothstep(0.42, 0.47, max(q.x, q.y));
  float rim = smoothstep(0.8, 0.99, R);
  float sweep = exp(-pow((y - fract(t * 4.0) * 2.4 + 0.2) * 7.0, 2.0));
  float weak = 1.0 - uArc;
  float crackle = abs(noise(p * 4.5 + uSeed) - 0.5) + abs(noise(p * 11.0 + uSeed) - 0.5) * 0.25;
  float crack = (1.0 - smoothstep(0.012, 0.03, crackle)) * step(0.12, weak) * step(noise(p * 1.3 + 9.0), weak * 1.25);
  float a3 = in_ * (0.17 + 0.26 * seam + 0.75 * rim + 0.4 * sweep) * mix(0.6, 1.0, uArc) * uAlpha;
  vec3 c3 = mix(uB, uA, clamp(rim + sweep + seam * 0.5, 0.0, 1.0));
  c3 = mix(c3, vec3(1.0, 0.98, 0.9), crack);
  a3 = max(a3, in_ * crack * 0.9 * uAlpha);
  if (uImpact > 0.5) a3 = 0.0;
  gl_FragColor = vec4(c3 * a3, a3 * 0.7);
  return;
#elif KIND == 14 // sword: one broad cut. 1.0 is the real reach, uArc the real half angle
  float go = 1.0 - pow(1.0 - min(t * 2.0, 1.0), 2.0);
  float lead = mix(-uArc, uArc, go);
  float trail = mix(-uArc, uArc * 1.05, smoothstep(0.3, 1.0, t));
  float k = clamp((a - trail) / max(0.05, lead - trail), 0.0, 1.0); // 0 at the tail, 1 at the blade
  float torn = (noise(vec2(a * 9.0, uSeed)) - 0.5) * 0.1 + (noise(vec2(a * 30.0, uSeed + 4.0)) - 0.5) * 0.05;
  float wide = 0.5 * pow(k, 0.8) * (1.0 - pow(k, 14.0)) + 0.01;
  float rim = 0.97 - 0.03 * (1.0 - k);
  d = max(max(r - rim, rim - wide + torn - r), max(a - lead, trail - a) * r);
  float depth = (rim - r) / max(wide, 0.02);
  fill = depth < 0.3 ? vec3(0.97, 1.0, 1.0) : depth < 0.68 + torn * 2.0 ? uA : uB;
  // Loose strokes that follow the blade
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float ri = rim - wide - 0.07 - f * 0.085;
    float s = max(abs(r - ri) - 0.016 * k, max(a - lead + 0.15 * f, trail + 0.1 * f - a) * r);
    if (s < d) { d = s; fill = uA; }
  }
#elif KIND == 15 // the arc that flies on, toward +x. uArc is how much of its strength is left
  vec2 q = p + vec2(0.12 * sin(p.y * 9.0 + uT * 60.0) * 0.12, 0.0);
  float front = length(q - vec2(-0.35, 0.0)) - 0.97;
  float back = length(q - vec2(mix(-0.56, -0.92, uArc), 0.0)) - mix(0.99, 1.1, uArc);
  float rag = (noise(vec2(p.y * 7.0 + uSeed, t * 40.0)) - 0.5) * 0.16;
  d = max(front, -back + rag);
  fill = front > -0.09 ? vec3(0.97, 1.0, 1.0) : front > -0.24 ? uA : uB;
  for (int i = 0; i < 4; i++) { // torn off behind it
    float f = float(i);
    vec2 o = vec2(-0.2 - 0.5 * fract(r1(f) + t * 6.0), (r1(f + 3.0) - 0.5) * 1.3);
    float s = max(abs(p.y - o.y) - 0.022 * uArc, abs(p.x - o.x) - 0.2);
    if (s < d) { d = s; fill = uA; }
  }
#elif KIND == 16 // where a blow will fall: 1.0 is the real reach, uArc the real half angle. Full when it comes
  float gap = 0.985 - r;
  if (uArc < 3.1) gap = min(gap, (uArc - abs(a)) * r);
  float in_ = step(0.0, gap);
  float rim = 1.0 - smoothstep(2.5 * unit, 4.0 * unit, gap);
  float full = step(r, 0.985 * t);
  float a4 = in_ * max(rim * 0.9, 0.13 + full * (0.17 + 0.3 * strokes(vWorld, 8.0, 0.5))) * uAlpha;
  if (uImpact > 0.5) a4 = 0.0;
  gl_FragColor = vec4(uA * a4, a4);
  return;
#elif KIND == 17 // a clock on the ground, from the top around. uArc is how full it is
  float track = step(abs(r - 0.93), 0.05);
  float on = step(fract(atan(p.x, p.y) / TAU), uArc) * step(abs(r - 0.93), 0.032);
  float a6 = max(track * 0.7, on) * uAlpha;
  if (uImpact > 0.5) a6 = 0.0;
  gl_FragColor = vec4(mix(INK, uA, on) * a6, a6);
  return;
#endif

  float aa = max(fwidth(d), 0.0001);
  float shape = 1.0 - smoothstep(-aa, aa, d - inkW * 0.5);
  float inner = 1.0 - smoothstep(-aa, aa, d + inkW * 0.5);
  vec3 c = mix(INK, fill, inner);
  if (uImpact > 0.5) c = mix(impactPage(), impactFigure(), inner);
  float al = shape * alpha;
  if (al < 0.004) discard;
  gl_FragColor = vec4(c * al, al);
}`;

export interface FxOptions {
  x: number;
  y: number;
  /** Half size in world units; for round effects this is the radius. */
  size: number | [number, number];
  life: number;
  angle?: number;
  light?: number;
  dark?: number;
  arc?: number;
  alpha?: number;
  /** World units per second. */
  vx?: number;
  vy?: number;
  /** Height above the floor, with gravity: for debris. */
  up?: number;
  spin?: number;
  layer?: number;
  seed?: number;
  delay?: number;
  /** Loop the shape's clock instead of ending; caller removes it. */
  loop?: boolean;
}

export class Fx {
  age = 0;
  dead = false;
  x: number;
  y: number;
  private h = 0;
  private vh: number;
  angle: number;

  /** Change the size of a running effect. */
  resize(x: number, y: number): void { this.u.uScale.value.set(x, y); }

  constructor(readonly mesh: THREE.Mesh, readonly u: Record<string, THREE.IUniform>, readonly o: FxOptions, readonly kind: KindId) {
    this.x = o.x;
    this.y = o.y;
    this.vh = o.up ?? 0;
    this.angle = o.angle ?? 0;
    this.age = -(o.delay ?? 0);
    this.apply(0);
  }

  apply(dt: number): void {
    const o = this.o;
    this.age += dt;
    this.mesh.visible = this.age >= 0;
    if (this.age < 0) return;
    this.x += (o.vx ?? 0) * dt;
    this.y += (o.vy ?? 0) * dt;
    if (o.up) {
      this.h = Math.max(0, this.h + this.vh * dt);
      this.vh -= 620 * dt;
    }
    if (o.spin) this.angle += o.spin * dt;
    // Shapes change on held frames; positions stay smooth.
    const held = Math.floor(this.age * FX_FPS) / FX_FPS;
    this.u.uT.value = o.loop ? (held * 0.1) % 1000 : Math.min(1, held / o.life);
    this.u.uPos.value.set(this.x, this.y - this.h);
    this.u.uAngle.value = -this.angle; // server angles go clockwise on screen
    if (!o.loop && this.age >= o.life) this.dead = true;
  }
}

const quad = new THREE.PlaneGeometry(1, 1);

export class FxLayer {
  readonly group = new THREE.Group();
  private live: Fx[] = [];
  private pool = new Map<KindId, THREE.Mesh[]>();
  private boltMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private boltMaterial(color: number): THREE.MeshBasicMaterial {
    let m = this.boltMaterials.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
      this.boltMaterials.set(color, m);
    }
    return m;
  }
  private bolts: { mesh: THREE.Mesh[]; age: number; life: number; redraw: () => void; frame: number }[] = [];

  /** One of each, out of sight, so their shaders can be built while the game loads. */
  warm(): void {
    // Enough of each for a busy fight, so none has to be made during one
    const many: Partial<Record<KindId, number>> = { [Kind.shard]: 110, [Kind.puff]: 40, [Kind.tracer]: 30, [Kind.star]: 12, [Kind.streaks]: 12, [Kind.crack]: 12, [Kind.splat]: 14 };
    for (const kind of Object.values(Kind)) for (let i = 0; i < (many[kind] ?? 5); i++) this.spawn(kind, { x: -9999, y: -9999, size: 1, life: 0.01 });
    this.bolt(-9999, -9999, -9990, -9990, 0xffffff, 0.01);
  }

  spawn(kind: KindId, o: FxOptions): Fx {
    let mesh = this.pool.get(kind)?.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(
        quad,
        new THREE.ShaderMaterial({
          defines: { KIND: kind },
          vertexShader,
          fragmentShader,
          uniforms: {
            ...shared,
            uPos: { value: new THREE.Vector2() },
            uScale: { value: new THREE.Vector2() },
            uAngle: { value: 0 }, uT: { value: 0 }, uSeed: { value: 0 }, uArc: { value: 0.6 }, uAlpha: { value: 1 },
            uA: { value: new THREE.Color() },
            uB: { value: new THREE.Color() },
          },
          ...BLEND,
        }),
      );
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    const u = (mesh.material as THREE.ShaderMaterial).uniforms;
    const [sx, sy] = typeof o.size === "number" ? [o.size, o.size] : o.size;
    u.uScale.value.set(sx, sy);
    u.uSeed.value = o.seed ?? Math.random() * 100;
    u.uArc.value = o.arc ?? 0.6;
    u.uAlpha.value = o.alpha ?? 1;
    u.uA.value.set(o.light ?? 0xffffff);
    u.uB.value.set(o.dark ?? 0x999999);
    mesh.renderOrder = o.layer ?? LAYER.air;
    const fx = new Fx(mesh, u, o, kind);
    this.live.push(fx);
    return fx;
  }

  /** Lightning: a jagged ribbon, ink outside, colour, white core. */
  bolt(x1: number, y1: number, x2: number, y2: number, color: number, life = 0.3): void {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 2) return;
    const layers = [[9, 0x140f1c], [5.5, color], [2.2, 0xffffff]] as const;
    const meshes = layers.map(([, c], i) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMaterial(c));
      mesh.frustumCulled = false;
      mesh.renderOrder = LAYER.air + 10 + i;
      this.group.add(mesh);
      return mesh;
    });
    const entry = { mesh: meshes, age: 0, life, frame: -1, redraw: () => {} };
    entry.redraw = () => {
      const n = Math.max(4, Math.round(len / 22));
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 26;
        pts.push([x1 + ((x2 - x1) * i) / n + nx * j, y1 + ((y2 - y1) * i) / n + ny * j]);
      }
      const forks = [pts];
      if (n > 5) {
        const k = 1 + Math.floor(Math.random() * (n - 2));
        const [fx, fy] = pts[k];
        const an = Math.atan2(y2 - y1, x2 - x1) + (Math.random() < 0.5 ? -0.8 : 0.8);
        forks.push([[fx, fy], [fx + Math.cos(an) * 18, fy + Math.sin(an) * 18], [fx + Math.cos(an * 1.1) * 38, fy + Math.sin(an * 1.1) * 38]]);
      }
      const fade = 1 - entry.age / life;
      layers.forEach(([w], i) => {
        meshes[i].geometry.dispose();
        meshes[i].geometry = ribbon(forks, w * (0.45 + 0.55 * fade));
      });
    };
    entry.redraw();
    this.bolts.push(entry);
  }

  update(dt: number): void {
    let died = false;
    for (const fx of this.live) {
      fx.apply(dt);
      if (fx.dead) {
        died = true;
        fx.mesh.visible = false;
        const list = this.pool.get(fx.kind) ?? [];
        list.push(fx.mesh);
        this.pool.set(fx.kind, list);
      }
    }
    if (died) this.live = this.live.filter((f) => !f.dead);
    if (this.bolts.length) this.bolts = this.bolts.filter((b) => {
      b.age += dt;
      const frame = Math.floor(b.age * FX_FPS);
      if (frame !== b.frame) {
        b.frame = frame;
        b.redraw();
      }
      if (b.age < b.life) return true;
      for (const m of b.mesh) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      return false;
    });
  }

  clear(): void {
    for (const f of this.live) f.dead = true;
    for (const b of this.bolts) b.age = b.life;
    this.update(0);
  }

  get count(): number {
    return this.live.length + this.bolts.length;
  }
}

function ribbon(lines: [number, number][][], width: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const pts of lines) {
    const base = pos.length / 3;
    pts.forEach(([x, y], i) => {
      const [ax, ay] = pts[Math.max(0, i - 1)];
      const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const w = (width / 2) * (1 - 0.75 * (i / (pts.length - 1)) ** 2);
      const ox = (-(by - ay) / l) * w;
      const oy = ((bx - ax) / l) * w;
      pos.push(x + ox, -(y + oy), 0, x - ox, -(y - oy), 0);
      if (i) {
        const k = base + i * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
