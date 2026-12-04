/**
 * World-space "press A" marker — a small floating A above the nearest
 * interactable. Replaces the old HUD text boxes ("A · rest", "A · talk").
 *
 * Scrolls with the camera (not fixed HUD chrome). Bob + soft pulse so it
 * reads as a prompt without a text label.
 */

import Phaser from "phaser";
import { Fonts } from "./theme";

const DEPTH = 850;
const BOB_PX = 5;
const BOB_MS = 700;

export class InteractPrompt {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly badge: Phaser.GameObjects.Container;
  private readonly disc: Phaser.GameObjects.Arc;
  private bobTween?: Phaser.Tweens.Tween;
  private pulseTween?: Phaser.Tweens.Tween;
  private shown = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.disc = scene.add
      .circle(0, 0, 14, 0xb85c38, 0.95)
      .setStrokeStyle(2, 0xf0d9b5, 0.95);

    const letter = scene.add
      .text(0, 0, "A", {
        fontFamily: Fonts.body,
        fontSize: "16px",
        color: "#fff8e7",
      })
      .setOrigin(0.5);

    // Badge bobs locally; root tracks the world anchor each frame
    this.badge = scene.add.container(0, 0, [this.disc, letter]);
    this.root = scene.add
      .container(0, 0, [this.badge])
      .setDepth(DEPTH)
      .setVisible(false)
      .setAlpha(0);
  }

  /** Place above a world point. `offsetY` lifts the badge (negative = up). */
  showAt(x: number, y: number, offsetY = -34): void {
    this.root.setPosition(x, y + offsetY);

    if (!this.shown) {
      this.shown = true;
      this.root.setVisible(true);
      this.scene.tweens.killTweensOf(this.root);
      this.scene.tweens.add({
        targets: this.root,
        alpha: 1,
        duration: 120,
        ease: "Sine.easeOut",
      });
      this.startMotion();
    }
  }

  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.stopMotion();
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 0,
      duration: 90,
      ease: "Sine.easeIn",
      onComplete: () => {
        if (!this.shown) this.root.setVisible(false);
      },
    });
  }

  destroy(): void {
    this.stopMotion();
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy(true);
  }

  private startMotion(): void {
    this.stopMotion();
    this.badge.setY(0);
    this.disc.setScale(1);
    this.bobTween = this.scene.tweens.add({
      targets: this.badge,
      y: -BOB_PX,
      duration: BOB_MS,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.pulseTween = this.scene.tweens.add({
      targets: this.disc,
      scale: 1.12,
      duration: BOB_MS,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  private stopMotion(): void {
    if (this.bobTween) {
      this.bobTween.stop();
      this.bobTween = undefined;
    }
    if (this.pulseTween) {
      this.pulseTween.stop();
      this.pulseTween = undefined;
    }
    this.badge.setY(0);
    this.disc.setScale(1);
  }
}

/** Lift the badge above a sprite of known display height. */
export function promptOffsetForHeight(displayH: number): number {
  return -(displayH * 0.55 + 18);
}
