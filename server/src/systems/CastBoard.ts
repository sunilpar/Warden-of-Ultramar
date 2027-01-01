import { SkillCast } from "../schema/SkillCast";
import type { RoomState } from "../schema/RoomState";

let next = 1;
/** Show a cast to the clients for a moment. Removed by time, so the caller has nothing to clean up. */
export function showCast(state: RoomState, skillId: string, x: number, y: number, angle: number, level: number, faction: string, range: number, ms = 400): void {
  const c = new SkillCast();
  Object.assign(c, { x, y, skillId, angle, level, faction, range });
  const id = `${skillId}_${next++}_${Date.now()}`;
  state.skillCasts.set(id, c);
  setTimeout(() => state.skillCasts.delete(id), ms);
}
