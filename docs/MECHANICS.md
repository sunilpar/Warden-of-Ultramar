# Mechanics

How the game works today, read from the server code. Numbers live in `server/src/config/`; if this file and the code disagree, the code is right.

## A run

1. Players meet in the **lobby**, a safe map. Someone presses Play and the party enters map 1.
2. Walking near a spawn zone triggers it once. It spawns as many enemies as there are players.
3. After half of the map's zone enemies are dead, an **elite** appears. Killing it opens the exit. `eliteKills` and `eliteKillsNeeded` in the room state let the client count down.
4. At the exit, each player is offered map stats. One pick moves the whole party to the next map.
5. Maps alternate without end: map 1, map 2, map 1, and so on. Rooms of the Three.js client loop Cinder Reach, Blackstone Breach, Cinder Reach. Enemy level follows the highest-level player.
6. Dying wipes the player to level 1 with starter cards and returns them to the lobby. The Three client lets the player pick the five starters there; otherwise they are shock, pulse, dash, heal and vortex.

One Colyseus room is one party. The room has one active gameplay map (`state.mapId`); each player also has `currentMapId`, which is `lobby` while they wait.

**Tick order (60 Hz):** lobby movement, player movement, enemies, projectiles, claw, slam, vortex, then shields, cooldowns, bleed and death, dead-enemy cleanup, spawn zones, exit check.

## Players

| Stat | Start | Per level | Per skill point |
|---|---|---|---|
| Health | 1000 | +100 | +500 |
| Attack | 100 | +10 | +20 |
| Crit chance | 10% | +0.5% | +2% |
| Crit damage | 1.5x | +2% | +0.2x |
| Defence | 0% | | +2%, max 95% |
| Move speed | 120 px/s | | +5% |
| Shield | 100 | +20 | Faster recharge (shield card level, max 10) |

A skill point can also raise a card by one level (max 10). Each level gives one point and a full heal. XP to the next level is `1000 × level^1.5`.

**Taking damage:** defence is applied first (crits ignore half of it), then shield, then health. Shock removes 20% defence and half of move speed. Bleed ticks every 0.5 s and bypasses the shield. A broken shield starts recharging after 30 s, 2 s sooner per shield card level (minimum 6 s), at 20% per second.

## Cards

A card is a skill with a level, a rarity and up to four rolled mods. Players have **5 slots** (left click, right click, Space, 1, 2) and 20 inventory places. An empty place is a card whose `skill` is `""`.

- Each slot has its own cooldown and uses only its own card's mods.
- The same skill can sit in several slots.
- Everyone starts with level 1 shock, pulse, dash, heal and vortex.

**Rarity is the number of mods:** common 0, uncommon 1, rare 2, epic 3, legendary 4. Unique cards carry one special effect and nothing else. The only one is `wide_sweep`: double radius and half damage, on pulse or vortex.

| Mod | Slot | Meant for | Tier 1 | Tier 5 |
|---|---|---|---|---|
| Crit chance | prefix | damage skills | 1–5% | 30–40% |
| Crit damage | prefix | damage skills | 10–50% | 200–300% |
| Damage | suffix | damage skills | 1–5% | 30–40% |
| Cooldown | suffix | any | 1–5% | 30–40%, total capped at 60% |
| Shield | suffix | shield | 40–80 | 320–450 |
| Area | suffix | slam, heal level 6+ | 1–5% | 30–40% |
| Defence | suffix | dash, vortex, heal | 1–3% | 18–25% |

A card has at most 2 prefixes and 2 suffixes. The tier comes from the enemy's level: one tier per 10 levels, up to 5.

**Drops:** half of enemies carry a card, elites always do. An enemy uses its own card's mods against you, then drops it on death (common cards are not dropped). Dropped cards are locked for 0.5 s and can be picked up within 180 px. Rarity weights are common 30, uncommon 25, rare 20, epic 35, legendary 10, unique 25, shifted by enemy level and map stats.

## Skills

| Skill | Cooldown | What it does | Growth |
|---|---|---|---|
| Bolter | 0.5 s | Fast shot, 1.2x attack | +10% per level; chains to 2, 3, 4 targets at levels 3, 7, 10 |
| Claw | 0.5 s | Cone melee | +20% per level; range 60, 85, 110; bleed at 10 |
| Slam | 2 s | Shockwave that travels forward | Passes through walls from level 5 |
| Shock | 0.7 s | 200 damage in a 200 px cone | 1 to 5 targets; chains from level 5 at half damage |
| Pulse | 5 s + 0.2 s per level | 300 damage around the caster | Radius 100 + 8 per level; shocks from level 5 |
| Vortex | 8 s | Pulls targets in for 2 s; also hurts other players | Radius 120 + 12 per level; explodes from level 5 |
| Dash | 5 s, down to 2.5 s | 120 px dash with 0.3 s of immunity | +5 px per level; ice blast from level 6 |
| Heal | 3–4 kills, then 15–10 s from level 6 | 30–60% of max health | Heals an area from level 6, **including enemies** |
| Shield | passive | Sets how soon a broken shield recharges | Levelled with skill points |

## Enemies

| Enemy | Health | Speed | Attack | Skills | Behaviour | Spawn share |
|---|---|---|---|---|---|---|
| Tyranid | 200 | 60 | 20 | claw | Rushes in | 40% |
| Mechanicus | 300 | 30 | 150 | bolter, shock, vortex | Holds 200 px | 15% |
| Caster | 200 | 60 | 20 | vortex, heal, pulse | Surges 30% faster within 200 px | 15% |
| Tau | 100 | 50 | 200 | bolter, dash | Holds 300 px, backs off under 160, needs line of sight | 20% |
| Orck | 500 | 45 | 50 | slam | Slow bruiser | 10% |
| Chaos Marine | 350 | 55 | 30 | claw, slam | Rushes in | Blackstone Breach only |
| Necron Warrior | 180 | 35 | 150 | bolter, shock | Keeps its distance like the Tau | Blackstone Breach only |

- **Scaling per level:** +60% health, +10% attack, +2% crit. The `growth` field in the config is not used.
- **Skills:** one unlocked, plus one per 5 levels. Level points are spread at random over skills and shield.
- **Elite:** +4 levels, +20% health and shield, double XP, 1.6x size.
- **XP:** `base × level^1.5 / 4`. The top damage dealer gets all of it, everyone else half.
- Enemy attacks also hit other enemies.

## Map stats

Each player sees three offers per party member. An offer pairs a bonus for players with a bonus for enemies and lasts 1 to 5 maps. Types: damage, crit chance, crit damage, move speed, health, defence and cooldown; players can also get better rarity and drop rate. Map 2 also always has `swift_movement` (everything 30% faster).

## Messages

Client to server, by number:

| No. | Meaning | No. | Meaning |
|---|---|---|---|
| 0 | Move `{left,right,up,down,tick}` | 12 | Move a ground card |
| 1 | Cast `{slot,angle}` | 13 | Reorder slots |
| 2 | Upgrade a skill (debug) | 14 | Slot to inventory |
| 3 | Viewport `{x,y,w,h}` | 15 | Inventory to slot |
| 4 | Respawn | 16 | Drop from inventory |
| 5 | Unused | 17 | Ground to inventory |
| 6 | Spend a stat point | 18 | Reorder inventory |
| 7 | Upgrade a card `{slot}` | 19 | Swap slot and inventory |
| 8 | Grant skill points (debug) | 20 | Pick map stat `{index}`, -1 for none |
| 9 | Force a level (debug) | 21 | Batch upgrade |
| 10 | Drop from a slot | 22 | Play, from the lobby |
| 11 | Ground to slot | | |

Server to client: `mapTransition`, `mapStatOffer`, `mapStatPicked`, `mapStatCancelled`, `playRejected`, `playRedirected`.

## Recipes

**New skill:** add the rules to the server's `skillDefs.ts`, write a system in `systems/`, call it from the cast handler in `GameRoom.ts`, list its categories in `loot.ts`, then add the client's display entry and an effect in `client/src/vfx/`.

**New enemy:** add stats, skills and behaviour in `enemyStats.ts` and its spawn share, add the AI branch in `EnemySystem.ts`, then load the sheet in `GameScene.ts` and register animations in `client/src/vfx/animations.ts`.

**New card mod:** add it to a pool in `loot.ts`, its ranges in `lootTiers.ts`, its label in both `cardMods.ts` files, and apply it in **both** `Player.ts` and `Enemy.ts`.

**New map:** see [ART_PIPELINE.md](ART_PIPELINE.md), then register it in `mapRegistry.ts`.

## Known bugs

The owner has decided to leave these as they are for now. Do not fix them as a side effect of other work. The first eight are reproduced by `npx tsx test/known_issues.ts` in `server/`.

1. **Most enemies' attacks do nothing.** Without a card for the skill it uses, an enemy's claw, bolter, slam, vortex and pulse deal 0 damage. `Enemy.cardDamageBonus` returns 0 where it should return 1. *Fixing it makes the game much harder; retune afterwards.*
2. **"Common" rolls become legendary.** In `LootSystem.rollEnemyCardInner`, common has no case and falls through to 4 mods. At enemy level 1, about 45% of a tyranid's cards are legendary and none are common.
3. **Mods ignore the skill they are for.** About 90% of heal cards carry crit or damage mods. `modEligibleForSkill` in `loot.ts` does the right check but nothing calls it.
4. **Attack does nothing for some skills.** Pulse deals 269 to the same target with 10x attack. From reading the code, shock, vortex and dash's ice blast are also fixed damage, so attack points do nothing for the starter cards. Shock also ignores card damage mods.
5. **Area mods do nothing for slam.** `SlamSystem.castSlam` scales the size, then overwrites it.
6. **Map enemies chase players in the lobby.** `EnemySystem.findNearestPlayer` never checks `currentMapId`.
7. **Casters lose map speed bonuses.** Their AI sets `speedMultiplier = 1` while wandering (`EnemySystem.ts`).
8. **The enemy cooldown map stat does nothing.**

Found by reading, not run:

- Any client can send debug messages 2, 8 and 9 and level itself up. The `/monitor` page has no password. Close both before going public.
- Active map stats and the cleared-map count carry over into a new run.
- `lastShieldDamage`, `lastHpDamage` and the dash trail start are not synced, so the client never receives them.
- Enemy defence mods only work against hits from the same skill as the card.

Seen while playing: after leaving the lobby, `LobbyScene.updateLobbyStatus` still runs and logs `Cannot read properties of null (reading 'drawImage')`. Its room listeners should be removed when the scene shuts down.
