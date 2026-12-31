/** Tiny element helper. Text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...children);
  return el;
}

export function button(label: string, cls: string, run: () => void): HTMLButtonElement {
  const b = h("button", cls, label);
  b.type = "button";
  onPress(b, () => { b.blur(); run(); });
  return b;
}

/**
 * Clicked, or tapped. Fingers are followed here, not left to `click`: a browser sends none while
 * another finger is down, nor for the first tap after a quick swipe.
 */
export function onPress(el: HTMLElement, run: () => void): void {
  let from: PointerEvent | null = null;
  el.addEventListener("pointerdown", (e) => { from = e.pointerType === "touch" ? e : null; });
  el.addEventListener("pointerup", (e) => {
    const tap = from?.pointerId === e.pointerId && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 12;
    from = null;
    if (tap && !(el as HTMLButtonElement).disabled) run();
  });
  el.addEventListener("click", (e) => { if ((e as PointerEvent).pointerType !== "touch") run(); });
}

/** Runs `draw` only when `key` changed since last time. */
export class Once {
  private keys = new Map<string, unknown>();
  run(name: string, key: unknown, draw: () => void): void {
    if (this.keys.get(name) === key) return;
    this.keys.set(name, key);
    draw();
  }
}
