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
import { Hud } from "../ui/Hud";

const TILE = 48;
const MAP_W = 7;
const MAP_H = 6;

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

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const shade =
          (x + y) % 2 === 0 ? interior.floorColor : interior.floorColor - 0x101010;
        this.add
          .rectangle(
            x * TILE + TILE / 2,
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
      this.block(walls, x, 0);
      if (x !== doorGx) this.block(walls, x, MAP_H - 1);
    }
    for (let y = 1; y < MAP_H - 1; y++) {
      this.block(walls, 0, y);
      this.block(walls, MAP_W - 1, y);
    }

    for (const prop of interior.props) {
      const px = prop.gx * TILE + TILE / 2;
      const py = prop.gy * TILE + TILE / 2;
      this.add
        .rectangle(px, py, TILE - 14, TILE - 14, prop.color)
        .setStrokeStyle(2, 0xf0d9b5, 0.55)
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

    this.add
      .text(MAP_W * TILE * 0.5, 10, interior.title, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#f0d9b5",
        backgroundColor: "#00000066",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(20)
      .setScrollFactor(0);

    this.add
      .text(MAP_W * TILE * 0.5, 32, interior.blurb, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#d4c4a0",
        backgroundColor: "#00000055",
        padding: { x: 6, y: 2 },
        wordWrap: { width: MAP_W * TILE - 24 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setDepth(20)
      .setScrollFactor(0);

    this.exitZone = this.physics.add.staticImage(
      doorGx * TILE + TILE / 2,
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

    this.player = new Player(
      this,
      doorGx * TILE + TILE / 2,
      (doorGy - 1) * TILE + TILE / 2,
    );
    this.physics.add.collider(this.player, walls);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);

    this.controls = new TouchControls(this);
    this.hud = new Hud(this, "Stick to look around · A at OUT to leave");

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    this.hud.flash(`Inside: ${interior.title}`);
  }

  private block(
    walls: Phaser.Physics.Arcade.StaticGroup,
    gx: number,
    gy: number,
  ): void {
    walls
      .create(gx * TILE + TILE / 2, gy * TILE + TILE / 2, "tile-wall")
      .setDisplaySize(TILE, TILE)
      .refreshBody();
  }

  update(): void {
    this.player.move(this.controls.getMoveVector());
    this.hud.refresh();

    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.exitZone.x,
      this.exitZone.y,
    );
    const close = dist < 52;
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
