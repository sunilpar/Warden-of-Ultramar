import * as THREE from "three";
import { RARITY_COLORS, SKILL_CARDS, type Rarity } from "../config/skillDefs";
import { ICON } from "../ui/icons";
import type { SpriteArt } from "./sprite";

/**
 * Cards on the ground are some 40 pixels tall. The real paintings turn to noise at that size, so
 * loot has its own drawing: a border in the colour of its rarity and one bold sign for the skill.
 */
const SIGNS: Record<string, string> = {
  bolter: "M2 4.500h11c5 0 9 1.800 9 3s-4 3-9 3H2zM2 13.500h11c5 0 9 1.800 9 3s-4 3-9 3H2z",
  claw: "M6.500 2C7 9 5.500 16 1.500 22 8 17.500 10.500 9.500 6.500 2zM14 2c.5 7-1 14-5 20C15.500 17.500 18 9.500 14 2zM21.500 2c.5 7-1 14-5 20 6.500-4.500 9-12.500 5-20z",
  slam: "M1 22L5 10l3.500 6L12 1l3.500 15L19 10l4 12z",
  pulse: "M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 3.600a7.400 7.400 0 1 1 0 14.800 7.400 7.400 0 0 1 0-14.800zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  shock: "M15 1L4 13.500h6.500L8 23l12-13.500h-7z",
  heal: "M8.500 2.500h7v6h6v7h-6v6h-7v-6h-6v-7h6z",
  dash: "M1.500 3.500h6L14 12l-6.500 8.500h-6L8 12zM11 3.500h6l6 8.500-6 8.500h-6l6.500-8.500z",
  vortex: "M12 1a11 11 0 0 1 11 11h-4a7 7 0 0 0-7-7zM23 14a11 11 0 0 1-11 9v-4a7 7 0 0 0 6.800-5zM10 23A11 11 0 0 1 1 12h4a7 7 0 0 0 5 6.700zM1 10a11 11 0 0 1 9-9v4.200A7 7 0 0 0 5.200 10zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  shield: "M12 1l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V4z",
  sword: "M22.500 1.500l-1.500 6-9.500 9.500 2 2-2 2-3-3-4.500 4.500-2.500-2.500L6 15.500l-3-3 2-2 2 2L16.500 3z",
  bash: "M10 1l8 2.700v6.600c0 5.400-3.500 9-8 11-4.500-2-8-5.600-8-11V3.700zM19.500 6l4 6-4 6z",
  servo: ICON.skull,
};
const SKILLS = Object.keys(SKILL_CARDS);
const RARITIES = Object.keys(RARITY_COLORS) as Rarity[];
const [W, H] = [64, 100];

let sheet: THREE.CanvasTexture | null = null;
function draw(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = W * SKILLS.length;
  c.height = H * RARITIES.length;
  const g = c.getContext("2d")!;
  const box = (x: number, y: number, inset: number, r: number, fill: string) => {
    g.beginPath();
    g.roundRect(x + inset, y + inset, W - inset * 2, H - inset * 2, r);
    g.fillStyle = fill;
    g.fill();
  };
  RARITIES.forEach((rarity, row) => SKILLS.forEach((skill, col) => {
    const [x, y] = [col * W, row * H];
    const color = new THREE.Color(RARITY_COLORS[rarity]);
    const css = (k: number, white = 0) => `rgb(${[color.r, color.g, color.b].map((v) => Math.round(255 * Math.min(1, v * k + white))).join()})`;
    box(x, y, 2, 11, "#140f1c");
    box(x, y, 5, 9, css(1, 0.08));
    box(x, y, 13, 4, css(0.2, 0.07));
    // One flat step of light, no texture
    g.save();
    g.beginPath();
    g.rect(x + 13, y + 13, W - 26, H - 26);
    g.clip();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + W, y);
    g.lineTo(x, y + H * 0.72);
    g.fillStyle = css(0.34, 0.1);
    g.fill();
    g.restore();
    const k = 1.7;
    g.save();
    g.translate(x + W / 2 - 12 * k, y + H / 2 - 12 * k);
    g.scale(k, k);
    const sign = new Path2D(SIGNS[skill] ?? SIGNS.shield);
    g.lineJoin = "round";
    g.lineWidth = 3.6;
    g.strokeStyle = "#140f1c";
    g.stroke(sign);
    g.fillStyle = "#fff3dc";
    g.fill(sign, "evenodd");
    g.restore();
  }));
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
}

/** The picture of a card on the ground, and where on its sheet it is. */
export function lootArt(skill: string, rarity: Rarity): { art: SpriteArt; col: number; row: number; cols: number; rows: number } {
  sheet ??= draw();
  return { art: { map: sheet, cell: [W, H], size: [21, 33], feet: 0 }, col: Math.max(0, SKILLS.indexOf(skill)), row: Math.max(0, RARITIES.indexOf(rarity)), cols: SKILLS.length, rows: RARITIES.length };
}
