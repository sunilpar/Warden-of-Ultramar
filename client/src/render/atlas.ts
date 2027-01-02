import * as THREE from "three";
import { PHONE } from "../device";
import type { SpriteArt } from "./sprite";

/** One drawing in a sheet: x, y, width, height, then its ground point from the left and top. */
export type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];

/** World units per studio unit. Every figure uses it, so sizes stay in proportion. */
const UNIT = 40;

export interface Atlas {
  art: SpriteArt;
  frames: Record<string, Frame[]>;
}

async function halfOf(blob: Blob): Promise<ImageBitmapOptions> {
  const full = await createImageBitmap(blob);
  const size = { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: "medium" as const };
  full.close();
  return size;
}

const early = new Map<string, Promise<Blob>>();
/** Fetch files ahead of time, one after the other and behind everything else. They are only unpacked when they are needed. */
export async function fetchAhead(names: readonly string[], go: () => boolean): Promise<void> {
  for (const name of names) for (const url of [`/ink/${name}.webp`, `/ink/${name}.data.webp`]) {
    if (!go()) return;
    if (cache.has(name) || early.has(url)) continue;
    const file = fetch(url, { priority: "low" } as RequestInit).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(url))));
    early.set(url, file);
    await file.catch(() => early.delete(url));
  }
}
async function fetchSheet(url: string): Promise<Blob> {
  const file = early.get(url);
  early.delete(url);
  if (file) try { return await file; } catch { /* ask again */ }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} is missing. Run npm run figures in client/.`);
  return r.blob();
}

/** Sheets are large, so they are unpacked away from the main thread, already upside down as WebGL wants. */
async function loadSheet(url: string, half = PHONE): Promise<THREE.Texture> {
  const blob = await fetchSheet(url);
  const how: ImageBitmapOptions = { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" };
  // Phones cannot hold sheets this large. Frames are found by share of the sheet, so half size just works
  const image = half ? await createImageBitmap(blob, { ...how, ...(await halfOf(blob)) }) : await createImageBitmap(blob, how);
  const t = new THREE.Texture(image);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const cache = new Map<string, Promise<Atlas>>();
/** Sheets are made by `npm run figures`. */
export function loadAtlas(name: string): Promise<Atlas> {
  let a = cache.get(name);
  if (!a) {
    a = (async () => {
      const [info, map, data] = await Promise.all([
        fetch(`/ink/${name}.json`).then((r) => {
          if (!r.ok) throw new Error(`/ink/${name}.json is missing. Run npm run figures in client/.`);
          return r.json() as Promise<{ width: number; height: number; ppu: number; frames: Record<string, Frame[]> }>;
        }),
        loadSheet(`/ink/${name}.webp`),
        loadSheet(`/ink/${name}.data.webp`),
      ]);
      // Mipmaps keep the ink clean when figures are small on screen.
      map.generateMipmaps = true;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.anisotropy = 4;
      map.needsUpdate = true;
      const unit = UNIT / info.ppu;
      return { frames: info.frames, art: { map, data, sheet: [info.width, info.height], unit, cell: [1, 1], size: [unit, unit], feet: 0 } };
    })();
    cache.set(name, a);
    a.catch(() => cache.delete(name)); // a lost connection: the next try starts afresh
  }
  return a;
}
/** Forget a sheet and free its place on the graphics card. */
export function dropAtlas(name: string): void {
  void cache.get(name)?.then(({ art }) => { art.map.dispose(); art.data!.dispose(); }, () => {});
  cache.delete(name);
}

/** A frame as a picture for the HUD. */
export function framePicture(atlas: Atlas, name: string, i = 0): HTMLCanvasElement {
  const [x, y, w, h] = atlas.frames[name][i];
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const sheet = atlas.art.map.image as ImageBitmap;
  const k = sheet.width / atlas.art.sheet![0];
  ctx.scale(1, -1);
  ctx.drawImage(sheet, x * k, sheet.height - (y + h) * k, w * k, h * k, 0, -h, w, h);
  return c;
}
