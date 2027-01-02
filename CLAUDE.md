# Warden of Ultramar

Co-op top-down action RPG. Three.js + TypeScript client, Colyseus server, sprites made in Aseprite. The server decides everything; the client draws it.

## Read first

| Topic | File |
|---|---|
| Cards, skills, enemies, loot, map stats, known bugs | [docs/MECHANICS.md](docs/MECHANICS.md) |
| Art style; the rest is history of the removed Phaser client | [docs/GRAPHICS.md](docs/GRAPHICS.md) |
| Tiled and Aseprite rules and commands | [docs/ART_PIPELINE.md](docs/ART_PIPELINE.md) |
| Planned refactor. Its client half is about the removed Phaser client | [docs/REFACTOR.md](docs/REFACTOR.md) |
| The client: controls, style rules, renderer, assets to draw | [docs/THREE_CLIENT.md](docs/THREE_CLIENT.md) |
| Old Phaser sandbox for the inked look, on its own | [labs/ink](labs/ink) |

Older notes, still useful but partly out of date: [understanding.md](understanding.md) (long code walkthrough; its scene flow and message numbers are old) and [borderlandGraphics.md](borderlandGraphics.md) (art principles; its Phaser 3 pipeline advice is replaced by docs/GRAPHICS.md). If they disagree with the code or `docs/`, they are wrong.

## Commands

Run `npm install` in each folder first.

| Folder | Command | Purpose |
|---|---|---|
| `server/` | `npm start` | Game server on port 2567 |
| `client/` | `npm start` | Vite dev server on port 1234 |
| `server/` | `npx tsc --noEmit` | Type check, clean |
| `server/` | `npx tsx test/slots_smoke.ts` | Card slot checks. 2 of 20 fail: they expect old flat mod values |
| `server/` | `npx tsx test/known_issues.ts` | Shows which known gameplay bugs are still open |
| `server/` | `npx tsx test/party.ts` | Checks party scaling, chests, elite loot, rarity odds and skill damage |
| `server/` | `npx tsx test/revive.ts` | Checks knocked players and the revive dome |
| `server/` | `npx tsx test/weapons.ts` | Checks sword slash, shield bash and servo laser, for players and enemies |
| `server/` | `npx tsx test/stats.ts` | Checks skill points and their caps, map bonuses, and enemy hits at level 150 |
| `server/` | `npx tsx test/loot.ts` | Checks which stats each card rolls and how often, chest and shop loot, gold and its sharing |
| `server/` | `npx tsx test/crossing.ts` | Checks dashes and shield runs over lava, water and rock, and the peace while a map loads |
| `server/` | `npx tsx test/bosses.ts` | Plays every boss from stage to chest; also shop, elites and map bonuses |
| `client/` | `npm run typecheck` | Type check, clean |
| `client/` | `npm run figures -- player --pack` | Pack a character after editing `art-src/*.aseprite`. **Without `--pack` it redraws and overwrites hand edits** |
| `client/` | `npm run maps` | Rebuild the painted maps for client and server |
| `client/` | `npm run lobby`, `npm run cards`, `npm run art` | Redraw the lobby with its walls and the loading picture, the card sheet, the map 2 tiles. `npm run cards -- --pack` only packs `art-src/cards.aseprite`; without it hand edits are overwritten |
| `client/` | `npm run bench` | Look for stutter: plays the demo by itself and prints the slowest frames |
| `client/` | `npm run host` | Build and serve it for phones and other PCs |
| root | `lan.ps1`, `lan.ps1 -Wsl` | Open port 1234 to the LAN, as administrator. See docs/THREE_CLIENT.md |
| `labs/ink/` | `npm start` | Style sandbox on port 1240 |

`npm test` in `server/` crashes because `MyRoom_test.ts` imports files that no longer exist.

## Where things are

- `server/src/rooms/GameRoom.ts`: the only room. Messages, the 60 Hz tick, map changes, death.
- `server/src/systems/`: one file per mechanic (enemies, projectiles, claw, slam, pulse, vortex, loot...).
- `server/src/config/`: all balance numbers.
- `server/src/config/loadout.ts`: starter cards. The lobby lets the player pick five.
- `server/src/config/chests.ts`, `systems/ChestSystem.ts`: guarded chests.
- `server/src/config/bosses.ts`, `systems/BossSystem.ts`: bosses and their stages. `config/shop.ts`, `systems/ShopSystem.ts`: the shop at the exit. Only on the painted maps.
- `server/src/config/desirable.ts`: which stats each card can roll, best first. `config/gold.ts`, `systems/GoldSystem.ts`: gold, card values and prices.
- `server/src/schema/`: state synced to clients. A field without `@type` never reaches the client.
- `client/`: Three.js, painted maps looping cinder -> breach -> macragge -> cinder. It reads skill numbers from `server/src/config`, so changes there also change the texts. `?demo` runs it without a server.
- `client/src/main.ts`: input, the frame loop and prediction. `net/`: connection and server clock. `game/`: what is in the world. `render/`: shaders and effects. `ui/`: HUD and windows. `maps/` and `config/`: map data, movement and card texts.

## Rules

1. **The server owns gameplay.** The client sends intentions (move, cast, drop) and never decides damage, loot or cooldowns.
2. **Keep `movement.ts` identical** in `client/src/maps/` and `server/src/systems/`. The client replays it to predict movement, so any difference causes rubber-banding.
3. **Keep map JSON identical** in `client/src/maps/` and `server/src/config/maps/`. File names differ for some maps; the imports in `layeredMap*.ts` and `lobbyMap.ts` show the pairs.
4. **`skillDefs.ts`, `cardMods.ts` and `modifiers.ts` exist on both sides but are not copies.** The server file holds the rules. Changing a skill's shape or range usually means changing the client file too, or the drawn effect will not match the hit area.
5. **Visuals must not change gameplay.** Outlines, sprite size, hit-stop and screen shake are client-only. Never derive a hitbox from art.
6. **Attach filters to a layer or camera, never to each sprite.** Measured: 10 times slower at 80 sprites.
7. **Do not add to the 2,000-line files if avoidable.** Put new mechanics in `systems/` and new effects in the client's `game/` or `render/`.
8. `server/build/` is old output and `GameScene.ts.bak` is a leftover of the Phaser client. Do not edit them expecting an effect.

## Decisions

- **Hobby project, for personal use only.** No plans to sell or promote it, so keep solutions simple and skip commercial concerns.
- **Leave the known gameplay bugs alone.** The owner chose not to fix them. Keep their behaviour when moving code, and ask before changing balance.
- **Next big task: refactor the whole codebase for performance and clarity.** Follow docs/REFACTOR.md. Not started.
- Backend stays on Colyseus.
- Frontend is Three.js. The Phaser client was removed on 2 January 2027 at the owner's wish; do not bring it back.
- Target look: inked comic, painted in the art itself, with shaders only for outline and light tone work.
