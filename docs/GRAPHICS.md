# Graphics: an inked, animated look

> History: this was the plan for the Phaser client, which was removed on 2 January 2027. The game is drawn by Three.js now, see [THREE_CLIENT.md](THREE_CLIENT.md). The notes on style still hold.

How to give the game a Borderlands-like look, whether Phaser can do it, and in what order to build it.

## The answer

**Phaser is enough. No other engine is needed, and Colyseus stays.**

- The Borderlands look is mostly drawing. Its art director says the outline is the only procedural part. No engine supplies the rest.
- The shader part works in Phaser. A sandbox in [labs/ink](../labs/ink) inks the real map and sprites. With 80 characters on an integrated GPU it adds no measurable time.
- Use **Phaser 4**, not the installed 3.90. Version 4 replaces the whole shader system, so effects written for version 3 would be thrown away.
- The biggest job is **redrawing the characters**. The map and HUD are already painted and inked; the characters are chunky pixel art. A shader cannot hide that difference.

## 1. What makes the Borderlands look

**Sourced from the developers:**

- Kester, art director of Borderlands 3, says the only procedural part is a Sobel outline; everything else is inked by hand. The team tried procedural hatching. He describes the goal as a graphic novel or motion comic. ([Cook and Becker](https://www.cookandbecker.com/en/article/224/borderlands-3-art-director-scott-kester-on-communicating-an-attitude.html))
- In the first game, the heavy outer lines were made by code and the ink strokes were painted into the textures. Rocks were drawn in ink on paper and scanned. ([Computer Graphics World, 2009](https://www.cgw.com/Publications/CGW/2009/Volume-32-Issue-11-Nov-2009-/A-Fine-Line.aspx))
- The same article calls the result "somewhere between being cell-shaded and realistic", with a more varied palette than flat cartoon shading.
- They also found that too much ink hurts. Of one character: "the more we inked her up, the less appealing she became".

So "cel shaded" is only a small part. Pure cel shading is flat colour in two or three steps. Borderlands is **painted texture with ink on top**.

**What that means for a top-down 2D game** (our judgement, not from a source):

| Ingredient | Done by | Notes |
|---|---|---|
| Thick outer outline | shader | Same width on everything, so all art feels related |
| Inner ink lines, scratches, cracks | artist | Varying width; heavier in shadow |
| Hatching in shadows | artist, with light shader help | Follow the form in art; shader hatching is a flat pattern |
| Two or three tone steps | artist, shader unifies | |
| Dirty, saturated colour | artist | Muted ground, bright characters and loot |
| Strong silhouettes | artist | Matters more top-down, where faces are hidden |
| Snappy animation, held poses | artist and code | |
| Comic effects and lettering | artist and code | Drawn impact shapes instead of soft particles |

### Readability rules

Co-op with many effects gets messy, so contrast is a budget:

1. Characters have the strongest outlines, props thinner ones, the ground almost none.
2. The ground is lower in contrast and saturation than anything that can hurt you.
3. Enemy attacks share one warning colour family that is never used for scenery.
4. Rarity colours belong to loot and UI only.
5. If a screenshot is unclear in grey, the values are wrong; fix them before adding ink.

## 2. Can it be done in Phaser?

| Option | Look | Colyseus client | Cost for us |
|---|---|---|---|
| **Phaser 4.3** | Full 2D shaders, filters on layers, lights | Official TypeScript SDK, already used | Small: about 4 lines to compile |
| Phaser 3.90 (now) | Possible | Same | None now, but effects must be rewritten later |
| PixiJS | Similar filters | Same SDK | Rewrite scenes, input, animation and cameras for no visual gain |
| Three.js or Babylon | Real 3D with toon materials | Same SDK | New client plus 3D models |
| Unity | Strongest tools; true 3D cel shading | Official SDK | New client in C#; movement prediction rewritten |
| Godot, GameMaker | Good 2D shaders | [Godot](https://docs.colyseus.io/getting-started/godot) and [GameMaker](https://docs.colyseus.io/getting-started/gamemaker) SDKs are early versions with breaking changes expected | New client and SDK risk |
| Defold | Good 2D | Official SDK | New client in Lua |

Moving engines would also lose the shared TypeScript: `movement.ts` runs on both sides today and must match exactly.

**Reconsider only if** the game should become 3D or needs a rotating camera. Then Unity is the sensible choice, still with Colyseus.

### Why Phaser 4

From the [migration guide](https://github.com/phaserjs/phaser/blob/master/changelog/v4/4.0/MIGRATION-GUIDE.md): the version 3 pipelines, FX and bitmap masks are gone. They are replaced by **filters**, which attach to any object, layer or camera. Version 4 also adds things we want:

- GPU tilemap layers, which draw a whole map layer in one go, for orthogonal maps with one tileset
- built-in filters such as glow, gradient map, colour matrix, displacement, quantize, vignette and shadow
- lights with height, cone lights and self-shadowing

### What was tested

The real game was run on a scratch copy with Phaser 4.3, next to version 3:

| Check | Result |
|---|---|
| Compile errors caused by the upgrade | 3, all `setTintFill` in `entityRenderer.ts` |
| Solo run: lobby, map 1, movement, shock, enemies, inventory | Works and looks the same |
| Two or more players, map 2, map change, death, drag and drop, other skills | **Not tested on version 4** |

Cost of the ink filter, 1280 × 720, 80 animated characters, AMD Radeon integrated GPU, middle frame time (and slowest 5%):

| Setup | Frame time |
|---|---|
| No ink | 2.7 ms (6.1) |
| **One filter per layer** | **2.7 ms (5.7)** |
| One filter per sprite | 28.1 ms (43.8) |

A frame at 60 fps has 16.7 ms. This leads to the main rule: **filter layers, never single sprites.**

## 3. What we learned in the sandbox

Run it with `npm install` and `npm start` in `labs/ink`, then press 1 to 4 to switch each part.

- **Outline: yes.** 2 px instantly separates characters from the busy floor.
- **Tone bands: yes, gently.** Five steps, mixed 65% with the original.
- **Hatching: a little.** Useful in dark areas. It must be fixed to the world, or it crawls when the camera moves.
- **Edge detection on finished art: no.** It is the famous Borderlands trick, but it works there because it reads 3D depth and shape. On flat sprites it inks every painted detail; the white Tau turned nearly black.
- **The ground needs almost nothing.** It is already inked. Only faint hatching helps.
- **Outlines expose dirty sprites.** Four enemy sheets have a stray floor line that becomes a black bar.

Starting values: characters `outline 2, bands 5, hatch 0.5, edge 0`; ground `hatch 0.25`.

## 4. How rendering should be organised

### Today

Everything shares one camera, with the HUD pinned to it. The map is drawn into flat images at depth 0, walls and props included. Characters have fixed depths (enemies 3, players 4, elites 8). Three limits follow:

1. Any camera filter would also hit the HUD.
2. Nobody can walk behind a pillar.
3. A character lower on the screen can be drawn behind one that is further up.

There is a fourth. The config sets `resolution` to sharpen the picture, but Phaser removed that option, so it does nothing. The game always renders 1280 × 720 and stretches it. On a 1080p or 1440p screen, fine ink lines will look blocky.

### Target

| Order | Layer | Contents | Filter |
|---|---|---|---|
| 1 | `ground` | Floor, ground decals, blob shadows | faint hatch |
| 2 | `groundFx` | Attack warnings, vortex, blood | none |
| 3 | `actors` | Players, enemies, tall props, sorted by feet | **ink** |
| 4 | `fx` | Shots, slashes, impacts, additive glow | none, or glow |
| 5 | `overhead` | Roofs, tree tops | ink |
| 6 | `worldUi` | Names, health bars, damage numbers | none |
| 7 | `ui`, on a second camera | HUD, inventory, menus | none |

- **Sorting:** set each actor's and prop's depth to the y of its feet, inside the `actors` layer.
- **Second camera:** the world camera ignores the UI and the UI camera ignores the world. Shake, zoom and colour grading then never touch the HUD.
- **Outline and transparency:** the outline appears where a pixel is solid. Fading a character below about half opacity makes its outline vanish; dissolve death animations in the art instead.
- **Overlapping characters:** one filter per layer outlines the group's outer edge, not each body within it. Inner ink in the art must separate them. If crowds merge, use two layers (players and enemies) before trying anything finer.

### Sharper picture

Render at 1920 × 1080 with the world camera zoomed 1.5x, so players still see the same area. The HUD needs the same zoom on its own camera, so do the camera split first. Turn off `pixelArt` once the characters are redrawn, because nearest-neighbour scaling damages line art. This draws 2.25 times as many pixels; the frame times above are for 720p, so **measure again**.

The game sends the visible area to the server to trigger spawn zones (message 3). Check that the zoomed camera still reports the same world area, or zones will trigger at a different distance.

## 5. Adding ink to the game

[InkFilter.ts](../labs/ink/src/InkFilter.ts) is ready to copy to `client/src/vfx/`. It runs on Phaser 4 only.

```ts
// index.ts: register the shader once
render: { renderNodes: inkRenderNodes },

// GameScene.create()
this.actorLayer = this.add.layer();
this.actorLayer.enableFilters();
this.actorLayer.filters!.external.add(
  new Ink(this.actorLayer.filterCamera, this.cameras.main, { outline: 2, bands: 5, hatch: 0.5 }),
);

// every frame, for each actor
sprite.setDepth(sprite.y + sprite.displayHeight / 2); // feet
```

Ink values are screen pixels. If the internal size becomes 1080p, multiply the outline by 1.5.

Add a **quality setting** with it: off, outline only, full.

## 6. Animation

This is where "animated" comes from, and it needs no shader. Today, enemies slide because they have no walk cycle, and most effects are plain circles and lines.

### Frames per character

| Animation | Frames | Notes |
|---|---|---|
| Idle | 4–6 | Breathing, weapon sway |
| Walk | 6–8 | Two clear contact poses |
| Attack | 5–7 | Wind-up, **one smear frame**, hold on impact, recover |
| Hit | 2 | Strong pose, not only a flash |
| Death | 6–8 | Ends in a pose that can stay as a corpse |

That is about 25 to 30 drawings per character. Draw one direction and mirror it. Aim is shown by the weapon or effect, not by eight sets of drawings.

The attack animation must match the server's timing. The hit happens when the server says so; the client may only stretch the wind-up or recovery around it.

### Cheap motion from code

All client-only, all safe for multiplayer:

- **Squash and stretch** on dash, slam landing and hits, for 80 to 120 ms
- **Hit-stop:** freeze the *animation* for 40 to 70 ms on a heavy hit. Never pause movement or the network.
- **Lean** 3 to 5 degrees into movement
- **Shake**, small and directional; only for your own hits and nearby slams, with a switch to turn it off
- **Recoil** on the shooter
- **Stepped effects:** play effects at 12 frames per second while movement stays at 60, for a hand-drawn feel

Use the display size or an inner sprite for these. The entity's x and y belong to prediction.

### Skill effects

| Skill | Now | Target |
|---|---|---|
| Bolter | tinted sprite | Star muzzle flash for one or two frames, thick tracer with ink edge, drawn spark on impact |
| Claw | cone | Three tapering ink slashes over 4 frames |
| Slam | rectangle | Cracks, thrown rocks, dust; cracks stay on the ground briefly |
| Shock | lines | Jagged bolt redrawn every 2–3 frames, white core with dark edge |
| Pulse | circle | Thick inked ring that thins as it grows |
| Vortex | circles | Spiral ink strokes, with displacement under it |
| Heal | circle | Rising plus shapes, green rim |
| Dash | trail | Speed lines and 2 or 3 flat-colour afterimages |
| Critical hit | number | Comic burst behind the number; keep big lettering for kills by elites or criticals |

The drawn shape must match the server's hit area.

## 7. Colour and light

- **Palette:** pick about 32 colours for characters and effects. Give each faction one signature colour and one accent.
- **Ink colour:** very dark blue-violet, not black. The lab uses `rgb(15, 13, 20)`.
- **Shadows cool, light warm.** The filter already leans this way slightly.
- **One colour grade per map,** on the world camera. Grey-green ruins and orange forge can share tiles.
- **Blob shadows** under every actor: one dark ellipse. Cheap, and it fixes the floating look.
- **Lights** only for a few things: muzzle flash, lamps, vortex. Normal maps for all art would double the work and pull towards realism. Skip them.

## 8. Roadmap

Each step ships by itself and keeps the game playable. The code refactor in [REFACTOR.md](REFACTOR.md) comes first.

| Step | Work | Done when |
|---|---|---|
| **1. Phaser 4** | Update, fix the 3 tint calls, remove `resolution` | A two-player run through both maps, a death and every skill behaves as before |
| **2. Structure** | Layers, UI camera, sorting by feet, blob shadows | HUD ignores zoom and shake; actors overlap correctly |
| **3. Ink** | Copy the filter, quality setting, clean the 4 sheets | 60 fps with 80 enemies on a weak laptop |
| **4. One finished corner** | Redraw the player and the tyranid; claw and shock effects; one dressed area | It looks like one game. **Decide here whether the style is right** |
| **5. Maps** | Terrain sets, tall props as objects, animated tiles | Players walk behind props; map 2 uses the new art |
| **6. The rest** | Other four enemies, remaining effects, sharper rendering | No old art left |
| **7. Finish** | Colour grade per map, hit-stop, elite and loot presentation | |

Do not redraw all characters before step 4 is approved. Changing the style after two characters is cheap; after six it is not.

### Risks

| Risk | Answer |
|---|---|
| Redrawing takes far longer than coding | Step 4 shows the real hours per character before committing |
| Too much ink, unreadable fights | The readability rules, and a check with 4 players and 30 enemies |
| Weak or mobile GPUs | Quality setting; only an integrated desktop GPU was measured |
| Phaser 4 is young | Pin the exact version; upgrade on purpose |

## Sources

- [Scott Kester interview, Cook and Becker](https://www.cookandbecker.com/en/article/224/borderlands-3-art-director-scott-kester-on-communicating-an-attitude.html)
- [A Fine Line, Computer Graphics World, November 2009](https://www.cgw.com/Publications/CGW/2009/Volume-32-Issue-11-Nov-2009-/A-Fine-Line.aspx)
- [Phaser 4 migration guide](https://github.com/phaserjs/phaser/blob/master/changelog/v4/4.0/MIGRATION-GUIDE.md)
- [Colyseus](https://colyseus.io/) SDKs, with the [Godot](https://docs.colyseus.io/getting-started/godot) and [GameMaker](https://docs.colyseus.io/getting-started/gamemaker) pages
- Older art notes in this repo: [borderlandGraphics.md](../borderlandGraphics.md)

Measurements and in-game checks were made on 31 December 2026 with Phaser 4.3.0.
