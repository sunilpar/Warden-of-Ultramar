import * as THREE from "three";

export const MAX_LIGHTS = 8;

/**
 * Uniforms shared by every material. Changing a value here changes the whole
 * picture, which is how an impact frame turns everything black and white.
 */
export const shared = {
  uTime: { value: 0 },
  /** Changes a few times a second, so ink lines wobble like redrawn frames. */
  uBoil: { value: 0 },
  /** 0 normal, 1 white page, 2 black page, 3 red page. */
  uImpact: { value: 0 },
  uOutline: { value: 1 },
  uHatch: { value: 1 },
  /** x, y (up), radius, strength. */
  uLights: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) },
  uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
};

export const COMMON = /* glsl */ `
precision highp float;
#define MAX_LIGHTS ${MAX_LIGHTS}
uniform float uTime, uBoil, uImpact, uOutline, uHatch;
uniform vec4 uLights[MAX_LIGHTS];
uniform vec3 uLightColor[MAX_LIGHTS];

const vec3 INK = vec3(0.078, 0.059, 0.11);

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// No sine: that loses precision a few thousand units into a map
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash1(float n) { return hash2(vec2(n, n * 1.7 + 4.1)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x),
             mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
vec3 saturateColor(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }

// Pen strokes: thickness follows "amount", each stroke wavers and has gaps.
float strokes(vec2 p, float spacing, float amount) {
  float along = (p.x + p.y) * 0.7071;
  float across = (p.x - p.y) * 0.7071 + (noise(p * 0.09) - 0.5) * spacing * 0.9;
  float row = floor(across / spacing);
  float d = abs(fract(across / spacing) - 0.5) * 2.0;
  float pressure = 0.55 + 0.75 * noise(vec2(along / (spacing * 5.0), row * 7.3));
  float w = amount * pressure;
  float aa = fwidth(across / spacing) * 2.0;
  return 1.0 - smoothstep(w - aa, w + aa, d);
}

// Light pools in flat steps with a hand-cut edge.
vec3 lightPools(vec2 world, vec3 n) {
  vec3 sum = vec3(0.0);
  if (uLights[0].w <= 0.0) return sum;
  float ragged = (noise(world * 0.14) - 0.5) * 0.7;
  for (int i = 0; i < MAX_LIGHTS; i++) {
    vec4 L = uLights[i];
    if (L.w <= 0.0) break; // the list is packed
    vec2 d = L.xy - world;
    float r = length(d) / L.z;
    if (r >= 1.0) continue;
    float facing = max(dot(normalize(vec3(d / L.z, 0.45)), n), 0.0);
    float b = (1.0 - r) * L.w * facing * 1.5;
    b = floor(b * 3.0 + 0.45 + ragged) / 3.0;
    sum += uLightColor[i] * max(b, 0.0);
  }
  return sum / max(1.0, max(sum.r, max(sum.g, sum.b)));
}

// The page and the figures of an impact frame.
vec3 impactPage() {
  return uImpact < 1.5 ? vec3(0.97, 0.95, 0.9) : uImpact < 2.5 ? INK * 0.6 : vec3(0.86, 0.1, 0.09);
}
vec3 impactFigure() { return uImpact < 1.5 ? INK : uImpact < 2.5 ? vec3(0.98, 0.97, 0.94) : INK * 0.6; }
`;

/** Straight colour in, premultiplied out: clean edges on every background. */
export const BLEND = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquation: THREE.AddEquation,
} as const;

/** Draw order. Actors add their feet position, so lower on screen is in front. */
export const LAYER = { ground: 0, decal: 1000, groundFx: 2000, shadow: 3000, actor: 10000, air: 100000 };
