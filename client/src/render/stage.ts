import * as THREE from "three";
import { look, VIEW_HEIGHT, VIEW_MAX, VIEW_MIN } from "../look";
import { FxLayer } from "./fx";
import { COMMON, MAX_LIGHTS, shared } from "./glsl";
import { Shadows } from "./sprite";

const postFragment = /* glsl */ `
${COMMON}
uniform sampler2D uScene;
uniform vec2 uRes;       // pixels
uniform vec2 uFocus;     // impact point, 0..1
uniform vec2 uCam;       // world position of the screen centre
uniform float uScale;    // pixels per world unit
uniform float uKick, uHurt, uHalftone, uGrade, uLines, uFade;
uniform vec3 uCool, uWarm;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  vec2 px = uv * uRes;
  // Hits split the print plates apart for a moment
  vec2 off = normalize(uv - uFocus + 1e-4) * uKick * 0.004;
  vec3 c = vec3(texture2D(uScene, uv + off).r, texture2D(uScene, uv).g, texture2D(uScene, uv - off).b);
  float unit = uRes.y / 1080.0;

  if (uImpact > 0.5) {
    // Speed lines rushing at the point of contact
    vec2 q = (uv - uFocus) * vec2(uRes.x / uRes.y, 1.0);
    float a = atan(q.y, q.x) / 6.28318 + 0.5, r = length(q);
    float id = floor(a * 150.0);
    float w = hash1(id + floor(uBoil * 100.0));
    float wedge = abs(fract(a * 150.0) - 0.5) * 2.0;
    float start = 0.3 + 0.35 * hash1(id * 3.1 + uImpact);
    float line = step(0.45, w) * step(wedge, smoothstep(start, start + 0.6, r) * 1.5);
    c = mix(c, impactFigure(), line);
    gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
    return;
  }

  float l = luma(c);
  if (uGrade > 0.5) {
    // Cool shadows, warm lights, then a firm contrast curve
    c = mix(c, c * 0.55 + uCool * 0.45 * (0.45 + l), (1.0 - smoothstep(0.0, 0.42, l)) * 0.5);
    c *= mix(vec3(1.0), uWarm, smoothstep(0.35, 0.9, l) * 0.6);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
    c = saturateColor(c, 1.12) * 1.1;
  }
  // Printed dots in the shadows, fixed to the world so they do not swim
  if (uHalftone > 0.01) {
    vec2 w = (px - uRes * 0.5) / uScale + uCam;
    vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * w / 3.4;
    float dotR = length(fract(g) - 0.5);
    float want = (1.0 - smoothstep(0.1, 0.4, luma(c))) * 0.44;
    float aa = 1.7 / (3.4 * uScale);
    c = mix(c, c * 0.72, (1.0 - smoothstep(want - aa, want + aa, dotR)) * uHalftone * step(0.05, want));
  }
  // Brushed page edge
  vec2 e = min(uv, 1.0 - uv) * uRes / unit;
  if (min(e.x, e.y) < 34.0) {
    float edge = min(e.x, e.y) + (noise(px / unit * 0.018) - 0.5) * 34.0 + (noise(px / unit * 0.09) - 0.5) * 8.0;
    c = mix(c, INK, (1.0 - smoothstep(2.0, 12.0, edge)) * 0.92 * uGrade);
  }
  // Hurt: red ink pulled in from the corners
  if (uHurt > 0.004) {
    float hv = length((uv - 0.5) * vec2(1.15, 1.25));
    float pen = strokes(px / unit, 13.0, 0.9);
    c = mix(c, vec3(0.72, 0.04, 0.06), smoothstep(0.42, 0.85, hv + pen * 0.08) * uHurt * (0.55 + 0.45 * pen));
  }
  // Paper grain
  c += (hash2(floor(px)) - 0.5) * 0.022;
  gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
}`;

export interface Light { x: number; y: number; radius: number; color: THREE.Color; power: number; /** Used to pick the nearest ones. */ far?: number }

/** Renderer, camera, post-processing and the big one-off screen effects. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly fx = new FxLayer();
  readonly shadows = new Shadows();
  readonly view = { x: 0, y: 0, w: 0, h: 0 };
  /** Animation clock multiplier: 0 during hit-stop. Movement ignores it. */
  timeScale = 1;
  hurt = 0;
  fade = 0;

  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private target: THREE.WebGLRenderTarget;
  private post: THREE.ShaderMaterial;
  readonly postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private viewHeight = VIEW_HEIGHT;
  private wantHeight = VIEW_HEIGHT;
  private cx = 0;
  private cy = 0;
  private bounds = { w: 1, h: 1 };
  private trauma = 0;
  private push = new THREE.Vector2();
  private stopUntil = 0;
  private impact: { start: number; pages: number[]; x: number; y: number } | null = null;
  private lastImpact = -10;
  private kick = 0;
  private flashes: (Light & { age: number; life: number; full: number })[] = [];
  private near: Light[] = [];
  private time = 0;

  constructor(host: HTMLElement) {
    // The art is authored in display colours, so no conversion anywhere.
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = true;
    this.renderer.setClearColor(0x140f1c, 1);
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV && location.search.includes("shaders"); // asking stalls the page
    this.renderer.info.autoReset = false; // two passes a frame, counted together
    host.append(this.renderer.domElement);
    this.scene.add(this.fx.group, this.shadows.group);
    this.target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.post = new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uScene: { value: this.target.texture },
        uRes: { value: new THREE.Vector2() },
        uFocus: { value: new THREE.Vector2(0.5, 0.5) },
        uCam: { value: new THREE.Vector2() },
        uScale: { value: 1 },
        uKick: { value: 0 }, uHurt: { value: 0 }, uHalftone: { value: 1 }, uGrade: { value: 1 }, uLines: { value: 1 }, uFade: { value: 0 },
        uCool: { value: new THREE.Color(0x27305a) },
        uWarm: { value: new THREE.Color(0xffe6bd) },
      },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: postFragment,
      depthTest: false,
      depthWrite: false,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    screen.frustumCulled = false;
    this.postScene.add(screen);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  get width() { return innerWidth; }
  get height() { return innerHeight; }

  /** Share of full resolution the world is drawn at. */
  quality = 1;
  private slowFor = 0;
  /** Draw every frame the screen can show, or every second one: 165 Hz becomes a steady 82. */
  pace = 1;
  private refresh = 16.7;
  /**
   * When the graphics card cannot keep up, e.g. on battery, first draw fewer frames (only
   * on fast screens), then a lower resolution. It stays that way: going back and forth
   * would itself stutter.
   */
  adapt(ms: number): void {
    // Learns the screen's own rhythm: quick to believe short frames, slow to believe long ones
    if (this.pace === 1 && ms < 40) this.refresh += (ms - this.refresh) * (ms < this.refresh ? 0.05 : 0.005);
    const slow = ms > Math.max(20, this.refresh * this.pace * 1.8);
    this.slowFor = slow ? this.slowFor + Math.min(ms, 120) : Math.max(0, this.slowFor - ms * 0.5);
    if (this.slowFor < 900) return;
    this.slowFor = 0;
    if (this.pace === 1 && this.refresh < 10) this.pace = 2;
    else if (this.quality > 0.55) { this.quality -= 0.17; this.resize(); }
  }

  private resize(): void {
    // 1.5 is plenty for ink edges and keeps 4K laptops playable.
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(innerWidth, innerHeight);
    const k = dpr * this.quality;
    this.target.setSize(Math.round(innerWidth * k), Math.round(innerHeight * k));
    this.post.uniforms.uRes.value.set(this.target.width, this.target.height);
  }

  setMap(w: number, h: number, cool: number, warm: number): void {
    this.bounds = { w, h };
    this.slowFor = 0;
    this.post.uniforms.uCool.value.set(cool);
    this.post.uniforms.uWarm.value.set(warm);
  }

  setZoom(height: number): void { this.wantHeight = height; }

  zoom(delta: number): void {
    this.wantHeight = THREE.MathUtils.clamp(this.wantHeight + delta, VIEW_MIN, VIEW_MAX);
  }

  /** Centre on a point. `snap` skips the smoothing, for map changes. */
  follow(x: number, y: number, dt: number, snap = false): void {
    this.viewHeight += (this.wantHeight - this.viewHeight) * Math.min(1, dt * 10);
    const h = this.viewHeight;
    const w = (h * this.width) / this.height;
    const clamp = (v: number, half: number, max: number) => (max <= half * 2 ? max / 2 : Math.min(max - half, Math.max(half, v)));
    const tx = clamp(x, w / 2, this.bounds.w);
    const ty = clamp(y, h / 2, this.bounds.h);
    const k = snap ? 1 : 1 - Math.pow(0.0001, dt);
    this.cx += (tx - this.cx) * k;
    this.cy += (ty - this.cy) * k;

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.push.multiplyScalar(Math.pow(0.0002, dt));
    // A soft sway in every drawn frame. Stepping it looks like dropped frames.
    const s = this.trauma * this.trauma * 4 * look.shake;
    const f = this.time;
    const sx = (Math.sin(f * 41) * 0.6 + Math.sin(f * 67 + 1) * 0.4) * s + this.push.x * look.shake;
    const sy = (Math.sin(f * 37 + 2) * 0.6 + Math.sin(f * 59) * 0.4) * s + this.push.y * look.shake;
    const [x0, y0] = [this.cx + sx, this.cy + sy];
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    this.camera.position.set(x0, -y0, 1);
    this.camera.updateProjectionMatrix();
    Object.assign(this.view, { x: x0 - w / 2, y: y0 - h / 2, w, h });
    this.post.uniforms.uCam.value.set(x0, -y0);
    this.post.uniforms.uScale.value = this.target.height / h;
  }

  toScreen(x: number, y: number): [number, number] {
    const v = this.view;
    return [((x - v.x) / v.w) * this.width, ((y - v.y) / v.h) * this.height];
  }
  toWorld(sx: number, sy: number): [number, number] {
    const v = this.view;
    return [v.x + (sx / this.width) * v.w, v.y + (sy / this.height) * v.h];
  }
  isVisible(x: number, y: number, pad = 60): boolean {
    const v = this.view;
    return x > v.x - pad && x < v.x + v.w + pad && y > v.y - pad && y < v.y + v.h + pad;
  }

  // ------------------------------------------------------------ hit feedback

  /** Freeze the drawings, not the game: movement and network carry on. */
  hitStop(ms: number): void {
    this.stopUntil = Math.max(this.stopUntil, this.time + ms / 1000);
  }
  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }
  /** `most`: this kind of push never moves the picture further. */
  shove(angle: number, amount: number, most = 9): void {
    const before = this.push.length();
    this.push.x += Math.cos(angle) * amount;
    this.push.y += Math.sin(angle) * amount;
    this.push.clampLength(0, Math.max(before, most));
  }
  splitPlates(amount: number): void {
    this.kick = Math.max(this.kick, amount);
  }

  /**
   * Impact frame: a few held drawings in pure ink. At most one per 1.2 s, which
   * stays under three flashes a second, the limit for photosensitive players.
   */
  impactFrame(x: number, y: number, strong = false): boolean {
    if (look.impactFrames < 0.5 || this.time - this.lastImpact < 1.2) return false;
    this.lastImpact = this.time;
    this.impact = { start: this.time, pages: strong ? [2, 1, 3] : [2, 1], x, y };
    this.hitStop(strong ? 190 : 125);
    return true;
  }

  flash(x: number, y: number, radius: number, color: number, power = 1, life = 0.16): void {
    this.flashes.push({ x, y, radius, color: new THREE.Color(color), power: power * 0.6, full: power * 0.6, age: 0, life });
  }

  update(dt: number, lights: Light[]): void {
    this.time += dt;
    this.timeScale = this.time < this.stopUntil ? 0 : 1;
    const u = this.post.uniforms;
    shared.uTime.value = this.time;
    shared.uBoil.value = (Math.floor(this.time * 7) % 97) / 97;
    shared.uOutline.value = look.outline;
    shared.uHatch.value = look.hatching;
    u.uHalftone.value = look.halftone;
    u.uGrade.value = look.grade;

    shared.uImpact.value = 0;
    if (this.impact) {
      const page = this.impact.pages[Math.floor((this.time - this.impact.start) / 0.06)];
      if (page === undefined) {
        this.impact = null;
        this.kick = 1;
        this.shake(0.4);
      } else {
        shared.uImpact.value = page;
        const [sx, sy] = this.toScreen(this.impact.x, this.impact.y);
        u.uFocus.value.set(sx / this.width, 1 - sy / this.height);
      }
    }
    this.kick = Math.max(0, this.kick - dt * 5);
    u.uKick.value = Math.ceil(this.kick * 4) / 4;
    u.uHurt.value += (this.hurt - u.uHurt.value) * Math.min(1, dt * 6);
    u.uFade.value = this.fade;

    // The eight strongest lights near the screen
    if (this.flashes.length) this.flashes = this.flashes.filter((f) => (f.age += dt) < f.life);
    const all = this.near;
    all.length = 0;
    for (const f of this.flashes) { f.power = f.full * (1 - f.age / f.life); all.push(f); }
    for (const l of lights) if (this.isVisible(l.x, l.y, l.radius)) all.push(l);
    const v = this.view;
    for (const l of all) l.far = Math.hypot(l.x - v.x - v.w / 2, l.y - v.y - v.h / 2) / (1 + l.power);
    all.sort((a, b) => a.far! - b.far!);
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = all[i];
      if (l) {
        shared.uLights.value[i].set(l.x, -l.y, l.radius, l.power);
        shared.uLightColor.value[i].set(l.color.r, l.color.g, l.color.b);
      } else shared.uLights.value[i].w = 0;
    }
    this.fx.update(dt * this.timeScale, this.view);
  }

  /**
   * Make everything in `what` ready: build its shaders in the background, then really
   * draw all of it once, seen or not. The first draw is what sends pictures to the
   * graphics card, and without this it would freeze the game in the middle of a fight.
   */
  async warm(what: THREE.Object3D): Promise<void> {
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    what.traverse((o) => {
      if (!o.visible) { hidden.push(o); }
      if (o.frustumCulled) culled.push(o);
    });
    await this.renderer.compileAsync(what, this.camera);
    const home = what.parent;
    const scene = new THREE.Scene();
    scene.add(what);
    for (const o of hidden) o.visible = true;
    for (const o of culled) o.frustumCulled = false;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, this.camera);
    this.renderer.setRenderTarget(null);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    scene.remove(what);
    home?.add(what);
    // Wait until the card has really finished
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    for (let i = 0; i < 500 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED; i++) await new Promise((r) => setTimeout(r, 8));
    gl.deleteSync(sync);
  }

  render(): void {
    this.shadows.update();
    this.renderer.info.reset();
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
