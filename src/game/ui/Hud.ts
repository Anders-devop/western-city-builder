/**
 * Thumb-friendly top HUD: HP + backpack button (tap for inventory) + short toasts.
 *
 * Interaction prompts are NOT here — when in range of an A-target, scenes show
 * a floating world-space A via InteractPrompt (no "A · rest" text boxes).
 *
 * Why a backpack button? The old always-on "Pack 29/60: Wood…" line cluttered
 * the screen. Capacity and counts now live in a panel you open on purpose.
 *
 * Interactive HUD pieces are plain GameObjects with scrollFactor(0) — not
 * Containers. Phaser Container hit-testing drifts when the camera scrolls
 * (same reason TouchControls uses a real Arc for the A button).
 */

import Phaser from "phaser";
import { mountDebugPanel } from "../debug/DebugPanel";
import { GameState } from "../GameState";
import {
  MATERIALS,
  materialIconKey,
  type MaterialId,
} from "../data/materials";

/** Screen band reserved for HUD taps so the virtual stick does not steal them. */
export const HUD_SAFE_TOP = 88;

export class Hud {
  private scene: Phaser.Scene;
  private hpText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private barFill!: Phaser.GameObjects.Rectangle;
  private packBadge!: Phaser.GameObjects.Text;
  private panelBg!: Phaser.GameObjects.Rectangle;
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
    const pad = 12;

    scene.add
      .rectangle(pad, pad + 8, 140, 14, 0x1a1410, 0.85)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(this.depth)
      .setStrokeStyle(1, 0xc4a574, 0.5);

    this.barFill = scene.add
      .rectangle(pad + 2, pad + 8, 136, 10, 0xb85c38, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 1);

    this.hpText = scene.add
      .text(pad + 148, pad, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#f0d9b5",
      })
      .setScrollFactor(0)
      .setDepth(this.depth);

    this.makePackButton(pad + 22, pad + 48);
    this.makeInventoryPanel(pad, pad + 72);

    // Toast-only line (right of pack). Starts empty — never a permanent banner.
    this.hintText = scene.add
      .text(pad + 52, pad + 30, hint, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#f0e6d0",
        backgroundColor: "#00000099",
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
      .rectangle(cx, cy, 44, 40, 0x1a1410, 0.9)
      .setStrokeStyle(1, 0xc4a574, 0.7)
      .setScrollFactor(0)
      .setDepth(this.depth + 2)
      .setInteractive({ useHandCursor: true });

    this.scene.add
      .image(cx, cy - 2, "icon-backpack")
      .setDisplaySize(28, 28)
      .setScrollFactor(0)
      .setDepth(this.depth + 3);

    this.packBadge = this.scene.add
      .text(cx + 14, cy + 12, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "10px",
        color: "#f0d9b5",
        backgroundColor: "#000000aa",
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 4);

    bg.on("pointerdown", () => this.togglePanel());
  }

  private makeInventoryPanel(x: number, y: number): void {
    const width = Math.min(220, this.scene.scale.width - 24);
    const height = 188;
    this.panelX = x;
    this.panelY = y;
    this.panelW = width;

    this.panelBg = this.scene.add
      .rectangle(x, y, width, height, 0x1a1410, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0xc4a574, 0.75)
      .setScrollFactor(0)
      .setDepth(this.depth + 5)
      .setInteractive()
      .setVisible(false);

    this.panelTitle = this.scene.add
      .text(x + 10, y + 8, "Backpack", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#f0d9b5",
      })
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(false);

    this.panelCap = this.scene.add
      .text(x + 10, y + 30, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#c4a574",
      })
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(false);

    this.panelClose = this.scene.add
      .text(x + width - 10, y + 8, "✕", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#c4a574",
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    this.panelClose.on("pointerdown", () => this.setPanelOpen(false));
    this.panelBg.on("pointerdown", () => {
      /* swallow taps so they don't hit the world */
    });
  }

  private togglePanel(): void {
    this.setPanelOpen(!this.panelOpen);
  }

  private setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.panelBg.setVisible(open);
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
    this.hpText.setText(`HP ${hp}/${maxHp}`);

    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    this.packBadge.setText(`${used}`);
    this.packBadge.setColor(used >= cap ? "#e8a090" : "#f0d9b5");

    if (this.hintClearAt > 0 && this.scene.time.now >= this.hintClearAt) {
      this.hintClearAt = 0;
      this.hintText.setText("");
    }

    if (this.panelOpen) this.refreshPanelBody();
  }
}
