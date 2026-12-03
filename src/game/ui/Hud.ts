/**
 * Thumb-friendly top HUD: HP + backpack button (tap for inventory) + hint line.
 *
 * Why a backpack button? The old always-on "Pack 29/60: Wood…" line cluttered
 * the screen. Capacity and counts now live in a panel you open on purpose.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { MATERIALS, type MaterialId } from "../data/materials";

export class Hud {
  private scene: Phaser.Scene;
  private hpText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private barFill!: Phaser.GameObjects.Rectangle;
  private packBadge!: Phaser.GameObjects.Text;
  private panel!: Phaser.GameObjects.Container;
  private panelLines!: Phaser.GameObjects.Text;
  private panelOpen = false;
  private readonly depth = 900;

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

    this.makePackButton(pad, pad + 28);
    this.panel = this.makeInventoryPanel(pad, pad + 72);
    this.panel.setVisible(false);

    // Sit to the right of the backpack so the icon stays clear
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

    this.refresh();
  }

  private makePackButton(x: number, y: number): Phaser.GameObjects.Container {
    const bg = this.scene.add
      .rectangle(0, 0, 44, 40, 0x1a1410, 0.9)
      .setStrokeStyle(1, 0xc4a574, 0.7)
      .setInteractive({ useHandCursor: true });

    const icon = this.scene.add.image(0, -2, "icon-backpack").setDisplaySize(28, 28);

    this.packBadge = this.scene.add
      .text(14, 12, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "10px",
        color: "#f0d9b5",
        backgroundColor: "#000000aa",
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5);

    const container = this.scene.add
      .container(x + 22, y + 20, [bg, icon, this.packBadge])
      .setScrollFactor(0)
      .setDepth(this.depth + 2);

    bg.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      // Stop the world / joystick from also eating this tap
      pointer.event.stopPropagation?.();
      this.togglePanel();
    });

    return container;
  }

  private makeInventoryPanel(x: number, y: number): Phaser.GameObjects.Container {
    const width = Math.min(220, this.scene.scale.width - 24);
    const bg = this.scene.add
      .rectangle(0, 0, width, 168, 0x1a1410, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0xc4a574, 0.75)
      .setInteractive();

    const title = this.scene.add
      .text(10, 8, "Backpack", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#f0d9b5",
      });

    this.panelLines = this.scene.add
      .text(10, 32, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#e8d5b5",
        lineSpacing: 4,
        wordWrap: { width: width - 20 },
      });

    const closeHint = this.scene.add
      .text(width - 10, 8, "✕", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#c4a574",
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });

    closeHint.on("pointerdown", () => this.setPanelOpen(false));
    bg.on("pointerdown", () => {
      /* swallow taps so they don't hit the world */
    });

    return this.scene.add
      .container(x, y, [bg, title, this.panelLines, closeHint])
      .setScrollFactor(0)
      .setDepth(this.depth + 3);
  }

  private togglePanel(): void {
    this.setPanelOpen(!this.panelOpen);
  }

  private setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.panel.setVisible(open);
    // Keep the floating hint from sitting under the open panel
    this.hintText.setVisible(!open);
    if (open) this.refreshPanelBody();
  }

  private refreshPanelBody(): void {
    const { inventory } = GameState.data;
    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    const lines = [`Capacity ${used}/${cap}`, ""];

    for (const k of Object.keys(MATERIALS) as MaterialId[]) {
      const n = inventory[k];
      if (n > 0) lines.push(`${MATERIALS[k].name}  ${n}`);
    }
    if (lines.length === 2) lines.push("Empty — go forage or delve.");

    this.panelLines.setText(lines.join("\n"));
  }

  setHint(text: string): void {
    this.hintText.setText(text);
  }

  flash(message: string): void {
    if (this.panelOpen) this.setPanelOpen(false);
    this.hintText.setVisible(true);
    this.hintText.setText(message);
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

    if (this.panelOpen) this.refreshPanelBody();
  }
}
