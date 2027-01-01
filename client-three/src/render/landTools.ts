import { COMMON } from "./glsl";

/**
 * The server moves the middle of a body; feet are drawn this much lower. The
 * whole land is drawn lower by the same amount, so feet stop at the edges.
 */
export const FEET = 34;

/** Noise and distances shared by the painted ground and the live lava. */
export const TOOLS = /* glsl */ `
${COMMON}
uniform sampler2D uField;
uniform sampler2D uGrain;
uniform vec2 uLand;
uniform float uTomb;
varying vec2 vWorld;

const float CLIFF = 44.0;
const float PIT = 17.0;

// The same soft noise as in COMMON, but read from a texture: this shader uses it so
// often that computing it made the first compile take half a minute.
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return textureLod(uGrain, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r;
}

// Distances in world units, negative inside: rock, lava, green
vec3 field(vec2 q) {
  vec3 f = textureLod(uField, vec2(clamp(q.x / uLand.x, 0.001, 0.999) * 0.5, 1.0 - clamp(q.y / uLand.y, 0.001, 0.999)), 0.0).rgb * 255.0 - 128.0;
  return f * vec3(1.0, 1.0, 1.667);
}
float pathAt(vec2 q) { return textureLod(uField, vec2(0.5 + clamp(q.x / uLand.x, 0.001, 0.999) * 0.5, 1.0 - clamp(q.y / uLand.y, 0.001, 0.999)), 0.0).r * 255.0 - 128.0; }

vec2 cellAt(vec2 g) { return textureLod(uGrain, (g + 0.5) / 256.0, 0.0).rg; }
// Cells: distance to the border, distance to the centre, random id
vec3 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 c = cellAt(i + g);
    float d = length(g + 0.15 + c * 0.7 - f);
    if (d < a) { b = a; a = d; id = c.x; } else if (d < b) b = d;
  }
  return vec3(b - a, a, id);
}
// Fire colours turn green where the Necrons are
vec3 gauss(vec3 c, float k) { return mix(c, vec3(c.g * 0.5 + c.b * 0.3, c.r * 0.84 + c.g * 0.1, c.g * 0.56 + c.r * 0.12 + c.b * 0.2), k); }
float stepAt(float edge, float v, float aa) { return smoothstep(edge - aa, edge + aa, v); }
// Pen strokes like strokes() in COMMON, worked out once: x distance, y pressure, z softness
vec3 penRows(vec2 p, float spacing) {
  float along = (p.x + p.y) * 0.7071;
  float across = ((p.x - p.y) * 0.7071 + (soft(p * 0.09) - 0.5) * spacing * 0.9) / spacing;
  return vec3(abs(fract(across) - 0.5) * 2.0, 0.55 + 0.75 * soft(vec2(along / (spacing * 5.0), floor(across) * 7.3)), fwidth(across) * 2.0);
}
float pen(float amount, vec3 r) { return 1.0 - smoothstep(amount * r.y - r.z, amount * r.y + r.z, r.x); }
// A pen line where v crosses zero
float penAt(float v, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(v)); }
`;
