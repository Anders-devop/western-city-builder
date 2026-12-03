/**
 * Stub indoor room for enterable town buildings.
 * Walk around a few props, press A at the OUT door to return to Dustwell.
 * Mae's hut: evenings/nights she is here (talk / Build); daytime the room is empty.
 */

import Phaser from "phaser";
import type { BuildingId } from "../data/buildings";
import { getInterior } from "../data/interiors";
import { GameState } from "../GameState";
import { Player } from "../entities/Player";
import { buildAdvice } from "../systems/buildAdvisor";
import {
  getTownPeriodLook,
  interiorWashAlpha,
  maeIsIndoors,
  PERIOD_OVERLAY_DEPTH,
  TOWN_PERIOD_TRANSITION_MS,
  townPeriodLabel,
  type TownPeriod,
} from "../systems/townTime";
import { TouchControls } from "../systems/TouchControls";
import { Hud, HUD_SAFE_TOP } from "../ui/Hud";
import { NpcDialogue } from "../ui/NpcDialogue";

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
  private dialogue!: NpcDialogue;
  private exitZone!: Phaser.Physics.Arcade.Image;
  private buildingId!: BuildingId;
  private returnX = 0;
  private returnY = 0;
  private nearExit = false;
  private actionUnlockAt = 0;
  private maeSprite: Phaser.GameObjects.Image | null = null;
  private maePresent = false;
  private nearMae = false;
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
    this.nearMae = false;
    this.nearExit = false;
  }

  create(): void {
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
    this.nearExit = false;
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
      this.add
        .rectangle(px, py, TILE - 14, TILE - 14, prop.color)
        .setStrokeStyle(2, 0xf0d9b5, 0.85)
        .setDepth(3);
      // No permanent prop name tags — color blocks only
    }

    this.add
      .text(this.scale.width * 0.5, HUD_SAFE_TOP + 4, interior.title, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#f0d9b5",
        backgroundColor: "#00000088",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(20)
      .setScrollFactor(0);

    const blurb =
      this.buildingId === "maes_hut" && !maeIsIndoors(true)
        ? "Mae is out working the yard. Come back evening or night."
        : interior.blurb;

    this.add
      .text(this.scale.width * 0.5, HUD_SAFE_TOP + 28, blurb, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#d4c4a0",
        backgroundColor: "#00000077",
        padding: { x: 6, y: 2 },
        wordWrap: { width: this.scale.width - 24 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setDepth(20)
      .setScrollFactor(0);

    this.exitZone = this.physics.add.staticImage(
      ox + doorGx * TILE + TILE / 2,
      doorGy * TILE + TILE / 2,
      "exit",
    );
    this.exitZone.setDisplaySize(28, 28).refreshBody();
    this.add
      .text(this.exitZone.x, this.exitZone.y - 20, "OUT", {
        fontSize: "12px",
        color: "#fff",
        backgroundColor: "#00000088",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(5);

    // Mae is only in the hut evenings/nights (never outdoor sprite then)
    this.maePresent =
      this.buildingId === "maes_hut" && maeIsIndoors(true);
    if (this.maePresent) {
      const mx = ox + 4 * TILE + TILE / 2;
      const my = 7 * TILE + TILE / 2;
      this.maeSprite = this.add
        .image(mx, my, "npc-builder")
        .setDisplaySize(40, 44)
        .setDepth(8);
      this.add
        .text(mx, my - 28, "Mae", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: "#f0d9b5",
          backgroundColor: "#00000088",
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(9);
    }

    this.player = new Player(
      this,
      ox + doorGx * TILE + TILE / 2,
      (doorGy - 2) * TILE + TILE / 2,
    );
    this.physics.add.collider(this.player, walls);
    this.physics.world.setBounds(0, 0, this.scale.width, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);

    this.controls = new TouchControls(this);
    const hint = this.maePresent
      ? "Stick to move · A near Mae to talk · OUT to leave"
      : "Stick to look around · A at OUT to leave";
    this.hud = new Hud(this, hint);
    this.dialogue = new NpcDialogue(this);

    // D5: soft indoor wash under HUD/stick (no sky strip indoors)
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

    this.cameras.main.setBounds(0, 0, this.scale.width, MAP_H * TILE);
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    this.time.delayedCall(ACTION_LOCK_MS, () => {
      const who = this.maePresent
        ? `Mae is home · ${townPeriodLabel()}`
        : `Inside: ${interior.title}`;
      this.hud.flash(who);
    });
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

  update(): void {
    this.refreshPeriodWash();

    const talking = this.dialogue.isOpen();
    if (talking) {
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.controls.consumeAction();
      return;
    }

    this.player.move(this.controls.getMoveVector());
    this.hud.refresh();

    if (!this.actionReady()) {
      this.controls.consumeAction();
      return;
    }

    // Talk to Mae indoors before the OUT prompt when both are close
    if (this.isNearMae()) {
      if (!this.nearMae) {
        this.nearMae = true;
        this.nearExit = false;
        this.hud.setHint("Press A to talk to Foreman Mae");
      }
      if (this.controls.consumeAction()) {
        this.openBuilderTalk();
      }
      return;
    }
    this.nearMae = false;

    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.exitZone.x,
      this.exitZone.y,
    );
    const close = dist < 44;
    if (close) {
      if (!this.nearExit) {
        this.nearExit = true;
        this.hud.setHint("Press A to return to town");
      }
      if (this.controls.consumeAction()) {
        this.leaveToTown();
      }
    } else {
      if (this.nearExit) {
        this.nearExit = false;
        this.hud.setHint(
          this.maePresent
            ? "Stick to move · A near Mae to talk · OUT to leave"
            : "Stick to look around · A at OUT to leave",
        );
      }
      this.controls.consumeAction();
    }
  }

  private openBuilderTalk(): void {
    // D2: indoor Mae talk also clears coach #1 / #3
    GameState.markCoachMae();
    if (GameState.data.tutorial.firstForestReturn) {
      GameState.markCoachReturnMae();
    }
    const advice = buildAdvice();
    this.dialogue.show(advice, (result) => {
      if (result === "build") {
        GameState.markCoachReturnMae();
        this.controls.destroy();
        this.dialogue.destroy();
        this.scene.start("Build");
      } else {
        this.nearMae = false;
        this.hud.setHint(
          this.maePresent
            ? "Stick to move · A near Mae to talk · OUT to leave"
            : "Stick to look around · A at OUT to leave",
        );
      }
    });
  }

  private leaveToTown(): void {
    this.controls.destroy();
    this.dialogue.destroy();
    this.scene.start("Town", {
      spawnX: this.returnX,
      spawnY: this.returnY,
      skipHeal: true,
    });
  }
}
