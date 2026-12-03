/**
 * Stub indoor room for enterable town buildings.
 * Walk around a few props, press A at the OUT door to return to Dustwell.
 *
 * Why a separate scene (not BuildScene)? Keeps placement/rotate work untouched
 * and matches Forest/Cave portal style: leave town → short scene → come back.
 */

import Phaser from "phaser";
import type { BuildingId } from "../data/buildings";
import { getInterior } from "../data/interiors";
import { Player } from "../entities/Player";
import { TouchControls } from "../systems/TouchControls";
import { Hud, HUD_SAFE_TOP } from "../ui/Hud";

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
  private exitZone!: Phaser.Physics.Arcade.Image;
  private buildingId!: BuildingId;
  private returnX = 0;
  private returnY = 0;
  private nearExit = false;
  private actionUnlockAt = 0;

  constructor() {
    super("Interior");
  }

  init(data: InteriorEnterData): void {
    this.buildingId = data.buildingId;
    this.returnX = data.returnX;
    this.returnY = data.returnY;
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

    // Offset so the room sits centered in the 390-wide phone canvas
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
      // Invisible collider + stroked rect so props read clearly on dusty floors
      walls
        .create(px, py, "tile-plot")
        .setDisplaySize(TILE - 16, TILE - 16)
        .setVisible(false)
        .refreshBody();
      this.add
        .rectangle(px, py, TILE - 14, TILE - 14, prop.color)
        .setStrokeStyle(2, 0xf0d9b5, 0.85)
        .setDepth(3);
      this.add
        .text(px, py, prop.label, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: "#fff8e7",
          align: "center",
        })
        .setOrigin(0.5)
        .setDepth(4);
    }

    // Title sits under the HUD band so HP / pack stay readable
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

    this.add
      .text(this.scale.width * 0.5, HUD_SAFE_TOP + 28, interior.blurb, {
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

    // Spawn two tiles above the door so A isn't already "leave"
    this.player = new Player(
      this,
      ox + doorGx * TILE + TILE / 2,
      (doorGy - 2) * TILE + TILE / 2,
    );
    this.physics.add.collider(this.player, walls);
    this.physics.world.setBounds(0, 0, this.scale.width, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);

    this.controls = new TouchControls(this);
    this.hud = new Hud(this, "Stick to look around · A at OUT to leave");

    this.cameras.main.setBounds(0, 0, this.scale.width, MAP_H * TILE);
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    // Soft flash after lockout so it doesn't fight the leave hint
    this.time.delayedCall(ACTION_LOCK_MS, () => {
      this.hud.flash(`Inside: ${interior.title}`);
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

  update(): void {
    this.player.move(this.controls.getMoveVector());
    this.hud.refresh();

    if (!this.actionReady()) {
      this.controls.consumeAction();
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
        this.hud.setHint("Stick to look around · A at OUT to leave");
      }
      this.controls.consumeAction();
    }
  }

  private leaveToTown(): void {
    this.controls.destroy();
    this.scene.start("Town", {
      spawnX: this.returnX,
      spawnY: this.returnY,
      skipHeal: true,
    });
  }
}
