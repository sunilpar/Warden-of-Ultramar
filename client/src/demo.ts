import { circleOverlapsSolid, landing, moveCircleWithCollision, runStep, type Run } from "./maps/movement";
import type { SkillId } from "./config/skillDefs";
import { DESIRABLE } from "@server/config/desirable";
import { GOLD, goldGrowth } from "@server/config/gold";
import { BASH, bashCanCharge, inCone, SERVO, SWORD, swordHasWave } from "@server/config/weaponSkills";
import type { RoomLike } from "./net/session";
import { collisionWorld, MAPS, type MapBase } from "./render/map";
import type { LandJson } from "./render/land";

type DemoMap = "cinder" | "sump" | "breach" | "macragge";
export function demoMapId(): DemoMap {
  const id = new URLSearchParams(location.search).get("demo");
  return id === "sump" || id === "breach" || id === "macragge" ? id : "cinder";
}
/** Kills before an elite. The server works out its own number. */
const ELITE_AFTER = 24;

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
  private shots = new Map<string, { vx: number; vy: number; left: number; hit: Set<string>; /** A sword's arc goes through everyone. */ arc?: boolean }>();

  constructor(mapId: DemoMap) {
    this.map = MAPS[mapId].data;
    this.land = MAPS[mapId].land!;
    this.world = collisionWorld(this.map);
    const { x, y } = this.map.spawnPoint;
    const card = (skill: string, level: number, rarity: string, modIds: string[] = [], modValues: number[] = []) => ({ skill, level, rarity, modIds, modValues });
    const empty = () => card("", 1, "common");
    this.state = {
      mapId, eliteKills: 0, eliteKillsNeeded: ELITE_AFTER, runInProgress: true, spawnGraceUntil: 0, exitUnlocked: false, eliteAlive: false, elitesKilled: 0, elitesToLeave: 2, mapsCleared: 0, lobbyCode: "",
      activeMapStats: new Map(), enemies: new Map(), projectiles: new Map(), skillCasts: new Map(), slams: new Map(), shockCasts: new Map(), servos: new Map(), vortexes: new Map(), groundCards: new Map(), chests: new Map(), zonesDone: [],
      players: new Map([["demo", {
        x, y, tick: 0, displayName: "", maxHealth: 5000, currentHealth: 5000, shield: 1200, maxShield: 1200, shieldState: "full", moveSpeed: 165,
        attack: 220, critRate: 0.25, critDamage: 1.8, defence: 0.1, shockUntil: 0, invincibleUntil: 0, level: 12, currentXp: 340, xpToLevelUp: 900, skillPoints: 3,
        slotCooldownEndsAt: [0, 0, 0, 0, 0], gold: 240, hitSeq: 0, shieldCardLevel: 1, currentMapId: mapId,
        equippedSlots: [card("bolter", 7, "epic", ["inc_crit_rate"], [0.12]), card("shock", 6, "rare", ["inc_atk_damage"], [0.08]), card("dash", 3, "uncommon"), card("slam", 4, "legendary", ["inc_aoe", "inc_cooldown"], [0.1, 0.05]), card("vortex", 6, "exotic", ["wide_sweep"], [0])],
        inventorySlots: [card("claw", 6, "rare", ["inc_crit_damage"], [0.4]), card("pulse", 6, "epic"), card("heal", 5, "common"), card("sword", 6, "epic"), card("bash", 6, "legendary"), card("servo", 5, "exotic"), ...Array.from({ length: 14 }, empty)],
      }]]),
    };
    // ?demo&cards=sword,bash,servo puts these in the hand
    (new URLSearchParams(location.search).get("cards")?.split(",") ?? []).slice(0, 5).forEach((skill, i) => { this.me.equippedSlots[i] = card(skill, 7, "epic"); });
    this.putChest(260);
    if (new URLSearchParams(location.search).has("ally")) this.state.players.set("ally", {
      ...this.me, displayName: "Brother Cassian", x: x + 90, y: y + 40, currentHealth: 0, maxHealth: 2200, shield: 0, equippedSlots: [], inventorySlots: [], slotCooldownEndsAt: [], knocked: true, aegis: 0, aegisMax: 0, aegisEndsAt: 0, downUntil: Date.now() + 60000,
    });
    this.timer = setInterval(() => this.tick(1 / 60), 1000 / 60);
  }

  /** A chest this far from the player, and its guards. */
  private putChest(far: number): void {
    const p = this.me;
    for (let i = 0; i < 200; i++) {
      const a = i < 8 ? i * 0.8 : Math.random() * 6.28;
      const [x, y] = [p.x + Math.cos(a) * far, p.y + Math.sin(a) * far];
      if (x < 200 || y < 200 || x > this.map.widthPx - 200 || y > this.map.heightPx - 200 || circleOverlapsSolid(x, y, 90, this.world)) continue;
      this.state.chests.set(this.id("chest"), { x, y, opened: false, xp: 0, boss: new URLSearchParams(location.search).has("bosschest") });
      for (let k = 0; k < 5; k++) this.spawn("orck", false, { x: x + Math.cos(k * 1.26) * 90, y: y + Math.sin(k * 1.26) * 70 });
      return;
    }
  }
  private openChests(): void {
    const p = this.me;
    for (const c of [...this.state.chests.values()]) {
      if (c.opened || Math.hypot(p.x - c.x, p.y - c.y) > 44) continue;
      Object.assign(c, { opened: true, xp: 300 });
      p.currentXp = Math.min(p.xpToLevelUp - 1, p.currentXp + 300);
      [["bolter", 9, "legendary"], ["claw", 5, "rare"], ["slam", 6, "epic"]].forEach(([skill, level, rarity], i) => {
        const a = Math.PI * (0.94 - 0.44 * i);
        const at = moveCircleWithCollision(c.x, c.y, Math.cos(a) * 84, Math.sin(a) * 84, 12, this.world);
        this.drop(at.x, at.y, { skill, level, rarity, modIds: ["inc_atk_damage", "inc_crit_rate"], modValues: [0.14, 0.09] }, 1500);
      });
      setTimeout(() => this.putChest(520), 4000);
    }
  }

  /** `?demo&ally`: a teammate who keeps going down, to look at the revive. */
  private helpAlly(now: number): void {
    const a = this.state.players.get("ally");
    if (!a) return;
    if (!a.knocked) { if (now > a.fallsAt) Object.assign(a, { knocked: true, currentHealth: 0, downUntil: now + 60000 }); return; }
    if (!a.aegisEndsAt) return;
    if (Math.random() < 0.02 && [...this.state.enemies.values()].some((e: any) => Math.hypot(e.x - a.x, e.y - a.y) < 320)) {
      const dmg = 120 + Math.round(Math.random() * 200);
      Object.assign(a, { aegis: a.aegis - dmg, lastHitDamage: dmg, lastHitCrit: false, hitSeq: a.hitSeq + 1 });
    }
    if (a.aegis <= 0) Object.assign(a, { aegis: 0, aegisEndsAt: 0 });
    else if (now > a.aegisEndsAt) Object.assign(a, { knocked: false, aegis: 0, aegisEndsAt: 0, currentHealth: a.maxHealth / 2, fallsAt: now + 6000 });
  }

  private get me(): any { return this.state.players.get("demo"); }
  private charge: (Run & { level: number }) | null = null;
  private heard = new Map<string, (m: any) => void>();
  onMessage(type: string, run: (m: any) => void): void { this.heard.set(type, run); }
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
      const c = this.charge;
      if (c && m.run !== undefined) {
        if (!c.over) c.angle = m.run;
        Object.assign(p, runStep(p.x, p.y, c, BASH.CHARGE_SPEED / 60, 10, this.world, this.map.sightGrid));
      } else Object.assign(p, moveCircleWithCollision(p.x, p.y, dx * k, dy * k, 10, this.world));
      p.tick = m.tick;
      if (c && !c.over && (m.run === undefined || c.left <= 0)) { this.charge = null; p.charging = false; this.bash(p, c.angle, c.level, "player"); }
    } else if (type === 1) {
      this.lastInput = Date.now();
      this.cast(m.slot, m.angle, m.hold);
    } else if (type === 24) {
      const a = this.state.players.get("ally");
      if (a?.knocked && !a.aegisEndsAt) Object.assign(a, { aegis: 3300, aegisMax: 3300, aegisEndsAt: Date.now() + 5000 });
    } else if (type === 6 && p.skillPoints > 0) p.skillPoints--;
    else if (type === 7 && p.skillPoints > 0) { p.skillPoints--; p.equippedSlots[m.slot].level++; }
    else if (type === 11 || type === 17) {
      const g = this.state.groundCards.get(m.cardId);
      const [list, i] = type === 11 ? [p.equippedSlots, m.slot] : [p.inventorySlots, m.inv];
      const free = p.inventorySlots.findIndex((c: any) => !c.skill);
      if (g && (!list[i].skill || (m.stash && free >= 0))) {
        if (list[i].skill) p.inventorySlots[free] = list[i];
        list[i] = g.card;
        this.state.groundCards.delete(m.cardId);
      }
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

  private drop(x: number, y: number, card: any, lock = 500): void {
    this.state.groundCards.set(this.id("g"), { skill: card.skill, level: card.level, x, y, pickupLockUntil: Date.now() + lock, card });
  }

  private spawn(typeId: string, isElite: boolean, at?: { x: number; y: number }): void {
    const p = this.me;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 6.28;
      const d = 210 + Math.random() * 130;
      const [x, y] = at && i === 0 ? [at.x, at.y] : [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7];
      if (x < 60 || y < 60 || x > this.map.widthPx - 60 || y > this.map.heightPx - 60 || circleOverlapsSolid(x, y, 24, this.world)) continue;
      // Whoever the nearest zone raises, as on the server
      const near = [...this.land.zones].sort((c, b) => Math.hypot(c.x - x, c.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (near?.enemies && (this.land.invasion || this.land.eden || near.enemies.length === 1)) typeId = near.enemies[Math.floor(Math.random() * near.enemies.length)];
      const hp = isElite ? 6000 : 700;
      const id = this.id("e");
      this.state.enemies.set(id, {
        typeId, title: typeId[0].toUpperCase() + typeId.slice(1), description: "", x, y, level: isElite ? 15 : 8 + Math.floor(Math.random() * 5), maxHealth: hp, currentHealth: hp,
        shield: isElite ? 800 : 0, maxShield: isElite ? 800 : 0, isElite, facingRight: x < p.x, hitSeq: 0, attacking: false, shockUntil: 0, invincibleUntil: 0, servo: isElite && typeId === "necron",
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
    const gold = Math.round(GOLD.ENEMY * goldGrowth(e.level ?? 12) * (e.isElite ? GOLD.ELITE : 1));
    this.me.gold += gold;
    this.heard.get("gold")?.([[e.x, e.y, gold]]);
    if (e.isElite) {
      this.state.eliteKills = 0;
      if (++this.state.elitesKilled >= this.state.elitesToLeave) this.state.exitUnlocked = true;
    }
    else if (!this.state.eliteAlive) this.state.eliteKills = Math.min(ELITE_AFTER, this.state.eliteKills + 1);
    if (e.isElite || Math.random() < 0.35) {
      const skills = ["bolter", "claw", "slam", "pulse", "heal", "shield"];
      const any = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
      const card = (rarity: string) => { const skill = any(skills); return { skill, level: 1 + Math.floor(Math.random() * 7), rarity, modIds: [DESIRABLE[skill as SkillId][0]], modValues: [0.07] }; };
      const turn = Math.random() * 6.28;
      if (e.isElite) ["epic", "rare", "epic", "rare", "legendary"].forEach((rarity, i) => {
        const at = moveCircleWithCollision(e.x, e.y, Math.cos(turn + i * 1.257) * 84, Math.sin(turn + i * 1.257) * 84, 12, this.world);
        this.drop(at.x, at.y, card(rarity), 1500);
      });
      else this.drop(e.x, e.y + 14, card(any(["uncommon", "rare", "rare", "epic"])));
      if (this.state.groundCards.size > 9) this.state.groundCards.delete(this.state.groundCards.keys().next().value);
    }
  }
  private around(x: number, y: number, r: number, mult: number, test = (_: any) => true): void {
    for (const [id, e] of [...this.state.enemies]) if (Math.hypot(e.x - x, e.y - y) < r + 16 && test(e)) this.hurt(id, e, mult);
  }

  private strike(dmg: number): void {
    const p = this.me;
    const soak = Math.min(p.shield, dmg);
    p.shield -= soak;
    p.currentHealth = Math.max(600, p.currentHealth - (dmg - soak));
    Object.assign(p, { lastHitDamage: dmg, lastHitCrit: false, lastHitShielded: soak > 0, hitSeq: p.hitSeq + 1 });
  }
  private sword(by: any, angle: number, level: number, faction: string): void {
    const s = this.state;
    const cone = (t: any) => inCone(by.x, by.y, angle, SWORD.halfAngle(level), SWORD.range(level), t.x, t.y, 14);
    this.brief(s.skillCasts, { x: by.x, y: by.y, skillId: "sword", angle, level, faction, range: SWORD.range(level) }, 400);
    if (faction === "enemy") { if (cone(this.me)) this.strike(110); }
    else for (const [id, e] of [...s.enemies]) if (cone(e)) this.hurt(id, e, 1.4);
    if (!swordHasWave(level)) return;
    const id = this.id("wave");
    s.projectiles.set(id, { x: by.x + Math.cos(angle) * 40, y: by.y + Math.sin(angle) * 40, skillId: "sword", level, colorTier: "blue", faction });
    this.shots.set(id, { vx: Math.cos(angle) * SWORD.WAVE_SPEED, vy: Math.sin(angle) * SWORD.WAVE_SPEED, left: SWORD.waveRange(level) / SWORD.WAVE_SPEED, hit: new Set(), arc: true });
  }
  private bash(by: any, angle: number, level: number, faction: string): void {
    const s = this.state;
    const cone = (t: any) => inCone(by.x, by.y, angle, BASH.halfAngle(level), BASH.range(level), t.x, t.y, 14);
    this.brief(s.skillCasts, { x: by.x, y: by.y, skillId: "bash", angle, level, faction, range: BASH.range(level) }, 400);
    for (const [id, o] of this.shots) {
      const p = s.projectiles.get(id);
      if (p.faction !== faction && cone(p)) { Object.assign(o, { vx: -o.vx, vy: -o.vy, left: 0.7 }); p.faction = faction; }
    }
    if (faction === "enemy") { if (cone(this.me)) this.strike(160); return; }
    for (const [id, e] of [...s.enemies]) {
      if (!cone(e)) continue;
      const a = Math.atan2(e.y - by.y, e.x - by.x);
      if (!e.isElite) Object.assign(e, moveCircleWithCollision(e.x, e.y, Math.cos(a) * 70, Math.sin(a) * 70, 12, this.world));
      this.hurt(id, e, 2);
    }
  }
  /** Servo laser of the player (key "demo") or of an enemy. */
  private servo(key: string, level: number, faction: string, target: () => any, hit: () => void): void {
    const s = this.state;
    const at = target();
    if (!at || s.servos.has(key)) return;
    const enemy = faction === "enemy";
    const v = { faction, level, count: enemy ? SERVO.ENEMY_COUNT : SERVO.count(level), firing: false, volley: 0, blocked: false, tx: at.x, ty: at.y };
    s.servos.set(key, v);
    const begin = Date.now() + (enemy ? SERVO.ENEMY_GATHER_SECONDS : SERVO.GATHER_SECONDS) * 1000;
    const t = setInterval(() => {
      const to = target();
      if (!to || v.volley > SERVO.VOLLEYS || (enemy && !s.enemies.has(key))) { clearInterval(t); s.servos.delete(key); return; }
      [v.tx, v.ty] = [to.x, to.y];
      if (Date.now() < begin + v.volley * SERVO.VOLLEY_SECONDS * 1000) return;
      v.firing = true;
      if (++v.volley <= SERVO.VOLLEYS) hit();
    }, 16);
  }

  private early: ReturnType<typeof setTimeout>[] = [];
  private cast(slot: number, angle: number, hold = false): void {
    const p = this.me;
    const { skill, level } = p.equippedSlots[slot] ?? {};
    const now = Date.now();
    const wait = p.slotCooldownEndsAt[slot] - now;
    if (!skill || wait > 150) return;
    // A little early: it goes off when the slot is ready, as on the server
    if (wait > 0) { clearTimeout(this.early[slot]); this.early[slot] = setTimeout(() => this.cast(slot, angle, hold), wait + 1); return; }
    const cd: Record<string, number> = { bolter: 250, shock: 350, dash: 1800, slam: 1000, vortex: 4000, claw: 250, pulse: 2500, heal: 6000, sword: SWORD.cooldown * 1000, bash: BASH.cooldown * 1000, servo: SERVO.cooldown * 1000 };
    if (this.charge) return;
    const mark = skill === "servo" ? [...this.state.enemies].filter(([, e]: any) => Math.hypot(e.x - p.x, e.y - p.y) < SERVO.range(level)).sort(([, a]: any, [, b]: any) => Math.cos(Math.atan2(b.y - p.y, b.x - p.x) - angle) - Math.cos(Math.atan2(a.y - p.y, a.x - p.x) - angle))[0]?.[0] : "";
    if (skill === "servo" && !mark) return this.heard.get("noTarget")?.({ slot });
    p.slotCooldownEndsAt[slot] = now + (cd[skill] ?? 1000);
    const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
    const s = this.state;
    const cast = (extra: any) => this.brief(s.skillCasts, { x: p.x, y: p.y, skillId: skill, angle, level, tier: "big", faction: "player", range: 80, ...extra }, 400);
    if (skill === "bolter") {
      const id = this.id("p");
      s.projectiles.set(id, { x: p.x + cx * 34, y: p.y + cy * 34, skillId: skill, level, colorTier: level >= 7 ? "purple" : level >= 4 ? "blue" : "yellow", faction: "player" });
      this.shots.set(id, { vx: cx * 620, vy: cy * 620, left: 0.75, hit: new Set() });
    } else if (skill === "sword") this.sword(p, angle, level, "player");
    else if (skill === "bash") {
      if (hold && bashCanCharge(level)) { this.charge = { left: BASH.chargeRange(level), angle, level }; p.charging = true; }
      else this.bash(p, angle, level, "player");
    } else if (skill === "servo") this.servo("demo", level, "player", () => s.enemies.get(mark), () => this.hurt(mark!, s.enemies.get(mark), 0.8));
    else if (skill === "claw") {
      cast({ range: 86 });
      this.around(p.x, p.y, 86, 1.6, (e) => Math.cos(Math.atan2(e.y - p.y, e.x - p.x) - angle) > 0.6);
    } else if (skill === "pulse") {
      cast({ range: 110 });
      this.around(p.x, p.y, 110, 1.4);
    } else if (skill === "heal") {
      cast({ range: 0 });
      p.currentHealth = Math.min(p.maxHealth, p.currentHealth + 900);
    } else if (skill === "dash") {
      const range = Math.max(0, landing(p.x, p.y, angle, 130, 10, this.world, this.map.sightGrid!));
      const [x, y] = [p.x + cx * range, p.y + cy * range];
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
    this.openChests();
    this.helpAlly(now);
    this.land.zones.forEach((z, i) => { if (!s.zonesDone.includes(i) && Math.abs(z.x - p.x) < 640 && Math.abs(z.y - p.y) < 360) s.zonesDone.push(i); });
    if (s.enemies.size < 5) {
      const types = ["orck", "tyranid", "tau", "mechanicus", "caster", "tyranid"];
      for (let i = 0; i < 9; i++) this.spawn(types[i % 6], false);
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
      if (o.faction === "enemy") {
        const met = Math.hypot(p.x - o.x, p.y - o.y) < (b.arc ? 40 : 20) && !b.hit.has("demo");
        if (met) { b.hit.add("demo"); this.strike(70); }
        if ((met && !b.arc) || b.left <= 0 || circleOverlapsSolid(o.x, o.y, 3, this.world)) { this.shots.delete(id); s.projectiles.delete(id); }
        continue;
      }
      if (b.arc) for (const [eid, e] of [...s.enemies]) if (!b.hit.has(eid) && Math.hypot(e.x - o.x, e.y - o.y) < 46) { b.hit.add(eid); this.hurt(eid, e, 0.8); }
      const hit = !b.arc && [...s.enemies].find(([, e]: any) => Math.hypot(e.x - o.x, e.y - o.y) < (e.isElite ? 38 : 24)) as any;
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
          if (["chaos", "necron"].includes(e.typeId)) continue;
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
        // What the two invaders do is worth looking at, so they really do it
        const at = Math.atan2(p.y - e.y, p.x - e.x);
        if (e.typeId === "chaos") Math.random() < 0.65 ? this.sword(e, at, Math.random() < 0.4 ? 6 : 2, "enemy") : this.bash(e, at, 3, "enemy");
        else if (e.typeId === "necron") {
          const way = Math.random();
          if (e.servo && way < 0.35) this.servo(id, e.level, "enemy", () => p, () => this.strike(45));
          else if (way < 0.5) this.brief(s.skillCasts, { x: e.x, y: e.y, skillId: "pulse", angle: 0, level: 3, faction: "enemy", range: 105 }, 400);
          else {
            const shot = this.id("p");
            s.projectiles.set(shot, { x: e.x + Math.cos(at) * 34, y: e.y + Math.sin(at) * 34, skillId: "bolter", level: 1, colorTier: "yellow", faction: "enemy" });
            this.shots.set(shot, { vx: Math.cos(at) * 420, vy: Math.sin(at) * 420, left: 0.9, hit: new Set() });
          }
        }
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
