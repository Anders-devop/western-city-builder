/**
 * D11 — Discovery scraps. Unlike the milestone scraps (boss on floor 3/5/7),
 * these are rare finds inside ordinary Cave chests, so any dive can turn up
 * something to take home. Each one teaches or unlocks one concrete thing.
 */

import type { CraftRecipeId } from "./craftBench";

export type DiscoveryScrapId = "smith_notes" | "barrel_sketch";

export interface DiscoveryScrapDef {
  id: DiscoveryScrapId;
  title: string;
  /** Toast when found (what it does, in plain words). */
  toast: string;
  /** Craft recipes this scrap teaches. */
  craftIds?: readonly CraftRecipeId[];
}

export const DISCOVERY_SCRAPS: Record<DiscoveryScrapId, DiscoveryScrapDef> = {
  smith_notes: {
    id: "smith_notes",
    title: "Smith's notes",
    toast:
      "You found a page of Smith's notes. You learned the nail kit: craft it from your pack.",
    craftIds: ["nail_kit"],
  },
  barrel_sketch: {
    id: "barrel_sketch",
    title: "Barrel sketch",
    toast:
      "You found a barrel sketch. The Smith can now rifle your revolver's barrel.",
  },
};

/** Find order: the first one not yet found is the next to turn up. */
export const DISCOVERY_SCRAP_ORDER: readonly DiscoveryScrapId[] = [
  "smith_notes",
  "barrel_sketch",
];

/** Chest floors start here (Floor 1 stays a plain warm-up). */
export const DISCOVERY_MIN_FLOOR = 2;
/** Base chance per opened chest; grows a little with depth. */
export const DISCOVERY_BASE_CHANCE = 0.1;
export const DISCOVERY_CHANCE_PER_FLOOR = 0.02;
export const DISCOVERY_MAX_CHANCE = 0.3;

export function isDiscoveryScrapId(raw: unknown): raw is DiscoveryScrapId {
  return typeof raw === "string" && raw in DISCOVERY_SCRAPS;
}

/**
 * Roll a chest for a discovery scrap. Returns the next unfound id, or null.
 * `rng` is injectable for tests.
 */
export function rollChestDiscovery(
  floor: number,
  found: readonly DiscoveryScrapId[],
  rng: () => number = Math.random,
): DiscoveryScrapId | null {
  if (floor < DISCOVERY_MIN_FLOOR) return null;
  const next = DISCOVERY_SCRAP_ORDER.find((id) => !found.includes(id));
  if (!next) return null;
  const chance = Math.min(
    DISCOVERY_MAX_CHANCE,
    DISCOVERY_BASE_CHANCE + (floor - DISCOVERY_MIN_FLOOR) * DISCOVERY_CHANCE_PER_FLOOR,
  );
  return rng() < chance ? next : null;
}
