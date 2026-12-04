/**
 * Day-aware multi-stage citizen construction (Lure C ship gate).
 *
 * Watch beat ≈ one town period; finish lands on a period boundary.
 * Progress keeps ticking on the day clock while the player is away.
 * DEBUG can force-finish or skip one visual stage.
 */

import { nextPeriodBoundaryMs } from "./townTime";

/**
 * Minimum real-time construction window (watch beat floor).
 * A5: ~one short town period so standing still feels like Georama, not a toast.
 * Was 55s — too easy to miss if you turn away for a second.
 */
export const MIN_CONSTRUCTION_MS = 110_000;

/** Visual stages while constructing (site frame already planted). */
export type ConstructStage = 0 | 1 | 2;

export const CONSTRUCT_STAGE_COUNT = 3;

/**
 * Finish time: next period boundary that is at least MIN_CONSTRUCTION_MS away.
 * Prefer finishing on a boundary so Mae/resident clocks stay aligned.
 */
export function computeConstructionFinishAt(nowMs: number = Date.now()): number {
  let finish = nextPeriodBoundaryMs(nowMs);
  // If we're late in a period, skip ahead so the watch beat stays meaningful
  let guard = 0;
  while (finish - nowMs < MIN_CONSTRUCTION_MS && guard < 4) {
    finish = nextPeriodBoundaryMs(finish + 1);
    guard += 1;
  }
  return finish;
}

/** Stage 0 / 1 / 2 from elapsed fraction of [start, finish]. */
export function stageFromProgress(
  startedAtMs: number,
  finishAtMs: number,
  nowMs: number = Date.now(),
): ConstructStage {
  const span = Math.max(1, finishAtMs - startedAtMs);
  const p = Math.max(0, Math.min(0.999, (nowMs - startedAtMs) / span));
  if (p < 1 / 3) return 0;
  if (p < 2 / 3) return 1;
  return 2;
}

export function constructionComplete(
  finishAtMs: number,
  nowMs: number = Date.now(),
): boolean {
  return nowMs >= finishAtMs;
}

/** Human-readable leftover for DEBUG (not a permanent HUD label). */
export function constructionEtaLabel(
  finishAtMs: number,
  nowMs: number = Date.now(),
): string {
  const left = Math.max(0, finishAtMs - nowMs);
  const sec = Math.ceil(left / 1000);
  if (sec <= 0) return "finishing";
  if (sec < 60) return `~${sec}s`;
  return `~${Math.ceil(sec / 60)}m`;
}
