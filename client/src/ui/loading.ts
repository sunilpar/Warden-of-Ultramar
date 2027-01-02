import { PHONE } from "../device";

/** The screen over everything while the game gets ready: picture, bar and tips. Its look is in index.html. */
const TIPS = [
  "Pick your five starter cards at the Armoury before you deploy.",
  "Two elites, or any boss, and the ship takes you out.",
  "A dash carries you over lava, water and rock. So does a run behind the shield.",
  "Elites always drop a card. Everyone else is a coin flip.",
  "Dash makes you untouchable for a third of a second. Go through the claws, not around them.",
  "Slam travels through walls from level 5.",
  "Vortex pulls in your friends as well. Say sorry in advance.",
  "Heal reaches everyone near you from level 6. That includes the enemy.",
  "Every level heals you completely. Sometimes the best medicine is one more Tyranid.",
  "A card's rarity is its number of bonuses: common has none, legendary has four.",
  "The same skill fits in more than one slot. Two bolters are twice the bolter.",
  "A broken shield needs up to 30 seconds. Level it to get it back sooner.",
  "Tau and Necrons need to see you to shoot. Walls are free armour.",
  "Enemy attacks hit other enemies too. Stand in the right place and let them argue.",
  "Death takes you back to level 1. The Emperor protects, but not your cards.",
  "Bolter shots jump to a second target from level 3, and to four at level 10.",
  "Bleeding goes straight past a shield.",
  ...(PHONE
    ? ["Tap a card and the game aims for you. Hold and drag it to aim yourself.", "Tap loot to read it. Equip now puts it in your hand: tap the card it should replace.", "Gold on the minimap is a chest. Beat its guards, then walk over it.", "Spread two fingers for full screen, pinch to leave it."]
    : ["Hover over loot to read it, then E to take it or F to equip it.", "Gold on the minimap is a chest. Beat its guards, then walk over it.", "Press I for your bag and C for your character.", "A controller works too: right stick aims."]),
];

const el = document.getElementById("loading")!;
const bar = el.querySelector<HTMLElement>(".bar i")!;
const tip = el.querySelector<HTMLElement>(".tip-text")!;
const left = [...TIPS].sort(() => Math.random() - 0.5);
const next = () => {
  tip.textContent = left[0];
  left.push(left.shift()!);
  tip.classList.remove("in");
  void tip.offsetWidth;
  tip.classList.add("in");
};
next();
let turn = setInterval(next, 4500);
let hiding = 0;
let up = true;

/** Back over everything while a map loads. */
export function cover(): Promise<void> {
  if (!up) {
    up = true;
    clearTimeout(hiding);
    bar.style.transition = "none";
    bar.style.transform = "scaleX(0)";
    el.hidden = false;
    void el.offsetWidth;
    el.classList.remove("gone");
    next();
    turn = setInterval(next, 4500);
  }
  return new Promise((r) => setTimeout(r, 30)); // on screen before the work begins
}

/** Creep to `part` of the bar over about `seconds`. Resolves once that is on screen, before the work blocks the page. */
export function load(part: number, seconds: number): Promise<void> {
  // The bar moves on the graphics card's side, so it goes on while the page is busy
  bar.style.transition = `transform ${seconds}s cubic-bezier(0.15, 0.6, 0.4, 1)`;
  bar.style.transform = `scaleX(${part})`;
  return new Promise((r) => setTimeout(r, 30));
}

export async function loaded(): Promise<void> {
  if (!up) return;
  await load(1, 0.2);
  await new Promise((r) => setTimeout(r, 220));
  hide();
}
/** Out of the way at once, so an error message can be read. */
export function failed(): void { hide(); }
function hide(): void {
  up = false;
  clearInterval(turn);
  el.classList.add("gone");
  hiding = window.setTimeout(() => { el.hidden = true; }, 400);
}
