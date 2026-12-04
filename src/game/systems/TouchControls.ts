/**
 * Drag-arrow move + smaller A (right).
 *
 * Per UI brief (docs/design/fullscreen-drag-move-ui.md):
 * - No fixed left stick base/knob — pointer down on left ~55% starts a drag.
 * - While dragging, a faint brass chevron (Theme.accent stroke) points the way.
 * - A sits in the corner at ~34–36r with an invisible thumb pad ≥44.
 *
 * StickState API unchanged so Player / scenes stay dumb.
 * Keyboard WASD / arrows stay for desktop smoke.
 */

import Phaser from "phaser";
import { Fonts, Theme } from "../ui/theme";
import { HUD_SAFE_TOP } from "../ui/Hud";

export interface StickState {
  x: number; // -1..1
  y: number;
  active: boolean;
}

/** CSS env(safe-area-inset-*) so A / drag chrome clear notches & home bars. */
function readSafeInsets(): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  if (typeof document === "undefined") {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;" +
    "padding:env(safe-area-inset-top) env(safe-area-inset-right) " +
    "env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(probe);
  const s = getComputedStyle(probe);
  const insets = {
    top: parseFloat(s.paddingTop) || 0,
    right: parseFloat(s.paddingRight) || 0,
    bottom: parseFloat(s.paddingBottom) || 0,
    left: parseFloat(s.paddingLeft) || 0,
  };
  probe.remove();
  return insets;
}

export class TouchControls {
  private scene: Phaser.Scene;
  private actionBtn!: Phaser.GameObjects.Arc;
  private actionLabel!: Phaser.GameObjects.Text;
  /** Faint chevron — visible only while a move-drag is active. */
  private dirArrow!: Phaser.GameObjects.Graphics;
  private dragOrigin = new Phaser.Math.Vector2();
  private pointerId: number | null = null;
  /** Pixels of drag before movement engages (avoids jitter taps). */
  private readonly deadZone = 10;
  /** Distance that maps to full stick magnitude / max arrow length. */
  private readonly fullMag = 56;
  /** Drawn A radius (~34–36). Invisible hit pad brings thumb target ≥44. */
  private readonly actionRadius = 35;
  private readonly actionHitPad = 10;
  /** Left portion of the play area that starts move-drags (brief: ~55%). */
  private readonly moveZoneFrac = 0.55;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<string, Phaser.Input.Keyboard.Key>;
  private onResize?: () => void;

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
    const depth = 1000;

    this.dirArrow = this.scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(depth)
      .setVisible(false);

    const { ax, ay } = this.actionAnchor();
    // Arc hit-testing is centered on the circle — reliable for thumbs
    this.actionBtn = this.scene.add
      .circle(ax, ay, this.actionRadius, Theme.panelRaised, 0.92)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(depth)
      .setInteractive(
        new Phaser.Geom.Circle(0, 0, this.actionRadius + this.actionHitPad),
        Phaser.Geom.Circle.Contains,
      );

    this.actionLabel = this.scene.add
      .text(ax, ay, "A", {
        fontFamily: Fonts.display,
        fontSize: "19px",
        color: Theme.ink,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(depth + 1);
  }

  /** Brief: nudge into corner ~width-64 / height-64 (+ safe-area). */
  private actionAnchor(): { ax: number; ay: number } {
    const { width, height } = this.scene.scale;
    const inset = readSafeInsets();
    return {
      ax: width - 64 - inset.right,
      ay: height - 64 - inset.bottom,
    };
  }

  private layoutAction(): void {
    const { ax, ay } = this.actionAnchor();
    this.actionBtn.setPosition(ax, ay);
    this.actionLabel.setPosition(ax, ay);
  }

  private setActionPressedVisual(pressed: boolean): void {
    if (pressed) {
      this.actionBtn.setFillStyle(Theme.accent, 1);
      this.actionLabel.setColor(Theme.bgCss);
      this.actionBtn.setScale(0.92);
      this.actionLabel.setScale(0.92);
    } else {
      this.actionBtn.setFillStyle(Theme.panelRaised, 0.92);
      this.actionLabel.setColor(Theme.ink);
      this.actionBtn.setScale(1);
      this.actionLabel.setScale(1);
    }
  }

  private bind(): void {
    this.onResize = () => this.layoutAction();
    this.scene.scale.on("resize", this.onResize);

    this.scene.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const { width } = this.scene.scale;
      const hudTop = HUD_SAFE_TOP + readSafeInsets().top;
      // Leave the top HUD band alone (backpack / DEBUG / inventory)
      if (p.y < hudTop) return;
      // A owns the right corner — don't steal its taps into a move-drag
      if (this.hitAction(p.x, p.y)) return;
      // Move gesture only from the left ~55% (right side stays free for A)
      if (p.x >= width * this.moveZoneFrac) return;
      if (this.pointerId !== null) return;
      this.pointerId = p.id;
      this.stick.active = true;
      this.dragOrigin.set(p.x, p.y);
      this.stick.x = 0;
      this.stick.y = 0;
      this.dirArrow.clear();
      this.dirArrow.setVisible(false);
    });

    this.scene.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId && this.stick.active) {
        this.updateDrag(p.x, p.y);
      }
    });

    this.scene.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) {
        this.endDrag();
      }
    });
    this.scene.input.on("pointerupoutside", (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) {
        this.endDrag();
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

  private hitAction(x: number, y: number): boolean {
    const dx = x - this.actionBtn.x;
    const dy = y - this.actionBtn.y;
    const r = this.actionRadius + this.actionHitPad;
    return dx * dx + dy * dy <= r * r;
  }

  private endDrag(): void {
    this.pointerId = null;
    this.stick.active = false;
    this.stick.x = 0;
    this.stick.y = 0;
    this.dirArrow.clear();
    this.dirArrow.setVisible(false);
  }

  private updateDrag(px: number, py: number): void {
    const dx = px - this.dragOrigin.x;
    const dy = py - this.dragOrigin.y;
    const len = Math.sqrt(dx * dx + dy * dy);

    if (len < this.deadZone) {
      this.stick.x = 0;
      this.stick.y = 0;
      this.dirArrow.clear();
      this.dirArrow.setVisible(false);
      return;
    }

    const clamped = Math.min(len, this.fullMag);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    this.stick.x = nx / this.fullMag;
    this.stick.y = ny / this.fullMag;
    this.drawDirArrow(Math.atan2(ny, nx), clamped);
  }

  /**
   * Soft brass/cream chevron from origin toward drag.
   * Length grows with drag, capped at fullMag (~48–56). Accent stroke + low fill.
   */
  private drawDirArrow(angle: number, length: number): void {
    const g = this.dirArrow;
    g.clear();
    g.setVisible(true);
    g.setPosition(this.dragOrigin.x, this.dragOrigin.y);
    g.setRotation(angle);

    const tip = Math.max(22, length * 0.9);
    const half = 9 + (tip / this.fullMag) * 3;
    const base = 4;

    // Low cream fill so tiles stay readable under the chrome
    g.fillStyle(0xf3e6d0, 0.28);
    g.lineStyle(2, Theme.accent, 0.55);
    g.beginPath();
    g.moveTo(tip, 0);
    g.lineTo(base, -half);
    g.lineTo(base + 5, 0);
    g.lineTo(base, half);
    g.closePath();
    g.fillPath();
    g.strokePath();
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
    if (this.onResize) {
      this.scene.scale.off("resize", this.onResize);
      this.onResize = undefined;
    }
    this.dirArrow.destroy();
    this.actionBtn.destroy();
    this.actionLabel.destroy();
  }
}
