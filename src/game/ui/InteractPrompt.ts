/**
 * World-space marker above the nearest interactable. Tapping the marker or
 * the thing under it triggers the interaction (there is no A button).
 *
 * Scrolls with the camera (not fixed HUD chrome). Bob + soft pulse so it
 * reads as a prompt without a text label.
 */

import Phaser from "phaser";
import { drawActionIcon, type ActionKind } from "./actionIcons";
import type { TouchControls } from "../systems/TouchControls";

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
  private controls?: TouchControls;
  private readonly icon: Phaser.GameObjects.Graphics;
  private kind: ActionKind | null = null;
  private targetX = 0;
  private targetY = 0;
  private alternates: { x: number; y: number }[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.disc = scene.add
      .circle(0, 0, 14, 0xb85c38, 0.95)
      .setStrokeStyle(2, 0xf0d9b5, 0.95);

    this.icon = scene.add.graphics().setScale(0.7);
    this.setKind("interact");

    // Badge bobs locally; root tracks the world anchor each frame
    this.badge = scene.add.container(0, 0, [this.disc, this.icon]);
    this.root = scene.add
      .container(0, 0, [this.badge])
      .setDepth(DEPTH)
      .setVisible(false)
      .setAlpha(0);
  }

  /** Wire taps on the highlighted target to the controls' action. */
  bindControls(controls: TouchControls): void {
    this.controls = controls;
    controls.bindTapTargets(this);
  }

  private setKind(kind: ActionKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    drawActionIcon(this.icon, kind, 0xfff8e7, 0xb85c38);
  }

  /**
   * Place above a world point. `offsetY` lifts the badge (negative = up).
   * `kind` picks the icon: sword / speech bubble / chest (default).
   */
  showAt(x: number, y: number, offsetY = -34, kind: ActionKind = "interact"): void {
    this.setKind(kind);
    this.controls?.setContext(kind);
    this.targetX = x;
    this.targetY = y;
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

  /** World point on/near the shown target or its badge (generous for thumbs). */
  /** Other in-reach targets (badge points) a tap may also pick. */
  setAlternates(points: { x: number; y: number }[]): void {
    this.alternates = points;
  }

  hitTest(wx: number, wy: number): boolean {
    if (!this.shown) return false;
    if (this.alternates.some((a) => Math.hypot(wx - a.x, wy - a.y) <= 44)) return true;
    return (
      Math.hypot(wx - this.root.x, wy - this.root.y) <= 44 ||
      Math.hypot(wx - this.targetX, wy - this.targetY) <= 44
    );
  }

  hide(): void {
    this.alternates = [];
    this.controls?.setContext(null);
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
