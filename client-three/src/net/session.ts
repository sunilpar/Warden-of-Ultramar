import { Client } from "@colyseus/sdk";
import { defaultJoinOptions } from "@client/clientIdentity";
import { loadout } from "../loadout";

/** The page server passes everything on to the game server (client/lan.ts), so one address works for all. */
const HTTP = location.origin;

/** What the game needs from a room. The real one and the demo both fit. */
export interface RoomLike {
  state: any;
  sessionId: string;
  send(type: number, message: unknown): void;
  onMessage(type: string, cb: (message: any) => void): unknown;
  onLeave(cb: (code: number) => void): unknown;
  leave(consented?: boolean): Promise<unknown>;
}

async function call(path: string, init?: RequestInit): Promise<any> {
  let res: Response;
  try {
    res = await fetch(HTTP + path, init);
  } catch {
    throw new Error("Can't reach the game server.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status >= 500 && !body.message) throw new Error("The game server is not running. Start it with npm start in server/.");
  if (!res.ok) throw new Error(body.message ?? body.error ?? `Server answered ${res.status}`);
  return body;
}

export class Session {
  room: RoomLike | null = null;
  /** Called for every room this session enters, before its first patch is used. */
  onRoom: (room: RoomLike) => void = () => {};
  onLost: () => void = () => {};
  private client = new Client(HTTP.replace(/^http/, "ws"));

  get me(): any { return this.room?.state?.players?.get?.(this.room.sessionId) ?? null; }
  get id(): string { return this.room?.sessionId ?? "ghost"; }

  send(type: number, message: unknown): void { this.room?.send(type, message); }

  /** A private run: the server starts it as soon as we are in. */
  async solo(): Promise<void> {
    await this.enter((await call("/api/lobby/solo?maps=volcano", { method: "POST" })).roomId);
  }
  async create(): Promise<string> {
    const { code, roomId } = await call("/api/lobby/create?maps=volcano", { method: "POST" });
    await this.enter(roomId);
    return code;
  }
  async join(code: string): Promise<void> {
    await this.enter((await call(`/api/lobby/join?maps=volcano&code=${encodeURIComponent(code)}`)).roomId);
  }

  async enter(roomId: string): Promise<void> {
    await this.leave();
    this.adopt((await this.client.joinById(roomId, { ...defaultJoinOptions(), loadout: loadout() })) as unknown as RoomLike);
  }

  adopt(room: RoomLike): void {
    this.room = room;
    this.onRoom(room);
    room.onLeave(() => {
      if (this.room !== room) return;
      this.room = null;
      this.onLost();
    });
  }

  async leave(): Promise<void> {
    const old = this.room;
    this.room = null;
    // leave() never resolves on a dead socket, so do not wait for it forever.
    if (old) await Promise.race([old.leave(true).catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
  }
}
