import type * as THREE from "three";
import { batch, type Batch } from "../render/batch";
import { COMMON, LAYER } from "../render/glsl";

/** The most coins in the air at once. What does not fit is paid at once. */
const MOST = 160;
/** Coins for one plain enemy, and the most for one fallen boss. */
const FEW = 3;
const HEAP = 32;
/** Flight from the ground to the player, s. */
const FLY = 0.42;
/** Coins never start further from the player than this, px: a teammate's kill may be far off screen. */
const FAR = 620;
const GRAVITY = 900;

interface Coin {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Seconds since it popped out; below 0 it still waits. */
  age: number;
  /** Lies or hops about until then, s. */
  rest: number;
  size: number; turn: number; spin: number; worth: number;
}

const vertex = /* glsl */ `
attribute vec4 iCoin; // middle on screen, half size, turn
varying vec2 vQ;
varying float vTurn;
void main() {
  vQ = position.xy * 2.0;
  vTurn = iCoin.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(iCoin.x + vQ.x * iCoin.z, -iCoin.y + vQ.y * iCoin.z, 0.0, 1.0);
}`;
// Three ellipses: ink, rim, face. No texture and no light
const fragment = /* glsl */ `
${COMMON}
varying vec2 vQ;
varying float vTurn;
float oval(float w, float h) { float d = length(vQ / vec2(w, h)); float px = fwidth(d); return 1.0 - smoothstep(1.0 - px, 1.0 + px, d); }
void main() {
  float w = max(abs(cos(vTurn)), 0.16) * 0.76;
  float ink = oval(w + 0.22, 0.98);
  if (ink < 0.01) discard;
  float shine = step(0.0, vQ.y + vQ.x * 0.5 + sin(vTurn) * 0.5);
  vec3 c = mix(INK, mix(vec3(0.84, 0.44, 0.06), vec3(1.0, 0.72, 0.14), shine), oval(w, 0.76));
  c = mix(c, mix(vec3(1.0, 0.68, 0.12), vec3(1.0, 0.92, 0.5), shine), oval(w * 0.62, 0.48));
  if (uImpact > 0.5) c = impactFigure();
  gl_FragColor = vec4(c * ink, ink);
}`;

/** Gold of the fallen: it hops out, then flies to the player by itself. All of it is one draw call. */
export class Coins {
  private all: Coin[] = [];
  private draw!: Batch;
  /** Gold that is still on its way: the purse does not count it yet. */
  due = 0;
  onGold: () => void = () => {};

  preload(group: THREE.Object3D): void {
    this.draw = batch({ iCoin: 4 }, vertex, fragment, {}, LAYER.air - 1, MOST);
    // One far away, so the shader is built while the game loads
    this.draw.add([-9999, -9999, 5, 0]);
    this.draw.end();
    group.add(this.draw.mesh);
  }

  clear(): void { this.all = []; this.due = 0; }

  /** What fell since the last message. `plain` is what one ordinary enemy of this level pays. */
  drop(list: [x: number, y: number, amount: number][], plain: number, me: { x: number; y: number } | undefined): void {
    for (const [fx, fy, amount] of list) {
      const n = Math.min(MOST - this.all.length, HEAP, amount, Math.max(1, Math.round(FEW * (amount / plain) ** 0.6)));
      if (n < 1 || !me) { this.onGold(); continue; }
      const far = Math.hypot(fx - me.x, fy - me.y);
      const k = far > FAR ? FAR / far : 1;
      const [x, y] = [me.x + (fx - me.x) * k, me.y + (fy - me.y) * k];
      this.due += amount;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283;
        const v = (40 + Math.random() * 70) * (n > 8 ? 1.9 : 1);
        this.all.push({
          x, y: y + 8, z: 12, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: 190 + Math.random() * 130, age: 0,
          rest: 0.5 + Math.random() * 0.25 + i * (n > 8 ? 0.022 : 0.05), size: n > 8 ? 9.5 : 8, turn: Math.random() * 6, spin: 9 + Math.random() * 8,
          worth: Math.floor((amount * (i + 1)) / n) - Math.floor((amount * i) / n),
        });
      }
    }
  }

  update(dt: number, me: { x: number; y: number } | undefined): void {
    if (!this.all.length && !this.draw.mesh.visible) return;
    this.draw.begin();
    let got = false;
    let keep = 0;
    for (const c of this.all) {
      c.age += dt;
      c.turn += c.spin * dt;
      let [x, y, size] = [c.x, c.y - c.z, c.size];
      if (c.age < c.rest || !me) {
        c.vz -= GRAVITY * dt;
        c.z += c.vz * dt;
        if (c.z < 0) { c.z = 0; c.vz *= -0.45; c.vx *= 0.5; c.vy *= 0.5; }
        c.x += c.vx * dt;
        c.y += c.vy * dt;
      } else {
        // Slow at first, then ever faster, in a low arc
        const t = (c.age - c.rest) / FLY;
        if (t >= 1) { this.due -= c.worth; got = true; continue; }
        const k = t * t;
        x += (me.x - x) * k;
        y += (me.y - 6 - y) * k - Math.sin(t * Math.PI) * 26;
        size *= 1 - 0.35 * k;
      }
      this.all[keep++] = c;
      this.draw.add([x, y, size, c.turn]);
    }
    this.all.length = keep;
    if (!keep) this.due = 0;
    this.draw.end();
    if (got) this.onGold();
  }
}
