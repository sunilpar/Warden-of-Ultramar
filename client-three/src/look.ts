/**
 * Every style setting in one place. The panel on the L key edits these live and
 * remembers them in the browser.
 */
export const LOOK_DEFAULTS = {
  outline: 1,
  hatching: 1,
  halftone: 1,
  impactFrames: 1,
  shake: 1,
  grade: 1,
};
export type Look = typeof LOOK_DEFAULTS;

const KEY = "warden.three.look";

function load(): Look {
  const look = { ...LOOK_DEFAULTS };
  // Full-screen flashes are off for people who ask their system for less motion.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    look.impactFrames = 0;
    look.shake = 0;
  }
  try {
    Object.assign(look, JSON.parse(localStorage.getItem(KEY) ?? "{}"));
  } catch {
    /* no storage: keep the defaults */
  }
  return look;
}

export const look: Look = load();

export function saveLook(): void {
  dispatchEvent(new Event("look")); // the painted ground has some of these settings in it
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    /* no storage */
  }
}

/** World units visible from top to bottom. The Phaser client shows 720. */
export const VIEW_HEIGHT = 540;
/** Closer on a small screen. */
export const VIEW_PHONE = 470;
/** The lobby, nearly all of it. */
export const VIEW_HALL = 860;
export const VIEW_HALL_PHONE = 760;
export const VIEW_MIN = 380;
export const VIEW_MAX = 720;

/** Animation and effects step at this rate while movement stays smooth. */
export const FX_FPS = 14;

export const INK = 0x140f1c;
