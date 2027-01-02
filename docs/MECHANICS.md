# Mechanics

How the game works today, read from the server code. Numbers live in `server/src/config/`; if this file and the code disagree, the code is right.

## A run

1. Players meet in the **lobby**, a safe map. Someone presses Play and the party enters map 1.
2. Walking near a spawn zone triggers it once. It spawns 2 enemies per player (`ENEMY.PER_ZONE`), at most 120 alive at a time; zones beyond that wait. `zonesDone` in the room state lists the zones that have spawned, so clients can show where enemies still wait.
3. Kills bring out an **elite**, again and again, one at a time. `eliteKills` and `eliteKillsNeeded` in the room state count towards the next one: a quarter of the map's zone enemies, also counted while an elite is alive. The number is set when the map starts, from the party size. **The exit** opens on every map after 2 elites (`ELITE.TO_LEAVE`; `elitesKilled` and `elitesToLeave` in the room state), or at once when any [boss](#bosses) dies. The Three client shows this as the objective at the top.
4. At the exit, each player is offered map stats. One pick moves the whole party to the next map. On the painted maps the window opens after 1.5 s in the exit area, together with the [shop](#shop).
5. Maps alternate without end: map 1, map 2, map 1, and so on. Rooms of the Three.js client loop Cinder Reach, Blackstone Breach, Macragge, Cinder Reach. Enemy level follows the highest-level player.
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
| Defence | 0% | | +2%, points stop at 50% |
| Move speed | 165 px/s | | +5%, points stop at 300 px/s |
| Shield | 100 | +20 | Faster recharge (shield card level, max 10) |

The caps (`POINT_CAPS` in `config/playerStats.ts`) are for points only: cards and map bonuses come on top, and defence from everything together stops at 50% too (`COMBAT.MAX_DEFENCE`). A point above a cap is not spent. `player.capped` names the stats at their cap. All points go through `Player.raiseStat`, all map bonuses through `Player.setMapGains`, which trades the old ones for the new ones, so nothing adds up or gets lost between maps. `npx tsx test/stats.ts` checks all of this. Crit chance above 100% has no further use.

A skill point can also raise a card by one level (max 10). Each level gives one point and a full heal. XP to the next level is `1000 × level^1.5`.

**Taking damage:** defence is applied first, to crits too, then shield, then health. One hit never takes more than 40% of full health and shield together (`COMBAT.MAX_HIT`). A claw wound bleeds for 10% of what got past the defence. Shock removes 20% defence and half of move speed. Bleed ticks every 0.5 s and bypasses the shield. A broken shield starts recharging after 30 s, 2 s sooner per shield card level (minimum 6 s), at 20% per second.

## Knocked and revived

In a party, a player at 0 health is **knocked**: on one knee, unable to move, cast or take loot. Enemies leave them alone. Nobody came within 60 s: dead for good. Once the Aegis below is up, that clock no longer counts. There is no limit on revives.

1. A teammate within 90 units presses the interaction button (message 24). The **Emperor's Aegis**, a dome, goes up over the knocked player.
2. Enemies attack the dome. Its health is 1.5 times the knocked player's full health, and defence does not help it. The teammate does not have to stay.
3. If it holds for 5 s, the player is back with half health and cannot be hurt for 2 s. If it breaks, they are dead for good: back to the lobby.

- A player alone dies at once, as before. So does everybody knocked when nobody is on their feet and no dome is up.
- If the party leaves through the exit, knocked players come along and stand up on arrival.
- "Give up" (message 4) sends a knocked player to the lobby.

Numbers: `config/revive.ts`. Rules: `systems/ReviveSystem.ts`. Player fields: `knocked`, `aegis`, `aegisMax`, `aegisEndsAt`, `downUntil`. `isDead` stays true while knocked; enemy attacks ask `isTarget` instead. Check: `npx tsx test/revive.ts`.

## Cards

A card is a skill with a level, a rarity and up to four rolled mods. Players have **5 slots** (left click, right click, Space, 1, 2) and 20 inventory places. An empty place is a card whose `skill` is `""`.

- Each slot has its own cooldown and uses only its own card's mods.
- The same skill can sit in several slots.
- Everyone starts with level 1 shock, pulse, dash, heal and vortex.

**Rarity is the number of mods:** common 0, uncommon 1, rare 2, epic 3, legendary 4. Unique cards carry one special effect and nothing else. The only one is `wide_sweep`: double radius and half damage, on pulse or vortex.

| Mod | Tier 1 | Tier 5 |
|---|---|---|
| Crit chance | 1–5% | 30–40% |
| Crit damage | 10–50% | 200–300% |
| Damage | 1–5% | 30–40% |
| Cooldown | 1–5% | 30–40%, total capped at 60% |
| Shield | 40–80 | 320–450 |
| Area | 1–5% | 30–40% |
| Defence | 1–3% | 18–25% |

Rolls are then multiplied by rarity: uncommon 1.25, rare 1.5, epic 1.75, legendary 2 (`STAT_BONUS` in `config/loot.ts`). Defence is not, because it adds up over five cards. Cards from chests and elites roll each stat twice and keep the better one.

The tier comes from the enemy's level: one tier per 10 levels, up to 5.

### Desirable stats

Each skill has a list of the stats its card can roll, best first: `DESIRABLE` in `config/desirable.ts`. A stat that is not listed never rolls on that card, and every stat listed has an effect on the skill. To change what good loot looks like, reorder the list. `npx tsx test/loot.ts` checks it.

| Card | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Bolter | Damage | Crit chance | Crit damage | Cooldown | |
| Claw | Crit chance | Crit damage | Damage | Cooldown | |
| Sword Slash | Damage | Crit damage | Crit chance | Cooldown | |
| Shield Bash | Cooldown | Defence | Damage | Crit chance | Crit damage |
| Servo Laser | Crit chance | Damage | Crit damage | Cooldown | |
| Shock | Damage | Cooldown | Crit chance | Crit damage | |
| Slam | Damage | Area | Crit damage | Crit chance | Cooldown |
| Pulse | Area | Damage | Cooldown | Crit chance | Crit damage |
| Vortex | Area | Cooldown | Damage | Crit damage | Crit chance |
| Dash | Cooldown | Defence | Damage | Crit chance | Crit damage |
| Heal | Cooldown | Defence | Area (from card level 6) | | |
| Shield | Shield | Defence | | | |

Damage and crit on a dash act from level 6 (ice blast), on a vortex from level 5 (explosion).

**Favour** decides how much the order counts: 0 for an ordinary enemy, 0.3 for elites and chests, 0.6 for the shop, 1 for bosses, and 0.15 more for each tier above the first (`FAVOUR`). More favour picks the stats at the top more often and rolls them closer to their best value. A stat the card already has is less likely to come again, but it can.

**Drops:** half of enemies carry a card, elites always do. An enemy uses its own card's mods against you, then drops it on death (common cards are not dropped). Dropped cards are locked for 0.5 s and can be picked up from any distance: whatever a player can read, they can take. Map stats can shift the odds.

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
| Slam | 1 s | Spikes break out of the ground along a line. Area mods widen it (`slam.size`) | Passes through walls from level 5 |
| Shock | 0.35 s | 200 damage in a 200 px cone | 1 to 5 targets; chains from level 5 at half damage |
| Pulse | 2.5 s + 0.1 s per level | 300 damage around the caster at 100 attack; grows with a player's attack, not with an enemy's | Radius 100 + 8 per level; shocks from level 5 |
| Vortex | 4 s | Pulls targets in for 2 s; also hurts other players | Radius 120 + 12 per level; explodes from level 5 |
| Dash | 2.5 s, down to 1.25 s | 120 px dash with 0.3 s of immunity | +5 px per level; ice blast from level 6 |
| Heal | 10 s, down to 5 s at level 9 | 30–60% of max health | Heals an area from level 6, **including enemies** |
| Sword Slash | 0.6 s | Cuts everyone in a wide cone, 1x attack | +15% per level; range 82 + 4 per level. From level 5 the arc flies on for 240 px and more, through everyone, with 75% of the damage falling to 20% |
| Shield Bash | 3 s | Cone, 1.5x attack, throws back by 70 px (not elites). Does not stop shots | +15% per level. From level 5, hold the key to run 190 px and more behind the shield; the blow lands at the end, or when you let go |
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
| Chaos Marine | 420 | 55 | 30 | sword, bash, bolter, slam, shock | Rushes in, later behind its shield | Blackstone Breach and Macragge |
| Necron Warrior | 216 | 35 | 150 | bolter, pulse; elites also servo | Keeps its distance like the Tau | Blackstone Breach only |

- **Scaling per level:** +60% of the base health, and the whole again times 1.06 for each level (bosses 1.08), up to 50 levels (`HEALTH_GROWTH`, `BOSS_HEALTH_GROWTH` and `GROWTH_LEVELS` in `config/game.ts`), because cards and points grow that way too; +10% attack, +2% crit chance up to 40% (`ENEMY.MAX_CRIT_RATE`; map bonuses and cards come on top). The `growth` field in the config is not used.
- **Scaling per player:** each player after the first adds 2 enemies per zone and +30% enemy health (`ENEMY.HEALTH_PER_EXTRA_PLAYER` in `config/game.ts`). `npx tsx test/party.ts` checks it.
- **Skills:** one unlocked (Chaos marines three, Necrons two: `startSkills`), plus one per 5 levels. Some skills are for elites only (`eliteSkills`): the servo laser of the Necrons. Among enemies only they and the Overlord have it. Its cards come from elites, chests and the shop. Level points are spread at random over skills and shield.
- **Elite:** +4 levels, +20% health and shield, double XP, 1.6x size. It bursts into 5 cards when it dies, plus 1 per extra player, the first at least epic (`ELITE_CARDS` in `config/chests.ts`, `ChestSystem.burst`).
- **XP:** `base × level^1.5 / 4`. The top damage dealer gets all of it, everyone else half.
- Enemy attacks also hit other enemies.

### Crossing lava, water and rock

On the painted maps a dash and a run behind the shield pass over what stops a walk (`landing` and `runStep` in both `movement.ts`, limits in `CROSSING`). `npx tsx test/crossing.ts` checks it.

- Lava and water: up to 640 units in one go, beyond the normal range if needed. Rock: up to 70 thick. Otherwise it ends before the obstacle.
- It always ends on free ground. A run over lava cannot be steered or stopped, and finishes by itself if the key is let go.
- Enemies still go round, and the older maps are unchanged.
- Small things (vases, barrels, skulls, rubble, trees, boulders) block neither walking nor shots: `SMALL` in `client/tools/build-maps.mjs`. Run `npm run maps` after a change.

### Sword, shield and servos

Numbers for players and enemies are in `config/weaponSkills.ts`, rules in `systems/SwordSystem.ts`, `BashSystem.ts` and `ServoSystem.ts`. `npx tsx test/weapons.ts` checks them.

- **Running:** message 1 with `hold: true` starts it. While it lasts every input carries `run`, the direction. The first input without it ends the run and the shield strikes. The client predicts the same steps, so keep `CHARGE_SPEED` and `chargeRange` shared.
- **Servo target:** the enemy closest to the line of aim, in range and in sight. With nobody there nothing is spent and the server answers `noTarget`. Behind a wall or out of range a volley is lost, so running away works.
- `state.servos` holds running attacks, keyed by caster. The six constructs around an idle elite Necron or the Overlord are drawn by the client only.

## Chests

Every map after the lobby has 3 chests, in the middle of spawn zones away from the start. Numbers are in `config/chests.ts`, rules in `systems/ChestSystem.ts`.

- **Guards:** the zone of a chest spawns 5 enemies per player instead of 2. Zones marked `chest` in the map file always have one, zones marked `plain` never.
- **Opening:** a living player within 44 px opens it, guards dead or not. Once only.
- **Cards:** 3, plus 1 per extra player, of any skill: what lives in the area does not matter. The first is rare or better, none is common. They are rolled when the guards appear, so `chest.rarity` shows the best one and the chest glows in its colour. They cannot be picked up for 1.5 s, while the client shows them flying out.
- **XP:** 30% of a level for every living player on the map.

## Bosses

Only on the painted maps. Moves, warnings and phases are in `config/bosses.ts`, health, attack and speed in `config/enemyStats.ts`, rules in `systems/BossSystem.ts`. `npx tsx test/bosses.ts` plays every boss from stage to chest.

| Boss | Map | Health | Attack | Phases | Moves |
|---|---|---|---|---|---|
| Magos Vharn | Cinder Reach | 3600 | 90 | 2 | shock, bolter, dash, pulse |
| Overlord Szareth | Blackstone Breach | 4200 | 100 | 2 | bolter, servo laser, shock, pulse |
| Khar the Bloodsworn, world boss | Macragge | 6800 | 100 | 3 | bolter and shield run; then sword and pulse; then sword, shield run, slam fan, pulse |

Health is for level 1. A boss is 2 levels above the highest player and grows like any enemy, only faster, also with the party.

- **Stage:** the circle a boss rises from (`state.stages`, place in `mapRegistry.ts`), 180 units in radius, 360 for a world boss (`stageRadius`). Standing on it for 4 s wakes the boss. Khar has an **altar** instead: the interaction button (message 29) calls him, and he comes 4 s later.
- **World bosses have a domain of their own:** about a fifth of the map, with its own look, enemies and a single way in, and well away from the exit. Keep to this when adding one. The map bonus for a world boss therefore takes the party to his map (`WORLD_BOSS_MAP`) instead of putting an altar on another one.
- **Moves:** every move, shots included, has a flashing warning on the ground first, 0.9 to 1.7 s long. The boss turns after its target for the first half of it (`AIM_SHARE`), then the direction is fixed until the move is over and the warning flashes fast. A move with `again` warns anew before its second blow. `enemy.boss` holds move, angle, reach and wind-up for the client.
- **Pace:** from boss level 12 to 32 warnings and rests shrink from 82% to 55% of the times in the config, and bosses walk faster by as much (`BOSS.PACE`). They also walk 15% faster for each tier of the run (`SPEED_PER_TIER`). Tiers go from 1 to 5 with the maps cleared (`tierForMapsCleared`).
- **Servo laser** still follows its target: leave the circle, or get behind a wall.
- **Phases** have equal shares of the health. One blow never takes more than the rest of a phase (`healthFloor`). Nothing hurts the boss while it rises or changes phase.
- Shield bashes do not move bosses. Regeneration from a map bonus does not heal them.
- **Loot:** a chest of its own kind (`chest.boss`) with 5 cards, plus 1 per extra player, the first legendary or better, with skills the boss uses and the most favour for desirable stats. Each tier rolls them 2 levels higher, every second tier adds a card, and the others are at least rare from tier 3 and epic at tier 5. It stays shut for 2.2 s.

## Shop

On the painted maps, next to the map offers at the exit. Numbers are in `config/shop.ts`, rules in `systems/ShopSystem.ts`.

- Each player has a shelf of 4 cards, one more for each tier of the run, up to 8. The first is legendary or better, the others at least rare, from tier 3 epic. Their stats are one tier above what the map drops, up to the highest.
- **New cards** cost 20 gold at level 1, and twice as much each further time on the same map (`rerollPrice`).
- **Selling** inventory cards, one or several at once, gives the gold value shown on them.
- **Gold into XP:** as far as the next level at most. A whole level costs 300 gold at level 1 and grows like the gold enemies drop.
- Price: common 20, uncommon 40, rare 90, epic 200, legendary 450, unique 500 gold, +25% per card level, and up to +50% per stat, by how good it is (`cardPrice`). The shop pays 30% of it (`cardWorth`).

## Gold

Numbers are in `config/gold.ts`, rules in `systems/GoldSystem.ts`.

- Every enemy pays gold: 3 at level 1 and 12% more per level. Elites pay 12 times as much, bosses 50 times.
- It goes straight to the players, as XP does. `player.gold` is synced, stays from map to map, and is lost with the run.
- **In a party** the whole is 60% larger per extra player. 70% of it is shared by the damage done to that enemy, 30% by how close everyone stands, within 900 px. Players who are dead for good get none.
- The message `gold` tells each player once per tick where their gold fell, only so that the client can draw the coins.

## Map stats

Each player sees three offers per party member. An offer pairs a bonus for players with a bonus for enemies and lasts 1 to 5 maps. Types: damage, crit chance, crit damage, move speed, health, defence and cooldown; players can also get better rarity and drop rate. Map 2 also always has `swift_movement` (everything 30% faster).

The painted maps have more of them (`PAINTED_GOOD` and `PAINTED_BAD` in `config/mapStats.ts`):

| For players | For enemies |
|---|---|
| XP from kills, healing per kill, fewer kills until an elite, more chests | More enemies, healing over time, extra shield, more health for elites and bosses |
| One or two more bosses on the next map, or a trip to the domain of Khar. Any of them opens the exit | |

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
| 23 | Load out, in the lobby `{skills}` | 25 | Shop: sell `{inv}`, a slot or a list |
| 26 | Shop: buy `{index}` | 27 | Shop: new cards |
| 28 | Shop: turn gold into XP | 29 | Call the boss of the altar underfoot |
| 31 | What time is it on the server? `{at}`, answered with `clock` | | |
| 30 | Loading a map `{on}`: nobody sees or hurts the player until `{on: false}`, for 90 s at most | | |

Server to client: `mapTransition`, `mapStatOffer`, `shop` (a `ShopView`), `gold` (a list of `[x, y, amount]`), `mapStatPicked`, `mapStatCancelled`, `playRejected`, `playRedirected`, `clock` `{at, time}`, `noTarget` `{slot}`.

## Recipes

**New skill:** add the rules to the server's `skillDefs.ts`, write a system in `systems/`, call it from the cast handler in `GameRoom.ts`, list its stats in `desirable.ts`, then add the client's display entry and an effect in `client/src/game/world.ts`.

**New enemy:** add stats, skills and behaviour in `enemyStats.ts` and its spawn share, add the AI branch in `EnemySystem.ts`, then add its look to `FIGURES` in `client/src/game/actors.ts` and draw its sheet with `npm run figures`.

**New boss:** add it to `BossId` and `BOSSES` in `bosses.ts` and to `enemyStats.ts`, give a map a `stage` in `mapRegistry.ts`, then a look in `BOSS_LOOK` and `FIGURES` of the client. Each skill may appear once per phase.

**New card mod:** add it to the lists in `desirable.ts`, its ranges in `lootTiers.ts`, its label in both `cardMods.ts` files, and apply it in **both** `Player.ts` and `Enemy.ts`.

**New map:** see [ART_PIPELINE.md](ART_PIPELINE.md), then register it in `mapRegistry.ts`.

## Known bugs

The owner has decided to leave these as they are for now. Do not fix them as a side effect of other work. The first eight are reproduced by `npx tsx test/known_issues.ts` in `server/`.

1. *Fixed.* Enemies without a card for the skill they used dealt 0 damage. The Tau was then softened (attack 200 to 130), so every shooter averages about 200 a shot at level 1.
2. *Fixed.* "Common" rolls became legendary, which made about 45% of all cards legendary.
3. *Fixed.* Mods ignored the skill they are for: about 90% of heal cards carried crit or damage mods. Cards now roll only the stats in their list.
4. *Fixed.* Attack, and damage from cards and maps, did nothing for pulse, shock, the vortex explosion and the ice blast. They now grow with them for players. For enemies they stay as they were.
5. *Fixed.* Area mods did nothing for slam: `SlamSystem.castSlam` scaled the size, then overwrote it.
6. **Map enemies chase players in the lobby.** `EnemySystem.findNearestPlayer` never checks `currentMapId`.
7. **Casters lose map speed bonuses.** Their AI sets `speedMultiplier = 1` while wandering (`EnemySystem.ts`).
8. **The enemy cooldown map stat does nothing.**

Found by reading, not run:

- Any client can send debug messages 2, 8 and 9 and level itself up. The `/monitor` page has no password. Close both before going public.
- Active map stats and the cleared-map count carry over into a new run.
- `lastShieldDamage`, `lastHpDamage` and the dash trail start are not synced, so the client never receives them.
- Enemy defence mods only work against hits from the same skill as the card.

Seen while playing: after leaving the lobby, `LobbyScene.updateLobbyStatus` still runs and logs `Cannot read properties of null (reading 'drawImage')`. Its room listeners should be removed when the scene shuts down.
