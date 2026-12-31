/*
 * Turns a small pixel picture into a large painted one: colours flow along the shapes they belong
 * to, and edges are pulled tight until they look drawn with a pen (coherence-enhancing shock filter).
 */
const VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0; gl_Position = vec4(p, 0.0, 1.0); }`;
const HEAD = `#version 300 es
precision highp float;
uniform sampler2D uA, uB; uniform vec2 uPx, uSmall; uniform float uK; uniform float uP; out vec4 o;
#define UV (gl_FragCoord.xy * uPx)
vec3 A(vec2 uv) { return texture(uA, uv).rgb; }
float lum(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
// Direction along the shape from the smoothed structure tensor, and how sure it is
vec3 flow(vec2 uv) { vec3 g = texture(uB, uv).rgb; float d = sqrt(max((g.r - g.g) * (g.r - g.g) + 4.0 * g.b * g.b, 0.0)); float l = 0.5 * (g.r + g.g + d); vec2 v = vec2(l - g.r, -g.b); float n = length(v); return vec3(n > 1e-7 ? v / n : vec2(0.0, 1.0), (g.r + g.g) > 1e-7 ? d / (g.r + g.g) : 0.0); }
float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
`;
const P = {
  // B-spline and Catmull-Rom together: no stair steps, little blur
  grow: `vec3 cub(vec2 uv, float s) { vec2 p = uv * uSmall - 0.5, f = fract(p), b = floor(p); vec3 c = vec3(0.0); float t = 0.0;
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 d = abs(vec2(x, y) - f); vec2 w;
      for (int k = 0; k < 2; k++) { float a = d[k]; float B = s; float C = 0.5 - 0.5 * s; w[k] = a < 1.0 ? ((12.0 - 9.0 * B - 6.0 * C) * a * a * a + (-18.0 + 12.0 * B + 6.0 * C) * a * a + 6.0 - 2.0 * B) / 6.0 : a < 2.0 ? ((-B - 6.0 * C) * a * a * a + (6.0 * B + 30.0 * C) * a * a + (-12.0 * B - 48.0 * C) * a + 8.0 * B + 24.0 * C) / 6.0 : 0.0; }
      vec2 q = (b + vec2(x, y) + 0.5) / uSmall; c += texture(uA, clamp(q, 0.5 / uSmall, 1.0 - 0.5 / uSmall)).rgb * w.x * w.y; t += w.x * w.y; } return c / t; }
    void main() { o = vec4(clamp(cub(vec2(UV.x, 1.0 - UV.y), 0.45), 0.0, 1.0), 1.0); }`,
  tensor: `void main() { vec2 e = uPx * 1.5; vec3 a = A(UV + vec2(-e.x, -e.y)), b = A(UV + vec2(0, -e.y)), c = A(UV + vec2(e.x, -e.y)), d = A(UV + vec2(-e.x, 0)), f = A(UV + vec2(e.x, 0)), g = A(UV + vec2(-e.x, e.y)), i = A(UV + vec2(0, e.y)), j = A(UV + e);
    vec3 u = (c + 2.0 * f + j - a - 2.0 * d - g) / 4.0, v = (g + 2.0 * i + j - a - 2.0 * b - c) / 4.0; o = vec4(dot(u, u), dot(v, v), dot(u, v), 1.0); }`,
  soften: `void main() { vec4 s = vec4(0.0); float t = 0.0; for (int i = -9; i <= 9; i++) { float w = exp(-float(i * i) / (2.0 * uP * uP)); s += texture(uA, UV + (uK > 0.5 ? vec2(0, i) : vec2(i, 0)) * uPx) * w; t += w; } o = s / t; }`,
  // Average along the stroke
  along: `void main() { vec3 f0 = flow(UV); vec3 c = A(UV); float t = 1.0; float L = uP * (0.35 + 0.65 * f0.z); int n = int(ceil(L * 2.0));
    for (int s = -1; s <= 1; s += 2) { vec2 p = UV; vec2 v = f0.xy * float(s); for (int i = 1; i <= n; i++) { vec2 m = flow(p + v * uPx * 0.5).xy; if (dot(m, v) < 0.0) m = -m; v = m; p += v * uPx; float w = exp(-float(i * i) / (2.0 * L * L)); c += A(p) * w; t += w; } } o = vec4(c / t, 1.0); }`,
  // Push each pixel to the nearer side of its edge
  shock: `void main() { vec3 f = flow(UV); vec2 g = vec2(f.y, -f.x) * uPx; float z = 0.0, t = 0.0, z0 = lum(A(UV));
    for (int i = -5; i <= 5; i++) { float x = float(i); float s = uK; float w = (x * x / (s * s) - 1.0) * exp(-x * x / (2.0 * s * s)); z += lum(A(UV + g * x)) * w; t += abs(w); } z /= t;
    vec3 c = A(UV); float best = lum(c); vec3 hi = c, lo = c; float lh = best, ll = best; for (int i = -2; i <= 2; i++) { vec3 q = A(UV + g * float(i) * uP * 0.5); float l = lum(q); if (l > lh) { lh = l; hi = q; } if (l < ll) { ll = l; lo = q; } }
    float k = smoothstep(0.0006, 0.004, abs(z)); o = vec4(mix(c, z > 0.0 ? lo : hi, k), 1.0); }`,
  finish: `void main() { vec3 c = A(UV); vec3 f = flow(UV); vec2 g = vec2(f.y, -f.x) * uPx;
    // Pen: where a stroke is darker than what lies on both sides of it, it goes to ink
    float a = 0.0, b = 0.0, ta = 0.0, tb = 0.0; for (int i = -9; i <= 9; i++) { float x = float(i); float l = lum(A(UV + g * x)); float wa = exp(-x * x / 5.0), wb = exp(-x * x / 34.0); a += l * wa; b += l * wb; ta += wa; tb += wb; } a /= ta; b /= tb;
    float pen = smoothstep(0.012, 0.06, b - a) * (1.0 - smoothstep(0.16, 0.42, a));
    c = mix(c, vec3(0.055, 0.04, 0.085), pen * 0.8);
    c = mix(c, c * 1.12 + 0.015, smoothstep(0.01, 0.05, a - b) * smoothstep(0.3, 0.6, a));
    // Flat paint: gentle tone steps, brush hairs along the stroke
    float l = lum(c); float n = 9.0; float q = (floor(l * n) + smoothstep(0.36, 0.64, fract(l * n)) + 0.0) / n; c *= mix(1.0, (q + 0.045) / (l + 0.045), 0.5);
    vec2 p = gl_FragCoord.xy; float hair = vn(vec2(dot(p, f.xy) * 0.03, dot(p, vec2(f.y, -f.x)) * 0.5)); c *= 1.0 + (hair - 0.5) * 0.07;
    float s = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); c = mix(vec3(lum(c)), c, 1.06 + 0.10 * (1.0 - s)); c = (c - 0.5) * 1.05 + 0.505;
    o = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};
export async function repaint(src, scale) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const [w, h] = [img.width * scale, img.height * scale];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [w, h];
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false });
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");
  const sh = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = {};
  for (const [k, code] of Object.entries(P)) { const p = (prog[k] = gl.createProgram()); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + code)); gl.linkProgram(p); }
  const tex = (tw, th, data) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.HALF_FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const buf = () => { const t = tex(w, h); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; };
  const small = tex(0, 0, img);
  let [a, b, s, t] = [buf(), buf(), buf(), buf()];
  const run = (name, to, x, y, p = 1, k = 0) => { const g = prog[name]; gl.useProgram(g); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, w, h); [x, y].forEach((q, i) => { if (!q) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, q); gl.uniform1i(gl.getUniformLocation(g, i ? "uB" : "uA"), i); }); gl.uniform2f(gl.getUniformLocation(g, "uPx"), 1 / w, 1 / h); gl.uniform2f(gl.getUniformLocation(g, "uSmall"), img.width, img.height); gl.uniform1f(gl.getUniformLocation(g, "uP"), p); gl.uniform1f(gl.getUniformLocation(g, "uK"), k); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); };
  const lines = (r) => { run("tensor", t, a.t); run("soften", s, t.t, null, r, 0); run("soften", t, s.t, null, r, 1); [s, t] = [t, s]; };
  run("grow", a, small);
  for (const [r, along, reach, sig] of [[3.6, 6, 1.2, 2.0], [3.0, 5, 1.3, 2.0], [2.6, 4.5, 1.2, 1.8], [2.4, 4, 1.0, 1.6], [2.2, 3, 0.8, 1.5]]) {
    lines(r);
    run("along", b, a.t, s.t, along); run("shock", a, b.t, s.t, reach, sig);
  }
  lines(2.2); run("along", b, a.t, s.t, 2.2);
  run("finish", null, b.t, s.t);
  return canvas.toDataURL("image/png").split(",")[1];
}
