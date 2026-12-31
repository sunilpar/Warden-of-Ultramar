import * as THREE from "three";
import { PHONE } from "../device";
import { look } from "../look";
import { loadAtlas } from "./atlas";
import { COMMON, LAYER, shared } from "./glsl";
import { loadTexture, type GameMap, type MapBase, type MapId, type PropLight } from "./map";
import { InkSprite } from "./sprite";

/** A map made by tools/build-maps.mjs. */
export interface LandJson {
  id: string;
  name: string;
  tileSize: number;
  cols: number;
  rows: number;
  spawn: { x: number; y: number };
  exit: { x: number; y: number; width: number; height: number };
  walk: string[];
  /** Blackstone Breach: the "green" zone is Necron stone, and its lava burns green. */
  invasion?: boolean;
  props: (string | number)[][];
  zones: { x: number; y: number; width: number; height: number; enemies?: string[] }[];
}

/**
 * The server moves the middle of a body; feet are drawn this much lower. The
 * whole land is drawn lower by the same amount, so feet stop at the edges.
 */
const FEET = 34;

export function landData(j: LandJson): MapBase {
  return {
    cols: j.cols, rows: j.rows, tileSize: j.tileSize, widthPx: j.cols * j.tileSize, heightPx: j.rows * j.tileSize,
    collisionGrid: Uint8Array.from(j.walk.join(""), Number), spawnPoint: j.spawn, exitPoint: j.exit,
  };
}

/** Noise and distances shared by the painted ground and the live lava. */
const TOOLS = /* glsl */ `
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

/**
 * Paints the ground once, while the map loads. Alpha holds what still moves:
 * above 0.5 how much lava shows, below 0.5 how much a spot glows.
 */
const paintShader = /* glsl */ `
${TOOLS}
void main() {
  vec2 q = vec2(vWorld.x, -vWorld.y - ${FEET}.0);
  float px = fwidth(vWorld.x);           // world units per pixel
  vec3 pens = penRows(vWorld, 6.5);
  float cut = (soft(q * 0.045) - 0.5) * 13.0 + (soft(q * 0.19) - 0.5) * 4.5;  // hand-cut edges
  float press = 0.55 + 0.9 * soft(q * 0.04 + 31.0);                              // pen pressure
  vec3 f = field(q) + cut * vec3(0.8, 0.8, 2.2);
  float ink = 0.0;
  float glow = 0.0;
  float melt = 0.0;
  vec3 c;
  float L = f.y;
  float g = f.z + (soft(vec2(q.x * 0.16, q.y * 0.05)) - 0.5) * 26.0;
  float cold = uTomb * (1.0 - smoothstep(-10.0, 26.0, g));  // 1 on Necron ground
  // Skip whatever ends up covered: this is most of the cost
  bool bare = field(q + vec2(0.0, CLIFF)).x + cut * 0.8 > -3.0;

  // ------------------------------------------------- ash and basalt ground
  float big = soft(q * 0.0062) * 0.62 + soft(q * 0.019 + 7.0) * 0.38;
  float mid = soft(q * 0.034 + 17.0) * 0.65 + soft(q * 0.1) * 0.35;
  c = vec3(0.52, 0.40, 0.385);
  float patchA = big + (mid - 0.5) * 0.22;
  c = mix(c, vec3(0.43, 0.325, 0.345), stepAt(0.5, patchA, 0.006));
  c = mix(c, vec3(0.355, 0.27, 0.315), stepAt(0.62, patchA, 0.006));
  c = mix(c, vec3(0.60, 0.465, 0.42), stepAt(0.63, mid, 0.012) * (1.0 - stepAt(0.5, patchA, 0.02)) * 0.8);
  c = mix(c, c * vec3(0.92, 0.74, 0.78), uTomb);            // blood-dark ash on the Chaos side
  // Trodden path: paler dust, broken at its edge
  float way = pathAt(q) + (mid - 0.5) * 70.0;
  c = mix(c, vec3(0.665, 0.52, 0.435), (1.0 - stepAt(0.0, way, 2.0)) * 0.72);
  c = mix(c, vec3(0.72, 0.58, 0.475), (1.0 - stepAt(-26.0, way, 2.0)) * 0.5);
  // Slabs with drawn cracks; the cracks glow close to lava
  float crack = 0.0;
  float heat = 1.0 - smoothstep(18.0, 118.0, f.y + (mid - 0.5) * 60.0);
  if (bare && L > -4.0 && g > -4.0) {
  vec2 bend = q + 16.0 * vec2(soft(q * 0.03), soft(q * 0.03 + 40.0));
  vec3 slab = cells(bend / 92.0);
  float broken = stepAt(0.55, soft(q * 0.0085 + 3.0) + (1.0 - smoothstep(20.0, 120.0, f.y)) * 0.4, 0.05);
  c *= mix(1.0, 0.9 + 0.2 * slab.z, broken);
  float crackW = (0.004 + 0.02 * press * press) * broken * (1.0 + 0.9 * (1.0 - smoothstep(20.0, 100.0, f.y)));
  crack = (1.0 - smoothstep(crackW, crackW + px / 60.0, slab.x)) * step(0.001, broken);
  // A lit lip on the lower right of each crack
  float lip = (1.0 - smoothstep(crackW + 0.03, crackW + 0.03 + px / 60.0, slab.x)) * broken * (1.0 - crack);
  c = mix(c, c * 1.2 + 0.03, lip * 0.7);
  // Pebbles
  if (f.z > 0.0 && soft(q * 0.012 + 80.0) > 0.5) {
  vec3 peb = cells(q / 21.0);
  float isPeb = step(0.9, peb.z);
  float pr = peb.y - 0.17 + (soft(q * 0.35) - 0.5) * 0.16;
  c = mix(c, INK, isPeb * (1.0 - stepAt(0.055, pr, px / 21.0)));
  c = mix(c, mix(vec3(0.62, 0.53, 0.53), vec3(0.42, 0.35, 0.40), stepAt(0.5, soft(q * 0.11 + 5.0), 0.05)), isPeb * (1.0 - stepAt(0.0, pr, px / 21.0)));
  }
  }
  // Loose pen strokes in the dark patches
  c = mix(c, c * 0.78, pen(0.32, pens) * stepAt(0.6, patchA, 0.01) * uHatch * 0.75);

  // ------------------------------------------------------------- green ground
  if (uTomb > 0.5 && g < 6.0 && bare) {
    // Laid blackstone: plates of many sizes with cut edges, and light running in channels between them
    vec2 B = vec2(256.0, 168.0);
    vec2 s = q / B;
    float row = floor(s.y);
    s.x += 0.5 * mod(row, 2.0);
    vec2 id = floor(s);
    vec2 p = fract(s) * B;
    float kind = hash2(id + 1.7);
    vec2 parts = kind < 0.26 ? vec2(1.0) : kind < 0.5 ? vec2(2.0, 1.0) : kind < 0.8 ? vec2(2.0) : vec2(3.0, 2.0);
    vec2 sp = fract(s) * parts;
    vec2 size = B / parts;
    vec2 pid = id * 7.0 + floor(sp);
    vec2 in_ = fract(sp) * size;
    vec2 e = min(in_, size - in_);
    float tone = hash2(pid + 0.7);
    float n = soft(q * 0.013 + 60.0) * 0.7 + soft(q * 0.05 + 9.0) * 0.3;
    vec3 m = mix(vec3(0.205, 0.25, 0.29), vec3(0.275, 0.33, 0.37), tone);
    m = mix(m, m * 0.86, stepAt(0.56, n, 0.01));
    m = mix(m, m * 1.13 + 0.01, (1.0 - stepAt(0.36, n, 0.01)) * 0.8);
    // Polish: a slanted sheen across the plate
    float sheen = fract((in_.x + in_.y * 0.7) / 210.0 + tone * 3.0);
    m = mix(m, m * 1.16 + 0.012, (step(0.42, sheen) - step(0.56, sheen) + step(0.6, sheen) - step(0.63, sheen)) * step(0.35, tone));
    m = mix(m, vec3(0.42, 0.42, 0.40), (1.0 - stepAt(0.0, way + 14.0, 2.0)) * 0.22);
    float joint = min(e.x, e.y) + cut * 0.035;
    // Cut edge: lit on the upper left, dark on the lower right
    float bevel = 1.0 - smoothstep(6.0, 6.0 + px, joint);
    float sunny = step(min(in_.x, in_.y), min(size.x - in_.x, size.y - in_.y));
    m = mix(m, mix(m * 0.62, m * 1.5 + 0.035, sunny), bevel * 0.85);
    m = mix(m, m * 0.74, pen(0.3, pens) * step(0.7, tone) * (1.0 - bevel) * uHatch * 0.6);
    float gap = 1.0 - smoothstep(1.2 * press, 1.2 * press + px, joint);
    m = mix(m, INK, gap);
    // Channels follow the plates: along some courses, down some sides, with a node where they meet
    float line = floor(s.y + 0.5);
    float across = abs(s.y - line) * B.y;
    float seg = floor(q.x / B.x + 0.5 * mod(line, 2.0));
    float side = floor(s.x + 0.5);
    float down = abs(s.x - side) * B.x;
    float onA = step(0.60, hash2(vec2(seg, line) + 4.4));
    float onD = step(0.70, hash2(vec2(side, row) + 8.8));
    float wire = min(mix(99.0, across, onA), mix(99.0, down, onD));
    float node = 99.0; // seen from the course above and the one below, as they are shifted
    for (int i = -1; i <= 0; i++) {
      float r = line + float(i);
      float at = q.x / B.x + 0.5 * mod(r, 2.0);
      float near_ = floor(at + 0.5);
      node = min(node, mix(99.0, length(vec2((at - near_) * B.x, across)), step(0.70, hash2(vec2(near_, r) + 8.8))));
    }
    // Some whole plates carry the dynasty's sign
    float sign_ = step(kind, 0.26) * step(0.5, hash2(id + 3.3));
    vec2 k = p - B * 0.5;
    float rr = length(k);
    float carve = min(abs(rr - 64.0) - 0.6, abs(rr - 56.0) + 0.6);
    carve = min(carve, abs(length(k + vec2(0.0, 20.0)) - 11.0) - 1.0);
    carve = min(carve, max(abs(k.x) - 1.8, abs(k.y - 16.0) - 25.0));
    carve = min(carve, max(abs(k.y + 6.0 - abs(k.x) * 0.5 + 6.0) - 1.6, abs(abs(k.x) - 17.0) - 13.0));
    carve = min(carve, max(abs(k.y - 8.0 - abs(k.x) * 0.5 + 6.0) - 1.6, abs(abs(k.x) - 12.0) - 9.0));
    carve = mix(99.0, carve, sign_);
    float alive = step(0.55, hash2(id + 6.1));
    m = mix(m, m * 0.42, 1.0 - smoothstep(1.6, 1.6 + px, carve));
    m = mix(m, m * 1.5 + 0.03, (1.0 - smoothstep(0.0, px, carve)) * (1.0 - alive) * 0.7);
    m = mix(m, vec3(0.045, 0.06, 0.075), 1.0 - smoothstep(4.6, 4.6 + px, wire));
    m = mix(m, vec3(0.42, 0.5, 0.52), (1.0 - smoothstep(12.0, 12.0 + px, node)));
    m = mix(m, vec3(0.045, 0.06, 0.075), (1.0 - smoothstep(9.5, 9.5 + px, node)));
    float lamp = 1.0 - smoothstep(1.5, 1.5 + px, wire);
    lamp *= smoothstep(9.0, 9.0 + px, node);
    lamp = max(lamp, 1.0 - smoothstep(4.2, 4.2 + px, node));
    lamp = max(lamp, (1.0 - smoothstep(0.0, px, carve)) * alive);
    float pulse = 0.5 + 0.5 * soft(q * 0.011 + 200.0);
    vec3 jade = mix(vec3(0.10, 0.56, 0.29), vec3(0.42, 1.0, 0.54), pulse);
    // Light spilling out of the channels
    m += vec3(0.02, 0.15, 0.075) * exp(-min(min(wire, node), mix(99.0, max(carve, 0.0), alive)) / 9.0) * (1.0 - gap);
    m = mix(m, jade, lamp);
    float on_ = 1.0 - stepAt(0.0, g, px);
    c = mix(c, m, on_);
    c = mix(c, c * 0.55, stepAt(0.0, g, px) * (1.0 - stepAt(6.0, g, px)));
    ink = max(ink, penAt(g, 1.6 * press, px * 0.7));
    glow = max(glow, lamp * on_);
    crack *= 1.0 - on_;
  } else if (g < 6.0 && bare) {
    float t = soft(q * 0.012 + 60.0) * 0.6 + soft(q * 0.05 + 9.0) * 0.4;
    vec3 m = vec3(0.35, 0.485, 0.25);
    m = mix(m, vec3(0.275, 0.435, 0.235), stepAt(0.5, t, 0.008));
    m = mix(m, vec3(0.205, 0.335, 0.22), stepAt(0.61, t, 0.008));
    m = mix(m, vec3(0.44, 0.565, 0.27), (1.0 - stepAt(0.36, t, 0.008)) * 0.9);
    m = mix(m, vec3(0.56, 0.485, 0.31), (1.0 - stepAt(0.0, way + 14.0, 2.0)) * 0.7);
    // Tufts: three short blades in some cells
    vec2 tg = q / vec2(30.0, 23.0);
    vec2 ti = floor(tg);
    vec2 tf = (fract(tg) - 0.5) + (cellAt(ti) - 0.5) * 0.5;
    if (hash2(ti + 3.3) > 0.5) {
      float up = (0.22 - tf.y) / 0.42;
      float blades = 1.0;
      for (int k = -1; k <= 1; k++) blades = min(blades, abs(tf.x - float(k) * (0.07 + 0.12 * up)) - 0.032 * (1.0 - up));
      float on = step(0.0, up) * step(up, 1.0);
      m = mix(m, mix(vec3(0.13, 0.22, 0.17), vec3(0.62, 0.8, 0.3), step(0.8, hash2(ti + 8.1))), on * (1.0 - smoothstep(0.0, px / 24.0, blades)) * 0.8);
    }
    // Slime puddles
    float s = soft(q * 0.0105 + 120.0) * 0.8 + soft(q * 0.05 + 4.0) * 0.2 - 0.775;
    float wet = s * 95.0;
    if (g < -22.0 && wet > -3.0) {
      m = mix(m, vec3(0.50, 0.72, 0.2), stepAt(0.0, wet, px));
      m = mix(m, vec3(0.66, 0.85, 0.32), stepAt(0.6, soft(q * vec2(0.03, 0.09)), 0.02) * stepAt(2.5, wet, px));
      ink = max(ink, penAt(wet, 1.1 * press, px * 0.7));
      glow = max(glow, stepAt(0.0, wet, px) * 0.1);
    }
    c = mix(c, m, 1.0 - stepAt(0.0, g, px));
    c = mix(c, c * 0.62, (stepAt(0.0, g, px)) * (1.0 - stepAt(5.0, g, px)));
    ink = max(ink, penAt(g, 1.2 * press, px * 0.7));
    float inGreen = 1.0 - stepAt(0.0, g, px);
    crack *= 1.0 - inGreen;
  }
  vec3 crackColor = mix(INK * 1.4, mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.75, 0.2), stepAt(0.55, soft(q * 0.02 + 0.0), 0.05)), stepAt(0.35, heat, 0.05));
  c = mix(c, gauss(crackColor, cold), crack);
  glow = max(glow, crack * stepAt(0.35, heat, 0.05));

  // -------------------------------------------------------------------- lava
  // Scorched, warm-lit bank
  c = mix(c, c * mix(vec3(0.62, 0.45, 0.45), vec3(0.45, 0.58, 0.5), cold), (1.0 - stepAt(24.0, L + (mid - 0.5) * 22.0, 1.5)) * (1.0 - glow));
  c += gauss(vec3(0.20, 0.065, 0.01), cold) * (1.0 - smoothstep(0.0, 105.0, L)) * (1.0 - glow);
  if (L < 3.0 && bare) {
    // The lava itself moves, so it is left out here and drawn live into this hole
    float in_ = 1.0 - stepAt(0.0, L, px);
    c *= 1.0 - in_;
    glow = 0.0;
    melt = in_;
  }
  ink = max(ink, penAt(L, 1.9 * press, px * 0.7));

  // -------------------------------------------------------------------- rock
  float near = f.x;
  if (near < CLIFF + 34.0) {
    // Shadow thrown to the lower right
    float shade = field(q + vec2(-26.0, -8.0)).x + cut * 0.8;
    float under = 1.0 - stepAt(0.0, shade, px);
    c = mix(c, mix(c * vec3(0.5, 0.45, 0.6), c * 0.4, pen(0.55, pens) * uHatch), under * (1.0 - glow));
    melt *= 1.0 - 0.25 * under;
    float top = field(q + vec2(0.0, CLIFF)).x + cut * 0.8;
    float h = -1.0;
    for (int i = 0; i <= 8; i++) {
      float t = float(i) * CLIFF / 8.0;
      if (field(q + vec2(0.0, t)).x + cut * 0.8 < 0.0) { h = t / CLIFF; break; }
    }
    if (h >= 0.0 && top > 0.0) {
      // Cliff face: standing basalt columns
      float cx = q.x / 17.0 + (soft(vec2(q.x * 0.03, 2.0)) - 0.5) * 2.0;
      float id = floor(cx);
      float tone = hash1(id * 1.7);
      vec3 r = mix(vec3(0.30, 0.225, 0.29), vec3(0.42, 0.32, 0.36), tone);
      r = mix(r, r * 1.28, step(fract(cx), 0.34));
      r *= 0.66 + 0.4 * (1.0 - step(h, 0.3 + 0.2 * tone));
      r = mix(r, r * 0.6, pen(0.4, pens) * step(h, 0.55) * uHatch * 0.8);
      float joint = min(fract(cx), 1.0 - fract(cx)) * 17.0;
      float seam = abs(fract((q.y + tone * 60.0) / 31.0) - 0.5) * 31.0;
      r = mix(r, INK, max(1.0 - smoothstep(0.7 * press, 0.7 * press + px, joint), (1.0 - smoothstep(0.55, 0.55 + px, 15.5 - seam)) * step(0.4, hash1(id + 9.0))));
      r = mix(r, r * vec3(0.78, 1.0, 1.0), cold);
      r += gauss(vec3(0.32, 0.1, 0.02), cold) * (1.0 - smoothstep(0.0, 90.0, L)) * (1.0 - h);
      c = r;
      ink = 0.0;
      glow = 0.0;
      melt = 0.0;
    } else if (top <= 0.0) {
      vec2 p = q + vec2(0.0, CLIFF);
      float n = soft(p * 0.011 + 5.0) * 0.6 + soft(p * 0.045) * 0.4;
      vec3 r = vec3(0.40, 0.32, 0.375);
      r = mix(r, vec3(0.33, 0.26, 0.33), stepAt(0.5, n, 0.008));
      r = mix(r, vec3(0.265, 0.21, 0.285), stepAt(0.62, n, 0.008));
      vec3 k = cells(p / 62.0 + soft(p * 0.02) * 0.5);
      r *= 0.88 + 0.26 * k.z;
      r = mix(r, INK * 1.3, (1.0 - smoothstep(0.03 * press, 0.03 * press + px / 45.0, k.x)) * 0.85);
      r = mix(r, r * 0.72, pen(0.36, pens) * stepAt(0.56, n, 0.01) * uHatch * 0.8);
      // Light catches the front edge; deeper in it falls off to dark
      r = mix(r, vec3(0.69, 0.55, 0.51), stepAt(-8.0 * press, top, px) * 0.75);
      r *= mix(1.0, 0.66, smoothstep(60.0, 127.0, -top));
      r = mix(r, r * vec3(0.76, 0.98, 1.0), cold);
      c = r;
      ink = 0.0;
      glow = 0.0;
      melt = 0.0;
      ink = max(ink, penAt(top + 1.0, 1.6 * press, px * 0.7));
    }
    ink = max(ink, penAt(near, 1.7 * press, px * 0.7) * step(0.0, top));
    ink = max(ink, penAt(top, 1.5 * press, px * 0.7) * step(-0.5, h));
  }

  c = mix(c, INK, ink * uOutline);
  melt *= 1.0 - ink * uOutline;
  gl_FragColor = vec4(c, melt > 0.004 ? 0.5 + 0.5 * melt : 0.5 * min(glow, 0.98));
}`;

/** Every frame: the painting, the moving lava in it, and the light that falls on both. */
const liveShader = /* glsl */ `
${TOOLS}
uniform sampler2D uPainted;
varying vec2 vUv;

vec3 lava(vec2 q, float L, float cut, float cold, float px, out float glow) {
  glow = 0.0;
  float ink = 0.0;
  vec3 l;
  float wall = field(q - vec2(0.0, PIT)).y + cut * 0.8;
  // Slow flow: big plates of crust drifting on hot melt
  vec2 flow = q * 0.012 + vec2(uTime * 0.016, uTime * 0.03);
  vec2 w = vec2(soft(flow + 3.0), soft(flow + 19.0));
  vec3 pl = cells(q / vec2(118.0, 84.0) + w * 1.3 + vec2(uTime * 0.010, uTime * 0.016));
  float hot = soft(q * 0.014 + w * 2.0 + uTime * 0.05) * 0.7 + soft(q * 0.05 - uTime * 0.09) * 0.3;
  // Hottest in the middle of the channels between plates
  float heat2 = hot * 0.75 + 0.34 * (1.0 - smoothstep(0.0, 0.26, pl.x));
  l = vec3(0.80, 0.19, 0.055);
  l = mix(l, vec3(0.95, 0.34, 0.05), stepAt(0.42, heat2, 0.008));
  l = mix(l, vec3(1.0, 0.56, 0.09), stepAt(0.60, heat2, 0.008));
  l = mix(l, vec3(1.0, 0.82, 0.30), stepAt(0.75, heat2, 0.008));
  // Crust: thickest far from the bank's bright rim
  float edge = pl.x + (soft(q * 0.07) - 0.5) * 0.09;
  float crust = step(0.2, pl.z) * stepAt(0.2, edge, px / 90.0);
  vec3 cr = mix(vec3(0.30, 0.125, 0.145), vec3(0.205, 0.095, 0.135), stepAt(0.52, soft(q * 0.021 + w * 4.0) * 0.6 + soft(q * 0.09) * 0.4, 0.02));
  cr = mix(cr, vec3(0.62, 0.17, 0.07), 1.0 - stepAt(0.25, edge, px / 90.0));
  l = mix(l, cr, crust * stepAt(12.0, -L, 1.0));
  glow = max(glow, 1.0 - crust * 0.9);
  l = mix(l, vec3(1.0, 0.72, 0.2), 1.0 - stepAt(5.0 + 3.0 * sin(uTime * 1.6 + q.x * 0.05), -L, 1.0));
  if (wall > 0.0) {
    // Inner wall under the far bank
    float h = 1.0 - clamp(wall / PIT, 0.0, 1.0);
    l = mix(vec3(0.27, 0.15, 0.19), vec3(0.62, 0.19, 0.08), stepAt(0.62, h, 0.03));
    l *= 0.85 + 0.3 * step(0.5, hash1(floor(q.x / 13.0 + soft(q * 0.05))));
    glow = 0.0;
    ink = penAt(wall, 0.9, px * 0.7);
  }
  return mix(gauss(l, cold), INK, ink * uOutline);
}

void main() {
  vec4 art = texture2D(uPainted, vUv);
  vec3 c = art.rgb;
  float melt = max(0.0, art.a - 0.5) * 2.0;
  float glow = melt > 0.0 ? 0.0 : art.a * 2.0;
  if (uImpact > 0.5) {
    float ink = (1.0 - smoothstep(0.1, 0.2, luma(c))) * (1.0 - melt);
    gl_FragColor = vec4(mix(impactPage(), impactFigure(), ink * 0.65), 1.0);
    return;
  }
  vec2 q = vec2(vWorld.x, -vWorld.y - ${FEET}.0);
  float px = fwidth(vWorld.x);
  if (melt > 0.02) {
    float cut = (soft(q * 0.045) - 0.5) * 13.0 + (soft(q * 0.19) - 0.5) * 4.5;
    vec3 f = field(q) + cut * vec3(0.8, 0.8, 2.2);
    float cold = uTomb * (1.0 - smoothstep(-10.0, 26.0, f.z + (soft(vec2(q.x * 0.16, q.y * 0.05)) - 0.5) * 26.0));
    float g;
    c += lava(q, f.y, cut, cold, px, g) * melt;
    glow = g * melt;
  }
  c *= mix(0.93, 1.06 + 0.1 * sin(uTime * 2.2 + soft(q * 0.02) * 9.0), glow);
  vec3 light = lightPools(vWorld, vec3(0.0, 0.0, 1.0));
  c += (c * light * 0.75 + light * 0.05) * (1.0 - glow);
  gl_FragColor = vec4(c, 1.0);
}`;

/** Painted pixels per world unit. 2 is a 1080p screen at the normal zoom. */
const DENSITY = PHONE ? 1.25 : 2;
/** Size of one painted piece in world units, and the spare pixels round it for smooth seams. */
const PIECE = 1024;
const RIM = 2;

/** What gives off light, how far, and how high above its base. */
const LAMPS: Record<string, [color: number, radius: number, up: number]> = {
  fire: [0xff8a2a, 230, 24], brazier: [0xff8a2a, 190, 44], vent: [0xff5a1a, 130, 14], obelisk: [0xa8ff3a, 190, 60], mushroom: [0x9bff4a, 105, 30],
  pylon: [0x4dff7a, 170, 50], tomb: [0x4dff7a, 95, 36], shard: [0x4dff7a, 85, 24], skullpile: [0xff9a3a, 90, 24], beacon: [0x8bf05a, 90, 32], monolith: [0x4dff7a, 420, 40], shrine: [0xff7a2a, 360, 70],
};
/** Low plants never hide anybody and need no shadow. */
const FLAT = new Set(["grass", "fern", "ribs"]);
/** Drawn on their own sheet: `big` instead of `props`. */
const BIG = new Set(["ship", "monolith", "shrine"]);

/** 256 x 256 random values that repeat, the same ones every time. */
let seed = 7;
const grain = new THREE.DataTexture(Uint8Array.from({ length: 256 * 256 * 4 }, () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24), 256, 256);
grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
grain.magFilter = grain.minFilter = THREE.LinearFilter;
grain.needsUpdate = true;

/** A painted land with drawings standing on it. */
export class LandView implements GameMap {
  readonly group = new THREE.Group();
  readonly lights: PropLight[] = [];
  /** Places lava embers rise from. */
  readonly embers: { x: number; y: number; green: boolean }[] = [];
  private props: { sprite: InkSprite; x: number; y: number; w: number; h: number; flat: boolean }[] = [];

  private pieces: { mesh: THREE.Mesh; target: THREE.WebGLRenderTarget; x: number; y: number; w: number; h: number }[] = [];
  private paint!: THREE.ShaderMaterial;
  private paintedWith = "";

  private constructor(readonly id: MapId, readonly data: MapBase) {}

  /** Start building the shaders, which can go on while other things load. */
  async compile(renderer: THREE.WebGLRenderer): Promise<void> {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    await Promise.all([renderer.compileAsync(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.paint), camera), renderer.compileAsync(this.group, camera)]);
  }

  /** Paint the ground. Costs a few frames, so only while a map loads or after a change of style. */
  async prepare(renderer: THREE.WebGLRenderer): Promise<void> {
    const style = `${look.outline}|${look.hatching}`;
    if (style === this.paintedWith) return;
    this.paintedWith = style;
    const scene = new THREE.Scene();
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.paint);
    sheet.frustumCulled = false;
    scene.add(sheet);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    await renderer.compileAsync(scene, camera);
    for (const { target, x, y, w, h } of this.pieces) {
      const rim = RIM / DENSITY;
      sheet.geometry.dispose();
      sheet.geometry = new THREE.PlaneGeometry(w + rim * 2, h + rim * 2).translate(x + w / 2, -y - h / 2, 0);
      Object.assign(camera, { left: x - rim, right: x + w + rim, top: -y + rim, bottom: -y - h - rim });
      camera.updateProjectionMatrix();
      [shared.uOutline.value, shared.uHatch.value] = [look.outline, look.hatching];
      const [before, impact] = [renderer.getRenderTarget(), shared.uImpact.value];
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      shared.uImpact.value = impact;
      await new Promise((r) => setTimeout(r)); // small bites, so the page stays alive
    }
    sheet.geometry.dispose();
  }

  static async load(id: MapId, json: LandJson, data: MapBase): Promise<LandView> {
    const view = new LandView(id, data);
    const [field, props, big] = await Promise.all([loadTexture(`/ink/${json.id}.field.png`), loadAtlas("props"), loadAtlas("big")]);
    const { widthPx: W, heightPx: H, cols, rows, tileSize: T } = data;
    const uniforms = { ...shared, uField: { value: field }, uGrain: { value: grain }, uLand: { value: new THREE.Vector2(W, H) }, uTomb: { value: json.invasion ? 1 : 0 } };
    const vertexShader = "varying vec2 vWorld; varying vec2 vUv; void main() { vUv = uv; vWorld = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }";
    view.paint = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: paintShader, depthTest: false, depthWrite: false });
    for (let y = 0; y < H; y += PIECE)
      for (let x = 0; x < W; x += PIECE) {
        const [w, h] = [Math.min(PIECE, W - x), Math.min(PIECE, H - y)];
        const target = new THREE.WebGLRenderTarget(w * DENSITY + RIM * 2, h * DENSITY + RIM * 2, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
        const geometry = new THREE.PlaneGeometry(w, h).translate(x + w / 2, -y - h / 2, 0);
        const uv = geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w * DENSITY + RIM) / target.width, (uv.getY(i) * h * DENSITY + RIM) / target.height);
        const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...uniforms, uPainted: { value: target.texture } }, vertexShader, fragmentShader: liveShader, depthTest: false, depthWrite: false }));
        mesh.renderOrder = LAYER.ground;
        view.group.add(mesh);
        view.pieces.push({ mesh, target, x, y, w, h });
      }

    for (const [kind, v, x, y, flip] of json.props as [string, number, number, number, number][]) {
      const sheet = BIG.has(kind) ? big : props;
      const frame = sheet.frames[kind][v];
      const flat = FLAT.has(kind);
      const sprite = new InkSprite(sheet.art, { shadow: !flat, line: 0.8 });
      sprite.show(frame);
      if (flat) sprite.u.uRimPower.value = 0;
      if (flip) sprite.u.uFlip.value = -1;
      sprite.place(x, y + FEET);
      sprite.addTo(view.group);
      const unit = sheet.art.unit!;
      view.props.push({ sprite, x, y: y + FEET, w: frame[2] * unit, h: frame[5] * unit, flat });
      const lamp = LAMPS[kind];
      if (lamp) view.lights.push({ x, y: y + FEET - lamp[2], radius: lamp[1], color: new THREE.Color(lamp[0]) });
    }

    // Lava lights what stands near it: one lamp every few cells
    const img = field.image as CanvasImageSource & { width: number; height: number };
    const canvas = document.createElement("canvas");
    canvas.width = cols * 2;
    canvas.height = rows;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, cols * 2, rows);
    const px = ctx.getImageData(0, 0, cols, rows).data;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const o = (r * cols + c) * 4;
        if (px[o + 1] > 118 || px[o] < 128) continue;
        const [x, y] = [(c + 0.5) * T, (r + 0.5) * T + FEET];
        const green = !!json.invasion && px[o + 2] < 128;
        view.embers.push({ x, y, green });
        if (r % 6 === 0 && c % 6 === 0) view.lights.push({ x, y, radius: 250, color: new THREE.Color(green ? 0x3dff7a : 0xff6a1f) });
      }
    return view;
  }

  /** Hide props out of view and fade the ones that cover somebody. */
  update(view: { x: number; y: number; w: number; h: number }, actors: { x: number; feetY: number }[], dt: number): void {
    for (const p of this.props) {
      const on = p.x + p.w > view.x && p.x - p.w < view.x + view.w && p.y > view.y - 40 && p.y - p.h * 1.2 < view.y + view.h;
      p.sprite.visible = on;
      if (!on || p.flat) continue;
      const hides = actors.some((o) => o.feetY < p.y && o.feetY > p.y - p.h * 0.85 && Math.abs(o.x - p.x) < p.w * 0.42);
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
    for (const { mesh, target } of this.pieces) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      target.dispose();
    }
    this.paint.dispose();
  }
}
