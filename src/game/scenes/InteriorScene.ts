/**
 * Indoor rooms for enterable town buildings.
 * D4 soft verbs: Stash shelves browse, Mae desk tip, Saloon bar sip.
 * Homestead bed: same Rest picker as campfire (sleep until period + full heal).
 * Mae's hut: Eve+Night she sleeps in cot (soft silhouette); daytime desk still works.
 * Saloon: barkeeper Day+Eve indoors (Day open / Eve closing); Night at fire if unhoused.
 * Passers Eve/Night OK; housed Regulars sleep at home (not at bar).
 * Cabins / hut: Eve+Night bed sleepers — toast on talk, no Board while asleep.
 * Workshop / Trading Post: smith/trader Day+Eve indoors (WES-98 / WES-99 Boards).
 * Schedules: systems/npcRoutines.ts — one Citizen routines table (WES-144).
 * NPC talk / barkeeper + trader + craft Boards beat prop A (prefs / D4 UI).
 */

import Phaser from "phaser";
import type { BuildingId } from "../data/buildings";
import {
  getInterior,
  type InteriorPropVerb,
} from "../data/interiors";
import { GameState } from "../GameState";
import { Player } from "../entities/Player";
import { buildAdvice } from "../systems/buildAdvisor";
import {
  maeDeskTipToast,
  stashBrowseToast,
  trySaloonSip,
} from "../systems/interiorVerbs";
import {
  BARKEEPER_LURE,
  CAL_LURE,
  RUST_LURE,
  SMITH_LURE,
  TRADER_LURE,
} from "../data/lureRecipes";
import {
  isUpgradeRecipeId,
  upgradeById,
} from "../data/upgradeRecipes";
import {
  TILE as TOWN_TILE,
} from "../data/townGrid";
import {
  BED_SLEEP_TALK_TOAST,
  housedNpcSleepsInBed,
  rustRoutineIndoors,
  calRoutineIndoors,
  workplaceIsOperating,
  WORKPLACE_CLOSING_TOAST,
} from "../systems/npcRoutines";
import {
  getTownPeriod,
  getTownPeriodLook,
  interiorWashAlpha,
  maeIsIndoors,
  PERIOD_OVERLAY_DEPTH,
  residentIsIndoors,
  sleepUntilPeriod,
  TOWN_PERIOD_TRANSITION_MS,
  townPeriodLabel,
  type TownPeriod,
} from "../systems/townTime";
import { followPlayerCentered } from "../systems/cameraCover";
import { TouchControls } from "../systems/TouchControls";
import { BeatBoard } from "../ui/BeatBoard";
import { GameAudio } from "../audio/GameAudio";
import { Hud } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { RestMenu, restWakeToast } from "../ui/RestMenu";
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
  x: number;
  y: number;
  /** Soft accent pulse target (color rect). */
  visual: Phaser.GameObjects.Rectangle;
}

/** Fit a cozy room to the phone canvas without a huge black void. */
const MAP_W = 9;
const MAP_H = 11;
const TILE = 40;

/** Ignore A briefly after load so a held/double tap doesn't bounce straight out. */
const ACTION_LOCK_MS = 450;

export interface InteriorEnterData {
  buildingId: BuildingId;
  /** World pixels in Town to restore on exit */
  returnX: number;
  returnY: number;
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
  /** Overnight report Board after bed Rest (same Lure C beat as campfire). */
  private beatBoard!: BeatBoard;
  private exitZone!: Phaser.Physics.Arcade.Image;
  private buildingId!: BuildingId;
  private returnX = 0;
  private returnY = 0;
  private actionUnlockAt = 0;
  private maeSprite: Phaser.GameObjects.Image | null = null;
  private maePresent = false;
  private barkeeperSprite: Phaser.GameObjects.Image | null = null;
  private barkeeperPresent = false;
  private smithSprite: Phaser.GameObjects.Image | null = null;
  private smithPresent = false;
  private traderSprite: Phaser.GameObjects.Image | null = null;
  private traderPresent = false;
  private rustSprite: Phaser.GameObjects.Image | null = null;
  private rustPresent = false;
  private calSprite: Phaser.GameObjects.Image | null = null;
  private calPresent = false;
  /** True when a present housed NPC is in bed (toast talk, soft pose). */
  private maeAsleep = false;
  private rustAsleep = false;
  private calAsleep = false;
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
    this.maeSprite = null;
    this.maePresent = false;
    this.barkeeperSprite = null;
    this.barkeeperPresent = false;
    this.smithSprite = null;
    this.smithPresent = false;
    this.traderSprite = null;
    this.traderPresent = false;
    this.rustSprite = null;
    this.rustPresent = false;
    this.calSprite = null;
    this.calPresent = false;
    this.maeAsleep = false;
    this.rustAsleep = false;
    this.calAsleep = false;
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

    const offsetX = Math.max(0, (this.scale.width - MAP_W * TILE) / 2);
    const ox = offsetX;

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const shade =
          (x + y) % 2 === 0 ? interior.floorColor : interior.floorColor - 0x0c0c0c;
        this.add
          .rectangle(
            ox + x * TILE + TILE / 2,
            y * TILE + TILE / 2,
            TILE - 2,
            TILE - 2,
            shade,
          )
          .setStrokeStyle(1, 0x000000, 0.2);
      }
    }

    const doorGx = Math.floor(MAP_W / 2);
    const doorGy = MAP_H - 1;
    const walls = this.physics.add.staticGroup();
    for (let x = 0; x < MAP_W; x++) {
      this.block(walls, ox, x, 0);
      if (x !== doorGx) this.block(walls, ox, x, MAP_H - 1);
    }
    for (let y = 1; y < MAP_H - 1; y++) {
      this.block(walls, ox, 0, y);
      this.block(walls, ox, MAP_W - 1, y);
    }

    for (const prop of interior.props) {
      const px = ox + prop.gx * TILE + TILE / 2;
      const py = prop.gy * TILE + TILE / 2;
      walls
        .create(px, py, "tile-plot")
        .setDisplaySize(TILE - 16, TILE - 16)
        .setVisible(false)
        .refreshBody();
      const visual = this.add
        .rectangle(px, py, TILE - 14, TILE - 14, prop.color)
        .setStrokeStyle(2, 0xf0d9b5, 0.85)
        .setDepth(3);
      // No permanent prop name tags — color blocks only
      if (prop.verb) {
        this.verbProps.push({ verb: prop.verb, x: px, y: py, visual });
      }
    }

    // Temp short room name (Anders clarity) — not Board chrome
    placeTempNameLabel(
      this,
      ox + (MAP_W / 2) * TILE,
      1.2 * TILE,
      TEMP_BUILDING_LABEL[this.buildingId] ?? this.buildingId,
      0,
    );

    this.exitZone = this.physics.add.staticImage(
      ox + doorGx * TILE + TILE / 2,
      doorGy * TILE + TILE / 2,
      "exit",
    );
    this.exitZone.setDisplaySize(28, 28).refreshBody();
    // Door icon only — floating A marks talk / leave when in range

    // Mae: Eve+Night in hut — soft bed sleep (never outdoor sprite then)
    this.maePresent =
      this.buildingId === "maes_hut" && maeIsIndoors(true);
    this.maeAsleep =
      this.maePresent && housedNpcSleepsInBed("mae", true);
    if (this.maePresent) {
      if (this.maeAsleep) {
        const bed = this.spawnBedSleeper(ox, 6, 7, "npc-builder", "Mae");
        this.maeSprite = bed;
      } else {
        const mx = ox + 4 * TILE + TILE / 2;
        const my = 7 * TILE + TILE / 2;
        this.maeSprite = this.add
          .image(mx, my, "npc-builder")
          .setDisplaySize(40, 44)
          .setDepth(8);
        this.attachTempFollowLabel(this.maeSprite, "Mae");
      }
    }

    // Barkeeper: Day+Eve inside Saloon when settled (Day open / Eve closing).
    // Night → campfire mats if unhoused. Busy on site job → outdoors only.
    // Stand slightly behind the bar so Sip (bar prop) and trade stay separate A targets.
    this.barkeeperPresent =
      this.buildingId === "saloon" &&
      GameState.isSpecialistSettled(BARKEEPER_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(BARKEEPER_LURE.id) &&
      residentIsIndoors(true);
    if (this.barkeeperPresent) {
      const bx = ox + 2.5 * TILE + TILE / 2;
      const by = 3.4 * TILE + TILE / 2;
      this.barkeeperSprite = this.add
        .image(bx, by, "npc-builder")
        .setDisplaySize(40, 44)
        .setTint(0xc4a070)
        .setDepth(8);
      this.attachTempFollowLabel(this.barkeeperSprite, "Barkeeper");
    }

    // Smith: Day+Eve inside Workshop at the anvil when settled (not on a job)
    this.smithPresent =
      this.buildingId === "workshop" &&
      GameState.isSpecialistSettled(SMITH_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(SMITH_LURE.id) &&
      residentIsIndoors(true);
    if (this.smithPresent) {
      const sx = ox + 2.5 * TILE + TILE / 2;
      const sy = 4.5 * TILE + TILE / 2;
      this.smithSprite = this.add
        .image(sx, sy, "npc-smith")
        .setDisplaySize(40, 44)
        .setTint(0xa88868)
        .setDepth(8);
      this.attachTempFollowLabel(this.smithSprite, "Smith");
    }

    // Trader: Day+Eve at counter when settled — hide if busy on site job
    this.traderPresent =
      this.buildingId === "trading_post" &&
      GameState.isSpecialistSettled(TRADER_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(TRADER_LURE.id) &&
      residentIsIndoors(true);
    if (this.traderPresent) {
      const tx = ox + 2.5 * TILE + TILE / 2;
      const ty = 4.5 * TILE + TILE / 2;
      this.traderSprite = this.add
        .image(tx, ty, "npc-trader")
        .setDisplaySize(40, 44)
        .setTint(0xb89868)
        .setDepth(8);
      this.attachTempFollowLabel(this.traderSprite, "Trader");
    }

    // WES-144: housed Regulars sleep in cabin beds Eve+Night (not Saloon bar)
    const rustHome = GameState.isRustSettled();
    this.rustPresent =
      this.buildingId === "rusts_cabin" &&
      rustHome &&
      !GameState.isSpecialistBusyOnJob(RUST_LURE.id) &&
      rustRoutineIndoors(true);
    this.rustAsleep = this.rustPresent;
    if (this.rustPresent) {
      this.rustSprite = this.spawnBedSleeper(
        ox,
        2,
        4,
        "npc-rust",
        "Rust",
        0xb89060,
      );
    }

    const calHome = GameState.isCalSettled();
    this.calPresent =
      this.buildingId === "cals_cabin" &&
      calHome &&
      !GameState.isSpecialistBusyOnJob(CAL_LURE.id) &&
      calRoutineIndoors(true);
    this.calAsleep = this.calPresent;
    if (this.calPresent) {
      this.calSprite = this.spawnBedSleeper(
        ox,
        2,
        4,
        "npc-cal",
        "Cal",
        0xa87858,
      );
    }

    // Passers-by: Saloon Eve/Night — housed Regulars are home asleep
    if (this.buildingId === "saloon") {
      this.spawnPassersBy(ox);
    }

    this.player = new Player(
      this,
      ox + doorGx * TILE + TILE / 2,
      (doorGy - 2) * TILE + TILE / 2,
    );
    this.attachTempFollowLabel(this.player, "You");
    this.physics.add.collider(this.player, walls);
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

    this.time.delayedCall(ACTION_LOCK_MS, () => {
      if (this.maeAsleep) {
        this.hud.flash("Mae is asleep");
      } else if (this.maePresent) {
        this.hud.flash(`Mae is home · ${townPeriodLabel()}`);
      } else if (this.buildingId === "maes_hut" && !maeIsIndoors(true)) {
        this.hud.flash("Mae is out. Come back in the evening or at night.");
      } else if (this.rustAsleep) {
        this.hud.flash("Rust is asleep");
      } else if (this.calAsleep) {
        this.hud.flash("Cal is asleep");
      } else if (this.barkeeperPresent) {
        this.hud.flash(
          workplaceIsOperating()
            ? `The barkeeper is behind the bar · ${townPeriodLabel()}`
            : WORKPLACE_CLOSING_TOAST,
        );
      } else if (this.smithPresent) {
        this.hud.flash(
          workplaceIsOperating()
            ? `The smith is at the forge · ${townPeriodLabel()}`
            : WORKPLACE_CLOSING_TOAST,
        );
      } else if (this.traderPresent) {
        this.hud.flash(
          workplaceIsOperating()
            ? `The trader is at the counter · ${townPeriodLabel()}`
            : WORKPLACE_CLOSING_TOAST,
        );
      } else if (
        this.buildingId === "saloon" &&
        GameState.isSpecialistSettled(BARKEEPER_LURE.id) &&
        GameState.isSpecialistBusyOnJob(BARKEEPER_LURE.id)
      ) {
        this.hud.flash("The barkeeper is outside working on an upgrade.");
      } else if (
        this.buildingId === "saloon" &&
        GameState.isSpecialistSettled(BARKEEPER_LURE.id) &&
        !residentIsIndoors(true)
      ) {
        this.hud.flash("The barkeeper is asleep by the campfire.");
      } else if (
        this.buildingId === "workshop" &&
        GameState.isSpecialistSettled(SMITH_LURE.id) &&
        GameState.isSpecialistBusyOnJob(SMITH_LURE.id)
      ) {
        this.hud.flash("The smith is outside working on a building.");
      } else if (
        this.buildingId === "workshop" &&
        GameState.isSpecialistSettled(SMITH_LURE.id) &&
        !residentIsIndoors(true)
      ) {
        this.hud.flash("The smith is asleep by the campfire.");
      } else if (
        this.buildingId === "trading_post" &&
        GameState.isSpecialistSettled(TRADER_LURE.id) &&
        GameState.isSpecialistBusyOnJob(TRADER_LURE.id)
      ) {
        this.hud.flash("The trader is outside working on a building.");
      } else if (
        this.buildingId === "trading_post" &&
        GameState.isSpecialistSettled(TRADER_LURE.id) &&
        !residentIsIndoors(true)
      ) {
        this.hud.flash("The trader is asleep by the campfire.");
      } else if (this.buildingId === "rusts_cabin" && GameState.isRustSettled()) {
        this.hud.flash("Rust is outside.");
      } else if (this.buildingId === "cals_cabin" && GameState.isCalSettled()) {
        this.hud.flash("Cal is outside.");
      } else if (this.buildingId === "homestead") {
        this.hud.flash("Your home. Press A at the bed to rest.");
      } else if (this.passerSprites.length > 0) {
        this.hud.flash("A customer is at the bar…");
      }
    });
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
    const seats: Array<{ gx: number; gy: number }> = [
      { gx: 6.4, gy: 5.2 },
      { gx: 6.8, gy: 4.2 },
    ];
    for (let i = 0; i < count; i++) {
      const seat = seats[i]!;
      const px = ox + seat.gx * TILE + TILE / 2;
      const py = seat.gy * TILE + TILE / 2;
      const sprite = this.add
        .image(px, py, "npc-passer")
        .setDisplaySize(36, 40)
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
      .create(ox + gx * TILE + TILE / 2, gy * TILE + TILE / 2, "tile-wall")
      .setDisplaySize(TILE, TILE)
      .refreshBody();
  }

  private actionReady(): boolean {
    return this.time.now >= this.actionUnlockAt;
  }

  private isNearMae(): boolean {
    if (!this.maePresent || !this.maeSprite) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.maeSprite.x,
      this.maeSprite.y,
    );
    return d < 56;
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

  private isNearRust(): boolean {
    if (!this.rustPresent || !this.rustSprite) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.rustSprite.x,
      this.rustSprite.y,
    );
    return d < 56;
  }

  private isNearCal(): boolean {
    if (!this.calPresent || !this.calSprite) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.calSprite.x,
      this.calSprite.y,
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

    // Talk to Mae indoors before desk / OUT when both are close
    if (this.isNearMae() && this.maeSprite) {
      this.prompt.showAt(this.maeSprite.x, this.maeSprite.y, -42, "talk");
      if (this.controls.consumeAction()) {
        if (this.maeAsleep) {
          this.hud.flash(BED_SLEEP_TALK_TOAST);
          return;
        }
        this.openBuilderTalk();
      }
      return;
    }

    // Bed sleepers: soft toast only — no Regular Board while asleep (WES-144)
    if (this.isNearRust() && this.rustSprite) {
      this.prompt.showAt(this.rustSprite.x, this.rustSprite.y, -28, "talk");
      if (this.controls.consumeAction()) {
        this.prompt.hide();
        if (this.rustAsleep) {
          this.hud.flash(BED_SLEEP_TALK_TOAST);
          return;
        }
        this.rustDialogue.show((result) => {
          if (result === "traded") this.hud.refresh();
        });
      }
      return;
    }
    if (this.isNearCal() && this.calSprite) {
      this.prompt.showAt(this.calSprite.x, this.calSprite.y, -28, "talk");
      if (this.controls.consumeAction()) {
        this.prompt.hide();
        if (this.calAsleep) {
          this.hud.flash(BED_SLEEP_TALK_TOAST);
          return;
        }
        this.calDialogue.show((result) => {
          if (result === "traded") this.hud.refresh();
        });
      }
      return;
    }

    // Barkeeper Board vs Bar Sip: closer target wins so Sip stays reachable
    // on the rail while trade stays on the barkeeper (behind the bar).
    // Soft verbs also cover Homestead bed Rest (floating A only).
    const nearVerb = this.nearestVerbProp();
    const nearBarkeeper = this.isNearBarkeeper() && this.barkeeperSprite;
    if (nearBarkeeper && this.barkeeperSprite) {
      const dBark = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.barkeeperSprite.x,
        this.barkeeperSprite.y,
      );
      const dVerb = nearVerb
        ? Phaser.Math.Distance.Between(
            this.player.x,
            this.player.y,
            nearVerb.x,
            nearVerb.y,
          )
        : Number.POSITIVE_INFINITY;
      if (dBark <= dVerb) {
        this.prompt.showAt(this.barkeeperSprite.x, this.barkeeperSprite.y, -42, "talk");
        if (this.controls.consumeAction()) {
          this.prompt.hide();
          this.barkeeperBoard.show((result) => {
            if (result === "bought") {
              this.hud.flash("Pack updated. Use food and drinks from your backpack.");
            } else if (result === "rewarded") {
              this.hud.flash("Porch lantern hung");
            }
            this.hud.refresh();
          });
        }
        return;
      }
    }

    // Soft verbs (Desk / Shelves / Bar Sip / Bed Rest) — floating A only
    if (nearVerb) {
      this.prompt.showAt(nearVerb.x, nearVerb.y, -36);
      if (this.controls.consumeAction()) {
        this.runSoftVerb(nearVerb);
      }
      return;
    }

    // Smith Board at the anvil (Workshop Eve/Night) — Craft + Tip + Edge
    if (this.isNearSmith() && this.smithSprite) {
      this.prompt.showAt(this.smithSprite.x, this.smithSprite.y, -42, "talk");
      if (this.controls.consumeAction()) {
        this.prompt.hide();
        if (!GameState.canOpenCraftBench()) {
          this.hud.flash("The smith is away. Come back when the Workshop is open.");
          return;
        }
        this.smithBoard.show((result) => {
          if (result === "crafted") {
            this.hud.flash("Tools ready");
            // Soft forge flash — no permanent prop label
            if (this.smithSprite?.active) {
              const spr = this.smithSprite;
              spr.setTintFill(0xf0d9b5);
              this.time.delayedCall(120, () => {
                if (spr.active) spr.clearTint();
              });
            }
          } else if (result === "tipped") {
            this.hud.flash("Smith's tip");
          } else if (result === "edged") {
            this.hud.flash("Sharpened");
          }
          this.hud.refresh();
        });
      }
      return;
    }

    // Trader shop Board at the counter (Trading Post Eve) — WES-98
    if (this.isNearTrader() && this.traderSprite) {
      this.prompt.showAt(this.traderSprite.x, this.traderSprite.y, -42, "talk");
      if (this.controls.consumeAction()) {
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
      }
      return;
    }

    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.exitZone.x,
      this.exitZone.y,
    );
    const close = dist < 44;
    if (close) {
      this.prompt.showAt(this.exitZone.x, this.exitZone.y, -34, "enter");
      if (this.controls.consumeAction()) {
        this.leaveToTown();
      }
    } else {
      this.prompt.hide();
      this.controls.consumeAction();
    }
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

  private runSoftVerb(prop: VerbProp): void {
    this.pulseProp(prop.visual);
    if (prop.verb === "browse") {
      this.hud.openPack();
      this.hud.flash(stashBrowseToast(), 2200, { keepPanel: true });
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
  private pulseProp(visual: Phaser.GameObjects.Rectangle): void {
    this.tweens.killTweensOf(visual);
    const base = visual.fillColor;
    visual.setFillStyle(Theme.accent, 1);
    this.tweens.add({
      targets: visual,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 140,
      yoyo: true,
      ease: "Sine.easeOut",
      onComplete: () => {
        visual.setScale(1);
        visual.setFillStyle(base, 1);
      },
    });
  }

  private openBuilderTalk(): void {
    this.prompt.hide();
    GameState.markCoachMae();
    if (GameState.data.tutorial.firstForestReturn) {
      GameState.markCoachReturnMae();
    }
    const advice = buildAdvice();
    // Tear-down sorts by town tile — interior pixels aren't the yard grid
    const host = GameState.data.placements.find(
      (p) => p.buildingId === this.buildingId,
    );
    const playerGx =
      host?.gx ?? Math.floor(this.returnX / TOWN_TILE);
    const playerGy =
      host?.gy ?? Math.floor(this.returnY / TOWN_TILE);
    this.dialogue.show(
      advice,
      (result) => {
        if (result === "build") {
          GameState.markCoachReturnMae();
          this.prompt.destroy();
          this.controls.destroy();
          this.dialogue.destroy();
          this.rustDialogue.destroy();
          this.calDialogue.destroy();
          this.barkeeperBoard.destroy();
          this.traderBoard.destroy();
          this.smithBoard.destroy();
          this.restMenu.destroy();
          this.beatBoard.destroy();
          this.scene.start("Build");
          return;
        }
        if (result === "upgrade") {
          // Mats handed over indoors — toast then yard so scaffold reads
          const job = GameState.data.lure.jobs.find(
            (j) => j.kind === "upgrade" || isUpgradeRecipeId(j.recipeId),
          );
          const recipe = job ? upgradeById(job.recipeId) : null;
          this.hud.flash(recipe?.raisingToast ?? "Upgrade in progress…");
          this.time.delayedCall(450, () => this.leaveToTown());
          return;
        }
        if (result === "demolish") {
          // Soft sell-back can remove this hut — leave before Interior dangles
          const toast = this.dialogue.consumeDemolishToast();
          if (toast) this.hud.flash(toast);
          this.time.delayedCall(450, () => this.leaveToTown());
        }
      },
      { playerGx, playerGy },
    );
  }

  private leaveToTown(): void {
    this.prompt.destroy();
    this.controls.destroy();
    this.dialogue.destroy();
    this.rustDialogue.destroy();
    this.calDialogue.destroy();
    this.barkeeperBoard.destroy();
    this.traderBoard.destroy();
    this.smithBoard.destroy();
    this.restMenu.destroy();
    this.beatBoard.destroy();
    this.scene.start("Town", {
      spawnX: this.returnX,
      spawnY: this.returnY,
      skipHeal: true,
    });
  }
}
