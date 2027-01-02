import frame from "../assets/HUDBL2.png";
import { BOSSES, STAGE, type BossId } from "@server/config/bosses";
import { serverNow } from "../net/clock";
import { MAPS, type MapId } from "../render/map";
import { cardKey, deal, keyCap, rarityColor, type Where } from "./cards";
import { h, Once } from "./dom";
import { icon } from "./icons";
import { Minimap } from "./minimap";

export const SLOT_KEYS = ["LMB", "RMB", "SPACE", "1", "2"];
export const SLOT_PADS = ["RB", "RT", "B", "X", "Y"];
/** A cast this much too early is fine: the server lets it go the moment the slot is ready, ms. */
export const EARLY = 120;
/** Shown length of a cooldown sweep before the first real cast is seen, ms. */
const GUESS: Record<string, number> = { bolter: 250, claw: 250, shock: 350, slam: 1000, pulse: 2500, dash: 2500, vortex: 4000, heal: 10000, sword: 600, bash: 3000, servo: 10000 };

export function slotReady(me: any, i: number, now = serverNow()): boolean {
  const c = me?.equippedSlots?.[i];
  return !!c?.skill && c.skill !== "shield" && (me.slotCooldownEndsAt?.[i] ?? 0) <= now;
}

export class Hud {
  private once = new Once();
  private hp = h("i", "fill hp");
  private hpLag = h("i", "fill lag");
  private sh = h("i", "fill shield");
  private hpText = h("b", "gauge-text hp-text");
  private shText = h("b", "gauge-text shield-text");
  private xp = h("i");
  private lvl = h("b", "level");
  private points = h("span", "points");
  private purse = h("b");
  private purseBox = h("div", "purse", icon("coin"), this.purse);
  private gold = { had: 0, shown: 0 };
  private slots: { el: HTMLElement; cover: HTMLElement; until: number; total: number; ready: boolean }[] = [];
  private info = h("div", "info");
  private hunt = h("div", "hunt");
  private party = h("div", "party");
  private toasts = h("div", "toasts");
  private title = h("div", "title-card");
  private elite = h("div", "elite-card");
  private note = h("div", "elite-note");
  private boss = h("div", "boss-bar");
  private bossHp = h("i", "fill-hp");
  private bossLag = h("i", "fill-lag");
  private bossShield = h("i");
  private root: HTMLElement;
  readonly minimap: Minimap;

  constructor(parent: HTMLElement, onSlot: (i: number, e: PointerEvent) => void, onLeave: () => void) {
    const img = h("img", "hud-frame");
    img.src = frame;
    img.alt = "";
    img.draggable = false;
    const slots = SLOT_KEYS.map((key, i) => {
      const el = h("div", "slot");
      el.dataset.slot = String(i);
      el.style.left = `${((440 + i * 153) / 1364) * 100}%`;
      el.onpointerdown = (e) => { if (e.button === 0) onSlot(i, e); };
      const cover = h("div", "cover");
      this.slots.push({ el, cover, until: 0, total: 1, ready: true });
      const wrap = h("div", "slot-wrap", el, keyCap(key, SLOT_PADS[i]));
      wrap.style.setProperty("--place", String(i));
      return wrap;
    });
    slots.forEach((s, i) => ((s.lastChild as HTMLElement).style.left = `${((440 + i * 153 + 64) / 1364) * 100}%`));
    this.root = h("div", "hud",
      h("div", "gauge g-hp", this.hpLag, this.hp), h("div", "gauge g-shield", this.sh),
      ...slots, img, this.hpText, this.shText,
      h("div", "xp", this.xp), this.lvl, this.points, this.purseBox);
    this.minimap = new Minimap(parent);
    const leave = h("button", "corner to-lobby", icon("leave"));
    leave.type = "button";
    leave.title = leave.ariaLabel = "Back to the lobby";
    // Not onclick: that never comes while another finger is down
    leave.onpointerdown = (e) => { e.stopPropagation(); if (e.button === 0) onLeave(); };
    parent.append(leave, this.root, this.info, this.hunt, this.party, this.toasts, this.title, this.elite, this.note, this.boss);
  }

  update(me: any, state: any, players: Iterable<{ id: string; p: any }>, localId: string, mapId: string, /** Gold still flying over. */ due = 0): void {
    const playing = !!me && mapId !== "lobby";
    this.once.run("on", playing, () => { this.root.classList.toggle("on", playing); this.minimap.el.classList.toggle("on", playing); });
    if (playing) this.stats(me);
    if (playing) this.count(me.gold ?? 0, due);
    const lines: [string, string][] = [];
    if (playing) {
      lines.push(["map", MAPS[mapId as MapId].name], ["", `Cleared ${state.mapsCleared ?? 0}`]);
      state.activeMapStats?.forEach((s: any) => lines.push(["mod", `${s.goodName} / ${s.badName} (${s.durationMaps})`]));
    }
    this.once.run("info", lines.join("|"), () => this.info.replaceChildren(...lines.map(([c, t]) => h("div", c, t))));

    // What to do next: thin them out, kill elites or the boss, get to the ship
    const done = Math.min(state.elitesToLeave ?? 0, state.elitesKilled ?? 0);
    const way = state.elitesToLeave ? `Way out: elites ${done}/${state.elitesToLeave}${[...(state.stages?.values?.() ?? [])].some((s: any) => s.status !== "done") ? ", or kill a boss" : ""}` : "";
    const need = state.eliteKillsNeeded ?? 0;
    const kills = Math.min(need, state.eliteKills ?? 0);
    const bosses = [...(state.enemies?.values?.() ?? [])].filter((e: any) => e.boss);
    // The closest one, should two of them be up
    const away = (e: any) => Math.hypot(e.x - me.x, e.y - me.y);
    this.fight(playing ? bosses.sort((a: any, b: any) => away(a) - away(b)) : []);
    const stages = [...(state.stages?.values?.() ?? [])];
    const waking = stages.some((s: any) => s.status === "idle" && s.progress > 0);
    const asleep = stages.filter((s: any) => s.status === "idle" && !s.extra).length;
    const extra = stages.filter((s: any) => s.status === "idle" && s.extra).length;
    const altar = stages.some((s: any) => s.status === "idle" && s.summon && !s.extra);
    const more = extra ? [h("small", "", extra === 1 ? "One more boss: see the map" : `${extra} more bosses: see the map`)] : [];
    const called = stages.find((s: any) => s.status === "calling");
    const soon = called ? Math.max(1, Math.ceil((1 - called.progress) * STAGE.SECONDS)) : 0;
    const goal = !playing || bosses.length ? "" : called ? "waking" : state.exitUnlocked ? "exit" : waking ? "waking" : state.eliteAlive ? "elite" : need ? "kills" : "";
    this.once.run("hunt", `${goal}|${way}|${kills}|${need}|${asleep}|${extra}|${altar}|${soon}`, () => {
      this.hunt.className = `hunt ${goal}`;
      if (!goal) return this.hunt.replaceChildren();
      const fill = h("i");
      fill.style.width = `${(kills / Math.max(1, need)) * 100}%`;
      const left = need - kills;
      this.hunt.replaceChildren(
        h("div", "hunt-icon", icon(goal === "exit" ? "ship" : goal === "waking" ? "boss" : "skull")),
        goal === "kills"
          ? h("div", "", h("b", "", String(left)), h("span", "", left === 1 ? "kill until the next elite" : "kills until the next elite"), h("div", "hunt-bar", fill), h("em", "", way), ...(asleep ? [h("small", "", altar ? "World boss: summon it at the altar" : "Boss: stand on its circle")] : []), ...more)
          : h("div", "", ...({
            elite: [h("b", "", "Kill the elite"), h("span", "", "It carries good cards"), h("em", "", way)],
            waking: soon ? [h("b", "", `He comes in ${soon}`), h("span", "", "Get off the altar and make ready")] : [h("b", "", "Something stirs below"), h("span", "", "Stay on the circle to wake the boss")],
            exit: [h("b", "", "Get to the ship"), h("span", "", "The way out is open"), ...(asleep ? [h("small", "", altar ? "The world boss still sleeps under his altar" : "The boss still waits on its circle")] : []), ...more],
          }[goal] ?? [])));
      if (goal === "kills" && kills) this.hunt.classList.add("tick");
    });

    const others = [...players].filter((o) => o.id !== localId);
    this.once.run("party", others.map((o) => `${o.id}${o.p.displayName}${Math.round((o.p.currentHealth / o.p.maxHealth) * 50)}${o.p.level}${o.p.knocked}`).join(), () =>
      this.party.replaceChildren(...others.map((o) => {
        const bar = h("i");
        bar.style.width = `${Math.max(0, Math.min(100, (o.p.currentHealth / o.p.maxHealth) * 100))}%`;
        return h("div", o.p.knocked ? "fallen" : "", h("b", "", `${o.p.displayName || "Marine"} · ${o.p.knocked ? "down" : o.p.level}`), h("span", "", bar));
      })));
  }

  /** The bar of the boss, with a mark where each later phase begins. */
  private fight(bosses: any[]): void {
    const e = bosses[0];
    this.once.run("boss", e ? `${e.title}|${e.level}|${e.boss.phase}` : "", () => {
      this.boss.classList.toggle("on", !!e);
      if (!e) return;
      this.boss.classList.toggle("rage", e.boss.phase > 1);
      const phases = BOSSES[e.typeId as BossId]?.phases.length ?? 2;
      if (!this.bossHp.isConnected) this.boss.replaceChildren(h("div", "boss-name"), h("div", "boss-life", this.bossLag, this.bossHp), h("div", "boss-shield", this.bossShield));
      this.boss.querySelectorAll(".boss-half").forEach((m) => m.remove());
      for (let i = phases - e.boss.phase; i > 0; i--) {
        const mark = h("span", "boss-half");
        mark.style.left = `${(i / phases) * 100}%`;
        this.boss.querySelector(".boss-life")!.append(mark);
      }
      this.boss.querySelector(".boss-name")!.replaceChildren(icon("boss"), h("b", "", e.title), h("span", "", `Level ${e.level} · Phase ${e.boss.phase} of ${phases}`));
    });
    if (!e) return;
    const pct = (a: number, b: number) => `${Math.round(Math.max(0, Math.min(1, b > 0 ? a / b : 0)) * 500) / 5}%`;
    this.once.run("bossHp", pct(e.currentHealth, e.maxHealth), () => (this.bossHp.style.width = this.bossLag.style.width = pct(e.currentHealth, e.maxHealth)));
    this.once.run("bossShield", pct(e.shield, e.maxShield), () => (this.bossShield.style.width = pct(e.shield, e.maxShield)));
    this.once.run("bossSafe", e.invincibleUntil > serverNow(), () => this.boss.classList.toggle("safe", e.invincibleUntil > serverNow()));
  }

  /** The purse counts a coin when it arrives, not when it falls. Spending shows at once. */
  private count(has: number, due: number): void {
    const g = this.gold;
    g.shown = has < g.had ? has - due : Math.max(g.shown, has - due);
    g.had = has;
    this.once.run("gold", g.shown, () => (this.purse.textContent = Math.max(0, g.shown).toLocaleString("en-US")));
  }
  private bumped = 0;
  /** Coins came in. */
  goldFlare(): void {
    const now = performance.now();
    if (now - this.bumped < 110) return;
    this.bumped = now;
    this.purseBox.animate([{ transform: "scale(1.16)", filter: "brightness(1.5)" }, { transform: "none", filter: "none" }], 180);
  }

  private stats(me: any): void {
    const pct = (a: number, b: number) => `${Math.max(0, Math.min(1, b > 0 ? a / b : 0)) * 100}%`;
    this.once.run("hp", `${me.currentHealth}/${me.maxHealth}`, () => {
      this.hp.style.height = this.hpLag.style.height = pct(me.currentHealth, me.maxHealth);
      this.hpText.textContent = String(Math.max(0, Math.round(me.currentHealth)));
    });
    this.once.run("sh", `${me.shield}/${me.maxShield}`, () => {
      this.sh.style.height = pct(me.shield, me.maxShield);
      this.shText.textContent = String(Math.max(0, Math.round(me.shield)));
    });
    this.once.run("xp", `${me.currentXp}/${me.xpToLevelUp}`, () => (this.xp.style.width = pct(me.currentXp, me.xpToLevelUp)));
    this.once.run("lvl", me.level, () => (this.lvl.textContent = String(me.level)));
    this.once.run("pts", me.skillPoints, () => this.points.replaceChildren(...(me.skillPoints > 0 ? [`${me.skillPoints} point${me.skillPoints > 1 ? "s" : ""} to spend`, keyCap("C", "View")] : [])));
    const now = serverNow();
    this.slots.forEach((s, i) => {
      const c = me.equippedSlots?.[i];
      this.once.run("slot" + i, cardKey(c), () => { this.settle(); deal(s.el, c, s.cover); s.el.style.setProperty("--rarity", rarityColor(c)); });
      if (!c?.skill) return;
      const end = me.slotCooldownEndsAt?.[i] ?? 0;
      if (end !== s.until) {
        s.until = end;
        s.total = end > now ? Math.max(end - now, 60) : GUESS[c.skill] ?? 1000;
      }
      const left = Math.max(0, end - now) / s.total;
      this.once.run("cd" + i, Math.ceil(left * 40), () => {
        s.cover.style.height = `${Math.min(1, left) * 100}%`;
        s.cover.style.setProperty("--left", String(Math.min(1, left)));
        // Seconds to go, for the long ones
        s.cover.dataset.sec = left > 0 && s.total > 1500 ? String(Math.ceil((left * s.total) / 1000)) : "";
        s.el.classList.toggle("wait", left > 0);
      });
      if (left === 0 && !s.ready && s.total > 900) {
        s.el.classList.remove("pop");
        void s.el.offsetWidth;
        s.el.classList.add("pop");
      }
      s.ready = left === 0;
    });
  }

  private settling = 0;
  /**
   * A card is held over a slot. Within the row the others slide aside, exactly as
   * the server will move them; from elsewhere the card in that slot lifts out.
   */
  preview(from: Where | null, to: Where | null, room = true): void {
    clearTimeout(this.settling);
    if (!from) { this.settling = window.setTimeout(() => this.settle(), 350); return; } // until the server answers
    const src = from.kind === "slot" ? from.index : -1;
    const dst = to?.kind === "slot" ? to.index : -1;
    const at = this.slots.map(({ el }) => el.getBoundingClientRect());
    this.slots.forEach(({ el }, i) => {
      const between = src >= 0 && dst >= 0 && i !== src && i >= Math.min(src, dst) && i <= Math.max(src, dst);
      // Row or arc: it goes to where its neighbour is now
      const next = between ? at[i + Math.sign(src - dst)] : at[i];
      el.style.setProperty("--sx", `${next.left - at[i].left}px`);
      el.style.setProperty("--sy", `${next.top - at[i].top}px`);
      el.classList.toggle("held", i === src);
      el.classList.toggle("out", src < 0 && i === dst);
      el.dataset.goes = from.kind === "ground" && !room ? "Drops" : "To bag";
    });
  }
  private settle(): void {
    clearTimeout(this.settling);
    for (const { el } of this.slots) {
      el.classList.remove("held", "out");
      el.style.setProperty("--sx", "0px");
      el.style.setProperty("--sy", "0px");
    }
  }

  deny(i: number): void { this.nudge(i, "deny"); }
  /** A card was used: it jumps. */
  fired(i: number): void { this.nudge(i, "fire"); }
  private nudge(i: number, how: "deny" | "fire"): void {
    const el = this.slots[i].el;
    el.classList.remove("deny", "fire", "pop");
    void el.offsetWidth;
    el.classList.add(how);
  }
  /** The card a finger holds or aims, or -1. */
  raise(slot: number): void { this.once.run("raise", slot, () => this.slots.forEach((s, i) => s.el.classList.toggle("up", i === slot))); }

  /** XP came in from a chest: the bar flares up. */
  xpFlare(): void {
    const bar = this.xp.parentElement!;
    bar.classList.remove("flare");
    void bar.offsetWidth;
    bar.classList.add("flare");
  }

  toast(text: string, tone: "" | "good" | "bad" = ""): void {
    const t = h("div", tone, text);
    this.toasts.append(t);
    if (this.toasts.children.length > 4) this.toasts.firstChild?.remove();
    setTimeout(() => t.remove(), 2600);
  }

  /** Chapter card when a map starts. */
  chapter(small: string, big: string): void {
    this.title.replaceChildren(h("small", "", small), h("b", "", big));
    this.replay(this.title);
  }

  /** An elite came: a small strip at the side. They come often. */
  announce(face: HTMLElement, e: any): void {
    face.className = "portrait";
    this.note.replaceChildren(face, h("div", "", h("small", "", `Elite · Level ${e.level}`), h("b", "", e.title || e.typeId)));
    this.replay(this.note);
  }

  /** The big name card, across the screen: a boss. */
  introduce(face: HTMLElement, e: any, line = ""): void {
    face.className = "portrait";
    this.elite.replaceChildren(h("div", "band"), face, h("div", "words", h("small", "", `Boss · Level ${e.level}`), h("b", "", e.title || e.typeId), h("em", "", line)));
    this.replay(this.elite);
  }

  /** Show the banners once behind the loading screen, so their first real entrance is smooth. */
  async rehearse(face: HTMLElement): Promise<void> {
    this.introduce(face, { level: 1, title: "Orck" }, "Rehearsal");
    this.announce(h("div"), { level: 1, title: "Orck" });
    this.chapter("Run", "Cinder Reach");
    await new Promise((r) => setTimeout(r, 120));
    this.elite.classList.remove("play");
    this.note.classList.remove("play");
    this.title.classList.remove("play");
  }

  private replay(el: HTMLElement): void {
    el.classList.remove("play");
    void el.offsetWidth;
    el.classList.add("play");
  }
}
