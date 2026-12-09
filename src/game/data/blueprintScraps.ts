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
  | "tower_glass"
  | "cylinder_plans"
  | "marshal_plans";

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
      "Blueprint found! Watchtower plans. A scout can now move in. You also learned the whetstone: craft it from your pack.",
    maeTip:
      "You found the tower plans on Floor 3. Place a Watchtower site and a scout will want to move in.",
    wantedTip:
      "Tip: the Watchtower plans are on Cave Floor 3.",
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
      "Blueprint found! New paint color: Slate. You also learned the wall lantern: craft it from your pack.",
    maeTip:
      "You found a scrap on Floor 5. Slate is now in your paint tray. Other colors are always free.",
    wantedTip:
      "Tip: Cave Floor 5 unlocks the Slate paint color. The other colors are always free.",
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
    unlockToast: "Blueprint found! Tower glass. The scout can upgrade the Watchtower.",
    maeTip:
      "You found the tower glass on Floor 7. Ask Mae about upgrades to upgrade the Watchtower.",
    wantedTip:
      "Tip: Cave Floor 7 has the plans to upgrade the Watchtower.",
    catalogBuildings: [],
    lureIds: [],
    paintIds: [],
    upgradeIds: [WATCHTOWER_T2.id],
  },
  cylinder_plans: {
    id: "cylinder_plans",
    floor: 9,
    title: "Cylinder plans",
    unlockToast:
      "Blueprint found! Cylinder plans. The Smith can now build a long cylinder for your revolver.",
    maeTip:
      "You found cylinder plans on Floor 9. The Smith can build a long cylinder for your revolver.",
    wantedTip: "Tip: Cave Floor 9 has the plans for a long revolver cylinder.",
    catalogBuildings: [],
    lureIds: [],
    paintIds: [],
    upgradeIds: [],
  },
  marshal_plans: {
    id: "marshal_plans",
    floor: 11,
    title: "Marshal's plans",
    unlockToast:
      "Blueprint found! Marshal's plans. The Smith can rebuild your revolver as a Marshal's Colt once the earlier upgrades are done.",
    maeTip:
      "You found the Marshal's plans on Floor 11. The Smith rebuilds your revolver from them, after the earlier upgrades.",
    wantedTip: "Tip: Cave Floor 11 has the Marshal's plans for the best revolver.",
    catalogBuildings: [],
    lureIds: [],
    paintIds: [],
    upgradeIds: [],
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
      throw new Error(`Missing the blueprint scrap from Cave Floor ${floor}`);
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
