/**
 * Thumb-friendly top HUD: HP + backpack button (tap for inventory) + short toasts.
 *
 * Interaction prompts are NOT here — when in range of an A-target, scenes show
 * a floating world-space A via InteractPrompt (no "A · rest" text boxes).
 *
 * D1 Saloon Board: backpack sheet uses shared Board chrome (outer + inset +
 * header + nails). Interactive pieces stay plain GameObjects with
 * scrollFactor(0) — not Containers (Phaser hit-testing drifts with camera).
 */

import Phaser from "phaser";
import { mountDebugPanel } from "../debug/DebugPanel";
import { GameState } from "../GameState";
<<<<<<< HEAD
import {
  MATERIALS,
  materialIconKey,
  type MaterialId,
} from "../data/materials";
=======
import { MATERIALS, type MaterialId } from "../data/materials";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)

/** Screen band reserved for HUD taps so the virtual stick does not steal them. */
export const HUD_SAFE_TOP = 88;

export class Hud {
  private scene: Phaser.Scene;
  private hpText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private barFill!: Phaser.GameObjects.Rectangle;
  private packBadge!: Phaser.GameObjects.Text;
  private panelChrome!: Phaser.GameObjects.Graphics;
  private panelHit!: Phaser.GameObjects.Rectangle;
  private panelTitle!: Phaser.GameObjects.Text;
  private panelCap!: Phaser.GameObjects.Text;
  private panelClose!: Phaser.GameObjects.Text;
  private panelRows: Array<
    Phaser.GameObjects.Image | Phaser.GameObjects.Text
  > = [];
  private panelX = 0;
  private panelY = 0;
  private panelW = 220;
  private panelOpen = false;
  /** Last inventory signature used to build panel rows — skip rebuild if unchanged. */
  private panelInvSig = "";
  private readonly depth = 900;
  /** Clears toast/hint text after a short beat so nothing stays on-screen. */
  private hintClearAt = 0;

  constructor(scene: Phaser.Scene, hint = "") {
    this.scene = scene;
    const pad = SCREEN_MARGIN;

    scene.add
      .rectangle(pad, pad + 8, 140, 14, Theme.bg, 0.85)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(this.depth)
      .setStrokeStyle(1, Theme.inkMuted, 0.5);

    this.barFill = scene.add
      .rectangle(pad + 2, pad + 8, 136, 10, Theme.danger, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 1);

    this.hpText = scene.add
      .text(pad + 148, pad, "", {
        fontFamily: Fonts.body,
        fontSize: "14px",
        color: Theme.ink,
      })
      .setScrollFactor(0)
      .setDepth(this.depth);

    this.makePackButton(pad + 22, pad + 48);
    this.makeInventoryPanel(pad, pad + 72);

    // Toast-only line (right of pack). Starts empty — never a permanent banner.
    this.hintText = scene.add
      .text(pad + 52, pad + 30, hint, {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        backgroundColor: "#1A141099",
        padding: { x: 6, y: 3 },
        wordWrap: { width: scene.scale.width - pad - 64 },
      })
      .setScrollFactor(0)
      .setDepth(this.depth);

    if (hint) {
      // Rare constructor toast — auto-clear so it never sticks
      this.flash(hint, 2200);
    }

    this.refresh();

    // Removable DEBUG cheats — delete DebugPanel.ts + this call to remove
    mountDebugPanel(scene, {
      onRefresh: () => this.refresh(),
      onFlash: (msg) => this.flash(msg),
    });
  }

  private makePackButton(cx: number, cy: number): void {
    const bg = this.scene.add
      .rectangle(cx, cy, 44, 44, Theme.panelRaised, 0.95)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(this.depth + 2)
      .setInteractive({ useHandCursor: true });

    this.scene.add
      .image(cx, cy - 2, "icon-backpack")
      .setDisplaySize(28, 28)
      .setScrollFactor(0)
      .setDepth(this.depth + 3);

    this.packBadge = this.scene.add
      .text(cx + 14, cy + 14, "", {
        fontFamily: Fonts.body,
        fontSize: "10px",
        color: Theme.ink,
        backgroundColor: "#1A1410aa",
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 4);

    bg.on("pointerdown", () => this.togglePanel());
  }

  private makeInventoryPanel(x: number, y: number): void {
<<<<<<< HEAD
    const width = Math.min(220, this.scene.scale.width - 24);
    const height = 188;
    this.panelX = x;
    this.panelY = y;
    this.panelW = width;
=======
    const width = Math.min(220, this.scene.scale.width - SCREEN_MARGIN * 2);
    const height = 176;
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)

    this.panelChrome = drawBoardChrome(this.scene, {
      x,
      y,
      width,
      height,
      depth: this.depth + 5,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    this.panelChrome.setVisible(false);

    // Invisible hit plate so taps don't fall through to the world
    this.panelHit = this.scene.add
      .rectangle(x, y, width, height, Theme.bg, 0.001)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(this.depth + 5)
      .setInteractive()
      .setVisible(false);

    this.panelTitle = this.scene.add
      .text(x + 14, y + 8, "Backpack", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
      })
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(false);

<<<<<<< HEAD
    this.panelCap = this.scene.add
      .text(x + 10, y + 30, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#c4a574",
=======
    this.panelLines = this.scene.add
      .text(x + 14, y + BOARD_HEADER_H + 10, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        lineSpacing: 4,
        wordWrap: { width: width - 28 },
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
      })
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(false);

    this.panelClose = this.scene.add
      .text(x + width - 14, y + 8, "✕", {
        fontFamily: Fonts.body,
        fontSize: "14px",
        color: Theme.inkMutedCss,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    this.panelClose.on("pointerdown", () => this.setPanelOpen(false));
    this.panelHit.on("pointerdown", () => {
      /* swallow taps so they don't hit the world */
    });
  }

  private togglePanel(): void {
    this.setPanelOpen(!this.panelOpen);
  }

  private setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.panelChrome.setVisible(open);
    this.panelHit.setVisible(open);
    this.panelTitle.setVisible(open);
    this.panelCap.setVisible(open);
    this.panelClose.setVisible(open);
    for (const row of this.panelRows) row.setVisible(open);
    // Keep the floating hint from sitting under the open panel
    this.hintText.setVisible(!open);
    if (open) {
      // Force a rebuild on open so rows match current inventory
      this.panelInvSig = "";
      this.refreshPanelBody();
    }
  }

  private clearPanelRows(): void {
    for (const row of this.panelRows) row.destroy();
    this.panelRows = [];
  }

  /** Stable signature of pack contents — capacity + per-mat counts. */
  private inventorySignature(): string {
    const { inventory } = GameState.data;
    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    const mats = (Object.keys(MATERIALS) as MaterialId[])
      .map((k) => `${k}:${inventory[k] ?? 0}`)
      .join(",");
    return `${used}/${cap}|${mats}`;
  }

  private refreshPanelBody(): void {
    const sig = this.inventorySignature();
    if (sig === this.panelInvSig) return;
    this.panelInvSig = sig;

    const { inventory } = GameState.data;
    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    this.panelCap.setText(`Capacity ${used}/${cap}`);
    this.clearPanelRows();

    const held = (Object.keys(MATERIALS) as MaterialId[]).filter(
      (k) => inventory[k] > 0,
    );
    if (held.length === 0) {
      const empty = this.scene.add
        .text(this.panelX + 10, this.panelY + 52, "Empty — go forage or delve.", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#e8d5b5",
          wordWrap: { width: this.panelW - 20 },
        })
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      this.panelRows.push(empty);
      return;
    }

    let rowY = this.panelY + 50;
    for (const k of held) {
      const icon = this.scene.add
        .image(this.panelX + 18, rowY + 8, materialIconKey(k))
        .setDisplaySize(16, 16)
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      const label = this.scene.add
        .text(this.panelX + 32, rowY, `${MATERIALS[k].name}  ${inventory[k]}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#e8d5b5",
        })
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      this.panelRows.push(icon, label);
      rowY += 20;
    }
  }

  /**
   * Clear the toast line. Kept for call-site compatibility — do NOT use this
   * for "A · …" interaction prompts (those belong on InteractPrompt).
   */
  setHint(text: string): void {
    if (text) {
      // Accidental non-empty calls become short toasts, never sticky labels
      this.flash(text);
      return;
    }
    this.hintClearAt = 0;
    this.scene.tweens.killTweensOf(this.hintText);
    this.hintText.setAlpha(1);
    this.hintText.setText("");
    this.hintText.setVisible(!this.panelOpen);
  }

  /** Short toast — auto-clears so it never sits as a permanent label. */
  flash(message: string, holdMs = 2200): void {
    if (this.panelOpen) this.setPanelOpen(false);
    this.hintText.setVisible(true);
    this.hintText.setAlpha(1);
    this.hintText.setText(message);
    this.hintClearAt = this.scene.time.now + holdMs;
    this.scene.tweens.killTweensOf(this.hintText);
    this.scene.tweens.add({
      targets: this.hintText,
      alpha: 0.35,
      yoyo: true,
      duration: 180,
      repeat: 2,
      onComplete: () => this.hintText.setAlpha(1),
    });
  }

  refresh(): void {
    const { hp, maxHp } = GameState.data;
    const ratio = maxHp > 0 ? hp / maxHp : 0;
    this.barFill.width = Math.max(0, 136 * ratio);
    // Low HP reads dried-blood danger; otherwise brass-warm fill
    this.barFill.setFillStyle(ratio <= 0.3 ? Theme.danger : Theme.accent, 1);
    this.hpText.setText(`HP ${hp}/${maxHp}`);

    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    this.packBadge.setText(`${used}`);
    this.packBadge.setColor(used >= cap ? Theme.dangerCss : Theme.ink);

    if (this.hintClearAt > 0 && this.scene.time.now >= this.hintClearAt) {
      this.hintClearAt = 0;
      this.hintText.setText("");
    }

    if (this.panelOpen) this.refreshPanelBody();
  }
}
