/**
 * Lure C visible beats — short auto-clear Board for finish pops + sleep reports.
 * Not a permanent label: opens briefly, tap or timer dismisses.
 */

import Phaser from "phaser";
import {
  BOARD_HEADER_H,
  CONTROLS_CLEAR_BOTTOM,
  Fonts,
  HUD_SAFE_TOP,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

const BEAT_DEPTH = 1120;
const FADE_MS = 180;
const DEFAULT_HOLD_MS = 3400;
/** Ignore taps briefly so a sticky pointer / Rest confirm doesn't auto-dismiss. */
const DISMISS_GRACE_MS = 450;

export interface BeatBoardShowOpts {
  /** Header strip title (e.g. MORNING / OPEN). */
  title: string;
  /** 1–5 short lines — keep phone-readable. */
  lines: string[];
  /** Visible hold before fade. */
  holdMs?: number;
  /** Soft pop-in scale punch (finish celebration). */
  celebrate?: boolean;
}

export class BeatBoard {
  private readonly root: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text;
  private lineTexts: Phaser.GameObjects.Text[] = [];
  private panelHit: Phaser.GameObjects.Rectangle;
  private open = false;
  private hideTimer?: Phaser.Time.TimerEvent;
  /** Earliest time a tap may dismiss (avoids Rest/A pointer bleed-through). */
  private dismissibleAt = 0;
  private panelW = 280;
  private panelH = 120;
  private panelX = 0;
  private panelY = 0;

  constructor(private scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 300);

    this.root = scene.add
      .container(0, 0)
      .setDepth(BEAT_DEPTH)
      .setScrollFactor(0)
      .setVisible(false)
      .setAlpha(0);

    this.dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.35)
      .setInteractive()
      .setScrollFactor(0);
    this.dim.on("pointerdown", () => this.requestHide());

    this.panelHit = scene.add
      .rectangle(0, 0, this.panelW, this.panelH, Theme.bg, 0.001)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    this.panelHit.on("pointerdown", () => this.requestHide());

    this.titleText = scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.display,
        fontSize: "15px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([this.dim, this.panelHit, this.titleText]);
  }

  isOpen(): boolean {
    return this.open;
  }

  /**
   * Show a short Board. Replaces any open beat.
   * Empty `lines` → no-op (caller should skip).
   */
  show(opts: BeatBoardShowOpts): void {
    const lines = opts.lines.map((l) => l.trim()).filter(Boolean).slice(0, 5);
    if (lines.length === 0) return;

    this.clearLines();
    if (this.chrome) {
      this.chrome.destroy();
      this.chrome = null;
    }
    if (this.hideTimer) {
      this.hideTimer.remove(false);
      this.hideTimer = undefined;
    }
    this.scene.tweens.killTweensOf(this.root);

    const { width, height } = this.scene.scale;
    const lineH = 22;
    this.panelH = BOARD_HEADER_H + 16 + lines.length * lineH + 14;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 300);
    const cx = width / 2;
    const maxCy = height - CONTROLS_CLEAR_BOTTOM - this.panelH / 2 - 8;
    const cy = Math.min(Math.max(HUD_SAFE_TOP + this.panelH / 2 + 12, height * 0.32), maxCy);
    this.panelX = cx - this.panelW / 2;
    this.panelY = cy - this.panelH / 2;

    this.chrome = drawBoardChrome(this.scene, {
      x: this.panelX,
      y: this.panelY,
      width: this.panelW,
      height: this.panelH,
      depth: 0,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.97,
    });
    this.chrome.setScrollFactor(0);
    // Insert chrome under title/lines (after dim)
    this.root.addAt(this.chrome, 1);

    this.panelHit.setPosition(cx, cy);
    this.panelHit.setSize(this.panelW, this.panelH);
    this.panelHit.setDisplaySize(this.panelW, this.panelH);

    this.titleText.setPosition(this.panelX + 14, this.panelY + 7);
    this.titleText.setText(opts.title);

    let y = this.panelY + BOARD_HEADER_H + 12;
    for (const line of lines) {
      const t = this.scene.add
        .text(this.panelX + 14, y, line, {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
          wordWrap: { width: this.panelW - 28 },
        })
        .setOrigin(0, 0)
        .setScrollFactor(0);
      this.lineTexts.push(t);
      this.root.add(t);
      y += lineH;
    }

    this.open = true;
    this.dismissibleAt = this.scene.time.now + DISMISS_GRACE_MS;
    this.root.setVisible(true);
    this.root.setAlpha(0);
    this.root.setScale(opts.celebrate ? 0.86 : 0.94);

    this.scene.tweens.add({
      targets: this.root,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: opts.celebrate ? 220 : FADE_MS,
      ease: opts.celebrate ? "Back.easeOut" : "Sine.easeOut",
    });

    const hold = opts.holdMs ?? DEFAULT_HOLD_MS;
    this.hideTimer = this.scene.time.delayedCall(hold, () => this.hide());
  }

  /** Tap dismiss — ignored during the grace window after open. */
  private requestHide(): void {
    if (!this.open) return;
    if (this.scene.time.now < this.dismissibleAt) return;
    this.hide();
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    if (this.hideTimer) {
      this.hideTimer.remove(false);
      this.hideTimer = undefined;
    }
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 0,
      scaleX: 0.96,
      scaleY: 0.96,
      duration: FADE_MS,
      ease: "Sine.easeIn",
      onComplete: () => {
        this.root.setVisible(false);
        this.clearLines();
        if (this.chrome) {
          this.chrome.destroy();
          this.chrome = null;
        }
      },
    });
  }

  destroy(): void {
    if (this.hideTimer) this.hideTimer.remove(false);
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy(true);
  }

  private clearLines(): void {
    for (const t of this.lineTexts) t.destroy();
    this.lineTexts = [];
  }
}

/**
 * @deprecated Overnight / morning sleep report Board was cut (Anders 2026-12-04).
 * Kept only so older call sites compile during cleanup; do not show after Rest.
 */
export function sleepReportTitle(period: "day" | "evening" | "night"): string {
  switch (period) {
    case "day":
      return "MORNING";
    case "evening":
      return "DUSK";
    case "night":
      return "NIGHT";
  }
}

/** Tiny brass ring burst at a world point (finish / stage pop — no text). */
export function playWorldBeatBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number = Theme.accent,
): void {
  const ring = scene.add
    .circle(x, y, 10, color, 0)
    .setStrokeStyle(3, color, 0.95)
    .setDepth(40);
  const flash = scene.add.circle(x, y, 18, color, 0.45).setDepth(39);
  // Stay on the world cam — UI cam would show an unzoomed twin (same dual-cam bug as NPCs)
  const ui = scene.cameras.getCamera("ui");
  if (ui) {
    ring.cameraFilter |= ui.id;
    flash.cameraFilter |= ui.id;
  }
  scene.tweens.add({
    targets: ring,
    scale: 4.2,
    alpha: 0,
    duration: 520,
    ease: "Cubic.easeOut",
    onComplete: () => ring.destroy(),
  });
  scene.tweens.add({
    targets: flash,
    alpha: 0,
    scale: 1.6,
    duration: 280,
    ease: "Sine.easeOut",
    onComplete: () => flash.destroy(),
  });
}
