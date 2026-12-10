/**
 * Indoor rooms for enterable town buildings.
 * Every building with an owner has a north door to a bedroom (data/interiors.ts
 * `back`); `room: "back"` renders it. The owner sleeps there per
 * systems/npcRoutines.ts ownerSleepsAtHome: Mae / Rust / Cal Evening+Night,
 * barkeeper / smith / trader / scout Night. Shop owners work in the main room
 * Day+Evening. The Homestead bed (bedroom) opens the same Rest picker as the campfire.
 * D4 soft verbs: Stash shelves browse, Mae desk tip, Saloon bar sip.
 * Passers Eve/Night in the Saloon; housed Regulars sleep at home.
 * NPC talk / barkeeper + trader + craft Boards beat prop A (prefs / D4 UI).
 */

import { runInteraction, type InteractCand } from "../systems/interactPick";
import Phaser from "phaser";
import type { BuildingId } from "../data/buildings";
import {
  bedTile,
  interiorDoorGx,
  interiorRoomSize,
  getInterior,
  INTERIORS,
  type EnterableBuildingId,
  type BackRoomDef,
  type BackRoomOwner,
  type InteriorDef,
  type InteriorPropVerb,
} from "../data/interiors";
import { GameState } from "../GameState";
import { JrpgPanel } from "../ui/jrpgPanel";
import { campResidentById, campIntroKey } from "../data/campResidents";
import { campTalk, type CampTalk } from "../systems/campResidents";
import { wantById } from "../data/wants";
import {
  interiorDoorKey,
  interiorFloorKey,
  interiorPropKey,
  interiorWallKey,
} from "../art/interiorArt";
import { Player } from "../entities/Player";
import {
  maeDeskTipToast,
  stashBrowseToast,
  trySaloonSip,
} from "../systems/interiorVerbs";
import {
  BARKEEPER_LURE,
  CAL_LURE,
  RUST_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
} from "../data/lureRecipes";
import {
  BED_SLEEP_TALK_TOAST,
  ownerSleepsAtHome,
  type NpcJobId,
  workplaceIsOperating,
  WORKPLACE_CLOSING_TOAST,
} from "../systems/npcRoutines";
import {
  getTownPeriod,
  getTownPeriodLook,
  interiorWashAlpha,
  PERIOD_OVERLAY_DEPTH,
  residentIsIndoors,
  sleepUntilPeriod,
  TOWN_PERIOD_TRANSITION_MS,
  townPeriodLabel,
  type TownPeriod,
} from "../systems/townTime";
import {
  classifyUiLayer,
  ensureUiCamera,
  followPlayerCentered,
} from "../systems/cameraCover";
import { TouchControls } from "../systems/TouchControls";
import { BeatBoard } from "../ui/BeatBoard";
import { GameAudio } from "../audio/GameAudio";
import { Hud } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { RestMenu, restWakeToast } from "../ui/RestMenu";
import { StashBoard } from "../ui/StashBoard";
import { Theme } from "../ui/theme";
import { BarkeeperBoard } from "../ui/BarkeeperBoard";
import { SmithBoard } from "../ui/SmithBoard";
import { NpcDialogue } from "../ui/NpcDialogue";
import { CalDialogue } from "../ui/CalDialogue";
import { RustDialogue } from "../ui/RustDialogue";
import { TraderBoard } from "../ui/TraderBoard";
import {
  TEMP_BUILDING_LABEL,
  makeTempNameLabel,
  placeTempNameLabel,
  syncTempNameFollowers,
  type TempNameFollow,
} from "../ui/TempNameLabel";

interface VerbProp {
  verb: InteriorPropVerb;
  /** Barn crates: which stash slot this opens. */
  bin?: number;
  x: number;
  y: number;
  /** Soft accent pulse target (color rect). */
  visual: Phaser.GameObjects.Image;
}

/** Room size follows the building footprint (data/interiors.ts interiorRoomSize). */
const TILE = 40;

/** Ignore A briefly after load so a held/double tap doesn't bounce straight out. */
const ACTION_LOCK_MS = 450;

export interface InteriorEnterData {
  buildingId: BuildingId;
  /** World pixels in Town to restore on exit */
  returnX: number;
  returnY: number;
  /** "back" = the bedroom behind the north door. Default "front". */
  room?: "front" | "back";
  /** Arriving from the bedroom door: spawn by the north door instead of the south. */
  fromBedroom?: boolean;
}

export class InteriorScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private prompt!: InteractPrompt;
  private dialogue!: NpcDialogue;
  private rustDialogue!: RustDialogue;
  private calDialogue!: CalDialogue;
  private barkeeperBoard!: BarkeeperBoard;
  private traderBoard!: TraderBoard;
  private smithBoard!: SmithBoard;
  private restMenu!: RestMenu;
  private stashBoard!: StashBoard;
  /** Overnight report Board after bed Rest (same Lure C beat as campfire). */
  private beatBoard!: BeatBoard;
  private exitZone!: Phaser.Physics.Arcade.Image;
  private buildingId!: BuildingId;
  private returnX = 0;
  private returnY = 0;
  private actionUnlockAt = 0;
  private room: "front" | "back" = "front";
  private fromBedroom = false;
  private mapW = 9;
  private mapH = 9;
  /** North door (front) — leads to the bedroom. Back room: unused. */
  private backDoor: Phaser.Physics.Arcade.Image | null = null;
  private barkeeperSprite: Phaser.GameObjects.Image | null = null;
  private barkeeperPresent = false;
  /** Miss Hale at her desk (Schoolhouse, by day) and her open talk. */
  private teacherSprite: Phaser.GameObjects.Image | null = null;
  private teacherTalk: { panel: JrpgPanel; lines: string[]; index: number; talk: CampTalk } | null = null;
  private smithSprite: Phaser.GameObjects.Image | null = null;
  private smithPresent = false;
  private traderSprite: Phaser.GameObjects.Image | null = null;
  private traderPresent = false;
  /** Owner asleep in the bedroom (back room only). */
  private sleeperSprite: Phaser.GameObjects.Image | null = null;
  private passerSprites: Phaser.GameObjects.Image[] = [];
  /** Temp clarity name floats (Anders) — sync in update. */
  private tempNameFollowers: TempNameFollow[] = [];
  /** D4 soft verb props (Desk / Shelves / Bar) — no world labels. */
  private verbProps: VerbProp[] = [];
  /** Soft bed + blanket props drawn under sleepers (no permanent labels). */
  private bedSleepDecor: Phaser.GameObjects.GameObject[] = [];
  /**
   * D5: dual wash layers for true cross-fade (no color-snap flash).
   * Half outdoor strength so rooms stay readable.
   */
  private washLayers!: [
    Phaser.GameObjects.Rectangle,
    Phaser.GameObjects.Rectangle,
  ];
  private periodLayer = 0;
  private appliedPeriod: TownPeriod | null = null;

  constructor() {
    super("Interior");
  }

  init(data: InteriorEnterData): void {
    this.buildingId = data.buildingId;
    this.returnX = data.returnX;
    this.returnY = data.returnY;
    this.room = data.room ?? "front";
    this.fromBedroom = !!data.fromBedroom;
    const size = interiorRoomSize(this.buildingId, this.room);
    this.mapW = size.w;
    this.mapH = size.h;
    this.backDoor = null;
    this.sleeperSprite = null;
    this.barkeeperSprite = null;
    this.barkeeperPresent = false;
    this.smithSprite = null;
    this.smithPresent = false;
    this.traderSprite = null;
    this.traderPresent = false;
    this.passerSprites = [];
    this.tempNameFollowers = [];
    this.verbProps = [];
    this.bedSleepDecor = [];
  }

  create(): void {
    GameAudio.playMusic("town");
    const interior = getInterior(this.buildingId);
    if (!interior) {
      this.scene.start("Town", {
        spawnX: this.returnX,
        spawnY: this.returnY,
        skipHeal: true,
      });
      return;
    }

    this.cameras.main.setBackgroundColor("#1a120c");
    this.actionUnlockAt = this.time.now + ACTION_LOCK_MS;

    const back = this.room === "back" ? interior.back : undefined;
    if (this.room === "back" && !back) {
      // No bedroom here (Stash): fall back to the main room
      this.scene.restart({
        buildingId: this.buildingId,
        returnX: this.returnX,
        returnY: this.returnY,
      });
      return;
    }
    const roomFloor = back ? back.floorColor : interior.floorColor;
    const roomProps = back ? back.props : interior.props;
    const MAP_W = this.mapW;
    const MAP_H = this.mapH;

    const offsetX = Math.max(0, (this.scale.width - MAP_W * TILE) / 2);
    const ox = offsetX;

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        this.add
          .image(
            ox + x * TILE + TILE / 2,
            y * TILE + TILE / 2,
            interiorFloorKey(this, roomFloor, (x + y) % 2 === 1),
          )
          .setDisplaySize(TILE, TILE);
      }
    }

    // Front room: south door = out to town, north door = bedroom (if any).
    // Back room: south door = back to the main room.
    const doorGx = Math.floor(MAP_W / 2);
    const doorGy = MAP_H - 1;
    const hasBackDoor = !back && !!interior.back;
    const walls = this.physics.add.staticGroup();
    for (let x = 0; x < MAP_W; x++) {
      if (!(hasBackDoor && x === interiorDoorGx(MAP_W))) this.block(walls, ox, x, 0);
      if (x !== doorGx) this.block(walls, ox, x, MAP_H - 1);
    }
    for (let y = 1; y < MAP_H - 1; y++) {
      this.block(walls, ox, 0, y);
      this.block(walls, ox, MAP_W - 1, y);
    }

    for (const prop of roomProps) {
      const px = ox + prop.gx * TILE + TILE / 2;
      const py = prop.gy * TILE + TILE / 2;
      if (!prop.walk) {
        walls
          .create(px, py, "tile-plot")
          .setDisplaySize(TILE - 16, TILE - 16)
          .setVisible(false)
          .refreshBody();
      }
      const visual = this.add
        .image(px, py, interiorPropKey(this, prop.label, prop.color))
        .setDisplaySize(TILE, TILE)
        .setDepth(prop.walk ? 2 : 3);
      // No permanent prop name tags — art only
      if (prop.verb) {
        this.verbProps.push({ verb: prop.verb, bin: prop.bin, x: px, y: py, visual });
      }
    }

    // Temp short room name (Anders clarity) — not Board chrome
    placeTempNameLabel(
      this,
      ox + (hasBackDoor ? 2 : MAP_W / 2) * TILE,
      1.2 * TILE,
      TEMP_BUILDING_LABEL[this.buildingId] ?? this.buildingId,
      0,
    );

    this.exitZone = this.physics.add.staticImage(
      ox + doorGx * TILE + TILE / 2,
      doorGy * TILE + TILE / 2,
      interiorDoorKey(this),
    );
    this.exitZone.setDisplaySize(TILE, TILE).refreshBody();
    // Door icon only — floating A marks talk / leave when in range

    if (hasBackDoor) {
      this.backDoor = this.physics.add.staticImage(
        ox + interiorDoorGx(MAP_W) * TILE + TILE / 2,
        TILE / 2,
        interiorDoorKey(this),
      );
      this.backDoor.setDisplaySize(TILE, TILE).refreshBody();
    }

    // Owner asleep in the bedroom (Mae / Rust / Cal Eve+Night; shop owners and
    // the scout at Night; the Homestead bed is yours, nobody sleeps there).
    if (back && back.owner !== "player") {
      this.spawnOwnerSleeper(ox, back.owner, back.ownerName);
    }

    // Barkeeper: Day+Eve inside Saloon when settled (Day open / Eve closing).
    // Night: asleep in the back room. Busy on site job → outdoors only.
    // Stand slightly behind the bar so Sip (bar prop) and trade stay separate A targets.
    const front = !back;
    this.barkeeperPresent =
      front &&
      this.buildingId === "saloon" &&
      GameState.isSpecialistSettled(BARKEEPER_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(BARKEEPER_LURE.id) &&
      residentIsIndoors(true);
    if (this.barkeeperPresent) {
      const spot = interior.npcSpot ?? { gx: 2, gy: 2 };
      const bx = ox + spot.gx * TILE + TILE / 2;
      const by = spot.gy * TILE + TILE / 2 - 6;
      this.barkeeperSprite = this.add
        .image(bx, by, "npc-builder")
        .setDisplaySize(40, 52)
        .setTint(0xc4a070)
        .setDepth(8);
      this.attachTempFollowLabel(this.barkeeperSprite, "Barkeeper");
    }

    // Smith: Day+Eve inside Workshop at the anvil when settled (not on a job)
    this.smithPresent =
      front &&
      this.buildingId === "workshop" &&
      GameState.isSpecialistSettled(SMITH_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(SMITH_LURE.id) &&
      residentIsIndoors(true);
    if (this.smithPresent) {
      const spot = interior.npcSpot ?? { gx: 2, gy: 2 };
      const sx = ox + spot.gx * TILE + TILE / 2;
      const sy = spot.gy * TILE + TILE / 2 - 6;
      this.smithSprite = this.add
        .image(sx, sy, "npc-smith")
        .setDisplaySize(40, 52)
        .setTint(0xa88868)
        .setDepth(8);
      this.attachTempFollowLabel(this.smithSprite, "Smith");
    }

    // Trader: Day+Eve at counter when settled — hide if busy on site job
    this.traderPresent =
      front &&
      this.buildingId === "trading_post" &&
      GameState.isSpecialistSettled(TRADER_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(TRADER_LURE.id) &&
      residentIsIndoors(true);
    if (this.traderPresent) {
      const spot = interior.npcSpot ?? { gx: 2, gy: 2 };
      const tx = ox + spot.gx * TILE + TILE / 2;
      const ty = spot.gy * TILE + TILE / 2 - 6;
      this.traderSprite = this.add
        .image(tx, ty, "npc-trader")
        .setDisplaySize(40, 52)
        .setTint(0xb89868)
        .setDepth(8);
      this.attachTempFollowLabel(this.traderSprite, "Trader");
    }

    // Miss Hale teaches here by day once the schoolhouse stands
    this.teacherSprite = null;
    this.teacherTalk = null;
    if (front && this.buildingId === "schoolhouse" && getTownPeriod() === "day") {
      const def = campResidentById("teacher");
      if (def && GameState.isCampResidentHere(def)) {
        const spot = interior.npcSpot ?? { gx: 4, gy: 2 };
        this.teacherSprite = this.add
          .image(ox + spot.gx * TILE + TILE / 2, spot.gy * TILE + TILE / 2 - 6, def.textureKey)
          .setDisplaySize(40, 52)
          .setDepth(8);
        this.attachTempFollowLabel(this.teacherSprite, def.name);
      }
    }

    // Passers-by: Saloon Eve/Night — housed Regulars are home asleep
    if (front && this.buildingId === "saloon") {
      this.spawnPassersBy(ox);
    }

    // Arrive just inside the door you came through
    const spawnFromBedroom = this.fromBedroom && !back;
    this.player = new Player(
      this,
      ox + doorGx * TILE + TILE / 2,
      (spawnFromBedroom ? 2 : doorGy - 2) * TILE + TILE / 2,
    );
    this.attachTempFollowLabel(this.player, "You");
    this.physics.add.collider(this.player, walls);
    this.blockInteriorNpcs();
    // Physics stay inside the room; camera may letterbox outside (see follow).
    this.physics.world.setBounds(ox, 0, MAP_W * TILE, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);

    this.controls = new TouchControls(this);
    this.hud = new Hud(this, "");
    this.prompt = new InteractPrompt(this);
    this.prompt.bindControls(this.controls);
    this.controls.bindPlayer(() => ({ x: this.player.x, y: this.player.y }));
    this.dialogue = new NpcDialogue(this);
    this.rustDialogue = new RustDialogue(this);
    this.calDialogue = new CalDialogue(this);
    this.barkeeperBoard = new BarkeeperBoard(this);
    this.traderBoard = new TraderBoard(this);
    this.smithBoard = new SmithBoard(this);
    this.restMenu = new RestMenu(this);
    this.stashBoard = new StashBoard(this);
    this.beatBoard = new BeatBoard(this);

    // D5: soft indoor wash under HUD/A (no sky strip indoors)
    const makeWash = () =>
      this.add
        .rectangle(0, 0, this.scale.width, this.scale.height, 0x1a1410, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(PERIOD_OVERLAY_DEPTH)
        .setAlpha(0);
    this.washLayers = [makeWash(), makeWash()];
    this.periodLayer = 0;
    this.appliedPeriod = null;
    this.refreshPeriodWash(true);

    // Zoom 1, no camera bounds: player stays screen-center (Anders). Room is
    // smaller than tall phones — tight bounds used to pin mid and leave "You"
    // stuck left of center. Letterbox / empty margins OK; no cover side-crop.
    followPlayerCentered(this, this.player);
    // Screen-fixed boards must not share the scrolled main camera: its scroll
    // shifts their tap areas. Put them on the zoom-1, scroll-0 UI camera, as Town does.
    ensureUiCamera(this);
    classifyUiLayer(this);

    this.time.delayedCall(ACTION_LOCK_MS, () => {
      const line = this.entryFlash(interior, back);
      if (line) this.hud.flash(line);
    });
  }

  /** Is the owner of this building asleep in its bedroom right now? */
  private ownerAsleep(owner: BackRoomOwner): boolean {
    if (owner === "player") return false;
    switch (owner) {
      case "mae":
        return ownerSleepsAtHome("mae", true);
      case "rust":
        return (
          GameState.isRustSettled() &&
          !GameState.isSpecialistBusyOnJob(RUST_LURE.id) &&
          ownerSleepsAtHome("rust", true)
        );
      case "cal":
        return (
          GameState.isCalSettled() &&
          !GameState.isSpecialistBusyOnJob(CAL_LURE.id) &&
          ownerSleepsAtHome("cal", true)
        );
      case "barkeeper":
        return this.shopOwnerAsleep(BARKEEPER_LURE.id, "barkeeper");
      case "smith":
        return this.shopOwnerAsleep(SMITH_LURE.id, "smith");
      case "trader":
        return this.shopOwnerAsleep(TRADER_LURE.id, "trader");
      case "scout":
        return this.shopOwnerAsleep(SCOUT_LURE.id, "scout");
    }
  }

  private shopOwnerAsleep(recipeId: string, job: NpcJobId): boolean {
    return (
      GameState.isSpecialistSettled(recipeId) &&
      !GameState.isSpecialistBusyOnJob(recipeId) &&
      ownerSleepsAtHome(job, true)
    );
  }

  /** One soft line on arrival — what the room tells you about its owner. */
  private entryFlash(interior: InteriorDef, back: BackRoomDef | undefined): string | null {
    if (back) {
      if (back.owner === "player") return back.blurb;
      return this.ownerAsleep(back.owner)
        ? `${back.ownerName} is asleep`
        : "The bed is made.";
    }
    const owner = interior.back?.owner;
    if (owner && owner !== "player" && this.ownerAsleep(owner)) {
      return `${interior.back!.ownerName} is asleep in the back room`;
    }
    switch (this.buildingId) {
      case "maes_hut":
        return "Mae is out. Come back in the evening or at night.";
      case "rusts_cabin":
        return GameState.isRustSettled() ? "Rust is outside." : null;
      case "cals_cabin":
        return GameState.isCalSettled() ? "Cal is outside." : null;
      case "homestead":
        return "Your home. The bed is through the back door.";
      case "saloon":
        if (this.barkeeperPresent) {
          return workplaceIsOperating()
            ? `The barkeeper is behind the bar · ${townPeriodLabel()}`
            : WORKPLACE_CLOSING_TOAST;
        }
        if (
          GameState.isSpecialistSettled(BARKEEPER_LURE.id) &&
          GameState.isSpecialistBusyOnJob(BARKEEPER_LURE.id)
        ) {
          return "The barkeeper is outside working on an upgrade.";
        }
        return this.passerSprites.length > 0 ? "A customer is at the bar…" : null;
      case "workshop":
        if (this.smithPresent) {
          return workplaceIsOperating()
            ? `The smith is at the forge · ${townPeriodLabel()}`
            : WORKPLACE_CLOSING_TOAST;
        }
        return GameState.isSpecialistSettled(SMITH_LURE.id) &&
          GameState.isSpecialistBusyOnJob(SMITH_LURE.id)
          ? "The smith is outside working on a building."
          : null;
      case "trading_post":
        if (this.traderPresent) {
          return workplaceIsOperating()
            ? `The trader is at the counter · ${townPeriodLabel()}`
            : WORKPLACE_CLOSING_TOAST;
        }
        return GameState.isSpecialistSettled(TRADER_LURE.id) &&
          GameState.isSpecialistBusyOnJob(TRADER_LURE.id)
          ? "The trader is outside working on a building."
          : null;
      case "watchtower":
        return GameState.isSpecialistSettled(SCOUT_LURE.id)
          ? "The scout is up on watch."
          : null;
      default:
        return null;
    }
  }

  /** Owner tucked into the bed, if it is their sleeping hour. */
  /** Solid 20×20 box at each NPC's centre (same hitbox as the player). */
  private blockInteriorNpcs(): void {
    const group = this.physics.add.staticGroup();
    for (const s of [this.barkeeperSprite, this.smithSprite, this.traderSprite, this.sleeperSprite]) {
      if (!s) continue;
      group.create(s.x, s.y, "tile-wall").setDisplaySize(20, 20).setVisible(false).refreshBody();
    }
    this.physics.add.collider(this.player, group);
  }

  private spawnOwnerSleeper(
    ox: number,
    owner: BackRoomOwner,
    ownerName: string,
  ): void {
    if (!this.ownerAsleep(owner)) return;
    const tex: Record<string, [string, number | undefined]> = {
      mae: ["npc-builder", undefined],
      rust: ["npc-rust", 0xb89060],
      cal: ["npc-cal", 0xa87858],
      barkeeper: ["npc-builder", 0xc4a070],
      smith: ["npc-smith", 0xa88868],
      trader: ["npc-trader", 0xb89868],
      scout: ["npc-builder", 0x6a7a48],
    };
    const [key, tint] = tex[owner] ?? ["npc-builder", undefined];
    this.sleeperSprite = this.spawnBedSleeper(
      ox,
      bedTile(this.buildingId).gx,
      bedTile(this.buildingId).gy,
      key,
      ownerName.replace(/^The /, "").replace(/^./, (c) => c.toUpperCase()),
      tint,
    );
  }

  /**
   * Soft interior sleeper — cot + blanket + tucked silhouette (WES-144).
   * Readable at 390; no permanent labels beyond temp name float.
   */
  private spawnBedSleeper(
    ox: number,
    gx: number,
    gy: number,
    textureKey: string,
    name: string,
    tint?: number,
  ): Phaser.GameObjects.Image {
    const sx = ox + gx * TILE + TILE / 2;
    const sy = gy * TILE + TILE / 2;

    const mat = this.add
      .ellipse(sx, sy + 4, 34, 16, 0x2a2218, 0.95)
      .setStrokeStyle(1, 0x1a1410, 0.8)
      .setDepth(6);
    this.bedSleepDecor.push(mat);
    const blanket = this.add
      .ellipse(sx, sy + 1, 28, 12, 0x4a5a6a, 0.92)
      .setDepth(6);
    this.bedSleepDecor.push(blanket);
    const fold = this.add
      .ellipse(sx + 3, sy - 1, 18, 7, 0x7a8a9a, 0.88)
      .setDepth(6);
    this.bedSleepDecor.push(fold);

    const body = this.add
      .image(sx, sy - 3, textureKey)
      .setDisplaySize(34, 24)
      .setAngle(76)
      .setDepth(7)
      .setAlpha(0.9);
    if (tint != null) body.setTint(tint);
    this.attachTempFollowLabel(body, name, -18);
    return body;
  }

  /**
   * Anonymous silhouettes — no nameplates. Pre-home: 1–2 Eve/Night.
   * After a Regular settles: occasional single passer so the room stays busy.
   * Soft: still appear when Cal is unsettled even if Rust already has a roof.
   */
  private spawnPassersBy(ox: number): void {
    const period = getTownPeriod();
    if (period !== "evening" && period !== "night") return;
    if (!GameState.hasFinishedSaloon()) return;

    const rustHome = GameState.isRustSettled();
    const calHome = GameState.isCalSettled();
    let count = 0;
    if (!rustHome && !calHome) {
      count = 1 + (Math.random() < 0.55 ? 1 : 0);
    } else if (rustHome && !calHome) {
      // Soft WES-100: passers still OK while Cal lacks a roof
      count = Math.random() < 0.45 ? 1 : 0;
    } else {
      // Both Regulars home — rare ambient stranger
      count = Math.random() < 0.28 ? 1 : 0;
    }
    if (count <= 0) return;

    // Prefer seats that don't overlap Rust (3.6) / Cal (5.0) bar spots
    const seats = getInterior(this.buildingId)?.seats ?? [];
    for (let i = 0; i < count; i++) {
      const seat = seats[i];
      if (!seat) break;
      const px = ox + seat.gx * TILE + TILE / 2;
      const py = seat.gy * TILE + TILE / 2;
      const sprite = this.add
        .image(px, py, "npc-passer")
        .setDisplaySize(36, 47)
        .setTint(i === 0 ? 0x8a7060 : 0x6a5a4a)
        .setDepth(7)
        .setAlpha(0);
      this.tweens.add({
        targets: sprite,
        alpha: 0.92,
        duration: 520,
        delay: 80 * i,
        ease: "Sine.easeOut",
      });
      this.passerSprites.push(sprite);
      this.attachTempFollowLabel(sprite, "Passer");
    }
  }

  /** Temp clarity tag that tracks a sprite (NPC / you). */
  private attachTempFollowLabel(
    target: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
    name: string,
    offsetY = -40,
  ): void {
    const label = makeTempNameLabel(this, target.x, target.y + offsetY, name);
    this.tempNameFollowers.push({ label, target, offsetY });
  }

  /** Half-strength outdoor wash so evening/night reads without muddying the room. */
  private refreshPeriodWash(instant = false): void {
    const look = getTownPeriodLook();
    if (this.appliedPeriod === look.period) return;

    const prev = this.appliedPeriod;
    this.appliedPeriod = look.period;
    const target = interiorWashAlpha(look);
    const duration =
      instant || prev === null ? 0 : TOWN_PERIOD_TRANSITION_MS;

    this.tweens.killTweensOf(this.washLayers);

    if (duration <= 0) {
      const slot = this.periodLayer as 0 | 1;
      const other = (1 - slot) as 0 | 1;
      this.washLayers[slot].setFillStyle(look.washColor, 1).setAlpha(target);
      this.washLayers[other]
        .setFillStyle(look.washColor, 1)
        .setAlpha(0);
      return;
    }

    // Incoming layer: new color at 0; outgoing fades out — no snap flash.
    const from = this.periodLayer as 0 | 1;
    const to = (1 - from) as 0 | 1;
    this.periodLayer = to;

    this.washLayers[to].setFillStyle(look.washColor, 1).setAlpha(0);

    const ease = "Sine.easeInOut";
    this.tweens.add({
      targets: this.washLayers[from],
      alpha: 0,
      duration,
      ease,
    });
    this.tweens.add({
      targets: this.washLayers[to],
      alpha: target,
      duration,
      ease,
    });
  }

  private block(
    walls: Phaser.Physics.Arcade.StaticGroup,
    ox: number,
    gx: number,
    gy: number,
  ): void {
    walls
      .create(
        ox + gx * TILE + TILE / 2,
        gy * TILE + TILE / 2,
        interiorWallKey(this),
      )
      .setDisplaySize(TILE, TILE)
      .refreshBody();
  }

  private actionReady(): boolean {
    return this.time.now >= this.actionUnlockAt;
  }

  private isNearBarkeeper(): boolean {
    if (!this.barkeeperPresent || !this.barkeeperSprite) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.barkeeperSprite.x,
      this.barkeeperSprite.y,
    );
    return d < 56;
  }

  private isNearSmith(): boolean {
    if (!this.smithPresent || !this.smithSprite) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.smithSprite.x,
      this.smithSprite.y,
    );
    return d < 56;
  }

  private isNearTrader(): boolean {
    if (!this.traderPresent || !this.traderSprite) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.traderSprite.x,
      this.traderSprite.y,
    );
    return d < 56;
  }

  update(): void {
    this.refreshPeriodWash();
    syncTempNameFollowers(this.tempNameFollowers);

    const menuOpen =
      this.dialogue.isOpen() ||
      this.rustDialogue.isOpen() ||
      this.calDialogue.isOpen() ||
      this.barkeeperBoard.isOpen() ||
      this.traderBoard.isOpen() ||
      this.smithBoard.isOpen() ||
      this.stashBoard.isOpen() ||
      this.teacherTalk !== null ||
      this.restMenu.isOpen();
    if (menuOpen) {
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.prompt.hide();
      this.controls.consumeAction();
      return;
    }

    // Path B porch-lantern build continues while indoors (Eve/Night bar)
    const wantToast = GameState.tickBarkeeperWantBuild();
    if (wantToast) {
      this.hud.flash(wantToast);
    }

    this.player.move(this.controls.getMoveVector());
    this.hud.refresh();

    if (!this.actionReady()) {
      this.prompt.hide();
      this.controls.consumeAction();
      return;
    }

    const cands: InteractCand[] = [];
    const distTo = (o: { x: number; y: number }) =>
      Phaser.Math.Distance.Between(this.player.x, this.player.y, o.x, o.y);

    // Sleeping owner (bedroom): soft toast only — no Board while asleep
    if (this.sleeperSprite && distTo(this.sleeperSprite) < 56) {
      cands.push({
        x: this.sleeperSprite.x,
        y: this.sleeperSprite.y,
        lift: -28,
        kind: "talk",
        act: () => {
          this.prompt.hide();
          this.hud.flash(BED_SLEEP_TALK_TOAST);
        },
      });
    } else {
      // Barkeeper Board vs Bar Sip: closer target is listed first so Sip stays
      // reachable on the rail while trade stays on the barkeeper (behind the
      // bar). Facing overrides when both are in reach.
      const nearVerb = this.nearestVerbProp();
      const bark =
        this.isNearBarkeeper() && this.barkeeperSprite
          ? this.barkeeperSprite
          : null;
      const barkCand: InteractCand | null = bark
        ? {
            x: bark.x,
            y: bark.y,
            lift: -42,
            kind: "talk",
            act: () => {
              this.prompt.hide();
              this.barkeeperBoard.show((result) => {
                if (result === "bought") {
                  this.hud.flash("Pack updated. Use food and drinks from your backpack.");
                } else if (result === "rewarded") {
                  this.hud.flash("Porch lantern hung");
                }
                this.hud.refresh();
              });
            },
          }
        : null;
      const verbCand: InteractCand | null = nearVerb
        ? {
            x: nearVerb.x,
            y: nearVerb.y,
            lift: -36,
            act: () => this.runSoftVerb(nearVerb),
          }
        : null;
      if (barkCand && verbCand) {
        if (distTo(bark!) <= distTo(nearVerb!)) cands.push(barkCand, verbCand);
        else cands.push(verbCand, barkCand);
      } else {
        if (barkCand) cands.push(barkCand);
        if (verbCand) cands.push(verbCand);
      }

      // Miss Hale at her desk
      if (this.teacherSprite) {
        const t = this.teacherSprite;
        if (Phaser.Math.Distance.Between(this.player.x, this.player.y, t.x, t.y) < 56) {
          cands.push({
            x: t.x,
            y: t.y,
            lift: -42,
            kind: "talk",
            act: () => this.openTeacherTalk(),
          });
        }
      }

      // Smith Board at the anvil (Workshop Eve/Night) — Craft + Tip + Edge
      if (this.isNearSmith() && this.smithSprite) {
        const smithSprite = this.smithSprite;
        cands.push({
          x: smithSprite.x,
          y: smithSprite.y,
          lift: -42,
          kind: "talk",
          act: () => {
            this.prompt.hide();
            if (!GameState.canOpenCraftBench()) {
              this.hud.flash("The smith is away. Come back when the Workshop is open.");
              return;
            }
            this.smithBoard.show((result) => {
              if (result === "crafted") {
                this.hud.flash("Tools ready");
                // Soft forge flash — no permanent prop label
                if (smithSprite.active) {
                  smithSprite.setTintFill(0xf0d9b5);
                  this.time.delayedCall(120, () => {
                    if (smithSprite.active) smithSprite.clearTint();
                  });
                }
              } else if (result === "tipped") {
                this.hud.flash("Smith's tip");
              } else if (result === "edged") {
                this.hud.flash("Sharpened");
              }
              this.hud.refresh();
            });
          },
        });
      }

      // Trader shop Board at the counter (Trading Post Eve) — WES-98
      if (this.isNearTrader() && this.traderSprite) {
        cands.push({
          x: this.traderSprite.x,
          y: this.traderSprite.y,
          lift: -42,
          kind: "talk",
          act: () => {
            this.prompt.hide();
            if (!GameState.canOpenTraderShop()) {
              this.hud.flash("The trader is away. Come back when the Trading Post is open.");
              return;
            }
            this.traderBoard.show((result) => {
              if (result === "traded") {
                this.hud.flash("Pack updated");
              }
              this.hud.refresh();
            });
          },
        });
      }

      if (this.backDoor && distTo(this.backDoor) < 44) {
        cands.push({
          x: this.backDoor.x,
          y: this.backDoor.y,
          lift: 34,
          kind: "enter",
          act: () => {
            // Never walk in on a sleeping owner
            const owner = INTERIORS[this.buildingId as EnterableBuildingId]?.back;
            if (owner && owner.owner !== "player" && this.ownerAsleep(owner.owner)) {
              this.hud.flash(`${owner.ownerName} is asleep`);
              return;
            }
            this.goToRoom("back");
          },
        });
      }

      if (distTo(this.exitZone) < 44) {
        cands.push({
          x: this.exitZone.x,
          y: this.exitZone.y,
          lift: -34,
          kind: "enter",
          act: () => {
            if (this.room === "back") this.goToRoom("front");
            else this.leaveToTown();
          },
        });
      }
    }

    runInteraction(this.controls, this.prompt, this.player, cands);
  }

  private nearestVerbProp(): VerbProp | null {
    let best: VerbProp | null = null;
    let bestD = 52;
    for (const prop of this.verbProps) {
      // Sip only offers A when the social gate can succeed (or to show quiet toast)
      if (prop.verb === "sip") {
        const passers = this.passerSprites.length > 0;
        const gated =
          GameState.hasFinishedSaloon() &&
          (GameState.isRustSettled() ||
            GameState.isCalSettled() ||
            passers);
        if (!gated) continue;
      }
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        prop.x,
        prop.y,
      );
      if (d < bestD) {
        bestD = d;
        best = prop;
      }
    }
    return best;
  }

  private openTeacherTalk(): void {
    const def = campResidentById("teacher");
    if (!def) return;
    this.prompt.hide();
    const talk = campTalk(def, {
      introSeen: GameState.isStoryBeatSeen(campIntroKey(def.id)),
      wants: GameState.campWantViews(def),
      roll: Math.random(),
    });
    if (talk.marksIntro) GameState.markStoryBeatSeen(campIntroKey(def.id));
    if (talk.action?.kind === "complete") this.finishTeacherWant(talk.action.wantId);
    this.teacherTalk = { panel: new JrpgPanel(this, def.name), lines: talk.lines, index: 0, talk };
    this.teacherTalk.panel.show();
    this.showTeacherLine();
  }

  private showTeacherLine(): void {
    const t = this.teacherTalk;
    if (!t) return;
    const last = t.index >= t.lines.length - 1;
    t.panel.body.setText(t.lines[t.index] ?? "");
    const act = t.talk.action;
    if (last && act?.kind === "accept") {
      t.panel.setTiles([
        { label: act.label, tone: "normal", run: () => this.acceptTeacherWant(act.wantId) },
        { label: "Not now", tone: "exit", run: () => this.closeTeacherTalk() },
      ]);
      return;
    }
    t.panel.setTiles([
      {
        label: last ? "Okay" : "Next",
        tone: last ? "exit" : "normal",
        run: () => {
          if (last) this.closeTeacherTalk();
          else {
            t.index += 1;
            this.showTeacherLine();
          }
        },
      },
    ]);
  }

  private acceptTeacherWant(wantId: string): void {
    const t = this.teacherTalk;
    if (!t) return;
    const def = wantById(wantId);
    const res = GameState.acceptTableWant(wantId);
    let line: string;
    if (res === "busy") {
      line = "Sounds like you've got your hands full. Ask me again when you've helped the others.";
    } else if (def && GameState.isTableWantMet(def)) {
      this.finishTeacherWant(wantId);
      line = def.ready;
    } else {
      line = def?.accepted ?? "";
    }
    t.talk = { ...t.talk, action: null };
    t.lines = [line];
    t.index = 0;
    this.showTeacherLine();
  }

  private finishTeacherWant(wantId: string): void {
    GameState.completeTableWant(wantId);
    const toast = GameState.takePendingWishToast();
    if (toast) this.time.delayedCall(300, () => this.hud.flash(toast));
    this.hud.refresh();
  }

  private closeTeacherTalk(): void {
    const t = this.teacherTalk;
    this.teacherTalk = null;
    t?.panel.clearTiles();
    t?.panel.hide();
    t?.panel.destroy();
  }

  private runSoftVerb(prop: VerbProp): void {
    this.pulseProp(prop.visual);
    if (prop.verb === "browse") {
      this.hud.flash(stashBrowseToast(), 2200);
      return;
    }
    if (prop.verb === "bin") {
      const slot = GameState.stashSlots()[prop.bin ?? 0];
      if (!slot) {
        this.hud.flash("An empty crate. Build another stash in town and it shows up here.", 2800);
        return;
      }
      this.prompt.hide();
      this.stashBoard.show(slot.key, () => this.hud.refresh());
      return;
    }
    if (prop.verb === "desk") {
      // Toast tip only — never opens Build (Mae talk keeps that)
      this.hud.flash(maeDeskTipToast(), 3200);
      return;
    }
    if (prop.verb === "sip") {
      const result = trySaloonSip(this.passerSprites.length > 0);
      this.hud.flash(result.toast);
      this.hud.refresh();
      return;
    }
    if (prop.verb === "rest") {
      this.openHomesteadRest();
    }
  }

  /** Same Rest picker as campfire — heal + sleep until period (floating A only). */
  private openHomesteadRest(): void {
    if (!GameState.hasHomestead()) {
      this.hud.flash("You don't have a Homestead yet. Ask Mae to open the Build menu.");
      return;
    }
    if (
      this.restMenu.isOpen() ||
      this.dialogue.isOpen() ||
      this.rustDialogue.isOpen() ||
      this.calDialogue.isOpen() ||
      this.barkeeperBoard.isOpen() ||
      this.traderBoard.isOpen() ||
      this.smithBoard.isOpen()
    ) {
      return;
    }
    this.prompt.hide();
    this.restMenu.show((result) => {
      if (result === "cancel") return;
      this.sleepAtHomesteadBed(result);
    });
  }

  /**
   * Full heal + advance town clock (same as campfire Rest).
   * Also advances construction + forage by the skipped in-game span.
   * No overnight / morning status Board (Anders cut) — heal toast only.
   */
  private sleepAtHomesteadBed(target: TownPeriod): void {
    const before = GameState.data.hp;
    const heal = GameState.restAtHomestead();
    if (!heal) {
      this.hud.flash("You don't have a Homestead yet. Ask Mae to open the Build menu.");
      return;
    }
    const { skippedMs } = sleepUntilPeriod(target);
    GameState.applySleepTimeSkip(skippedMs);
    this.refreshPeriodWash(true);
    this.hud.refresh();
    const gained = heal.healedTo - before;
    this.hud.flash(
      restWakeToast(
        target,
        heal.healedTo,
        GameState.data.maxHp,
        gained,
        heal.clearedStatus,
      ),
    );
  }

  /** Brief accent pulse on use (D4 motion note). */
  private pulseProp(visual: Phaser.GameObjects.Image): void {
    this.tweens.killTweensOf(visual);
    visual.setTint(Theme.accent);
    this.tweens.add({
      targets: visual,
      scaleX: visual.scaleX * 1.08,
      scaleY: visual.scaleY * 1.08,
      duration: 140,
      yoyo: true,
      ease: "Sine.easeOut",
      onComplete: () => {
        visual.setDisplaySize(TILE, TILE);
        visual.clearTint();
      },
    });
  }

  private destroyUi(): void {
    this.prompt.destroy();
    this.controls.destroy();
    this.dialogue.destroy();
    this.rustDialogue.destroy();
    this.calDialogue.destroy();
    this.barkeeperBoard.destroy();
    this.traderBoard.destroy();
    this.smithBoard.destroy();
    this.restMenu.destroy();
    this.stashBoard.destroy();
    this.closeTeacherTalk();
    this.beatBoard.destroy();
  }

  /** Walk through the bedroom door (front ↔ back). */
  private goToRoom(room: "front" | "back"): void {
    this.destroyUi();
    this.scene.start("Interior", {
      buildingId: this.buildingId,
      returnX: this.returnX,
      returnY: this.returnY,
      room,
      fromBedroom: room === "front",
    } satisfies InteriorEnterData);
  }

  private leaveToTown(): void {
    this.destroyUi();
    this.scene.start("Town", {
      spawnX: this.returnX,
      spawnY: this.returnY,
      skipHeal: true,
    });
  }
}
