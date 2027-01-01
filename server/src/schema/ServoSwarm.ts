import { Schema, type } from "@colyseus/schema";

/** The servos of one servo laser, from the moment they gather until the last volley. Keyed by the caster's id. */
export class ServoSwarm extends Schema {
  @type("string") faction: "player" | "enemy" = "player";
  @type("number") count: number = 3;
  @type("number") level: number = 1;
  /** False while they still fly into place. */
  @type("boolean") firing: boolean = false;
  /** Goes up with every volley. */
  @type("number") volley: number = 0;
  /** The last volley met a wall or fell short. */
  @type("boolean") blocked: boolean = false;
  /** Where they aim. */
  @type("number") tx: number = 0;
  @type("number") ty: number = 0;

  // Server only
  targetId = "";
  nextAt = 0;
  damage = 0;
  range = 0;
  critRate = 0;
  critDamage = 1.5;
}
