import { REVIVE } from "../config/revive";
import type { Player } from "../schema/Player";
import type { RoomState } from "../schema/RoomState";

/**
 * A player at 0 health is knocked, not dead, as long as somebody can still help:
 * a teammate on their feet, or an Aegis that is already up. A player alone dies at once,
 * and so does one nobody came for in time.
 */
export class ReviveSystem {
  constructor(
    private state: RoomState,
    private onKnocked: (p: Player) => void,
    private onLost: (p: Player) => void,
  ) {}

  /** The interaction button: raise the Aegis over the nearest knocked teammate. */
  raise(by: Player, now = Date.now()): boolean {
    if (by.isDead) return false;
    let best: Player | null = null;
    let reach = REVIVE.RANGE;
    for (const p of this.here()) {
      if (!p.knocked || p.aegisEndsAt) continue;
      const d = Math.hypot(p.x - by.x, p.y - by.y);
      if (d <= reach) { reach = d; best = p; }
    }
    if (!best) return false;
    best.raiseAegis(best.maxHealth * REVIVE.AEGIS_HEALTH, now + REVIVE.SECONDS * 1000, REVIVE.AEGIS_SIZE);
    return true;
  }

  update(now = Date.now()): void {
    for (const p of this.here()) {
      if (!p.isDead) continue;
      if (!p.knocked) {
        p.knock(now + REVIVE.TIME_TO_HELP * 1000);
        this.onKnocked(p);
      } else if (!p.aegisEndsAt) { if (now >= p.downUntil) this.onLost(p); }
      else if (p.aegis <= 0) this.onLost(p);
      else if (now >= p.aegisEndsAt) this.revive(p, now);
    }
    const left = this.here();
    if (left.every((p) => p.isDead && !p.aegisEndsAt)) for (const p of left) this.onLost(p);
  }

  revive(p: Player, now = Date.now()): void {
    p.standUp();
    p.currentHealth = Math.max(1, Math.round(p.maxHealth * REVIVE.HEALTH));
    p.invincibleUntil = now + REVIVE.SAFE_SECONDS * 1000;
  }

  private here(): Player[] {
    return [...this.state.players.values()].filter((p) => p.currentMapId === this.state.mapId);
  }
}
