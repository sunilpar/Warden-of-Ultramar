import type * as THREE from "three";
import { BOSS, BOSSES, STAGE, type BossId } from "@server/config/bosses";
import { SHOCK, SLAM_DEF, dashHasIceBlast, dashIceBlastRadius, getSlamHalfWidth } from "@server/config/skillDefs";
import { BASH, SERVO, SWORD, swordHasWave } from "@server/config/weaponSkills";
import { loadAtlas, type Atlas } from "../render/atlas";
import { Kind, type Fx } from "../render/fx";
import { LAYER } from "../render/glsl";
import { InkSprite } from "../render/sprite";
import type { Actor } from "./actors";
import type { World } from "./world";

/** Ground things sit this far below the server's position, as feet do. */
const FEET = 34;
/** Which drawings show a move, and which of them is the blow. */
const MOVES: Record<string, [anim: string, strike: number]> = {
  shock: ["shock", 4], bolter: ["shoot", 2], dash: ["dash", 1], pulse: ["pulse", 4], servo: ["servo", 3], sword: ["sword", 3], bash: ["bash", 2], slam: ["slam", 4], phase: ["phase", 8], enter: ["phase", 8],
};
/** `forms`: for each phase, what the names of its drawings begin with. */
export const BOSS_LOOK: Record<BossId, { stage: string; light: number; dark: number; rage: number; forms?: string[] }> = {
  magos: { stage: "mech", light: 0x6fe6ff, dark: 0x1c7fd0, rage: 0xff4a2a },
  overlord: { stage: "necron", light: 0x7dff6a, dark: 0x16a03c, rage: 0xb8ff3a },
  bloodsworn: { stage: "altar", light: 0xff5a2a, dark: 0x9c1414, rage: 0xff2a14, forms: ["", "blade_", "demon_"] },
};
/** Colour of every warning on the ground. */
const DANGER = 0xff3524;

interface Ring { off: InkSprite; on: InkSprite; dial: Fx; glow: number; status: string; x: number; y: number; boss: BossId; progress: number; radius: number; summon: boolean; next: number }
/** `off`: turned away from the boss's aim. `ahead`: its middle lies so far in front. */
interface Warn { fx: Fx; off: number; ahead: number }
interface Fight { actor: Actor; seq: number; phase: number; warns: Warn[]; enterLeft: number; enter: number; }

/** The stages bosses rise from, and what the bosses do there. The server decides; this only draws it. */
export class Bosses {
  readonly stages = new Map<string, Ring>();
  private fights = new Map<string, Fight>();
  private atlas!: Atlas;
  private time = 0;
  /** A boss starts to rise. */
  onRise: (enemy: any) => void = () => {};
  onPhase: () => void = () => {};

  constructor(private world: World, private group: THREE.Object3D) {}

  async preload(renderer: THREE.WebGLRenderer, samples: THREE.Object3D): Promise<void> {
    this.atlas = await loadAtlas("stages");
    renderer.initTexture(this.atlas.art.map);
    renderer.initTexture(this.atlas.art.data!);
    this.plate("mech", -9999, -9999).addTo(samples);
  }
  private plate(name: string, x: number, y: number, radius: number = STAGE.RADIUS): InkSprite {
    const { art } = this.atlas;
    const s = new InkSprite({ ...art, unit: (art.unit! * radius) / STAGE.RADIUS }, { line: 0 });
    s.show(this.atlas.frames[name][0]);
    s.u.uRimPower.value = 0;
    s.place(x, y + FEET);
    s.mesh.renderOrder = LAYER.decal - 50;
    return s;
  }

  clear(): void {
    for (const r of this.stages.values()) { r.off.dispose(); r.on.dispose(); }
    this.stages.clear();
    this.fights.clear();
  }

  syncStages(state: any): void {
    state.stages?.forEach((s: any, id: string) => {
      let r = this.stages.get(id);
      if (!r) {
        const look = BOSS_LOOK[s.boss as BossId] ?? BOSS_LOOK.magos;
        const off = this.plate(look.stage, s.x, s.y, s.radius);
        const on = this.plate(look.stage + "_on", s.x, s.y, s.radius);
        on.mesh.renderOrder++;
        for (const p of [off, on]) p.addTo(this.group);
        const dial = this.world.stage.fx.spawn(Kind.dial, { x: s.x, y: s.y + FEET, size: s.radius / 0.98, life: 1, loop: true, arc: 0, alpha: 0, light: look.light, layer: LAYER.decal - 48 });
        r = { off, on, dial, glow: 0, status: s.status, x: s.x, y: s.y, boss: s.boss, progress: 0, radius: s.radius, summon: !!s.summon, next: 0 };
        this.stages.set(id, r);
      }
      if (s.status === "calling" && r.status === "idle") this.called(r);
      r.status = s.status;
      r.progress = s.progress;
    });
  }

  /** Somebody used the altar: it drinks light from all around until he is there. */
  private called(r: Ring): void {
    const { stage, overlay } = this.world;
    const look = BOSS_LOOK[r.boss];
    stage.shake(0.6);
    stage.flash(r.x, r.y, r.radius * 2, look.light, 1.8, 0.5);
    for (let i = 0; i < 3; i++) stage.fx.spawn(Kind.ring, { x: r.x, y: r.y + FEET, size: r.radius * (1 - i * 0.25), life: 0.7, delay: i * 0.14, light: look.light, dark: look.dark, layer: LAYER.groundFx });
    overlay.word(r.x, r.y - 40, "HE HEARS YOU", "#e0261f", 78);
  }
  private drink(r: Ring, dt: number): void {
    if (r.status !== "calling" || (r.next -= dt) > 0) return;
    r.next = 0.16 - r.progress * 0.1;
    const { stage } = this.world;
    const look = BOSS_LOOK[r.boss];
    const t = Math.random() * 6.28;
    const far = r.radius * 1.25;
    stage.fx.spawn(Kind.streaks, { x: r.x + Math.cos(t) * far, y: r.y + FEET + Math.sin(t) * far, size: [50, 10], life: 0.5, angle: t + Math.PI, vx: -Math.cos(t) * far * 1.7, vy: -Math.sin(t) * far * 1.7, light: look.light, layer: LAYER.groundFx });
    if (Math.random() < 0.35) this.world.chunk(r.x + Math.cos(t) * far * 0.6, r.y + FEET + Math.sin(t) * far * 0.6, t, 0xffc04a, look.dark, 3);
    if (Math.random() < 0.3) stage.shake(0.12 + r.progress * 0.25);
  }

  /** Called for every boss on every frame, before its picture is updated. */
  sync(id: string, a: Actor, e: any): void {
    const b = e.boss;
    let f = this.fights.get(id);
    if (!f) {
      f = { actor: a, seq: -1, phase: b.phase, warns: [], enterLeft: 0, enter: 1 };
      this.fights.set(id, f);
      if (b.move === "enter") this.onRise(e);
      a.form = BOSS_LOOK[a.type as BossId].forms?.[b.phase - 1] ?? "";
      if (b.phase > 1) this.rage(a);
    }
    if (b.move && b.move !== "phase" && b.move !== "enter") a.face(b.angle);
    if (f.seq !== b.seq) { f.seq = b.seq; if (b.move) this.begin(f, e); }
    for (const w of f.warns) w.fx.angle = b.angle + w.off;
    if (f.phase !== b.phase) { f.phase = b.phase; a.form = BOSS_LOOK[a.type as BossId].forms?.[b.phase - 1] ?? ""; this.rage(a); }
  }

  private begin(f: Fight, e: any): void {
    const { boss: b } = e;
    const a = f.actor;
    const { stage } = this.world;
    const look = BOSS_LOOK[a.type as BossId];
    const [anim, strike] = MOVES[b.move] ?? MOVES.shock;
    const sec = b.windup / 1000;
    const m = BOSSES[a.type as BossId].phases[b.phase - 1]?.moves.find((x) => x.skill === b.move);
    if (b.move === "phase") return this.change(f, sec, b.phase);
    if (b.move === "enter") {
      a.perform(a.has("enter") ? "enter" : anim, strike, sec * 0.7);
      f.enter = f.enterLeft = sec;
      stage.shake(0.8);
      stage.fx.spawn(Kind.beam, { x: a.x, y: a.feetY - 230, size: [120, 260], life: sec + 0.5, light: look.light, layer: LAYER.actor + a.feetY - 1 });
      for (let i = 0; i < 4; i++) stage.fx.spawn(Kind.ring, { x: a.x, y: a.feetY, size: 90 + i * 45, life: 0.5, delay: i * 0.2, light: look.light, dark: look.dark, layer: LAYER.groundFx });
      this.world.after(sec * 0.7, () => this.roar(a, look.light, look.dark, 170));
      return;
    }
    a.perform(anim, strike, sec, m?.times ?? 1, (m?.every ?? 0) / 1000);
    stage.flash(a.x, a.y - 30, 170, look.light, 0.9, sec);
    // Everything shows where it will land before it does
    const level = e.level ? Math.min(10, BOSSES[a.type as BossId].phases[b.phase - 1].cards + Math.floor(e.level / BOSS.PER_LEVEL)) : 1;
    const warn = (kind: typeof Kind.warn | typeof Kind.lane, size: number | [number, number], more: { off?: number; ahead?: number; arc?: number; life?: number; delay?: number } = {}) => {
      const { off = 0, ahead = 0, arc = 0, life = sec, delay = 0 } = more;
      f.warns.push({ off, ahead, fx: stage.fx.spawn(kind, { x: a.tx, y: a.ty, size, life, delay, angle: b.angle + off, arc, light: DANGER, alpha: 0.85, layer: LAYER.groundFx - 10 }) });
    };
    const cone = (reach: number, arc: number, life = sec) => warn(Kind.warn, reach / 0.985, { arc, life });
    const lane = (reach: number, half: number, off = 0) => {
      warn(Kind.lane, [reach / 2, half], { off, ahead: reach / 2 });
      // A burst keeps its lanes lit until the last shot
      const burst = (((m?.times ?? 1) - 1) * (m?.every ?? 0)) / 1000;
      if (burst) warn(Kind.lane, [reach / 2, half], { off, ahead: reach / 2, life: burst, delay: sec });
    };
    // Several side by side part like the fingers of a hand
    const fan = (reach: number, half: number) => {
      const n = m?.bolts ?? 1;
      for (let i = 0; i < n; i++) lane(reach, half, n > 1 ? (m?.fan ?? 0) * (i / (n - 1) - 0.5) : 0);
    };
    f.warns = [];
    switch (b.move) {
      case "pulse": cone(b.reach, 3.2); break;
      case "shock": cone(b.reach, SHOCK.coneHalfAngle); break;
      // The beams follow whoever stays this close
      case "servo": cone(b.reach * 1.15, 3.2, sec + SERVO.ENEMY_GATHER_SECONDS); break;
      case "bolter": fan(b.reach, 13); break;
      case "slam": fan(b.reach + 20, getSlamHalfWidth(level)); break;
      case "sword":
        cone(b.reach, SWORD.halfAngle(level));
        if (swordHasWave(level)) lane(SWORD.waveRange(level), SWORD.waveHalf(level));
        break;
      case "bash":
        if (m?.run) lane(b.reach, 46);
        else cone(b.reach, BASH.halfAngle(level));
        break;
      case "dash":
        lane(b.reach, 22);
        if (dashHasIceBlast(level)) warn(Kind.warn, dashIceBlastRadius(level) / 0.985, { arc: 3.2, ahead: b.reach });
        break;
    }
    if (b.move === "pulse")
      for (let i = 0; i < 12; i++) {
        const t = (i / 12) * 6.28;
        stage.fx.spawn(Kind.streaks, { x: a.x + Math.cos(t) * b.reach, y: a.y + Math.sin(t) * b.reach, size: [34, 8], life: 0.4, delay: Math.random() * sec * 0.5, angle: t + Math.PI, vx: -Math.cos(t) * b.reach * 1.6, vy: -Math.sin(t) * b.reach * 1.6, light: look.light });
      }
  }

  /** The health of this phase is gone: it goes down, then rises in rage, maybe in another body. */
  private change(f: Fight, sec: number, phase: number): void {
    const a = f.actor;
    const { stage, overlay } = this.world;
    const look = BOSS_LOOK[a.type as BossId];
    for (const w of f.warns) w.fx.dead = true;
    f.warns = [];
    // The daemon has drawings of its own for tearing free; the blade is only drawn at the end
    const next = look.forms?.[phase];
    if (next && a.has(`${next}phase`)) a.form = next;
    a.perform("phase", 8, sec * 0.75);
    stage.impactFrame(a.x, a.y, true);
    stage.shake(0.7);
    overlay.word(a.x, a.y - 10, phase > 1 ? "BLOOD! BLOOD!" : "NOT YET!", "#e0261f", 84);
    for (let i = 0; i < 24; i++) {
      const t = Math.random() * 6.28;
      stage.fx.spawn(Kind.streaks, { x: a.x + Math.cos(t) * 190, y: a.y + Math.sin(t) * 190, size: [44, 9], life: 0.45, delay: 0.3 + Math.random() * sec * 0.4, angle: t + Math.PI, vx: -Math.cos(t) * 320, vy: -Math.sin(t) * 320, light: look.rage });
    }
    this.world.after(sec * 0.75, () => {
      this.roar(a, look.rage, 0x7a1410, 220);
      stage.splitPlates(1);
      this.onPhase();
    });
  }

  private roar(a: Actor, light: number, dark: number, size: number): void {
    if (a.hp <= 0) return;
    const { stage } = this.world;
    for (let i = 0; i < 2; i++) stage.fx.spawn(Kind.ring, { x: a.x, y: a.feetY - 10, size: size * (1 - i * 0.35), life: 0.6, delay: i * 0.18, alpha: 0.8, light, dark, layer: LAYER.groundFx });
    stage.fx.spawn(Kind.star, { x: a.x, y: a.y - 40, size: size * 0.8, life: 0.4, light: 0xffffff, dark: light, layer: LAYER.actor + a.feetY - 0.5 });
    stage.fx.spawn(Kind.crack, { x: a.x, y: a.feetY, size: [size * 0.7, size * 0.5], life: 8, arc: 3.1, layer: LAYER.decal });
    this.world.puffs(a.x, a.feetY, 12, 60);
    stage.flash(a.x, a.y, size * 2.4, light, 2, 0.6);
    stage.shake(1);
  }

  /** From the second phase on: an edge of light around it until it falls. */
  private rage(a: Actor): void {
    a.sprite.u.uHalo.value.set(BOSS_LOOK[a.type as BossId].rage);
    a.sprite.u.uHaloSize.value = 2.2;
  }

  /** The boss is dead. */
  fall(id: string, a: Actor): void {
    const f = this.fights.get(id);
    for (const w of f?.warns ?? []) w.fx.dead = true;
    this.fights.delete(id);
    const { stage, overlay } = this.world;
    const look = BOSS_LOOK[a.type as BossId];
    stage.impactFrame(a.x, a.y, true);
    this.world.chests.hold(a.tx, a.ty, 1.7);
    overlay.word(a.x, a.y - 10, "SLAIN!", "#e0261f", 110);
    a.sprite.u.uDissolve.value = 0;
    // It comes apart from inside before it goes
    for (let i = 0; i < 6; i++) this.world.after(0.25 + i * 0.22, () => {
      const [x, y] = [a.x + (Math.random() - 0.5) * 90, a.y + (Math.random() - 0.7) * 90];
      stage.fx.spawn(Kind.star, { x, y, size: 40 + Math.random() * 40, life: 0.3, light: 0xffffff, dark: look.light });
      stage.flash(x, y, 190, look.light, 1.4, 0.2);
      for (let k = 0; k < 5; k++) this.world.chunk(x, y, Math.random() * 6.28, a.figure.blood[0], a.figure.blood[1], 7);
      stage.shake(0.35);
    });
    this.world.after(1.7, () => {
      stage.fx.spawn(Kind.ring, { x: a.x, y: a.feetY, size: 230, life: 0.6, light: look.light, dark: look.dark, layer: LAYER.groundFx });
      this.world.puffs(a.x, a.feetY, 14, 70);
      stage.shake(0.9);
    });
  }

  update(dt: number): void {
    this.time += dt;
    for (const r of this.stages.values()) {
      const near = r.status === "fight" || r.status === "calling" ? 0.75 + 0.25 * Math.sin(this.time * 5) : r.progress > 0 ? 0.35 + 0.65 * r.progress : r.status === "idle" ? 0.22 + 0.16 * Math.sin(this.time * 1.8) : 0;
      r.glow += (near - r.glow) * Math.min(1, dt * 6);
      r.on.u.uAlpha.value = r.glow;
      this.drink(r, dt);
      r.off.visible = this.world.stage.isVisible(r.x, r.y, r.radius * 1.6);
      r.on.visible = r.off.mesh.visible && r.glow > 0.01;
      const u = r.dial.u;
      // The server speaks 20 times a second: run evenly in between
      u.uArc.value += (r.progress - u.uArc.value) * Math.min(1, dt * 14);
      u.uAlpha.value = Math.min(1, r.progress * 12);
    }
    for (const f of this.fights.values()) {
      f.warns = f.warns.filter((w) => !w.fx.dead);
      for (const { fx, ahead } of f.warns) {
        fx.x = f.actor.x + Math.cos(fx.angle) * ahead;
        fx.y = f.actor.y + Math.sin(fx.angle) * ahead;
        // Slow while it still aims, fast once the direction is fixed
        const fixed = fx.age > fx.o.life * BOSS.AIM_SHARE;
        fx.u.uAlpha.value = fixed ? 1 + 0.3 * Math.sign(Math.sin(fx.age * 19)) : 0.8 + 0.15 * Math.sin(fx.age * 8);
      }
      if (f.enterLeft > 0) {
        f.enterLeft = Math.max(0, f.enterLeft - dt);
        f.actor.sprite.u.uDissolve.value = Math.max(0, f.enterLeft / f.enter - 0.45) * 1.7;
      }
    }
  }

  lights(add: (x: number, y: number, radius: number, color: number, power: number) => void): void {
    for (const r of this.stages.values()) if (r.glow > 0.05) add(r.x, r.y + FEET, r.radius * 1.8, BOSS_LOOK[r.boss].light, r.glow * (r.summon ? 0.3 : 0.7));
    for (const f of this.fights.values()) add(f.actor.x, f.actor.y - 30, 190, f.phase > 1 ? BOSS_LOOK[f.actor.type as BossId].rage : BOSS_LOOK[f.actor.type as BossId].light, 0.5);
  }
}
