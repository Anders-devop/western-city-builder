/**
 * Trip summary shown in town after leaving the Cave (Chapter 1 slice, step 2).
 * Pure text helper so it can be tested without Phaser.
 */

import { MATERIALS, type Inventory, type MaterialId } from "./materials";

export interface CaveRunSummary {
  gained: Partial<Inventory>;
  deepestFloor: number;
  collapsed: boolean;
}

/**
 * Two short lines, or [] when there is nothing worth a panel
 * (a quick walk in and out with nothing found).
 */
export function caveRunSummaryLines(summary: CaveRunSummary): string[] {
  const parts = (Object.keys(summary.gained) as MaterialId[])
    .filter((k) => (summary.gained[k] ?? 0) > 0)
    .map((k) => `+${summary.gained[k]} ${MATERIALS[k].name}`);

  if (parts.length === 0 && !summary.collapsed) return [];

  const first = summary.collapsed
    ? "The Cave got the better of you. You woke up at camp."
    : `Back from the Cave. You got as far as floor ${summary.deepestFloor}.`;
  const second =
    parts.length > 0
      ? `Hauled back: ${parts.join(", ")}.`
      : "Nothing hauled back this time.";
  return [first, second];
}
