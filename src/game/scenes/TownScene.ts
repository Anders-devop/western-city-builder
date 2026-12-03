/**
 * Town hub: vacant/filled plots, icon gates to Forest / Cave / Build.
 * Returning here heals a little (more with the Well).
 *
 * Labels are icons/signs on purpose — ALL-CAPS world text was too noisy.
 */

import Phaser from "phaser";
import { BUILDINGS } from "../data/buildings";
import { GameState } from "../GameState";
import { Player } from "../entities/Player";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";

const TILE = 52;
const MAP_W = 11;
const MAP_H = 11;

const PORTAL_NAMES: Record<string, string> = {
  forest: "Forest",
  cave: "Cave",
  build: "Build yard",
};

export class TownScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private portals!: Phaser.Physics.Arcade.StaticGroup;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private nearLabel = "";

  constructor() {
    super("Town");
  }

  create(): void {
    GameState.healOnTownReturn();
    this.cameras.main.setBackgroundColor("#2a2118");

    this.walls = this.physics.add.staticGroup();
    this.portals = this.physics.add.staticGroup();

    // Ground
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const key = (x + y) % 2 === 0 ? "tile-dust" : "tile-dirt";
        this.add.image(x * TILE + TILE / 2, y * TILE + TILE / 2, key).setDisplaySize(TILE, TILE);
      }
    }

    // Border fence
    for (let x = 0; x < MAP_W; x++) {
      this.placeWall(x, 0);
      this.placeWall(x, MAP_H - 1);
    }
    for (let y = 1; y < MAP_H - 1; y++) {
      this.placeWall(0, y);
      this.placeWall(MAP_W - 1, y);
    }

    // Building plots — vacant ones get a wooden "Vacant" sign, not "PLOT"
    for (const plot of GameState.data.plots) {
      const px = plot.gx * TILE + TILE / 2;
      const py = plot.gy * TILE + TILE / 2;
      this.add.image(px, py, "tile-plot").setDisplaySize(TILE - 4, TILE - 4).setAlpha(0.85);
      if (plot.buildingId) {
        const def = BUILDINGS[plot.buildingId];
        this.add
          .rectangle(px, py, TILE - 12, TILE - 12, def.color)
          .setStrokeStyle(2, 0xf0d9b5);
        this.add
          .text(px, py, def.name.split(" ")[0]!, {
            fontSize: "11px",
            color: "#fff8e7",
            fontFamily: "Trebuchet MS, sans-serif",
          })
          .setOrigin(0.5);
      } else {
        this.add.image(px, py - 2, "sign-wood").setDisplaySize(36, 36);
        this.add
          .text(px, py - 6, "Vacant", {
            fontSize: "9px",
            color: "#fff8e7",
            fontFamily: "Trebuchet MS, sans-serif",
          })
          .setOrigin(0.5);
      }
    }

    // Title sits in world space below the HUD band
    this.add
      .text(MAP_W * TILE * 0.5, TILE + 8, "Dustwell · Frontier Town", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "16px",
        color: "#f0d9b5",
        backgroundColor: "#00000066",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(5);

    // Icon gates (no FORAGE / DUNGEON / BUILD text floating in the world)
    this.makePortal(2, 9, "forest", 0x5a8f4a, "icon-forest");
    this.makePortal(5, 9, "cave", 0x8b3a2a, "icon-cave");
    this.makePortal(8, 9, "build", 0xd4a017, "icon-hammer");

    this.player = new Player(this, 5.5 * TILE, 5 * TILE);
    this.physics.add.collider(this.player, this.walls);

    this.controls = new TouchControls(this);
    this.hud = new Hud(
      this,
      "Stick to move · A near a gate · Build yard for buildings",
    );

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    // Soft welcome toast with dungeon progress
    const d = GameState.data.dungeon;
    this.hud.flash(
      `Saved. Deepest floor ${d.deepestFloor}. Next run: floor ${d.currentFloor}.`,
    );
  }

  private placeWall(gx: number, gy: number): void {
    const img = this.walls
      .create(gx * TILE + TILE / 2, gy * TILE + TILE / 2, "tile-wall")
      .setDisplaySize(TILE, TILE)
      .refreshBody();
    void img;
  }

  private makePortal(
    gx: number,
    gy: number,
    kind: string,
    color: number,
    iconKey: string,
  ): void {
    const x = gx * TILE + TILE / 2;
    const y = gy * TILE + TILE / 2;
    const zone = this.portals.create(x, y, "tile-adobe") as Phaser.Physics.Arcade.Sprite;
    zone.setDisplaySize(TILE, TILE).setTint(color).refreshBody();
    zone.setData("kind", kind);
    this.add.image(x, y, iconKey).setDisplaySize(34, 34).setDepth(4);
  }

  update(): void {
    const move = this.controls.getMoveVector();
    this.player.move(move);
    this.hud.refresh();

    // Detect nearest portal
    let nearest: Phaser.Physics.Arcade.Sprite | null = null;
    let best = 56;
    this.portals.children.each((child) => {
      const s = child as Phaser.Physics.Arcade.Sprite;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
      if (d < best) {
        best = d;
        nearest = s;
      }
      return true;
    });

    if (nearest) {
      const kind = (nearest as Phaser.Physics.Arcade.Sprite).getData("kind") as string;
      if (this.nearLabel !== kind) {
        this.nearLabel = kind;
        const name = PORTAL_NAMES[kind] ?? kind;
        this.hud.setHint(`Press A to enter ${name}`);
      }
      if (this.controls.consumeAction()) {
        this.leaveTo(kind);
      }
    } else {
      if (this.nearLabel) {
        this.nearLabel = "";
        this.hud.setHint("Stick to move · A near a gate");
      }
      // Eat stray presses so they don't linger into the next scene awkwardly
      this.controls.consumeAction();
    }
  }

  private leaveTo(kind: string): void {
    this.controls.destroy();
    if (kind === "forest") this.scene.start("Forage");
    else if (kind === "cave") this.scene.start("Dungeon");
    else if (kind === "build") this.scene.start("Build");
  }
}
