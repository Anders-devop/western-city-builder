/**
 * Virtual stick (left) + action button (right).
 * Works for touch and mouse so desktop testing is easy too.
 *
 * Important: the A button is a real Arc with setInteractive(), not a Container.
 * Container hit-areas in Phaser are easy to offset — thumbs would miss the center.
 *
 * D1 A-button: panelRaised fill, 3px accent stroke, Display letter.
 * Pressed = accent fill + bg letter.
 */

import Phaser from "phaser";
import { Fonts, Theme } from "../ui/theme";
import { HUD_SAFE_TOP } from "../ui/Hud";

export interface StickState {
  x: number; // -1..1
  y: number;
  active: boolean;
}

export class TouchControls {
  private scene: Phaser.Scene;
  private stickBase!: Phaser.GameObjects.Arc;
  private stickKnob!: Phaser.GameObjects.Arc;
  private actionBtn!: Phaser.GameObjects.Arc;
  private actionLabel!: Phaser.GameObjects.Text;
  private stickOrigin = new Phaser.Math.Vector2();
  private pointerId: number | null = null;
  private readonly radius = 56;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<string, Phaser.Input.Keyboard.Key>;

  stick: StickState = { x: 0, y: 0, active: false };
  actionPressed = false;
  /** One-shot edge for interact / attack */
  private actionJust = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.build();
    this.bind();
  }

  private build(): void {
    const { width, height } = this.scene.scale;
    const depth = 1000;

    this.stickOrigin.set(90, height - 90);
    this.stickBase = this.scene.add
      .circle(this.stickOrigin.x, this.stickOrigin.y, this.radius, Theme.bg, 0.45)
      .setScrollFactor(0)
      .setDepth(depth)
      .setStrokeStyle(3, Theme.inkMuted, 0.7);

    this.stickKnob = this.scene.add
      .circle(this.stickOrigin.x, this.stickOrigin.y, 28, Theme.inkMuted, 0.85)
      .setScrollFactor(0)
      .setDepth(depth + 1);

    const ax = width - 90;
    const ay = height - 90;
    // Arc hit-testing is centered on the circle — reliable for thumbs
    // D1: panelRaised + 3px accent rim (~44px touch; 48r keeps thumb room)
    this.actionBtn = this.scene.add
      .circle(ax, ay, 48, Theme.panelRaised, 0.95)
      .setStrokeStyle(3, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(depth)
      .setInteractive({ useHandCursor: true });

    this.actionLabel = this.scene.add
      .text(ax, ay, "A", {
        fontFamily: Fonts.display,
        fontSize: "26px",
        color: Theme.ink,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(depth + 1);
  }

  private setActionPressedVisual(pressed: boolean): void {
    if (pressed) {
      this.actionBtn.setFillStyle(Theme.accent, 1);
      this.actionLabel.setColor(Theme.bgCss);
      this.actionBtn.setScale(0.92);
      this.actionLabel.setScale(0.92);
    } else {
      this.actionBtn.setFillStyle(Theme.panelRaised, 0.95);
      this.actionLabel.setColor(Theme.ink);
      this.actionBtn.setScale(1);
      this.actionLabel.setScale(1);
    }
  }

  private bind(): void {
    this.scene.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const { width } = this.scene.scale;
      // Leave the top HUD band alone (backpack / inventory panel taps)
      if (p.y < HUD_SAFE_TOP) return;
      // Left half drives stick; A button has its own interactive
      if (p.x < width * 0.45 && this.pointerId === null) {
        this.pointerId = p.id;
        this.stick.active = true;
        this.updateStick(p.x, p.y);
      }
    });

    this.scene.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId && this.stick.active) {
        this.updateStick(p.x, p.y);
      }
    });

    this.scene.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) {
        this.pointerId = null;
        this.stick.active = false;
        this.stick.x = 0;
        this.stick.y = 0;
        this.stickKnob.setPosition(this.stickOrigin.x, this.stickOrigin.y);
      }
    });

    this.actionBtn.on("pointerdown", () => {
      this.actionPressed = true;
      this.actionJust = true;
      this.setActionPressedVisual(true);
    });
    this.actionBtn.on("pointerup", () => {
      this.actionPressed = false;
      this.setActionPressedVisual(false);
    });
    this.actionBtn.on("pointerout", () => {
      this.actionPressed = false;
      this.setActionPressedVisual(false);
    });

    const kb = this.scene.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.wasd = kb.addKeys("W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>;
      kb.on("keydown-SPACE", () => {
        this.actionJust = true;
        this.actionPressed = true;
        this.setActionPressedVisual(true);
      });
      kb.on("keyup-SPACE", () => {
        this.actionPressed = false;
        this.setActionPressedVisual(false);
      });
    }
  }

  private updateStick(px: number, py: number): void {
    const dx = px - this.stickOrigin.x;
    const dy = py - this.stickOrigin.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const clamped = Math.min(len, this.radius);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    this.stickKnob.setPosition(this.stickOrigin.x + nx, this.stickOrigin.y + ny);
    this.stick.x = nx / this.radius;
    this.stick.y = ny / this.radius;
  }

  getMoveVector(): Phaser.Math.Vector2 {
    let x = this.stick.x;
    let y = this.stick.y;
    if (this.cursors && this.wasd) {
      if (this.cursors.left.isDown || this.wasd["A"]?.isDown) x -= 1;
      if (this.cursors.right.isDown || this.wasd["D"]?.isDown) x += 1;
      if (this.cursors.up.isDown || this.wasd["W"]?.isDown) y -= 1;
      if (this.cursors.down.isDown || this.wasd["S"]?.isDown) y += 1;
    }
    const v = new Phaser.Math.Vector2(x, y);
    if (v.length() > 1) v.normalize();
    return v;
  }

  consumeAction(): boolean {
    if (this.actionJust) {
      this.actionJust = false;
      return true;
    }
    return false;
  }

  destroy(): void {
    this.stickBase.destroy();
    this.stickKnob.destroy();
    this.actionBtn.destroy();
    this.actionLabel.destroy();
  }
}
