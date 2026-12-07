/**
 * D4g — Blueprint scraps (Geostones-lite).
 *
 * Milestone Canyon floors drop a scrap on first clear. Each scrap unlocks a
 * catalog row, lure page, paint-adjacent stain, or improve recipe so the Cave
 * teaches *what* to rebuild — not only paying wood from the Forest.
 */

import type { CraftRecipeId } from "./craftBench";
import type { BuildingPaintId } from "./buildingPaint";
import type { BuildingId } from "./buildings";
import type { MilestoneFloor } from "./dungeonDepth";
import { MILESTONE_FLOORS } from "./dungeonDepth";
import { SCOUT_LURE } from "./lureRecipes";
import { WATCHTOWER_T2 } from "./upgradeRecipes";

export type BlueprintScrapId =
  | "tower_plans"
  | "stain_ledger"
  | "tower_glass";

export interface BlueprintScrapDef {
  id: BlueprintScrapId;
  /** Milestone floor that drops this scrap on first clear. */
  floor: MilestoneFloor;
  /** Short name for toast / board tip. */
  title: string;
  /** Flash when the scrap is claimed (no permanent world label). */
  unlockToast: string;
  /** Mae Board line naming the find. */
  maeTip: string;
  /** Wanted board idle tip naming the find / next scrap. */
  wantedTip: string;
  /** Catalog buildings this scrap unlocks for planting. */
  catalogBuildings: readonly BuildingId[];
  /** Lure recipe ids this scrap unlocks on Mae's "Who might move in?". */
  lureIds: readonly string[];
  /** Paint stains locked until this scrap. */
  paintIds: readonly BuildingPaintId[];
  /** Tier-2 upgrade recipe ids locked until this scrap. */
  upgradeIds: readonly string[];
  /** Pack-menu craft recipes this scrap teaches (the Smith can also teach them). */
  craftIds?: readonly CraftRecipeId[];
}

/**
 * Three milestone scraps — one per depth goal (3 / 5 / 7).
 * Keep unlocks concrete so phone Try Live can verify Build + Mae + Paint.
 */
export const BLUEPRINT_SCRAPS: Record<BlueprintScrapId, BlueprintScrapDef> = {
  tower_plans: {
    id: "tower_plans",
    floor: 3,
    title: "Tower plans",
    unlockToast:
      "Blueprint scrap! Watchtower plans — Mae can coach a Scout. Whetstone sketch too: craft it from your pack.",
    maeTip:
      "You pulled tower plans from Floor 3 — plant a Watchtower site and I'll smell a Scout.",
    wantedTip:
      "Canyon tip: Floor 3 hides Watchtower plans — Cave teaches the tower, not the Flats.",
    catalogBuildings: ["watchtower"],
    lureIds: [SCOUT_LURE.id],
    paintIds: [],
    upgradeIds: [],
    craftIds: ["whetstone"],
  },
  stain_ledger: {
    id: "stain_ledger",
    floor: 5,
    title: "Slate scrap",
    unlockToast:
      "Blueprint scrap! Slate stain for the tray. Wall lantern plans too: craft it from your pack.",
    maeTip:
      "Floor 5 left a slate scrap — one cool Canyon accent in the paint tray. Barn and Prairie stay free.",
    wantedTip:
      "Canyon tip: Floor 5 soft-unlocks Slate only — base stains stay free so paint isn't a jail.",
    catalogBuildings: [],
    lureIds: [],
    // Soft gate: ≤1 accent from Cave — don't deep-lock Georama paint authorship
    paintIds: ["slate"],
    upgradeIds: [],
    craftIds: ["wall_lantern"],
  },
  tower_glass: {
    id: "tower_glass",
    floor: 7,
    title: "Tower glass",
    unlockToast: "Blueprint scrap! Tower glass — Scout can raise the Watchtower.",
    maeTip:
      "Floor 7 glass scrap — talk Improve and the Scout can raise that tower perch.",
    wantedTip:
      "Canyon tip: Floor 7 scrap unlocks raising the Watchtower (Tier 2 scout glass).",
    catalogBuildings: [],
    lureIds: [],
    paintIds: [],
    upgradeIds: [WATCHTOWER_T2.id],
  },
};

export const BLUEPRINT_SCRAP_IDS = Object.keys(
  BLUEPRINT_SCRAPS,
) as BlueprintScrapId[];

export const BLUEPRINT_SCRAP_LIST: BlueprintScrapDef[] = MILESTONE_FLOORS.map(
  (floor) => {
    const scrap = BLUEPRINT_SCRAP_IDS.map((id) => BLUEPRINT_SCRAPS[id]).find(
      (s) => s.floor === floor,
    );
    if (!scrap) {
      throw new Error(`Missing blueprint scrap for milestone floor ${floor}`);
    }
    return scrap;
  },
);

export function blueprintScrapById(
  id: string | null | undefined,
): BlueprintScrapDef | null {
  if (!id) return null;
  return id in BLUEPRINT_SCRAPS ? BLUEPRINT_SCRAPS[id as BlueprintScrapId] : null;
}

export function blueprintScrapForFloor(
  floor: number,
): BlueprintScrapDef | null {
  return BLUEPRINT_SCRAP_LIST.find((s) => s.floor === floor) ?? null;
}

/** Buildings that stay hidden/locked in the catalog until a scrap unlocks them. */
export const CATALOG_LOCKED_BUILDINGS: readonly BuildingId[] = ["watchtower"];

/**
 * Paint stains locked until stain_ledger.
 * Soft: only one Canyon accent (Slate). Barn/Prairie stay free with the base tray.
 */
export const PAINT_LOCKED_STAINS: readonly BuildingPaintId[] = ["slate"];

/** Upgrade recipes locked until their scrap. */
export const UPGRADE_LOCKED_IDS: readonly string[] = [WATCHTOWER_T2.id];

export function isBlueprintScrapId(raw: unknown): raw is BlueprintScrapId {
  return typeof raw === "string" && raw in BLUEPRINT_SCRAPS;
}
