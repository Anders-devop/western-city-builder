/**
 * First-visit scene title banner — brief center chip, then gone.
 * Anders: not permanent world/scene labels; show once per save key.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { Fonts, HUD_SAFE_TOP, Theme } from "./theme";

const INTRO_DEPTH = 940;
const FADE_IN_MS = 220;
const HOLD_MS = 2000;
const FADE_OUT_MS = 450;

/**
 * Show a centered title once for `introKey` (persisted on save).
 * No-op on later visits. Safe to call after Hud is created.
 */
export function showSceneIntroOnce(
  scene: Phaser.Scene,
  introKey: string,
  title: string,
): void {
  if (!GameState.consumeSceneIntro(introKey)) return;

  const banner = scene.add
    .text(scene.scale.width / 2, HUD_SAFE_TOP + 8, title, {
      fontFamily: Fonts.body,
      fontSize: "15px",
      color: Theme.ink,
      backgroundColor: "#00000099",
      padding: { x: 10, y: 5 },
    })
    .setOrigin(0.5, 0)
    .setScrollFactor(0)
    .setDepth(INTRO_DEPTH)
    .setAlpha(0);

  scene.tweens.add({
    targets: banner,
    alpha: 1,
    duration: FADE_IN_MS,
    ease: "Sine.easeOut",
    onComplete: () => {
      scene.time.delayedCall(HOLD_MS, () => {
        if (!banner.active) return;
        scene.tweens.add({
          targets: banner,
          alpha: 0,
          duration: FADE_OUT_MS,
          ease: "Sine.easeIn",
          onComplete: () => banner.destroy(),
        });
      });
    },
  });
}
