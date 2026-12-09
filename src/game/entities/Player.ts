/**
 * Simple top-down player sprite drawn with Graphics textures.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { attachWalkAnim } from "../art/jrpgArt";

export class Player extends Phaser.Physics.Arcade.Sprite {
  invulnUntil = 0;
  /** Unit vector of the last direction walked (default: down/south). */
  facing = new Phaser.Math.Vector2(0, 1);

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensureTextures(scene);
    super(scene, x, y, "player");
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setCollideWorldBounds(true);
    this.setDepth(10);
    attachWalkAnim(scene, this, "player");
    const body = this.body as Phaser.Physics.Arcade.Body;
    // Same 20×20 hitbox, centred on the 32×52 sprite so gameplay is unchanged
    body.setSize(20, 20);
    body.setOffset(6, 16);
  }

  move(dir: Phaser.Math.Vector2, speed = 160): void {
    if (dir.x !== 0 || dir.y !== 0) this.facing.copy(dir).normalize();
    this.setVelocity(dir.x * speed, dir.y * speed);
  }

  tryHurt(amount: number, now: number): boolean {
    if (now < this.invulnUntil) return false;
    this.invulnUntil = now + 700;
    this.setTintFill(0xff6666);
    this.scene.time.delayedCall(120, () => this.clearTint());
    return GameState.takeDamage(amount);
  }
}

function ensureTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists("player")) return;
  const g = scene.make.graphics({ x: 0, y: 0 });
  // Dusty coat + hat silhouette
  g.fillStyle(0x3d2a1a, 1);
  g.fillRect(6, 2, 20, 6);
  g.fillStyle(0xc4a574, 1);
  g.fillCircle(16, 16, 12);
  g.fillStyle(0x8b5a2b, 1);
  g.fillRect(8, 22, 16, 8);
  g.generateTexture("player", 32, 32);
  g.destroy();
}
