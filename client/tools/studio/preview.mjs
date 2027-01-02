/** Contact sheet for quick looks: node tools/studio/preview.mjs out.png player sw:idle:0 w:walk:2 ... */
import sharp from "sharp";
import { openStudio } from "./browser.mjs";

const [out, name, ...shots] = process.argv.slice(2);
const studio = await openStudio();
try {
  const info = await studio.info(name);
  const { w, h } = info.view;
  const list = shots.length ? shots : ["sw:idle:0"];
  const cols = Math.min(list.length, Math.floor(1500 / w) || 1);
  const comp = [];
  for (const [k, s] of list.entries()) {
    const [dir, anim, i] = s.split(":");
    const px = await studio.frame(name, dir === "-" ? null : dir, anim, +i);
    comp.push({ input: px.subarray(0, w * h * 4), raw: { width: w, height: h, channels: 4 }, left: (k % cols) * w, top: Math.floor(k / cols) * h });
  }
  await sharp({ create: { width: cols * w, height: Math.ceil(list.length / cols) * h, channels: 4, background: "#8a8078" } }).composite(comp).png().toFile(out);
} finally {
  await studio.close();
}
