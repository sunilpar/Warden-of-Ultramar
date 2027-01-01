import { Schema, type } from "@colyseus/schema";

/** A guarded chest. It opens by itself when a player walks over it. */
export class Chest extends Schema {
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("boolean") opened: boolean = false;
  /** XP every living player on the map got. Set as it opens. */
  @type("number") xp: number = 0;
}
