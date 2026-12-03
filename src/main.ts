/**
 * Entry point — boots Phaser with a phone-tall canvas and our scenes.
 *
 * Why Phaser? Fast 2D top-down, good touch input, ships as a static web app
 * you can open on a phone browser.
 */

import "./style.css";
import Phaser from "phaser";
import { BootScene } from "./game/scenes/BootScene";
import { TownScene } from "./game/scenes/TownScene";
import { ForageScene } from "./game/scenes/ForageScene";
import { DungeonScene } from "./game/scenes/DungeonScene";
import { BuildScene } from "./game/scenes/BuildScene";
import { InteriorScene } from "./game/scenes/InteriorScene";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game-root",
  backgroundColor: "#1a1410",
  // Portrait-ish logical size; Scale.FIT letterboxes on any phone
  width: 390,
  height: 700,
  pixelArt: true,
  physics: {
    default: "arcade",
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 3,
  },
  scene: [
    BootScene,
    TownScene,
    ForageScene,
    DungeonScene,
    BuildScene,
    InteriorScene,
  ],
};

// eslint-disable-next-line no-new
new Phaser.Game(config);
