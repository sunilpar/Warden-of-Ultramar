import { Schema, type } from "@colyseus/schema";

/** What a boss is doing. Hangs on its Enemy; the client draws warnings from it. */
export class BossState extends Schema {
  /** From 1. */
  @type("number") phase: number = 1;
  /** "enter", "phase", the skill it is using, or "" between moves. */
  @type("string") move: string = "";
  /** Up by one with every move. */
  @type("number") seq: number = 0;
  @type("number") angle: number = 0;
  /** How far the move reaches, px. */
  @type("number") reach: number = 0;
  /** From the start of the move to its first blow, ms. */
  @type("number") windup: number = 0;
}
