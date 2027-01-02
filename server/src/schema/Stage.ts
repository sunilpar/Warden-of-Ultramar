import { Schema, type } from "@colyseus/schema";

/** A circle on the ground a boss rises from. */
export class Stage extends Schema {
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") radius: number = 0;
  /** Who sleeps here (BossId). */
  @type("string") boss: string = "";
  @type("string") status: "idle" | "calling" | "fight" | "done" = "idle";
  /** 0..1: how far it is from waking. */
  @type("number") progress: number = 0;
  /** An altar: the boss comes when a player calls it, not by standing there. */
  @type("boolean") summon: boolean = false;
  /** Here through a map bonus: the way out does not depend on it. */
  @type("boolean") extra: boolean = false;
}
