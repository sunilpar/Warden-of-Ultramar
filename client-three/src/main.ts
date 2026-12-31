import "@fontsource/bangers/400.css";
import "./style.css";
import { LOBBY_MAP_DATA, LOBBY_MULTIPLAYER_POLYGON, LOBBY_PLAY_POLYGON } from "@client/maps/lobbyMapData";
import { clampToWorld, moveCircleWithCollision, type CircleGrid } from "@client/maps/movement";
import { getSkillTargeting } from "@client/config/targeting";
import { MovementPredictor, nextInputTick } from "@client/systems/prediction";
import { DemoRoom, demoMapId } from "./demo";
import { loadActors, portrait, typeOf, type Actor } from "./game/actors";
import { World } from "./game/world";
import { PHONE } from "./device";
import { BTN, eightWay, Pad, PadFocus, SLOT_BUTTONS, turnAim } from "./input/pad";
import { Touch } from "./input/touch";
import { loadout } from "./loadout";
import { VIEW_HEIGHT, VIEW_MAX, VIEW_PHONE } from "./look";
import { Session } from "./net/session";
import { collisionWorld, loadMap, MAPS, type MapId } from "./render/map";
import { Overlay, type Guide } from "./render/overlay";
import { Stage } from "./render/stage";
import { CardHands, freeSpot, keyCap, type Loot, type Where } from "./ui/cards";
import { DevMode } from "./ui/dev";
import { h, onPress, Once } from "./ui/dom";
import { Hud, slotReady } from "./ui/hud";
import { loadoutWindow } from "./ui/loadout";
import { Character, Dialogs, Inventory } from "./ui/panels";

const TICK = 1000 / 60;
const PLAYER_RADIUS = 10;
const PICKUP_RANGE = 170; // the server allows 180: a little slack for lag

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

const hands = new CardHands(ui, cardAt, lootAt, () => session.me, { drop, stash, preview: (from, to) => hud.preview(from, to), click: (on) => (on.kind === "inv" ? bag.choose(on.index) : on.kind === "ground" && stash(on.id)) });
function drop(from: Where, to: Where | null, x: number, y: number): void {
  const free = (w: Where) => !cardAt(w)?.skill;
  if (to?.kind === "inv" && to.index < 0) return hud.toast("Your inventory is full", "bad");
  if (from.kind === "ground") {
    if (to?.kind === "slot") session.send(11, { cardId: from.id, slot: to.index });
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
  session.send(17, { cardId: id, inv });
}
const overPanel = (x: number, y: number) => !!document.elementFromPoint(x, y)?.closest(".panel");
const hud = new Hud(ui, (i, e) => {
  // On a phone the slots are the attack buttons; with a window open they are cards to move
  if (e.pointerType === "touch" && !panelOpen()) { if (!blocked() && !deadShown) touch.press(i, e); }
  else hands.grab({ kind: "slot", index: i }, e.clientX, e.clientY);
});
const bag = new Inventory(ui, hands, (t, m) => session.send(t, m));
const sheet = new Character(ui, (t, m) => session.send(t, m), hands);
const dialogs = new Dialogs(ui);
const help = h("div", "help");
const reticle = h("div", "reticle");
/** From the player to the aim mark while a finger aims a card. */
const aimLine = h("div", "aim-line");
ui.append(help, aimLine, reticle);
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

const LOADOUT_SIGN = LOBBY_MAP_DATA.interactiveObjects.find((o) => o.properties.includes("loadout"));
const signs = ([["Play", LOBBY_PLAY_POLYGON, play, "A"], ["Co-op", LOBBY_MULTIPLAYER_POLYGON, coop, "Y"], ["Load out", LOADOUT_SIGN, pickCards, "X"]] as const).flatMap(([label, zone, run, btn]) => {
  if (!zone) return [];
  const el = h("div", "sign", keyCap("", btn), label);
  el.hidden = true;
  onPress(el, () => void run());
  ui.append(el);
  return [{ el, box: zone.bbox, run }];
});

world.onElite = (e) => {
  hud.introduce(portrait(typeOf(e.typeId)), e);
};
world.onEliteDown = () => hud.toast("Elite down. The exit is open.", "good");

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
session.onRoom = (room) => {
  predictor.reset();
  room.onMessage("mapStatOffer", (m) => dialogs.offers(m, (index) => session.send(20, { index })));
  room.onMessage("mapStatPicked", () => dialogs.close("offers"));
  room.onMessage("mapStatCancelled", () => dialogs.close("offers"));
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

async function enterMap(id: MapId): Promise<void> {
  if (loading) return;
  loading = true;
  const first = !world.map;
  if (!first) await fadeTo(1);
  await world.setMap(id);
  const data = MAPS[id].data;
  grid = collisionWorld(data);
  predictor.reset();
  const me = session.me;
  const at = me?.currentMapId === id ? me : data.spawnPoint;
  const a = world.players.get(session.id) ?? world.addPlayer(session.id, at.x, at.y);
  a.hitSeq = me?.hitSeq ?? 0;
  place(a, at.x, at.y);
  stage.setZoom(id === "lobby" ? VIEW_MAX : PHONE ? VIEW_PHONE : VIEW_HEIGHT);
  stage.follow(a.x, a.y, 1, true);
  deadShown = false;
  bag.toggle(false);
  sheet.toggle(false);
  help.remove();
  ui.prepend(help); // restarts its fade
  help.replaceChildren(
    h("div", "for-keys", id === "lobby" ? "WASD to walk. Click a sign, or press Enter to play.\nLoad out: pick your starter cards\nL style" : "WASD move, mouse to aim\nHover loot to read it, right click to take it\nE pick up card\nI inventory, C character\nWheel zoom, L style"),
    h("div", "for-pad", id === "lobby" ? "Left stick to walk\nA play, Y co-op, X load out" : "Left stick move, right stick aim\nA pick up card\nMenu inventory, View character"),
    h("div", "for-touch", id === "lobby" ? "Left thumb to walk. Tap a sign\nSpread two fingers for full screen, pinch to leave it" : "Tap a card to use it on whoever you walk towards\nOr hold it, drag to aim and let go\nTap loot to take it, or drag it to a card"));
  loading = false;
  void fadeTo(0);
  if (id !== "lobby") hud.chapter(demo ? "Demo" : `Run · ${(session.room?.state.mapsCleared ?? 0) + 1}`, MAPS[id].name);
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

const blocked = () => !!dialogs.open && dialogs.open !== "style";
const typing = (e: Event) => e.target instanceof HTMLInputElement && e.target.type !== "range";

addEventListener("keydown", (e) => {
  if (typing(e)) return;
  if (e.code === "Space" || e.code === "Tab") e.preventDefault();
  if (e.repeat) return;
  down.add(e.code);
  if (e.code === "Escape") { dialogs.open && dialogs.open !== "death" ? dialogs.close() : bag.back() || closePanels(); }
  if (e.code === "KeyL") dialogs.style();
  if (e.code === "F9") { e.preventDefault(); dev.toggle(); }
  if (e.code === "KeyH" && dev.on) dev.setBoxes();
  if (blocked()) return;
  const inLobby = world.map?.id === "lobby";
  if (inLobby) { if (e.code === "Enter") void play(); return; }
  if (e.code === "KeyI") bag.toggle();
  if (e.code === "KeyC") sheet.toggle();
  if (e.code === "KeyE") pickUp();
  if (e.code === "Digit0") session.send(9, {});
  if (e.code in SLOT_KEYS) cast(SLOT_KEYS[e.code], true);
});
addEventListener("keyup", (e) => down.delete(e.code));
addEventListener("blur", () => { down.clear(); mouse.held.clear(); });
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener("pointerup", (e) => mouse.held.delete(e.button));
game.addEventListener("wheel", (e) => stage.zoom(Math.sign(e.deltaY) * 40), { passive: true });
game.addEventListener("pointerdown", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  if (blocked()) return;
  if (e.pointerType === "touch" && !panelOpen() && !deadShown && touch.walk(e)) return;
  if (world.map?.id === "lobby") {
    const sign = signAt();
    if (sign) void sign.run();
    return;
  }
  if (e.pointerType === "touch") {
    const under = lootAt(e.clientX, e.clientY);
    if (under?.near) hands.grab({ kind: "ground", id: under.id }, e.clientX, e.clientY);
    else if (panelOpen()) closePanels();
    else if (under?.far) hud.toast("Move closer to pick it up");
    return;
  }
  if (e.button !== 0 && e.button !== 2) return;
  // Loot only takes the click once its description is up, so shots over it still go off
  const loot = hands.loot && lootAt(mouse.x, mouse.y)?.id === hands.loot ? lootInfo(hands.loot) : null;
  if (loot && !loot.near) return hud.toast("Move closer to pick it up");
  if (loot) return e.button === 2 ? stash(loot.id) : hands.grab({ kind: "ground", id: loot.id }, e.clientX, e.clientY);
  // Like a web popup: a click beside the window closes it, and does not shoot
  if (panelOpen()) return closePanels();
  mouse.held.add(e.button);
  cast(e.button === 0 ? 0 : 1, true);
});

function signAt() {
  const [x, y] = stage.toWorld(mouse.x, mouse.y);
  return signs.find(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height);
}
/** A card on the ground: where it is on screen, and whether it is close enough to take. */
function lootInfo(id: string): Loot | null {
  const me = world.players.get(session.id);
  const c = world.cards.get(id);
  if (!c) return null;
  const [x, y] = stage.toScreen(c.x, c.y - 24);
  const far = !me || Math.hypot(me.x - c.x, me.y - c.y) > PICKUP_RANGE;
  return { id, x, y, far, near: !far && (c.state.pickupLockUntil ?? 0) < Date.now() };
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
    if (off >= d) continue;
    d = off;
    best = id;
  }
  return best ? lootInfo(best) : null;
}
/** The closest card within reach, and how far it is. */
function nearestLoot(): { id: string; distance: number } | null {
  const at = world.players.get(session.id);
  let best = "";
  let distance = PICKUP_RANGE;
  if (at) for (const [id, c] of world.cards) {
    const q = Math.hypot(at.x - c.x, at.y - c.y);
    if (q < distance && (c.state.pickupLockUntil ?? 0) < Date.now()) { distance = q; best = id; }
  }
  return best ? { id: best, distance } : null;
}
/** E: straight into an empty slot if there is one, else into the bag. */
function pickUp(): void {
  const best = nearestLoot();
  if (!best) return;
  const slot = [0, 1, 2, 3, 4].find((i) => !session.me?.equippedSlots?.[i]?.skill);
  if (slot !== undefined) session.send(11, { cardId: best.id, slot });
  else stash(best.id);
}

function cast(i: number, pressed: boolean, toward = padAim): void {
  const me = session.me;
  const a = world.players.get(session.id);
  const skill = me?.equippedSlots?.[i]?.skill;
  if (!a || !skill || hands.dragging) return;
  const now = performance.now();
  if (!slotReady(me, i)) { if (pressed) hud.deny(i); return; }
  if (now - lastSend[i] < 120) return;
  lastSend[i] = now;
  const [x, y] = stage.toWorld(mouse.x, mouse.y);
  const angle = getSkillTargeting(skill) === "self" ? 0 : pad.using || touch.using ? toward : Math.atan2(y - a.y, x - a.x);
  session.send(1, { slot: i, angle });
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

  if (pad.aim) padAim = turnAim(padAim, pad.aim, dt);
  else if (pad.move.x || pad.move.y) padAim = turnAim(padAim, pad.move, dt);
  padReach += ((pad.aim ? 85 + 65 * Math.min(1, Math.hypot(pad.aim.x, pad.aim.y)) : 100) - padReach) * (1 - Math.exp(-7 * dt));
  const a = world.players.get(session.id);
  if (a && pad.aim && !deadShown) {
    a.face(padAim);
    aimUntil = performance.now() + 120;
  }
  SLOT_BUTTONS.forEach((b, i) => { if (pad.held(b)) cast(i, pad.pressed(b)); });
  if (pad.take(BTN.A)) {
    const loot = nearestLoot();
    if (loot) stash(loot.id);
  }
}

/** How far a phone looks for somebody to aim at, world units. */
const AUTO_AIM = 430;
/** A finger is aiming a card. */
let aiming = false;
function touchFrame(dt: number): void {
  if (pad.using) touch.use(false);
  hud.raise(touch.using ? touch.holding : -1);
  if (!touch.using) return;
  if (blocked() || loading || deadShown || panelOpen()) return touch.release();
  const a = world.players.get(session.id);
  if (!a || world.map?.id === "lobby") return;
  const angle = (v: { x: number; y: number }) => Math.atan2(v.y, v.x);
  const skillOf = (slot: number) => session.me?.equippedSlots?.[slot]?.skill;
  // The walking stick aims: at whoever is that way, else the nearest, else straight ahead
  const move = touch.move.x || touch.move.y ? touch.move : null;
  const foe = world.nearest(a.x, a.y, AUTO_AIM, true, move);
  const auto = foe ? Math.atan2(foe.y - a.y, foe.x - a.x) : move ? angle(move) : padAim;
  for (const { slot, aim } of touch.take()) {
    // A dash that is not aimed is the dodge: it goes where the thumb walks
    cast(slot, true, aim ? angle(aim) : move && skillOf(slot) === "dash" ? angle(move) : auto);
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
function padMenu(box: HTMLElement, now: number): void {
  const dialog = blocked();
  const step = pad.step(now);
  const equipping = !dialog && bag.busy;
  if (step && equipping) bag.slide(step.x);
  else if (step) focus.move(box, step.x, step.y);
  const on = focus.current(equipping ? null : box);
  // A window that pops up mid-fight must not be answered by a button already in use
  if (dialog && now - dialogSince < 450) return;
  if (pad.take(BTN.A)) {
    if (equipping) bag.confirm();
    else if (on?.dataset.inv) { bag.choose(+on.dataset.inv); focus.jump("Equip"); }
    else if (on instanceof HTMLInputElement) on.focus();
    else on?.click();
  } else if (pad.take(BTN.B)) {
    if (dialog) { if (dialogs.open === "coop" || dialogs.open === "loadout") dialogs.close(); }
    else if (!bag.back()) closePanels();
  }
}

let lookedAt = 0;
/** Tooltip, aim mark and highlighted loot. */
function pointAtThings(): void {
  const a = world.players.get(session.id);
  const fighting = (pad.using || touch.using) && !!a && world.map?.id !== "lobby" && !blocked() && !deadShown && !panelOpen();
  reticle.classList.toggle("on", fighting);
  aimLine.classList.toggle("on", fighting && touch.using && aiming);
  if (hands.read) return; // a finger holds a description open
  if (!pad.using && !touch.using) {
    // Asking the page what is under the mouse is slow: 25 times a second is plenty while nothing is shown
    const now = performance.now();
    if (hands.loot || now - lookedAt > 40) { lookedAt = now; hands.hover(mouse.x, mouse.y, mouse.held.size > 0); }
  }
  else if (fighting) {
    const loot = touch.using && aiming ? null : nearestLoot(); // nothing in the way of an aimed shot
    // In full under a finger or beside the player's feet, only a label from further away
    if (hands.touching) hands.showLoot(lootInfo(hands.touching));
    else hands.showLoot(loot && lootInfo(loot.id), touch.using || (!!loot && loot.distance > 70));
    const [x, y] = stage.toScreen(a.x + Math.cos(padAim) * padReach, a.y + Math.sin(padAim) * padReach);
    reticle.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    if (touch.using && aiming) {
      const [fx, fy] = stage.toScreen(a.x, a.y);
      aimLine.style.transform = `translate(${fx.toFixed(1)}px, ${fy.toFixed(1)}px) rotate(${Math.atan2(y - fy, x - fx).toFixed(3)}rad) scaleX(${(Math.hypot(x - fx, y - fy) / 100).toFixed(3)})`;
    }
  } else {
    const on = pad.using && !blocked() && bag.open && bag.focusBox === bag.el ? focus.current(bag.el) : null;
    if (on?.dataset.inv) hands.showBeside(on, cardAt({ kind: "inv", index: +on.dataset.inv }));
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
  const speed = me?.moveSpeed > 0 ? me.moveSpeed : 120;
  dx = (dx / len) * speed * (TICK / 1000);
  dy = (dy / len) * speed * (TICK / 1000);
  const data = world.map!.data;
  const moved = moveCircleWithCollision(pos.x, pos.y, dx, dy, PLAYER_RADIUS, grid!);
  const next = clampToWorld(moved.x, moved.y, data.widthPx, data.heightPx);
  [pos.px, pos.py, pos.x, pos.y] = [pos.x, pos.y, next.x, next.y];
  a.moving = !!(dx || dy);
  if ((dx || dy) && performance.now() > aimUntil) a.face(Math.atan2(dy, dx));
  predictor.record(input.tick, pos.x, pos.y);
  session.send(0, input);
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

function frame(now: number): void {
  requestAnimationFrame(frame);
  if (++skip < stage.pace) return;
  skip = 0;
  const ms = Math.min(250, now - last);
  last = now;
  dev.frame(ms, now);
  if (!world.map) return;
  const dt = ms / 1000;
  const me = session.me;
  const id = session.id;

  padFrame(now, dt);
  touchFrame(dt);

  // The server moves us between maps; the picture follows.
  const target = (me?.currentMapId ?? "lobby") as MapId;
  if (!loading && target !== world.map.id && session.room && me) {
    const died = target === "lobby" && world.map.id !== "lobby";
    if (!died) void enterMap(target);
    else if (!deadShown) {
      deadShown = true;
      const a = world.players.get(id);
      if (a) { a.die(0); stage.splitPlates(1); stage.shake(0.6); }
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
  if (a && !loading && !deadShown) {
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
    stage.follow(a.x, a.y, dt);
    // Always report the Phaser view size, whatever the zoom: the server uses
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
  world.update(dt, Date.now(), id);
  stage.update(dt, world.lights());
  stage.render();
  if (!loading && stage.fade === 0) stage.adapt(ms);
  overlay.draw(dt, world.bars(id), guides(state), dev.on ? (g) => dev.draw(g, { state, id }) : undefined);

  hud.update(me, state ?? {}, state?.players ? [...world.players].map(([pid, p]) => ({ id: pid, p: p.state ?? {} })) : [], id, world.map.id);
  if (a && world.map.id !== "lobby") hud.minimap.draw(now, a, world.enemies.values(), world.players.values());
  bag.update(me);
  sheet.update(me);
  pointAtThings();
  drawSigns();
  if (me) {
    const lvl = me.level;
    once.run("level", lvl, () => { if (lvl > 1 && a && lvl > seenLevel && seenLevel > 0) levelUp(a); seenLevel = lvl; });
    once.run("grace", state.spawnGraceUntil > Date.now() ? Math.ceil((state.spawnGraceUntil - Date.now()) / 1000) : 0, () => {
      const s = Math.ceil((state.spawnGraceUntil - Date.now()) / 1000);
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
    const at = stage.toScreen(s.box.x + s.box.width / 2, s.box.y);
    const x = Math.min(stage.width - 90, Math.max(90, at[0]));
    const y = Math.min(stage.height - 24, Math.max(110, at[1]));
    s.el.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${y.toFixed(1)}px - 100%)`;
    s.el.classList.toggle("hot", s === hot);
  }
}

/** The way to the elite, then to the ship out. */
function guides(state: any): Guide[] {
  const out: Guide[] = [];
  for (const e of world.enemies.values()) if (e.elite) out.push({ x: e.x, y: e.y, icon: "skull", label: "Elite", color: "#ff8a1f" });
  const exit = world.map?.data.exitPoint;
  if (exit && state?.exitUnlocked && world.map?.id !== "lobby") out.push({ x: exit.x + exit.width / 2, y: exit.y + exit.height / 2, icon: "ship", label: "Board ship", color: "#8bf05a", above: 190 });
  return out;
}

// ---------------------------------------------------------------- start

/** Everything the run needs is made ready here, so nothing has to load while playing. */
async function start(): Promise<void> {
  const note = document.getElementById("loading")!;
  const say = (text: string) => { note.textContent = text; return new Promise((r) => setTimeout(r, 30)); };
  await say("Mustering the figures…");
  // The ground's shaders take longest to build: begin now. Both maps use the same ones
  void loadMap("cinder").then((m) => m.compile?.(stage.renderer));
  await Promise.all([loadActors(stage.renderer), document.fonts.load("20px Bangers")]);
  await say("Inking the effects…");
  await world.preload();
  await hud.rehearse(portrait("orck"));
  // ?demo is the first map, ?demo=breach or ?demo=sump another
  const demoMap = demo ? demoMapId() : "lobby";
  if (demoMap !== "lobby") session.adopt(new DemoRoom(demoMap));
  stage.fade = 1;
  for (const id of new Set<MapId>([demoMap, "cinder", "breach"])) {
    await say(`Painting ${MAPS[id].name}…`);
    await world.prepareMap(id);
  }
  await enterMap(demoMap);
  document.getElementById("loading")?.remove();
  requestAnimationFrame(frame);
}
start().catch((e) => {
  console.error(e);
  document.getElementById("loading")?.remove();
  hud.toast(`Could not load the game: ${(e as Error).message}`, "bad");
});
// Handy in the console, and used by the checks in docs/THREE_CLIENT.md.
Object.assign(window, { warden: { stage, world, session, VIEW_HEIGHT } });
