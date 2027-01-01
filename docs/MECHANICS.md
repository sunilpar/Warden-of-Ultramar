# Mechanics

How the game works today, read from the server code. Numbers live in `server/src/config/`; if this file and the code disagree, the code is right.

## A run

1. Players meet in the **lobby**, a safe map. Someone presses Play and the party enters map 1.
2. Walking near a spawn zone triggers it once. It spawns 2 enemies per player (`ENEMY.PER_ZONE`), at most 120 alive at a time; zones beyond that wait. `zonesDone` in the room state lists the zones that have spawned, so clients can show where enemies still wait.
3. After half of the map's zone enemies are dead, an **elite** appears. Killing it opens the exit. `eliteKills` and `eliteKillsNeeded` in the room state let the client count down. The number is set when the map starts, from the party size.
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
| Move speed | 165 px/s | | +5% |
| Shield | 100 | +20 | Faster recharge (shield card level, max 10) |

A skill point can also raise a card by one level (max 10). Each level gives one point and a full heal. XP to the next level is `1000 × level^1.5`.

**Taking damage:** defence is applied first (crits ignore half of it), then shield, then health. Shock removes 20% defence and half of move speed. Bleed ticks every 0.5 s and bypasses the shield. A broken shield starts recharging after 30 s, 2 s sooner per shield card level (minimum 6 s), at 20% per second.

## Knocked and revived

In a party, a player at 0 health is **knocked**: on one knee, unable to move, cast or take loot. Enemies leave them alone. Nobody came within 60 s: dead for good. Once the Aegis below is up, that clock no longer counts. There is no limit on revives.

1. A teammate within 90 units presses the interaction button (message 24). The **Emperor's Aegis**, a dome, goes up over the knocked player.
2. Enemies attack the dome. Its health is 1.5 times the knocked player's full health, and defence does not help it. The teammate does not have to stay.
3. If it holds for 5 s, the player is back with half health and cannot be hurt for 2 s. If it breaks, they are dead for good: back to the lobby.

- A player alone dies at once, as before. So does everybody knocked when nobody is on their feet and no dome is up.
- If the party leaves through the exit, knocked players come along and stand up on arrival.
- "Give up" (message 4) sends a knocked player to the lobby.
- The Phaser client shows its death screen while knocked, and its player can be revived, but it has no button to revive others.

Numbers: `config/revive.ts`. Rules: `systems/ReviveSystem.ts`. Player fields: `knocked`, `aegis`, `aegisMax`, `aegisEndsAt`, `downUntil`. `isDead` stays true while knocked; enemy attacks ask `isTarget` instead. Check: `npx tsx test/revive.ts`.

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

Rolls are then multiplied by rarity: uncommon 1.25, rare 1.5, epic 1.75, legendary 2 (`STAT_BONUS` in `config/loot.ts`). Defence is not, because it adds up over five cards. Cards from chests and elites roll each stat twice and keep the better one.

A card has at most 2 prefixes and 2 suffixes. The tier comes from the enemy's level: one tier per 10 levels, up to 5.

**Drops:** half of enemies carry a card, elites always do. An enemy uses its own card's mods against you, then drops it on death (common cards are not dropped). Dropped cards are locked for 0.5 s and can be picked up within 180 px. Map stats can shift the odds.

| Odds by enemy level | Common | Uncommon | Rare | Epic | Legendary | Unique |
|---|---|---|---|---|---|---|
| 1 | 12% | 25% | 36% | 24% | 1.5% | 1.5% |
| Weight per level | -1 | -1 | 0 | +1 | +0.15 | +0.1 |

A unique rolled by an enemy without pulse or vortex becomes an epic.

## Skills

Damage below is before `SKILL_POWER` in `config/skillDefs.ts`: **players deal 80% of it**, enemies all of it.

| Skill | Cooldown | What it does | Growth |
|---|---|---|---|
| Bolter | 0.25 s | Fast shot, 1.2x attack | +10% per level; chains to 2, 3, 4 targets at levels 3, 7, 10 |
| Claw | 0.25 s | Cone melee | +20% per level; range 60, 85, 110; bleed at 10 |
| Slam | 1 s | Spikes break out of the ground along a line | Passes through walls from level 5 |
| Shock | 0.35 s | 200 damage in a 200 px cone | 1 to 5 targets; chains from level 5 at half damage |
| Pulse | 2.5 s + 0.1 s per level | 300 damage around the caster | Radius 100 + 8 per level; shocks from level 5 |
| Vortex | 4 s | Pulls targets in for 2 s; also hurts other players | Radius 120 + 12 per level; explodes from level 5 |
| Dash | 2.5 s, down to 1.25 s | 120 px dash with 0.3 s of immunity | +5 px per level; ice blast from level 6 |
| Heal | 3–4 kills, then 7.5–5 s from level 6 | 30–60% of max health | Heals an area from level 6, **including enemies** |
| Sword Slash | 0.6 s | Cuts everyone in a wide cone, 1x attack | +15% per level; range 82 + 4 per level. From level 5 the arc flies on for 240 px and more, through everyone, with 75% of the damage falling to 20% |
| Shield Bash | 3 s | Cone, 1.5x attack, throws back by 70 px (not elites). Shots, flying arcs and slams in the cone turn around | +15% per level; turned shots +10% per level. From level 5, hold the key to run 190 px and more behind the shield; the blow lands at the end, or when you let go |
| Servo Laser | 10 s | Servo-skulls gather and burn one target in 6 volleys, 3x attack per skull | 3 skulls at level 1, 8 at level 10; range 260 + 18 per level |
| Shield | passive | Sets how soon a broken shield recharges | Levelled with skill points |

These are the players' cooldowns. Enemies have their own (`skillCooldown` in `enemyStats.ts`).

## Enemies

| Enemy | Health | Speed | Attack | Skills | Behaviour | Spawn share |
|---|---|---|---|---|---|---|
| Tyranid | 240 | 60 | 20 | claw | Rushes in | 40% |
| Mechanicus | 360 | 30 | 150 | bolter, shock, vortex | Holds 200 px | 15% |
| Caster | 240 | 60 | 20 | vortex, heal, pulse | Surges 30% faster within 200 px | 15% |
| Tau | 120 | 50 | 130 | bolter, dash | Holds 300 px, backs off under 160, needs line of sight | 20% |
| Orck | 600 | 45 | 50 | slam | Slow bruiser | 10% |
| Chaos Marine | 420 | 55 | 30 | sword, bash, bolter, slam, shock | Rushes in, later behind its shield | Blackstone Breach only |
| Necron Warrior | 216 | 35 | 150 | bolter, servo, pulse | Keeps its distance like the Tau | Blackstone Breach only |

- **Scaling per level:** +60% health, +10% attack, +2% crit. The `growth` field in the config is not used.
- **Scaling per player:** each player after the first adds 2 enemies per zone and +30% enemy health (`ENEMY.HEALTH_PER_EXTRA_PLAYER` in `config/game.ts`). `npx tsx test/party.ts` checks it.
- **Skills:** one unlocked (Chaos marines and Necrons: three, `startSkills`), plus one per 5 levels. Level points are spread at random over skills and shield.
- **Elite:** +4 levels, +20% health and shield, double XP, 1.6x size. It bursts into 5 cards when it dies, plus 1 per extra player, the first at least epic (`ELITE_CARDS` in `config/chests.ts`, `ChestSystem.burst`).
- **XP:** `base × level^1.5 / 4`. The top damage dealer gets all of it, everyone else half.
- Enemy attacks also hit other enemies.

### Sword, shield and servos

Numbers for players and enemies are in `config/weaponSkills.ts`, rules in `systems/SwordSystem.ts`, `BashSystem.ts` and `ServoSystem.ts`. `npx tsx test/weapons.ts` checks them.

- **Turned shots** change sides: they hurt whoever fired them, and keep their kind. The shield goes on turning shots for 0.35 s after the blow, and during the whole run.
- **Running:** message 1 with `hold: true` starts it. While it lasts every input carries `run`, the direction. The first input without it ends the run and the shield strikes. The client predicts the same steps, so keep `CHARGE_SPEED` and `chargeRange` shared.
- **Servo target:** the enemy closest to the line of aim, in range and in sight. With nobody there nothing is spent and the server answers `noTarget`. Behind a wall or out of range a volley is lost, so running away works.
- `state.servos` holds running attacks, keyed by caster. The six constructs around an idle Necron are drawn by the client only.

## Chests

Every map after the lobby has 3 chests, in the middle of spawn zones away from the start. Numbers are in `config/chests.ts`, rules in `systems/ChestSystem.ts`.

- **Guards:** the zone of a chest spawns 5 enemies per player instead of 2.
- **Opening:** a living player within 44 px opens it, guards dead or not. Once only.
- **Cards:** 3, plus 1 per extra player, with skills its guards can have. The first is rare or better, none is common. They cannot be picked up for 1.5 s, while the client shows them flying out.
- **XP:** 30% of a level for every living player on the map.
- The Three client draws chests. The Phaser client does not, but they open and drop there too.

## Map stats

Each player sees three offers per party member. An offer pairs a bonus for players with a bonus for enemies and lasts 1 to 5 maps. Types: damage, crit chance, crit damage, move speed, health, defence and cooldown; players can also get better rarity and drop rate. Map 2 also always has `swift_movement` (everything 30% faster).

## Messages

Client to server, by number:

| No. | Meaning | No. | Meaning |
|---|---|---|---|
| 0 | Move `{left,right,up,down,tick}`, with `run` while charging | 12 | Move a ground card |
| 1 | Cast `{slot,angle}`, with `hold` to charge | 13 | Reorder slots |
| 2 | Upgrade a skill (debug) | 14 | Slot to inventory |
| 3 | Viewport `{x,y,w,h}` | 15 | Inventory to slot |
| 4 | Respawn | 16 | Drop from inventory |
| 5 | Unused | 17 | Ground to inventory |
| 6 | Spend a stat point | 18 | Reorder inventory |
| 7 | Upgrade a card `{slot}` | 19 | Swap slot and inventory |
| 8 | Grant skill points (debug) | 20 | Pick map stat `{index}`, -1 for none |
| 9 | Force a level (debug) | 21 | Batch upgrade |
| 10 | Drop from a slot | 22 | Play, from the lobby |
| 11 | Ground to slot `{cardId,slot,stash}`. With `stash` the replaced card goes to the inventory, else to the ground | 24 | Revive: raise the Aegis over a knocked teammate close by |

Server to client: `mapTransition`, `mapStatOffer`, `mapStatPicked`, `mapStatCancelled`, `playRejected`, `playRedirected`, `noTarget` `{slot}`.

## Recipes

**New skill:** add the rules to the server's `skillDefs.ts`, write a system in `systems/`, call it from the cast handler in `GameRoom.ts`, list its categories in `loot.ts`, then add the client's display entry and an effect in `client/src/vfx/`.

**New enemy:** add stats, skills and behaviour in `enemyStats.ts` and its spawn share, add the AI branch in `EnemySystem.ts`, then load the sheet in `GameScene.ts` and register animations in `client/src/vfx/animations.ts`.

**New card mod:** add it to a pool in `loot.ts`, its ranges in `lootTiers.ts`, its label in both `cardMods.ts` files, and apply it in **both** `Player.ts` and `Enemy.ts`.

**New map:** see [ART_PIPELINE.md](ART_PIPELINE.md), then register it in `mapRegistry.ts`.

## Known bugs

The owner has decided to leave these as they are for now. Do not fix them as a side effect of other work. The first eight are reproduced by `npx tsx test/known_issues.ts` in `server/`.

1. *Fixed.* Enemies without a card for the skill they used dealt 0 damage. The Tau was then softened (attack 200 to 130), so every shooter averages about 200 a shot at level 1.
2. *Fixed.* "Common" rolls became legendary, which made about 45% of all cards legendary.
3. **Mods ignore the skill they are for.** About 90% of heal cards carry crit or damage mods. `modEligibleForSkill` in `loot.ts` does the right check but nothing calls it.
4. **Attack does nothing for some skills.** Pulse deals 215 to the same target with 10x attack. From reading the code, shock, vortex and dash's ice blast are also fixed damage, so attack points do nothing for the starter cards. Shock also ignores card damage mods.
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
