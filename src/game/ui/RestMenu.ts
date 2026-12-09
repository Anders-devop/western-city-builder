/**
 * Ephemeral campfire / Homestead-bed Rest picker — wake into Day / Evening / Night.
 * Not a permanent HUD label: opens on A, closes on pick / cancel.
 * Result is confirmed with a short Hud toast from the scene.
 */

import Phaser from "phaser";
import {
  townPeriodLabel,
  type TownPeriod,
} from "../systems/townTime";
import {
  BOARD_HEADER_H,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type RestMenuResult = TownPeriod | "cancel";

interface RestOption {
  icon: "day" | "evening" | "night" | "close";
  result: RestMenuResult;
}

const CHOICES: RestOption[] = [
  { icon: "day", result: "day" },
  { icon: "evening", result: "evening" },
  { icon: "night", result: "night" },
];

/** Draw a time-of-day symbol centred on (0,0) inside a ~44px tile. */
function drawSymbol(
  g: Phaser.GameObjects.Graphics,
  kind: RestOption["icon"],
): void {
  if (kind === "day") {
    g.fillStyle(0xf2d27a, 1).fillCircle(0, 0, 8);
    g.lineStyle(2, 0xf2d27a, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.lineBetween(
        Math.cos(a) * 12,
        Math.sin(a) * 12,
        Math.cos(a) * 16,
        Math.sin(a) * 16,
      );
    }
  } else if (kind === "evening") {
    // low sun on the horizon with a few rays
    g.fillStyle(0xe8a050, 1).slice(0, 4, 10, Math.PI, 0, false).fillPath();
    g.lineStyle(2, 0xe8a050, 1);
    for (const a of [-2.4, -1.57, -0.74]) {
      g.lineBetween(
        Math.cos(a) * 13,
        4 + Math.sin(a) * 13,
        Math.cos(a) * 17,
        4 + Math.sin(a) * 17,
      );
    }
    g.fillStyle(0x946c3c, 1).fillRect(-16, 5, 32, 3);
  } else if (kind === "night") {
    g.fillStyle(0xcfd8f0, 1).fillCircle(-2, 0, 11);
    g.fillStyle(0x1f2438, 1).fillCircle(3, -3, 10);
    g.fillStyle(0xf2e8b0, 1).fillCircle(11, -9, 1.5).fillCircle(8, 9, 1);
  } else {
    g.lineStyle(3, 0xc4a574, 1);
    g.lineBetween(-6, -6, 6, 6).lineBetween(6, -6, -6, 6);
  }
}

export class RestMenu {
  private readonly root: Phaser.GameObjects.Container;
  private open = false;
  private onDone: ((result: RestMenuResult) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    const panelW = Math.min(width - SCREEN_MARGIN * 2, 300);
    const panelH = 120;
    const cx = width / 2;
    const cy = Math.min(height * 0.36, height - panelH / 2 - 110);
    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.5)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow — drag-move / world stay frozen while resting */
    });

    const chrome = drawBoardChrome(scene, {
      x: panelX,
      y: panelY,
      width: panelW,
      height: panelH,
      depth: 0,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    chrome.setScrollFactor(0);

    const panelHit = scene.add
      .rectangle(cx, cy, panelW, panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    this.root.add([dim, chrome, panelHit]);

    // Symbols only: morning, evening, night. Tap outside the panel to cancel.
    dim.removeAllListeners("pointerdown");
    dim.on("pointerdown", () => this.finish("cancel"));
    const tileW = 66;
    const startX = cx - tileW;
    const iy = panelY + BOARD_HEADER_H + 40;
    for (let i = 0; i < CHOICES.length; i++) {
      const opt = CHOICES[i]!;
      const tile = scene.add
        .rectangle(startX + i * tileW, iy, 58, 58, Theme.panelRaised, 1)
        .setStrokeStyle(2, 0xc4a574, 0.9)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      const g = scene.add.graphics().setScrollFactor(0);
      g.setPosition(startX + i * tileW, iy);
      drawSymbol(g, opt.icon);
      tile.on("pointerdown", () => this.finish(opt.result));
      this.root.add([tile, g]);
    }
    const close = scene.add
      .rectangle(panelX + panelW - 20, panelY + BOARD_HEADER_H / 2, 26, 22, Theme.panelRaised, 0.001)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    const cg = scene.add.graphics().setScrollFactor(0);
    cg.setPosition(panelX + panelW - 20, panelY + BOARD_HEADER_H / 2);
    drawSymbol(cg, "close");
    close.on("pointerdown", () => this.finish("cancel"));
    this.root.add([close, cg]);
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: (result: RestMenuResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.root.setVisible(true);
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private finish(result: RestMenuResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}

/** Toast helper — keep period wording consistent with DEBUG / sky look. */
export function restWakeToast(
  period: TownPeriod,
  healedTo: number,
  maxHp: number,
  gained: number,
  clearedStatus: string | null,
  dry = false,
): string {
  const dryBit = dry ? " · no water, rested poorly" : "";
  const statusBit = clearedStatus ? ` · cleared ${clearedStatus}` : "";
  const healBit =
    gained > 0 ? ` · HP ${healedTo}/${maxHp} (+${gained})` : ` · HP ${healedTo}/${maxHp}`;
  return `Slept until ${townPeriodLabel(period).toLowerCase()}${healBit}${statusBit}${dryBit}`;
}
