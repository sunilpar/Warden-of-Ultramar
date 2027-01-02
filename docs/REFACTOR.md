# Refactor and optimisation

> Written for the Phaser client, which was removed on 2 January 2027. What it says about `client/` is history; the parts about the server still hold.

Context for the planned refactor of the whole codebase. Nothing here has been started. The numbers come from the real game, measured on 31 December 2026.

## Goal and limits

- **Goal:** a fast game whose code is easy to change, ready for the graphics work in [GRAPHICS.md](GRAPHICS.md).
- **Behaviour stays the same.** Players should not notice the refactor except as faster loading and smoother movement.
- **Known gameplay bugs stay.** The owner decided not to fix them. Do not fix them by accident while moving code. After each step, `npx tsx test/known_issues.ts` in `server/` should still report **8 open**.
- **Hobby project.** Prefer simple code over infrastructure. No microservices, no Redis, no scaling for thousands of rooms.
- Colyseus and Phaser stay.

## The main finding

**The game is not short of CPU.** Making the loops faster would gain almost nothing. The real costs are the download, texture memory, network traffic and very large files.

| Measured | Result | Verdict |
|---|---|---|
| Server systems per tick, 4 players and 80 enemies | 0.20 ms of a 16.7 ms budget | Fine |
| Same with 200 enemies | 0.41 ms, slowest 1% 1.1 ms | Fine |
| Encoding one update, 80 enemies | 0.05 ms | Fine |
| Client CPU per frame, 84 enemies | 1.6 ms, slowest 5% 2.7 ms | Fine |
| Draw calls per frame | 8 | Very good |
| **PNG files loaded for one run** | **18.7 MB** | Too much |
| **Texture memory** | **137 MB** | Too much for weak machines |
| **Client messages to server** | **121 per second** | Half are unnecessary |
| **Data to each client, 84 enemies** | **17 KB/s**, about 80% enemy positions | Easy to halve |
| JavaScript bundle | 2.1 MB, 459 KB compressed | Acceptable |

How it was measured: server figures ran the enemy, projectile, claw, slam and vortex systems on map 1 without sockets, so the full room costs a little more. Client figures are one solo player in Chrome on an AMD integrated GPU, with extra enemies spawned on a scratch copy. Four real players over the internet were **not** measured.

## What to optimise, by value

### 1. Download and texture memory

| Problem | Fix | Gain |
|---|---|---|
| `map_tileset_128.png` is 9.1 MB: half the download and 34 MB of memory. Map 1 uses 733 of its 2,176 tiles. | Export a tileset with only the used tiles. Redo map IDs with a script, on both client and server. | Roughly two thirds of its memory |
| `renderLayeredMap()` copies the map into 1024 px canvases | Use Phaser tilemap layers, which draw straight from the tileset | About 50 MB of memory |
| Large PNGs | Lossless WebP. Tested: tileset 9.1 to 6.0 MB, menu 3.0 to 2.2 MB, cards 1.5 to 1.0 MB | About a third |
| Lobby, menu and map textures stay loaded during a run | Free them when leaving the scene | About 27 MB |
| 25 images (7 MB) are never referenced in the code | Move them out of `client/public` after the owner checks them | Smaller deploy, not faster loading |

### 2. Network

| Problem | Fix | Watch out |
|---|---|---|
| The viewport (message 3) is sent 60 times a second, even when standing still | Send it when it moves more than 16 px, at most 10 times a second | It triggers spawn zones, so always send the final position |
| Movement (message 0) is sent every tick | Send three ticks in one message | The server consumes one input per tick and prediction acknowledges by tick. **Do not** switch to "send only on change" |
| Enemy `x` and `y` go out as full-precision numbers | Sync rounded `int16` copies. Tested: position data shrinks 55% | Keep precise positions for the simulation. A Mechanicus moves half a pixel per tick; rounding the real value would freeze or distort it |
| Every client receives every enemy, and idle enemies wander constantly | Colyseus `StateView`: send only enemies near the player | Do this last. The elite arrow needs the elite's position from anywhere |
| Static fields (`title`, `description`, hitbox) are synced per enemy | Look them up from `typeId` on the client | Only shrinks spawn and join data |

### 3. Smoothness

This is what players will feel most.

- **Everything moves in 60 Hz steps.** `GameScene.update()` runs `fixedTick()`, which also moves the sprites. On a 120 or 144 Hz screen motion judders. Keep the simulation at 60 Hz, but draw positions every frame, blended between the last two ticks.
- **Remote entities chase the newest position** (`Linear(..., 0.35)`), so their speed pulses between updates. Buffer updates and show enemies about 100 ms in the past.
- **The server has no catch-up limit.** `startSimulation()` in `GameRoom.ts` loops until it has caught up. After a long stall it may run hundreds of ticks at once. The client already has a limit; the server needs one.

### 4. Not worth doing

- Spatial grids for enemies, object pools everywhere, worker threads, or a rewrite in another language. The tick uses about 1% of its budget at realistic sizes. Revisit above 500 enemies per room.
- Lowering the 60 Hz tick. It would change movement and prediction to save time that is already free.

## Code structure

### Where the size is

| File | Lines | Mixed together |
|---|---|---|
| `client/src/scenes/GameScene.ts` | 2,538 | Networking, input, prediction, map drawing, card dragging, HUD, death screen |
| `server/src/rooms/GameRoom.ts` | 2,103 | Tick, about 600 lines of message handlers, spawning, XP, map changes, lobby rules |
| `client/src/scenes/LobbyScene.ts` | 1,547 | Its own copy of player sprites, prediction, map drawing and tick |
| `server/src/schema/Player.ts` | 1,065 | Synced state plus stats, cards, damage and death |
| `client/src/ui/screens/characterScreen.ts` | 1,042 | One large screen |

Other smells:

- `GameScene.ts` has 52 `as any` casts, mostly around room state, so the compiler cannot catch renamed fields.
- Messages are bare numbers (0–22) typed separately on each side.
- `movement.ts` and the map JSON are copied by hand between client and server.
- `EnemySystem.ts` has five near-identical "find target, face, approach, attack" functions, one per enemy.
- Map bonuses are added to player stats and later subtracted again in `initMap()`. A missed case leaves a permanent error.
- Enemy type is resolved by chained `isTau ? … : isMech ? …` for texture, animation and size.

### Target layout

```
shared/            used by both sides, no Phaser or Colyseus imports
  movement.ts      the one copy
  messages.ts      message names, numbers and payload types
  skills.ts        ranges and shapes that both sides need
  maps/            the one copy of each Tiled JSON
server/src/
  rooms/GameRoom.ts    wiring and tick order only
  rooms/messages/      move, cast, cards, stats, debug
  run/                 spawner, elite, map transition, lobby and run lifecycle
  systems/             as today
  systems/ai/          shared chase and keep-distance behaviour, one config per enemy
  schema/              synced fields only
  rules/               damage, stats, XP and card rules as plain functions
client/src/
  net/                 connection, typed state, listeners
  world/               map, players, enemies, projectiles, effects
  scenes/              short: create the parts and connect them
  ui/  vfx/  assets/   assets/ holds one list of files and sprite definitions
```

Guidelines:

- Aim for files under about 400 lines with one job each.
- Rules in `rules/` take values and return values, so they can be tested without a room.
- `LobbyScene` and `GameScene` use the same `world/` player and map code.
- Compute stats from base + level + cards + map bonuses each time something changes, instead of adding and undoing. Check the results are identical, including rounding.

### Dead code to remove

Confirm each with the owner first:

- Never imported: `client/src/config/skills.ts`, `client/src/maps/mapData.ts`, `client/src/scenes/SceneSelector.ts`, `server/src/config/maps.ts`
- `GameScene.ts.bak`, `server/build/` (old output, tracked in git), `server/test/MyRoom_test.ts` (imports missing files)
- The `isPaused` branches in `EnemySystem.ts`, which are always false

## Order of work

Small steps, one commit each, with a playable game after every one.

| Step | Work | Check |
|---|---|---|
| **0. Safety net** | Tests that record today's results: damage, XP, loot, movement, map change, death. Fixed random seed. A repeatable benchmark. Repair `npm test`. | Tests pass on the untouched code |
| **1. Clean up** | Dead code, unused images, type errors | Client and server compile with 0 errors |
| **2. Shared code** | `shared/` with movement, messages and maps | One copy left; both sides build and start |
| **3. Split the server** | Move handlers, spawner and transitions out of `GameRoom`; rules out of `Player` and `Enemy` | Step 0 tests unchanged; 8 known issues still open |
| **4. Split the client** | `net/`, `world/`, shared lobby and game code; remove `as any` | Two-player run through both maps |
| **5. Network and smoothness** | Viewport, input batching, rounded positions, interpolation, server catch-up limit | Message count and KB/s against the table above |
| **6. Assets** | Trimmed tileset, tilemap layers, WebP, freeing textures | Download and memory against the table above |
| **7. Phaser 4 and graphics** | Continue with the roadmap in GRAPHICS.md | |

Phaser 4 comes after the split, because the rendering code will then sit in one place. It has not been approved yet. Never mix moving code and changing behaviour in one commit.

### Targets

| | Now | Target |
|---|---|---|
| PNG or WebP loaded for a run | 18.7 MB | under 8 MB |
| Texture memory | 137 MB | under 60 MB |
| Client messages | 121/s | under 35/s |
| Data per client, 84 enemies | 17 KB/s | under 10 KB/s |
| Largest file | 2,538 lines | about 400 |
| `as any` in `GameScene` | 52 | 0 |

### Setup detail to solve in step 2

The server's TypeScript build only covers its own folder, and Vite only serves files inside the client by default. Sharing a folder needs a small change to both configs, or npm workspaces. Test `npm start` on both sides and `npm run build` before moving more code.
