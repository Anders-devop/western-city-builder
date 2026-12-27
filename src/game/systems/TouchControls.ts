/**
 * Drag-arrow move + tap-to-interact (no A button).
 *
 * Per UI brief (docs/design/fullscreen-drag-move-ui.md):
 * - No fixed left stick base/knob — pointer down on left ~55% starts a drag.
 * - While dragging, a faint brass chevron (Theme.accent stroke) points the way.
 * - A short tap on the highlighted person/item (the bobbing badge) interacts.
 *   A tap on open ground walks the player there; a drag always wins.
 *
 * StickState API unchanged so Player / scenes stay dumb.
 * Keyboard WASD / arrows stay for desktop smoke.
 */

import Phaser from "phaser";
import { Theme } from "../ui/theme";
import type { ActionKind } from "../ui/actionIcons";
import { HUD_SAFE_TOP } from "../ui/Hud";
import { RevolverCylinder } from "../ui/RevolverCylinder";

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

/** A press that moves less than this (px) and ends within TAP_MS is a tap. */
const TAP_SLOP = 14;
const TAP_MS = 350;
/** Tap-to-walk gives up after this long, or when the player stops making progress. */
const WALK_MAX_MS = 4000;
const WALK_STUCK_MS = 350;
const WALK_ARRIVE_PX = 6;

/** What the tap code needs from the scene's floating prompt. */
export interface TapTargetSource {
  /** True if the world point is on/near the currently highlighted target. */
  hitTest(wx: number, wy: number): boolean;
}

export class TouchControls {
  private scene: Phaser.Scene;
  /** Faint chevron — visible only while a move-drag is active. */
  private dirArrow!: Phaser.GameObjects.Graphics;
  private dragOrigin = new Phaser.Math.Vector2();
  private pointerId: number | null = null;
  /** Pixels of drag before movement engages (avoids jitter taps). */
  private readonly deadZone = 10;
  /** Distance that maps to full stick magnitude / max arrow length. */
  private readonly fullMag = 56;
  private tapWorld: { x: number; y: number; at: number } | null = null;
  private downAt = 0;
  private downX = 0;
  private downY = 0;
  /** Finger that started in the top HUD band (only a tap on a target counts there). */
  private bandPointerId: number | null = null;
  private bandDownX = 0;
  private bandDownY = 0;
  private bandDownAt = 0;
  private tapTargets?: TapTargetSource;
  private playerPos?: () => { x: number; y: number };
  private walkGoal: { x: number; y: number } | null = null;
  private walkStartedAt = 0;
  private walkLastPos = { x: 0, y: 0 };
  private walkLastMoveAt = 0;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<string, Phaser.Input.Keyboard.Key>;
  private onResize?: () => void;

  private fireBtn?: Phaser.GameObjects.Arc;
  private cylinder?: RevolverCylinder;
  private fireJust = false;

  stick: StickState = { x: 0, y: 0, active: false };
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

  }

  /** Kept so the prompt can still announce the verb; no on-screen button now. */
  setContext(_kind: ActionKind | null): void {}

  /** Scene's floating prompt: tapping its target triggers the action. */
  bindTapTargets(src: TapTargetSource): void {
    this.tapTargets = src;
  }

  /** Lets a tap on open ground walk the player there. */
  bindPlayer(getPos: () => { x: number; y: number }): void {
    this.playerPos = getPos;
  }

  /** Bottom-right corner (+ safe area), where the old A button sat. */
  private actionAnchor(): { ax: number; ay: number } {
    const { width, height } = this.scene.scale;
    const inset = readSafeInsets();
    return {
      ax: width - 64 - inset.right,
      ay: height - 64 - inset.bottom,
    };
  }

  private fireAnchor(): { fx: number; fy: number } {
    const { ax, ay } = this.actionAnchor();
    return { fx: ax, fy: ay };
  }

  private layoutFire(): void {
    if (!this.fireBtn || !this.cylinder) return;
    const { fx, fy } = this.fireAnchor();
    this.fireBtn.setPosition(fx, fy);
    this.cylinder.setPosition(fx, fy);
  }

  /** Revolver fire button (Cave). Shown only when enabled. */
  enableFire(): void {
    if (this.fireBtn) return;
    const { fx, fy } = this.fireAnchor();
    const r = 34;
    this.fireBtn = this.scene.add
      .circle(fx, fy, r, Theme.panelRaised, 0.92)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(1000)
      .setInteractive(
        new Phaser.Geom.Circle(r, r, r + 10),
        Phaser.Geom.Circle.Contains,
      );
    this.cylinder = new RevolverCylinder(this.scene, fx, fy);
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

  /** Cylinder on the fire button: rounds loaded, or reload progress (0..1; -1 when not reloading). */
  setFireAmmo(ammo: number, cylinder: number, reloadFrac: number): void {
    this.cylinder?.sync(ammo, cylinder, reloadFrac);
    this.fireBtn?.setAlpha(reloadFrac >= 0 ? 0.55 : 1);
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
    const r = 34 + 10;
    return dx * dx + dy * dy <= r * r;
  }

  private bind(): void {
    this.onResize = () => this.layoutFire();
    this.scene.scale.on("resize", this.onResize);

    this.scene.input.on(
      "pointerdown",
      (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const hudTop = HUD_SAFE_TOP + readSafeInsets().top;
      // Top HUD band (backpack / DEBUG / inventory): no drag or walk here, but
      // a tap on a world target (e.g. the Cave marker scrolled up under the
      // band) still counts. Taps on real HUD buttons keep their own handling.
      if (p.y < hudTop) {
        if (over.length === 0) {
          this.bandPointerId = p.id;
          this.bandDownX = p.x;
          this.bandDownY = p.y;
          this.bandDownAt = this.scene.time.now;
        }
        return;
      }
      // Fire owns the right corner — don't steal its taps into a move-drag
      if (this.hitFire(p.x, p.y)) return;
      // Buttons / menus under the finger keep their own taps
      if (over.length > 0) return;
      // Drag-to-move works from anywhere else, including the right side
      // (it used to be left ~55% only, so the bottom-right felt dead).
      if (this.pointerId !== null) return;
      this.pointerId = p.id;
      this.walkGoal = null;
      this.downAt = this.scene.time.now;
      this.downX = p.x;
      this.downY = p.y;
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
      if (p.id === this.bandPointerId) {
        const moved = Math.hypot(p.x - this.bandDownX, p.y - this.bandDownY);
        const quick = this.scene.time.now - this.bandDownAt <= TAP_MS;
        this.bandPointerId = null;
        if (moved < TAP_SLOP && quick) this.handleBandTap(p);
      }
      if (p.id === this.pointerId) {
        const moved = Math.hypot(p.x - this.downX, p.y - this.downY);
        const quick = this.scene.time.now - this.downAt <= TAP_MS;
        this.endDrag();
        if (moved < TAP_SLOP && quick) this.handleTap(p);
      }
    });
    this.scene.input.on("pointerupoutside", (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) {
        this.endDrag();
      }
    });

    const kb = this.scene.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.wasd = kb.addKeys("W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>;
      kb.on("keydown-SPACE", () => {
        this.actionJust = true;
      });
    }
  }

  /** Tap in the top HUD band: only a world target counts, never a walk. */
  private handleBandTap(p: Phaser.Input.Pointer): void {
    const w = this.scene.cameras.main.getWorldPoint(p.x, p.y);
    if (this.tapTargets?.hitTest(w.x, w.y)) {
      this.tapWorld = { x: w.x, y: w.y, at: this.scene.time.now };
      this.walkGoal = null;
      this.actionJust = true;
    }
  }

  private handleTap(p: Phaser.Input.Pointer): void {
    const cam = this.scene.cameras.main;
    const w = cam.getWorldPoint(p.x, p.y);
    if (this.tapTargets?.hitTest(w.x, w.y)) {
      this.tapWorld = { x: w.x, y: w.y, at: this.scene.time.now };
      this.walkGoal = null;
      this.actionJust = true;
      return;
    }
    // Open ground: walk there (stops on arrival, if blocked, or on a drag).
    if (this.playerPos) {
      const now = this.scene.time.now;
      const pos = this.playerPos();
      this.walkGoal = { x: w.x, y: w.y };
      this.walkStartedAt = now;
      this.walkLastMoveAt = now;
      this.walkLastPos = { x: pos.x, y: pos.y };
    }
  }

  /** Steering vector toward the tap-to-walk goal, or null when not walking. */
  private walkVector(): Phaser.Math.Vector2 | null {
    if (!this.walkGoal || !this.playerPos) return null;
    const now = this.scene.time.now;
    const pos = this.playerPos();
    const dx = this.walkGoal.x - pos.x;
    const dy = this.walkGoal.y - pos.y;
    const dist = Math.hypot(dx, dy);
    if (Math.hypot(pos.x - this.walkLastPos.x, pos.y - this.walkLastPos.y) > 1) {
      this.walkLastPos = { x: pos.x, y: pos.y };
      this.walkLastMoveAt = now;
    }
    if (
      dist <= WALK_ARRIVE_PX ||
      now - this.walkStartedAt > WALK_MAX_MS ||
      now - this.walkLastMoveAt > WALK_STUCK_MS
    ) {
      this.walkGoal = null;
      return null;
    }
    return new Phaser.Math.Vector2(dx / dist, dy / dist);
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
    if (v.lengthSq() === 0) {
      const walk = this.walkVector();
      if (walk) return walk;
    }
    if (v.length() > 1) v.normalize();
    return v;
  }

  /** World point of the tap that triggered the current action (once). */
  takeTapWorld(): { x: number; y: number } | null {
    const t = this.tapWorld;
    this.tapWorld = null;
    if (!t || this.scene.time.now - t.at > 400) return null;
    return t;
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
    this.fireBtn?.destroy();
    this.cylinder?.destroy();
  }
}
