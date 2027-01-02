/**
 * Chest System
 * ============
 * Each chest stands in one of the map's enemy zones. That zone spawns the
 * chest's guards. The cards inside can be of any skill, wherever the chest stands.
 * They are rolled as the guards turn up, so the chest can show how good they are.
 * An elite bursts into cards of its own skills and those of its map, and a boss
 * leaves a chest of its own kind, with cards of its skills.
 * One instance per map, made in GameRoom.initMap().
 */
import { RoomState } from "../schema/RoomState";
import { Chest } from "../schema/Chest";
import { Enemy } from "../schema/Enemy";
import { GroundCard } from "../schema/GroundCard";
import { CardInstance } from "../schema/CardInstance";
import { CHESTS } from "../config/chests";
import { ENEMY_STATS, type EnemyTypeId } from "../config/enemyStats";
import { DESIRABLE, type LootSource } from "../config/desirable";
import { RARITY_ORDER, type Rarity } from "../config/loot";
import type { LayeredMapData } from "../config/mapRegistry";
import { MAX_SKILL_LEVEL, type SkillId } from "../config/skillDefs";
import { PLAYER_STATS } from "../config/playerStats";
import type { LootSystem } from "./LootSystem";
import type { MapSystem } from "./MapSystem";

const ALL_SKILLS = Object.keys(DESIRABLE) as SkillId[];
const skillsOf = (kinds: EnemyTypeId[]): SkillId[] => [...new Set(kinds.flatMap((k) => [...ENEMY_STATS[k].potentialSkills, ...(ENEMY_STATS[k].eliteSkills ?? [])]))];

/** Cards to roll together. */
interface Haul {
  source: LootSource;
  level: number;
  count: number;
  /** The least the first card is, and the others. */
  first: Rarity;
  others?: Rarity;
  skills?: SkillId[];
  /** Tier of the stats, when it is not that of the level. */
  tier?: number;
}

export class ChestSystem {
  /** Zone index -> the kinds of enemy guarding the chest there. */
  private guards = new Map<number, EnemyTypeId[]>();
  private inside = new Map<string, CardInstance[]>();

  constructor(
    private state: RoomState,
    private map: MapSystem,
    private loot: LootSystem,
    data: LayeredMapData,
    private pickType: (only?: EnemyTypeId[]) => EnemyTypeId,
    /** Map bonus. */
    more = 0,
  ) {
    const count = CHESTS.COUNT + more;
    state.chests.clear();
    const middle = (z: { x: number; y: number; width: number; height: number }) => ({ x: z.x + z.width / 2, y: z.y + z.height / 2 });
    const zones = data.enemySpawnZones;
    const order = zones.map((_, i) => i).filter((i) => !zones[i].plain).sort(() => Math.random() - 0.5);
    order.sort((a, b) => +!!zones[b].chest - +!!zones[a].chest);
    const placed: { x: number; y: number }[] = [];
    // Well spread first; small maps have to make do with less room
    for (const ease of [1, 0.6, 0.3]) {
      for (const i of order) {
        if (placed.length >= count) return;
        if (this.guards.has(i)) continue;
        const at = middle(data.enemySpawnZones[i]);
        const spawn = data.spawnPoint;
        if (!zones[i].chest) {
          if (Math.hypot(at.x - spawn.x, at.y - spawn.y) < CHESTS.FROM_SPAWN * ease) continue;
          if (placed.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < CHESTS.APART * ease)) continue;
          if ([...state.stages.values()].some((s) => Math.hypot(s.x - at.x, s.y - at.y) < s.radius + CHESTS.FROM_STAGE)) continue;
        }
        const kinds = Array.from({ length: CHESTS.GUARDS }, () => pickType(data.enemySpawnZones[i].enemies as EnemyTypeId[] | undefined));
        const id = `chest_${i}`;
        const chest = new Chest();
        chest.x = at.x;
        chest.y = at.y;
        state.chests.set(id, chest);
        this.guards.set(i, kinds);
        placed.push(at);
      }
    }
  }

  /** Who guards the chest in this zone, or undefined when it has none. */
  guardsOf(zone: number): EnemyTypeId[] | undefined {
    return this.guards.get(zone);
  }

  /** The guards of this zone turn up: decide what their chest holds. */
  fill(zone: number, level: number, partySize: number): void {
    const id = `chest_${zone}`;
    const chest = this.state.chests.get(id);
    if (!chest || this.inside.has(id)) return;
    this.put(id, chest, this.roll({ source: "chest", level: level + CHESTS.LEVEL_BONUS, count: CHESTS.CARDS + this.forParty(partySize), first: "rare" }));
  }

  /** A boss is dead: its chest stands where it fell. */
  leave(boss: Enemy, partySize: number, tier = 1): void {
    const at = this.map.reach(boss.x, boss.y, Math.PI / 2, 70, 16);
    const chest = new Chest();
    chest.x = at.x;
    chest.y = at.y;
    chest.boss = true;
    const id = `chest_boss_${this.state.chests.size}`;
    this.put(id, chest, this.roll({
      source: "boss",
      skills: skillsOf([boss.typeId as EnemyTypeId]),
      level: boss.level + CHESTS.BOSS_LEVELS_PER_TIER * (tier - 1),
      count: CHESTS.BOSS_CARDS + Math.floor((tier - 1) / 2) + this.forParty(partySize),
      first: "legendary",
      others: CHESTS.BOSS_LEAST[tier - 1],
    }));
    this.state.chests.set(id, chest);
    // Nobody opens it while the boss still falls
    this.shutUntil.set(id, Date.now() + CHESTS.BOSS_SHUT_MS);
  }
  private shutUntil = new Map<string, number>();

  private put(id: string, chest: Chest, cards: CardInstance[]): void {
    this.inside.set(id, cards);
    chest.rarity = RARITY_ORDER[Math.max(0, ...cards.map((c) => RARITY_ORDER.indexOf(c.rarity as Rarity)))];
  }
  private forParty(size: number): number {
    return CHESTS.CARDS_PER_EXTRA_PLAYER * (Math.max(1, size) - 1);
  }

  /** Open every chest a living player on this map stands on. */
  update(level: number, partySize: number, nextId: () => string): void {
    this.state.chests.forEach((chest, id) => {
      if (chest.opened || Date.now() < (this.shutUntil.get(id) ?? 0)) return;
      let reached = false;
      this.state.players.forEach((p) => {
        if (p.isDead || p.currentMapId !== this.state.mapId) return;
        if (Math.hypot(p.x - chest.x, p.y - chest.y) <= CHESTS.OPEN_RANGE) reached = true;
      });
      if (!reached) return;
      // Somebody ran past the spawn grace: no guards yet
      if (!this.inside.has(id)) this.fill(Number(id.slice(6)), level, partySize);
      this.open(chest, this.inside.get(id) ?? [], level, nextId);
    });
  }

  private open(chest: Chest, cards: CardInstance[], level: number, nextId: () => string): void {
    chest.xp = Math.round(PLAYER_STATS.LEVELING.xpForNextLevel(level) * CHESTS.XP_SHARE);
    chest.opened = true;
    this.state.players.forEach((p) => {
      if (!p.isDead && p.currentMapId === this.state.mapId) p.addXp(chest.xp);
    });

    // A half circle in front of the chest
    this.scatter(chest, cards, (i, n) => (n === 1 ? Math.PI / 2 : Math.PI * (0.94 - (0.88 * i) / (n - 1))), nextId);
  }

  /** An elite dies: cards fly out all around it. */
  burst(elite: Enemy, partySize: number, nextId: () => string): void {
    const count = CHESTS.ELITE_CARDS + this.forParty(partySize);
    const kinds = [elite.typeId as EnemyTypeId, ...Array.from({ length: 4 }, () => this.pickType())];
    const cards = this.roll({ source: "elite", skills: skillsOf(kinds), level: elite.level, count, first: "epic" });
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

  /** None common, and different skills while there are any. */
  roll({ source, level, count, first, others = "uncommon", skills = ALL_SKILLS, tier }: Haul): CardInstance[] {
    const out: CardInstance[] = [];
    for (let i = 0; i < count; i++) {
      const fresh = skills.filter((s) => !out.some((c) => c.skill === s));
      const card = this.loot.roll({
        skills: fresh.length ? fresh : skills,
        cardLevel: () => Math.min(MAX_SKILL_LEVEL, Math.ceil(level / 2) + Math.floor(Math.random() * 2)),
        level, tier, source,
        least: i === 0 ? first : others,
      });
      if (card) out.push(card);
    }
    return out;
  }
}
