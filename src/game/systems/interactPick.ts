/**
 * Shared "what does the interact tap do" resolver for every scene.
 *
 * Scenes list everything in reach (in their old fixed priority order, which
 * stays the fallback). The one the player FACES wins when several are in
 * reach; tapping a specific target beats both.
 */

import type Phaser from "phaser";
import type { ActionKind } from "../ui/actionIcons";
import type { InteractPrompt } from "../ui/InteractPrompt";
import type { TouchControls } from "./TouchControls";

export interface InteractCand {
  x: number;
  y: number;
  /** Badge lift above (x, y); negative = up. */
  lift: number;
  kind?: ActionKind;
  act: () => void;
}

export interface Facer {
  x: number;
  y: number;
  facing: Phaser.Math.Vector2;
}

/** Of several candidates, the one clearly ahead of the player; else the first. */
export function pickByFacing<T extends { x: number; y: number }>(
  cands: T[],
  player: Facer,
): T {
  const first = cands[0]!;
  if (cands.length === 1) return first;
  let best = first;
  let bestDot = 0.35;
  for (const c of cands) {
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const dot = (dx * player.facing.x + dy * player.facing.y) / len;
    if (dot > bestDot) {
      bestDot = dot;
      best = c;
    }
  }
  return best;
}

/**
 * Show the prompt for the chosen candidate and run it when the player acts.
 * With no candidates: hide the prompt and swallow any pending action.
 */
export function runInteraction(
  controls: TouchControls,
  prompt: InteractPrompt,
  player: Facer,
  cands: InteractCand[],
  /** Pass when the scene already consumed the action this frame. */
  alreadyPressed?: boolean,
): void {
  if (cands.length === 0) {
    prompt.hide();
    if (alreadyPressed === undefined) controls.consumeAction();
    return;
  }
  const shown = pickByFacing(cands, player);
  prompt.showAt(shown.x, shown.y, shown.lift, shown.kind ?? "interact");
  prompt.setAlternates(cands.map((c) => ({ x: c.x, y: c.y + c.lift })));
  const pressed = alreadyPressed ?? controls.consumeAction();
  if (!pressed) return;
  const tap = controls.takeTapWorld();
  let acting = shown;
  if (tap) {
    let bestD = 56;
    for (const c of cands) {
      const d = Math.min(
        Math.hypot(tap.x - c.x, tap.y - c.y),
        Math.hypot(tap.x - c.x, tap.y - (c.y + c.lift)),
      );
      if (d < bestD) {
        bestD = d;
        acting = c;
      }
    }
  }
  acting.act();
}
