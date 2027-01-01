# Warden of Ultramar

Co-op top-down action RPG. Phaser + TypeScript client, Colyseus server, maps made in Tiled, sprites made in Aseprite. The server decides everything; the client draws it.

## Read first

| Topic | File |
|---|---|
| Cards, skills, enemies, loot, map stats, known bugs | [docs/MECHANICS.md](docs/MECHANICS.md) |
| Target art style, engine decision, graphics roadmap | [docs/GRAPHICS.md](docs/GRAPHICS.md) |
| Tiled and Aseprite rules and commands | [docs/ART_PIPELINE.md](docs/ART_PIPELINE.md) |
| Planned refactor: measurements, target layout, order of work | [docs/REFACTOR.md](docs/REFACTOR.md) |
| Three.js client: style rules, renderer, assets to draw | [docs/THREE_CLIENT.md](docs/THREE_CLIENT.md) |
| Rendering sandbox for the inked look | [labs/ink](labs/ink) |

Older notes, still useful but partly out of date: [understanding.md](understanding.md) (long code walkthrough; its scene flow and message numbers are old) and [borderlandGraphics.md](borderlandGraphics.md) (art principles; its Phaser 3 pipeline advice is replaced by docs/GRAPHICS.md). If they disagree with the code or `docs/`, they are wrong.

## Commands

Run `npm install` in each folder first.

| Folder | Command | Purpose |
|---|---|---|
| `server/` | `npm start` | Game server on port 2567 |
| `client/` | `npm start` | Vite dev server for the frontend set by `FRONTEND` in the root `.env`: `phaser` (default) or `three` |
| `client/` | `npx tsc --noEmit` | Type check. One known error: `resolution` in `src/index.ts` |
| `server/` | `npx tsc --noEmit` | Type check, clean |
| `server/` | `npx tsx test/slots_smoke.ts` | Card slot checks. 2 of 20 fail: they expect old flat mod values |
| `server/` | `npx tsx test/known_issues.ts` | Shows which known gameplay bugs are still open |
| `server/` | `npx tsx test/party.ts` | Checks party scaling, chests, elite loot, rarity odds and skill damage |
| `server/` | `npx tsx test/revive.ts` | Checks knocked players and the revive dome |
| `server/` | `npx tsx test/weapons.ts` | Checks sword slash, shield bash and servo laser, for players and enemies |
| `client-three/` | `npm run typecheck` | Type check, clean |
| `client-three/` | `npm run figures -- player --pack` | Pack a character after editing `art-src/*.aseprite`. **Without `--pack` it redraws and overwrites hand edits** |
| `client-three/` | `npm run maps` | Rebuild the painted maps for client and server |
| `client-three/` | `npm run lobby`, `npm run cards`, `npm run art` | Redraw the lobby with its walls and the loading picture, the card sheet, the map 2 tiles. `npm run cards -- --pack` only packs `art-src/cards.aseprite`; without it hand edits are overwritten |
| `client-three/` | `npm run bench` | Look for stutter: plays the demo by itself and prints the slowest frames |
| `client-three/` | `npm run host` | Build and serve it for phones and other PCs |
| root | `lan.ps1`, `lan.ps1 -Wsl` | Open port 1234 to the LAN, as administrator. See docs/THREE_CLIENT.md |
| `labs/ink/` | `npm start` | Style sandbox on port 1240 |

`npm test` in `server/` crashes because `MyRoom_test.ts` imports files that no longer exist.

## Where things are

- `server/src/rooms/GameRoom.ts`: the only room. Messages, the 60 Hz tick, map changes, death.
- `server/src/systems/`: one file per mechanic (enemies, projectiles, claw, slam, pulse, vortex, loot...).
- `server/src/config/`: all balance numbers.
- `server/src/config/loadout.ts`: starter cards. The Three client's lobby lets the player pick five.
- `server/src/config/chests.ts`, `systems/ChestSystem.ts`: guarded chests. Only the Three client draws them.
- `server/src/schema/`: state synced to clients. A field without `@type` never reaches the client.
- `client/src/scenes/GameScene.ts`: gameplay scene. `LobbyScene.ts` opens the connection and hands it over.
- `client-three/`: Three.js frontend with its own painted maps, looping cinder -> breach -> cinder. It imports maps, movement, prediction and card data from `client/src`, and skill numbers from `server/src/config`, so changes there affect both. `?demo` runs it without a server.
- `client/src/systems/`: prediction, sprite updates, input. `client/src/vfx/`: effects. `client/src/ui/`: HUD and screens.

## Rules

1. **The server owns gameplay.** The client sends intentions (move, cast, drop) and never decides damage, loot or cooldowns.
2. **Keep `movement.ts` identical** in `client/src/maps/` and `server/src/systems/`. The client replays it to predict movement, so any difference causes rubber-banding.
3. **Keep map JSON identical** in `client/src/maps/` and `server/src/config/maps/`. File names differ for some maps; the imports in `layeredMap*.ts` and `lobbyMap.ts` show the pairs.
4. **`skillDefs.ts`, `cardMods.ts` and `modifiers.ts` exist on both sides but are not copies.** The server file holds the rules. Changing a skill's shape or range usually means changing the client file too, or the drawn effect will not match the hit area.
5. **Visuals must not change gameplay.** Outlines, sprite size, hit-stop and screen shake are client-only. Never derive a hitbox from art.
6. **Attach filters to a layer or camera, never to each sprite.** Measured: 10 times slower at 80 sprites.
7. **Do not add to the 2,000-line files if avoidable.** Put new mechanics in `systems/` and new effects in `vfx/`.
8. `server/build/` is old output and `SceneSelector.ts`, `client/src/config/skills.ts`, `client/src/maps/mapData.ts` and `GameScene.ts.bak` look unused. Do not edit them expecting an effect.

## Decisions

- **Hobby project, for personal use only.** No plans to sell or promote it, so keep solutions simple and skip commercial concerns.
- **Leave the known gameplay bugs alone.** The owner chose not to fix them. Keep their behaviour when moving code, and ask before changing balance.
- **Next big task: refactor the whole codebase for performance and clarity.** Follow docs/REFACTOR.md. Not started.
- Backend stays on Colyseus.
- Frontend stays on Phaser. The graphics work targets Phaser 4; the game itself is still on Phaser 3.90 until the upgrade is approved.
- Target look: inked comic, painted in the art itself, with shaders only for outline and light tone work.
