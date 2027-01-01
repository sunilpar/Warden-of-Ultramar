/**
 * Skill cards of this client.
 *   npm run cards               draw everything into art-src/cards.aseprite, then pack it
 *   npm run cards -- --pack     only pack, after editing art-src/cards.aseprite by hand
 *
 * The file has one frame per picture and a tag per skill: frame 1 is the base card, frame 2 the
 * upgraded one. Layers from back to front: backdrop, behind, subject, front. The last nine frames
 * (tag "rarity") are the metal borders. Packing gives public/ink/cards.webp, 9 columns x 5 rows:
 * card backs, borders, base cards, upgraded cards, the three newest. The first four rows follow client/src/config/skillDefs.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { readAse, writeAse } from "./studio/ase.mjs";
import { openStudio } from "./studio/browser.mjs";

const at = (p) => new URL(p, import.meta.url).pathname.replace(/^\/(\w:)/, "$1").replaceAll("%20", " ");
const SRC = at("../art-src/cards.aseprite");
const BACKS = at("../../client/public/assets/cards/cardSpritesheet128_200.png");
const SKILLS = ["bolter", "shield", "dash", "pulse", "vortex", "claw", "slam", "shock", "heal"]; // column order
// Added later. Their cards share the fifth row: base in columns 1 to 3, upgraded in 4 to 6
const MORE = ["sword", "bash", "servo"];
const LAYERS = ["backdrop", "behind", "subject", "front", "border"];
const [DW, DH] = [512, 800]; // drawn
const [AW, AH] = [384, 600]; // kept in the .aseprite
const [W, H] = [256, 400]; // in the game

if (!process.argv.includes("--pack")) {
  const studio = await openStudio();
  const cel = async (layer, b64) => ({ layer, x: 0, y: 0, w: AW, h: AH, px: await sharp(Buffer.from(b64, "base64"), { raw: { width: DW, height: DH, channels: 4 } }).resize(AW, AH).raw().toBuffer() });
  try {
    const [frames, tags] = [[], []];
    for (const name of [...SKILLS, ...MORE]) {
      tags.push({ name, from: frames.length, to: frames.length + 1 });
      for (const tier of [0, 1]) {
        const art = await studio.call("card", name, tier);
        frames.push({ ms: 600, cels: await Promise.all(LAYERS.slice(0, 4).map((l, i) => cel(i, art[l]))) });
      }
    }
    tags.push({ name: "rarity", from: frames.length, to: frames.length + 8 });
    for (let i = 0; i < 9; i++) frames.push({ ms: 600, cels: [await cel(4, await studio.call("cardFrame", i))] });
    writeFileSync(SRC, writeAse(AW, AH, LAYERS.map((name) => ({ name, visible: true })), tags, frames));
  } finally {
    await studio.close();
  }
}

const ase = readAse(readFileSync(SRC));
const png = (img) => img.png().toBuffer();
/** One frame flattened, visible layers only. */
async function flat(i, mask) {
  const cels = ase.frames[i].cels.filter((c) => ase.layers[c.layer].visible).sort((a, b) => a.layer - b.layer);
  // Aseprite trims cels, so each is first put back on a full page
  const pages = await Promise.all(cels.map(async (c) => {
    const page = Buffer.alloc(AW * AH * 4);
    for (let y = Math.max(0, -c.y); y < c.h && y + c.y < AH; y++) for (let x = Math.max(0, -c.x); x < c.w && x + c.x < AW; x++) c.px.copy(page, ((y + c.y) * AW + x + c.x) * 4, (y * c.w + x) * 4, (y * c.w + x) * 4 + 4);
    return { input: page, raw: { width: AW, height: AH, channels: 4 } };
  }));
  const full = await png(sharp({ create: { width: AW, height: AH, channels: 4, background: "#0000" } }).composite(mask ? [...pages, { input: mask, blend: "dest-in" }] : pages));
  return png(sharp(full).resize(W, H));
}
// The pictures lose their corners, so nothing shows outside the border
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${AW}" height="${AH}" viewBox="0 0 ${DW} ${DH}"><path d="M44 8H468L504 44V756L468 792H44L8 756V44z" fill="#fff"/></svg>`);
const tag = Object.fromEntries(ase.tags.map((t) => [t.name, t.from]));
const cells = [{ input: await png(sharp(BACKS).extract({ left: 0, top: 0, width: 9 * 128, height: 200 }).resize(9 * W, H, { kernel: "lanczos3" })), left: 0, top: 0 }];
for (let i = 0; i < 9; i++) {
  cells.push({ input: await flat(tag.rarity + i), left: i * W, top: H });
  for (const tier of [0, 1]) cells.push({ input: await flat(tag[SKILLS[i]] + tier, mask), left: i * W, top: (2 + tier) * H });
}
MORE.forEach((name, i) => [0, 1].forEach((tier) => cells.push({ name, tier, left: (i + tier * MORE.length) * W, top: 4 * H })));
for (const c of cells) if (c.name) c.input = await flat(tag[c.name] + c.tier, mask);
await sharp({ create: { width: 9 * W, height: 5 * H, channels: 4, background: "#0000" } }).composite(cells).webp({ quality: 93, alphaQuality: 100, smartSubsample: true, effort: 5 }).toFile(at("../public/ink/cards.webp"));
console.log("cards: done");
