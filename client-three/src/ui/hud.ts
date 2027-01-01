import frame from "@assets/HUDBL2.png";
import { healKillsToRecharge } from "@server/config/skillDefs";
import { MAPS, type MapId } from "../render/map";
import { cardKey, deal, keyCap, rarityColor, type Where } from "./cards";
import { h, Once } from "./dom";
import { icon } from "./icons";
import { Minimap } from "./minimap";

export const SLOT_KEYS = ["LMB", "RMB", "SPACE", "1", "2"];
export const SLOT_PADS = ["RB", "RT", "B", "X", "Y"];
/** Shown length of a cooldown sweep before the first real cast is seen, ms. */
const GUESS: Record<string, number> = { bolter: 250, claw: 250, shock: 350, slam: 1000, pulse: 2500, dash: 2500, vortex: 4000, heal: 7500, sword: 600, bash: 3000, servo: 10000 };

/** A heal card below level 6 is charged by kills, not by time: how many it has and how many it needs. */
export function killCharge(me: any, i: number): { have: number; need: number } | null {
  const c = me?.equippedSlots?.[i];
  const need = c?.skill === "heal" ? healKillsToRecharge(c.level) : 0;
  return need ? { have: Math.min(need, me.slotHealKills?.[i] ?? 0), need } : null;
}

export function slotReady(me: any, i: number, now = Date.now()): boolean {
  const c = me?.equippedSlots?.[i];
  if (!c?.skill || c.skill === "shield") return false;
  if ((me.slotCooldownEndsAt?.[i] ?? 0) > now) return false;
  const k = killCharge(me, i);
  return !k || k.have >= k.need;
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
  private slots: { el: HTMLElement; cover: HTMLElement; until: number; total: number; ready: boolean }[] = [];
  private info = h("div", "info");
  private hunt = h("div", "hunt");
  private party = h("div", "party");
  private toasts = h("div", "toasts");
  private title = h("div", "title-card");
  private elite = h("div", "elite-card");
  private root: HTMLElement;
  readonly minimap: Minimap;

  constructor(parent: HTMLElement, onSlot: (i: number, e: PointerEvent) => void) {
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
      h("div", "xp", this.xp), this.lvl, this.points);
    this.minimap = new Minimap(parent);
    parent.append(this.root, this.info, this.hunt, this.party, this.toasts, this.title, this.elite);
  }

  update(me: any, state: any, players: Iterable<{ id: string; p: any }>, localId: string, mapId: string): void {
    const playing = !!me && mapId !== "lobby";
    this.once.run("on", playing, () => { this.root.classList.toggle("on", playing); this.minimap.el.classList.toggle("on", playing); });
    if (playing) this.stats(me);
    const lines: [string, string][] = [];
    if (playing) {
      lines.push(["map", MAPS[mapId as MapId].name], ["", `Cleared ${state.mapsCleared ?? 0}`]);
      state.activeMapStats?.forEach((s: any) => lines.push(["mod", `${s.goodName} / ${s.badName} (${s.durationMaps})`]));
    }
    this.once.run("info", lines.join("|"), () => this.info.replaceChildren(...lines.map(([c, t]) => h("div", c, t))));

    // What to do next: thin them out, kill the elite, get to the ship
    const need = state.eliteKillsNeeded ?? 0;
    const kills = Math.min(need, state.eliteKills ?? 0);
    const goal = !playing ? "" : state.exitUnlocked ? "exit" : state.eliteAlive ? "elite" : need ? "kills" : "";
    this.once.run("hunt", `${goal}|${kills}|${need}`, () => {
      this.hunt.className = `hunt ${goal}`;
      if (!goal) return this.hunt.replaceChildren();
      const fill = h("i");
      fill.style.width = `${(kills / Math.max(1, need)) * 100}%`;
      const left = need - kills;
      this.hunt.replaceChildren(
        h("div", "hunt-icon", icon(goal === "exit" ? "ship" : "skull")),
        goal === "kills"
          ? h("div", "", h("b", "", String(left)), h("span", "", left === 1 ? "kill until the elite" : "kills until the elite"), h("div", "hunt-bar", fill))
          : h("div", "", h("b", "", goal === "elite" ? "Kill the elite" : "Get to the ship"), h("span", "", goal === "elite" ? "It holds the way out" : "The way out is open")));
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
    const now = Date.now();
    this.slots.forEach((s, i) => {
      const c = me.equippedSlots?.[i];
      this.once.run("slot" + i, cardKey(c), () => { this.settle(); deal(s.el, c, s.cover); s.el.style.setProperty("--rarity", rarityColor(c)); });
      if (!c?.skill) return;
      const end = me.slotCooldownEndsAt?.[i] ?? 0;
      if (end !== s.until) {
        s.until = end;
        s.total = end > now ? Math.max(end - now, 60) : GUESS[c.skill] ?? 1000;
      }
      const kills = killCharge(me, i);
      const wait = Math.max(0, end - now) / s.total;
      const left = Math.max(wait, kills ? 1 - kills.have / kills.need : 0);
      this.once.run("cd" + i, `${Math.ceil(left * 40)}${kills?.need}`, () => {
        s.cover.style.height = `${Math.min(1, left) * 100}%`;
        s.cover.style.setProperty("--left", String(Math.min(1, left)));
        // Seconds to go, for the long ones
        const more = kills ? kills.need - kills.have : 0;
        s.cover.dataset.sec = more ? `${more} kill${more > 1 ? "s" : ""}` : left > 0 && s.total > 1500 ? String(Math.ceil((left * s.total) / 1000)) : "";
        s.cover.classList.toggle("kills", more > 0);
        s.el.classList.toggle("wait", left > 0);
      });
      if (left === 0 && !s.ready && (kills || s.total > 900)) {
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

  /** Name card for an elite, with one of its drawings as the portrait. */
  introduce(face: HTMLElement, e: any): void {
    face.className = "portrait";
    this.elite.replaceChildren(h("div", "band"), face, h("div", "words", h("small", "", `Elite · Level ${e.level}`), h("b", "", e.title || e.typeId)));
    this.replay(this.elite);
  }

  /** Show the banners once behind the loading screen, so their first real entrance is smooth. */
  async rehearse(face: HTMLElement): Promise<void> {
    this.introduce(face, { level: 1, title: "Orck" });
    this.chapter("Run", "Cinder Reach");
    await new Promise((r) => setTimeout(r, 120));
    this.elite.classList.remove("play");
    this.title.classList.remove("play");
  }

  private replay(el: HTMLElement): void {
    el.classList.remove("play");
    void el.offsetWidth;
    el.classList.add("play");
  }
}
