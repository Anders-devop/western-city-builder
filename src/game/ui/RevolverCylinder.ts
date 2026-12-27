import Phaser from "phaser";
import {
  createCylinder,
  syncCylinder,
  type CylinderModel,
} from "./revolverCylinderModel";

/**
 * Draws the revolver cylinder on the fire button: one brass round per loaded
 * chamber, a dark hole for each spent one, a notch at the loading gate.
 * Shots spin it one step; reloads slide rounds back in.
 */

const BODY = 0x3a2a1c;
const STEEL = 0x7d8189;
const FACE = 0x3f3a36;
const BRASS = 0xd8a64a;
const BRASS_HI = 0xf6d98a;
const HOLE = 0x1b130d;
const NOTCH = 0xe0b04a;
const SLIDE_MS = 260;
const RING_OUT = 24;
const RING_IN = 15;

export class RevolverCylinder {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private model: CylinderModel;
  private rotShown = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
  ) {
    this.gfx = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(1001)
      .setPosition(x, y);
    this.model = createCylinder(6, 6);
    this.draw(-Infinity);
  }

  setPosition(x: number, y: number): void {
    this.gfx.setPosition(x, y);
  }

  /** Called every frame by the scene with its ammo and reload state. */
  sync(ammo: number, cylinder: number, reloadFrac: number): void {
    const now = this.scene.time.now;
    const dt = this.scene.game.loop.delta || 16;
    this.model = syncCylinder(this.model, ammo, cylinder, reloadFrac, now);
    const diff = this.model.rotTarget - this.rotShown;
    this.rotShown =
      Math.abs(diff) < 0.001 ? this.model.rotTarget : this.rotShown + diff * Math.min(1, dt / 70);
    this.draw(now);
  }

  destroy(): void {
    this.gfx.destroy();
  }

  private draw(now: number): void {
    const g = this.gfx;
    const n = this.model.n;
    const step = (Math.PI * 2) / n;
    g.clear();

    g.fillStyle(BODY, 1);
    g.fillCircle(0, 0, 27);
    g.fillStyle(STEEL, 1);
    g.fillCircle(0, 0, 24);
    g.fillStyle(FACE, 1);
    g.fillCircle(0, 0, 20);

    for (let k = 0; k < n; k++) {
      const pos = (((k + this.rotShown) % n) + n) % n;
      const a = -Math.PI / 2 + pos * step;
      const since = now - this.model.arrivedAt[k];
      const p = Math.min(1, Math.max(0, since / SLIDE_MS));
      const ease = 1 - (1 - p) * (1 - p);
      const r = this.model.loaded[k] ? RING_OUT + (RING_IN - RING_OUT) * ease : RING_IN;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (this.model.loaded[k]) {
        g.fillStyle(BRASS, 1);
        g.fillCircle(x, y, 4.5);
        g.fillStyle(BRASS_HI, 1);
        g.fillCircle(x - 1, y - 1, 1.6);
      } else {
        g.fillStyle(HOLE, 1);
        g.fillCircle(x, y, 4.2);
      }
    }

    // Fixed notch at the loading gate, on the rim.
    g.fillStyle(NOTCH, 1);
    g.fillTriangle(0, -31, -4, -25, 4, -25);
  }
}
