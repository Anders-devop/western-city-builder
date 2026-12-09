/**
 * Chapter 1 story beats (docs/design/story-chapter-1.md).
 * Each beat is one line, shown once, when the town first reaches a tier threshold.
 * Keyed by the same thresholds as the town toasts (20 / 40 / 60 / 80), so each
 * beat fires once through the existing toastedTiers save field.
 */

export const STORY_BEAT_LINES: Readonly<Record<number, string>> = {
  // Beat 2: first fire
  20: "Lamps are lit in the saloon again. Folks are asking about the well.",
  // Beat 4: the water returns (partly)
  40: "The well coughed up water this morning. An hour of it, anyway.",
};

/** The story line for a threshold, or null when that threshold has no beat yet. */
export function storyLineForThreshold(threshold: number): string | null {
  return STORY_BEAT_LINES[threshold] ?? null;
}
