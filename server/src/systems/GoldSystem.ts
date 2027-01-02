/**
 * Gold from fallen enemies. It goes straight to the players, as XP does; the clients only draw the
 * coins flying over. In a party it is shared by the damage each did and by how close they stand.
 */
import type { RoomState } from "../schema/RoomState";
import type { Enemy } from "../schema/Enemy";
import type { Player } from "../schema/Player";
import { GOLD, goldGrowth } from "../config/gold";

/** One fallen enemy for one player: where it fell and what they got. */
export type GoldDrop = [x: number, y: number, amount: number];

export class GoldSystem {
  /** Since the last flush, by player: one message per tick however many fall. */
  private news = new Map<string, GoldDrop[]>();

  constructor(private state: RoomState) {}

  drop(enemy: Enemy, partySize: number): void {
    const whole = GOLD.ENEMY * goldGrowth(enemy.level) * (enemy.boss ? GOLD.BOSS : enemy.isElite ? GOLD.ELITE : 1) * (1 + GOLD.PER_EXTRA_PLAYER * (Math.max(1, partySize) - 1));
    const all: { id: string; p: Player; damage: number; near: number }[] = [];
    this.state.players.forEach((p, id) => {
      if (p.isDead && !p.knocked) return;
      if (p.currentMapId !== this.state.mapId) return;
      all.push({ id, p, damage: enemy.damageTrackers.get(id) ?? 0, near: Math.max(0, 1 - Math.hypot(p.x - enemy.x, p.y - enemy.y) / GOLD.NEAR) });
    });
    const damage = all.reduce((n, a) => n + a.damage, 0);
    const near = all.reduce((n, a) => n + a.near, 0);
    if (!damage && !near) return;
    // Nobody hurt it, or nobody is close: the other half decides alone
    const byDamage = !damage ? 0 : !near ? 1 : GOLD.BY_DAMAGE;
    for (const a of all) {
      const share = (damage ? (byDamage * a.damage) / damage : 0) + (near ? ((1 - byDamage) * a.near) / near : 0);
      const amount = Math.round(whole * share);
      if (amount < 1) continue;
      a.p.gold += amount;
      const list = this.news.get(a.id) ?? [];
      list.push([Math.round(enemy.x), Math.round(enemy.y), amount]);
      this.news.set(a.id, list);
    }
  }

  flush(send: (id: string, drops: GoldDrop[]) => void): void {
    if (!this.news.size) return;
    this.news.forEach((drops, id) => send(id, drops));
    this.news.clear();
  }
}
