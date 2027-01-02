/**
 * The lobby: npm run lobby. Draws the embarkation deck modelled in tools/studio/hall.js as one large
 * picture -> public/ink/hall.webp, cuts out what people can stand behind -> hall.over.webp, and writes
 * walls, signs, lamps and cut-outs -> maps/volcano/hall.json for the client and the server.
 * Also the picture of the loading screen (tools/studio/keyart.js) -> public/ink/loading.webp.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { openStudio } from "./studio/browser.mjs";

const at = (p) => new URL(p, import.meta.url).pathname.replace(/^\/(\w:)/, "$1").replaceAll("%20", " ");
const K = 2; // picture pixels per world unit
const [T, COLS, ROWS] = [16, 104, 60];
/** The server moves the middle of a body; its feet are this much lower. */
const FEET = 34;

const studio = await openStudio();
const font = readFileSync(at("../node_modules/@fontsource/bangers/files/bangers-latin-400-normal.woff")).toString("base64");
let art, cover;
try {
  art = await studio.call("hall", font, K);
  cover = await studio.call("keyArt", font);
} finally {
  await studio.close();
}
await Promise.all([
  sharp(Buffer.from(cover, "base64")).removeAlpha().webp({ quality: 84 }).toFile(at("../public/ink/loading.webp")),
  sharp(Buffer.from(art.full, "base64")).removeAlpha().webp({ quality: 88, smartSubsample: true }).toFile(at("../public/ink/hall.webp")),
  sharp(Buffer.from(art.atlas, "base64"), { raw: { width: art.aw, height: art.ah, channels: 4 } }).webp({ quality: 88, smartSubsample: true }).toFile(at("../public/ink/hall.over.webp")),
]);

// A cell is a wall when something solid covers a good part of it
const walk = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => {
  const [x, y] = [c * T, r * T + FEET];
  const covers = ([x0, y0, x1, y1]) => Math.max(0, Math.min(x1, x + T) - Math.max(x0, x)) * Math.max(0, Math.min(y1, y + T) - Math.max(y0, y)) > T * T * 0.4;
  return art.solids.some(covers) || y + T > ROWS * T ? "1" : "0";
}).join(""));

const map = {
  id: "hall", name: "Lobby", tileSize: T, cols: COLS, rows: ROWS,
  spawn: { x: 832, y: 652 }, exit: { x: 0, y: 0, width: 0, height: 0 },
  walk, sight: walk.map(() => "0".repeat(COLS)), props: [], zones: [],
  // Where a click counts, as [x, y, w, h], and where the button's name is shown
  signs: {
    play: { at: [832, 562], zones: [[690, 170, 480, 330]] },
    coop: { at: [360, 646], zones: [[245, 375, 240, 235], [145, 120, 355, 215]] },
    loadout: { at: [1310, 452], zones: [[1195, 60, 245, 335]] },
  },
  lamps: art.lamps, fires: [[528, 560], [1136, 530], [528, 800], [1136, 820]], over: art.cuts, sheet: [art.aw, art.ah], scale: K,
};
const json = JSON.stringify(map).replace(/("walk"|"sight"|"signs"|"lamps"|"fires"|"over"|"props"|"zones"):/g, "\n$1:").replace(/","/g, '",\n"');
for (const side of ["client/src/maps", "server/src/config/maps"]) writeFileSync(at(`../../${side}/volcano/hall.json`), json + "\n");
console.log(`lobby: ${art.cuts.length} cut-outs, sheet ${art.aw}x${art.ah}`);
