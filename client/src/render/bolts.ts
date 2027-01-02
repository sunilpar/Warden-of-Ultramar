import * as THREE from "three";
import { FX_FPS } from "../look";

/** Corners for all lightning at once. Beyond that the newest are not drawn. */
const MOST = 6000;
/** Ink outside, then the colour, then a white core: width of each. */
const WIDTHS = [9, 5.5, 2.2];
const INK = new THREE.Color(0x140f1c);
const WHITE = new THREE.Color(0xffffff);

type Line = [x: number, y: number][];
interface Bolt { from: [number, number]; to: [number, number]; color: THREE.Color; age: number; life: number; frame: number; lines: Line[] }

/** Lightning: jagged ribbons, all in one shape that is filled anew, so a storm costs one draw and makes nothing. */
export class Bolts {
  readonly mesh: THREE.Mesh;
  private live: Bolt[] = [];
  private place = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private tint = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private index = new THREE.BufferAttribute(new Uint16Array(MOST * 3), 1).setUsage(THREE.DynamicDrawUsage);
  private corners = 0;
  private count = 0;

  constructor(order: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", this.place);
    g.setAttribute("color", this.tint);
    g.setIndex(this.index);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  get size(): number { return this.live.length; }

  add(x1: number, y1: number, x2: number, y2: number, color: number, life: number): void {
    if (Math.hypot(x2 - x1, y2 - y1) < 2) return;
    const b: Bolt = { from: [x1, y1], to: [x2, y2], color: new THREE.Color(color), age: 0, life, frame: 0, lines: [] };
    this.bend(b);
    this.live.push(b);
    this.fill();
  }

  clear(): void { this.live = []; this.fill(); }

  update(dt: number): void {
    if (!this.live.length) return;
    let changed = false;
    for (const b of this.live) {
      b.age += dt;
      const frame = Math.floor(b.age * FX_FPS);
      if (b.age >= b.life) changed = true;
      else if (frame !== b.frame) { b.frame = frame; this.bend(b); changed = true; }
    }
    if (!changed) return;
    this.live = this.live.filter((b) => b.age < b.life);
    this.fill();
  }

  /** A new zigzag, with one short fork. */
  private bend(b: Bolt): void {
    const [[x1, y1], [x2, y2]] = [b.from, b.to];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(4, Math.round(len / 22));
    const [nx, ny] = [-(y2 - y1) / len, (x2 - x1) / len];
    const main: Line = [];
    for (let i = 0; i <= n; i++) {
      const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 26;
      main.push([x1 + ((x2 - x1) * i) / n + nx * j, y1 + ((y2 - y1) * i) / n + ny * j]);
    }
    b.lines = [main];
    if (n <= 5) return;
    const [fx, fy] = main[1 + Math.floor(Math.random() * (n - 2))];
    const an = Math.atan2(y2 - y1, x2 - x1) + (Math.random() < 0.5 ? -0.8 : 0.8);
    b.lines.push([[fx, fy], [fx + Math.cos(an) * 18, fy + Math.sin(an) * 18], [fx + Math.cos(an * 1.1) * 38, fy + Math.sin(an * 1.1) * 38]]);
  }

  /** All the ink first, then all colours, then all cores: crossing bolts join instead of cutting each other. */
  private fill(): void {
    this.corners = this.count = 0;
    WIDTHS.forEach((w, layer) => {
      for (const b of this.live) {
        const color = layer === 0 ? INK : layer === 1 ? b.color : WHITE;
        for (const line of b.lines) this.ribbon(line, w * (1 - 0.55 * (b.age / b.life)), color);
      }
    });
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.count);
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const [a, n] of [[this.place, this.corners * 3], [this.tint, this.corners * 3], [this.index, this.count]] as const) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n);
      a.needsUpdate = true;
    }
  }

  private ribbon(pts: Line, width: number, { r, g, b }: THREE.Color): void {
    if (this.corners + pts.length * 2 > MOST) return;
    const [place, tint, index] = [this.place.array, this.tint.array, this.index.array];
    pts.forEach(([x, y], i) => {
      const [ax, ay] = pts[Math.max(0, i - 1)];
      const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const w = (width / 2) * (1 - 0.75 * (i / (pts.length - 1)) ** 2);
      const [ox, oy] = [(-(by - ay) / l) * w, ((bx - ax) / l) * w];
      const k = this.corners;
      place.set([x + ox, -(y + oy), 0, x - ox, -(y - oy), 0], k * 3);
      tint.set([r, g, b, r, g, b], k * 3);
      if (i) { index.set([k - 2, k - 1, k, k, k - 1, k + 1], this.count); this.count += 6; }
      this.corners += 2;
    });
  }
}
