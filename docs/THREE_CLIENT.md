# Three.js client: style, renderer and asset guide

`client/` is the game's frontend. It draws 2D art with Three.js in an inked, Borderlands-like comic style, on painted maps. The older Phaser client was removed on 2 January 2027; it is still in the git history.

This file replaces the 300-page *Hand-Inked Comic Book 2D Art Production Manual*. Most of those pages repeat one template. The parts that add something are condensed here, next to separate research (sources at the end).

## 1. Run it

| What | Command |
|---|---|
| Play | `npm start` in `server/`, then `npm start` in `client/` |
| Look at the art without a server | open `http://localhost:1234/?demo`, `?demo=breach` or `?demo=macragge`. `?demo&ally` adds a knocked teammate, to look at the revive. Bosses, stages and the shop need the server |
| Type check, build | `npm run typecheck`, `npm run build` in `client/` |
| Pack a character after editing its `.aseprite` file | `npm run figures -- player --pack` in `client/` |
| Rebuild the painted maps | `npm run maps` in `client/` |
| Redraw the lobby with the loading picture, the card sheet, the map 2 tiles | `npm run lobby`, `npm run cards`, `npm run art` in `client/` |
| Pack the cards after editing `art-src/cards.aseprite` | `npm run cards -- --pack` in `client/`. Without `--pack` it redraws them and overwrites your edits |
| Look for stutter, without a server | `npm run bench` in `client/` |
| Take screenshots of the running game | `node tools/look.mjs` in `client/` (see the top of the file) |
| Serve a built copy, which loads faster on phones | `npm run host` in `client/` |

Run `npm install` in `client/` once. It needs `server/` beside it, because the texts on the cards read the numbers in `server/src/config`.

`?demo` plays by itself until you press a key. `?demo=breach&cards=sword,bash,servo` puts those cards in your hand. Its damage and enemy behaviour are made up; use it to judge the look, not the balance.

| Keyboard and mouse | Xbox controller | Action |
|---|---|---|
| WASD, mouse | Left stick, right stick | Move (eight directions), aim. With the right stick at rest the game aims, as on phones: at the nearest enemy where you walk, else the nearest one. A dash then goes where you walk |
| Left button, right button, Space, 1, 2 | RB, RT, B, X, Y | Card slots (hold to repeat) |
| E | A | Next to a knocked teammate: revive. On an altar: call the boss. Else take the card being read, else the nearest. E on a card nobody reads fills an empty slot first |
| F, then a slot key or a click on a slot | D-pad up, then D-pad left or right, then A | Equip the card being read. The replaced card goes to the inventory. Esc, right click or B cancels |
| Hover a card on the ground for 0.4 s | Stand near it | Read it under the minimap, with buttons to equip and to take it. It stays open while the mouse goes there. Right click on the card takes it, left click picks it up to place it |
| Q (Shift+Q back), or the arrows on the card | D-pad left, right | Read the next card nearby, without pointing at it or walking there. With a mouse it closes after 6 s, or when you hold fire |
| I, C | Menu (≡), View (⧉) | Inventory, character |
| X, or click beside the window | B | Close the inventory or character window |
| Hold the key of a Shield Bash, level 5 or more | The same | Run behind the shield, steered by the aim, and strike at the end or on letting go |
| Click a card in the inventory | D-pad or left stick, A | Equip, compare or discard; B goes back |
| Hover a card in the inventory | Y | Show the details of every card you go over, until you press Y again |
| Compare in that menu | X | The card next to one you wear, first the same skill. Mouse wheel, arrow keys or D-pad up and down go to another; "Equip in this slot" or A puts it there |
| Enter, or click a sign | A play, Y co-op, X load out | Lobby. Typing a room code needs a keyboard |
| L | | Style panel: outline, hatching, halftone, impact frames, shake, grade |
| Wheel | | Zoom |
| F9, then H or the button | | Developer view: frame rate, draw counts, hitboxes on or off |

### Phones and tablets

Any touch switches to the touch layout; a mouse, key or controller switches back. Phones play sideways.

| Touch | Action |
|---|---|
| Left thumb anywhere on the left 40% of the screen | The stick comes to the thumb. Loot and lobby signs under the finger go first. Move, and aim: at the nearest enemy in that direction, else the nearest one, else straight ahead |
| Tap a card in the row at the bottom right | Use it with that aim. A dash goes where you walk |
| Hold a card, drag off it, let go | Aim it yourself. It goes off when you let go; drag back onto the card to leave the aim to the game |
| Rest a finger on a Shield Bash, level 5 or more | Run behind the shield. Drag to steer, let go to strike. A tap strikes at once |
| Tap loot | Read it under the minimap. Standing on loot does the same when no enemy is near. **Equip now** puts it in your hand: tap the card to replace. Loot can also be dragged to the bag button, an open bag or a card |
| Slide the loot card left or right | The next or previous card nearby. The card being read has a bright edge in the world |
| Hold the loot card | All its numbers, and how it compares with yours, until you let go. Otherwise it only says Better, Mixed, Weaker or New card |
| Revive, under a knocked teammate | Raise the Aegis |
| Bag and person, on the rim of the minimap | Inventory, character. The same button closes it. A beating number on the person: skill points to spend |
| Two fingers beside the stick, spread or pinched | Full screen, or back. After pinching out of it, Play no longer turns it on. iPhones have no full screen for pages |
| With the inventory open | Tap a card to equip, compare or discard it, drag it to a place, hold it to read it |

`src/input/touch.ts` reads the fingers. The cards are the HUD's own slot row, moved by the `.touch` rules in `src/style.css`. Phones (`src/device.ts`) load the large sheets and maps at half size.

New buttons: use `button()` or `onPress()` from `src/ui/dom.ts`, never `onclick` alone. After a quick swipe browsers send no click for the next tap.

### Load out

The lobby's Load out sign opens a window with every skill as a level 1 card. The player always has five, all different: choose a card, then a slot (or the other way round), or drag it. A card already in another slot trades places.

- The choice is kept in the browser (`src/loadout.ts`) and sent when joining a room, or with message 23 while waiting in a co-op lobby.
- The server checks it (`readLoadout` in `server/src/config/loadout.ts`: exactly five, known, different) and deals the cards at every start, also after a death (`server/src/systems/starterCards.ts`). Anything invalid, and the Phaser client, which sends nothing, gets the usual five.
- Shield is not offered: it has no cast, and a level 1 card adds nothing. To offer it, add it to `LOADOUT_SKILLS`.

### Minimap

`src/ui/minimap.ts`: you in the middle, players green, enemies red, the elite an orange skull, chests gold, the open exit a green ship. It reaches 820 world units. Everything further away waits at the rim, in its direction, also the zones whose enemies have not appeared yet (`zonesDone`). Top right on every device.

### Loot and chests

- `src/ui/lootcard.ts`: the panel under the minimap, upright on every device. It shows only what changes against your best card of the same skill: gains in green, losses small in red, and a verdict (Better, Weaker, Mixed). The verdict (`compareCards` in `facts.ts`) measures each change against the best roll there is and then by its place in the desirable stats: the first counts double, the last half. Every card the player can look through has its gold value on the corner, but not the hand. On phones it is a short version that fits between the minimap and the hand. **The hand never moves and nothing may cover it**, also not the card being carried.
- `compareCards` in `src/ui/facts.ts` works that out with the server's numbers and leaves out bonuses the server ignores for a skill, such as area on a bolter. If the server changes which skills use a bonus, change `DAMAGE_MOD` and `AREA_MOD` there.
- `src/render/lootcards.ts`: cards on the ground. They have their own simple drawing, a border in the colour of the rarity and one sign for the skill, because the real paintings turn to noise at 40 pixels. The real one shows when the card is read.
- `src/ui/cards.ts`: all dragging, also `carry()`, the card in hand after Equip now.
- `src/game/chests.ts`: draws chests and the opening. A boss leaves one with drawings of its own (`bosschest`). Cards the server drops beside a chest that just opened fly out of it one by one; the XP follows as blue sparks. A dying elite does the same without a chest (`pinata`).
- `src/game/nearby.ts`: which loot can be browsed. It floods the ground around the player, so a card behind a wall or across lava counts only if the walk to it is at most 400 units (`BROWSE_RANGE` in `main.ts`).
- `src/game/aegis.ts`: the revive dome. Two drawings, one behind and one in front of the player, with a pane of light between them (`Kind.dome` in `fx.ts`). The server owns its health and clock: see [MECHANICS.md](MECHANICS.md#knocked-and-revived).
- `src/game/servos.ts`: servo-skulls and Necron constructs with their beams, each in one draw call. The server says who is the target and when a volley goes off.
- `src/game/spikes.ts`: the slam. Rows of slanted rock follow the server's hit box at its real width and end in one great spike. Enemy slams have a red outline.
- `src/game/bosses.ts`: stages, warnings on the ground, phase changes and deaths of bosses. A warning is a cone or circle (`Kind.warn`) or a lane for shots, runs and slams (`Kind.lane`). Warnings use the numbers of `server/src/config/bosses.ts` and `weaponSkills.ts`. See [MECHANICS.md](MECHANICS.md#bosses).
- `src/ui/shop.ts`: the shop window, a brass shrine drawn with CSS and generated cogwheels. Pressing inventory cards marks them, and the one big button sells them all or buys the chosen card. Every answer of the server (`shop`) and every change of gold redraws it. Controller: A marks, X compares, Y asks for new cards, RB deals, B goes back.
- `src/ui/compare.ts`: a card next to an equipped one, for the inventory and the shop.
- `src/game/coins.ts`: gold of the fallen. Coins hop out and fly to the player, at most 160 at once in one draw call, without a texture. The purse in the HUD counts a coin when it arrives; the server has already added it.

### Play from other PCs and phones

Everything goes through port 1234: the page server listens on every network address and passes lobby calls and game sockets to the game server on 2567 (`client/lan.ts`). Start `server/` and `client/` as usual, open the port once, and visit `http://<address of the host PC>:1234`.

| The game runs on | In a Windows PowerShell opened as administrator, in the repo folder |
|---|---|
| Windows | `powershell -ExecutionPolicy Bypass -File .\lan.ps1` |
| WSL | `powershell -ExecutionPolicy Bypass -File .\lan.ps1 -Wsl`. Again after each restart of WSL, because its address changes. Add `-Distro <name>` if it is not your default one |
| Close the port again | add `-Remove` |

- The script prints the address to open. It lets in only devices on the same network. Friends elsewhere need a private network such as Tailscale; do not open the port on the router, because the page server is a development tool.
- In WSL, run `npm install` inside WSL: `node_modules` from Windows does not work there. Keep the repo in the Linux home folder; under `/mnt/c` it is slow and does not notice edits.
- Page opens on the host but not on a phone: check that both are on the same Wi-Fi, not a guest network, which often separates devices.

The browser reports a controller only after its first button press. The on-screen key labels follow whichever device was used last (`src/input/pad.ts`).

## 2. The style in one page

**Borderlands is not cel shading.** The studio says so itself: textures are painted and inked by hand, and a shader only adds the outer outline. Copying only the outline gives a flat cartoon. The look comes from five things, in this order:

1. **Silhouette.** You recognise the character filled in with black. Fix this first; no shader can.
2. **Value groups.** Two or three clear light/dark areas per figure, readable when small.
3. **Ink with a hierarchy.** Outer contour thickest, overlaps medium, folds thin, texture thinnest. Never one even sticker line all around.
4. **Painted base.** Broad gouache-like colour, few gradients, hatching that follows the form, chipped edges.
5. **Restraint.** Too much ink reads as dirt. Busy on the focus (face, weapon), quiet elsewhere. Ground stays calmer than characters.

**Impact frames** come from hand-drawn animation: at the moment of contact, one to three drawings are replaced by pure high-contrast ones, with speed lines aimed at the contact point. The timing is long wind-up, very short strike, long settle. Action is held at about 12–14 drawings a second even though movement stays smooth.

### Rules

| Do | Avoid |
|---|---|
| Near-black ink `#140f1c`, warm paper `#fff3dc` | Pure black and pure white |
| Light from the upper left, always | A different light per sprite |
| Effects with a start, a peak and a decay | Soft fades and glowing blur |
| Danger shown by shape and value | Danger shown by colour alone |
| Every loot card has a beam, a shape and a colour | Loot that blends into the floor |
| Impact frames for big moments only | Flashing on every hit |

## 3. How the renderer does it

| Look | How | File |
|---|---|---|
| Characters and props | Drawn frame by frame by a small drawing studio, five directions each, mirrored for the other three | `tools/studio/` |
| Volcanic ground | A shader paints rock, ash and grass from a small distance map **once, while loading**, into pictures of 2 pixels per world unit. Each frame only shows them, and adds moving lava and light | `src/render/land.ts`, `tools/build-maps.mjs` |
| Lobby | One ready-lit picture. Lamps flicker, screens and flames pulse, and cut-outs of the same picture cover whoever walks behind them. Walls, signs, lamps and cut-outs are in `maps/volcano/hall.json`, which the server uses for rooms made with `maps: "volcano"`. Move things in `tools/studio/hall.js`, then `npm run lobby` | `src/render/hall.ts`, `tools/build-lobby.mjs` |
| Loading screen | Its look is in `index.html`, tips and bar in `loading.ts`. It lies over the whole page, so banners can be rehearsed behind it unseen | `src/ui/loading.ts` |
| Playable on a slow graphics card | After about a second of slow frames: every second frame on fast screens, then a lower resolution. It stays that way until you reload | `adapt` in `src/render/stage.ts` |
| Cel shading on flat sprites | A second image per sheet stores the surface direction; light falls in flat steps | `src/render/sprite.ts` |
| Outline with uneven weight | Distance to the silhouette, thicker on the shadow side, redrawn about 7 times a second | `src/render/sprite.ts` |
| Animation | Real drawn frames; walk speed follows the distance covered | `src/game/actors.ts`, `src/render/atlas.ts` |
| Standing props | Loose map tiles that belong together are joined, get a shadow and sort by their feet | `src/render/map.ts` |
| Slashes, explosions, lightning, blood, cracks | Drawn by shaders, 14 steps a second, no textures | `src/render/fx.ts` |
| Impact frames, halftone, grade, page edge | One full-screen pass | `src/render/stage.ts` |
| Damage numbers, "KRAK!" bursts, bars | 2D canvas on top | `src/render/overlay.ts` |
| HUD, cards, panels | HTML and CSS, with your `HUDBL2.png` | `src/ui/`, `src/style.css` |

**Data flow.** `src/net/session.ts` joins the room. `src/game/world.ts` compares the synced state with what is on screen every frame and creates, moves or removes things. A changed `hitSeq` becomes a hit; a missing enemy becomes a death. `src/main.ts` holds input and prediction, using `src/maps/movement.ts`, the same file as the server's, and `src/systems/prediction.ts`.

**Skills under a held button.** The client asks for the next cast 120 ms early and the server lets it go the moment the slot is ready (`EARLY_CAST` in `GameRoom.ts`), so the rhythm does not depend on the connection. Timers are times of the server's clock: use `serverNow()` of `src/net/clock.ts`, never `Date.now()`. Shock keeps the arm out between two casts (`Actor.zap`), and a fast claw or sword is drawn quicker instead of being cut off (`haste`). All lightning is one shape, filled anew (`src/render/bolts.ts`): one draw, and nothing is made or thrown away in a fight.

**Walls** answer. Walking against something scuffs it where the body touches: dust on rock, sparks on lava, drops on water (`World.rub`). A skill that reaches rock breaks on it and is gone (`breakOn`). A bolt disappears in the last body it can hit, without waiting for the server (`meets`).

**Hits** are kept quiet so fights stay readable. An ordinary hit is a white flash and a number; the lost health stays white on the bar for a moment, then drains. **Impact frames** (the whole screen turning to ink) play only when an elite dies. Pages are held 0.06 s each. At most one sequence per 1.2 s, to stay below the three-flashes-a-second limit for photosensitive players. They start switched off for people whose system asks for reduced motion, and the L panel turns them off for anyone.

**Things that must stay true**

- Drawing never changes gameplay. Hit-stop freezes drawings, not movement or network.
- Effect sizes come from the server's radius and range. If a skill's shape changes, change its case in `world.ts`.
- The server is always told a 1280×720 view, whatever the zoom, because it uses that to spawn enemies.
- Sheets face left. The code mirrors them for right, and mirrors the light so it stays upper left.

### Keeping it smooth

A new shader, picture or sprite freezes the game for a moment the first time it is drawn. So:

- **Load in parts, each behind the loading screen** (`enterMap` and `loadGameMap` in `src/main.ts`). `stage.warm()` builds the shaders and really draws a thing once.

  | When | What | Where |
  |---|---|---|
  | Opening the page | The hall and the player | `World.preloadLobby()` |
  | Waiting in the lobby | Ground shaders and files of Cinder Reach, in the background | `getReady()` |
  | First map of a session | What every map needs: effects, chests, shop, loot. New kinds of drawing belong here | `World.preloadGame()` |
  | Every map | That map and only its enemies and bosses. The map before is thrown away | `World.cast()`, `setMap()` |

- **The loading screen waits for the graphics card**, which works later than the code: `gpuDone()`, then `evenly()`. Meanwhile message 30 tells the server to leave the player in peace.
- **Ground shaders take longest to build** (over a minute on a throttled laptop with an empty cache), so one of each is kept for good: `buildGround` in `src/render/land.ts`.
- **Reuse, do not rebuild.** Sprites and effects go back into a stock when they are done (`sprite.ts`, `fx.ts`).
- **Draw many things at once** (`src/render/batch.ts`). Effects of one kind are one draw call, listed in `MANY` in `fx.ts`, and so are all shadows of one sheet. With more than `CROWD` enemies in view (`world.ts`) each gets simpler effects.
- **Others walk evenly** from one server update to the next (`glide` in `src/game/actors.ts`). The server sends about 20 a second.
- **Measure, do not guess:** `npm run bench` plays the lobby and three fights by itself and prints the slowest frames. F9 shows the frame rate in the game. The "test sum" line tells whether the computer itself slowed down.

### Where to tune

| To change | Edit |
|---|---|
| Default strengths, zoom, steps per second | `src/look.ts` |
| Per-map shadow and light colour, ground brightness | `MAPS` in `src/render/map.ts` |
| Character size, animation speed, blood colour | `FIGURES` in `src/game/actors.ts` |
| Which hits trigger what | `checkHit` and `kill` in `src/game/world.ts` |
| Colours and layout of the HUD | `src/style.css` |

## 4. Art files

| File in `client/` | What it is |
|---|---|
| `art-src/player.aseprite` | The main character: 390 frames, one tag per animation and direction (`walk_s` is down, `walk_n` is up) |
| `art-src/player_arms.aseprite` | The main character with power sword and shield: `sword` 8, `bash` 7, `charge` 8. A second sheet, because the first is close to the largest size graphics cards take. `actors.ts` swaps them |
| `art-src/servos.aseprite` | Servo-skull (`skull`) and Necron construct (`splinter`). Swords, shields and servos are modelled in `tools/studio/weapons.js` |
| `art-src/{orck,tyranid,tau,mechanicus,caster,chaos,necron}.aseprite` | Enemies |
| `art-src/{props,big}.aseprite` | Map props; `big` holds the gunship, the Chaos shrine and the Necron monolith. The Necron pieces are in `tools/studio/necrontyr.js` |
| `art-src/{magos,overlord,bloodsworn,bloodsworn_demon}.aseprite` | Bosses. Khar's last form is a second sheet. Modelled in `tools/studio/bosses.js` and `khorne.js` |
| `art-src/{stages,vendor,portal}.aseprite` | The circles bosses rise from, the tech-priest of the shop, the Chaos portal |
| `art-src/{eden,rome}.aseprite` | Plants and marble of Macragge (`tools/studio/eden.js`) |
| `art-src/chest.aseprite` | The chest: `shut`, `rattle`, `open`, `looted`. Modelled in `tools/studio/chest.js`; redraw with `npm run figures -- chest` |
| `art-src/bosschest.aseprite` | The chest a boss leaves, same four moves and same file (`chest(true)`); `npm run figures -- bosschest` |
| `art-src/aegis.aseprite` | The revive dome: `form`, `hold`, `hurt`, `shatter`, `bless`, each as `_back` and `_front`. Modelled in `tools/studio/aegis.js`; redraw with `npm run figures -- aegis`. The player's own part is `kneel`, `knocked` and `rise` in `art-src/player.aseprite` |
| `art-src/spikes.aseprite` | The slam spikes: `rise` and `fall` for the clusters `a`, `b` and `big`, in five directions. Modelled in `tools/studio/spikes.js`; redraw with `npm run figures -- spikes` |
| `art-src/cards.aseprite` | The twelve skill cards, base and upgraded (sword, bash and servo in a fifth row, see `artFrame` in `src/ui/cards.ts`), on layers (backdrop, behind, subject, front), and a border per rarity. Drawn by `tools/studio/cardmodels.js` and `cardpaint.js`, packed into `public/ink/cards.webp` |
| `public/ink/hall.webp`, `hall.over.webp` | The lobby: one picture of a modelled hall (`tools/studio/hall.js`, light and sky in `hallpaint.js`), and the pieces of it people can stand behind |
| `public/ink/loading.webp` | The loading screen (`tools/studio/keyart.js`) |
| `public/ink/<name>.webp`, `.data.webp`, `.json` | Packed from the above. This is what the game loads; never edit it |

**To edit a character:** draw on the `ink` layer, keep the tag names, save, then run `npm run figures -- player --pack`. The number of frames in a tag may change. The hidden `surface` layer holds light directions: leave it alone. If you repaint a figure with a new shape, light on the new parts is flat until that layer is redrawn.

**Without `--pack` the command draws the figure again and overwrites your edits.**

Player animations: idle 8, walk 14, strafe 14, halt 4, shoot 5, slash 8, slam 8, cast 5, dash 2, hit 2, die 8. Enemies: idle 6, walk 8, attack 6, hit 2, die 7 (Chaos: walk 10, sword 8, bash 7, charge 8). Directions: s, sw, w, nw, n; the game mirrors the left-facing ones for the right.

`art-src/` is not in git because it is over 100 MB. Add the ones you edited by hand: `git add -f art-src/player.*`. On a new computer `npm run figures` and `npm run cards` draw the rest again.

Rules for new drawings: light from the **upper left**, transparent background, **no cast shadow, glow or floor line** (the renderer adds shadow and outer outline), same foot position in every frame.

### Painted maps

A run loops for ever: **Cinder Reach → Blackstone Breach → Macragge → Cinder Reach → …** (`next` in `server/src/config/mapRegistry.ts`). You arrive in a gunship and leave in one. In Blackstone Breach Chaos marines hold the west, Necrons the east, and both spawn along the front between them. On Macragge, Chaos comes through three portals, Orcks hold a fort with the chests in the south, and the ship waits in the south-east. The north-east is the domain of the world boss. Another map, Rustgut Sump, is finished but out of the loop; to add it, change `next`.

The maps are made by `tools/build-maps.mjs`, which writes the same JSON to `client/src/maps/volcano/` and `server/src/config/maps/volcano/`. Only orcks spawn on the green ground of Cinder Reach and Rustgut Sump. The server uses these maps for rooms opened by this client (`?maps=volcano`); Phaser rooms keep map 1 and map 2, and a Phaser player cannot join a volcanic room.

A map is 160 x 96 tiles unless its entry has a `size`; Macragge has 192 x 112. Its `arena` is the domain of the world boss, `heart` the marble in the middle and `door` the one way in, which the script checks. The JSON carries the arena as `domain`, and `eden.ts` paints everything in it as scorched earth, black cliffs and blood (`realm()`).

If a map changes shape, check the `stage` of its boss in `mapRegistry.ts`: it needs its radius (180, world boss 360) plus 20 units of open ground all round. `npx tsx test/bosses.ts` in `server/` checks that.

### Prompt templates

For an image generator. Fix faces, hands and weapons by hand afterwards, and check every frame against the first.

**Character master**

> Full-body game character, [WHO, ARMOUR, WEAPON], facing left, three-quarter top-down view, neutral combat stance. Hand-inked comic art: painted gouache base in 5–7 flat colours, confident brush-pen lines with varied weight, heavy outer contour, thin inner folds, sparse hatching in the shadows only. Light from upper left. Clear silhouette, readable at 64 pixels. Plain transparent background, no shadow, no text.

**Animation row**

> The same character as the reference image, identical armour, colours and proportions. [6]-frame [WALK / ATTACK / DEATH] cycle in one horizontal row, equal cells, feet on the same line, facing left. Frame 1 [POSE] … frame 6 [POSE]. Same ink style. Transparent background, no shadow.

**Avoid (negative prompt)**

> photorealistic, 3D render, smooth airbrush gradient, uniform outline, sticker border, drop shadow, glow, bloom, blurry, extra limbs, cropped weapon, text, watermark, background

### Accept or reject

Score each 0–3. Reject below 12, or if any one is 0.

| Check | Question |
|---|---|
| Silhouette | Can you name it from the black shape at 64 px? |
| Value | Does it still read in greyscale on the map floor? |
| Ink | Is there a clear thick, medium, thin order? |
| Consistency | Same armour, colours and height in every frame? |
| Motion | Is the strike frame clearly different from the wind-up? |
| Fit | Next to the player in `?demo`, does it belong to the same game? |

## 5. Limits today

- Skill points are spent one at a time, and the character panel does not show map bonuses.
- The first map takes longest, above all with an empty shader cache. Waiting in the lobby shortens it. A painted map uses about 250 MB of graphics memory, one at a time.
- iPhones do not let a page fill the screen. Add it to the Home Screen from the share menu to lose the address bar.
- There are no automatic tests for this client.

## 6. Sources

Borderlands and comic style
- [A Fine Line, Computer Graphics World](https://www.cgw.com/Publications/CGW/2009/Volume-32-Issue-11-Nov-2009-/A-Fine-Line.aspx)
- [Borderlands 2 art director interview, Game Developer](https://www.gamedeveloper.com/art/interview-em-borderlands-2-em-art-director-cooke-brings-color-to-the-desert)
- [Borderlands 3 art director Scott Kester, Cook and Becker](https://www.cookandbecker.com/en/article/224/borderlands-3-art-director-scott-kester-on-communicating-an-attitude.html)
- [Borderlands explains its "not cel-shaded" style, Destructoid](https://www.destructoid.com/borderlands-explains-its-not-cel-shaded-actually-art-style/)

Impact frames and timing
- [Demon Slayer's visual grammar, J.-B. Siraudin](https://jbsiraudin.github.io/blog/demon-slayer-visual-grammar)

Lighting and outlines on 2D sprites
- [Laigter: normal map generation](https://laigter.readthedocs.io/en/latest/HowTo/normal-map-generation.html)
- [Normal map generation techniques for pixel art, arXiv 2212.09692](https://ar5iv.labs.arxiv.org/html/2212.09692)
- [Outline around a PNG sprite, three.js forum](https://discourse.threejs.org/t/how-to-create-a-simple-outline-around-a-png-sprite/6921)

Production rules: *Hand-Inked Comic Book 2D Art AI Production Manual* (your PDF).
