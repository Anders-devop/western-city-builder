/**
 * A6 — Forage risk/bonus Board scrap toast.
 * Same family as D2 coach scraps, but one-line + optional sub; auto-fades.
 * Queue max 1 pending so Forest pressure stays readable on phone.
 */

import Phaser from "phaser";
import { BOARD_RADIUS, Fonts, HUD_SAFE_TOP, Theme } from "./theme";

export type ForageToastSeverity = "risk" | "bonus" | "clear" | "hurt";

export interface ForageToastOpts {
  /** Main line — keep ≤ 6 words. */
  message: string;
  /** Optional tiny subline (Karla 11). */
  sub?: string;
  severity: ForageToastSeverity;
  /** Visible hold before fade (ms). Default 2200. */
  durationMs?: number;
  /** Fade the current toast and show this now (kill/clear reads). */
  interrupt?: boolean;
}

const TOAST_DEPTH = 880;
const FADE_MS = 200;
const IN_MS = 160;

interface QueuedToast {
  opts: ForageToastOpts;
}

export class ForageToast {
  private root: Phaser.GameObjects.Container;
  private plate: Phaser.GameObjects.Graphics;
  private chip: Phaser.GameObjects.Triangle;
  private chipSq: Phaser.GameObjects.Rectangle;
  private mainText: Phaser.GameObjects.Text;
  private subText: Phaser.GameObjects.Text;
  private scrapW: number;
  private showing = false;
  private pending: QueuedToast | null = null;
  private hideTimer?: Phaser.Time.TimerEvent;

  constructor(private scene: Phaser.Scene) {
    this.scrapW = Math.min(260, scene.scale.width - 24);
    this.root = scene.add
      .container(scene.scale.width / 2, HUD_SAFE_TOP + 8)
      .setDepth(TOAST_DEPTH)
      .setScrollFactor(0)
      .setVisible(false)
      .setAlpha(0);

    this.plate = scene.add.graphics();
    this.chip = scene.add
      .triangle(0, 0, 0, 8, 6, 0, 12, 8, Theme.danger, 1)
      .setOrigin(0.5)
      .setVisible(false);
    this.chipSq = scene.add
      .rectangle(0, 0, 8, 8, Theme.accent, 1)
      .setOrigin(0.5)
      .setVisible(false);

    this.mainText = scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
      })
      .setOrigin(0, 0.5);

    this.subText = scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.body,
        fontSize: "11px",
        color: Theme.inkMutedCss,
      })
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.root.add([
      this.plate,
      this.chip,
      this.chipSq,
      this.mainText,
      this.subText,
    ]);
  }

  /**
   * Show a toast. If one is visible, keep at most one pending (latest wins).
   * Non-blocking: no interactive hit area — taps pass to the world.
   * `interrupt` fades the current scrap immediately so clear/hurt can lead.
   */
  show(opts: ForageToastOpts): void {
    if (this.showing) {
      if (opts.interrupt) {
        this.pending = { opts };
        this.fadeOut(true);
        return;
      }
      this.pending = { opts };
      return;
    }
    this.present(opts);
  }

  destroy(): void {
    this.hideTimer?.remove(false);
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy(true);
  }

  private present(opts: ForageToastOpts): void {
    this.showing = true;
    this.pending = null;
    this.hideTimer?.remove(false);
    this.scene.tweens.killTweensOf(this.root);

    const hasSub = Boolean(opts.sub);
    const h = hasSub ? 52 : 44;
    const stroke =
      opts.severity === "clear"
        ? { color: Theme.inkMuted, width: 1 }
        : opts.severity === "bonus"
          ? { color: Theme.accent, width: 2 }
          : { color: Theme.danger, width: 2 };

    this.plate.clear();
    this.plate.fillStyle(Theme.panel, 0.94);
    this.plate.fillRoundedRect(-this.scrapW / 2, -h / 2, this.scrapW, h, BOARD_RADIUS);
    this.plate.lineStyle(stroke.width, stroke.color, 1);
    this.plate.strokeRoundedRect(
      -this.scrapW / 2,
      -h / 2,
      this.scrapW,
      h,
      BOARD_RADIUS,
    );

    const showRiskChip =
      opts.severity === "risk" || opts.severity === "hurt";
    const showBonusChip = opts.severity === "bonus";
    this.chip.setVisible(showRiskChip);
    this.chipSq.setVisible(showBonusChip);
    this.chip.setFillStyle(Theme.danger, 1);
    this.chipSq.setFillStyle(Theme.accent, 1);

    const padL = showRiskChip || showBonusChip ? 22 : 12;
    this.chip.setPosition(-this.scrapW / 2 + 12, hasSub ? -6 : 0);
    this.chipSq.setPosition(-this.scrapW / 2 + 12, hasSub ? -6 : 0);

    this.mainText.setText(opts.message);
    this.mainText.setPosition(-this.scrapW / 2 + padL, hasSub ? -8 : 0);
    this.subText.setVisible(hasSub);
    if (hasSub) {
      this.subText.setText(opts.sub!);
      this.subText.setPosition(-this.scrapW / 2 + padL, 10);
    }

    const baseY = HUD_SAFE_TOP + 8 + h / 2;
    this.root.setPosition(this.scene.scale.width / 2, baseY - 8);
    this.root.setVisible(true);
    this.root.setAlpha(0);

    // Slide down 8px + fade in
    this.scene.tweens.add({
      targets: this.root,
      y: baseY,
      alpha: 1,
      duration: IN_MS,
      ease: "Cubic.easeOut",
      onComplete: () => {
        if (opts.severity === "risk") {
          // Soft alpha pulse once — no screen flash
          this.scene.tweens.add({
            targets: this.root,
            alpha: 0.72,
            duration: 220,
            yoyo: true,
            ease: "Sine.easeInOut",
          });
        }
        if (opts.severity === "hurt") {
          this.scene.tweens.add({
            targets: this.root,
            x: this.scene.scale.width / 2 + 2,
            duration: 40,
            yoyo: true,
            repeat: 3,
            onComplete: () => {
              this.root.setX(this.scene.scale.width / 2);
            },
          });
        }
      },
    });

    const hold = opts.durationMs ?? 2200;
    this.hideTimer = this.scene.time.delayedCall(hold, () => this.fadeOut());
  }

  private fadeOut(fast = false): void {
    this.hideTimer?.remove(false);
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 0,
      duration: fast ? 80 : FADE_MS,
      onComplete: () => {
        this.root.setVisible(false);
        this.showing = false;
        if (this.pending) {
          const next = this.pending;
          this.pending = null;
          this.present(next.opts);
        }
      },
    });
  }
}
