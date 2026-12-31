/**
 * The command hall: npm run lobby. Takes the hand-made "lobby tilesheet fi.png", repaints it four
 * times as large with inked edges (tools/studio/repaint.js), and letters the signs again so they are
 * sharp -> public/ink/tiles_lobby.webp. Nothing moves, so walls and signs stay where the map has them.
 */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { openStudio } from "./studio/browser.mjs";

const at = (p) => new URL(p, import.meta.url).pathname.replace(/^\/(\w:)/, "$1").replaceAll("%20", " ");
const [W, H, K] = [1088, 736, 4];
const studio = await openStudio();
let art;
try {
  art = Buffer.from(await studio.call("repaint", `data:image/png;base64,${readFileSync(at("../../client/public/assets/maps/map1/lobby tilesheet fi.png")).toString("base64")}`, K), "base64");
} finally {
  await studio.close();
}

// Old letters go under a strip of the panel's own colours, taken from a clear column: [x, y, w, h, clear x]
const cover = await Promise.all([[160, 91, 114, 23, 158], [184, 637, 90, 22, 180], [851, 637, 92, 22, 847], [508, 640, 76, 30, 504]].map(async ([x, y, w, h, clear]) => ({
  input: await sharp(art).extract({ left: clear * K, top: y * K, width: 3, height: h * K }).resize(w * K, h * K, { fit: "fill" }).png().toBuffer(), left: x * K, top: y * K,
})));
const word = (t, x, y, size, space) => `<g font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size}" letter-spacing="${space}" text-anchor="middle"><text x="${x}" y="${y + 0.9}" fill="#0a0716" stroke="#0a0716" stroke-width="2.6" stroke-linejoin="round">${t}</text><text x="${x}" y="${y}" fill="url(#gold)">${t}</text></g>`;
const signs = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * K}" height="${H * K}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="#fff6d0"/><stop offset=".52" stop-color="#ffd67a"/><stop offset=".56" stop-color="#e09a34"/><stop offset="1" stop-color="#ffdf90"/></linearGradient></defs>
${word("MULTIPLAYER", 219, 107.6, 13.4, 0.3)}${word("SETTINGS", 230, 653.5, 15.5, 0.6)}${word("LOADOUT", 897.5, 653.5, 15.5, 0.6)}${word("PLAY", 546, 665, 26, 1)}</svg>`;
await sharp(art).composite([...cover, { input: Buffer.from(signs), limitInputPixels: false }]).webp({ quality: 90, smartSubsample: true }).toFile(at("../public/ink/tiles_lobby.webp"));
console.log(`lobby: ${W * K}x${H * K}`);
