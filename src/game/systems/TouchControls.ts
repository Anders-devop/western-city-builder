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
import { Theme } from "../ui/theme";
import { drawActionIcon, type ActionKind } from "../ui/actionIcons";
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

/** Icons are drawn ~22px wide; scale to fill the 70px disc. */
const ICON_SCALE = 1.5;

export class TouchControls {
  private scene: Phaser.Scene;
  private actionBtn!: Phaser.GameObjects.Arc;
  private actionIcon!: Phaser.GameObjects.Graphics;
  /** What A would do right now; null = nothing in reach (icon dimmed). */
  private context: ActionKind | null = null;
  private pressedVisual = false;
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
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<string, Phaser.Input.Keyboard.Key>;
  private onResize?: () => void;

  private fireBtn?: Phaser.GameObjects.Arc;
  private fireLabel?: Phaser.GameObjects.Text;
  private fireJust = false;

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
        this.actionBtn = this.scene.add
      .circle(ax, ay, this.actionRadius, Theme.panelRaised, 0.92)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(depth)
      .setInteractive(
        // Hit areas are in the object's local space (origin top-left), so
        // center the circle on the disc. Circle(0,0,…) only covered the
        // top-left corner and made A ignore most taps.
        new Phaser.Geom.Circle(
          this.actionRadius,
          this.actionRadius,
          this.actionRadius + this.actionHitPad,
        ),
        Phaser.Geom.Circle.Contains,
      );

    this.actionIcon = this.scene.add
      .graphics()
      .setPosition(ax, ay)
      .setScrollFactor(0)
      .setScale(ICON_SCALE)
      .setDepth(depth + 1);
    this.redrawIcon();
  }

  /** Switch the A icon: sword (attack), speech bubble (talk), chest (interact). */
  setContext(kind: ActionKind | null): void {
    if (kind === this.context) return;
    this.context = kind;
    this.redrawIcon();
  }

  private redrawIcon(): void {
    const fill = this.pressedVisual ? Theme.bg : Theme.accent;
    const detail = this.pressedVisual ? Theme.accent : Theme.panelRaised;
    drawActionIcon(this.actionIcon, this.context ?? "interact", fill, detail);
    this.actionIcon.setAlpha(this.context ? 1 : 0.45);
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
    this.actionIcon.setPosition(ax, ay);
    this.layoutFire();
  }

  private fireAnchor(): { fx: number; fy: number } {
    const { ax, ay } = this.actionAnchor();
    return { fx: ax - 84, fy: ay - 34 };
  }

  private layoutFire(): void {
    if (!this.fireBtn || !this.fireLabel) return;
    const { fx, fy } = this.fireAnchor();
    this.fireBtn.setPosition(fx, fy);
    this.fireLabel.setPosition(fx, fy);
  }

  /** Revolver fire button (Cave). Shown only when enabled. */
  enableFire(): void {
    if (this.fireBtn) return;
    const { fx, fy } = this.fireAnchor();
    const r = 28;
    this.fireBtn = this.scene.add
      .circle(fx, fy, r, Theme.panelRaised, 0.92)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(1000)
      .setInteractive(
        new Phaser.Geom.Circle(r, r, r + 10),
        Phaser.Geom.Circle.Contains,
      );
    this.fireLabel = this.scene.add
      .text(fx, fy, "", {
        fontFamily: "monospace",
        fontSize: "15px",
        color: "#f3e6d0",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1001);
    this.fireBtn.on("pointerdown", () => {
      this.fireJust = true;
      this.fireBtn?.setScale(0.92);
    });
    const up = () => this.fireBtn?.setScale(1);
    this.fireBtn.on("pointerup", up);
    this.fireBtn.on("pointerout", up);
    this.scene.input.keyboard?.on("keydown-F", () => {
      this.fireJust = true;
    });
  }

  /** Label on the fire button: shots left, or a reload mark. */
  setFireLabel(text: string, dim: boolean): void {
    this.fireLabel?.setText(text);
    this.fireBtn?.setAlpha(dim ? 0.55 : 1);
  }

  consumeFire(): boolean {
    if (this.fireJust) {
      this.fireJust = false;
      return true;
    }
    return false;
  }

  private hitFire(x: number, y: number): boolean {
    if (!this.fireBtn) return false;
    const dx = x - this.fireBtn.x;
    const dy = y - this.fireBtn.y;
    const r = 28 + 10;
    return dx * dx + dy * dy <= r * r;
  }

  private setActionPressedVisual(pressed: boolean): void {
    this.pressedVisual = pressed;
    if (pressed) {
      this.actionBtn.setFillStyle(Theme.accent, 1);
    } else {
      this.actionBtn.setFillStyle(Theme.panelRaised, 0.92);
    }
    const scale = pressed ? 0.92 : 1;
    this.actionBtn.setScale(scale);
    this.actionIcon.setScale(scale * ICON_SCALE);
    this.redrawIcon();
  }

  private bind(): void {
    this.onResize = () => this.layoutAction();
    this.scene.scale.on("resize", this.onResize);

    this.scene.input.on(
      "pointerdown",
      (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const hudTop = HUD_SAFE_TOP + readSafeInsets().top;
      // Leave the top HUD band alone (backpack / DEBUG / inventory)
      if (p.y < hudTop) return;
      // A owns the right corner — don't steal its taps into a move-drag
      if (this.hitAction(p.x, p.y) || this.hitFire(p.x, p.y)) return;
      // Buttons / menus under the finger keep their own taps
      if (over.length > 0) return;
      // Drag-to-move works from anywhere else, including the right side
      // (it used to be left ~55% only, so the bottom-right felt dead).
      if (this.pointerId !== null) return;
      this.pointerId = p.id;
      this.stick.active = true;
      this.dragOrigin.set(p.x, p.y);
      this.stick.x = 0;
      this.stick.y = 0;
      this.dirArrow.clear();
      this.dirArrow.setVisible(false);
      },
    );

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
    this.actionIcon.destroy();
    this.fireBtn?.destroy();
    this.fireLabel?.destroy();
  }
}
