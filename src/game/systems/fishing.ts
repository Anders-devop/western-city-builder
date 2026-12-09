/**
 * D9 — Fishing. Cast at the creek, wait, tap A on the bite, bring dinner home.
 * Pure logic (no Phaser) so the timing and catch table are testable.
 */

import type { MaterialId } from "../data/materials";
import type { TownPeriod } from "./townTime";

export type FishCatch =
  | { kind: "food"; label: string }
  | { kind: "mat"; mat: MaterialId; label: string };

/** Wait before a bite (ms). */
export const FISH_WAIT_MIN_MS = 1400;
export const FISH_WAIT_MAX_MS = 3600;
/** How long the bite lasts — tap A in this window. */
export const FISH_BITE_WINDOW_MS = 1000;

export function rollWaitMs(rng: () => number = Math.random): number {
  return FISH_WAIT_MIN_MS + rng() * (FISH_WAIT_MAX_MS - FISH_WAIT_MIN_MS);
}

/**
 * Catch table by time of day: Day is steady food, Evening and Night trade
 * some food for rare finds (relics wash up after dark).
 */
export function rollCatch(
  period: TownPeriod,
  rng: () => number = Math.random,
): FishCatch {
  const r = rng();
  const relicChance = period === "day" ? 0.05 : period === "evening" ? 0.15 : 0.25;
  const scrapChance = 0.2;
  if (r < relicChance) return { kind: "mat", mat: "relics", label: "an old relic" };
  if (r < relicChance + scrapChance) {
    return { kind: "mat", mat: "scrap", label: "a scrap of metal" };
  }
  const label =
    period === "day" ? "a river trout" : period === "evening" ? "a catfish" : "a moon perch";
  return { kind: "food", label };
}

export type FishPhase = "idle" | "waiting" | "bite";
export type FishEvent = "none" | "bite" | "missed" | "caught" | "tooEarly";

/** One cast. update() ticks time; press() handles the A tap. */
export class FishingSession {
  phase: FishPhase = "idle";
  private timer = 0;

  cast(waitMs: number = rollWaitMs()): void {
    this.phase = "waiting";
    this.timer = waitMs;
  }

  cancel(): void {
    this.phase = "idle";
    this.timer = 0;
  }

  get active(): boolean {
    return this.phase !== "idle";
  }

  update(dt: number): FishEvent {
    if (this.phase === "waiting") {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = "bite";
        this.timer = FISH_BITE_WINDOW_MS;
        return "bite";
      }
    } else if (this.phase === "bite") {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.cancel();
        return "missed";
      }
    }
    return "none";
  }

  press(): FishEvent {
    if (this.phase === "bite") {
      this.cancel();
      return "caught";
    }
    if (this.phase === "waiting") {
      this.cancel();
      return "tooEarly";
    }
    return "none";
  }
}
