/** Just enough of the .aseprite format to write and read RGBA frames, layers and tags. */
import { deflateSync, inflateSync } from "node:zlib";

const u8 = (v) => Buffer.from([v & 255]);
const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b; };
const i16 = (v) => { const b = Buffer.alloc(2); b.writeInt16LE(v); return b; };
const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };
const str = (s) => Buffer.concat([u16(Buffer.byteLength(s)), Buffer.from(s)]);
const chunk = (type, ...parts) => { const d = Buffer.concat(parts); return Buffer.concat([u32(d.length + 6), u16(type), d]); };

/**
 * frames: [{ ms, cels: [{ layer, x, y, w, h, px }] }], layers: [{ name, visible }],
 * tags: [{ name, from, to }].
 */
export function writeAse(w, h, layers, tags, frames) {
  const out = frames.map((f, i) => {
    const chunks = [];
    if (i === 0) {
      for (const l of layers) chunks.push(chunk(0x2004, u16((l.visible ? 1 : 0) | 2), u16(0), u16(0), u16(0), u16(0), u16(0), u8(255), Buffer.alloc(3), str(l.name)));
      chunks.push(chunk(0x2018, u16(tags.length), Buffer.alloc(8), ...tags.flatMap((t) => [u16(t.from), u16(t.to), u8(0), u16(0), Buffer.alloc(6), Buffer.from([120, 160, 220]), u8(0), str(t.name)])));
    }
    for (const c of f.cels) chunks.push(chunk(0x2005, u16(c.layer), i16(c.x), i16(c.y), u8(255), u16(2), i16(0), Buffer.alloc(5), u16(c.w), u16(c.h), deflateSync(c.px, { level: 7 })));
    const body = Buffer.concat(chunks);
    return Buffer.concat([u32(body.length + 16), u16(0xf1fa), u16(chunks.length), u16(f.ms), u16(0), u32(chunks.length), body]);
  });
  const body = Buffer.concat(out);
  const head = Buffer.concat([u32(body.length + 128), u16(0xa5e0), u16(frames.length), u16(w), u16(h), u16(32), u32(1), u16(100), u32(0), u32(0), u8(0), Buffer.alloc(3), u16(0), u8(1), u8(1), i16(0), i16(0), u16(16), u16(16), Buffer.alloc(84)]);
  return Buffer.concat([head, body]);
}

export function readAse(buf) {
  const [count, w, h, depth] = [6, 8, 10, 12].map((o) => buf.readUInt16LE(o));
  if (buf.readUInt16LE(4) !== 0xa5e0 || depth !== 32) throw new Error("Expected an RGBA .aseprite file");
  const layers = [];
  const tags = [];
  const frames = [];
  let at = 128;
  for (let i = 0; i < count; i++) {
    const end = at + buf.readUInt32LE(at);
    const chunks = buf.readUInt32LE(at + 12) || buf.readUInt16LE(at + 6);
    const cels = [];
    let c = at + 16;
    for (let k = 0; k < chunks; k++) {
      const size = buf.readUInt32LE(c);
      const type = buf.readUInt16LE(c + 4);
      const d = c + 6;
      const text = (o) => buf.toString("utf8", o + 2, o + 2 + buf.readUInt16LE(o));
      if (type === 0x2004) layers.push({ name: text(d + 16), visible: !!(buf.readUInt16LE(d) & 1) });
      if (type === 0x2018) { let t = d + 10; for (let n = buf.readUInt16LE(d); n > 0; n--) { tags.push({ from: buf.readUInt16LE(t), to: buf.readUInt16LE(t + 2), name: text(t + 17) }); t += 19 + buf.readUInt16LE(t + 17); } }
      if (type === 0x2005) {
        const [layer, x, y, kind] = [buf.readUInt16LE(d), buf.readInt16LE(d + 2), buf.readInt16LE(d + 4), buf.readUInt16LE(d + 7)];
        if (kind === 1) cels.push({ ...frames[buf.readUInt16LE(d + 16)].cels.find((o) => o.layer === layer), x, y });
        else {
          const [cw, ch] = [buf.readUInt16LE(d + 16), buf.readUInt16LE(d + 18)];
          const raw = buf.subarray(d + 20, c + size);
          cels.push({ layer, x, y, w: cw, h: ch, px: kind === 2 ? inflateSync(raw) : raw });
        }
      }
      c += size;
    }
    frames.push({ ms: buf.readUInt16LE(at + 8), cels });
    at = end;
  }
  return { w, h, layers, tags, frames };
}
