# Borderlands-Inspired Graphics for Warden of Ultramar

## A production handbook for a hand-inked, painted 2D style in Phaser 3

> **Scope and naming.** This is a technical and art-direction guide for a *Borderlands-inspired* visual language. It is not an attempt to reproduce Gearbox assets, characters, logos, or proprietary shader code. The phrase “shell shaded” is usually called **cel shading** or **toon shading**. Borderlands’ recognizable look is broader than a cel-shader: hand-painted material information, authored ink, selective contour enhancement, deliberate color design, stylized lighting, and readable effects work together. “Borderlands style” below refers to those general principles.

**Project snapshot:** Warden of Ultramar client, Phaser dependency range `^3.55.2` with Phaser `3.90.0` resolved in `client/package-lock.json`, TypeScript, `Phaser.AUTO`, `pixelArt: true`, 1080×720 FIT canvas, sprite sheets and hand-composed tile images, Colyseus-synchronized entities. Research checked 24 December 2026. Phaser APIs change between releases; examples in this guide target the project’s Phaser 3 generation and should be checked against the installed declarations before integration.

---

## Contents

1. Executive direction
2. What the Borderlands look actually is
3. Art direction before shader work
4. 2D adaptation for Warden of Ultramar
5. Asset authoring pipeline
6. Outlines and ink systems
7. Shading, palette, and material rendering
8. Phaser rendering architecture
9. Phaser implementation patterns
10. Character and enemy conversion
11. Environments, props, and tile maps
12. VFX, combat readability, and UI
13. Performance and compatibility
14. Production migration plan
15. Validation, art bible, and troubleshooting
16. Appendix: starter code and checklists
17. References

---

# 1. Executive direction

## 1.1 The central recommendation

Treat this as an **asset-first 2D style conversion with a restrained rendering layer**. Phaser can provide crisp compositing, masks, tinting, procedural shapes, and full-screen or per-object shader passes. It cannot infer the shape language, material design, or painterly texture that make a convincing comic-book world from an ordinary sprite sheet. The largest visual gains will come from repainting or replacing sprites and map art with a consistent value and line system. A shader should support that system, not invent it.

The project already has visual foundations worth preserving: 64 px character sheets, skill animation sheets, two-dimensional combat, layered map imagery, and modular VFX files. The intended look should keep those gameplay affordances while replacing the current asset language in a controlled order. Keep server state, hitboxes, collision data, animation timing, and network interpolation independent of rendering changes.

## 1.2 What to change first

1. Define a palette, line hierarchy, material marks, and lighting rules on one character and one environment tile.
2. Make a small “style proof” containing the player, one enemy, a floor tile, one prop, one projectile, and one damage event.
3. Repaint or redraw those assets to the new rules. Use authored lines and shadows inside the art.
4. Add a thin, selective outline pass only where silhouettes need reinforcement.
5. Convert one playable map section and a small set of high-frequency VFX.
6. Review at the game’s actual scale, with multiple enemies, damage numbers, status effects, and HUD visible.
7. Roll the style through the remaining assets using templates and acceptance checks.

Do not begin by adding a thick black edge to every pixel or applying a high-contrast posterize filter over the whole canvas. That tends to produce noisy halos, merged sprites, dark tile seams, and an image that reads as a filter rather than designed illustration.

## 1.3 Practical target for this game

Use a **painted-comic** target rather than literal 3D cel shading:

- strong outer silhouette, often but not always near-black;
- smaller, hand-authored internal marks that describe form and material;
- two or three designed shadow groups per object instead of continuous smooth gradients;
- saturated local color moderated by a controlled world palette;
- selective hatching, scratches, chips, and graphic texture, used at a scale visible in play;
- one consistent direction for key light and cast shadows;
- restrained rim light or colored bounce for team/enemy separation;
- clean gameplay shapes and effects even when decorative texture is rough;
- UI that belongs to the same world but keeps text and interaction legible.

## 1.4 Important distinction: style resemblance versus rendering method

“Cel shaded” describes a family of quantized-lighting looks. It does not mean “black outline plus flat colors,” and it does not describe every technique used in the Borderlands games. Published accounts describe hand-drawn textures combined with software-generated outlines and stylized shadow treatment. Later entries evolved the pipeline and material rendering. For this project, take the **visual principles**, not assumptions about a specific internal Gearbox implementation. See the art-direction and production sources in [References](#17-references).

---

# 2. What the Borderlands look actually is

## 2.1 A stack of authored decisions

The signature is better understood as a stack than a filter:

| Layer | Job | 2D equivalent in this project |
|---|---|---|
| Shape language | Make characters and props memorable at a glance | Exaggerated sprite silhouettes, asymmetry, chunky gear |
| Local color | Establish material and faction identity | Palette-controlled sprite and tile painting |
| Form shading | Explain volume without photographic smoothness | Designed shadow shapes and stepped tones |
| Ink | Separate forms and add drawn energy | Painted contour pixels plus selective outline sprites/shader |
| Surface marks | Sell metal, cloth, dirt, bone, stone | Material-specific strokes, chips, seams, hatching |
| Lighting | Establish time, mood, and focal hierarchy | Small palette shifts, overlays, gradients, localized glows |
| Composition | Guide the eye through action and world | Value grouping, contrast placement, silhouette spacing |
| Effects | Make hits, powers, and states instantly readable | Graphic impact shapes, signed colors, limited particles |
| UI integration | Keep information clear while reinforcing fiction | Inked panels, restrained grit, strong text contrast |

If one layer is missing, the remaining layers often look generic. For instance, procedural edges cannot replace hand-painted inner detail; texture cannot rescue weak silhouettes; and aggressive post-processing can obscure a sound sprite design.

## 2.2 Why “just cel shading” misses the target

A basic toon shader maps diffuse lighting into a few color bands. It can create sharp shadow boundaries, but it does not know where an illustrator would place a contour, scratch, seam, or graphic shadow. A global threshold also treats every material identically. A cloth fold, steel edge, skin shadow, and explosion all become the same kind of step. That uniformity reads as a technical effect.

The remedy is deliberate control:

- author graphic lines into the source image for important internal structure;
- use shaders for consistent, repeatable broad effects such as palette remapping or a restrained contour enhancement;
- give important materials their own texture and value behavior;
- use separate rendering treatments for world, actors, VFX, and HUD;
- tune thresholds and edge widths at the target resolution, not on a zoomed editor canvas.

## 2.3 Contour types

Maintain a line vocabulary rather than one universal outline:

1. **Silhouette contour:** strongest edge around an actor or prop. Usually dark, but can break where light catches the edge.
2. **Occlusion seam:** where two forms meet, such as armor over cloth. Thinner and often incomplete.
3. **Form mark:** short strokes describing a plane change or fold. It should follow the volume.
4. **Material mark:** scratches on metal, pores or scales on organic forms, stipple on stone. Keep each family consistent.
5. **Accent stroke:** a rare, expressive line used to make a focal feature pop.
6. **Gameplay contour:** a readable team/enemy/status rim. This may use a non-ink color and should be visually distinct from decoration.

Avoid outlining every internal region at silhouette weight. If all lines are equally thick and dark, the sprite becomes a grid of compartments and loses volume.

## 2.4 Shape and line hierarchy

Design at three scales:

- **Macro:** whole character, weapon, large terrain mass. These shapes must read at thumbnail scale.
- **Meso:** armor plates, limbs, props, rocks, windows, vegetation clumps. These should survive at normal gameplay scale.
- **Micro:** scratches, dots, small hatches, edge chips. These should enrich close inspection without becoming visual static when the camera is zoomed out.

At 64 px source-frame scale, a one-pixel line can be a substantial percentage of a limb’s width. That is why screen-space and source-space line thickness must be reviewed separately. A crisp one-pixel contour may become a blurred fraction of a pixel under non-integer FIT scaling; a two-pixel ring may overpower the sprite.

## 2.5 Color and contrast

The style is not equivalent to maximum saturation. Build a palette with a small number of roles:

- warm and cool neutral ramps for structure;
- faction colors for actors and readable allegiance;
- material families for metal, cloth, stone, organic matter, and energy;
- reserved signal colors for damage, healing, danger, loot, and interaction;
- highlight colors chosen for the scene’s key light;
- one or two atmosphere colors for distant layers.

Contrast should have a hierarchy. The player and active threats get the strongest local contrast. Secondary props have enough contrast to identify but not enough to compete. Background texture should be lower contrast than foreground silhouettes. Check the composition in grayscale: if everything has the same value, color alone will not make combat readable.

---

# 3. Art direction before shader work

## 3.1 Write a one-page style brief

Before repainting assets, record decisions that can be checked. A useful brief for Warden of Ultramar could say:

- **Mood:** brutal science-fantasy rendered as irreverent illustrated pulp, with military weight and readable arcade combat.
- **Line:** dark charcoal ink, warm/cool variation allowed; silhouette line strongest; interior lines broken and directional.
- **Shadow:** two main shadow groups plus a narrow accent shadow; no default airbrush gradient on every sprite.
- **Light:** a consistent upper-left key; local colored effects may override it briefly.
- **Texture:** wear follows material and form; marks are grouped, not evenly sprinkled.
- **Color:** broad faction identity; low-detail backgrounds; signal colors reserved for game events.
- **Gameplay:** outlines never hide hurtboxes, target direction, enemy warning shapes, damage numbers, or menu state.
- **Pixel behavior:** source art is crisp and intentional; scale testing must include the current 1080×720 FIT presentation.

This is a starting proposal. It should be tested against the actual assets, not accepted as a final art bible without review.

## 3.2 Reference board method

Collect references by **problem**, not merely by franchise. Create separate boards for:

- silhouette design;
- black/colored contour behavior;
- metal wear;
- cloth and leather marks;
- organic surfaces;
- painted environments;
- combat impact graphics;
- comic lettering and UI frames;
- readability in busy scenes.

For every reference, note what is being studied (for example, contour breaks or warm shadow color). Do not trace or import protected assets into the game. Translate the observed principle into original shapes, palette choices, and marks.

## 3.3 Make shape language operational

Describe shape families with verbs and primitives. The current setting uses Warhammer 40,000-inspired content; to keep visual authorship distinct, express the project’s own design grammar. Example: “Ultramarine equipment uses squared, machined blocks interrupted by a few exaggerated chamfers; enemy silhouettes use hooked, forward-driving diagonals; relics use radial or faceted shapes.” Then test those rules in silhouette only.

Operational rules outperform vague words like “gritty,” “comic,” and “cool.” An artist should be able to decide whether a new weapon, enemy, or map prop fits by comparing it against the rules.

## 3.4 The six-image style proof

Create six art samples before doing a large-scale conversion:

1. Player idle and walk pose.
2. Enemy idle and attack pose.
3. One tile plus a large environmental prop.
4. A projectile and impact frame.
5. A skill effect with transparent background.
6. One HUD panel, one tooltip, and one damage number on a representative combat screenshot.

Review each at 100%, at typical in-game size, and at thumbnail scale. Include a color-blindness simulation and grayscale check. If the look only works zoomed in, it is not a viable game style.

---

# 4. 2D adaptation for Warden of Ultramar

## 4.1 Current client implications

The client’s entry point in `client/src/index.ts` requests `Phaser.AUTO`, sets 1080×720, FIT scaling, and `pixelArt: true`. Assets are loaded in `LobbyScene.preload()` and used in both lobby and game scenes. `GameScene.ts` assembles some map layers from tile images into generated textures. VFX are already split into modules under `client/src/vfx/`; entity synchronization and interpolation live in `client/src/systems/entityRenderer.ts`.

That separation is useful. Visual treatments can be introduced in a client rendering layer without changing Colyseus schema or server collision logic. Maintain the rule that a visual outline is not a hitbox, and a shader’s altered alpha is not gameplay state.

## 4.2 Project-specific risks

1. **Pixel art scaling.** `pixelArt: true` disables smoothing for many texture paths, but a custom shader can still sample interpolated UVs unless it handles texel coordinates intentionally. Test on the actual browser and scale.
2. **Small source frames.** The player and many sheets use 64×64 frames. A wide outline consumes too much visual area.
3. **Layered map construction.** The map is assembled from generated texture layers, not necessarily one world texture. A per-object shader may treat each layer separately; a scene-level pass can see their composite but also risks affecting UI.
4. **Dynamic UI.** Text, damage numbers, and panels often need stable contrast. Do not apply rough textures to all text or a broad palette pass to HUD without a deliberate test.
5. **Many simultaneous sprites.** A separate render texture per entity is expensive. Prefer authored sprite outlines or a shared shader pipeline over allocating a new canvas for every actor.
6. **Existing color flashes.** `entityRenderer.ts` uses tint/tint-fill for hit and status feedback. A shader must preserve those signals or intentionally replace them.
7. **Cross-scene asset ownership.** Assets load in the lobby and persist through scene transitions. Avoid duplicate texture keys and make generated assets deterministic.

## 4.3 Recommended rendering tiers

| Tier | Method | Use for |
|---|---|---|
| A: authored pixels | Paint contour, shadow, and material marks into sprite/tile art | Key characters, props, tiles, UI frames |
| B: paired outline asset | Add a hand-designed silhouette layer or outline frame behind sprite | Main player, elite enemy, important pickups |
| C: Phaser tint/shape | `Graphics`, shapes, masks, alpha, blend modes | Simple graphic VFX, hit flashes, selection and warning shapes |
| D: per-object shader | Custom WebGL pipeline attached to selected objects | Palette treatment, edge enhancement, distortion or material response where justified |
| E: scene/composite shader | Render texture or post pipeline for a contained world layer | Carefully scoped atmosphere, restrained color grade, optional broad line pass |

Start at A and B. Add C where existing modules already create effects. Introduce D after verifying 3.55 compatibility and fallback behavior. Use E last because it has the widest side effects.

## 4.4 Two-dimensional outline choices

In a 2D sprite game, there is no geometry normal or depth buffer to discover a model’s physical edge. Available information is the sprite’s alpha, color, authored mask, or neighboring rendered pixels. That leads to four practical approaches:

- **Painted contour:** reliable and expressive, but repeated per frame.
- **Outline sprite/frame:** reliable and fast; requires asset production and correct animation registration.
- **Alpha-neighbor shader:** expands transparent boundaries using texture samples; can create consistent contour width but may halo at frame edges and around internal transparency.
- **Composite edge detection:** detects color/alpha transitions in a rendered scene; can outline tile seams, VFX, and text unintentionally.

For this project, painted contour plus occasional paired outline frames is the most predictable approach. A shader is a controlled finishing pass, not the base art pipeline.

---

# 5. Asset authoring pipeline

## 5.1 Establish source and export rules

Keep editable masters separate from game exports. Define:

- source frame dimensions and animation grid;
- pivot/origin conventions;
- transparent padding rules;
- whether outlines are included in the source art or separate;
- palette profile and color-space assumptions;
- export format, naming, and versioning;
- texture atlas spacing and edge extrusion policy;
- acceptable scale factors in game.

For current 64×64 sprite frames, retain the existing frame grid unless redesign explicitly requires a larger canvas. Enlarging a frame can affect animation registration, collision alignment assumptions, HP-bar placement, and visual centering even if the server hitbox remains unchanged.

## 5.2 Paint in layers

A dependable layered file has:

1. silhouette base;
2. local material colors;
3. major light plane;
4. primary shadow group;
5. secondary contact/occlusion shadow;
6. material marks;
7. internal ink;
8. outer contour;
9. optional team or gameplay accent;
10. export-safe cleanup and transparency check.

The order is not sacred. The important point is that silhouette, lighting, texture, and gameplay accent can be inspected independently. Keep texture marks on clipping masks or equivalent groups so they follow form rather than spill uniformly.

## 5.3 Hand-painted texture without noise

Make marks support form:

- scratches follow likely wear direction and exposed edges;
- hatching follows the plane and turns around the form;
- chips gather at corners or impact zones;
- cloth folds use broad directional marks, not evenly spaced parallel lines;
- stone marks group around cracks and planes;
- organic texture follows growth, scale, muscle, or shell direction;
- metal highlights are sharp and selective, with dark seams to separate plates.

Avoid a uniform grunge layer applied to every asset. Repeated noise is recognizable as a texture overlay and collapses material identity. In small sprites, remove marks that flicker or merge during movement.

## 5.4 Animation consistency

Every animation frame must preserve:

- silhouette weight and contour breaks;
- major shadow family;
- material palette;
- eye, weapon, and faction-color positions where continuity matters;
- line width relative to the sprite;
- texture density.

Flickering ink can be intentional for a hand-drawn animation, but random one-frame changes usually look like rendering instability. If line variation is expressive, control its pattern. Check the cycle at actual game speed, not only as a contact sheet.

## 5.5 Export and atlas hygiene

Texture atlases place frames adjacent to each other. An outline shader sampling outside a frame can read a neighboring frame unless the texture has padding or the shader clamps to frame UV bounds. Phaser’s atlas frame metadata can help determine bounds, but a generic pipeline may not receive the exact frame rectangle without per-object uniform setup. The easiest safe options are:

- bake outlines into each frame;
- use extruded atlas padding;
- pass correct frame UV bounds to the shader;
- use a separate outline texture whose padding is controlled.

Do not assume the whole texture’s UV edge is the sprite frame edge.

---

# 6. Outlines and ink systems

## 6.1 Painted outlines

For 64 px sprites, paint outer contours with deliberate variation. Use heavier dark segments in shadow-facing or overlap areas, thinner or broken segments where light hits. Keep face, weapon, and limb details legible. Avoid filling all corners with a perfectly uniform black ring. The contour should communicate shape and overlap.

An authored contour is also the best fallback when WebGL is unavailable. It cannot be toggled dynamically as easily, but it is deterministic across browsers and renderer modes.

## 6.2 Sprite duplication outline

An inexpensive, older technique draws a dark silhouette behind the sprite, slightly offset in several directions. It can work for a small number of key actors, but naive multi-copy outlines are directional, can show gaps at diagonals, and add draw calls. A single pre-authored outline frame is cleaner. If using duplicates, ensure the parent/child lifecycle and depth behavior are explicit; do not create a new outline sprite every update tick.

## 6.3 Alpha dilation shader concept

For a selected sprite, sample alpha around the current UV. If current alpha is low but any neighbor alpha is high, output outline color. Otherwise return the source sample. A conceptual fragment algorithm is:

```glsl
uniform sampler2D uMainSampler;
uniform vec2 uTexelSize;
uniform float uRadius;
uniform vec4 uInk;
varying vec2 outTexCoord;

void main () {
    vec4 src = texture2D(uMainSampler, outTexCoord);
    float edge = 0.0;
    // In production, use a compact 8-neighbor or tuned ring sample set.
    for (int i = 0; i < 8; i++) {
        vec2 d = directionForIndex(i) * uTexelSize * uRadius;
        edge = max(edge, texture2D(uMainSampler, outTexCoord + d).a);
    }
    float outside = 1.0 - src.a;
    float outline = outside * step(0.01, edge);
    vec4 color = mix(src, uInk, outline);
    gl_FragColor = color;
}
```

This is explanatory pseudocode: `directionForIndex` is not a GLSL built-in, premultiplied alpha and Phaser’s tint/alpha handling must be considered, and the correct varying/texture setup depends on the exact Phaser pipeline. Do not paste it into production unchanged.

### Sampling trade-offs

- Four cardinal samples are cheap but produce cross-shaped gaps and weak diagonals.
- Eight directions improve coverage.
- More samples or multiple radii smooth the contour but cost fragment work.
- A radius expressed in texels gives source-space thickness; a radius based on output pixels requires resolution/scaling awareness.
- Neighbor sampling may pull color across frame boundaries or transparent holes.
- A threshold can create unstable edges around semi-transparent antialiasing.
- Hard alpha is usually easier for crisp pixel sprites; feathered alpha can look softer but may create halos.

## 6.4 Screen-space outlines

A screen-space filter samples adjacent pixels from a render target and marks contrast or alpha boundaries. It can find edges in sprites and environments without modifying each asset. It also sees:

- tile borders and generated-texture seams;
- text glyph edges;
- particle edges;
- overlapping objects;
- high-contrast texture noise;
- the HUD if included in the target.

If used, scope it to a world render target or selected layer. Add thresholds, edge-width controls, and category masks. Test at minimum and maximum browser scale. A scene-wide outline should be subtle enough that the image still feels authored when disabled.

## 6.5 Line-width budget

Set a line budget by object class:

| Class | Typical policy |
|---|---|
| Player | Clear silhouette; preserve face and weapon detail |
| Common enemy | Readable edge, slightly less contrast than player unless threat is active |
| Elite/boss | Strong contour accents and unique internal marks |
| Small projectile | High-contrast shape or glow; outline often unnecessary |
| Background prop | Broken/low-contrast edge; avoid competing with actors |
| HUD frame | Graphic border, stable and clean at screen resolution |
| Text | Use font stroke/shadow carefully; never let texture reduce legibility |

The table is a hierarchy, not a universal pixel measurement. Measure on screenshots at actual display scale.

---

# 7. Shading, palette, and material rendering

## 7.1 Two-band, three-band, and painted shadow

Two-band shading has a base and shadow. It reads quickly but can look flat. Three-band shading adds a light plane and can describe form while staying graphic. A hand-painted shadow shape gives the artist the greatest control. For this game, use painted shapes for sprites and a small number of palette bands for broad scene treatment.

The shadow boundary should respond to form and light direction. It should not arbitrarily cut across armor, face, and background with the same shape. Even if a shader computes a threshold, art direction should tune the threshold and palette for each material or object category.

## 7.2 Palette ramps

Build ramps with hue shifts, not just darker versions of one color. Example metal ramp: cool steel midtone, slightly warmer reflected light, deep blue-violet shadow, narrow pale highlight. Example dry earth ramp: ochre midtone, red-brown shadow, dusty yellow light. Exact RGB values should come from the game’s scene and accessibility review.

Avoid reducing the entire image to a tiny global palette if important UI colors and status signals share those colors. Reserve signal colors and inspect the composition under deuteranopia/protanopia simulation.

## 7.3 Hatching and stipple

Hatching should describe a plane or shadow mass. Use coherent direction and density. At small scales, a few grouped strokes are better than many fine lines. Stipple is effective for porous stone, dust, or energy breakup; it is usually poor as a universal overlay. If the game camera or canvas scales non-integerly, high-frequency hatching may shimmer. Bake texture at a frequency that survives target scaling.

## 7.4 Lighting for fixed-view 2D scenes

You do not need a real-time 3D lighting system to achieve dimensionality. Establish a scene key, ambient fill, and accent lights as authored color groups. Use:

- shadowed palette variants baked into assets;
- translucent gradients or radial textures for localized atmosphere;
- `Graphics` or sprite overlays for graphic light shapes;
- additive or screen-style blend modes only for emissive effects;
- occasional camera flash/fade effects for impact, sparingly;
- a world-level tint/grade only when the scene needs a coherent mood shift.

Use source art for form lighting and runtime effects for event lighting. The first is stable; the second responds to gameplay.

---

# 8. Phaser rendering architecture

## 8.1 Renderer choices

`Phaser.AUTO` selects WebGL where supported and Canvas as fallback. A custom WebGL pipeline therefore needs a clear fallback plan. Options include:

- authoring the important effect into sprites so both renderers look acceptable;
- enabling the effect only with WebGL and keeping the Canvas version legible;
- implementing a lighter Canvas alternative using shapes or duplicate sprites;
- making WebGL mandatory and handling unsupported devices explicitly.

For this game, prefer the first or second option. Do not silently make the game unreadable when WebGL initialization fails.

## 8.2 Phaser pipeline concepts

Phaser 3 renders many Game Objects through pipelines. Built-in pipelines handle common textured and geometry objects. A custom pipeline can run a shader on objects assigned to it; post pipelines process a rendered object through one or more passes. The exact APIs, constructor options, and shader templates vary by Phaser 3 minor version. The project pins a lower bound of 3.55.2 rather than a precise version, so implementation must inspect `client/node_modules/phaser/types` and the installed package before using newer APIs.

Useful concepts:

- **Game Object pipeline:** shader used while rendering that object.
- **Post pipeline:** shader pass applied after the object has rendered to a target.
- **Render texture:** texture target that can combine selected layers before a later effect.
- **Texture sampling:** shader reads an image around each fragment to create dilation, blur, palette mapping, or edge detection.
- **Uniform:** value sent from CPU to shader, such as texel size, threshold, line color, intensity, or time.
- **Batching:** Phaser groups compatible draw work; changing pipelines or textures can break batches and increase draw calls.
- **Camera/world separation:** camera transforms apply to world objects; HUD may use scroll factor zero or a separate camera. A world shader should not accidentally include fixed HUD layers.

## 8.3 A safe layer model

Organize render treatment conceptually into:

1. **Background/environment base** — palette and atmospheric texture.
2. **World props** — authored contours and limited environment edge treatment.
3. **Actors** — sprite treatment, hit flashes, faction accent.
4. **Gameplay VFX** — bright, readable silhouettes, generally exempt from heavy posterization.
5. **World labels and numbers** — legible text, potentially a restrained outline.
6. **HUD/UI** — separate visual treatment and stable screen-space typography.
7. **Debug overlays** — never included in a production style pass.

The current game uses explicit depths and UI elements in scenes. Before adding render targets or cameras, map those depths and scroll factors. A shader pass changes the rendered image; it does not know which objects are “background” or “enemy” unless the rendering architecture tells it.

## 8.4 Phaser 3.55 caution

Phaser’s current online docs may describe a later 3.x release or Phaser 4. API signatures and post-FX support have evolved. Treat online snippets as conceptual until checked against the project’s installed package. Specifically verify:

- whether a desired post-FX pipeline exists on the target Game Object;
- how custom pipelines are registered on `game.renderer.pipelines`;
- whether the object batches through the intended pipeline;
- the exact shader attribute and varying names in the pipeline base class;
- how texture unit and sampler uniforms are bound;
- how pipeline instances are destroyed on scene/game shutdown;
- whether Canvas fallback ignores the effect;
- how tint, alpha, blend mode, and camera alpha are composed.

Do not upgrade Phaser merely to use a newer convenience method until the change is evaluated against the whole client.

---

# 9. Phaser implementation patterns

## 9.1 Start with built-in capabilities

Use built-in operations where they cover the art need:

- `setTint` / `setTintFill` for short status feedback;
- alpha and blend modes for overlays and emission;
- `Graphics` for stylized impact rings, slashes, lightning, and masks;
- sprite sheets for authored outline/impact frames;
- generated textures for repeatable shapes;
- camera effects for rare, short global events;
- containers for grouping a sprite with an outline or accent.

These tools are easier to debug than a custom post pipeline and work with the project’s existing modular VFX organization.

## 9.2 A modular style helper

Create a client module such as `client/src/rendering/styleConfig.ts` (suggested location) to hold palette, outline, and material constants. Add `stylePipeline.ts` only after a measured need is proven. Keep all shader uniform values in one place and document target version. Avoid scattering color literals and outline radii across scene code.

Potential config shape:

```ts
export const inkStyle = {
  enabled: true,
  silhouetteColor: 0x17151a,
  playerWidth: 1,
  enemyWidth: 1,
  worldWidth: 0,
  alphaThreshold: 0.12,
  colorGradeStrength: 0.08,
};
```

The values are placeholders. 64 px assets can be overwhelmed by a two-pixel edge; tune by screenshots and target display size.

## 9.3 Alpha edge pipeline skeleton (conceptual)

The following describes the component responsibilities rather than claiming a drop-in API for every Phaser 3.55 patch:

```ts
// stylePipeline.ts — adapt constructor and shader template to installed Phaser types.
export class InkOutlinePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) {
    super({
      game,
      name: "InkOutline",
      fragShader: INK_FRAGMENT_SHADER,
    });
  }

  onPreRender() {
    // Supply texel size based on the source/target dimensions expected by this pass.
    // Also supply outline color, threshold, and width.
  }
}
```

Register once during renderer setup, then assign to a deliberately small test set. Verify whether the installed Phaser version expects `fragShader`, shader config, or a specific base class. Do not register a fresh pipeline per entity. Do not mutate global pipeline state per object unless the pipeline API guarantees object-scoped uniforms.

## 9.4 Better edge detection for sprite frames

An alpha outline needs to know the frame rectangle. A robust implementation should:

1. obtain the current frame’s UV bounds;
2. compute texel offsets in the correct source texture space;
3. clamp neighboring taps to frame bounds (or rely on padding);
4. preserve source alpha and Phaser’s object alpha;
5. handle tint/tint-fill semantics intentionally;
6. draw only outside the source silhouette for an outer contour, unless inner edge is desired;
7. avoid outlining semi-transparent VFX unless configured;
8. test animation frame changes and atlas rotation/packing.

If the API cannot pass frame bounds cleanly, bake the contour or use an outline atlas. A technically elegant shader is not worth frame bleed or flicker.

## 9.5 World render texture approach

For a scene-level style effect, render only the intended world layers into a `RenderTexture`, apply a shader or draw it through a post pipeline, then render HUD and debug elements separately. This provides scope, but it introduces render-target memory, extra compositing, and ordering complexity. It may also complicate camera scroll, zoom, and resize. Prototype with one map patch before changing all scene rendering.

## 9.6 Dither and palette shader

A restrained palette shader can quantize luminance or apply a small ordered dither. Its role should be to unify painted assets, not make unrelated assets look hand-drawn. At 1080×720, screen-space dithering can crawl as the camera moves. Prefer texture-space dithering baked into assets, or anchor the pattern to world coordinates with care. Disable or reduce it on text, particles, and signal colors.

## 9.7 Keep simulation separate

Never place movement or hit detection inside visual shader code. Keep the current server-authoritative state and client interpolation unchanged. Shader parameters may read presentation state (e.g. hit flash timer), but they must not decide whether an attack hit, whether a player is invulnerable, or where a collision occurred.

---

# 10. Character and enemy conversion

## 10.1 Conversion order

For each character:

1. Make a neutral silhouette sheet from idle, walk, attack, hurt, and death poses.
2. Strengthen the pose and weapon read in silhouette.
3. Assign faction and material colors.
4. Add broad light and shadow groups.
5. Add limited material marks and authored internal ink.
6. Add contour variation and cleanup animation consistency.
7. Test at actual screen size with other entities.
8. Add runtime accent only if a gameplay state needs it.

This sequence prevents texture polish from hiding a weak pose or inconsistent sprite registration.

## 10.2 Player priority

The player should read instantly among enemies and effects. Reserve a clear color block or rim accent. Keep the weapon direction clear. Preserve the existing aim/action feedback and hit tint semantics; if colors change, check shielded versus unshielded hits, shock status, and dash alpha from `entityRenderer.ts`.

## 10.3 Enemy threat hierarchy

Common enemies can share a baseline contour and texture density. Elites should have a distinct silhouette, more intentional accent marks, and a clear threat color. Avoid simply thickening every enemy outline, because large enemy populations can create a dense black mass. Use value, shape, and motion to indicate threat, and reserve the strongest graphic treatment for the active target or elite.

## 10.4 Sprite frame and hitbox separation

Art can extend beyond gameplay hitboxes. Preserve collision sizes and server behavior unless separately requested. After art changes, check visual center, weapon reach, HP-bar position, nameplate placement, and debug hitbox overlay. The player and enemy sprite origin should remain compatible with interpolation and map collision expectations.

## 10.5 Names and health bars

`nameLabel.ts` and enemy HP bar logic position labels relative to entities. A high-contrast outline can improve label clarity, but decorative texture and distressed edges should not invade small text. HP bars should stay flat enough to read quickly, with their border and fill colors selected against every map palette.

---

# 11. Environments, props, and tile maps

## 11.1 Build a value map first

Before adding detail, divide the map into foreground, combat plane, and background by value and contrast. Keep walkable ground, collision obstacles, and interactive objects easy to distinguish. The player’s feet and enemy silhouettes should not disappear into similar-value tiles.

## 11.2 Tile seams and outlines

Tile-based maps are particularly vulnerable to global edge detection. Adjacent tiles can produce artificial seams even when they represent one continuous surface. Prevent this with:

- tile art that intentionally joins at edges;
- seam-aware masks or layer-level processing;
- world texture generation with margins and correct sampling;
- selective authored boundaries rather than outlining every tile;
- lower edge sensitivity for the ground plane.

The project’s map assembly in `GameScene.ts` creates intermediate images from tiles. Inspect generated textures and their edge padding before adding any sampling shader. Black lines at every tile boundary will make the floor resemble a grid.

## 11.3 Prop silhouette and depth

Props should have a silhouette that identifies their function and collision footprint. Use contour breaks to indicate where the player can move behind or in front. Keep decorative strokes away from visual cues used for navigation. Match art depth to Phaser depth order rather than relying on darker color alone.

## 11.4 Environment texture density

Use texture density to separate near and far spaces. Near props may have more cuts and scratches. Distant surfaces should use larger marks and fewer details. If every tile has the same amount of texture, the map becomes uniformly noisy and actors lose prominence.

## 11.5 Reuse without obvious repetition

Tiles and props repeat. Add controlled variation using a few authored variants, color swaps within the palette, rotated/asymmetric decals where orientation remains plausible, and clustered damage states. Avoid random shader noise as a substitute for variation; it often creates crawling patterns and inconsistent material reads.

---

# 12. VFX, combat readability, and UI

## 12.1 Graphic VFX vocabulary

Combat effects can use comic grammar:

- tapered directional strokes for projectiles and slash trails;
- sharp radial bursts for impacts;
- irregular, broken rings for shock and pulse;
- angular silhouette clouds for dust and explosions;
- limited-frame hand-drawn jitter for energy;
- splats and chips with clear directional force;
- concise onomatopoeia only if it fits the game’s UI tone.

Keep the silhouette and timing more important than particle count. A 3-frame impact with a clear shape often reads better than many small circles.

## 12.2 Existing VFX modules

The client already separates `shock.ts`, `vortex.ts`, `bolter.ts`, `blood.ts`, and `castVfx.ts`. This gives a low-risk path to convert effects incrementally. Introduce shared helpers for inked rings, tapered strokes, impact bursts, and palette constants; keep per-skill timing and gameplay event wiring in their current modules. Avoid a single generic effect that erases differences between shock, healing, projectile, and melee skills.

## 12.3 Color semantics

Keep status colors consistent across sprite flash, particles, UI, and text. If blue means shield absorption, do not use the same blue for a dangerous enemy tell without a shape or animation difference. Pair color with shape, timing, and position. Check colors under common color-vision deficiencies and against bright map regions.

## 12.4 VFX compositing

Additive blend modes are useful for energy, but they wash out midtone detail if overused. Use normal alpha for ink and solid graphic shapes, then add only a narrow emissive core or accent. Avoid globally outlining all particles; they can turn into black confetti.

## 12.5 HUD integration

The HUD should share material and line language without sacrificing information. Use:

- clean outer panel shape with a few intentional chips;
- restrained paper/metal texture at low contrast;
- strong type hierarchy and sufficient background opacity;
- decorative ink away from counters and cooldown masks;
- clear rarity and state colors;
- consistent corner, border, and shadow rules.

The project has card art, tooltips, a stats HUD, inventory and character screens. Convert one component family at a time and check every state: hover, drag, cooldown, rarity, selected, unavailable, and multiplayer party display.

---

# 13. Performance and compatibility

## 13.1 Cost model

An outline shader’s cost is primarily fragment count multiplied by texture taps and overdraw. A 64×64 sprite is small, but many overlapping sprites and multiple passes add up. A full-screen pass processes 777,600 pixels at 1080×720 before device pixel ratio and scaling effects; several neighbor taps per pixel cost far more than a pass over one actor. A second render target adds memory bandwidth and compositing.

Measure on representative scenes, not a blank map. The Warden combat scene can contain multiple players, enemies, projectiles, HP bars, damage numbers, and skill effects simultaneously.

## 13.2 Keep draw calls predictable

- register shared pipelines once;
- avoid per-frame texture generation;
- reuse graphics objects and clear/redraw only when needed;
- group compatible art and minimize unnecessary pipeline switching;
- avoid a separate render texture for every sprite;
- cache static generated map layers;
- do not update uniforms or rebuild objects in hot loops without measurement.

## 13.3 Resolution and scaling

The game’s 1080×720 design resolution is scaled with FIT. On a physical display the canvas can be fractional or device-pixel-ratio scaled. Check:

- one-pixel and two-pixel ink at common window sizes;
- diagonal edges for shimmer;
- text aliasing;
- line width when camera zoom changes, if any;
- high-DPI and browser zoom behavior;
- texture bleeding along atlas frame edges.

If crisp pixel art is desired, choose integer scaling or design a line weight that tolerates non-integer presentation. Do not assume Phaser’s `pixelArt` setting guarantees every custom shader remains pixel aligned.

## 13.4 Canvas fallback

Canvas cannot execute a custom WebGL shader pipeline. The authored assets must still carry the central style. For a fallback, keep the outline baked into images, use Phaser shapes and tint where supported, and omit advanced edge effects gracefully. Confirm the renderer before registering or assigning WebGL-only pipelines.

## 13.5 Accessibility and motion

Keep flashing short and avoid full-screen high-frequency flicker. Preserve readable text, distinct status shape cues, and sufficient contrast. Provide or respect reduced-flash settings if the game later adds them. Ink texture should not obscure health, cooldown, hit, or danger information.

---

# 14. Production migration plan

## Phase 0: baseline capture

Capture screenshots/video of lobby and combat at common scales. Record entity counts, browser, renderer, current FPS display, and current issue list. Save unmodified reference captures. This establishes whether later costs or readability regressions come from the style pass.

## Phase 1: style proof

Convert one player sheet segment, one enemy, a small map patch, one projectile, one impact effect, and one HUD panel. Keep all effects optional behind a development config. Compare original and new presentation at normal gameplay size and under movement.

## Phase 2: asset system

Lock palette, line rules, material mark families, and export settings. Create reusable brushes, templates, palette swatches, outline masks, and animation check sheets. Define naming and ownership rules for source files and generated exports.

## Phase 3: first playable slice

Convert one whole room/map slice and all objects visible in it. Include common enemy, elite, player, loot/card, projectile, damage number, skill, and HUD states. This proves the style across actual gameplay systems rather than isolated art.

## Phase 4: shader trial

Only after the first slice works, test one optional pipeline: e.g. thin alpha dilation on selected actor sprites. Add debug toggles for enable, width, threshold, and color. Verify atlas edges, tints, renderer fallback, scene shutdown, and performance. Compare the same screenshot with the shader off.

## Phase 5: content conversion

Convert by asset family with a review gate per family: player, enemy class, map tiles, props, skills, cards, HUD, lobby. Automate only safe mechanical checks such as dimensions, transparent bounds, naming, and missing frames. Human review remains necessary for contour quality and readability.

## Phase 6: cleanup and final tuning

Remove temporary debug styles, consolidate constants, document exceptions, and tune line weight and palette across the complete game. Verify scene transitions, room callbacks, multiplayer interpolation, and all UI states remain intact.

## Suggested acceptance gates

- silhouette recognizable in grayscale and thumbnail;
- important edges do not flicker through animation;
- map seams do not become accidental ink grids;
- player and nearest threat remain readable during dense combat;
- damage/status colors retain meaning;
- HUD text remains legible at standard display scale;
- no atlas bleed or outline leakage;
- Canvas fallback remains coherent;
- performance is acceptable in the densest representative fight;
- shader can be disabled for A/B review.

---

# 15. Validation, art bible, and troubleshooting

## 15.1 Review matrix

| Review | Questions |
|---|---|
| Silhouette | Can I identify faction, direction, and weapon without texture? |
| Value | Does the actor separate from floor, wall, and effects in grayscale? |
| Color | Are gameplay signal colors reserved and consistent? |
| Line | Are exterior, interior, and texture lines clearly ranked? |
| Material | Does metal differ from cloth, stone, and organic material? |
| Animation | Does line and shadow remain coherent from frame to frame? |
| Scale | Does the art work at native source size and actual display size? |
| Combat | Can I read target, projectile, hit, warning, and damage under load? |
| Performance | Are dense scenes stable with the effect on? |
| Fallback | Is the look still coherent without custom WebGL effects? |

## 15.2 Common failures

### “It looks like a black sticker around every sprite.”

Reduce line weight, break contours where light or material calls for it, paint more internal form, and reserve the strongest line for important actors. Check whether the shader is outlining semi-transparent pixels or unrelated overlaps.

### “The map is a grid of black seams.”

Disable global edge detection on the ground, fix tile-edge art, process a composite world texture, or use selective contours. Inspect the intermediate generated map texture for transparent gaps and sampling seams.

### “The shader looks great zoomed in but bad in game.”

Tune in the 1080×720 presentation and common FIT scales. Remove microtexture, simplify hatching, and verify integer/fractional edge behavior.

### “Characters all look like the same material.”

Reduce the global filter. Restore material-specific shadow hues, highlights, and marks. Give each family an authored texture vocabulary.

### “Outlines flicker on animation.”

Check frame padding and UV bounds, semi-transparent antialiasing, changing silhouette gaps, and one-pixel sampling. Bake contours into frames if the live result remains unstable.

### “The whole image is muddy.”

Separate value groups, lower background contrast, simplify broad texture, reserve bright colors for focal/gameplay elements, and use stronger light planes instead of more black contour.

### “WebGL works, Canvas looks wrong.”

Move core style into source assets and use a fallback treatment. Treat a shader as enhancement, not the only place where contours and shading exist.

## 15.3 Art bible contents

Once the proof is approved, record:

- style intent and reference board;
- palette swatches with semantic roles;
- line weights and contour examples;
- material texture examples;
- key-light and shadow rules;
- faction and enemy shape grammars;
- VFX silhouettes and color semantics;
- UI frame, typography, and readability rules;
- sprite dimensions, pivots, atlas padding, export settings;
- acceptable shader use and exceptions;
- before/after examples at in-game scale;
- review checklist and named owners.

---

# 16. Appendix: starter code and checklists

## 16.1 Non-shader inked ring with Phaser Graphics

This style of effect fits the project’s existing VFX modules. The following is a conceptual helper; tune path and timings to the target Phaser 3.55 types:

```ts
export function makeInkedPulse(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  maxRadius: number,
) {
  const g = scene.add.graphics();
  g.setDepth(30);

  const duration = 240;
  scene.tweens.add({
    targets: { t: 0 },
    t: 1,
    duration,
    onUpdate: (tween) => {
      const t = tween.getValue();
      g.clear();
      g.lineStyle(3, 0x17151a, 0.9 - t * 0.55);
      g.strokeCircle(x, y, maxRadius * t);
      g.lineStyle(1, color, 0.95 - t * 0.75);
      g.strokeCircle(x, y, maxRadius * t * 0.88);
    },
    onComplete: () => g.destroy(),
  });

  return g;
}
```

Avoid allocating a high number of long-lived Graphics instances. For repeated effects, pool objects or use animation frames. Draw order and camera scroll behavior should match the existing VFX conventions.

## 16.2 Sprite conversion checklist

- [ ] Silhouette reads with all texture hidden.
- [ ] Main pose and facing direction are obvious.
- [ ] Local colors match the game palette.
- [ ] Shadow shape explains volume.
- [ ] Material marks follow the form.
- [ ] Contour has a clear outer/inner hierarchy.
- [ ] Frame registration matches existing animation.
- [ ] Outline does not touch atlas-neighbor frames.
- [ ] Thumbnail and actual-scale checks pass.
- [ ] Status tints and hit flashes remain visible.

## 16.3 Shader trial checklist

- [ ] Confirm installed Phaser version and declarations.
- [ ] Register one shared pipeline instance.
- [ ] Scope it to a test object or isolated world target.
- [ ] Supply correct frame bounds and texel size.
- [ ] Check tint, alpha, blend, and camera behavior.
- [ ] Check animation frame changes and atlas packing.
- [ ] Compare WebGL and Canvas.
- [ ] Measure dense combat, not an empty scene.
- [ ] Add a development toggle for A/B inspection.
- [ ] Remove shader if authored assets already provide the needed result.

## 16.4 Recommended experiment order

1. Repaint one sprite with no runtime outline.
2. Compare painted contour to an outline-frame variant.
3. Test a 1-texel alpha-dilation outline on that one sprite.
4. Test sprite animation and atlas edges.
5. Test under hit tint, dash alpha, shock tint, and enemy damage.
6. Test at 100%, 75%, and a fractional browser scale.
7. Test multiple enemies and VFX.
8. Keep the simplest approach that preserves the intended art.

## 16.5 Suggested module boundaries

```text
client/src/rendering/
  styleConfig.ts       palette, line, and tuning values
  styleAssets.ts       keys and metadata for variants/masks
  stylePipeline.ts     optional shared WebGL pipeline
  styleDebug.ts        development-only toggles and inspection

client/src/vfx/
  existing skill modules call shared graphic helpers as needed
```

These are recommendations, not files created by this report. Keep rendering code out of server systems and preserve the existing split between game logic, VFX, UI, and entity presentation.

---

# 17. References

The sources below support the history, visual principles, and Phaser API discussion. The Phaser documentation is version-sensitive; use the project’s installed package as the final API authority.

1. **Computer Graphics World, “A Fine Line”** — discussion of Borderlands’ concept-art direction, hand-painted textures, ink, and mix of traditional rendering techniques: <https://www.cgw.com/Publications/CGW/2009/Volume-32-Issue-11-Nov-2009-/A-Fine-Line.aspx>
2. **Computer Graphics World, Borderlands art direction blog** — describes thick outlines and rich hand-painted textures: <https://www.cgw.com/CGW-Blog/2009/November/Borderlands.aspx>
3. **Gearbox explanation of the art technique, reported by Destructoid** — summarizes hand-drawn textures, software-generated outlines, and stylized shadows: <https://www.destructoid.com/borderlands-explains-its-not-cel-shaded-actually-art-style/>
4. **Side, “Finding Innovative Art Solutions for One of Gaming’s Best-Known Franchises”** — production perspective on the fact that the recognizable look is not a one-button cel-shader and depends heavily on art and lines: <https://side.inc/lab/finding-innovative-art-solutions-for-one-of-gamings-best-known-franchises>
5. **Cook and Becker interview with Borderlands 3 art director Scott Kester** — later evolution, PBR context, hand-made art, and hatching-based experiments: <https://www.cookandbecker.com/en/article/224/borderlands-3-art-director-scott-kester-on-communicating-an-attitude.html>
6. **Official Phaser concepts: Game Object components** — pipelines and Game Object rendering concepts: <https://docs.phaser.io/phaser/concepts/gameobjects/components>
7. **Phaser 3 API docs: Graphics** — Graphics Game Object behavior and rendering: <https://photonstorm.github.io/phaser3-docs/Phaser.GameObjects.Graphics.html>
8. **Phaser 3 API docs: GraphicsPipeline** — pipeline concepts and WebGL geometry pipeline details: <https://photonstorm.github.io/phaser3-docs/Phaser.Renderer.WebGL.Pipelines.GraphicsPipeline.html>
9. **Phaser 3 API docs: Pipeline component** — Game Object pipeline and post-pipeline references: <https://photonstorm.github.io/phaser3-docs/Phaser.GameObjects.Components.Pipeline.html>
10. **Gearbox/2K art-style sample pages (Borderlands 2 art book)** — authored style rationale and the interplay between bold hand-painted design and rendering: <https://ptgmedia.pearsoncmg.com/images/9780744014372/samplepages/9780744014372_bl2_sample.pdf>

---

## Closing direction

The style change should begin with the player, one enemy, one map patch, and one combat effect. Make those samples feel like one art team created them. Once line, value, palette, and texture rules hold up in a crowded gameplay screenshot, scale the rules to the rest of the game. Phaser should compose and enhance that artwork; the assets should carry the identity.
