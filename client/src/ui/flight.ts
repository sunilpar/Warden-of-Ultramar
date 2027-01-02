/**
 * Cards glide from where they were to where they land. The server decides where
 * that is, so this only watches: a card that left one place and turned up in
 * another a moment later is taken to be the same one.
 */
const KEEP = 700; // ms
interface Left { key: string; rect: DOMRect; at: number; pinned: boolean }
let left: Left[] = [];
let arrived: HTMLElement[] = [];

const add = (key: string, rect: DOMRect, pinned: boolean) => {
  const now = performance.now();
  left = left.filter((l) => now - l.at < KEEP);
  left.push({ key, rect, at: now, pinned });
};

/** Let go by hand here: this beats the slot it was taken from. */
export function pin(key: string, rect: DOMRect): void { add(key, rect, true); }

/** Call just before a card element goes away. */
export function leave(card: HTMLElement): void {
  const rect = card.getBoundingClientRect();
  if (rect.width && card.dataset.key) add(card.dataset.key, rect, false);
}

/** Call after a card element is in place. */
export function arrive(card: HTMLElement): void {
  arrived.push(card);
  // The place it came from may be redrawn later in this same frame
  if (arrived.length === 1) queueMicrotask(land);
}

function land(): void {
  const cards = arrived;
  arrived = [];
  const now = performance.now();
  for (const el of cards) {
    const to = el.getBoundingClientRect();
    if (!to.width) continue;
    const from = left.filter((l) => l.key === el.dataset.key && now - l.at < KEEP).sort((a, b) => +b.pinned - +a.pinned)[0];
    if (!from) {
      el.animate([{ scale: 0.6 }, { scale: 1.08 }, { scale: 1 }], { duration: 200, easing: "ease-out" });
      continue;
    }
    // A pinned card also left its old slot: that one is used up too
    left = left.filter((l) => l !== from && !(from.pinned && l.key === from.key));
    const x = from.rect.left + from.rect.width / 2 - to.left - to.width / 2;
    const y = from.rect.top + from.rect.height / 2 - to.top - to.height / 2;
    if (Math.hypot(x, y) < 3) continue;
    const box = el.parentElement!;
    box.classList.add("landing");
    el.animate([{ translate: `${x}px ${y}px`, scale: from.rect.width / to.width }, { translate: "0 0", scale: 1 }], { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" })
      .onfinish = () => box.classList.remove("landing");
  }
}
