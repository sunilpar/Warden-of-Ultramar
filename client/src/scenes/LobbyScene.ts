/**
 * Lobby Scene
 * ===========
 * Safe-zone scene. The player spawns here on join, roams freely with
 * WASD, and clicks the "Play" polygon to enter the room's gameplay map.
 *
 * Responsibilities:
 *   - Load lobby assets (tilesheet, player sprite sheet, animations).
 *   - Connect to the Colyseus room on create().
 *   - Render the lobby baselayer + the Play polygon as a clickable
 *     button.
 *   - Show player sprites for everyone in the lobby.
 *   - Stream WASD input to the server each fixed tick.
 *   - Listen for the local player's `currentMapId` to flip to
 *     `state.mapId` -> switch to GameScene.
 *
 * The room connection is shared with GameScene: when this scene hands
 * off to GameScene, it passes the room + client in the scene data so
 * GameScene doesn't open a duplicate connection. When GameScene later
 * detects the local player has been moved back to the lobby, it does
 * the reverse and passes the room back.
 *
 * SOLO-REDIRECT: When the local player is the ONLY one in the lobby
 * while the rest of the group is mid-run, pressing Play would normally
 * be rejected ("run in progress"). Instead the server creates a
 * FRESH GameRoom and tells this client to leave the old room and join
 * the new one (message `playRedirected` -> `swapToRoom`). The scene
 * tears down all lobby sprites/HUDs, then re-binds state on the new
 * room's Callbacks.
 */
import Phaser from "phaser";
import { Client } from "@colyseus/sdk";
import { Callbacks } from "@colyseus/schema";
import { BACKEND_URL, BACKEND_HTTP_URL } from "../backend";
import {
  createMultiplayerDialog,
  type MultiplayerDialogRefs,
} from "../ui/multiplayerDialog";
import {
  LOBBY_MAP_DATA,
  LOBBY_PLAY_POLYGON,
  LOBBY_MULTIPLAYER_POLYGON,
} from "../maps/lobbyMapData";
import {
  moveCircleWithCollision,
  type CircleGrid,
} from "../maps/movement";
import { MovementPredictor, nextInputTick } from "../systems/prediction";
import { createCharacterAnimations } from "../vfx/animations";
import { bindKeyboard } from "../systems/input";
import { defaultJoinOptions, getOrCreateDisplayName } from "../clientIdentity";
import {
  attachPlayerHud,
  updatePlayerHud,
  destroyPlayerHud,
  type PlayerHud,
} from "../systems/nameLabel";
import { createPartyHud, type PartyHudRefs } from "../ui/hud/partyHud";
import { announce } from "../ui/toasts";

/** Message type that matches server/src/rooms/GameRoom.ts (lobby -> play). */
const MSG_PLAY = 22;

/** Player collision radius (MUST match GAME_CONFIG.PLAYER.COLLISION_RADIUS
 *  on the server so client prediction matches server authority). */
const PLAYER_COLLISION_RADIUS = 10;

/** Key of the local player's HUD entry while no room is joined yet. */
const IDLE_HUD_KEY = "__idle__";

/**
 * Maximum frame delta we simulate in one frame (ms). Clamped so a stall
 * (tab in the background, a long GC pause) cannot spiral the catch-up.
 */
const MAX_FRAME_DELTA_MS = 250;
/**
 * Maximum number of simulation ticks per frame. Bounds the catch-up burst.
 */
const MAX_CATCH_UP_TICKS = 5;

export class LobbyScene extends Phaser.Scene {
  client!: Client;
  /** May be null on first create (SceneSelector-style flow). When
   *  GameScene hands off to us we receive the existing room here. */
  room: any = null;
  /** Phaser sprite for the LOCAL player (created once we own the room). */
  currentPlayer: Phaser.GameObjects.Sprite | null = null;
  /** Local player state (synced via Colyseus Callbacks). */
  currentPlayerState: any = null;
  /** Remote players also in the lobby (sessionId -> sprite). */
  playerEntities: { [sessionId: string]: Phaser.GameObjects.Sprite } = {};
  /** Display-name HUD strip per player sprite (sessionId -> PlayerHud). */
  playerHuds: { [sessionId: string]: PlayerHud } = {};
  /** Clickable Play polygon. */
  playButton!: Phaser.GameObjects.Rectangle;
  /** Clickable MULTIPLYER polygon (opens lobby code dialog). */
  multiplayerButton!: Phaser.GameObjects.Rectangle;
  /** Multiplayer lobby code modal (Create / Join / Leave). */
  multiplayerDialog!: MultiplayerDialogRefs;
  /** Top-bar text that surfaces the current code while in a lobby. */
  lobbyCodeText!: Phaser.GameObjects.Text;
  /** Status text shown during room connect / errors. */
  statusText!: Phaser.GameObjects.Text;
  /** FPS counter (debug overlay). */
  debugFPS!: Phaser.GameObjects.Text;
  /** True while the room's players are mid-run on the gameplay map.
   *  Play is disabled in that case — nobody can join a map mid-run. */
  private runInProgress = false;
  /** Party Unit Frame HUD (top-left overlay, >=2 players). */
  private partyHud!: PartyHudRefs;

  private wasdKeys!: ReturnType<typeof bindKeyboard>["wasdKeys"];
  private inputPayload = {
    left: false,
    right: false,
    up: false,
    down: false,
    tick: undefined as number | undefined,
  };
  private elapsedTime = 0;
  private fixedTimeStep = 1000 / 60;
  private currentTick = 0;
  private moveSpeed = 120;
  /**
   * Reconciles the locally predicted position against the authoritative
   * server position. Removes the network-latency component so the client
   * never rubber-bands (the old 32px snap-back).
   */
  private readonly predictor = new MovementPredictor();
  /** Last `currentMapId` we saw for the local player (used to detect
   *  transitions out of the lobby). */
  private lastLocalMapId: string | null = null;

  constructor() {
    super({ key: "lobby", active: true });
  }

  /**
   * Accept an existing room+client from a previous scene (GameScene ->
   * LobbyScene handoff). Called by GameScene right before scene.start().
   * If no data is supplied we connect from scratch in create().
   */
  init(data?: { room?: any; client?: Client }) {
    if (data?.room && data?.client) {
      this.room = data.room;
      this.client = data.client;
    }
  }

  preload() {
    // ============================================================
    // Lobby tilesheet
    // ============================================================
    // The lobby uses its authored 32px frames, rendered as 64px world tiles.
    this.load.spritesheet(
      LOBBY_MAP_DATA.tilesetKey,
      "assets/maps/map1/lobby tilesheet fi.png",
      {
        frameWidth: LOBBY_MAP_DATA.tilesetTileSize,
        frameHeight: LOBBY_MAP_DATA.tilesetTileSize,
      },
    );

    // ============================================================
    // EVERYTHING ELSE - formerly loaded in SceneSelector.preload().
    // We replicate the whole preload here because LobbyScene is now
    // the entry scene. Without these textures the GameScene (and
    // map1/map2 rendering, enemies, skills, HUD, etc.) all fail to
    // draw and the canvas shows the green game background instead.
    // ============================================================

    // ---- Player sprite sheet (shared with GameScene so we look the same) ----
    this.load.spritesheet("player_sheet", "assets/waliking-sheet64.png", {
      frameWidth: 64,
      frameHeight: 64,
    });

    // ---- UI / menu ----
    this.load.image("game_menu", "assets/menu_final.png");
    this.load.image("loading_screen", "assets/loading_up.png");
    this.load.image("hud", "assets/HUDBL2.png");

    // ---- Skill card spritesheet (9 cols x 4 rows, 128x200) ----
    this.load.spritesheet(
      "card_sheet",
      "assets/cards/cardSpritesheet128_200.png",
      { frameWidth: 128, frameHeight: 200 },
    );

    // ---- Enemy spritesheets ----
    this.load.spritesheet("tyranid_sheet", "assets/spriteSheetTRI64.png", {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.spritesheet("orck_sheet", "assets/skills/ocksSlamSheet.png", {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet("tau_sheet", "assets/skills/tauShootSheet.png", {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet(
      "mechanicus_sheet",
      "assets/skills/mechshoot1-sheet.png",
      {
        frameWidth: 256,
        frameHeight: 256,
      },
    );
    this.load.spritesheet(
      "caster_sheet",
      "assets/skills/pulseenemy-sheet.png",
      {
        frameWidth: 256,
        frameHeight: 256,
      },
    );

    // ---- Map1 tiles + obstacles (legacy 64px frames; not used by
    //      renderLayeredMap but kept for any UI that still references
    //      the keys "map1_tiles" / "map1_obstacles".) ----
    this.load.spritesheet(
      "map1_tiles",
      "assets/maps/map1/MapTilesSpriteSheet64.png",
      { frameWidth: 64, frameHeight: 64 },
    );
    this.load.spritesheet(
      "map1_obstacles",
      "assets/maps/map1/MapObsSpriteSheet128.png",
      { frameWidth: 128, frameHeight: 128 },
    );

    // ---- Legacy map2 tiles, now rendered at their original 64px frame size.
    this.load.spritesheet("bigobs_tiles_64", "assets/maps/map1/BIGOBS64sym.png", {
      frameWidth: 64,
      frameHeight: 64,
    });

    // ---- New map1 atlas: Tiled cells are 64px, atlas is 64 columns wide.
    this.load.spritesheet(
      "bl_map1_tiles_64",
      "assets/maps/map1/map_tileset_128.png",
      { frameWidth: 64, frameHeight: 64 },
    );

    // ---- Skill spritesheets ----
    this.load.spritesheet(
      "bolter_sheet",
      "assets/skills/BolterSpriteSheet-0002.png",
      { frameWidth: 64, frameHeight: 64 },
    );
    this.load.spritesheet(
      "claw_sheet",
      "assets/skills/clawSpritesheet-0003.png",
      { frameWidth: 64, frameHeight: 64 },
    );
    this.load.spritesheet("slam_sheet", "assets/skills/slamSpritesheet.png", {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.spritesheet("pulse_sheet", "assets/skills/pulseskillsheet.png", {
      frameWidth: 64,
      frameHeight: 64,
    });

    // ---- HUD overlays ----
    this.load.image("map_info_icon", "assets/40k icon2.png");
    this.load.spritesheet(
      "indicators_sheet",
      "assets/indicators sprite sheet.png",
      { frameWidth: 32, frameHeight: 32 },
    );
    this.load.spritesheet("ui_outline", "assets/outlinev1spritesheet.png", {
      frameWidth: 64,
      frameHeight: 64,
    });
  }

  async create() {
    // Phaser reuses this scene instance after a run. The previous
    // visit's display objects have been destroyed by Phaser, so never
    // let stale references suppress the next lobby sprite.
    this.currentPlayer = null;
    this.currentPlayerState = null;
    this.playerEntities = {};
    this.playerHuds = {};
    this.lastLocalMapId = null;
    this.predictor.reset();

    createCharacterAnimations(this);

    // ---- Render the lobby baselayer exactly like GameScene does ----
    this.renderLobbyMap();
    this.renderDebugHitboxes();

    // ---- Status text (top center) ----
    this.statusText = this.add
      .text(this.cameras.main.centerX, 20, "Connecting...", {
        color: "#ffffff",
        fontSize: "16px",
        fontFamily: "monospace",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(100);

    // ---- FPS overlay (debug) ----
    this.debugFPS = this.add
      .text(10, 10, "FPS: 0", {
        color: "#00ff00",
        fontSize: "14px",
        fontFamily: "monospace",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setScrollFactor(0)
      .setDepth(100);

    // ---- "Click Play to begin" hint + the Play polygon itself ----
    this.buildPlayButton();
    // ---- The MULTIPLYER polygon (opens the lobby code dialog) ----
    this.buildMultiplayerButton();
    // ---- The lobby code dialog (Create / Join / Leave) ----
    this.multiplayerDialog = createMultiplayerDialog(this);
    // ---- Top-bar code text (only visible when in a code lobby) ----
    this.lobbyCodeText = this.add
      .text(this.cameras.main.centerX, 44, "", {
        color: "#ffd54f",
        fontSize: "14px",
        fontFamily: "monospace",
        fontStyle: "bold",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(101)
      .setVisible(false);

    // ---- Input bindings ----
    const bindings = bindKeyboard(this);
    this.wasdKeys = bindings.wasdKeys;

    // ---- Connect to a room ONLY if one was handed in (via scene.start
    //      with init data) from GameScene (death -> lobby swap, or
    //      solo-redirect target). Otherwise we DO NOT auto-join: the
    //      player has to either click MULTIPLYER -> Create/Join a code
    //      lobby, or click PLAY -> spawn a private solo room.
    if (!this.room) {
      try {
        this.client = new Client(BACKEND_URL);
      } catch (e) {
        console.error("LobbyScene failed to construct Colyseus client:", e);
        this.statusText.setText("Connection failed - refresh to retry");
        return;
      }
      // No room yet -> ghost sprite the player so the lobby still feels
      // alive. WASD + collision work locally, and the multiplayer
      // polygon / play polygon route to the room-creation flow.
      this.spawnGhostPlayer();
    } else {
      // Coming from GameScene with an already-open room. Use the
      // existing state to render the local player + remotes.
      this.runInProgress = !!this.room.state?.runInProgress;
    }
    // ---- Initial status text (will be re-rendered by updateLobbyStatus
    //      once the local player is registered) ----
    this.updateLobbyStatus();

    // ---- Production fullscreen (mirrors the old SceneSelector behavior) ----
    if (
      import.meta.env.MODE === "production" &&
      this.scale.fullscreen?.available
    ) {
      if (!this.scale.isFullscreen) this.scale.startFullscreen();
    }

    // The party HUD is created in every case: a player who joins a
    // lobby later (from the "ghost" state) needs it bound to that room,
    // and setForceShow() needs it to exist.
    this.partyHud = createPartyHud(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.partyHud?.destroy();
    });

    if (this.room) {
      this.bindRoomStateListeners();
      // The room and its Player object survive the GameScene -> LobbyScene
      // handoff. Reconcile from current state as well as listening for
      // future onAdd events, which may have already happened before this
      // scene registered its callbacks.
      const localPlayer = this.room.state?.players?.get?.(
        this.room.sessionId,
      );
      if (localPlayer?.currentMapId === "lobby" && !this.currentPlayer) {
        this.createLocalPlayer(localPlayer);
      }
      this.room.state?.players?.forEach?.((player: any, sessionId: string) => {
        if (
          sessionId !== this.room.sessionId &&
          player.currentMapId === "lobby" &&
          !this.playerEntities[sessionId]
        ) {
          this.createRemotePlayer(player, sessionId);
        }
      });
      // The HUD only renders players currently in the lobby (GameScene
      // owns gameplay-map players).
      this.partyHud.bindRoom(this.room, {
        includePlayer: (p: any) => p.currentMapId === "lobby",
      });
    }
    this.bindCameraToLocalPlayer();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      // Scene objects are destroyed by Phaser. Clear references so the
      // next create() can reconstruct sprites from the still-live room.
      this.currentPlayer = null;
      this.currentPlayerState = null;
      this.playerEntities = {};
      this.playerHuds = {};
      this.lastLocalMapId = null;
    });
  }

  // ============================================================
  // LOBBY MAP RENDERING
  // ============================================================

  /**
   * Bake the lobby baselayer into a single canvas texture (same trick
   * GameScene uses for the gameplay maps) and add it as one sprite.
   * Each tile id is converted to its frame in the lobby tilesheet.
   */
  private renderLobbyMap(): void {
    const map = LOBBY_MAP_DATA;
    const {
      tileSize,
      tilesetTileSize,
      tilesetColumns,
      tilesetKey,
      firstgid,
      cols,
      rows,
    } = map;
    const tilesetImg = this.textures
      .get(tilesetKey)
      .getSourceImage() as HTMLImageElement;
    const baseKey = "lobby_baselayer";
    if (this.textures.exists(baseKey)) this.textures.remove(baseKey);
    const canvas = this.textures.createCanvas(
      baseKey,
      cols * tileSize,
      rows * tileSize,
    );
    const ctx = canvas.getContext();
    ctx.imageSmoothingEnabled = false;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tileId = map.baselayer[r][c];
        if (tileId === 0) continue;
        const frameIndex = tileId - firstgid;
        const fc = frameIndex % tilesetColumns;
        const fr = Math.floor(frameIndex / tilesetColumns);
        ctx.drawImage(
          tilesetImg,
          fc * tilesetTileSize,
          fr * tilesetTileSize,
          tilesetTileSize,
          tilesetTileSize,
          c * tileSize,
          r * tileSize,
          tileSize,
          tileSize,
        );
      }
    }
    canvas.refresh();
    this.add.image(0, 0, baseKey).setOrigin(0, 0).setDepth(0);
  }

  /** F3-style red boxes over collision tiles + spawn marker. */
  private renderDebugHitboxes(): void {
    const gfx = this.add.graphics().setDepth(9);
    const { tileSize, cols, rows, collisionGrid, spawnPoint } = LOBBY_MAP_DATA;
    gfx.lineStyle(2, 0xff0000, 0.6);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (collisionGrid[r * cols + c])
          gfx.strokeRect(c * tileSize, r * tileSize, tileSize, tileSize);
      }
    }
    gfx.lineStyle(2, 0x00ffff, 0.9);
    gfx.strokeRect(
      spawnPoint.x - tileSize / 2,
      spawnPoint.y - tileSize / 2,
      tileSize,
      tileSize,
    );
    // Always hidden unless the user toggles hitboxes (F3).
    gfx.setVisible(false);
    this.input.keyboard
      ?.addKey(Phaser.Input.Keyboard.KeyCodes.F3)
      ?.on("down", () => gfx.setVisible(!gfx.visible));
  }

  // ============================================================
  // PLAY POLYGON (CLICKABLE BUTTON)
  // ============================================================

  /**
   * The user explicitly asked: the Play polygon is triggered by
   * CLICKING it (not by walking onto it). The lobby tilesheet ALREADY
   * renders the Play button visually as part of the baselayer, so we
   * just need an INVISIBLE click target on top of the same area.
   *
   * We compute the AABB from the polygon's vertices (Tiled exports
   * polygons with width=0/height=0; the real shape is in the vertex
   * list, which we now preserve in `LOBBY_PLAY_POLYGON.bbox`).
   */
  private buildPlayButton(): void {
    const poly = LOBBY_PLAY_POLYGON;
    // Use the cached AABB computed in lobbyMapData.ts from the
    // polygon's vertices. Falls back to a last-resort hard-coded box
    // if the JSON has no Play polygon at all (shouldn't happen).
    const bbox = poly?.bbox ?? { x: 1220, y: 1796, width: 490, height: 150 };
    const cx = bbox.x + bbox.width / 2;
    const cy = bbox.y + bbox.height / 2;

    // Transparent clickable hit area on top of the Play polygon that's
    // already drawn in the tilesheet. No fill, no stroke - just an
    // input rectangle so clicks land on the same region the user sees.
    this.playButton = this.add
      .rectangle(cx, cy, bbox.width, bbox.height, 0x000000, 0)
      .setStrokeStyle(0)
      .setDepth(5)
      .setInteractive({ useHandCursor: true });
    this.playButton.on("pointerdown", () => this.requestPlay());
  }

  private requestPlay(): void {
    if (!this.room) {
      // No room yet -> Play means "start a private solo run".
      this.statusText.setText("Starting solo run...");
      this.requestSoloPlay();
      return;
    }
    // Always forward the press to the server - it's the only place
    // with the authority to decide what happens. The server handles
    // three cases:
    //   * lobby has 2+ players + runInProgress == false
    //       -> startRun() takes everyone to map1 together.
    //   * lobby has 2+ players + runInProgress == true
    //       -> playRejected("run_in_progress") - we wait.
    //   * lobby has 1 player (dead or fresh) + runInProgress == true
    //       -> playRedirected(...) - server spawns a fresh solo room.
    //   * lobby has 1 player + runInProgress == false
    //       -> startRun() takes us to a fresh map1 in this room.
    // We deliberately do NOT gate the button client-side on
    // runInProgress - that was swallowing the dead-loner solo press.
    this.room.send(MSG_PLAY, {});
  }

  /**
   * Build the invisible clickable hit-area on top of the "MULTIPLYER"
   * polygon in the lobby. Click -> open the lobby code dialog.
   */
  private buildMultiplayerButton(): void {
    const poly = LOBBY_MULTIPLAYER_POLYGON;
    if (!poly) {
      console.warn(
        "[LOBBY] No MULTIPLYER polygon found in lobby map - dialog trigger unavailable",
      );
      return;
    }
    const bbox = poly.bbox;
    const cx = bbox.x + bbox.width / 2;
    const cy = bbox.y + bbox.height / 2;
    this.multiplayerButton = this.add
      .rectangle(cx, cy, bbox.width, bbox.height, 0x000000, 0)
      .setStrokeStyle(0)
      .setDepth(5)
      .setInteractive({ useHandCursor: true });
    this.multiplayerButton.on("pointerdown", () =>
      this.openMultiplayerDialog(),
    );
  }

  /**
   * Open the multiplayer dialog with the right context (whether the
   * player is currently in a code lobby or sitting in the no-room
   * ghost state). Called from the MULTIPLYER polygon click.
   */
  private openMultiplayerDialog(): void {
    const inCodeLobby = this.hasCodeLobbyRoom();
    const currentCode = inCodeLobby
      ? (this.room?.state?.lobbyCode as string | undefined) || ""
      : undefined;
    this.multiplayerDialog.show({
      inCodeLobby,
      currentCode,
      // Create: the caller fetches the lobby, then hands the code +
      // roomId back to the dialog, which closes itself and fires
      // onCreateConfirmed -> us -> `confirmCreateLobbyAndJoin`. The
      // creator ends up INSIDE the lobby they just made - there is no
      // separate "ENTER LOBBY" step.
      onCreate: (onCreated, showError) =>
        this.requestCreateLobby(onCreated, showError),
      onCreateConfirmed: (code, roomId) =>
        this.confirmCreateLobbyAndJoin(code, roomId),
      onJoin: (code, showError) => this.requestJoinLobby(code, showError),
      onLeave: () => this.requestLeaveLobby(),
      onSoloPlay: () => this.requestSoloPlay(),
    });
  }

  /**
   * True when we are currently inside a room that has a joinable
   * lobby code (state.lobbyCode is non-empty). Returns false in the
   * no-room state AND in private solo rooms.
   */
  private hasCodeLobbyRoom(): boolean {
    if (!this.room) return false;
    const code = this.room.state?.lobbyCode;
    return typeof code === "string" && code.length > 0;
  }

  /**
   * POST /api/lobby/create -> { code, roomId } -> joinById(roomId).
   * On success the dialog copies the code, closes itself and fires
   * onCreateConfirmed -> us -> `confirmCreateLobbyAndJoin`, which puts
   * the creator straight into the new lobby.
   * On failure flips back to main + surfaces the error in the hint.
   */
  /**
   * Create a fresh code-lobby GameRoom on the server. The lobby now
   * exists, so the creator goes straight in: the dialog copies the
   * 6-char code to the clipboard, closes itself and calls
   * onCreateConfirmed -> us -> `confirmCreateLobbyAndJoin`, which does
   * the `swapToRoom` (and re-binds state). No "ENTER LOBBY" click is
   * involved - creating a lobby IS joining it.
   */
  private async requestCreateLobby(
    onCreated: (code: string, roomId: string) => void,
    showError: (msg: string) => void,
  ): Promise<void> {
    try {
      const res = await fetch(BACKEND_HTTP_URL + "/api/lobby/create", {
        method: "POST",
      });
      if (!res.ok) {
        const text = await safeReadText(res);
        showError(
          (text || "Server returned " + res.status).slice(0, 200) ||
            "Failed to create lobby",
        );
        return;
      }
      const data = (await res.json()) as { code?: string; roomId?: string };
      if (!data.code || !data.roomId) {
        showError("Server response missing code/roomId");
        return;
      }
      // Hand the code + roomId to the dialog: it copies the code,
      // closes and asks us to join the room.
      onCreated(data.code, data.roomId);
    } catch (e: any) {
      console.error("[LOBBY] requestCreateLobby failed:", e);
      showError("Network error: " + (e?.message || String(e)));
    }
  }

  /**
   * Join the lobby that was just created. The dialog has already
   * closed itself and copied the code, so we go straight in: the
   * creator lands in the lobby with the code shown in the top bar.
   */
  private async confirmCreateLobbyAndJoin(
    code: string,
    roomId: string,
  ): Promise<void> {
    this.statusText.setText("Entering code lobby " + code + "...");
    try {
      await this.swapToRoom(roomId);
      this.partyHud?.setForceShow?.(true);
      this.updateLobbyStatus();
      announce(
        this,
        "LOBBY " + code + " CREATED - CODE COPIED TO CLIPBOARD",
        "#66bb6a",
        100,
      );
    } catch (e: any) {
      console.error("[LOBBY] confirmCreateLobbyAndJoin failed:", e);
      this.statusText.setText(
        "Failed to enter lobby: " + (e?.message || String(e)),
      );
    }
  }

  /**
   * GET /api/lobby/join?code=X -> { roomId } -> joinById(roomId).
   * On 404 / 409 surfaces the server message inline in the dialog.
   */
  private async requestJoinLobby(
    code: string,
    showError: (msg: string) => void,
  ): Promise<void> {
    try {
      const res = await fetch(
        BACKEND_HTTP_URL + "/api/lobby/join?code=" + encodeURIComponent(code),
      );
      if (!res.ok) {
        const text = await safeReadText(res);
        showError(
          extractApiErrorMessage(text, "Server returned " + res.status),
        );
        return;
      }
      const data = (await res.json()) as { roomId?: string; code?: string };
      if (!data.roomId) {
        showError("Server response missing roomId");
        return;
      }
      await this.swapToRoom(data.roomId);
      // The join worked - dismiss the dialog. Its overlay covers the
      // whole screen and would otherwise swallow every click.
      this.multiplayerDialog.hide();
      this.partyHud?.setForceShow?.(true);
      this.updateLobbyStatus();
      announce(this, "JOINED LOBBY " + code, "#4fc3f7", 100);
    } catch (e: any) {
      console.error("[LOBBY] requestJoinLobby failed:", e);
      showError("Network error: " + (e?.message || String(e)));
    }
  }

  /**
   * Leave the current room. If the player was the leader the server's
   * onLeave will tear the room down and disconnect everyone; the
   * resulting leave event gets caught by Colyseus and `this.room`
   * becomes a dead reference. We tear our local lobby state down too
   * and spawn a fresh ghost so the player can Create/Join a new one.
   */
  private async requestLeaveLobby(): Promise<void> {
    if (!this.room) return;
    const oldRoom = this.room;
    this.statusText.setText("Leaving lobby...");
    this.teardownLobbyState();
    try {
      await oldRoom.leave(true);
    } catch (e) {
      console.warn("[LOBBY] leave() during leave-lobby failed:", e);
    }
    this.room = null;
    this.partyHud?.setForceShow?.(false);
    this.spawnGhostPlayer();
    this.statusText.setText(
      "Left lobby - click MULTIPLYER or PLAY to start again",
    );
  }

  /**
   * Create a fresh private solo GameRoom (no lobbyCode -> not joinable
   * by anyone else) and join it. Server sets isSoloRun=true so the
   * first player to join is auto-teleported to map1 with no extra
   * Play click. Used by both the dialog's PLAY SOLO button and the
   * no-room Play press.
   */
  private async requestSoloPlay(): Promise<void> {
    try {
      const res = await fetch(BACKEND_HTTP_URL + "/api/lobby/solo", {
        method: "POST",
      });
      if (!res.ok) {
        const text = await safeReadText(res);
        this.statusText.setText(
          "Solo create failed: " + (text || "HTTP " + res.status),
        );
        return;
      }
      const data = (await res.json()) as { roomId?: string };
      if (!data.roomId) {
        this.statusText.setText("Solo create response missing roomId");
        return;
      }
      await this.swapToRoom(data.roomId);
    } catch (e: any) {
      console.error("[LOBBY] requestSoloPlay failed:", e);
      this.statusText.setText(
        "Solo create network error: " + (e?.message || String(e)),
      );
    }
  }

  /**
   * Spawn a "ghost" local player sprite when the scene is up but no
   * Colyseus room is connected yet. The ghost can be driven around
   * with WASD so the lobby still feels alive; the multiplayer /
   * play polygons route to room-creation flows that will dispose the
   * ghost and create the real server-backed sprite via
   * `createLocalPlayer`.
   */
  private spawnGhostPlayer(): void {
    if (this.currentPlayer) return;
    const sprite = this.add
      .sprite(
        LOBBY_MAP_DATA.spawnPoint.x,
        LOBBY_MAP_DATA.spawnPoint.y,
        "player_sheet",
        0,
      )
      .setDepth(4);
    // A Phaser GameObject's DataManager is null until the first
    // setData/getData call. The ghost sprite is created WITHOUT one, so
    // any `sprite.data.get(...)` on it throws a TypeError on the very
    // first frame - which kills the render loop (no input, no update,
    // frozen screen). Seed the same keys the server-backed sprite gets.
    sprite.setData("serverX", LOBBY_MAP_DATA.spawnPoint.x);
    sprite.setData("serverY", LOBBY_MAP_DATA.spawnPoint.y);
    sprite.setData("lastDirection", "left");
    this.currentPlayer = sprite;
    this.cameras.main.startFollow(sprite);
    this.cameras.main.setBounds(
      0,
      0,
      LOBBY_MAP_DATA.widthPx,
      LOBBY_MAP_DATA.heightPx,
    );
    // Floating name. In the idle lobby the player has no room yet, so
    // there is no server-assigned name to read - we show the random
    // handle the client picked (the same one it sends when it joins).
    this.playerHuds[IDLE_HUD_KEY] = attachPlayerHud(
      this,
      sprite,
      getOrCreateDisplayName(),
      { showHpBar: false },
    );
    this.statusText.setText(
      "In lobby - click MULTIPLYER to create / join a lobby, or PLAY to go solo",
    );
  }

  // ============================================================
  // ROOM STATE BINDINGS
  // ============================================================

  /**
   * Wires Colyseus Callbacks to scene state. Safe to call AGAIN after
   * a solo-redirect (the new room gets a fresh Callbacks instance via
   * `Callbacks.get(this.room)`, so listeners from the old room become
   * inert once we leave it).
   */
  private bindRoomStateListeners(): void {
    const cb = Callbacks.get(this.room as any) as any;

    // ---- Run-in-progress watch ----
    // The button itself is never client-gated (the server is the only
    // authority) but the STATUS TEXT changes depending on whether we
    // could solo-start now vs have to wait for the group.
    cb.listen("runInProgress", (v: boolean) => {
      this.runInProgress = !!v;
      this.updateLobbyStatus();
    });

    // ---- Lobby code watch ----
    // The code arrives with the room's state patch, which can land
    // AFTER we joined (the creator auto-joins a room that was minted
    // over HTTP). Re-render the status/top bar so "LOBBY CODE: XXXXXX"
    // shows up as soon as the state does.
    cb.listen("lobbyCode", () => {
      this.updateLobbyStatus();
    });

    // Server rejected our Play press (a run is already active, and
    // this player is NOT alone in the lobby - so we wait our turn).
    (this.room as any).onMessage("playRejected", (_msg: any) => {
      this.runInProgress = true;
      this.updateLobbyStatus();
    });

    // ---- Solo redirect ----
    // We pressed Play while the dead-only-in-lobby scenario was
    // active: the server created a fresh GameRoom and is telling us
    // to swap to it. We tear down all lobby-state sprites/HUDs,
    // leave the old room, join the new one, and rebind state. Our
    // sticky `clientPlayerId` keeps our display name across the swap.
    (this.room as any).onMessage("playRedirected", (msg: any) => {
      const newRoomId = msg?.roomId;
      if (!newRoomId) {
        console.warn("[LOBBY] playRedirected without roomId:", msg);
        return;
      }
      this.statusText.setText("Starting solo run...");
      this.swapToRoom(newRoomId).catch((e) => {
        console.error("[LOBBY] Solo swap failed:", e);
        this.statusText.setText("Solo run failed - press PLAY to retry");
      });
    });

    cb.onAdd("players", (player: any, sessionId: string) => {
      // Only render players that are CURRENTLY in the lobby. A player
      // who is mid-transition (their currentMapId changed in the same
      // patch) is added with their current value - we filter again in
      // onChange below.
      if (player.currentMapId !== "lobby") return;
      if (sessionId === this.room.sessionId) {
        this.createLocalPlayer(player);
      } else {
        this.createRemotePlayer(player, sessionId);
      }
      // Lobby count just changed - re-render the status line so the
      // "alone → can solo" hint is up to date.
      this.updateLobbyStatus();
      // Watch for currentMapId changes (lobby <-> gameplay swap).
      cb.onChange(player, () => {
        this.handlePlayerMapChange(sessionId, player);
      });
    });

    cb.onRemove("players", (_p: any, sessionId: string) => {
      if (sessionId === this.room.sessionId) {
        // We were kicked/disconnected; nothing to clean up.
        return;
      }
      const entity = this.playerEntities[sessionId];
      if (entity) {
        entity.destroy();
        delete this.playerEntities[sessionId];
      }
      const hud = this.playerHuds[sessionId];
      if (hud) {
        destroyPlayerHud(hud);
        delete this.playerHuds[sessionId];
      }
      // Lobby count may have changed - re-render status.
      this.updateLobbyStatus();
    });
  }

  // ============================================================
  // SOLO-REDIRECT SWAP
  // ============================================================

  /**
   * Leave the current (lobby) room and join the freshly-created solo
   * GameRoom the server told us about. Destroys every sprite/HUD that
   * belonged to the old room's lobby, then re-runs
   * `bindRoomStateListeners()` against the new room so the new room's
   * `onAdd("players")` fires and re-creates the local player sprite
   * (now in the new room's roster).
   */
  private async swapToRoom(roomId: string): Promise<void> {
    const oldRoom = this.room;
    console.log(`[LOBBY] Swapping to solo room ${roomId}`);

    // 1) Tear down all lobby-side visuals + bookkeeping BEFORE we leave
    // the old room, so the dying connection can't fire an onRemove that
    // touches half-cleared state.
    this.teardownLobbyState();

    // 2) Leave the old room. wrap:true means if the connection is
    // already dead we don't throw a confusing error.
    // The SDK only resolves leave() once the socket actually closes, so
    // an already-dead connection would hang the join forever.
    await leaveRoomSafely(oldRoom);

    // 3) Join the new room with our sticky clientPlayerId so the
    // server re-binds us to our existing display name in the new
    // room's fresh name cache.
    try {
      this.room = await this.client.joinById(roomId, defaultJoinOptions());
    } catch (e) {
      console.error("[LOBBY] joinById failed:", e);
      this.statusText.setText("Failed to join solo run - press PLAY to retry");
      throw e;
    }

    this.statusText.setText(
      `Connected to room (${this.room.sessionId.slice(0, 6)})`,
    );

    // 4) Re-bind state on the NEW room. Its onAdd("players") will fire
    // for our Player object (the only one in the solo room) and
    // createLocalPlayer is called for it.
    this.bindRoomStateListeners();

    // Re-bind the party HUD against the new (solo) room.
    this.partyHud?.bindRoom(this.room, {
      includePlayer: (p: any) => p.currentMapId === "lobby",
    });
    // 5) RACE-SAFE local-player setup: by the time we get here, the
    // solo room's onJoin already added our Player to state. If the
    //    cb.onAdd fired BEFORE we called bindRoomStateListeners, our
    //    createLocalPlayer never ran - meaning no onChange handler
    //    is registered, and the server-side soloRun auto-startRun
    //    (player.currentMapId -> "map1") would never trigger our
    //    scene.start("game"). Sweep the state once to ensure we have
    //    a local sprite + onChange ready for the upcoming patch.
    //
    // Guard every step: for a JOINER the WebSocket state patch
    // carrying the populated `players` map can land on a later
    // tick than `joinById` resolving, so `state` or `state.players`
    // may briefly be undefined here. The cb.onAdd listener we just
    // registered is the primary path and will fire on the next
    // patch - we just skip the manual sweep when the schema hasn't
    // arrived yet.
    const players = this.room.state?.players;
    const localPlayer =
      players && typeof players.get === "function"
        ? players.get(this.room.sessionId)
        : undefined;
    if (localPlayer && !this.currentPlayer) {
      console.log(
        "[LOBBY] cb.onAdd missed the local player - syncing manually",
      );
      this.createLocalPlayer(localPlayer);
    }
  }

  /**
   * Render the status line at the top of the screen using the rules
   * below. Read on every lobby-affecting state change (room connect,
   * runInProgress flip, player add/remove, map transition, server
   * rejection). The contract is:
   *
   *   * No room / no local player           -> "In lobby - click PLAY"
   *   * 1+ other players in the lobby + run in progress
   *                                          -> "Run in progress - wait
   *                                             for the group"
   *   * You are ALONE in lobby + run in progress
   *                                          -> "Press PLAY to start a
   *                                             solo run"  (key UX fix)
   *   * No run in progress                   -> "In lobby - click PLAY"
   */
  private updateLobbyStatus(): void {
    if (!this.statusText) return;
    // ---- NO-ROOM (ghost) state ----
    if (!this.room || !this.currentPlayerState) {
      // Code text is hidden; status text already says "click MULTIPLYER
      // or PLAY" via spawnGhostPlayer / requestLeaveLobby.
      this.lobbyCodeText?.setVisible(false);
      this.statusText.setText(
        "In lobby - click MULTIPLYER to create/join a code lobby, or PLAY to go solo",
      );
      return;
    }
    // ---- IN-ROOM state ----
    const lobbyCode: string = this.room.state?.lobbyCode ?? "";
    // Count how many players are currently in the lobby (incl. us).
    let lobbyCount = 0;
    try {
      const players = this.room.state?.players;
      if (players?.forEach) {
        players.forEach((p: any) => {
          if (p && p.currentMapId === "lobby") lobbyCount++;
        });
      }
    } catch {
      // state may not be ready yet - fall through to default text
    }
    const aloneInLobby = lobbyCount <= 1;
    // Code top-bar text: visible only when in a code lobby, shows the
    // code so anyone in the room can re-share it. Hidden in solo rooms
    // (no code) and in the no-room state.
    if (lobbyCode) {
      this.lobbyCodeText.setText("LOBBY CODE: " + lobbyCode);
      this.lobbyCodeText.setVisible(true);
    } else {
      this.lobbyCodeText.setVisible(false);
    }
    if (this.runInProgress) {
      this.statusText.setText(
        aloneInLobby
          ? `Press PLAY to start your solo run (${this.room.sessionId.slice(0, 6)})`
          : "Run in progress - wait for the group to finish",
      );
    } else {
      this.statusText.setText(
        lobbyCode
          ? `In code lobby ${lobbyCode} - click PLAY to start (${this.room.sessionId.slice(0, 6)})`
          : `In lobby - click PLAY to begin (${this.room.sessionId.slice(0, 6)})`,
      );
    }
  }

  /**
   * Destroy every lobby-side sprite + HUD and clear the bookkeeping
   * maps. Called BEFORE we leave the current room so the dying
   * connection's onRemove can't touch cleared state.
   */
  private teardownLobbyState(): void {
    if (this.currentPlayer) {
      this.cameras.main.stopFollow();
      this.currentPlayer.destroy();
      this.currentPlayer = null;
    }
    this.currentPlayerState = null;
    this.lastLocalMapId = null;
    this.runInProgress = false;
    for (const id in this.playerEntities) {
      const s = this.playerEntities[id];
      if (s) s.destroy();
      delete this.playerEntities[id];
    }
    for (const id in this.playerHuds) {
      const hud = this.playerHuds[id];
      if (hud) destroyPlayerHud(hud);
      delete this.playerHuds[id];
    }
  }

  // ============================================================
  // PLAYER + HUD CREATION
  // ============================================================

  /**
   * Create the LOCAL player sprite and attach the camera.
   */
  private createLocalPlayer(player: any): void {
    // Idempotency guard: cb.onAdd can fire twice for the same player
    // (once via triggerAll for existing items, once if the manual
    // sync in swapToRoom races with the listener), and we don't want
    // a duplicate sprite floating around with no controller.
    if (this.currentPlayer?.active) {
      const existing = this.currentPlayer;
      existing.setData("serverX", player.x);
      existing.setData("serverY", player.y);
      this.currentPlayerState = player;
      return;
    }
    this.currentPlayer = null;
    const sprite = this.add
      .sprite(player.x, player.y, "player_sheet", 0)
      .setDepth(4);
    sprite.setData("serverX", player.x);
    sprite.setData("serverY", player.y);
    this.currentPlayer = sprite;
    this.currentPlayerState = player;
    this.lastLocalMapId = player.currentMapId;
    this.cameras.main.startFollow(sprite);
    this.cameras.main.setBounds(
      0,
      0,
      LOBBY_MAP_DATA.widthPx,
      LOBBY_MAP_DATA.heightPx,
    );
    // Name HUD above the local sprite (no HP bar in the lobby).
    if (this.playerHuds[this.room.sessionId]) {
      destroyPlayerHud(this.playerHuds[this.room.sessionId]);
    }
    this.playerHuds[this.room.sessionId] = attachPlayerHud(
      this,
      sprite,
      player.displayName ?? "",
      { showHpBar: this.hasCodeLobbyRoom() },
    );

    const cb = Callbacks.get(this.room as any) as any;
    cb.onChange(player, () => {
      this.currentPlayerState = player;
      // Reconcile the local prediction against the authoritative server
      // position. The server echoes back the tick of the last input it
      // consumed (`player.tick`), so comparing against OUR prediction for
      // that same tick removes the network-latency component - which is
      // what used to cause the 32px rubber band at higher speeds.
      const reconciled = this.predictor.reconcile(
        player.x,
        player.y,
        player.tick ?? -1,
        sprite.x,
        sprite.y,
      );
      sprite.x = reconciled.x;
      sprite.y = reconciled.y;
      sprite.setData("serverX", player.x);
      sprite.setData("serverY", player.y);
      // Refresh the local HUD text in case the name was reassigned.
      const hud = this.playerHuds[this.room.sessionId];
      if (hud)
        updatePlayerHud(
          hud,
          sprite,
          player.displayName ?? "",
          0,
          1,
          0,
          0,
          false,
        );
      this.handlePlayerMapChange(this.room.sessionId, player);
    });
  }

  private createRemotePlayer(player: any, sessionId: string): void {
    // Idempotency guard: prevent a phantom duplicate remote sprite
    // if cb.onAdd fires twice for the same player.
    if (this.playerEntities[sessionId]) {
      const existing = this.playerEntities[sessionId];
      existing.setData("serverX", player.x);
      existing.setData("serverY", player.y);
      return;
    }
    const sprite = this.add
      .sprite(player.x, player.y, "player_sheet", 0)
      .setDepth(4);
    sprite.setData("serverX", player.x);
    sprite.setData("serverY", player.y);
    this.playerEntities[sessionId] = sprite;
    // Name HUD above the remote sprite (no HP bar in the lobby).
    if (this.playerHuds[sessionId]) {
      destroyPlayerHud(this.playerHuds[sessionId]);
    }
    this.playerHuds[sessionId] = attachPlayerHud(
      this,
      sprite,
      player.displayName ?? "",
      { showHpBar: this.hasCodeLobbyRoom() },
    );
    const cb = Callbacks.get(this.room as any) as any;
    cb.onChange(player, () => {
      // CRITICAL: keep the sprite's lerp target in sync with the
      // server-side Player position. Without this the remote sprite
      // stays at its initial position forever (the smoothing in
      // fixedTick lerps toward (serverX, serverY), which would be
      // stuck at the join coordinates).
      sprite.setData("serverX", player.x);
      sprite.setData("serverY", player.y);
      // Hard snap on large desync so the remote doesn't drift if
      // a packet is dropped or the lerp falls behind.
      const dx = Math.abs(sprite.x - player.x);
      const dy = Math.abs(sprite.y - player.y);
      if (dx > 64 || dy > 64) {
        sprite.x = player.x;
        sprite.y = player.y;
      }
      // Refresh the HUD text in case the display name was reassigned.
      const hud = this.playerHuds[sessionId];
      if (hud)
        updatePlayerHud(
          hud,
          sprite,
          player.displayName ?? "",
          0,
          1,
          0,
          0,
          false,
        );
    });
  }

  /**
   * Whenever a player's currentMapId changes:
   *   - If they're the local player and they're leaving the lobby,
   *     hand off the room + client to GameScene and switch scenes.
   *   - If they're a remote player entering/leaving the lobby, create
   *     or destroy their sprite.
   */
  private handlePlayerMapChange(sessionId: string, player: any): void {
    const mapId = player.currentMapId;
    const isLocal = sessionId === this.room.sessionId;

    // ---- LOCAL PLAYER BRANCH ----
    // Only the local player's currentMapId drives scene transitions.
    // Critically, we MUST NOT touch `lastLocalMapId` for remote player
    // changes - a remote player leaving the lobby would otherwise
    // poison the local transition gate ("lastLocalMapId === lobby"
    // would no longer match when our own player's patch arrives a
    // moment later, and the local client would stay stuck in the
    // lobby while the rest of the group runs on the map).
    if (isLocal) {
      if (mapId !== "lobby" && this.lastLocalMapId === "lobby") {
        // Leaving the lobby -> handoff the room + client so GameScene
        // doesn't reconnect, then start it.
        this.lastLocalMapId = mapId;
        this.scene.start("game", { room: this.room, client: this.client });
        return;
      }
      this.lastLocalMapId = mapId;
      // Local may have just died (map1 -> lobby): lobby count changed.
      this.updateLobbyStatus();
      return;
    }

    // ---- REMOTE PLAYER BRANCH ----
    // Remote player leaving the lobby -> remove their sprite + HUD.
    if (mapId !== "lobby" && this.playerEntities[sessionId]) {
      const sprite = this.playerEntities[sessionId];
      sprite.destroy();
      delete this.playerEntities[sessionId];
      const hud = this.playerHuds[sessionId];
      if (hud) {
        destroyPlayerHud(hud);
        delete this.playerHuds[sessionId];
      }
      this.updateLobbyStatus();
      return;
    }
    // Remote player entering the lobby (mid-game group dropping in,
    // or a freshly-connected second tab) -> spawn their sprite + HUD.
    if (mapId === "lobby" && !this.playerEntities[sessionId]) {
      this.createRemotePlayer(player, sessionId);
      this.updateLobbyStatus();
      return;
    }
  }

  private bindCameraToLocalPlayer(): void {
    // Camera follow is set in createLocalPlayer - this method is a
    // placeholder so future tweaks (camera lerp, zoom) have a hook.
  }

  // ============================================================
  // ANIMATION + INPUT + FIXED TICK
  // ============================================================

  private updatePlayerAnimation(sprite: Phaser.GameObjects.Sprite): void {
    let moving = false;
    // getData/setData auto-create the DataManager when it is missing, so
    // this can never throw on a sprite that never had setData() called.
    let direction: "left" | "right" =
      (sprite.getData("lastDirection") as "left" | "right") || "left";
    if (this.inputPayload.left) {
      direction = "left";
      moving = true;
    }
    if (this.inputPayload.right) {
      direction = "right";
      moving = true;
    }
    if (this.inputPayload.up || this.inputPayload.down) moving = true;
    sprite.setData("lastDirection", direction);
    const targetKey = moving
      ? direction === "right"
        ? "player_walk_right"
        : "player_walk_left"
      : "player_idle";
    if (
      !sprite.anims.currentAnim ||
      sprite.anims.currentAnim.key !== targetKey
    ) {
      sprite.anims.play(targetKey);
    }
    // The walk animations have a facing per row; only the IDLE anim is
    // flipped to face the last direction. Reset the flip whenever we
    // play a walk anim — otherwise the flip set during a previous idle
    // leaks into the walk animation and the player appears to walk in
    // the OPPOSITE direction.
    if (moving) sprite.setFlipX(false);
    else sprite.setFlipX(direction === "right");
  }

  /**
   * The lobby's collision grid in the shape the shared movement module
   * expects. Kept in one place so the client and the server always
   * collide against the SAME data with the SAME code.
   */
  private lobbyCollisionWorld(): CircleGrid {
    return {
      grid: LOBBY_MAP_DATA.collisionGrid,
      cols: LOBBY_MAP_DATA.cols,
      rows: LOBBY_MAP_DATA.rows,
      tileSize: LOBBY_MAP_DATA.tileSize,
    };
  }

  private fixedTick(): void {
    this.currentTick++;
    this.debugFPS.setText("FPS: " + Math.round(this.game.loop.actualFps));
    if (!this.currentPlayer) return;
    this.inputPayload.left = this.wasdKeys.left.isDown;
    this.inputPayload.right = this.wasdKeys.right.isDown;
    this.inputPayload.up = this.wasdKeys.up.isDown;
    this.inputPayload.down = this.wasdKeys.down.isDown;
    this.inputPayload.tick = this.currentTick;
    // Only stream the input to a server once a room is connected. In the
    // "ghost" state (no lobby joined yet) the sprite still walks around
    // the lobby, just locally.
    if (this.room) {
      this.room.send(0, this.inputPayload);
    }
    this.updatePlayerAnimation(this.currentPlayer);

    // ---- Local prediction (mirrors server's PlayerSystem.update) ----
    const dt = this.fixedTimeStep / 1000;
    let dirX = 0,
      dirY = 0;
    if (this.inputPayload.left) dirX -= 1;
    if (this.inputPayload.right) dirX += 1;
    if (this.inputPayload.up) dirY -= 1;
    if (this.inputPayload.down) dirY += 1;
    const length = Math.sqrt(dirX * dirX + dirY * dirY);
    if (length > 0) {
      dirX /= length;
      dirY /= length;
    }
    // Use the server-synced effective speed so local prediction matches
    // the server (the old code used a hardcoded 120, which diverged
    // whenever the server applied a speed buff/debuff).
    const speed =
      this.currentPlayerState?.moveSpeed > 0
        ? this.currentPlayerState.moveSpeed
        : this.moveSpeed;
    // Shared swept collision (identical maths to the server): sub-stepped
    // so a fast player can never tunnel through a wall, and axis-separated
    // so the player slides along walls instead of sticking to them.
    const moved = moveCircleWithCollision(
      this.currentPlayer.x,
      this.currentPlayer.y,
      dirX * speed * dt,
      dirY * speed * dt,
      PLAYER_COLLISION_RADIUS,
      this.lobbyCollisionWorld(),
    );
    this.currentPlayer.x = Phaser.Math.Clamp(
      moved.x,
      0,
      LOBBY_MAP_DATA.widthPx,
    );
    this.currentPlayer.y = Phaser.Math.Clamp(
      moved.y,
      0,
      LOBBY_MAP_DATA.heightPx,
    );

    // Record the predicted position for this input tick so the server's
    // acknowledgement can be matched against OUR prediction (latency
    // removed) instead of the raw position.
    this.predictor.record(
      this.currentTick,
      this.currentPlayer.x,
      this.currentPlayer.y,
    );

    // ---- Remotes: smooth toward server-synced position ----
    for (const id in this.playerEntities) {
      const sprite = this.playerEntities[id];
      if (!sprite?.active) continue;
      const sx = sprite.getData("serverX") as number;
      const sy = sprite.getData("serverY") as number;
      sprite.x += (sx - sprite.x) * 0.4;
      sprite.y += (sy - sprite.y) * 0.4;
      const hud = this.playerHuds[id];
      if (hud) updatePlayerHud(hud, sprite, hud.lastName, 0, 1, 0, 0, false);
    }
    // Local HUD tracks the local sprite (we move it directly above).
    // Before joining a room the local sprite has no session id, so its
    // HUD lives under the "__idle__" key instead.
    const localHudKey = this.room ? this.room.sessionId : IDLE_HUD_KEY;
    if (this.currentPlayer && this.playerHuds[localHudKey]) {
      const localHud = this.playerHuds[localHudKey];
      updatePlayerHud(
        localHud,
        this.currentPlayer,
        localHud.lastName,
        0,
        1,
        0,
        0,
        false,
      );
    }
  }

  update(_t: number, delta: number): void {
    // Industry standard catch-up handling: clamp the frame delta (so a
    // stall cannot spiral) but NEVER discard the accumulated time - the
    // old `this.elapsedTime = 0` permanently threw away simulated time,
    // which made the client send fewer inputs/sec than the server
    // expected and was a permanent source of desync / rubber banding.
    this.elapsedTime += Math.min(delta, MAX_FRAME_DELTA_MS);
    let catchUpTicks = 0;
    while (
      this.elapsedTime >= this.fixedTimeStep &&
      catchUpTicks < MAX_CATCH_UP_TICKS
    ) {
      this.elapsedTime -= this.fixedTimeStep;
      this.fixedTick();
      catchUpTicks++;
    }
    if (this.elapsedTime > this.fixedTimeStep) {
      this.elapsedTime = this.fixedTimeStep;
    }
  }
}

/**
 * Best-effort text extractor for fetch responses. Some endpoints may
 * return a non-JSON body on error (HTML proxy page, plain "Not Found"
 * etc) which would crash res.json() in the caller. This helper returns
 * the body as a trimmed string, or an empty string if reading fails.
 */
async function safeReadText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 500);
  } catch {
    return "";
  }
}

/**
 * Leave a room without hanging the caller.
 *
 * The SDK resolves room.leave() only once the websocket actually
 * closes. If the socket is already dead (server dropped us, network
 * blip) that promise never settles and the caller freezes forever -
 * which is what used to hang the "join lobby" flow. We cap the wait
 * and then force the connection closed so the flow can continue.
 */
async function leaveRoomSafely(room: any): Promise<void> {
  if (!room) return;
  try {
    await Promise.race([
      room.leave(true),
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch (e) {
    console.warn("[LOBBY] Old room leave failed (likely already closed):", e);
  }
  try {
    room.connection?.close();
  } catch {
    /* ignore */
  }
}

/**
 * Turn an API error body into a short human-readable message.
 * The lobby endpoints answer with { error, message } JSON; showing the
 * raw JSON (or an HTML error page) in the dialog is unreadable.
 */
function extractApiErrorMessage(body: string, fallback: string): string {
  const raw = (body || "").trim();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.message === "string" && parsed.message) {
      return parsed.message.slice(0, 200);
    }
  } catch {
    /* not JSON - fall back to the raw text below */
  }
  return raw.slice(0, 200);
}
