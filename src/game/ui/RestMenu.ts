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
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type RestMenuResult = TownPeriod | "cancel";

interface RestOption {
  label: string;
  result: RestMenuResult;
}

const CHOICES: RestOption[] = [
  { label: "Sleep until morning", result: "day" },
  { label: "Sleep until evening", result: "evening" },
  { label: "Sleep until night", result: "night" },
  { label: "Never mind", result: "cancel" },
];

export class RestMenu {
  private readonly root: Phaser.GameObjects.Container;
  private readonly optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: RestMenuResult) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    const panelW = Math.min(width - SCREEN_MARGIN * 2, 300);
    const panelH = 220;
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

    const title = scene.add
      .text(panelX + 14, panelY + 7, "REST", {
        fontFamily: Fonts.display,
        fontSize: "15px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, chrome, panelHit, title]);

    const rowH = 38;
    const firstY = panelY + BOARD_HEADER_H + 18;
    for (let i = 0; i < CHOICES.length; i++) {
      const opt = CHOICES[i]!;
      const t = scene.add
        .text(cx, firstY + i * rowH, opt.label, {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
          backgroundColor: Theme.panelRaisedCss,
          padding: { x: 12, y: 7 },
          align: "center",
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      t.on("pointerdown", () => this.finish(opt.result));
      this.optionTexts.push(t);
      this.root.add(t);
    }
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
): string {
  const statusBit = clearedStatus ? ` · cleared ${clearedStatus}` : "";
  const healBit =
    gained > 0 ? ` · HP ${healedTo}/${maxHp} (+${gained})` : ` · HP ${healedTo}/${maxHp}`;
  return `Slept until ${townPeriodLabel(period).toLowerCase()}${healBit}${statusBit}`;
}
