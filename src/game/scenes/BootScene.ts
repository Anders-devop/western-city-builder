/**
 * Boot: load save, generate placeholder textures, jump into Town.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  create(): void {
    GameState.load();
    this.makeTextures();

    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor("#1a1410");

    this.add
      .text(width / 2, height / 2 - 40, "WESTERN CITY BUILDER", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "28px",
        color: "#f0d9b5",
        align: "center",
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height / 2 + 8, "Dusty frontier · rebuild your town", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#a89070",
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height / 2 + 50, "Tap to ride out", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "18px",
        color: "#c4a574",
      })
      .setOrigin(0.5);

    this.input.once("pointerdown", () => {
      this.scene.start("Town");
    });
  }

  private makeTextures(): void {
    // Shared world tiles used by every outdoor / dungeon scene
    const mk = (key: string, color: number, size = 32) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(color, 1);
      g.fillRect(0, 0, size, size);
      g.lineStyle(1, 0x000000, 0.15);
      g.strokeRect(0, 0, size, size);
      g.generateTexture(key, size, size);
      g.destroy();
    };

    mk("tile-dust", 0xb89a6a);
    mk("tile-dirt", 0x8a6e45);
    mk("tile-adobe", 0xc4a574);
    mk("tile-canyon", 0x6b4e3a);
    mk("tile-wall", 0x3d2a1a);
    mk("tile-plot", 0x5a4632);
    mk("tile-forage", 0x9aaf6a);
    mk("pickup", 0xd4c4a0, 16);
    mk("chest", 0xd4a017, 24);
    mk("exit", 0x5ad4a0, 28);
    mk("enemy-coyote", 0x8b5a2b, 28);
    mk("enemy-bandit", 0x6b3030, 28);
  }
}
