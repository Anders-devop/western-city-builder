/**
 * D2 — tiny Board "coach scrap": one-time hint near Mae / Forest / return.
 * Not a modal. Soft-skip on tap; success dismiss shrinks toward the target.
 */

import Phaser from "phaser";
import {
  BOARD_RADIUS,
  CONTROLS_CLEAR_BOTTOM,
  Fonts,
  HUD_SAFE_TOP,
  SCREEN_MARGIN,
  Theme,
} from "./theme";

const COACH_DEPTH = 850;
const SCRAP_H = 60;

export type CoachMarkId = "mae" | "forest" | "return";

export interface CoachMarkCopy {
  id: CoachMarkId;
  title: string;
  body: string;
  /** Optional 1-char / short chip (Display font). */
  chip?: string;
}

export class CoachMark {
  private root: Phaser.GameObjects.Container;
  private plate: Phaser.GameObjects.Graphics;
  private titleText: Phaser.GameObjects.Text;
  private bodyText: Phaser.GameObjects.Text;
  private chipText: Phaser.GameObjects.Text;
  private pointer: Phaser.GameObjects.Triangle;
  private hit: Phaser.GameObjects.Rectangle;
  private visible = false;
  private currentId: CoachMarkId | null = null;
  private scrapW: number;
  private onSoftSkip: ((id: CoachMarkId) => void) | null = null;
  private dismissing = false;

  constructor(private scene: Phaser.Scene) {
    this.scrapW = Math.min(220, scene.scale.width - 24);
    this.root = scene.add
      .container(0, 0)
      .setDepth(COACH_DEPTH)
      .setScrollFactor(0)
      .setVisible(false);

    this.plate = scene.add.graphics();
    this.hit = scene.add
      .rectangle(0, 0, this.scrapW, SCRAP_H, 0x000000, 0.001)
      .setInteractive({ useHandCursor: true });
    this.hit.on("pointerdown", () => {
      if (!this.visible || !this.currentId || this.dismissing) return;
      const id = this.currentId;
      this.dismissSoft();
      this.onSoftSkip?.(id);
    });

    this.chipText = scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.display,
        fontSize: "13px",
        color: Theme.accentCss,
      })
      .setOrigin(0.5);

    this.titleText = scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.body,
        fontSize: "12px",
        color: Theme.inkMutedCss,
      })
      .setOrigin(0, 0);

    this.bodyText = scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        wordWrap: { width: this.scrapW - 28 },
      })
      .setOrigin(0, 0);

    this.pointer = scene.add
      .triangle(0, 0, 0, 0, 6, 6, 12, 0, Theme.accent, 1)
      .setOrigin(0.5, 0);

    this.root.add([
      this.plate,
      this.hit,
      this.chipText,
      this.titleText,
      this.bodyText,
      this.pointer,
    ]);
  }

  setSoftSkipHandler(fn: (id: CoachMarkId) => void): void {
    this.onSoftSkip = fn;
  }

  isShowing(): boolean {
    return this.visible;
  }

  current(): CoachMarkId | null {
    return this.currentId;
  }

  /**
   * Show a coach scrap. World target → screen, clamped into the playable
   * band between HUD and stick/A. Pulses once on spawn.
   */
  show(
    copy: CoachMarkCopy,
    worldX: number,
    worldY: number,
    pointerDown = true,
  ): void {
    if (this.dismissing) return;

    this.currentId = copy.id;
    this.visible = true;
    this.root.setVisible(true);
    this.root.setAlpha(1);
    this.root.setScale(1);

    this.drawPlate();
    this.chipText.setText(copy.chip ?? "");
    this.chipText.setVisible(!!copy.chip);
    this.titleText.setText(copy.title);
    this.bodyText.setText(copy.body);

    const padL = copy.chip ? 22 : 12;
    this.chipText.setPosition(-this.scrapW / 2 + 12, -8);
    this.titleText.setPosition(-this.scrapW / 2 + padL, -22);
    this.bodyText.setPosition(-this.scrapW / 2 + padL, -4);
    this.hit.setPosition(0, 0);
    this.pointer.setVisible(pointerDown);

    this.reposition(worldX, worldY);

    // Pulse once on spawn of a fresh mark
    this.scene.tweens.killTweensOf(this.root);
    this.root.setAlpha(0.7);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 400,
      yoyo: true,
      repeat: 1,
      ease: "Sine.easeInOut",
    });
  }

  /** Follow a moving world target without re-pulsing. */
  reposition(worldX: number, worldY: number): void {
    if (!this.visible || this.dismissing) return;
    const cam = this.scene.cameras.main;
    const screenX = worldX - cam.scrollX;
    const screenY = worldY - cam.scrollY;

    let scrapY = screenY - 48;
    if (scrapY - SCRAP_H / 2 < HUD_SAFE_TOP) {
      scrapY = screenY + 52;
      this.pointer.setRotation(Math.PI);
      this.pointer.setPosition(0, -SCRAP_H / 2 - 2);
    } else {
      this.pointer.setRotation(0);
      this.pointer.setPosition(0, SCRAP_H / 2 - 2);
    }

    const halfW = this.scrapW / 2;
    const minX = SCREEN_MARGIN + halfW;
    const maxX = this.scene.scale.width - SCREEN_MARGIN - halfW;
    const minY = HUD_SAFE_TOP + SCRAP_H / 2;
    const maxY =
      this.scene.scale.height - CONTROLS_CLEAR_BOTTOM - SCRAP_H / 2 - 8;
    this.root.setPosition(
      Phaser.Math.Clamp(screenX, minX, maxX),
      Phaser.Math.Clamp(scrapY, minY, maxY),
    );
  }

  /** Success dismiss: shrink toward target then hide (does not set flags). */
  dismissSuccess(towardWorldX?: number, towardWorldY?: number): void {
    if (!this.visible || this.dismissing) {
      this.hideImmediate();
      return;
    }
    this.dismissing = true;
    const cam = this.scene.cameras.main;
    const tx =
      towardWorldX !== undefined
        ? towardWorldX - cam.scrollX
        : this.root.x;
    const ty =
      towardWorldY !== undefined
        ? towardWorldY - cam.scrollY
        : this.root.y;

    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({
      targets: this.root,
      x: tx,
      y: ty,
      scale: 0.6,
      alpha: 0,
      duration: 180,
      onComplete: () => {
        this.hideImmediate();
      },
    });
  }

  /** Soft skip: hide without shrink (flag set by caller). */
  dismissSoft(): void {
    this.scene.tweens.killTweensOf(this.root);
    this.hideImmediate();
  }

  hideImmediate(): void {
    this.visible = false;
    this.dismissing = false;
    this.currentId = null;
    this.root.setVisible(false);
    this.root.setAlpha(1);
    this.root.setScale(1);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy(true);
  }

  private drawPlate(): void {
    const w = this.scrapW;
    const h = SCRAP_H;
    const x = -w / 2;
    const y = -h / 2;
    this.plate.clear();
    this.plate.fillStyle(Theme.panel, 0.94);
    this.plate.fillRoundedRect(x, y, w, h, BOARD_RADIUS);
    this.plate.lineStyle(2, Theme.accent, 1);
    this.plate.strokeRoundedRect(x, y, w, h, BOARD_RADIUS);
    // 4px accent left rail (no nails / no header at this size)
    this.plate.fillStyle(Theme.accent, 1);
    this.plate.fillRect(x, y + 4, 4, h - 8);
  }
}
