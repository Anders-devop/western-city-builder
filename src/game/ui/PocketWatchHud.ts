/**
 * Corner pocket-watch face (WES-99) — period via tint/pose, not a text chip.
 * Only mounts when the player has crafted the watch. Darkens Day→Eve→Night;
 * at Night a faint rim tracks moon phase.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import {
  DAY_END,
  EVENING_END,
  getMoonPhase,
  getTownCycleProgress,
  getTownPeriod,
  getTownPeriodOverride,
  moonFillStrength,
  type MoonPhase,
  type TownPeriod,
} from "../systems/townTime";
import { SCREEN_MARGIN } from "./theme";

const W = 36;
const H = 36;

export class PocketWatchHud {
  private root: Phaser.GameObjects.Container;
  private face!: Phaser.GameObjects.Ellipse;
  private rim!: Phaser.GameObjects.Ellipse;
  private hand!: Phaser.GameObjects.Rectangle;
  private moonCue!: Phaser.GameObjects.Ellipse;
  private lastPeriod: TownPeriod | null = null;
  private lastMoon: MoonPhase | null = null;
  private readonly depth = 905;

  constructor(scene: Phaser.Scene) {
    const { width } = scene.scale;
    // Top-right, clear of DEBUG (leftish) and HP/pack (left)
    const cx = width - SCREEN_MARGIN - W / 2 - 4;
    const cy = SCREEN_MARGIN + H / 2 + 4;

    this.root = scene.add.container(cx, cy).setDepth(this.depth).setScrollFactor(0);
    this.root.setVisible(false);

    this.rim = scene.add
      .ellipse(0, 0, W + 4, H + 4, 0xc4a574, 1)
      .setStrokeStyle(1, 0x8a6a40, 0.9);
    this.face = scene.add.ellipse(0, 0, W, H, 0xd4b07a, 1);
    this.hand = scene.add
      .rectangle(0, -4, 2, 12, 0x2e2118, 1)
      .setOrigin(0.5, 1);
    this.moonCue = scene.add.ellipse(8, -8, 7, 7, 0xe8e0d0, 0).setVisible(false);

    this.root.add([this.rim, this.face, this.hand, this.moonCue]);
  }

  refresh(): void {
    if (!GameState.hasPocketWatch()) {
      this.root.setVisible(false);
      return;
    }
    this.root.setVisible(true);
    // The hand follows the in-game day every refresh (not just at period changes).
    this.hand.setAngle(this.handAngle());
    const period = getTownPeriod();
    const moon = getMoonPhase();
    if (period === this.lastPeriod && moon === this.lastMoon) return;
    this.lastPeriod = period;
    this.lastMoon = moon;
    this.applyLook(period, moon);
  }

  /**
   * Hand angle from the cycle: the dial runs day (up) → evening → night in
   * a continuous sweep. A DEBUG period pin holds the hand at that period.
   */
  private handAngle(): number {
    const pinned = getTownPeriodOverride();
    if (pinned) {
      return pinned === "day" ? -10 : pinned === "evening" ? 55 : 170;
    }
    const t = getTownCycleProgress();
    if (t < DAY_END) return -10 + (t / DAY_END) * 65;
    if (t < EVENING_END) return 55 + ((t - DAY_END) / (EVENING_END - DAY_END)) * 115;
    return 170 + ((t - EVENING_END) / (1 - EVENING_END)) * 180;
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private applyLook(period: TownPeriod, moon: MoonPhase): void {
    if (period === "day") {
      this.face.setFillStyle(0xe0c090, 1);
      this.rim.setFillStyle(0xc4a574, 1).setStrokeStyle(1, 0xa88850, 1);
      this.moonCue.setVisible(false);
      return;
    }
    if (period === "evening") {
      this.face.setFillStyle(0xa87848, 1);
      this.rim.setFillStyle(0x8a5a30, 1).setStrokeStyle(1, 0x6a4020, 0.85);
      this.moonCue.setVisible(false);
      return;
    }

    // Night: dark face + faint rim; rim/moon cue brightens toward full
    const fill = moonFillStrength(moon);
    const faceTone = Phaser.Display.Color.Interpolate.ColorWithColor(
      new Phaser.Display.Color(0x1a1410),
      new Phaser.Display.Color(0x2a3038),
      100,
      Math.round(fill * 100),
    );
    this.face.setFillStyle(
      Phaser.Display.Color.GetColor(faceTone.r, faceTone.g, faceTone.b),
      1,
    );
    const rimA = 0.35 + fill * 0.45;
    this.rim
      .setFillStyle(0x2e2118, 1)
      .setStrokeStyle(1, fill > 0.6 ? 0xc4d0dc : 0x6a5840, rimA);
    this.moonCue
      .setVisible(true)
      .setFillStyle(0xe8e0d0, 0.25 + fill * 0.55)
      .setPosition(8 - fill * 2, -8);
  }
}
