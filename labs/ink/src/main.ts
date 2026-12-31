/**
 * Ink lab: the game's real map 1, player and enemies, with the ink look
 * switchable so each part can be judged on its own.
 *
 * Keys: 1 outline, 2 bands, 3 hatch, 4 edges, 0 everything off/on,
 *       WASD/arrows pan, +/- change actor count.
 * URL:  ?off (start raw), ?n=80 (actors), ?per-sprite (one filter per sprite,
 *       to compare cost), ?x=&y= (camera centre).
 */
import Phaser from "phaser";
import mapJson from "../../../client/src/maps/64Maps/BLmap1.json";
import tilesetJson from "../../../client/src/maps/64Maps/BLtileshet1.json";
import { Ink, inkRenderNodes, type InkOptions } from "./InkFilter";

const query = new URLSearchParams(location.search);

/** Starting recipe. The map art is already inked, so the ground gets very little. */
const ACTOR_INK: Required<InkOptions> = { outline: 2, bands: 5, hatch: 0.5, edge: 0 };
const GROUND_INK: Required<InkOptions> = { outline: 0, bands: 0, hatch: 0.25, edge: 0 };

const ACTORS = [
  { key: "player", url: "assets/waliking-sheet64.png", frame: 64, size: 64, end: 7 },
  { key: "tyranid", url: "assets/spriteSheetTRI64.png", frame: 64, size: 64, end: 3 },
  { key: "orck", url: "assets/skills/ocksSlamSheet.png", frame: 256, size: 80, end: 4 },
  { key: "tau", url: "assets/skills/tauShootSheet.png", frame: 256, size: 88, end: 5 },
  { key: "mechanicus", url: "assets/skills/mechshoot1-sheet.png", frame: 256, size: 88, end: 5 },
  { key: "caster", url: "assets/skills/pulseenemy-sheet.png", frame: 256, size: 88, end: 4 },
];

class InkLab extends Phaser.Scene {
  private actors!: Phaser.GameObjects.Layer;
  private groundInk!: Ink;
  private actorInks: Ink[] = [];
  private on = { outline: true, bands: true, hatch: true, edge: false };
  private label!: Phaser.GameObjects.Text;
  private keys!: Record<"W" | "A" | "S" | "D" | "UP" | "DOWN" | "LEFT" | "RIGHT", Phaser.Input.Keyboard.Key>;

  preload(): void {
    this.load.image("tiles", "assets/maps/map1/map_tileset_128.png");
    for (const a of ACTORS)
      this.load.spritesheet(a.key, a.url, { frameWidth: a.frame, frameHeight: a.frame });
  }

  create(): void {
    const world = this.cameras.main;

    // Phaser cannot follow an external tileset reference, so embed it here.
    const data = { ...mapJson, tilesets: [{ ...tilesetJson, firstgid: 1 }] };
    this.cache.tilemap.add("map1", { format: Phaser.Tilemaps.Formats.TILED_JSON, data });
    const map = this.make.tilemap({ key: "map1" });
    const tiles = map.addTilesetImage(tilesetJson.name, "tiles")!;
    const ground = this.add.layer();
    // The final `true` asks for a GPU layer: the whole map in one quad.
    for (const name of ["Base_tiles", "Obstacles"])
      ground.add(map.createLayer(name, tiles, 0, 0, true)!);

    this.actors = this.add.layer();
    for (const a of ACTORS)
      this.anims.create({
        key: a.key,
        frames: this.anims.generateFrameNumbers(a.key, { start: 0, end: a.end }),
        frameRate: 8,
        repeat: -1,
      });

    // One pass per layer, plus the optional per-sprite mode for comparison.
    ground.enableFilters();
    this.groundInk = new Ink(ground.filterCamera, world, GROUND_INK);
    ground.filters!.external.add(this.groundInk);
    if (!query.has("per-sprite")) {
      this.actors.enableFilters();
      const ink = new Ink(this.actors.filterCamera, world, ACTOR_INK);
      this.actors.filters!.external.add(ink);
      this.actorInks.push(ink);
    }

    world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    world.centerOn(Number(query.get("x") ?? 640), Number(query.get("y") ?? 420));
    this.setActorCount(Number(query.get("n") ?? 12));

    // HUD on its own camera, so no world filter can ever touch it.
    const ui = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.label = this.add.text(12, 12, "", {
      fontFamily: "monospace", fontSize: "14px", color: "#ffd23f", stroke: "#000", strokeThickness: 4,
    });
    world.ignore(this.label);
    ui.ignore([ground, this.actors]);

    this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as typeof this.keys;
    const names = ["outline", "bands", "hatch", "edge"] as const;
    this.input.keyboard!.on("keydown", (e: KeyboardEvent) => {
      const name = names[Number(e.key) - 1];
      if (name) this.on[name] = !this.on[name];
      if (e.key === "0") {
        const next = !names.some((n) => this.on[n]);
        for (const n of names) this.on[n] = next && n !== "edge";
      }
      if (e.key === "+" || e.key === "=") this.setActorCount(this.actors.length + 10);
      if (e.key === "-") this.setActorCount(Math.max(0, this.actors.length - 10));
      this.applyToggles();
    });
    if (query.has("off")) this.on = { outline: false, bands: false, hatch: false, edge: false };
    if (query.has("edge")) this.on.edge = true;
    this.applyToggles();
  }

  private setActorCount(count: number): void {
    while (this.actors.length > count) this.actors.last!.destroy();
    const view = this.cameras.main;
    for (let i = this.actors.length; i < count; i++) {
      const a = ACTORS[i % ACTORS.length];
      const x = view.scrollX + 150 + (i % 6) * 190 + Math.floor(i / 12) * 11;
      const y = view.scrollY + 220 + (Math.floor(i / 6) % 4) * 130;
      const sprite = this.add.sprite(x, y, a.key).setDisplaySize(a.size, a.size).play(a.key);
      this.actors.add(sprite);
      if (query.has("per-sprite")) {
        sprite.enableFilters();
        const ink = new Ink(sprite.filterCamera, view, ACTOR_INK);
        sprite.filters!.external.add(ink);
        this.actorInks.push(ink);
      }
    }
  }

  private applyToggles(): void {
    const apply = (ink: Ink, recipe: Required<InkOptions>, edge: number) => {
      ink.outline = this.on.outline ? recipe.outline : 0;
      ink.bands = this.on.bands ? recipe.bands : 0;
      ink.hatch = this.on.hatch ? recipe.hatch : 0;
      ink.edge = this.on.edge ? edge : 0;
    };
    apply(this.groundInk, GROUND_INK, 0.8);
    for (const ink of this.actorInks) apply(ink, ACTOR_INK, 0.8);
  }

  update(_time: number, delta: number): void {
    const k = this.keys;
    const step = delta * 0.5;
    const cam = this.cameras.main;
    if (k.A.isDown || k.LEFT.isDown) cam.scrollX -= step;
    if (k.D.isDown || k.RIGHT.isDown) cam.scrollX += step;
    if (k.W.isDown || k.UP.isDown) cam.scrollY -= step;
    if (k.S.isDown || k.DOWN.isDown) cam.scrollY += step;
    const state = Object.entries(this.on).map(([n, v], i) => `${i + 1} ${n}:${v ? "on" : "off"}`).join("  ");
    this.label.setText(`${Math.round(this.game.loop.actualFps)} fps  ${this.actors.length} actors\n${state}  0 all`);
  }
}

const game = new Phaser.Game({
  type: Phaser.WEBGL,
  width: 1280,
  height: 720,
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { renderNodes: inkRenderNodes },
  scene: InkLab,
});

declare global {
  interface Window { inkLab: Phaser.Game }
}
window.inkLab = game;
