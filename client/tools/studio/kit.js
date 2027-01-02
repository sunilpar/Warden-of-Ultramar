import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/*
 * The studio builds figures from simple parts, poses them, and draws each pose
 * as an inked, painted 2D frame. Nothing 3D reaches the game: it only gets the
 * finished drawings and a surface-direction image for the comic lighting.
 * Units: 1 = roughly a leg. Figures face +Z (toward the viewer), y is up.
 */

// ------------------------------------------------------------- materials

const gVert = /* glsl */ `
out vec3 vP; out vec3 vN; out float vZ; out vec3 vO;
void main() {
  vO = position; vP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal; vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const noiseGlsl = /* glsl */ `
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const gFrag = /* glsl */ `
precision highp float;
in vec3 vP; in vec3 vN; in float vZ; in vec3 vO;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
uniform vec3 uA, uB; uniform float uId, uEmit, uGloss, uGrain, uPattern, uSeed, uFreq, uBlot;
${noiseGlsl}
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 q = vP + uSeed;
  // Gouache: a few flat blotches, never a smooth gradient
  float b = n3(q * 5.0 * uGrain) * 0.6 + n3(q * 13.0 * uGrain) * 0.4;
  vec3 c = mix(uA, uB, (smoothstep(0.52, 0.56, b) * 0.55 + smoothstep(0.66, 0.69, b) * 0.45) * uBlot);
  float cut = 0.0;
  if (uPattern == 1.0) cut = step(0.62, fract(vP.y * uFreq + 0.2));                        // slats
  if (uPattern == 2.0) cut = step(0.5, fract(vP.y * uFreq + n3(q * 9.0) * 0.5));            // hide bands
  if (uPattern == 3.0) cut = step(0.7, n3(vec3(q.x * uFreq, q.y * 1.2, q.z * uFreq)));      // cloth folds
  if (uPattern == 4.0) { vec3 g = abs(fract(vP * uFreq) - 0.5); cut = step(0.44, max(g.x, g.y)); } // plates
  if (uPattern == 5.0) cut = step(0.63, n3(q * uFreq));                                      // spots
  if (uPattern == 6.0) cut = step(0.5, fract((vP.x + vP.y) * uFreq));                        // hazard stripes
  if (uPattern > 0.0) c = mix(c, uPattern == 6.0 ? vec3(0.09, 0.08, 0.1) : uB * 0.62, cut);
  // Dry-brush scratches
  float s = n3(vec3(q.x * 60.0, q.y * 7.0, q.z * 60.0) * 0.6);
  c *= 1.0 - 0.18 * step(0.76, s) * (1.0 - uEmit) * uBlot;
  o0 = vec4(c, 1.0);
  o1 = vec4(n, uId);
  o2 = vec4(vZ, uEmit, uGloss, 1.0);
}`;

// Colours are display colours everywhere, as in the game
THREE.ColorManagement.enabled = false;

let nextId = 1;
/** How strongly the blotches and scratches show. `shoot` sets it from `view.blot`. */
const blot = { value: 1 };
/** a = main colour, b = the darker or lighter blotches painted into it. */
export function mat(a, b = null, o = {}) {
  const A = new THREE.Color(a);
  const B = b === null ? A.clone().multiplyScalar(0.8) : new THREE.Color(b);
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: gVert, fragmentShader: gFrag, side: THREE.DoubleSide,
    uniforms: {
      uA: { value: A }, uB: { value: B }, uId: { value: o.id ?? nextId++ }, uEmit: { value: o.emit ?? 0 }, uGloss: { value: o.gloss ?? 0 },
      uGrain: { value: o.grain ?? 1 }, uPattern: { value: o.pattern ?? 0 }, uFreq: { value: o.freq ?? 10 }, uSeed: { value: o.seed ?? nextId * 3.7 }, uBlot: blot,
    },
  });
}

// ------------------------------------------------------------- geometry

export const box = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const ball = (x, y = x, z = x) => new THREE.SphereGeometry(1, 28, 20).scale(x, y, z);
export const cyl = (top, bottom, h, seg = 22) => new THREE.CylinderGeometry(top, bottom, h, seg);
export const cone = (r, h, seg = 14) => new THREE.ConeGeometry(r, h, seg);
export const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 18);
export const ring = (R, r, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, 10, 36, arc);
/** Open shell of a ball: 1 = whole, 0.5 = half dome, opening downward. */
export const shell = (r, part) => new THREE.SphereGeometry(r, 32, 18, 0, Math.PI * 2, 0, Math.PI * part);
export const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 26);
export const tube = (pts, r, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 9);
export const plate = (pts, d, bevel = 0.012) =>
  new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -d / 2);
/** A horn: tube that thins toward its tip. */
export function horn(pts, r, seg = 18) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, r, 10);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const c = curve.getPointAt(i / seg);
    const k = Math.max(0.03, 1 - (i / seg) ** 1.3);
    for (let j = 0; j <= 10; j++) {
      const at = i * 11 + j;
      v.fromBufferAttribute(pos, at).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(at, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

export const node = (parent, p = [0, 0, 0], r = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.set(...r);
  parent?.add(g);
  return g;
};
export function put(parent, geo, material, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...p);
  m.rotation.set(...r);
  Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  parent.add(m);
  return m;
}

// ------------------------------------------------------------------- rig

const DOWN = new THREE.Vector3(0, -1, 0);
/** Two-part limb hanging down -Y. `reach` bends it so its end meets a point. */
export function limb(parent, at, a, b) {
  const top = node(parent, at);
  const low = node(top, [0, -a, 0]);
  const end = node(low, [0, -b, 0]);
  return {
    top, low, end, a, b,
    /** target and pole (where the joint points) are in the parent's space. */
    reach(target, pole = [0, 0, 1], endRot = null) {
      const o = top.position;
      const t = new THREE.Vector3(...target).sub(o);
      const len = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, t.length()));
      const dir = t.clone().normalize();
      const side = new THREE.Vector3(...pole);
      side.addScaledVector(dir, -side.dot(dir)).normalize();
      const along = (a * a - b * b + len * len) / (2 * len);
      const out = Math.sqrt(Math.max(0, a * a - along * along));
      const joint = dir.clone().multiplyScalar(along).addScaledVector(side, out);
      const frame = (d, s) => { // -Y along the bone, +Z toward the pole
        const y = d.clone().normalize().negate();
        const z = s.clone().addScaledVector(y, -s.dot(y)).normalize();
        const x = new THREE.Vector3().crossVectors(y, z);
        return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      };
      const q1 = frame(joint, side);
      const q2 = frame(dir.clone().multiplyScalar(len).sub(joint), side);
      top.quaternion.copy(q1);
      low.quaternion.copy(q1.clone().invert().multiply(q2));
      // Hands and feet keep their own direction, whatever the limb does
      end.quaternion.copy(q2.clone().invert());
      if (endRot) end.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...endRot)));
    },
  };
}

export const lerp = (a, b, k) => a + (b - a) * k;
export const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
/** Keys: [[time, value or array], ...]. Eases between them. */
export function keys(t, list) {
  let i = 0;
  while (i < list.length - 2 && t > list[i + 1][0]) i++;
  const [[t0, a], [t1, b]] = [list[i], list[i + 1]];
  let k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  k = k * k * (3 - 2 * k);
  return Array.isArray(a) ? mix3(a, b, k) : lerp(a, b, k);
}
export const sin = (t) => Math.sin(t * Math.PI * 2);
export const cos = (t) => Math.cos(t * Math.PI * 2);

/** Foot path for a walk: flat and steady on the ground, lifted on the way forward. */
export function step(t, stride, lift) {
  t = ((t % 1) + 1) % 1;
  if (t < 0.55) return { z: lerp(stride, -stride, t / 0.55), y: 0, tip: t > 0.42 ? (t - 0.42) * 3 : t < 0.07 ? (t - 0.07) * 4 : 0 };
  const k = (t - 0.55) / 0.45;
  return { z: lerp(-stride, stride, k * k * (3 - 2 * k)), y: Math.sin(k * Math.PI) * lift, tip: lerp(0.45, -0.28, k) };
}

// -------------------------------------------------------------- ink pass

const inkFrag = /* glsl */ `
precision highp float;
uniform sampler2D t0, t1, t2; uniform vec2 uRes, uOff; uniform float uPx, uLine, uUnit, uFlat, uPlane;
// Painted light, only with view.lit
uniform float uLit; uniform vec3 uKey, uSun, uShade, uRim, uCam, uUp, uBack; uniform vec2 uRimDir, uHalf; uniform sampler2D uShadow; uniform mat4 uSunView;
uniform vec4 uLampAt[24]; uniform vec3 uLampColor[24]; uniform float uBias, uWob;
in vec2 vUv; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
${noiseGlsl}
const vec3 INK = vec3(0.078, 0.059, 0.11);
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec4 a = texture(t0, vUv), g = texture(t1, vUv), d = texture(t2, vUv);
  vec2 p = vUv * uRes + uOff;
  float hand = n3(vec3(p / (uPx * 9.0), 1.0));       // uneven pen pressure
  float R = uPx * uLine * (0.65 + 0.8 * hand);
  if (a.a < 0.5) { o0 = vec4(INK, 0.0); o1 = vec4(0.5, 0.5, 1.0, 0.0); return; }
  vec3 n = normalize(g.xyz);
  float ink = 0.0, hi = 0.0, ao = 0.0;
  for (int i = 0; i < 12; i++) {
    float an = float(i) * 0.5236;
    vec2 dir = vec2(cos(an), sin(an));
    // Heavier lines toward the lower right, away from the light
    float w = R * (1.0 + 0.45 * dot(dir, vec2(-0.6, 0.8)));
    for (int k = 1; k <= 2; k++) {
      vec2 uv = vUv + dir * w * float(k) * 0.5 / uRes;
      vec4 gn = textureLod(t1, uv, 0.0), dn = textureLod(t2, uv, 0.0);
      if (dn.a < 0.5) { if (k == 1) ink = 1.0; continue; }
      float slope = (1.0 - abs(n.z)) * 2.2 + 0.4;
      float dz = d.x - dn.x;                          // > 0: neighbour is in front
      if (dz > 0.045 + slope * w / uUnit) ink = 1.0;
      if (k == 1) {
        if (abs(gn.a - g.a) > 0.5 && gn.a > g.a && abs(dz) < 0.2) ink = max(ink, 0.95);
        vec3 nn = normalize(gn.xyz);
        float c = dot(n, nn);
        float bend = dot(nn.xy - n.xy, dir);
        if (abs(gn.a - g.a) < 0.5 && c < 0.5 && bend < 0.0 && abs(dz) < 0.12) ink = max(ink, 0.85);
        if (bend > 0.35 && dot(n.xy, vec2(-0.5, 0.75)) > 0.1) hi = max(hi, smoothstep(0.35, 0.8, bend));
      }
    }
    for (int k = 1; k <= 3; k++) {
      vec4 dn = textureLod(t2, vUv + dir * uUnit * 0.035 * float(k) / uRes, 0.0);
      // uPlane: a slanted floor falls away by itself, that is no hollow
      float gap = d.x - dn.x + uPlane * dot(n.xy, dir) / max(n.z, 0.25) * 0.035 * float(k);
      if (dn.a > 0.5) ao += smoothstep(0.015, 0.09, gap) * (1.0 - smoothstep(0.35, 0.8, gap));
    }
  }
  ao /= 36.0;
  vec3 c = a.rgb;
  float lit = 1.0 - d.y;
  // Shade where parts meet, in two flat steps; the lighter one is hatched
  float s1 = smoothstep(0.30, 0.33, ao), s2 = smoothstep(0.16, 0.18, ao) * (1.0 - s1);
  vec2 hp = mat2(0.8, -0.6, 0.6, 0.8) * p / uPx;
  float hatch = step(0.52, fract(hp.x / 5.2 + n3(vec3(hp * 0.05, 3.0)) * 0.8)) * step(0.3, n3(vec3(hp.x * 0.19, hp.y * 0.04, 7.0)));
  c = mix(c, c * vec3(0.44, 0.40, 0.58), s1 * lit * uFlat);
  c = mix(c, c * vec3(0.52, 0.47, 0.64), s2 * hatch * lit * uFlat);
  // Worn edges catch the light
  float worn = n3(vec3(p / (uPx * 5.0), 5.0));
  c = mix(c, c * 1.3 + 0.13, hi * smoothstep(0.25, 0.5, worn) * (0.55 + 0.45 * d.z) * lit);
  if (uLit > 0.5) {
    // Light in clean steps, like a cover painting: shade, half tone, light, then metal and lamps on top
    vec3 N = normalize(vec3(n.x, 0.0, 0.0) + uUp * n.y + uBack * n.z);
    vec2 s = (vUv * 2.0 - 1.0) * uHalf;
    vec3 P = uCam + vec3(s.x, 0.0, 0.0) + uUp * s.y - uBack * d.x;
    float wob = (n3(vec3(p / (uPx * 14.0), 9.0)) - 0.5) * 0.16 * uWob;
    vec4 sp = uSunView * vec4(P + N * 0.02, 1.0);
    vec3 sq = sp.xyz * 0.5 + 0.5;
    float seen = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) seen += step(sq.z - uBias, texture(uShadow, sq.xy + vec2(x, y) * 0.0011).r);
    seen = smoothstep(0.35, 0.65, seen / 9.0 + wob * 0.5);
    float k = dot(N, uKey) * seen + wob;
    float shade = 1.0 - smoothstep(0.02, 0.10, k), top = smoothstep(0.62, 0.72, k);
    vec3 base = a.rgb * mix(1.0, 0.72, smoothstep(0.1, 0.5, ao));
    vec3 lc = mix(base, base * uSun * 1.24 + uSun * 0.03, top);
    lc = mix(lc, base * uShade, shade);
    lc = mix(lc, lc * uShade * 1.15, s1 * 0.8); lc = mix(lc, lc * mix(vec3(1.0), uShade, 0.8), hatch * smoothstep(0.02, 0.3, shade) * 0.35);
    vec3 R = reflect(-uBack, N);
    if (d.z > 1.5) {
      // Metal: dark horizon, bright sky, a white glint
      float m = R.y * 0.5 + 0.64 + R.x * -0.12 + wob * 0.6;
      vec3 g = base * 0.26;
      g = mix(g, base * 0.62, smoothstep(0.2, 0.24, m)); g = mix(g, base * 0.36, smoothstep(0.44, 0.47, m) * (1.0 - smoothstep(0.52, 0.55, m)));
      g = mix(g, base * 1.08, smoothstep(0.55, 0.59, m)); g = mix(g, base * 1.4 + 0.12, smoothstep(0.76, 0.8, m)); g = mix(g, vec3(1.0, 0.97, 0.88), smoothstep(0.93, 0.95, m));
      lc = mix(g, g * uShade * 1.1, (1.0 - seen) * 0.75);
    } else if (d.z > 0.5) lc = mix(lc, lc * 1.35 + uSun * 0.2, smoothstep(0.955, 0.965, dot(N, normalize(uKey + uBack)) + wob * 0.04) * seen);
    lc = mix(lc, lc * 1.3 + 0.1, hi * smoothstep(0.25, 0.5, worn) * 0.6);
    float edge = pow(1.0 - clamp(n.z, 0.0, 1.0), 1.6) * smoothstep(0.15, 0.6, dot(normalize(n.xy + 1e-4), uRimDir));
    lc += uRim * smoothstep(0.24, 0.34, edge) * (0.35 + 0.65 * step(0.5, d.z));
    for (int i = 0; i < 24; i++) {
      vec3 to = uLampAt[i].xyz - P; float far = length(to); if (uLampAt[i].w <= 0.0) continue;
      float fall = max(0.0, 1.0 - far / uLampAt[i].w); fall *= fall;
      float hit = fall * (0.18 + 0.82 * max(0.0, dot(N, to / far)));
      hit = mix(hit, floor(hit * 7.0 + 0.5 + wob * 2.0) / 7.0, 0.55);
      lc += (base * 1.6 + 0.10) * uLampColor[i] * hit;
    }
    // What shines keeps its colour, but its planes still read
    c = mix(lc, a.rgb * mix(0.62, 1.22, smoothstep(-0.2, 0.9, dot(N, uKey))) + 0.12 * step(0.86, dot(N, uKey)), d.y);
  }
  c = mix(c, min(c * 1.25, 1.0), d.y);
  c = mix(c, uLit > 0.5 ? INK + c * 0.10 : INK, ink * (1.0 - 0.55 * d.y));
  o0 = vec4(c, 1.0);
  o1 = vec4(n.xy * 0.5 + 0.5, 1.0, 1.0);
}`;
const downFrag = /* glsl */ `
precision highp float;
uniform sampler2D t0, t1; uniform vec2 uRes; uniform int uSS; uniform int uWhich; out vec4 o;
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * uSS; vec4 s = vec4(0.0);
  for (int y = 0; y < uSS; y++) for (int x = 0; x < uSS; x++) {
    vec4 c = uWhich == 0 ? texelFetch(t0, b + ivec2(x, y), 0) : texelFetch(t1, b + ivec2(x, y), 0);
    s += vec4(c.rgb * c.a, c.a);
  }
  if (s.a > 0.0) s.rgb /= s.a; else s.rgb = uWhich == 0 ? vec3(0.078, 0.059, 0.11) : vec3(0.5, 0.5, 1.0);
  o = vec4(s.rgb, s.a / float(uSS * uSS));
}`;

const SS = 3;
let renderer;
const depthOnly = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "out vec4 o; void main() { o = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }" });
let sunTarget;
/**
 * view.lit = { key: toward the light, sun, shade, rim: colours, rimDir: [x, y] on screen, reach: radius of
 * what casts shadows, mid: its middle, bias: shadow offset, wob: how uneven the edges of light are, lamps (up to 24): [[x, y, z, radius, colour, power], ...] }
 */
function light(scene, lit, u, cam, back, up, hw, hh) {
  u.uLit.value = lit ? 1 : 0;
  if (!lit) return;
  const { key = [-0.5, 0.75, 0.6], sun = "#fff0d8", shade = "#5c5c9c", rim = "#000000", rimDir = [0.8, -0.3], reach = 4, mid = [0, 1, 0], lamps = [] } = lit;
  const col = (c, k = 1) => { const v = new THREE.Color(c); return new THREE.Vector3(v.r, v.g, v.b).multiplyScalar(k); };
  sunTarget ??= new THREE.WebGLRenderTarget(3072, 3072, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const K = new THREE.Vector3(...key).normalize();
  const eye = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 0.1, reach * 6);
  eye.position.set(...mid).addScaledVector(K, reach * 3);
  eye.lookAt(new THREE.Vector3(...mid));
  eye.updateMatrixWorld(true);
  const hidden = [];
  scene.traverse((o) => { if (o.isMesh && o.material.uniforms.uEmit.value > 0 && o.visible) { o.visible = false; hidden.push(o); } });
  scene.overrideMaterial = depthOnly;
  renderer.setRenderTarget(sunTarget);
  renderer.setClearColor(0xffffff, 1);
  renderer.clear();
  renderer.render(scene, eye);
  scene.overrideMaterial = null;
  renderer.setClearColor(0, 0);
  for (const o of hidden) o.visible = true;
  u.uShadow.value = sunTarget.texture;
  u.uSunView.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  u.uKey.value.copy(K); u.uSun.value.copy(col(sun)); u.uShade.value.copy(col(shade)); u.uRim.value.copy(col(rim)); u.uRimDir.value.set(...rimDir).normalize();
  u.uCam.value.copy(cam.position); u.uUp.value.copy(up); u.uBack.value.copy(back); u.uHalf.value.set(hw, hh);
  u.uBias.value = lit.bias ?? 0.0035;
  u.uWob.value = lit.wob ?? 1;
  for (let i = 0; i < 24; i++) { const l = lamps[i]; u.uLampAt.value[i].set(...(l ? l.slice(0, 4) : [0, 0, 0, 0])); if (l) u.uLampColor.value[i].copy(col(l[4], l[5] ?? 1)); }
}

function aim(cam, { w, h, ppu, pitch, base, off, deep }) {
  const [hw, hh] = [w / ppu / 2, h / ppu / 2];
  Object.assign(cam, { left: -hw, right: hw, top: hh, bottom: -hh, near: 0.1, far: deep * 3 });
  cam.updateProjectionMatrix();
  // Aim so the ground point (0,0,0) lands `base` of the height above the bottom edge
  const up = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch));
  const back = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  cam.position.copy(up).multiplyScalar(hh - base * 2 * hh).addScaledVector(back, deep).addScaledVector(up, -off[1] / ppu);
  cam.position.x += off[0] / ppu;
  cam.up.set(0, 1, 0);
  cam.lookAt(cam.position.clone().sub(back));
  return { hw, hh, up, back };
}

/** Which of `groups` is in front at each pixel of the same view: 1 for the first, 0 for none. Top row first. */
export function cover(root, groups, view) {
  const { w, h, ppu, pitch = 0.48, base = 0.1, off = [0, 0], deep = 20 } = view;
  const cam = new THREE.OrthographicCamera();
  aim(cam, { w, h, ppu, pitch, base, off, deep });
  const flat = (n) => new THREE.MeshBasicMaterial({ color: new THREE.Color(n / 255, 0, 0), side: THREE.DoubleSide });
  const kept = [];
  const paint = (g, m) => g.traverse((o) => { if (o.isMesh) { kept.push([o, o.material]); o.material = m; } });
  paint(root, flat(0));
  groups.forEach((g, i) => paint(g, flat(i + 1)));
  const scene = new THREE.Scene();
  scene.add(root);
  const target = new THREE.WebGLRenderTarget(w, h);
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(scene, cam);
  const px = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, px);
  for (const [o, m] of kept.reverse()) o.material = m;
  target.dispose();
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(h - 1 - y) * w + x] = px[(y * w + x) * 4];
  return out;
}

/**
 * Draw `scene` as one inked frame. `view` = { w, h, ppu, pitch, base }:
 * pixels, pixels per unit, camera tilt, and how far the feet sit above the edge.
 * Large pictures are drawn in pieces: `off` moves the window in pixels, `deep` holds the camera further back.
 * Returns colour and surface pixels, top row first.
 * `lit` adds painted light (see light), `blot` tones the paint blotches down.
 */
export function shoot(root, view) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(1);
  }
  const { w, h, ppu, pitch = 0.48, base = 0.1, line = 1.5, flat = 1, off = [0, 0], deep = 20, plane = 0 } = view;
  const key = `${w}x${h}`;
  const st = (shoot.cache ??= {})[key] ??= makeTargets(w, h);
  const cam = st.cam;
  const { hw, hh, up, back } = aim(cam, { w, h, ppu, pitch, base, off, deep });
  const scene = st.scene;
  scene.clear();
  scene.add(root);
  blot.value = view.blot ?? 1;
  light(scene, view.lit, st.ink.uniforms, cam, back, up, hw, hh);
  renderer.setRenderTarget(st.g);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(scene, cam);
  Object.assign(st.ink.uniforms.uPx, { value: SS });
  st.ink.uniforms.uLine.value = line;
  st.ink.uniforms.uFlat.value = flat;
  st.ink.uniforms.uPlane.value = plane;
  st.ink.uniforms.uOff.value.set(off[0] * SS, -off[1] * SS);
  st.ink.uniforms.uUnit.value = ppu * SS;
  st.quad.material = st.ink;
  renderer.setRenderTarget(st.i);
  renderer.render(st.screen, st.cam2);
  const out = [];
  for (const which of [0, 1]) {
    st.quad.material = st.down;
    st.down.uniforms.uWhich.value = which;
    renderer.setRenderTarget(st.o);
    renderer.clear();
    renderer.render(st.screen, st.cam2);
    const px = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(st.o, 0, 0, w, h, px);
    const flip = new Uint8Array(px.length);
    for (let y = 0; y < h; y++) flip.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    out.push(flip);
  }
  return out;
}

function makeTargets(w, h) {
  const [W, H] = [w * SS, h * SS];
  const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const g = new THREE.WebGLRenderTarget(W, H, { count: 3, type: THREE.FloatType, ...near });
  const i = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, ...near });
  const o = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, ...near });
  const vertexShader = "out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const res = { value: new THREE.Vector2(W, H) };
  const base = { glslVersion: THREE.GLSL3, vertexShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const ink = new THREE.ShaderMaterial({ ...base, fragmentShader: inkFrag, uniforms: { t0: { value: g.textures[0] }, t1: { value: g.textures[1] }, t2: { value: g.textures[2] }, uRes: res, uPx: { value: SS }, uLine: { value: 1.5 }, uUnit: { value: 100 }, uFlat: { value: 1 }, uPlane: { value: 0 }, uOff: { value: new THREE.Vector2() },
    uLit: { value: 0 }, uBias: { value: 0.0035 }, uWob: { value: 1 }, uShadow: { value: null }, uSunView: { value: new THREE.Matrix4() }, uRimDir: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() },
    ...Object.fromEntries(["uKey", "uSun", "uShade", "uRim", "uCam", "uUp", "uBack"].map((k) => [k, { value: new THREE.Vector3() }])),
    uLampAt: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) }, uLampColor: { value: Array.from({ length: 24 }, () => new THREE.Vector3()) } } });
  const down = new THREE.ShaderMaterial({ ...base, fragmentShader: downFrag, uniforms: { t0: { value: i.textures[0] }, t1: { value: i.textures[1] }, uRes: res, uSS: { value: SS }, uWhich: { value: 0 } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink);
  quad.frustumCulled = false;
  const screen = new THREE.Scene();
  screen.add(quad);
  return { g, i, o, ink, down, quad, screen, scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(), cam2: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
}

/** Hips, two legs and a spine: what every figure on two feet shares. */
export function biped({ hip, a, b, w, sole = 0.1, splay = 0.2 }) {
  const root = node(null);
  const hips = node(root, [0, hip, 0]);
  const legs = [-1, 1].map((s) => limb(hips, [s * w, 0, 0], a, b));
  const spine = node(hips);
  /** hy/hz move the hips, fl/fr = [x, y, z, tip] place the feet. */
  function stand(p) {
    root.position.set(0, p.lift ?? 0, p.back ?? 0);
    root.rotation.set(p.fall ?? 0, 0, p.roll ?? 0);
    hips.position.set(p.hx ?? 0, hip + (p.hy ?? 0), p.hz ?? 0);
    hips.rotation.set(0, p.hipTurn ?? 0, p.hipRoll ?? 0);
    spine.rotation.set(p.bend ?? 0, p.turn ?? 0, p.sway ?? 0);
    const inv = hips.quaternion.clone().invert();
    [p.fl, p.fr].forEach((f, i) => {
      const v = hips.position.clone().set(f[0], f[1] + sole, f[2]).sub(hips.position).applyQuaternion(inv);
      legs[i].reach([v.x, v.y, v.z], [i ? 0.3 : -0.3, 0, 1], [f[3] ?? 0, i ? splay : -splay, 0]);
    });
  }
  return { root, hips, legs, spine, stand };
}
/** A point in `g`'s own space, in its parent's space. */
export function at(g, x, y, z) {
  g.updateMatrix();
  const v = new THREE.Vector3(x, y, z).applyMatrix4(g.matrix);
  return [v.x, v.y, v.z];
}
export const set = (g, p) => { g.position.set(p[0], p[1], p[2]); g.rotation.set(p[3] ?? 0, p[4] ?? 0, p[5] ?? 0, "YXZ"); };
/** Falls on its back, bounces once, stays down. `h` = half its thickness. */
export function topple(t, h, len) {
  const up = keys(t, [[0, 0], [0.55, 1], [1, 1]]);
  return { fall: keys(t, [[0, 0], [0.15, 0.12], [0.6, -1.5], [0.74, -1.34], [0.88, -1.5], [1, -1.5]]), lift: up * h, back: up * len, up };
}
