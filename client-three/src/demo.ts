import { circleOverlapsSolid, moveCircleWithCollision } from "@client/maps/movement";
import type { RoomLike } from "./net/session";
import { collisionWorld, MAPS, type MapBase } from "./render/map";
import type { LandJson } from "./render/land";

type DemoMap = "cinder" | "sump" | "breach";
export function demoMapId(): DemoMap {
  const id = new URLSearchParams(location.search).get("demo");
  return id === "sump" || id === "breach" ? id : "cinder";
}
/** Kills before an elite. The server works out its own number. */
const ELITE_AFTER = 12;

/**
 * `?demo`: a stand-in room that runs in the browser, for looking at the art
 * without a server. It only imitates the shape of the real state. Its damage
 * and enemy behaviour are made up and say nothing about game balance.
 */
export class DemoRoom implements RoomLike {
  sessionId = "demo";
  state: any;
  private readonly map: MapBase;
  private readonly land: LandJson;
  private readonly world: ReturnType<typeof collisionWorld>;
  private input: any = {};
  private n = 0;
  private lastInput = 0;
  private autoAt = 0;
  private autoSlot = 0;
  private timer: ReturnType<typeof setInterval>;
  private brains = new Map<string, { next: number; swing: number; side: number }>();
  private shots = new Map<string, { vx: number; vy: number; left: number; hit: Set<string> }>();

  constructor(mapId: DemoMap) {
    this.map = MAPS[mapId].data;
    this.land = MAPS[mapId].land!;
    this.world = collisionWorld(this.map);
    const { x, y } = this.map.spawnPoint;
    const card = (skill: string, level: number, rarity: string, modIds: string[] = [], modValues: number[] = []) => ({ skill, level, rarity, modIds, modValues });
    const empty = () => card("", 1, "common");
    this.state = {
      mapId, eliteKills: 0, eliteKillsNeeded: ELITE_AFTER, runInProgress: true, spawnGraceUntil: 0, exitUnlocked: false, eliteAlive: false, mapsCleared: 0, lobbyCode: "",
      activeMapStats: new Map(), enemies: new Map(), projectiles: new Map(), skillCasts: new Map(), slams: new Map(), shockCasts: new Map(), vortexes: new Map(), groundCards: new Map(),
      players: new Map([["demo", {
        x, y, tick: 0, displayName: "", maxHealth: 5000, currentHealth: 5000, shield: 1200, maxShield: 1200, shieldState: "full", moveSpeed: 170,
        attack: 220, critRate: 0.25, critDamage: 1.8, defence: 0.1, shockUntil: 0, invincibleUntil: 0, level: 12, currentXp: 340, xpToLevelUp: 900, skillPoints: 3,
        slotCooldownEndsAt: [0, 0, 0, 0, 0], slotHealKills: [0, 0, 0, 0, 0], hitSeq: 0, shieldCardLevel: 1, currentMapId: mapId,
        equippedSlots: [card("bolter", 7, "epic", ["inc_crit_rate"], [0.12]), card("shock", 6, "rare", ["inc_atk_damage"], [0.08]), card("dash", 3, "uncommon"), card("slam", 4, "legendary", ["inc_aoe", "inc_cooldown"], [0.1, 0.05]), card("vortex", 6, "exotic", ["wide_sweep"], [0])],
        inventorySlots: [card("claw", 6, "rare", ["inc_crit_damage"], [0.4]), card("pulse", 6, "epic"), card("heal", 5, "common"), ...Array.from({ length: 17 }, empty)],
      }]]),
    };
    this.timer = setInterval(() => this.tick(1 / 60), 1000 / 60);
  }

  private get me(): any { return this.state.players.get("demo"); }
  onMessage(): void {}
  onLeave(): void {}
  async leave(): Promise<void> { clearInterval(this.timer); }

  send(type: number, m: any): void {
    const p = this.me;
    if (type === 0) {
      if (m.left || m.right || m.up || m.down) this.lastInput = Date.now();
      this.input = m;
      const dx = +!!m.right - +!!m.left;
      const dy = +!!m.down - +!!m.up;
      const k = ((dx && dy ? Math.SQRT1_2 : 1) * p.moveSpeed) / 60;
      const r = moveCircleWithCollision(p.x, p.y, dx * k, dy * k, 10, this.world);
      Object.assign(p, r, { tick: m.tick });
    } else if (type === 1) {
      this.lastInput = Date.now();
      this.cast(m.slot, m.angle);
    } else if (type === 6 && p.skillPoints > 0) p.skillPoints--;
    else if (type === 7 && p.skillPoints > 0) { p.skillPoints--; p.equippedSlots[m.slot].level++; }
    else if (type === 11 || type === 17) {
      const g = this.state.groundCards.get(m.cardId);
      const [list, i] = type === 11 ? [p.equippedSlots, m.slot] : [p.inventorySlots, m.inv];
      if (g && !list[i].skill) { list[i] = g.card; this.state.groundCards.delete(m.cardId); }
    } else if (type === 13) p.equippedSlots.splice(m.to, 0, p.equippedSlots.splice(m.from, 1)[0]); // moves in, the others shift, as on the server
    else if (type === 14 || type === 19) this.swap(p.equippedSlots, m.slot, p.inventorySlots, m.inv);
    else if (type === 15) this.swap(p.inventorySlots, m.inv, p.equippedSlots, m.slot);
    else if (type === 18) this.swap(p.inventorySlots, m.from, p.inventorySlots, m.to);
    else if (type === 10 || type === 16) {
      const [list, i] = type === 10 ? [p.equippedSlots, m.slot] : [p.inventorySlots, m.inv];
      this.drop(p.x + 40, p.y + 20, list[i]);
      list[i] = { skill: "", level: 1, rarity: "common", modIds: [], modValues: [] };
    }
  }

  private swap(a: any[], i: number, b: any[], j: number): void { [a[i], b[j]] = [b[j], a[i]]; }
  private id(p: string): string { return p + ++this.n; }
  private brief(map: Map<string, any>, value: any, ms: number): void {
    const id = this.id("c");
    map.set(id, value);
    setTimeout(() => map.delete(id), ms);
  }

  private drop(x: number, y: number, card: any): void {
    this.state.groundCards.set(this.id("g"), { skill: card.skill, level: card.level, x, y, pickupLockUntil: Date.now() + 500, card });
  }

  private spawn(typeId: string, isElite: boolean): void {
    const p = this.me;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 6.28;
      const d = 210 + Math.random() * 130;
      const [x, y] = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7];
      if (x < 60 || y < 60 || x > this.map.widthPx - 60 || y > this.map.heightPx - 60 || circleOverlapsSolid(x, y, 24, this.world)) continue;
      // Whoever the nearest zone raises, as on the server
      const near = [...this.land.zones].sort((c, b) => Math.hypot(c.x - x, c.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (near?.enemies && (this.land.invasion || near.enemies.length === 1)) typeId = near.enemies[Math.floor(Math.random() * near.enemies.length)];
      const hp = isElite ? 6000 : 700;
      const id = this.id("e");
      this.state.enemies.set(id, {
        typeId, title: typeId[0].toUpperCase() + typeId.slice(1), description: "", x, y, level: isElite ? 15 : 8 + Math.floor(Math.random() * 5), maxHealth: hp, currentHealth: hp,
        shield: isElite ? 800 : 0, maxShield: isElite ? 800 : 0, isElite, facingRight: x < p.x, hitSeq: 0, attacking: false, shockUntil: 0, invincibleUntil: 0,
      });
      this.brains.set(id, { next: Date.now() + 1200 + Math.random() * 1500, swing: 0, side: Math.random() < 0.5 ? 1 : -1 });
      return;
    }
  }

  private hurt(id: string, e: any, mult: number): void {
    const crit = Math.random() < 0.25;
    const dmg = Math.round(220 * mult * (0.85 + Math.random() * 0.3) * (crit ? 1.8 : 1));
    const soak = Math.min(e.shield, dmg);
    e.shield -= soak;
    e.currentHealth -= dmg - soak;
    Object.assign(e, { lastHitDamage: dmg, lastHitCrit: crit, lastHitShielded: soak > 0, hitSeq: e.hitSeq + 1 });
    if (e.currentHealth > 0) return;
    this.state.enemies.delete(id);
    this.brains.delete(id);
    if (e.isElite) this.state.eliteKills = 0;
    else if (!this.state.eliteAlive) this.state.eliteKills = Math.min(ELITE_AFTER, this.state.eliteKills + 1);
    if (e.isElite || Math.random() < 0.35) {
      const skills = ["bolter", "claw", "slam", "pulse", "heal", "shield"];
      const rarities = e.isElite ? ["legendary", "exotic"] : ["common", "uncommon", "rare", "epic"];
      const any = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
      this.drop(e.x, e.y + 14, { skill: any(skills), level: 1 + Math.floor(Math.random() * 7), rarity: any(rarities), modIds: ["inc_atk_damage"], modValues: [0.07] });
      if (this.state.groundCards.size > 4) this.state.groundCards.delete(this.state.groundCards.keys().next().value);
    }
  }
  private around(x: number, y: number, r: number, mult: number, test = (_: any) => true): void {
    for (const [id, e] of [...this.state.enemies]) if (Math.hypot(e.x - x, e.y - y) < r + 16 && test(e)) this.hurt(id, e, mult);
  }

  private cast(slot: number, angle: number): void {
    const p = this.me;
    const { skill, level } = p.equippedSlots[slot] ?? {};
    const now = Date.now();
    if (!skill || p.slotCooldownEndsAt[slot] > now) return;
    const cd: Record<string, number> = { bolter: 230, shock: 900, dash: 1600, slam: 2600, vortex: 6000, claw: 450, pulse: 3000, heal: 4000 };
    p.slotCooldownEndsAt[slot] = now + (cd[skill] ?? 1000);
    const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
    const s = this.state;
    const cast = (extra: any) => this.brief(s.skillCasts, { x: p.x, y: p.y, skillId: skill, angle, level, tier: "big", faction: "player", range: 80, ...extra }, 400);
    if (skill === "bolter") {
      const id = this.id("p");
      s.projectiles.set(id, { x: p.x + cx * 34, y: p.y + cy * 34, skillId: skill, level, colorTier: level >= 7 ? "purple" : level >= 4 ? "blue" : "yellow", faction: "player" });
      this.shots.set(id, { vx: cx * 620, vy: cy * 620, left: 0.75, hit: new Set() });
    } else if (skill === "claw") {
      cast({ range: 86 });
      this.around(p.x, p.y, 86, 1.6, (e) => Math.cos(Math.atan2(e.y - p.y, e.x - p.x) - angle) > 0.6);
    } else if (skill === "pulse") {
      cast({ range: 110 });
      this.around(p.x, p.y, 110, 1.4);
    } else if (skill === "heal") {
      cast({ range: 0 });
      p.currentHealth = Math.min(p.maxHealth, p.currentHealth + 900);
    } else if (skill === "dash") {
      let [x, y] = [p.x, p.y];
      for (let i = 0; i < 28; i++) ({ x, y } = moveCircleWithCollision(x, y, cx * 5, cy * 5, 10, this.world));
      const range = Math.hypot(x - p.x, y - p.y);
      Object.assign(p, { x, y });
      cast({ x, y, range });
      cast({ x, y, skillId: "dash_ice", range: 60 });
      this.around(x, y, 60, 0.8);
    } else if (skill === "shock") {
      const found = [...s.enemies].filter(([, e]: any) => Math.hypot(e.x - p.x, e.y - p.y) < 230 && Math.cos(Math.atan2(e.y - p.y, e.x - p.x) - angle) > 0.75).slice(0, 4);
      let from = p;
      const seg = found.map(([, e]: any, i) => { const t = [from.x, from.y, e.x, e.y, i * 60].map(Math.round).join(","); from = e; return t; });
      this.brief(s.shockCasts, { x: p.x, y: p.y, level, faction: "player", aimAngle: angle, segments: seg.join(";") }, 600);
      found.forEach(([id, e]: any, i) => setTimeout(() => { if (s.enemies.has(id)) { e.shockUntil = Date.now() + 1200; this.hurt(id, e, 1.2); } }, i * 60));
    } else if (skill === "slam") {
      const o = { x: p.x + cx * 40, y: p.y + cy * 40, level, faction: "player", angle, remainingRange: 220 };
      const id = this.id("s");
      const hit = new Set<string>();
      s.slams.set(id, o);
      const t = setInterval(() => {
        o.x += cx * 7; o.y += cy * 7; o.remainingRange -= 7;
        for (const [eid, e] of [...s.enemies]) if (!hit.has(eid) && Math.hypot(e.x - o.x, e.y - o.y) < 48) { hit.add(eid); this.hurt(eid, e, 2.6); }
        if (o.remainingRange <= 0) { clearInterval(t); s.slams.delete(id); }
      }, 16);
    } else if (skill === "vortex") {
      const id = this.id("v");
      const v = { x: p.x + cx * 130, y: p.y + cy * 130, level, phase: "pull", radius: 130, explosionRadius: 150, colorTier: "purple" };
      s.vortexes.set(id, v);
      const pull = setInterval(() => { for (const e of s.enemies.values()) { const d = Math.hypot(v.x - e.x, v.y - e.y); if (d < 150 && d > 14) { e.x += ((v.x - e.x) / d) * 2.4; e.y += ((v.y - e.y) / d) * 2.4; } } }, 16);
      setTimeout(() => { clearInterval(pull); v.phase = "explode"; this.around(v.x, v.y, 150, 4); setTimeout(() => s.vortexes.delete(id), 300); }, 2200);
    }
  }

  private tick(dt: number): void {
    const p = this.me;
    const now = Date.now();
    const s = this.state;
    if (s.enemies.size < 4) {
      const types = ["orck", "tyranid", "tau", "mechanicus", "caster", "tyranid"];
      for (let i = 0; i < 6; i++) this.spawn(types[i], false);
    }
    if (s.eliteKills >= ELITE_AFTER && ![...s.enemies.values()].some((e: any) => e.isElite)) this.spawn("orck", true);
    s.eliteAlive = [...s.enemies.values()].some((e: any) => e.isElite);
    p.currentHealth = Math.min(p.maxHealth, p.currentHealth + 90 * dt);
    p.shield = Math.min(p.maxShield, p.shield + 40 * dt);

    for (const [id, b] of this.shots) {
      const o = s.projectiles.get(id);
      b.left -= dt;
      o.x += b.vx * dt;
      o.y += b.vy * dt;
      const hit = [...s.enemies].find(([, e]: any) => Math.hypot(e.x - o.x, e.y - o.y) < (e.isElite ? 38 : 24)) as any;
      if (hit) this.hurt(hit[0], hit[1], 1);
      if (hit || b.left <= 0 || circleOverlapsSolid(o.x, o.y, 3, this.world)) { this.shots.delete(id); s.projectiles.delete(id); }
    }
    for (const [id, e] of s.enemies) {
      const b = this.brains.get(id)!;
      const d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
      const melee = ["tyranid", "orck", "chaos"].includes(e.typeId);
      e.facingRight = p.x > e.x;
      if (e.attacking) {
        if (now > b.swing) {
          e.attacking = false;
          if (d < (melee ? 90 : 340)) {
            const dmg = 60 + Math.round(Math.random() * 90);
            const soak = Math.min(p.shield, dmg);
            p.shield -= soak;
            p.currentHealth = Math.max(600, p.currentHealth - (dmg - soak));
            Object.assign(p, { lastHitDamage: dmg, lastHitCrit: false, lastHitShielded: soak > 0, hitSeq: p.hitSeq + 1 });
          }
        }
        continue;
      }
      if (now < e.shockUntil) continue;
      if (now > b.next && d < (melee ? 74 : 280)) {
        e.attacking = true;
        b.swing = now + 420;
        b.next = now + 1900 + Math.random() * 1600;
        continue;
      }
      const want = melee ? 52 : 180;
      const v = (d > want + 14 ? 1 : d < want - 14 ? -0.7 : 0) * 62 * dt;
      const [ux, uy] = [(p.x - e.x) / d, (p.y - e.y) / d];
      const r = moveCircleWithCollision(e.x, e.y, ux * v - uy * b.side * 0.4, uy * v + ux * b.side * 0.4, 12, this.world);
      e.x = r.x;
      e.y = r.y;
      for (const o of s.enemies.values()) {
        const q = Math.hypot(o.x - e.x, o.y - e.y);
        if (o !== e && q < 44 && q > 0) { e.x += ((e.x - o.x) / q) * 0.6; e.y += ((e.y - o.y) / q) * 0.6; }
      }
    }
    // Plays by itself until someone takes the controls
    if (now - this.lastInput > 3500 && now > this.autoAt) {
      let near: any = null;
      for (const e of s.enemies.values()) if (!near || Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(near.x - p.x, near.y - p.y)) near = e;
      const keep = this.lastInput;
      if (near) {
        const slot = [0, 0, 1, 0, 3, 0, 0, 4, 0, 1, 0][this.autoSlot++ % 11];
        this.cast(slot, Math.atan2(near.y - p.y, near.x - p.x));
      }
      this.lastInput = keep;
      this.autoAt = now + 420;
    }
  }
}
