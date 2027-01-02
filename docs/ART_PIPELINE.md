# Tiled and Aseprite

> The parts about Phaser are history: that client was removed on 2 January 2027. How drawings get into the game today is in [THREE_CLIENT.md](THREE_CLIENT.md).

What both tools can do for this game, and the rules that keep their files working in it. The style itself is in [GRAPHICS.md](GRAPHICS.md).

Checked with Tiled on this machine: the export command below. Aseprite is not installed where this was written, so **its commands come from the manual and are untested**.

## How maps work today

`layeredMap*.ts` and `lobbyMap.ts` import the Tiled JSON on the client and the server. The client draws the tiles; the server reads collision, spawns and the exit.

| Thing in Tiled | What the game expects |
|---|---|
| Tile layers (map 1) | `Base_tiles` and `Obstacles` |
| Tile property | `Collision` (bool): blocks movement when the tile is in the obstacle layer |
| Objects | Names containing `Spawn point`, `Exit point` or `Enemy spawn`, any letter case |
| Tile size | 64 px, 128 for later high-detail art |

Problems in the current files:

- Map 1's tileset image points to `../../Downloads/map_tileset_128.png`. Tiled only finds it on one computer. Keep the image in the project and re-link it.
- The tileset has 2,176 tiles but no terrain sets and no animated tiles, so every edge is placed by hand and nothing moves.
- The client and server copies are updated by hand.

### Export with one command

This was run on map 1 and produces a JSON with the tileset embedded:

```sh
"C:\Program Files\Tiled\tiled.exe" --embed-tilesets --resolve-types-and-properties --export-map json BLmap1.json out.json
```

The repo keeps the maps as Tiled JSON, which Tiled can open and edit directly.

`--resolve-types-and-properties` writes out inherited property values, which is what makes custom classes readable by the game. Phaser's own tilemap loader needs the embedded tileset; today's hand-written parser instead reads the tileset as a separate file. A small script should export once and write both copies.

## Tiled features worth using

| Feature | Use here | Effort |
|---|---|---|
| **Terrain sets** | Paint floors, cliffs and walls; Tiled picks the edges. A corner set needs 16 tiles, a full blob 47. | Low |
| **Tile probability and transformations** | Random floor variants, with rotated and flipped copies, to hide repetition | Low |
| **Tile animation** | Lava, lamps, screens, flags. The current canvas drawing ignores it; Phaser's tilemap layers support it. | Medium |
| **Automapping** | Rules that add shadows under walls, rubble at edges, cables along paths | Medium |
| **Object templates** | One reusable spawn zone, lamp or barrel. Change it once. | Low |
| **Custom classes and enums** | `SpawnZone {enemy, count}`, `Light {radius, color}`, `Prop {solid, sortY}` instead of matching on names | Medium |
| **Object layers for tall props** | Trees, pillars and tanks that players can walk behind | Medium |
| **Parallax and image layers** | Chasms, sky or a fleet behind the map | Low |
| **Layer blend modes** (1.12) | Multiply for shadows, Screen for glow. The client has to read and apply them. | Medium |
| **Capsule objects** (1.12) | Rounded trigger areas | Low |
| **Scripting (JavaScript)** | Check a map before export: one spawn, one exit, zones not inside walls | Medium |
| **Worlds** | Lay out several maps side by side | Later |

**Start with terrain sets, tall props as objects, and the export script.** They save the most time and unlock the look.

### Automapping basics

A `rules.txt` lists rule maps. Each rule map has `input_<layer>` layers (what to look for), optional `inputnot_<layer>` layers and `output_<layer>` layers (what to place). Numbered outputs, such as `output1_Details`, are random alternatives. Three rules pay off first:

1. Wall above floor: put a contact shadow on the floor tile.
2. Floor beside wall: sometimes add rubble or an ink crack.
3. Large empty floor: rarely add a decal.

### Proposed layers

| Layer | Type | Drawn |
|---|---|---|
| `Ground` | tiles | below everything |
| `GroundDetail` | tiles, filled by automapping | on the ground |
| `Shadows` | tiles, multiply | on the ground |
| `Obstacles` | tiles with `Collision` | on the ground, if short |
| `Props` | tile objects | sorted with the actors |
| `Overhead` | tiles | above actors; fades when a player is under it |
| `Lights`, `Zones`, `Markers` | objects | not drawn, only data |

Collision stays on tiles, because movement prediction relies on the shared grid.

## Aseprite

### Today's sheets

- The player and tyranid use 64 px frames. The other enemies have 256 px frames drawn at 80 to 88 px with nearest-neighbour scaling, which drops pixels unevenly.
- Between 4% and 33% of pixels are semi-transparent and sheets hold thousands of colours, so they are not clean indexed pixel art.
- Orck, tau, mechanicus and caster sheets have a stray floor line baked in. It is hard to see now, but an outline shader inks it.
- Enemies have only an idle and an attack animation. They slide when they move.

### Features worth using

| Feature | Use here |
|---|---|
| **Tags** | One tag per animation. Phaser builds the animations from them, replacing the hand-numbered frames in `animations.ts`. |
| **Frame durations** | Hold the hit frame longer than the wind-up; exported and used by Phaser |
| **Layers** | Keep `ink`, `color`, `shade` and `glow` apart; export glow separately for additive light |
| **Slices** | Name the muzzle, hand or feet. Phaser's importer does not read them; we would need a few lines of code. |
| **Linked cels** | Body frames reused under different weapon arms |
| **Indexed palettes** | One palette for the game; recolours for elites |
| **Onion skin** | Smooth motion between key poses |
| **Tilemap layers** | Draw tiles in place, then export a tileset |
| **Lua scripts and the command line** | Export every sprite in one go |

### Export for Phaser

```sh
aseprite -b --list-tags --sheet-type packed --trim --merge-duplicates \
  --border-padding 2 --shape-padding 2 --inner-padding 1 \
  --filename-format "{frame}" --format json-array \
  tau.aseprite --sheet tau.png --data tau.json
```

`{frame}` must be exactly that, or Phaser cannot match tags to frames. Then:

```ts
this.load.aseprite("tau", "assets/actors/tau.png", "assets/actors/tau.json");
this.anims.createFromAseprite("tau"); // keys are the tag names
```

Animation keys are shared by the whole game, so two sprites cannot both have a tag called `idle`. Name tags `tau_idle`, `tau_walk` and so on, or create the animations on each sprite.

For a separate glow sheet, repeat the command with `--layer "glow"` before the file name and `--ignore-layer "glow"` on the main one. Trimmed frames of the two sheets will not match, so leave out `--trim` for both.

### Rules for new character art

1. Canvas 192 × 192 px for normal enemies, feet on the same pixel in every frame. The game shows it at about half size, or full size on sharp displays.
2. No floor, shadow or outline halo in the sprite. The game adds shadows and the outer outline.
3. Draw inner ink lines yourself, thick at the shadow side and thin at the light.
4. Light from above, not from one side, so a mirrored sprite still looks right.
5. Edges: anti-aliased is fine, soft airbrush edges are not.
6. Tags every actor needs: `idle`, `walk`, `attack`, `hit`, `death`, each with the actor's prefix.

## Sources

- Tiled: [1.12 release](https://www.mapeditor.org/2026/03/13/tiled-1-12-released.html), [terrain](https://doc.mapeditor.org/en/stable/manual/terrain/), [automapping](https://doc.mapeditor.org/en/stable/manual/automapping/), [custom properties](https://doc.mapeditor.org/en/stable/manual/custom-properties/), [export](https://doc.mapeditor.org/en/stable/manual/export/)
- Aseprite: [command line](https://www.aseprite.org/docs/cli/)
- Phaser: [AnimationManager and createFromAseprite](https://phaser.io/oss/docs/api-documentation/class/animations-animationmanager)
