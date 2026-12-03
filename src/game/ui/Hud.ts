/**
 * Thumb-friendly top HUD: HP + inventory snapshot + hint line.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { MATERIALS, type MaterialId } from "../data/materials";

export class Hud {
  private scene: Phaser.Scene;
  private hpText!: Phaser.GameObjects.Text;
  private invText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private barFill!: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, hint = "") {
    this.scene = scene;
    const depth = 900;
    const pad = 12;

    scene.add
      .rectangle(pad, pad + 8, 140, 14, 0x1a1410, 0.85)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(depth)
      .setStrokeStyle(1, 0xc4a574, 0.5);

    this.barFill = scene.add
      .rectangle(pad + 2, pad + 8, 136, 10, 0xb85c38, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(depth + 1);

    this.hpText = scene.add
      .text(pad + 148, pad, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#f0d9b5",
      })
      .setScrollFactor(0)
      .setDepth(depth);

    this.invText = scene.add
      .text(pad, pad + 22, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#e8d5b5",
        wordWrap: { width: scene.scale.width - 24 },
      })
      .setScrollFactor(0)
      .setDepth(depth);

    this.hintText = scene.add
      .text(pad, pad + 42, hint, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#f0e6d0",
        backgroundColor: "#00000099",
        padding: { x: 6, y: 3 },
        wordWrap: { width: scene.scale.width - 24 },
      })
      .setScrollFactor(0)
      .setDepth(depth);

    this.refresh();
  }

  setHint(text: string): void {
    this.hintText.setText(text);
  }

  flash(message: string): void {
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
    const { hp, maxHp, inventory } = GameState.data;
    const ratio = maxHp > 0 ? hp / maxHp : 0;
    this.barFill.width = Math.max(0, 136 * ratio);
    this.hpText.setText(`HP ${hp}/${maxHp}`);

    const bits = (Object.keys(MATERIALS) as MaterialId[])
      .filter((k) => inventory[k] > 0)
      .map((k) => `${MATERIALS[k].name} ${inventory[k]}`);
    const cap = GameState.inventoryCap();
    this.invText.setText(
      bits.length
        ? `Pack ${GameState.totalItems()}/${cap}: ${bits.join(" · ")}`
        : `Pack 0/${cap}: empty`,
    );
  }
}
