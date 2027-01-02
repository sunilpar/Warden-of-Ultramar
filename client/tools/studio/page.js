import { drawHall } from "./hallpaint.js";
import { drawKeyArt } from "./keyart.js";
import { node, shoot } from "./kit.js";
import { FIGURES } from "./figures.js";
import { frame, scene } from "./cardpaint.js";
import { SUBJECTS } from "./cardmodels.js";

/** Screen directions the drawings are made for. Right-facing ones are mirrored in the game. */
const YAW = { s: -0.12, sw: -0.8, w: -1.42, nw: -2.3, n: Math.PI - 0.12 };

/** These play once, so t runs from 0 to 1; the others loop. */
const ONCE = /^(?:blade_|demon_)?(die|enter|shoot|slash|slam|cast|attack|hit|dash|sword|bash|halt|open|kneel|rise|pulse|phase|shock|servo|(form|shatter|bless)_(back|front))$/;

const built = {};
/** One frame, as base64 of colour then surface pixels. */
window.info = (name) => {
  const f = FIGURES[name];
  const m = (built[name] ??= f.make());
  return { ...f, make: undefined, anims: m.anims && Object.entries(m.anims).map(([k, [n]]) => [k, n]) };
};
const text = (bytes) => {
  let s = "";
  for (let k = 0; k < bytes.length; k += 32768) s += String.fromCharCode.apply(null, bytes.subarray(k, k + 32768));
  return btoa(s);
};
window.frame = (name, dir, anim, i) => {
  const f = FIGURES[name];
  const m = (built[name] ??= f.make());
  const turn = node(null, [0, 0, 0], [0, dir ? YAW[dir] : f.yaw ?? 0, 0]);
  turn.add(m.root);
  if (m.anims) {
    const [n, pose] = m.anims[anim];
    pose(ONCE.test(anim) ? i / Math.max(1, n - 1) : i / n, i);
  }
  const [c, d] = shoot(turn, f.light?.[anim] ? { ...f.view, ...f.light[anim] } : f.view);
  const all = new Uint8Array(c.length * 2);
  all.set(c);
  all.set(d, c.length);
  return text(all);
};
window.ready = true;
/** The 3D part of a skill card: name, 0 or 1 for the upgraded one. */
window.subject = (name, tier) => { const { root, view } = SUBJECTS[name](tier); return text(shoot(root, view)[0]); };
const pixels = (canvas) => text(canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data);
/** One skill card as separate layers, each 512 x 800. */
window.card = (name, tier) => {
  const { root, view } = SUBJECTS[name](tier);
  const px = shoot(root, view)[0];
  const c = document.createElement("canvas");
  [c.width, c.height] = [view.w, view.h];
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px), view.w, view.h), 0, 0);
  const s = scene(name, tier, c);
  return { backdrop: pixels(s.backdrop), behind: pixels(s.behind), subject: text(px), front: pixels(s.front) };
};
window.cardFrame = (i) => pixels(frame(i));
window.hall = drawHall;
window.keyArt = drawKeyArt;
