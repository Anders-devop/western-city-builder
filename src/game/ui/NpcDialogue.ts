/**
 * Modal talk panel for the town builder NPC.
 * Fixed to the screen (scrollFactor 0) so camera follow doesn't drift the hit boxes.
 */

import Phaser from "phaser";
import type { BuildAdvice } from "../systems/buildAdvisor";

export type NpcDialogueChoice = "build" | "close";

export class NpcDialogue {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private open = false;
  private onChoice: ((choice: NpcDialogueChoice) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    const panelW = Math.min(width - 24, 340);
    const panelH = 280;
    const cx = width / 2;
    const cy = Math.min(height * 0.42, height - 220);

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, 0x0a0806, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow — don't click through to world */
    });

    const panel = scene.add
      .rectangle(cx, cy, panelW, panelH, 0x1a1410, 0.96)
      .setStrokeStyle(2, 0xc4a574, 0.9)
      .setScrollFactor(0)
      .setInteractive();

    const title = scene.add
      .text(cx, cy - panelH / 2 + 18, "Foreman Mae", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "17px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);

    this.body = scene.add
      .text(cx - panelW / 2 + 14, cy - panelH / 2 + 40, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#e8d5b5",
        lineSpacing: 5,
        wordWrap: { width: panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    const buildBtn = scene.add
      .text(cx, cy + panelH / 2 - 58, "OPEN BUILD YARD", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#fff8e7",
        backgroundColor: "#3a5a28",
        padding: { x: 16, y: 9 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    buildBtn.on("pointerdown", () => this.choose("build"));

    const closeBtn = scene.add
      .text(cx, cy + panelH / 2 - 22, "Not now", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#c4a574",
        backgroundColor: "#2a2118",
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    closeBtn.on("pointerdown", () => this.choose("close"));

    this.root.add([dim, panel, title, this.body, buildBtn, closeBtn]);
  }

  isOpen(): boolean {
    return this.open;
  }

  show(advice: BuildAdvice, onChoice: (choice: NpcDialogueChoice) => void): void {
    const parts = [advice.howToPlay, "", advice.suggestText];
    if (advice.forageNudge) parts.push("", advice.forageNudge);
    this.body.setText(parts.join("\n"));
    this.onChoice = onChoice;
    this.open = true;
    this.root.setVisible(true);
  }

  hide(): void {
    this.open = false;
    this.onChoice = null;
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private choose(choice: NpcDialogueChoice): void {
    const cb = this.onChoice;
    this.hide();
    cb?.(choice);
  }
}
