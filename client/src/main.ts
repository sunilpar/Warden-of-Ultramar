import "@fontsource/bangers/400.css";
import "./style.css";
import hall from "./maps/volcano/hall.json";
import { clampToWorld, moveCircleWithCollision, runStep, type CircleGrid, type Run } from "./maps/movement";
import { getSkillTargeting } from "./config/targeting";
import { BASH, bashCanCharge } from "@server/config/weaponSkills";
import { MovementPredictor, nextInputTick } from "./systems/prediction";
import { BOSSES, type BossId } from "@server/config/bosses";
import { GOLD, goldGrowth } from "@server/config/gold";
import { DemoRoom, demoMapId } from "./demo";
import { FIGURES, portrait, sheetsOf, typeOf, type Actor, type ActorType } from "./game/actors";
import { walkFrom } from "./game/nearby";
import { World } from "./game/world";
import { PHONE } from "./device";
import { BTN, eightWay, Pad, PadFocus, SLOT_BUTTONS, turnAim } from "./input/pad";
import { Touch } from "./input/touch";
import { loadout } from "./loadout";
import { VIEW_HALL, VIEW_HALL_PHONE, VIEW_HEIGHT, VIEW_PHONE } from "./look";
import { askAgain, askClock, clockAnswer, serverNow } from "./net/clock";
import { Session } from "./net/session";
import { fetchAhead } from "./render/atlas";
import { buildGround } from "./render/land";
import { collisionWorld, MAPS, type MapId } from "./render/map";
import { Overlay, type Guide } from "./render/overlay";
import { Stage } from "./render/stage";
import { CARD_SHEET, CardHands, freeSpot, keyCap, nameOf, READ_RANGE, type Loot, type Where } from "./ui/cards";
import { DevMode } from "./ui/dev";
import { button, h, onPress, Once } from "./ui/dom";
import { EARLY, Hud, slotReady } from "./ui/hud";
import { loadoutWindow } from "./ui/loadout";
import { cover, failed, load, loaded } from "./ui/loading";
import type { MapMarks } from "./ui/minimap";
import { ShopWindow } from "./ui/shop";
import { Compare } from "./ui/compare";
import { Character, Dialogs, Inventory } from "./ui/panels";

const TICK = 1000 / 60;
const PLAYER_RADIUS = 10;
/** Loot this close is described by itself, or taken by the pick up button. */
const NEAR_LOOT = 170;
/** How close to stand to help a knocked teammate; the server allows 90. */
const HELP_RANGE = 84;
/** Loot no longer walk than this away can be browsed. */
const BROWSE_RANGE = 400;

const game = document.getElementById("game")!;
const ui = document.getElementById("ui")!;
const demo = new URLSearchParams(location.search).has("demo");

const stage = new Stage(game);
const overlay = new Overlay(game, stage);
const world = new World(stage, overlay);
const session = new Session();
const predictor = new MovementPredictor();
const once = new Once();
const pad = new Pad();
const dev = new DevMode(ui, stage, world);
const focus = new PadFocus();

// ------------------------------------------------------------------ UI

const cardAt = (w: Where): any =>
  w.kind === "slot" ? session.me?.equippedSlots?.[w.index] : w.kind === "inv" ? session.me?.inventorySlots?.[w.index] : session.room?.state.groundCards?.get(w.id)?.card;

const hands = new CardHands(ui, cardAt, lootAt, () => session.me, {
  drop, stash,
  dismiss: closeLoot,
  browse,
  preview: (from, to) => hud.preview(from, to, freeSpot(session.me) >= 0),
  click: (on) => {
    if (on.kind === "inv") bag.choose(on.index);
    // A tap on loot reads it, a click on loot that is already read takes it in hand
    else if (on.kind === "ground") touch.using ? pickLoot(on.id) : hands.carry(on.id);
  },
});
function drop(from: Where, to: Where | null, x: number, y: number): void {
  const free = (w: Where) => !cardAt(w)?.skill;
  if (to?.kind === "inv" && to.index < 0) return hud.toast("Your inventory is full", "bad");
  if (from.kind === "ground") {
    if (to?.kind === "slot") {
      const old = cardAt(to)?.skill;
      if (old) hud.toast(freeSpot(session.me) >= 0 ? `${nameOf(old)} went to your inventory` : `Inventory full: ${nameOf(old)} dropped`);
      session.send(11, { cardId: from.id, slot: to.index, stash: true });
    }
    else if (to?.kind === "inv") session.send(17, { cardId: from.id, inv: to.index });
    else {
      const [wx, wy] = stage.toWorld(x, y);
      session.send(12, { cardId: from.id, x: wx, y: wy });
    }
  } else if (from.kind === "slot") {
    if (to?.kind === "slot") { if (to.index !== from.index) session.send(13, { from: from.index, to: to.index }); }
    else if (to?.kind === "inv") session.send(free(to) ? 14 : 19, { slot: from.index, inv: to.index });
    else session.send(10, { slot: from.index });
  } else {
    if (to?.kind === "slot") session.send(15, { inv: from.index, slot: to.index });
    else if (to?.kind === "inv") { if (to.index !== from.index) session.send(18, { from: from.index, to: to.index }); }
    else if (!overPanel(x, y)) session.send(16, { inv: from.index });
  }
}
/** Put a card from the ground in the first free bag slot. */
function stash(id: string): void {
  const inv = freeSpot(session.me);
  if (inv < 0) return hud.toast("Your inventory is full", "bad");
  const skill = cardAt({ kind: "ground", id })?.skill;
  session.send(17, { cardId: id, inv });
  if (skill) hud.toast(`${nameOf(skill)} is in your inventory`, "good");
}
const overPanel = (x: number, y: number) => !!document.elementFromPoint(x, y)?.closest(".panel");
const hud = new Hud(ui, (i, e) => {
  // On a phone the slots are the attack buttons; with a window open they are cards to move
  if (e.pointerType === "touch" && !panelOpen()) { if (!blocked() && !isOut()) touch.press(i, e); }
  else hands.grab({ kind: "slot", index: i }, e.clientX, e.clientY);
}, askLeave);
/** A card from the inventory or the shop next to the equipped ones. */
const versus = new Compare(ui, () => session.me);
const bag = new Inventory(ui, hands, (t, m) => session.send(t, m), versus);
const sheet = new Character(ui, (t, m) => session.send(t, m), hands);
const dialogs = new Dialogs(ui);
const help = h("div", "help");
const reticle = h("div", "reticle");
/** From the player to the aim mark while a finger aims a card. */
const aimLine = h("div", "aim-line");
/** The interaction button over a knocked teammate or an altar, and what a knocked player reads. */
const helpUp = h("button", "help-up", keyCap("E", "A"), "Revive");
helpUp.type = "button";
onPress(helpUp, () => void (revive() || summon()));
const fallen = h("div", "down-note");
ui.append(help, aimLine, reticle, helpUp, fallen);
const openPanel = (one: Inventory | Character, other: Inventory | Character) => {
  if (blocked() || world.map?.id === "lobby") return;
  other.toggle(false);
  one.toggle();
  touch.release();
};
const touch: Touch = new Touch(ui, { bag: () => openPanel(bag, sheet), sheet: () => openPanel(sheet, bag), full: (on) => {
  stayOut = !on;
  if (on) void fillScreen();
  else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
} });
/** The player pinched the full screen away: Play must not bring it back. */
let stayOut = false;
/** Phones: use the whole screen, sideways. Browsers allow this only in answer to a tap, and iPhones not at all. */
async function fillScreen(): Promise<void> {
  if (!(PHONE || touch.using) || stayOut || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as any).lock("landscape");
  } catch { /* plays in the page then */ }
}

const signs = ([["Play", hall.signs.play, play, "A"], ["Co-op", hall.signs.coop, coop, "Y"], ["Load out", hall.signs.loadout, pickCards, "X"]] as const).map(([label, { at, zones }, run, btn]) => {
  const el = h("div", "sign", keyCap("", btn), label);
  el.hidden = true;
  onPress(el, () => void run());
  ui.append(el);
  return { el, at, zones, run };
});

world.onElite = (e) => hud.announce(copyOf(portrait(typeOf(e.typeId))), e);
world.bosses.onRise = (e) => hud.introduce(portrait(typeOf(e.typeId)), e, BOSSES[e.typeId as BossId]?.line);
world.bosses.onPhase = () => hud.toast("It grows stronger!", "bad");
world.onBossDown = () => hud.toast(session.room?.state.exitUnlocked ? "Boss down. It left a chest, and the exit is open." : "Boss down. It left a chest.", "good");
world.chests.onXp = () => hud.xpFlare();
world.coins.onGold = () => hud.goldFlare();
world.onEliteDown = () => {
  const s: any = session.room?.state;
  hud.toast(s?.exitUnlocked ? "Elite down. The exit is open." : s?.elitesToLeave ? `Elite down. ${Math.max(1, s.elitesToLeave - s.elitesKilled)} more to open the exit.` : "Elite down.", "good");
};
/** A drawing can stand in one place only. */
function copyOf(c: HTMLCanvasElement): HTMLCanvasElement {
  const d = c.cloneNode() as HTMLCanvasElement;
  d.getContext("2d")!.drawImage(c, 0, 0);
  return d;
}

// -------------------------------------------------------------- session

let busy = false;
async function play(): Promise<void> {
  void fillScreen();
  if (busy) return;
  if (session.room) return session.send(22, {});
  busy = true;
  hud.toast("Deploying…");
  try {
    await session.solo();
  } catch (e) { hud.toast((e as Error).message, "bad"); }
  busy = false;
}
function coop(): void {
  void fillScreen();
  dialogs.coop(session.room?.state?.lobbyCode ?? "", { create: () => session.create(), join: (c) => session.join(c) });
}
/** The lobby's Load out sign: which cards to start with. A room we already wait in is told at once. */
function pickCards(): void {
  dialogs.show("loadout", loadoutWindow(() => session.send(23, { skills: loadout() }), () => dialogs.close()));
}
/** The exit's dialog: the next map, and next to it the shop. */
let offers: any = null;
const shop = new ShopWindow(() => session.me, {
  sell: (inv) => session.send(25, { inv }),
  buy: (index) => session.send(26, { index }),
  reroll: () => session.send(27, {}),
  learn: () => { session.send(28, {}); hud.xpFlare(); },
  back: () => showOffers(),
}, versus);
function showOffers(): void {
  const open = () => { dialogs.show("shopping", shop.open(copyOf(world.vendor.portrait))); focus.jump("shelf0"); };
  dialogs.offers(offers, (index) => session.send(20, { index }), world.map && MAPS[world.map.id].land ? open : undefined);
}
const leaveExit = () => { dialogs.close("offers"); dialogs.close("shopping"); versus.close(); };
let missedAt = 0;
session.onRoom = (room) => {
  predictor.reset();
  room.onMessage("mapStatOffer", (m) => { offers = m; showOffers(); });
  room.onMessage("clock", clockAnswer);
  room.onMessage("shop", (m) => shop.update(m));
  room.onMessage("gold", (m) => world.coins.drop(m, GOLD.ENEMY * goldGrowth(session.me?.level ?? 1), world.players.get(session.id)));
  room.onMessage("mapStatPicked", leaveExit);
  room.onMessage("mapStatCancelled", leaveExit);
  room.onMessage("noTarget", (m) => {
    // A key that stays down asks again and again: say it once
    if (performance.now() - missedAt > 1200) { hud.deny(m.slot); hud.toast("No target in range"); }
    missedAt = performance.now();
  });
  room.onMessage("mapTransition", () => {});
  room.onMessage("playRejected", (m) => hud.toast(m.reason === "run_in_progress" ? "Your group is still on a run." : "Could not start a run.", "bad"));
  room.onMessage("playRedirected", (m) => void session.enter(m.roomId).catch((e) => hud.toast(e.message, "bad")));
};
session.onLost = () => {
  hud.toast("Connection lost", "bad");
  dialogs.close();
  void enterMap("lobby");
};

// ----------------------------------------------------------------- maps

let grid: CircleGrid | null = null;
let loading = false;
let deadShown = false;
/** Left the run by choice: no death screen on the way to the lobby. */
let leaving = false;

/** In the lobby the camera looks over the player's head, at the signs. */
const lookUp = () => (world.map?.id === "lobby" ? (PHONE ? 190 : 160) : 0);

/** Who lives on a map: only they are loaded with it. */
function foes(id: MapId): ActorType[] {
  const { land } = MAPS[id];
  const plain: ActorType[] = ["tyranid", "orck", "tau", "mechanicus", "caster"];
  const all = new Set<ActorType>(land ? land.zones.flatMap((z) => (z.enemies as ActorType[]) ?? plain) : plain);
  session.room?.state.stages?.forEach((s: any) => all.add(typeOf(s.boss)));
  return [...all].filter((t) => t in FIGURES);
}
/** Everything a map needs, behind the loading screen. Lost files are asked for again. */
async function loadGameMap(id: MapId): Promise<void> {
  world.leaveMap();
  for (let tries = 1; ; tries++) {
    try {
      void load(0.3, 2);
      void buildGround(stage.renderer, !!MAPS[id].land?.eden); // goes on while the rest loads
      await world.preloadGame();
      await load(0.6, 2);
      await world.cast(foes(id));
      await load(0.92, 2.5);
      await world.setMap(id);
      if (!rehearsed) await hud.rehearse(copyOf(portrait("player")));
      rehearsed = true;
      await gpuDone();
      return;
    } catch (e) {
      console.error(e);
      if (tries === 4) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
let rehearsed = false;
/** The graphics card works through its orders later than we give them, and a whole map is a long list. */
async function gpuDone(): Promise<void> {
  const gl = stage.renderer.getContext() as WebGL2RenderingContext;
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!mark) return;
  gl.flush();
  const until = performance.now() + 20_000;
  while (gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() < until) await new Promise((r) => setTimeout(r, 15));
  gl.deleteSync(mark);
}
/** The loading screen hides the game: nothing is drawn or sent meanwhile. */
let covered = true;

let entered = 0;
/** The first pictures of a map can take seconds, while the driver finishes its work: wait behind the loading screen until they come evenly. */
function evenly(): Promise<void> {
  const until = performance.now() + 8000;
  let [good, before] = [0, performance.now()];
  return new Promise((done) => {
    const look = (now: number) => {
      good = now - before < 70 ? good + 1 : 0;
      before = now;
      good > 11 || now > until ? done() : requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

async function enterMap(id: MapId): Promise<void> {
  if (loading) return;
  loading = true;
  const first = !world.map;
  if (id !== "lobby") {
    session.send(30, { on: true });
    touch.release();
    await cover();
    covered = true;
    try { await loadGameMap(id); } catch {
      hud.toast("Could not load the map. Is the page server still running?", "bad");
      await session.leave();
      id = "lobby";
      await world.setMap(id);
    }
  } else {
    if (!first && !covered) await fadeTo(1);
    await world.setMap(id);
  }
  const data = MAPS[id].data;
  grid = collisionWorld(data);
  predictor.reset();
  const me = session.me;
  const at = me?.currentMapId === id ? me : data.spawnPoint;
  const a = world.players.get(session.id) ?? world.addPlayer(session.id, at.x, at.y);
  a.hitSeq = me?.hitSeq ?? 0;
  place(a, at.x, at.y);
  stage.setZoom(id === "lobby" ? (PHONE ? VIEW_HALL_PHONE : VIEW_HALL) : PHONE ? VIEW_PHONE : VIEW_HEIGHT);
  stage.follow(a.x, a.y - lookUp(), 1, true);
  deadShown = leaving = false;
  bag.toggle(false);
  sheet.toggle(false);
  hands.cancel();
  dismissed.clear();
  help.remove();
  ui.prepend(help); // restarts its fade
  help.replaceChildren(
    h("div", "for-keys", id === "lobby" ? "WASD to walk. Click a sign, or press Enter to play.\nLoad out: pick your starter cards\nL style" : "WASD move, mouse to aim\nHover loot to read it\nE add it to the inventory, F equip it, Q next one nearby\nWalk over a chest to open it\nI inventory, C character\nWheel zoom, L style, Esc leave the run"),
    h("div", "for-pad", id === "lobby" ? "Left stick to walk\nA play, Y co-op, X load out" : "Left stick move, the game aims for you\nRight stick to aim yourself\nA pick up card, D-pad up equip it, left and right the next one\nMenu inventory, View character, D-pad down leave the run"),
    h("div", "for-touch", id === "lobby" ? "Left thumb to walk. Tap a sign\nSpread two fingers for full screen, pinch to leave it" : "Tap a card to use it on whoever you walk towards\nOr hold it, drag to aim and let go\nLoot: slide its card for the next, hold it for details\nWalk over a chest to open it"));
  loading = false;
  last = performance.now();
  debt = 0;
  const turn = ++entered;
  if (covered) {
    covered = false;
    stage.fade = 0;
    await evenly();
    // On the way somewhere else already: that one lifts the loading screen
    if (loading || turn !== entered) return;
    void loaded();
  } else void fadeTo(0);
  // The connection was lost while the map loaded
  if (id !== "lobby" && !session.room) return enterMap("lobby");
  if (id !== "lobby") session.send(30, { on: false });
  else if (!session.room) void getReady();
  if (id !== "lobby") hud.chapter(demo ? "Demo" : `Run · ${(session.room?.state.mapsCleared ?? 0) + 1}`, MAPS[id].name);
}
/** In the lobby: build the ground shaders of the first map and fetch its files, all behind everything else, so that Play has less to wait for. */
async function getReady(): Promise<void> {
  void buildGround(stage.renderer, false).then(() => buildGround(stage.renderer, true));
  new Image().src = CARD_SHEET;
  const sheets = ["player_arms", "props", "big", "chest", "bosschest", "spikes", "servos", "stages", "vendor", ...foes("cinder").flatMap(sheetsOf), "aegis", "magos"];
  await fetchAhead(sheets, () => world.map?.id === "lobby" && !loading);
}
function fadeTo(to: number): Promise<void> {
  const from = stage.fade;
  const start = performance.now();
  return new Promise((done) => {
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / 260);
      stage.fade = from + (to - from) * t;
      t < 1 ? setTimeout(step, 16) : done();
    };
    step();
  });
}

let repaint = 0;
addEventListener("look", () => {
  clearTimeout(repaint);
  repaint = window.setTimeout(() => void world.map?.prepare?.(stage.renderer), 250);
});

// ---------------------------------------------------------------- input

const down = new Set<string>();
const mouse = { x: innerWidth / 2, y: innerHeight / 2, held: new Set<number>() };
const SLOT_KEYS: Record<string, number> = { Space: 2, Digit1: 3, Digit2: 4 };
const lastSend = [0, 0, 0, 0, 0];
let aimUntil = 0;

/** Dead or on one knee: no walking, no cards, no loot. */
const isOut = () => deadShown || !!session.me?.knocked;
const blocked = () => !!dialogs.open && dialogs.open !== "style";
const typing = (e: Event) => e.target instanceof HTMLInputElement && e.target.type !== "range";

addEventListener("keydown", (e) => {
  if (typing(e)) return;
  if (e.code === "Space" || e.code === "Tab") e.preventDefault();
  if (e.repeat) return;
  if (hands.carrying && (e.code in SLOT_KEYS || e.code === "Escape" || e.code === "KeyF")) {
    e.code in SLOT_KEYS ? hands.place({ kind: "slot", index: SLOT_KEYS[e.code] }) : hands.cancel();
    return;
  }
  if (versus.open && ["Escape", "ArrowUp", "ArrowDown"].includes(e.code)) return e.code === "Escape" ? versus.close() : versus.turn(e.code === "ArrowUp" ? -1 : 1);
  down.add(e.code);
  if (e.code === "Escape") { dialogs.open === "shopping" ? showOffers() : dialogs.open && dialogs.open !== "death" ? dialogs.close() : bag.back() || (panelOpen() ? closePanels() : askLeave()); }
  if (e.code === "KeyL") dialogs.style();
  if (e.code === "F9") { e.preventDefault(); dev.toggle(); }
  if (e.code === "KeyH" && dev.on) dev.setBoxes();
  if (blocked()) return;
  const inLobby = world.map?.id === "lobby";
  if (inLobby) { if (e.code === "Enter") void play(); return; }
  if (e.code === "KeyI") bag.toggle();
  if (e.code === "KeyC") sheet.toggle();
  if (e.code === "KeyE") revive() || summon() || pickUp();
  if (e.code === "KeyF") equipNow();
  if (e.code === "KeyQ") browse(e.shiftKey ? -1 : 1);
  if (e.code === "Digit0") session.send(9, {});
  if (e.code in SLOT_KEYS) cast(SLOT_KEYS[e.code], true);
});
addEventListener("keyup", (e) => down.delete(e.code));
addEventListener("blur", () => { down.clear(); mouse.held.clear(); });
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouseButtons(e); });
addEventListener("pointerup", mouseButtons);
addEventListener("pointercancel", mouseButtons);
/**
 * A browser reports only the first button pressed and the last one released as such. What happens
 * in between, with two buttons at once, comes as a move: `buttons` always tells what is down now.
 */
function mouseButtons(e: PointerEvent): void {
  if (e.pointerType === "touch") return;
  for (const [bit, button] of [[1, 0], [2, 2]]) {
    if (!(e.buttons & bit)) mouse.held.delete(button);
    else if (mouse.held.size && !mouse.held.has(button) && !blocked()) {
      mouse.held.add(button);
      cast(button === 0 ? 0 : 1, true);
    }
  }
}
game.addEventListener("wheel", (e) => { if (world.map?.id !== "lobby") stage.zoom(Math.sign(e.deltaY) * 40); }, { passive: true });
game.addEventListener("pointerdown", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  if (blocked()) return;
  const walks = e.pointerType === "touch" && !panelOpen() && !isOut();
  if (walks && touch.onStick(e)) return void touch.walk(e);
  if (world.map?.id === "lobby") {
    const sign = signAt();
    if (sign) void sign.run();
    else if (walks) touch.walk(e);
    return;
  }
  if (e.pointerType === "touch") {
    const under = lootAt(e.clientX, e.clientY);
    if (under && !panelOpen()) pickLoot(under.id), hands.grab({ kind: "ground", id: under.id }, e.clientX, e.clientY);
    else if (panelOpen()) closePanels();
    else if (walks && touch.walk(e)) return;
    else if (hands.loot) closeLoot(hands.loot);
    return;
  }
  if (e.button !== 0 && e.button !== 2) return;
  // Loot only takes the click once its description is up, so shots over it still go off
  const loot = hands.loot && lootAt(mouse.x, mouse.y)?.id === hands.loot ? lootInfo(hands.loot) : null;
  if (loot) return e.button === 2 ? stash(loot.id) : hands.grab({ kind: "ground", id: loot.id }, e.clientX, e.clientY);
  // Like a web popup: a click beside the window closes it, and does not shoot
  if (panelOpen()) return closePanels();
  mouse.held.add(e.button);
  cast(e.button === 0 ? 0 : 1, true);
});

function signAt() {
  const [x, y] = stage.toWorld(mouse.x, mouse.y);
  return signs.find(({ zones }) => zones.some(([zx, zy, w, h]) => x >= zx && x <= zx + w && y >= zy && y <= zy + h));
}
/** A card on the ground: how far it is, and whether it can be taken yet. */
function lootInfo(id: string): Loot | null {
  const me = world.players.get(session.id);
  const c = world.cards.get(id);
  if (!c) return null;
  const distance = me ? Math.hypot(me.x - c.x, me.y - c.y) : 9999;
  return { id, distance, ready: (c.state.pickupLockUntil ?? 0) < serverNow() };
}
/** The one under the mouse, or the one with this id. */
function lootAt(sx: number, sy: number, known?: string): Loot | null {
  if (blocked()) return null;
  if (known) return lootInfo(known);
  const [x, y] = stage.toWorld(sx, sy);
  let best = "";
  let d = 30;
  for (const [id, c] of world.cards) {
    const off = Math.max(Math.abs(x - c.x), Math.abs(y - (c.y - 24)) * 0.75);
    if (off >= d || c.from) continue;
    d = off;
    best = id;
  }
  return best ? lootInfo(best) : null;
}
/** The closest card, and how far it is. */
function nearestLoot(): { id: string; distance: number } | null {
  const at = world.players.get(session.id);
  let best = "";
  let distance = NEAR_LOOT;
  if (at) for (const [id, c] of world.cards) {
    const q = Math.hypot(at.x - c.x, at.y - c.y);
    if (q < distance && !c.from && (c.state.pickupLockUntil ?? 0) < serverNow()) { distance = q; best = id; }
  }
  return best ? { id: best, distance } : null;
}
/** Loot the player closed the description of: it stays closed until they walk away. */
const dismissed = new Set<string>();
/** Loot shown to a finger or a controller, and whether the player picked it or the game did. */
let chosen = "";
let byHand = false;
function pickLoot(id: string): void {
  const a = world.players.get(session.id);
  if (a) browsedFrom = { x: a.x, y: a.y };
  dismissed.delete(id);
  chosen = id;
  byHand = true;
}
function closeLoot(id: string): void {
  dismissed.add(id);
  chosen = "";
}
/** Loot the player can walk to, in an order that does not change while they look through it. */
let around: string[] = [];
let aroundAt = { x: 0, y: 0, time: 0 };
function lookAround(a: Actor, again = false): void {
  const now = performance.now();
  if (!again && (now - aroundAt.time < 500 || (!hands.loot && !around.length))) return;
  aroundAt = { x: a.x, y: a.y, time: now };
  const close = [...world.cards].filter(([, c]) => !c.from && Math.hypot(c.x - a.x, c.y - a.y) < BROWSE_RANGE);
  if (!close.length || !hands.loot && !again) { around = []; return; }
  const walk = walkFrom(a.x, a.y, BROWSE_RANGE, grid!);
  const far = new Map(close.map(([id, c]) => [id, walk(c.x, c.y)] as const).filter(([, d]) => d <= BROWSE_RANGE));
  around = [...around.filter((id) => far.has(id)), ...[...far.keys()].filter((id) => !around.includes(id)).sort((p, q) => far.get(p)! - far.get(q)!)];
}
/** Swipe, D-pad or Q: read the next card nearby, without walking or pointing at it. */
let browsedFrom = { x: 0, y: 0 };
function browse(by: number): void {
  const a = world.players.get(session.id);
  if (!a || hands.carrying) return;
  lookAround(a, true);
  if (!around.length) return;
  const at = around.indexOf(hands.loot);
  const id = around[at < 0 ? 0 : (at + by + around.length) % around.length];
  hands.among.by = by;
  browsedFrom = { x: a.x, y: a.y };
  pickLoot(id);
  hands.open(id);
}
/** Which card on the ground to describe when there is no mouse. */
function readLoot(a: Actor): string {
  for (const id of dismissed) if (!((lootInfo(id)?.distance ?? 9999) < NEAR_LOOT)) dismissed.delete(id);
  const near = nearestLoot();
  if (hands.carrying) return hands.loot;
  const at = chosen ? lootInfo(chosen) : null;
  // Walked off toward something else: that one is next
  const gone = !!at && at.distance > NEAR_LOOT;
  const left = gone && near && near.id !== chosen && Math.hypot(a.x - browsedFrom.x, a.y - browsedFrom.y) > 90;
  if (at && byHand && !left && at.distance < READ_RANGE) return chosen;
  if (pad.using) { chosen = ""; return near?.id ?? ""; }
  // By itself only when the player stands at it and nobody is about to bite
  byHand = false;
  const calm = !aiming && !world.nearest(a.x, a.y, 230, true);
  if (at && calm && !gone && !dismissed.has(chosen) && (!near || near.distance > at.distance - 30)) return chosen;
  return (chosen = calm && near && near.distance < 100 && !dismissed.has(near.id) ? near.id : "");
}
/** F or the panel's button: take the card in hand, to put it on a slot. */
function equipNow(): void {
  const id = hands.loot || nearestLoot()?.id;
  const loot = id ? lootInfo(id) : null;
  if (loot?.ready) hands.carry(loot.id);
}
/** E: the one being read goes to the bag. Else the nearest, straight into an empty slot if there is one, else into the bag. */
function pickUp(): void {
  if (hands.loot) return stash(hands.loot);
  const best = nearestLoot();
  if (!best) return;
  const slot = [0, 1, 2, 3, 4].find((i) => !session.me?.equippedSlots?.[i]?.skill);
  if (slot !== undefined) session.send(11, { cardId: best.id, slot });
  else stash(best.id);
}

/** Where the mouse, the stick or the finger aims. */
function aimOf(a: Actor, toward = padAim): number {
  if (pad.using || touch.using) return toward;
  const [x, y] = stage.toWorld(mouse.x, mouse.y);
  return Math.atan2(y - a.y, x - a.x);
}
const keyHeld = (i: number): boolean => touch.using ? touch.holds(i) : pad.using ? pad.held(SLOT_BUTTONS[i])
  : mouse.held.has(i === 0 ? 0 : i === 1 ? 2 : -1) || Object.entries(SLOT_KEYS).some(([code, slot]) => slot === i && down.has(code));
/** A shield bash at a run: lasts while its key is held, as far as the card allows. The server moves the player the same way. */
let charge: (Run & { slot: number }) | null = null;
const canCharge = (i: number) => { const c = session.me?.equippedSlots?.[i]; return c?.skill === "bash" && bashCanCharge(c.level); };
/** Aim steers the run, but never turns it around: the mouse is soon behind the player. */
function steer(a: Actor, c: { angle: number }): number {
  const off = Math.atan2(Math.sin(aimOf(a) - c.angle), Math.cos(aimOf(a) - c.angle));
  if (Math.abs(off) < 1.3) c.angle += Math.max(-0.07, Math.min(0.07, off));
  return c.angle;
}

function cast(i: number, pressed: boolean, toward = padAim): void {
  const me = session.me;
  const a = world.players.get(session.id);
  const skill = me?.equippedSlots?.[i]?.skill;
  if (!a || !skill || hands.dragging || isOut() || charge) return;
  const now = performance.now();
  if (!slotReady(me, i, serverNow() + EARLY)) {
    if (pressed) hud.deny(i);
    return;
  }
  if (now - lastSend[i] < 80) return;
  lastSend[i] = now;
  const angle = getSkillTargeting(skill) === "self" ? 0 : aimOf(a, toward);
  const hold = canCharge(i) && keyHeld(i);
  session.send(1, { slot: i, angle, ...(hold ? { hold } : {}) });
  if (hold) charge = { slot: i, left: BASH.chargeRange(me.equippedSlots[i].level), angle };
  if (touch.using) hud.fired(i);
  if (getSkillTargeting(skill) !== "self") { a.face(angle); aimUntil = now + 350; }
}

// ----------------------------------------------------------- controller

/** Where the controller aims: the right stick, else the way the player walks. */
let padAim = 0;
/** How far out the aim mark sits: a light push keeps it close. */
let padReach = 100;
let dialogSince = 0;
const panelOpen = () => bag.open || sheet.open;
/** Back to the lobby, if they really want to. */
function askLeave(): void {
  if (blocked() || loading || deadShown || world.map?.id === "lobby") return;
  const others = [...(session.room?.state?.players?.values?.() ?? [])].filter((p: any) => p !== session.me && p.currentMapId !== "lobby").length;
  dialogs.leave(others > 0, () => {
    if (demo) return void location.assign(location.pathname);
    leaving = true;
    session.send(4, {});
  });
}
function closePanels(): void { bag.toggle(false); sheet.toggle(false); }

function padFrame(now: number, dt: number): void {
  pad.poll();
  if (!blocked()) dialogSince = now;
  if (!pad.using || loading) return void focus.current(null);
  if (blocked()) return padMenu(dialogs.el, now);
  if (world.map?.id === "lobby") {
    focus.current(null);
    if (pad.take(BTN.A)) void play();
    else if (pad.take(BTN.Y)) coop();
    else if (pad.take(BTN.X)) pickCards();
    return;
  }
  if (pad.take(BTN.Menu)) { sheet.toggle(false); bag.toggle(); focus.jump("inv0"); }
  if (pad.take(BTN.View)) { bag.toggle(false); sheet.toggle(); focus.jump("Raise Max health"); }
  if (panelOpen()) return padMenu(bag.open ? bag.focusBox : sheet.el, now);
  focus.current(null);

  const a = world.players.get(session.id);
  // The right stick aims by hand. At rest, the game aims as it does for a finger
  const move = pad.move.x || pad.move.y ? pad.move : null;
  if (pad.aim) padAim = turnAim(padAim, pad.aim, dt);
  else if (a) padAim = autoAim(a, move);
  padReach += ((pad.aim ? 85 + 65 * Math.min(1, Math.hypot(pad.aim.x, pad.aim.y)) : 100) - padReach) * (1 - Math.exp(-7 * dt));
  if (a && pad.aim && !isOut()) {
    a.face(padAim);
    aimUntil = performance.now() + 120;
  }
  if (hands.carrying) {
    if (pad.take(BTN.Left)) hands.choose(hands.pick - 1);
    else if (pad.take(BTN.Right)) hands.choose(hands.pick + 1);
    else if (pad.take(BTN.A)) hands.place({ kind: "slot", index: hands.pick });
    else if (pad.take(BTN.B) || pad.take(BTN.Up) || pad.take(BTN.Down)) hands.cancel();
    // The other buttons rest: a card in hand is no moment to fire by accident
    if (!hands.carrying) pad.release();
    return;
  }
  if (pad.take(BTN.Up)) equipNow();
  if (pad.take(BTN.Down)) return askLeave();
  if (pad.take(BTN.Left)) browse(-1);
  else if (pad.take(BTN.Right)) browse(1);
  SLOT_BUTTONS.forEach((b, i) => { 
    if (!pad.held(b)) return;
    // A dash that is not aimed is the dodge: it goes where the player walks
    const dodge = !pad.aim && move && session.me?.equippedSlots?.[i]?.skill === "dash";
    cast(i, pad.pressed(b), dodge ? Math.atan2(move.y, move.x) : padAim);
  });
  if (pad.take(BTN.A) && !revive() && !summon()) {
    const id = hands.loot || nearestLoot()?.id;
    if (id) stash(id);
  }
}

/** How far a phone looks for somebody to aim at, world units. */
const AUTO_AIM = 430;
/** The walking stick aims: at whoever is that way, else the nearest, else straight ahead. */
function autoAim(a: Actor, move: { x: number; y: number } | null): number {
  const foe = world.nearest(a.x, a.y, AUTO_AIM, true, move);
  return foe ? Math.atan2(foe.y - a.y, foe.x - a.x) : move ? Math.atan2(move.y, move.x) : padAim;
}
/** A finger is aiming a card. */
let aiming = false;
function touchFrame(dt: number): void {
  if (pad.using) touch.use(false);
  hud.raise(touch.using ? touch.holding : -1);
  if (!touch.using) return;
  if (blocked() || loading || isOut() || panelOpen()) return touch.release();
  const a = world.players.get(session.id);
  if (!a || world.map?.id === "lobby") return;
  const angle = (v: { x: number; y: number }) => Math.atan2(v.y, v.x);
  const skillOf = (slot: number) => session.me?.equippedSlots?.[slot]?.skill;
  const move = touch.move.x || touch.move.y ? touch.move : null;
  const auto = autoAim(a, move);
  for (const { slot, aim } of touch.take()) {
    // A dash that is not aimed is the dodge: it goes where the thumb walks
    cast(slot, true, aim ? angle(aim) : move && skillOf(slot) === "dash" ? angle(move) : auto);
  }
  // A shield held down starts to run without waiting for the finger to lift
  const rested = touch.rested;
  if (rested && canCharge(rested.slot) && slotReady(session.me, rested.slot)) {
    rested.use();
    cast(rested.slot, true, rested.aim ? angle(rested.aim) : auto);
  }
  const held = touch.aiming;
  aiming = !!held && !!skillOf(held.slot) && getSkillTargeting(skillOf(held.slot)) !== "self";
  padAim = aiming ? angle(held!.aim) : auto;
  if (aiming) {
    a.face(padAim);
    aimUntil = performance.now() + 120;
  }
  padReach += ((aiming ? 170 : 95) - padReach) * (1 - Math.exp(-14 * dt));
}

/** D-pad or left stick to move, A to choose, B to go back. */
/** Y in the inventory: show the details of every card the controller goes over, until Y is pressed again. */
let details = false;
function padMenu(box: HTMLElement, now: number): void {
  const dialog = blocked();
  const step = pad.step(now);
  if (versus.open) {
    if (step?.y) versus.turn(step.y);
    if (pad.take(BTN.A)) versus.accept();
    else if (pad.take(BTN.B) || pad.take(BTN.X)) versus.close();
    return;
  }
  const equipping = !dialog && bag.busy;
  if (step && equipping) bag.slide(step.x);
  else if (step) focus.move(box, step.x, step.y);
  const on = focus.current(equipping ? null : box);
  // A window that pops up mid-fight must not be answered by a button already in use
  if (dialog && now - dialogSince < 450) return;
  if (dialogs.open === "shopping") {
    if (pad.take(BTN.X)) return shop.compare(on?.dataset.nav);
    if (pad.take(BTN.RB)) return shop.deal();
    if (pad.take(BTN.Y)) return shop.fresh();
  }
  if (!dialog && bag.open && !equipping) {
    const card = on?.dataset.inv ?? "";
    if (pad.take(BTN.Y)) details = !details;
    if (pad.take(BTN.X)) { return bag.compare(card ? +card : bag.picked); }
  }
  if (pad.take(BTN.A)) {
    if (equipping) bag.confirm();
    else if (on?.dataset.inv) { bag.choose(+on.dataset.inv); focus.jump("Equip"); }
    else if (on instanceof HTMLInputElement) on.focus();
    else on?.click();
  } else if (pad.take(BTN.B)) {
    if (dialogs.open === "shopping") showOffers();
    else if (dialog) { if (dialogs.open === "coop" || dialogs.open === "loadout") dialogs.close(); }
    else if (!bag.back()) closePanels();
  }
}

let lookedAt = 0;
/** Tooltip, aim mark and highlighted loot. */
function pointAtThings(): void {
  const a = world.players.get(session.id);
  const fighting = (pad.using || touch.using) && !!a && world.map?.id !== "lobby" && !blocked() && !isOut() && !panelOpen();
  reticle.classList.toggle("on", fighting);
  aimLine.classList.toggle("on", fighting && touch.using && aiming);
  if (a && grid && world.map?.id !== "lobby") {
    lookAround(a);
    const at = around.indexOf(hands.loot);
    hands.among.at = Math.max(0, at);
    hands.among.of = at < 0 ? 1 : around.length;
  }
  if (session.me?.knocked) {
    if (hands.carrying) hands.cancel();
    hands.show(null);
    hands.look("");
    world.lootTarget = "";
    return;
  }
  if (hands.read) return; // a finger holds a description open
  if (!pad.using && !touch.using) {
    // Asking the page what is under the mouse is slow: 25 times a second is plenty while nothing is shown
    const now = performance.now();
    if (hands.loot || now - lookedAt > 40) { lookedAt = now; hands.hover(mouse.x, mouse.y, mouse.held.size > 0 || SLOT_BUTTONS.some((_, i) => keyHeld(i))); }
  }
  else if (fighting) {
    hands.show(null);
    hands.look(readLoot(a));
    const [x, y] = stage.toScreen(a.x + Math.cos(padAim) * padReach, a.y + Math.sin(padAim) * padReach);
    reticle.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    if (touch.using && aiming) {
      const [fx, fy] = stage.toScreen(a.x, a.y);
      aimLine.style.transform = `translate(${fx.toFixed(1)}px, ${fy.toFixed(1)}px) rotate(${Math.atan2(y - fy, x - fx).toFixed(3)}rad) scaleX(${(Math.hypot(x - fx, y - fy) / 100).toFixed(3)})`;
    }
  } else {
    hands.look("");
    const on = pad.using && !blocked() && bag.open && bag.focusBox === bag.el ? focus.current(bag.el) : null;
    if (details && on?.dataset.inv && !versus.open) hands.showBeside(on, bag.el, cardAt({ kind: "inv", index: +on.dataset.inv }));
    else hands.show(null);
  }
  world.lootTarget = hands.loot || hands.over;
}

// ----------------------------------------------------------------- loop

/** Predicted position before and after the newest tick, for smooth drawing. */
const pos = { x: 0, y: 0, px: 0, py: 0 };
function place(a: Actor, x: number, y: number): void {
  slip.x = slip.y = 0;
  pos.x = pos.px = a.x = a.tx = x;
  pos.y = pos.py = a.y = a.ty = y;
}

function step(a: Actor): void {
  const on = (...codes: string[]) => !blocked() && !deadShown && codes.some((c) => down.has(c));
  const free = !blocked() && !deadShown && !panelOpen();
  const stick = free && pad.using ? pad.keys : free && touch.using ? eightWay(touch.move) : { left: false, right: false, up: false, down: false };
  const input = { left: stick.left || on("KeyA", "ArrowLeft"), right: stick.right || on("KeyD", "ArrowRight"), up: stick.up || on("KeyW", "ArrowUp"), down: stick.down || on("KeyS", "ArrowDown"), tick: nextInputTick() };
  let dx = +input.right - +input.left;
  let dy = +input.down - +input.up;
  const len = Math.hypot(dx, dy) || 1;
  const me = session.me;
  const speed = me?.moveSpeed > 0 ? me.moveSpeed : 165;
  dx = (dx / len) * speed * (TICK / 1000);
  dy = (dy / len) * speed * (TICK / 1000);
  const data = world.map!.data;
  let run: number | undefined;
  let moved: { x: number; y: number };
  if (charge) {
    run = charge.over ? charge.angle : steer(a, charge);
    moved = runStep(pos.x, pos.y, charge, BASH.CHARGE_SPEED * (TICK / 1000), PLAYER_RADIUS, grid!, data.sightGrid);
    [dx, dy] = [Math.cos(run), Math.sin(run)];
    a.face(run);
    aimUntil = performance.now() + 120;
    // One step is always sent, or the server would wait for it
    if (!charge.over && (charge.left <= 0 || !free || !keyHeld(charge.slot))) charge = null;
  } else moved = moveCircleWithCollision(pos.x, pos.y, dx, dy, PLAYER_RADIUS, grid!);
  world.running = !!charge;
  if (run === undefined) {
    // Less ground covered than the legs made: something is in the way, over there
    const [lx, ly] = [pos.x + dx - moved.x, pos.y + dy - moved.y];
    if (Math.hypot(lx, ly) > Math.hypot(dx, dy) * 0.3) world.rub(a, Math.atan2(ly, lx), PLAYER_RADIUS);
  }
  const next = clampToWorld(moved.x, moved.y, data.widthPx, data.heightPx);
  [pos.px, pos.py, pos.x, pos.y] = [pos.x, pos.y, next.x, next.y];
  a.moving = !!(dx || dy);
  if ((dx || dy) && performance.now() > aimUntil) a.face(Math.atan2(dy, dx));
  predictor.record(input.tick, pos.x, pos.y);
  session.send(0, run === undefined ? input : { ...input, run });
}

function reconcile(): void {
  const me = session.me;
  if (!me || me.currentMapId !== world.map?.id) return;
  const r = predictor.reconcile(me.x, me.y, me.tick, pos.x, pos.y);
  if (r.snapped) { pos.px = r.x; pos.py = r.y; slip.x = slip.y = 0; }
  else {
    pos.px += r.x - pos.x;
    pos.py += r.y - pos.y;
    slip.x += pos.x - r.x;
    slip.y += pos.y - r.y;
  }
  pos.x = r.x;
  pos.y = r.y;
}

/** What a server correction still owes the picture: worked off over a few frames instead of a jump. */
const slip = { x: 0, y: 0 };
let skip = 0;
let last = performance.now();
let debt = 0;
let viewAt = 0;
let clockAt = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  if (++skip < stage.pace) return;
  skip = 0;
  const ms = Math.max(0, Math.min(250, now - last)); // a frame may carry a time from before the map was ready
  last = now;
  dev.frame(ms, now);
  if (!world.map || covered) return;
  const dt = ms / 1000;
  const me = session.me;
  const id = session.id;

  padFrame(now, dt);
  touchFrame(dt);

  // The server moves us between maps; the picture follows.
  if (session.room && now - clockAt > askAgain()) { clockAt = now; askClock((type, message) => session.send(type, message)); }
  const target = (me?.currentMapId ?? "lobby") as MapId;
  if (!loading && target !== world.map.id && session.room && me) {
    const died = target === "lobby" && world.map.id !== "lobby";
    if (!died || (leaving && !deadShown)) void enterMap(target);
    else if (!deadShown) {
      deadShown = true;
      const a = world.players.get(id);
      if (a) { world.lose(id, a); stage.splitPlates(1); stage.shake(0.6); }
      dialogs.death(() => void enterMap("lobby"));
    }
  }

  // The ghost becomes the real player once a room answers.
  let a = world.players.get(id);
  if (!a && !loading && me?.currentMapId === world.map.id) {
    a = world.addPlayer(id, me.x, me.y);
    a.hitSeq = me.hitSeq ?? 0;
    place(a, me.x, me.y);
    predictor.reset();
  } else if (!a && !loading && !session.room) {
    a = world.addPlayer("ghost", pos.x || world.map.data.spawnPoint.x, pos.y || world.map.data.spawnPoint.y);
    place(a, a.x, a.y);
  }
  if (me?.knocked || loading || deadShown) world.running = !!(charge = null);
  if (a && !loading && me?.knocked && !deadShown) {
    // The server holds a knocked player in place
    predictor.reset();
    debt = 0;
    const k = 1 - Math.exp(-14 * dt);
    place(a, a.x + (me.x - a.x) * k, a.y + (me.y - a.y) * k);
  } else if (a && !loading && !deadShown) {
    debt = Math.min(debt + ms, TICK * 6);
    for (let n = 0; debt >= TICK && n < 5; n++) { debt -= TICK; step(a); }
    debt = Math.min(debt, TICK);
    reconcile();
    const k = debt / TICK;
    slip.x *= Math.exp(-14 * dt);
    slip.y *= Math.exp(-14 * dt);
    a.x = a.tx = pos.px + (pos.x - pos.px) * k + slip.x;
    a.y = a.ty = pos.py + (pos.y - pos.py) * k + slip.y;
  }

  if (world.map.id !== "lobby" && !blocked()) {
    if (mouse.held.has(0)) cast(0, false);
    if (mouse.held.has(2)) cast(1, false);
    for (const code in SLOT_KEYS) if (down.has(code)) cast(SLOT_KEYS[code], false);
  }

  const state = session.room?.state;
  if (state && !loading) world.sync(state, id);
  if (a) {
    stage.follow(a.x, a.y - lookUp(), dt);
    // Always report the same view size, whatever the zoom: the server uses
    // this rectangle to decide where enemies appear.
    if (session.room && now - viewAt > 100) {
      viewAt = now;
      const { widthPx, heightPx } = world.map.data;
      const fit = (c: number, size: number, max: number) => Math.max(0, Math.min(Math.max(0, max - size), c - size / 2));
      session.send(3, { x: fit(a.x, 1280, widthPx), y: fit(a.y, 720, heightPx), w: 1280, h: 720 });
    }
  }
  const low = me && world.map.id !== "lobby" ? 1 - me.currentHealth / Math.max(1, me.maxHealth) : 0;
  stage.hurt += (Math.max(0, (low - 0.6) / 0.4) - stage.hurt) * Math.min(1, dt * 5);
  world.update(dt, serverNow(), id);
  stage.update(dt, world.lights());
  stage.render();
  if (!loading && stage.fade === 0) stage.adapt(ms);
  overlay.draw(dt, world.bars(id), guides(state), dev.on ? (g) => dev.draw(g, { state, id }) : undefined);

  hud.update(me, state ?? {}, state?.players ? [...world.players].map(([pid, p]) => ({ id: pid, p: p.state ?? {} })) : [], id, world.map.id, world.coins.due);
  if (a && world.map.id !== "lobby") hud.minimap.draw(now, a, mapMarks(state));
  bag.update(me);
  sheet.update(me);
  shop.tick(me);
  // Its window went away under it, or something more important came up
  if (versus.open && !(dialogs.open === "shopping" || (bag.open && !blocked()))) versus.close();
  pointAtThings();
  drawRevive();
  drawSigns();
  if (me) {
    const lvl = me.level;
    once.run("level", lvl, () => { if (lvl > 1 && a && lvl > seenLevel && seenLevel > 0) levelUp(a); seenLevel = lvl; });
    once.run("points", me.skillPoints, () => touch.points(me.skillPoints ?? 0));
    once.run("grace", state.spawnGraceUntil > serverNow() ? Math.ceil((state.spawnGraceUntil - serverNow()) / 1000) : 0, () => {
      const s = Math.ceil((state.spawnGraceUntil - serverNow()) / 1000);
      if (s > 0 && s <= 3) hud.toast(String(s));
    });
  }
  game.classList.toggle("point", world.map.id === "lobby" ? !!signAt() : !!hands.loot);
}
let seenLevel = 0;

function levelUp(a: Actor): void {
  hud.toast(`Level ${session.me.level}`, "good");
  overlay.word(a.x, a.topY, "LEVEL UP!", "#ffcf24", 70);
  stage.flash(a.x, a.y, 260, 0xffcf24, 1.4, 0.6);
}

function drawSigns(): void {
  const show = world.map?.id === "lobby" && !blocked() && !loading;
  const hot = show ? signAt() : null;
  for (const s of signs) {
    s.el.hidden = !show;
    if (!show) continue;
    // Kept on screen, so the way into the game is never out of sight
    const at = stage.toScreen(s.at[0], s.at[1]);
    const x = Math.min(stage.width - 90, Math.max(90, at[0]));
    const y = Math.min(stage.height - 24, Math.max(110, at[1]));
    s.el.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${y.toFixed(1)}px - 100%)`;
    s.el.classList.toggle("hot", s === hot);
  }
}

/** The knocked teammate within reach who has no Aegis yet. */
function toHelp(): Actor | null {
  const a = world.players.get(session.id);
  if (!a || isOut() || world.map?.id === "lobby") return null;
  let best: Actor | null = null;
  let reach = HELP_RANGE;
  for (const p of world.players.values()) {
    if (p === a || !p.knocked || p.state?.aegisEndsAt) continue;
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d < reach) { reach = d; best = p; }
  }
  return best;
}
/** The interaction button: raise the Aegis. False when there is nobody to help. */
function revive(): boolean {
  const p = toHelp();
  const a = world.players.get(session.id);
  if (!p || !a || blocked()) return false;
  session.send(24, {});
  a.face(Math.atan2(p.y - a.y, p.x - a.x));
  a.act("cast");
  aimUntil = performance.now() + 400;
  return true;
}
/** The altar under the player's feet whose boss can be called. */
function altar(): { x: number; y: number } | null {
  const a = world.players.get(session.id);
  if (!a || isOut()) return null;
  for (const s of world.bosses.stages.values()) if (s.summon && s.status === "idle" && Math.hypot(s.x - a.x, s.y - a.y) < s.radius) return s;
  return null;
}
/** The interaction button on an altar: call the world boss. */
function summon(): boolean {
  const s = blocked() ? null : altar();
  const a = world.players.get(session.id);
  if (!s || !a) return false;
  session.send(29, {});
  a.act("cast");
  aimUntil = performance.now() + 400;
  return true;
}
function drawRevive(): void {
  const closed = panelOpen() || blocked();
  const p = closed ? null : toHelp();
  const s = closed || p ? null : altar();
  helpUp.classList.toggle("on", !!(p || s));
  if (p || s) once.run("helpUp", p ? "Revive" : "Summon the boss", () => helpUp.replaceChildren(keyCap("E", "A"), p ? "Revive" : "Summon the boss"));
  if (p || s) {
    const [x, y] = p ? stage.toScreen(p.x, p.feetY + 12) : stage.toScreen(s!.x, s!.y + 130);
    // On a phone never over the cards
    const low = stage.height * (touch.using ? 0.58 : 0.86);
    helpUp.style.translate = `calc(${x.toFixed(1)}px - 50%) ${Math.min(low, y).toFixed(1)}px`;
  }
  const me = session.me;
  const down = !!me?.knocked && !deadShown;
  const left = down && me.aegisEndsAt ? Math.max(1, Math.ceil((me.aegisEndsAt - serverNow()) / 1000)) : 0;
  const help = down && !left ? Math.max(0, Math.ceil(((me.downUntil || 0) - serverNow()) / 1000)) : 0;
  once.run("down", down ? `${left}|${help}` : "", () => {
    fallen.classList.toggle("on", down);
    if (!down) return;
    fallen.classList.toggle("blessed", left > 0);
    if (left) return fallen.replaceChildren(h("strong", "", "The Emperor protects"), h("p", "", `Back in the fight in ${left}`));
    const giveUp = button("Give up", "btn quiet", () => session.send(4, {}));
    // The button stays the same one, or a click while the number changes would be lost
    if (!fallen.querySelector(".btn")) fallen.replaceChildren(h("strong", "", "You are down"), h("p", "", "A teammate has to reach you in"), h("b", "down-clock"), giveUp);
    const clock = fallen.querySelector(".down-clock")!;
    clock.textContent = String(help);
    clock.classList.toggle("late", help <= 15);
  });
}

let waiting: { x: number; y: number }[] = [];
/** Everything the minimap shows. */
function mapMarks(state: any): MapMarks {
  const data = world.map!.data;
  const exit = state?.exitUnlocked ? data.exitPoint : null;
  // A server from before this list existed sends none: then only the living are shown
  const done = state?.zonesDone;
  once.run("waiting", `${world.map!.id}|${done?.length}|${state?.mapsCleared}`, () => {
    const over = new Set<number>(done ?? []);
    waiting = done ? (MAPS[world.map!.id].land?.zones ?? []).filter((_, i) => !over.has(i)).map((z) => ({ x: z.x + z.width / 2, y: z.y + z.height / 2 })) : [];
  });
  return {
    enemies: world.enemies.values(), players: world.players.values(), waiting,
    chests: [...world.chests.all.values()].filter((c) => !c.opened),
    stages: [...world.bosses.stages.values()].filter((s) => s.status === "idle"),
    exit: exit ? { x: exit.x + exit.width / 2, y: exit.y + exit.height / 2 } : null,
  };
}

/** From this far a stage shows where it is; further off only the minimap does. */
const STAGE_SEEN = 1500;
/** The way to elites and bosses, then to the ship out. */
function guides(state: any): Guide[] {
  const out: Guide[] = [];
  const a = world.players.get(session.id);
  for (const s of world.bosses.stages.values()) if (a && s.status === "idle" && Math.hypot(s.x - a.x, s.y - a.y) < STAGE_SEEN) out.push({ x: s.x, y: s.y, icon: "boss", label: s.summon ? "World boss" : "Boss", color: "#ff5a4a", above: s.progress > 0 ? undefined : 40 });
  for (const e of world.enemies.values()) if (e.figure.boss) out.push({ x: e.x, y: e.y, icon: "boss", label: "Boss", color: "#ff5a4a" });
  for (const e of world.enemies.values()) if (e.elite) out.push({ x: e.x, y: e.y, icon: "skull", label: "Elite", color: "#ff8a1f" });
  for (const [pid, p] of world.players) if (p.knocked && pid !== session.id) out.push({ x: p.x, y: p.y, icon: "aegis", label: `${p.name || "Teammate"}${p.state?.aegisEndsAt || !p.state?.downUntil ? "" : `: ${Math.max(0, Math.ceil((p.state.downUntil - serverNow()) / 1000))} s`}`, color: "#ffd23f", above: p.state?.aegisEndsAt ? undefined : 96 });
  // Nobody left around here: the way to the next ones
  if (a && !out.length && world.map?.id !== "lobby" && !state?.exitUnlocked && waiting.length && !world.nearest(a.x, a.y, 800, true)) {
    const far = (z: { x: number; y: number }) => Math.hypot(z.x - a.x, z.y - a.y);
    const z = waiting.reduce((p, q) => (far(q) < far(p) ? q : p));
    out.push({ ...z, icon: "skull", label: "Enemies", color: "#fff3dc" });
  }
  const exit = world.map?.data.exitPoint;
  if (exit && state?.exitUnlocked && world.map?.id !== "lobby") out.push({ x: exit.x + exit.width / 2, y: exit.y + exit.height / 2, icon: "ship", label: "Board ship", color: "#8bf05a", above: 190 });
  return out;
}

// ---------------------------------------------------------------- start

/** Only what the lobby shows. Each map is loaded on the way there, and the last one thrown away. */
async function start(): Promise<void> {
  await load(demo ? 0.15 : 0.9, 2);
  // ?demo is the first map, ?demo=breach or ?demo=sump another
  const at = demo ? demoMapId() : "lobby";
  const font = document.fonts.load("20px Bangers");
  await world.preloadLobby();
  await font;
  if (at !== "lobby") session.adopt(new DemoRoom(at));
  await enterMap(at);
  requestAnimationFrame(frame);
}
start().catch((e) => {
  console.error(e);
  failed();
  hud.toast(`Could not load the game: ${(e as Error).message}`, "bad");
});
// Handy in the console, and used by the checks in docs/THREE_CLIENT.md.
Object.assign(window, { warden: { stage, world, session, VIEW_HEIGHT } });
