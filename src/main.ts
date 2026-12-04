/**
 * Entry point — boots Phaser with a phone-tall canvas and our scenes.
 *
 * Why Phaser? Fast 2D top-down, good touch input, ships as a static web app
 * you can open on a phone browser.
 */

import "./style.css";
import Phaser from "phaser";
import { GameState } from "./game/GameState";
import { BootScene } from "./game/scenes/BootScene";
import { TownScene } from "./game/scenes/TownScene";
import { ForageScene } from "./game/scenes/ForageScene";
import { DungeonScene } from "./game/scenes/DungeonScene";
import { BuildScene } from "./game/scenes/BuildScene";
import { InteriorScene } from "./game/scenes/InteriorScene";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game-root",
  backgroundColor: "#1A1410",
  // Portrait phone baseline (D1/D2 acceptance: 390×780); RESIZE fills the
  // real viewport so phones don't get a letterboxed brown control dock.
  width: 390,
  height: 780,
  pixelArt: true,
  physics: {
    default: "arcade",
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scale: {
    mode: Phaser.Scale.RESIZE,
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

const game = new Phaser.Game(config);
// Playtest / Try Live probes (A-priority, scene state) read this from the page.
(window as unknown as { __DUSTWELL__?: Phaser.Game }).__DUSTWELL__ = game;
(
  window as unknown as { __DUSTWELL_STATE__?: typeof GameState }
).__DUSTWELL_STATE__ = GameState;
