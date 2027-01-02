import { FEET, TOOLS } from "./landTools";

/*
 * The ground of Macragge: the same distances as the volcanic land (land.ts), painted as another
 * world. Lava is water here, green is marble, and the field holds two more: blight, camp.
 */
const EDEN = /* glsl */ `
${TOOLS}
// Path, blight, camp: negative inside
vec3 marks(vec2 q) {
  vec3 f = textureLod(uField, vec2(0.5 + clamp(q.x / uLand.x, 0.001, 0.999) * 0.5, 1.0 - clamp(q.y / uLand.y, 0.001, 0.999)), 0.0).rgb * 255.0 - 128.0;
  return f * vec3(1.0, 1.667, 1.0);
}
uniform vec4 uRealm;
// The domain of the world boss: 1 inside and on the cliffs round it
float realm(vec2 q) { return 1.0 - smoothstep(1.13, 1.17, length((q - uRealm.xy) / uRealm.zw) + (soft(q * 0.02) - 0.5) * 0.08); }
// Rolling hills: height, for the light on their slopes
float hill(vec2 q) { return soft(q * 0.0036 + 40.0) * 0.72 + soft(q * 0.0095 + 11.0) * 0.28; }
vec3 meadow(vec2 q, float px, vec3 pens, out float shade) {
  float slope = (hill(q + vec2(26.0, 20.0)) - hill(q - vec2(26.0, 20.0))) * 5.0 + (soft(q * 0.05) - 0.5) * 0.22;
  float t = soft(q * 0.014 + 60.0) * 0.6 + soft(q * 0.06 + 9.0) * 0.4;
  vec3 m = vec3(0.46, 0.63, 0.235);
  m = mix(m, vec3(0.40, 0.575, 0.225), stepAt(0.5, t, 0.008));
  m = mix(m, vec3(0.545, 0.69, 0.265), (1.0 - stepAt(0.37, t, 0.008)) * 0.8);
  m = mix(m, vec3(0.67, 0.765, 0.32), stepAt(0.22, slope, 0.012));
  m = mix(m, vec3(0.765, 0.82, 0.40), stepAt(0.44, slope, 0.012) * 0.8);
  m = mix(m, vec3(0.315, 0.505, 0.245), stepAt(0.2, -slope, 0.012));
  m = mix(m, vec3(0.235, 0.415, 0.25), stepAt(0.42, -slope, 0.012));
  shade = stepAt(0.2, -slope, 0.012);
  m = mix(m, m * 0.8, pen(0.3, pens) * shade * uHatch * 0.7);
  // Blades of grass, and daisies and poppies between them
  vec2 tg = q / vec2(27.0, 21.0);
  vec2 ti = floor(tg);
  vec2 tf = (fract(tg) - 0.5) + (cellAt(ti) - 0.5) * 0.5;
  float pick_ = hash2(ti + 3.3);
  if (pick_ > 0.56) {
    float up = (0.22 - tf.y) / 0.42;
    float blades = 1.0;
    for (int k = -1; k <= 1; k++) blades = min(blades, abs(tf.x - float(k) * (0.07 + 0.12 * up)) - 0.03 * (1.0 - up));
    m = mix(m, mix(vec3(0.20, 0.38, 0.20), vec3(0.84, 0.90, 0.46), step(0.82, hash2(ti + 8.1))), step(0.0, up) * step(up, 1.0) * (1.0 - smoothstep(0.0, px / 22.0, blades)) * 0.75);
  } else if (pick_ < 0.13 && soft(q * 0.008 + 90.0) > 0.52) {
    float d = length(tf) * 24.0;
    vec3 petal = pick_ < 0.04 ? vec3(0.90, 0.25, 0.20) : pick_ < 0.08 ? vec3(0.98, 0.96, 0.90) : vec3(0.98, 0.80, 0.25);
    m = mix(m, INK, (1.0 - smoothstep(3.1, 3.1 + px, d)) * 0.75);
    m = mix(m, petal, 1.0 - smoothstep(2.3, 2.3 + px, d));
    m = mix(m, vec3(0.95, 0.7, 0.2), (1.0 - smoothstep(0.8, 0.8 + px, d)) * step(0.04, pick_));
  }
  return mix(vec3(dot(m, vec3(0.3, 0.55, 0.15))), m, 0.9) * 0.95;
}
`;

export const edenPaint = /* glsl */ `
${EDEN}
void main() {
  vec2 q = vec2(vWorld.x, -vWorld.y - ${FEET}.0);
  float px = fwidth(vWorld.x);
  vec3 pens = penRows(vWorld, 6.5);
  float cut = (soft(q * 0.045) - 0.5) * 13.0 + (soft(q * 0.19) - 0.5) * 4.5;
  float press = 0.55 + 0.9 * soft(q * 0.04 + 31.0);
  vec3 f = field(q) + cut * vec3(0.8, 0.8, 1.2);
  vec3 more = marks(q);
  float L = f.y;
  float mid = soft(q * 0.034 + 17.0) * 0.65 + soft(q * 0.1) * 0.35;
  float ink = 0.0, glow = 0.0, melt = 0.0, shade;
  float his = realm(q);
  bool bare = field(q + vec2(0.0, CLIFF)).x + cut * 0.8 > -3.0;
  vec3 c = meadow(q, px, pens, shade);

  // How badly this spot was shelled: 0 whole, 1 gone
  float ruin = soft(q * 0.0075 + 150.0) * 0.7 + soft(q * 0.03 + 33.0) * 0.3;
  float scorch = stepAt(0.67, ruin + (mid - 0.5) * 0.16, 0.012);
  c = mix(c, vec3(0.43, 0.40, 0.235), stepAt(0.60, ruin + (mid - 0.5) * 0.2, 0.012) * 0.55);
  c = mix(c, vec3(0.325, 0.275, 0.215), scorch * 0.75);

  // ------------------------------------------------- the camp: trodden mud
  float camp = more.z + cut * 1.4 + (mid - 0.5) * 40.0;
  if (camp < 6.0) {
    vec3 m = vec3(0.535, 0.405, 0.265);
    m = mix(m, vec3(0.455, 0.335, 0.235), stepAt(0.5, mid, 0.01));
    m = mix(m, vec3(0.63, 0.49, 0.325), 1.0 - stepAt(0.36, mid, 0.01));
    m = mix(m, m * 0.76, pen(0.3, pens) * stepAt(0.56, soft(q * 0.012), 0.01) * uHatch * 0.7);
    vec3 peb = cells(q / 23.0);
    float isPeb = step(0.95, peb.z), pr = peb.y - 0.17;
    m = mix(m, INK, isPeb * (1.0 - stepAt(0.055, pr, px / 23.0)));
    m = mix(m, vec3(0.63, 0.51, 0.37), isPeb * (1.0 - stepAt(0.0, pr, px / 23.0)));
    c = mix(c, m, 1.0 - stepAt(0.0, camp, px));
    ink = max(ink, penAt(camp, 1.0 * press, px * 0.7) * 0.7);
  }

  // --------------------------------------------------- squares of white marble
  float g = f.z + (soft(q * 0.022) - 0.5) * 20.0;
  if (g < 6.0 && bare) {
    vec2 B = vec2(112.0, 84.0);
    vec2 s = q / B;
    s.x += 0.5 * mod(floor(s.y), 2.0);
    vec2 id = floor(s), p = fract(s) * B, e2 = min(p, B - p);
    float tone = hash2(id + 0.7);
    vec3 m = mix(vec3(0.80, 0.775, 0.725), vec3(0.905, 0.885, 0.835), tone);
    m = mix(m, vec3(0.66, 0.69, 0.735), step(0.84, hash2(id + 5.1)) * 0.75);      // a blue-grey slab here and there
    float vein = abs(soft(q * vec2(0.021, 0.035) + tone * 30.0) - 0.5);
    m = mix(m, m * vec3(0.84, 0.86, 0.91), 1.0 - smoothstep(0.012, 0.012 + px * 0.012, vein));
    m = mix(m, m * 0.9, stepAt(0.56, soft(q * 0.016 + 3.0) * 0.7 + mid * 0.3, 0.01));
    float joint = min(e2.x, e2.y) + cut * 0.05;
    m = mix(m, mix(m * 0.78, min(m * 1.12, 1.0), step(min(p.x, p.y), min(B.x - p.x, B.y - p.y))), (1.0 - smoothstep(4.5, 4.5 + px, joint)) * 0.8);
    m = mix(m, vec3(0.34, 0.31, 0.33), 1.0 - smoothstep(1.1 * press, 1.1 * press + px, joint));
    // Cracked where it was hit, and slabs missing where it was hit hard
    vec3 br = cells(q / 54.0 + soft(q * 0.03) * 0.5);
    float hitHere = stepAt(0.54, ruin, 0.03);
    float w = 0.006 + 0.02 * press * press;
    m = mix(m, m * (0.84 + 0.22 * br.z), hitHere);
    m = mix(m, INK * 1.6, (1.0 - smoothstep(w, w + px / 40.0, br.x)) * hitHere);
    float gone = step(0.66, hash2(id + 2.9) * 0.5 + ruin * 0.62);
    vec3 dirt = mix(vec3(0.50, 0.42, 0.31), vec3(0.42, 0.50, 0.25), stepAt(0.5, mid, 0.02));
    m = mix(m, dirt * (0.72 + 0.28 * smoothstep(5.0, 8.0, min(p.x, p.y))), gone * smoothstep(1.5, 2.5, joint));
    m = mix(m, m * vec3(0.50, 0.45, 0.46), scorch * 0.8);
    // A band of blue and gold runs along the edge
    float band = g + 30.0;
    float in_ = (1.0 - smoothstep(13.0, 13.0 + px, abs(band))) * (1.0 - gone);
    float key_ = step(0.5, fract((q.x + q.y) / 26.0)) * step(abs(band), 5.5);
    m = mix(m, mix(vec3(0.20, 0.34, 0.63), vec3(0.86, 0.68, 0.30), max(key_, step(10.0, abs(band)))) * (1.0 - 0.45 * scorch), in_ * 0.9);
    m = mix(m, INK * 1.5, max(penAt(abs(band) - 13.0, 0.7, px * 0.7), penAt(abs(band) - 10.0, 0.5, px * 0.7)) * (1.0 - gone) * 0.8);
    c = mix(c, m, 1.0 - stepAt(0.0, g, px));
    c = mix(c, c * 0.66, stepAt(0.0, g, px) * (1.0 - stepAt(6.0, g, px)));
    ink = max(ink, penAt(g, 1.5 * press, px * 0.7));
  }

  // ---------------------------------------------------------- the paved road
  float way = more.x + 4.0 + cut * 0.5;
  float worn = soft(q * 0.011 + 210.0) + (mid - 0.5) * 0.3;
  if (way < 8.0 && camp > -8.0 && bare) {
    vec3 st = cells(q / vec2(40.0, 33.0) + soft(q * 0.02) * 0.4);
    vec3 m = mix(vec3(0.735, 0.655, 0.525), vec3(0.865, 0.795, 0.655), st.z);
    m = mix(m, m * 0.88, stepAt(0.55, mid, 0.012));
    float gap = 0.05 + 0.025 * press;
    m = mix(m, min(m * 1.13, 1.0), (1.0 - smoothstep(gap + 0.07, gap + 0.07 + px / 30.0, st.x)) * 0.7);
    m = mix(m, mix(vec3(0.40, 0.34, 0.28), vec3(0.36, 0.45, 0.22), stepAt(0.5, worn, 0.05)), 1.0 - smoothstep(gap, gap + px / 30.0, st.x));
    // Curb of cut stone
    float curb = stepAt(-13.0, way, px);
    float along = abs(fract((abs(q.x) + abs(q.y)) / 44.0) - 0.5) * 44.0;
    m = mix(m, vec3(0.84, 0.81, 0.745) * (0.9 + 0.12 * step(way, -6.0)), curb);
    m = mix(m, INK * 1.6, max(curb * (1.0 - smoothstep(0.7, 0.7 + px, along)), penAt(way + 13.0, 0.8 * press, px * 0.7)) * 0.85);
    m = mix(m, m * vec3(0.52, 0.46, 0.46), scorch * 0.7);
    // Overgrown or blown away in places
    float lost = stepAt(0.70, worn, 0.01);
    float on_ = (1.0 - stepAt(0.0, way, px)) * (1.0 - lost);
    c = mix(c, m, on_);
    ink = max(ink, penAt(way, 1.3 * press, px * 0.7) * (1.0 - lost));
    c = mix(c, c * 0.7, stepAt(0.0, way, px) * (1.0 - stepAt(5.0, way, px)) * (1.0 - lost));
  }

  // ------------------------------------------------- blight round the portals
  float bl = more.y + cut * 2.2 + (mid - 0.5) * 90.0;
  if (bl < 70.0 && bare) {
    c = mix(c, c * vec3(0.80, 0.66, 0.55), (1.0 - stepAt(60.0, bl, 2.0)) * 0.6);
    float in_ = 1.0 - stepAt(0.0, bl, px);
    // On marble it is only old blood: the boss fights there, and his warnings are red light
    float slab = 1.0 - stepAt(0.0, g, px);
    vec3 m = mix(c * vec3(0.62, 0.34, 0.36), vec3(0.345, 0.175, 0.195), 0.62);
    m = mix(m, c * vec3(0.80, 0.50, 0.47), slab);
    m = mix(m, m * mix(0.72, 0.82, slab), stepAt(0.52, mid, 0.01));
    vec3 sl = cells((q + 16.0 * vec2(soft(q * 0.03), soft(q * 0.03 + 40.0))) / 84.0);
    float deep = 1.0 - smoothstep(-190.0, -20.0, bl);
    float w = (0.008 + 0.02 * press * press) * (0.5 + 1.6 * deep);
    float crack = 1.0 - smoothstep(w, w + px / 60.0, sl.x);
    float live = stepAt(0.25, deep + (soft(q * 0.02) - 0.5) * 0.5, 0.05) * (1.0 - slab);
    // All of his land burns: fewer cracks, so that warnings still stand out
    live *= 1.0 - his * (1.0 - stepAt(0.62, soft(q * 0.006 + 70.0), 0.03));
    crack *= 1.0 - 0.6 * slab;
    m *= 0.88 + 0.24 * sl.z;
    m += vec3(0.20, 0.03, 0.02) * (1.0 - smoothstep(0.0, 0.16, sl.x)) * live;
    m = mix(m, mix(INK, mix(vec3(0.95, 0.16, 0.08), vec3(1.0, 0.55, 0.18), stepAt(0.55, soft(q * 0.02), 0.05)), live), crack);
    c = mix(c, m, in_ * 0.94);
    glow = max(glow, crack * live * in_);
    ink = max(ink * (1.0 - 0.5 * in_), penAt(bl, 1.4 * press, px * 0.7));
  }

  // ------------------------------------------------------------------- water
  // Sand and pebbles, wet at the edge
  float bank = L + (mid - 0.5) * 20.0;
  float dryLand = 1.0 - glow;
  c = mix(c, mix(vec3(0.90, 0.82, 0.59), vec3(0.30, 0.13, 0.14), his), (1.0 - stepAt(24.0, bank, 1.5)) * dryLand);
  c = mix(c, mix(vec3(0.74, 0.65, 0.45), vec3(0.20, 0.07, 0.09), his), (1.0 - stepAt(8.0, bank, 1.5)) * dryLand);
  ink = max(ink, penAt(bank - 24.0, 0.9 * press, px * 0.7) * 0.7);
  if (L < 3.0 && bare) {
    float in_ = 1.0 - stepAt(0.0, L, px);
    c *= 1.0 - in_;
    glow = 0.0;
    melt = in_;
  }
  ink = max(ink, penAt(L, 1.7 * press, px * 0.7));

  // ------------------------------------------------------- limestone cliffs
  float near = f.x;
  if (near < CLIFF + 34.0) {
    float sh = field(q + vec2(-26.0, -8.0)).x + cut * 0.8;
    float under = 1.0 - stepAt(0.0, sh, px);
    c = mix(c, mix(c * vec3(0.52, 0.56, 0.74), c * vec3(0.42, 0.44, 0.62), pen(0.55, pens) * uHatch), under * (1.0 - glow));
    melt *= 1.0 - 0.25 * under;
    float top = field(q + vec2(0.0, CLIFF)).x + cut * 0.8;
    float h = -1.0;
    for (int i = 0; i <= 8; i++) {
      float t = float(i) * CLIFF / 8.0;
      if (field(q + vec2(0.0, t)).x + cut * 0.8 < 0.0) { h = t / CLIFF; break; }
    }
    if (h >= 0.0 && top > 0.0) {
      float cx = q.x / 29.0 + (soft(vec2(q.x * 0.03, 2.0)) - 0.5) * 2.0;
      float id = floor(cx), tone = hash1(id * 1.7);
      vec3 r = mix(vec3(0.755, 0.70, 0.61), vec3(0.885, 0.84, 0.745), tone);
      r = mix(r, r * 0.80, step(0.62, fract(cx)));
      r *= 0.80 + 0.2 * step(0.34 + 0.2 * tone, h);
      float layer = abs(fract((h * CLIFF + (soft(q * 0.03) - 0.5) * 9.0) / 14.0) - 0.5) * 14.0;
      r = mix(r, r * 0.66, (1.0 - smoothstep(0.6, 0.6 + px, layer)) * 0.8);
      r = mix(r, r * 0.68, pen(0.4, pens) * step(h, 0.5) * uHatch * 0.8);
      float joint = min(fract(cx), 1.0 - fract(cx)) * 29.0;
      r = mix(r, INK * 1.3, 1.0 - smoothstep(0.7 * press, 0.7 * press + px, joint));
      // Grass hangs over the edge
      float fringe = 1.0 - h - (0.10 + 0.16 * soft(vec2(q.x * 0.11, 5.0)) + 0.06 * abs(fract(q.x / 7.0) - 0.5));
      r = mix(r, r * vec3(0.46, 0.33, 0.36), his);
      r = mix(r, mix(vec3(0.36, 0.53, 0.23), vec3(0.42, 0.10, 0.12), his), 1.0 - stepAt(0.0, fringe, 0.02));
      c = r;
      ink = penAt(fringe * CLIFF, 0.9, px * 0.7);
      glow = melt = 0.0;
    } else if (top <= 0.0) {
      vec2 p = q + vec2(0.0, CLIFF);
      float dark;
      vec3 r = meadow(p, px, pens, dark);
      vec3 k = cells(p / 74.0 + soft(p * 0.02) * 0.5);
      // Bare rock breaks through further in
      float rocky = stepAt(0.56, soft(p * 0.013 + 5.0) * 0.7 + soft(p * 0.05) * 0.3, 0.01) * stepAt(14.0, -top, 2.0);
      vec3 stone = mix(vec3(0.67, 0.63, 0.56), vec3(0.83, 0.785, 0.69), k.z);
      stone = mix(stone, INK * 1.4, 1.0 - smoothstep(0.03 * press, 0.03 * press + px / 50.0, k.x));
      r = mix(r, vec3(0.34, 0.15, 0.17) * (0.75 + 0.7 * luma(r)), his);
      r = mix(r, mix(stone, stone * vec3(0.46, 0.36, 0.40), his), rocky);
      r = mix(r, r * vec3(1.16, 1.12, 1.05), stepAt(-9.0 * press, top, px) * 0.8);
      r *= mix(vec3(1.0), vec3(0.60, 0.70, 0.78), smoothstep(50.0, 127.0, -top));
      c = r;
      ink = penAt(top + 1.0, 1.6 * press, px * 0.7);
      glow = melt = 0.0;
    }
    ink = max(ink, penAt(near, 1.7 * press, px * 0.7) * step(0.0, top));
    ink = max(ink, penAt(top, 1.5 * press, px * 0.7) * step(-0.5, h));
  }

  c = mix(c, INK, ink * uOutline);
  melt *= 1.0 - ink * uOutline;
  gl_FragColor = vec4(c, melt > 0.004 ? 0.5 + 0.5 * melt : 0.5 * min(glow, 0.98));
}`;

/** Every frame: the painting, the moving water in it, and light and the shadows of clouds over both. */
export const edenLive = /* glsl */ `
${EDEN}
uniform sampler2D uPainted;
varying vec2 vUv;

vec3 water(vec2 q, float L, float cut, float px) {
  float wall = field(q - vec2(0.0, PIT)).y + cut * 0.8;
  vec2 w = vec2(soft(q * 0.013 + uTime * 0.09), soft(q * 0.013 + 30.0 - uTime * 0.08));
  float deep = -L + (soft(q * 0.03 + w * 2.0) - 0.5) * 26.0;
  vec3 l = vec3(0.40, 0.80, 0.78);
  l = mix(l, vec3(0.235, 0.665, 0.745), stepAt(20.0, deep, 1.0));
  l = mix(l, vec3(0.145, 0.50, 0.68), stepAt(54.0, deep, 1.0));
  l = mix(l, vec3(0.10, 0.385, 0.605), stepAt(96.0, deep, 1.0));
  // His lakes are blood
  float his = realm(q);
  l = mix(l, vec3(0.62, 0.07, 0.08) * (0.45 + 0.85 * luma(l)), his);
  // A net of light, brightest in the shallows, and glints on the crests
  vec3 net = cells(q / vec2(58.0, 40.0) + w * 1.5);
  l = mix(l, min(l * 1.28 + 0.05, 1.0), (1.0 - smoothstep(0.035, 0.035 + px / 40.0, net.x)) * (0.75 - 0.45 * smoothstep(20.0, 110.0, deep)));
  float glint = soft(q * vec2(0.035, 0.16) + vec2(uTime * 0.25, w.y * 5.0));
  l = mix(l, mix(vec3(0.95, 1.0, 0.97), vec3(1.0, 0.55, 0.45), his), stepAt(0.865, glint, 0.01) * stepAt(12.0, -L, 2.0));
  // Foam runs up the bank and back
  float foam = -L - 5.0 - 3.5 * sin(uTime * 1.3 + q.x * 0.035 + q.y * 0.02);
  vec3 froth = mix(vec3(0.93, 0.98, 0.94), vec3(0.86, 0.30, 0.25), his);
  l = mix(l, froth, 1.0 - stepAt(0.0, foam, 1.0));
  l = mix(l, froth, penAt(foam - 9.0 - 4.0 * soft(q * 0.06), 0.9, px) * 0.6);
  if (wall > 0.0) {
    float h = 1.0 - clamp(wall / PIT, 0.0, 1.0);
    l = mix(mix(vec3(0.44, 0.56, 0.56), vec3(0.76, 0.70, 0.55), stepAt(0.45, h, 0.03)), vec3(0.30, 0.10, 0.12), his) * (0.88 + 0.2 * step(0.5, hash1(floor(q.x / 15.0 + soft(q * 0.05)))));
    l = mix(l, INK, penAt(wall, 0.9, px * 0.7) * uOutline);
  }
  return l;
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
    c += water(q, field(q).y + cut * 0.8, cut, px) * melt;
  }
  // Shadows of clouds drift over the hills
  vec2 wind = q * 0.0019 - uTime * vec2(0.012, 0.005);
  float cloud = smoothstep(0.60, 0.64, soft(wind) * 0.75 + soft(wind * 3.7 + 9.0) * 0.25);
  c *= mix(vec3(1.0), vec3(0.74, 0.80, 0.93), cloud * (1.0 - glow));
  c *= mix(1.0, 1.08 + 0.14 * sin(uTime * 2.6 + soft(q * 0.02) * 9.0), glow);
  vec3 light = lightPools(vWorld, vec3(0.0, 0.0, 1.0));
  c += (c * light * 0.5 * (1.0 - 0.75 * luma(c)) + light * 0.02) * (1.0 - glow);
  gl_FragColor = vec4(c, 1.0);
}`;
