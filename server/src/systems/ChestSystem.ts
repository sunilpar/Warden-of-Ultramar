/**
 * Chest System
 * ============
 * Each chest stands in one of the map's enemy zones. That zone spawns the
 * chest's guards, and the cards inside use the skills of those guards.
 * An elite bursts into cards the same way.
 * One instance per map, made in GameRoom.initMap().
 */
import { RoomState } from "../schema/RoomState";
import { Chest } from "../schema/Chest";
import { Enemy } from "../schema/Enemy";
import { GroundCard } from "../schema/GroundCard";
import { CardInstance } from "../schema/CardInstance";
import { CHESTS } from "../config/chests";
import type { EnemyTypeId } from "../config/enemyStats";
import type { LayeredMapData } from "../config/mapRegistry";
import { MAX_SKILL_LEVEL } from "../config/skillDefs";
import { PLAYER_STATS } from "../config/playerStats";
import type { LootSystem } from "./LootSystem";
import type { MapSystem } from "./MapSystem";

const RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary", "unique"] as const;
type Rarity = (typeof RARITY_ORDER)[number];

export class ChestSystem {
  /** Zone index -> the kinds of enemy guarding the chest there. */
  private guards = new Map<number, EnemyTypeId[]>();
  private kindsOf = new Map<string, EnemyTypeId[]>();

  constructor(
    private state: RoomState,
    private map: MapSystem,
    private loot: LootSystem,
    data: LayeredMapData,
    private pickType: (only?: EnemyTypeId[]) => EnemyTypeId,
  ) {
    state.chests.clear();
    const middle = (z: { x: number; y: number; width: number; height: number }) => ({ x: z.x + z.width / 2, y: z.y + z.height / 2 });
    const order = data.enemySpawnZones.map((_, i) => i).sort(() => Math.random() - 0.5);
    const placed: { x: number; y: number }[] = [];
    // Well spread first; small maps have to make do with less room
    for (const ease of [1, 0.6, 0.3]) {
      for (const i of order) {
        if (placed.length >= CHESTS.COUNT) return;
        if (this.guards.has(i)) continue;
        const at = middle(data.enemySpawnZones[i]);
        const spawn = data.spawnPoint;
        if (Math.hypot(at.x - spawn.x, at.y - spawn.y) < CHESTS.FROM_SPAWN * ease) continue;
        if (placed.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < CHESTS.APART * ease)) continue;
        const kinds = Array.from({ length: CHESTS.GUARDS }, () => pickType(data.enemySpawnZones[i].enemies as EnemyTypeId[] | undefined));
        const id = `chest_${i}`;
        const chest = new Chest();
        chest.x = at.x;
        chest.y = at.y;
        state.chests.set(id, chest);
        this.guards.set(i, kinds);
        this.kindsOf.set(id, kinds);
        placed.push(at);
      }
    }
  }

  /** Who guards the chest in this zone, or undefined when it has none. */
  guardsOf(zone: number): EnemyTypeId[] | undefined {
    return this.guards.get(zone);
  }

  /** Open every chest a living player on this map stands on. */
  update(level: number, partySize: number, nextId: () => string): void {
    this.state.chests.forEach((chest, id) => {
      if (chest.opened) return;
      let reached = false;
      this.state.players.forEach((p) => {
        if (p.isDead || p.currentMapId !== this.state.mapId) return;
        if (Math.hypot(p.x - chest.x, p.y - chest.y) <= CHESTS.OPEN_RANGE) reached = true;
      });
      if (reached) this.open(chest, this.kindsOf.get(id) ?? [], level, partySize, nextId);
    });
  }

  private open(chest: Chest, kinds: EnemyTypeId[], level: number, partySize: number, nextId: () => string): void {
    chest.xp = Math.round(PLAYER_STATS.LEVELING.xpForNextLevel(level) * CHESTS.XP_SHARE);
    chest.opened = true;
    this.state.players.forEach((p) => {
      if (!p.isDead && p.currentMapId === this.state.mapId) p.addXp(chest.xp);
    });

    const count = CHESTS.CARDS + CHESTS.CARDS_PER_EXTRA_PLAYER * (Math.max(1, partySize) - 1);
    const cards = this.roll(kinds, level + CHESTS.LEVEL_BONUS, count, "rare");
    // A half circle in front of the chest
    this.scatter(chest, cards, (i, n) => (n === 1 ? Math.PI / 2 : Math.PI * (0.94 - (0.88 * i) / (n - 1))), nextId);
  }

  /** An elite dies: cards fly out all around it. */
  burst(elite: Enemy, partySize: number, nextId: () => string): void {
    const count = CHESTS.ELITE_CARDS + CHESTS.CARDS_PER_EXTRA_PLAYER * (Math.max(1, partySize) - 1);
    const kinds = [elite.typeId as EnemyTypeId, ...Array.from({ length: 4 }, () => this.pickType())];
    const cards = this.roll(kinds, elite.level, count, "epic");
    const turn = Math.random() * Math.PI * 2;
    this.scatter(elite, cards, (i, n) => turn + (i / n) * Math.PI * 2, nextId);
  }

  private scatter(from: { x: number; y: number }, cards: CardInstance[], angle: (i: number, n: number) => number, nextId: () => string): void {
    cards.forEach((card, i) => {
      const at = this.map.reach(from.x, from.y, angle(i, cards.length), 84, 12);
      const gc = new GroundCard();
      gc.card = card;
      gc.skill = card.skill;
      gc.level = card.level;
      gc.x = at.x;
      gc.y = at.y;
      gc.pickupLockUntil = Date.now() + CHESTS.PICKUP_LOCK_MS;
      this.state.groundCards.set(nextId(), gc);
    });
  }

  /** Cards the guards could carry: the first at least as good as asked, none common, and different skills while there are any. */
  private roll(kinds: EnemyTypeId[], level: number, count: number, first: Rarity): CardInstance[] {
    const out: CardInstance[] = [];
    if (!kinds.length) return out;
    for (let i = 0; i < count; i++) {
      const least = RARITY_ORDER.indexOf(i === 0 ? first : "uncommon");
      let best: CardInstance | null = null;
      let bestScore = -1;
      for (let n = 0; n < 24; n++) {
        const guard = new Enemy();
        guard.init(kinds[Math.floor(Math.random() * kinds.length)], level);
        const card = this.loot.rollEnemyCardForced(guard, true);
        if (!card) continue;
        const good = RARITY_ORDER.indexOf(card.rarity as Rarity) >= least;
        const fresh = !out.some((c) => c.skill === card.skill);
        const score = +good * 2 + +fresh;
        if (score > bestScore) [best, bestScore] = [card, score];
        if (score === 3) break;
      }
      if (!best) continue;
      best.level = Math.max(best.level, Math.min(MAX_SKILL_LEVEL, Math.ceil(level / 2)));
      out.push(best);
    }
    return out;
  }
}
