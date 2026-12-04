/**
 * Demolish / soft sell-back — Mae Board list + refund math.
 * Finished landmarks only; Campfire is never eligible (rest ritual).
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import {
  OPS_BUILDINGS,
  isDwellingLureBuilding,
  lureForBuilding,
} from "../data/lureRecipes";
import {
  MATERIALS,
  type Inventory,
  type MaterialId,
} from "../data/materials";
import { GameState, type PlacedBuilding } from "../GameState";

/** Soft-allow list from WES demolish kickoff (not Campfire / pad). */
export const DEMOLISHABLE_BUILDINGS: readonly BuildingId[] = [
  "saloon",
  "workshop",
  "watchtower",
  "trading_post",
  "rusts_cabin",
  "cals_cabin",
  "veras_cabin",
  "well",
  "stash",
  "maes_hut",
  "homestead",
] as const;

/** Short toast names — phone-readable, not catalog titles. */
export const DEMOLISH_SHORT_NAME: Partial<Record<BuildingId, string>> = {
  saloon: "Saloon",
  workshop: "Workshop",
  watchtower: "Watchtower",
  trading_post: "Trading Post",
  rusts_cabin: "Rust's cabin",
  cals_cabin: "Cal's cabin",
  veras_cabin: "Vera's cabin",
  well: "Well",
  stash: "Stash",
  maes_hut: "Mae's hut",
  homestead: "Homestead",
};

const MATERIAL_ORDER: MaterialId[] = [
  "wood",
  "scrap",
  "hide",
  "ore",
  "herbs",
  "relics",
];

export function isDemolishableBuildingId(id: BuildingId): boolean {
  return (DEMOLISHABLE_BUILDINGS as readonly string[]).includes(id);
}

export function demolishShortName(id: BuildingId): string {
  return DEMOLISH_SHORT_NAME[id] ?? BUILDINGS[id].name;
}

/** Catalog recipe used as soft sell-back basis for a finished landmark. */
export function demolishRecipeBasis(id: BuildingId): Partial<Inventory> {
  return { ...BUILDINGS[id].recipe };
}

/**
 * Soft sell-back ≈ half of recipe mats (integer floor).
 * If the recipe had any mats, guarantee at least 1 of the dominant mat.
 */
export function softSellbackRefund(
  recipe: Partial<Inventory>,
): Partial<Inventory> {
  const out: Partial<Inventory> = {};
  let dominant: MaterialId | null = null;
  let dominantAmt = 0;

  for (const id of MATERIAL_ORDER) {
    const amt = recipe[id] ?? 0;
    if (amt <= 0) continue;
    const half = Math.floor(amt / 2);
    if (half > 0) out[id] = half;
    if (amt > dominantAmt) {
      dominantAmt = amt;
      dominant = id;
    }
  }

  if (dominant && dominantAmt > 0 && (out[dominant] ?? 0) < 1) {
    out[dominant] = 1;
  }
  return out;
}

/** Dominant mat id in a recipe (largest count; MATERIAL_ORDER breaks ties). */
export function dominantMatId(
  recipe: Partial<Inventory>,
): MaterialId | null {
  let best: MaterialId | null = null;
  let bestAmt = 0;
  for (const id of MATERIAL_ORDER) {
    const amt = recipe[id] ?? 0;
    if (amt > bestAmt) {
      bestAmt = amt;
      best = id;
    }
  }
  return best;
}

export function salvageToastLine(
  buildingId: BuildingId,
  refund: Partial<Inventory>,
): string {
  const name = demolishShortName(buildingId);
  const dom = dominantMatId(refund) ?? dominantMatId(demolishRecipeBasis(buildingId));
  const matWord = dom ? MATERIALS[dom].name.toLowerCase() : "mats";
  return `${name}'s down — salvaged some ${matWord}.`;
}

export interface DemolishCandidate {
  placement: PlacedBuilding;
  buildingId: BuildingId;
  label: string;
  /** Distance² from player tile (0 when no player pos). */
  dist2: number;
  blocked: boolean;
  blockReason: string | null;
}

function dist2To(
  p: PlacedBuilding,
  playerGx: number | null,
  playerGy: number | null,
): number {
  if (playerGx === null || playerGy === null) return 0;
  const { w, h } = GameState.footprintFor(p.buildingId, p.rotation);
  const cx = p.gx + (w - 1) / 2;
  const cy = p.gy + (h - 1) / 2;
  const dx = cx - playerGx;
  const dy = cy - playerGy;
  return dx * dx + dy * dy;
}

/** Why a finished landmark can't come down right now. */
export function demolishBlockReason(p: PlacedBuilding): string | null {
  if (!isDemolishableBuildingId(p.buildingId)) {
    return "That one's not coming down.";
  }
  if (p.buildingId === "campfire") {
    return "Campfire stays — that's the rest ritual.";
  }
  const phase = p.phase ?? "complete";
  if (phase !== "complete") {
    return "Still mid-build — wait until it's finished, or clear the site.";
  }
  if (GameState.constructionJobFor(p.id)) {
    return "Neighbors are still working that footprint.";
  }
  if (GameState.data.lure.arrival?.placementId === p.id) {
    return "Caravan's rolling in — wait for them to settle.";
  }
  return null;
}

export function listDemolishCandidates(
  playerGx: number | null = null,
  playerGy: number | null = null,
  limit = 4,
): DemolishCandidate[] {
  const rows: DemolishCandidate[] = [];
  for (const p of GameState.data.placements) {
    if (!isDemolishableBuildingId(p.buildingId)) continue;
    // Finished first; mid-build still listed so Mae can refuse plainly
    const phase = p.phase ?? "complete";
    if (phase !== "complete" && phase !== "constructing" && phase !== "site") {
      continue;
    }
    const block = demolishBlockReason(p);
    rows.push({
      placement: p,
      buildingId: p.buildingId,
      label: demolishShortName(p.buildingId),
      dist2: dist2To(p, playerGx, playerGy),
      blocked: !!block,
      blockReason: block,
    });
  }
  rows.sort((a, b) => {
    if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
    if (a.dist2 !== b.dist2) return a.dist2 - b.dist2;
    return a.label.localeCompare(b.label);
  });

  const cap = Math.max(0, limit);
  const capped = rows.slice(0, cap);
  // Try Live from Mae pin: keep at least one finished ops landmark in the
  // phone list so Saloon tear stays reachable without walking first.
  const hasOps = capped.some(
    (c) =>
      !c.blocked && (OPS_BUILDINGS as readonly string[]).includes(c.buildingId),
  );
  if (!hasOps && cap > 0) {
    const ops = rows.find(
      (c) =>
        !c.blocked &&
        (OPS_BUILDINGS as readonly string[]).includes(c.buildingId),
    );
    if (ops && !capped.some((c) => c.placement.id === ops.placement.id)) {
      capped[capped.length - 1] = ops;
    }
  }
  return capped;
}

export function demolishTalkUnlocked(): boolean {
  return GameState.data.placements.some(
    (p) =>
      isDemolishableBuildingId(p.buildingId) &&
      (p.phase ?? "complete") === "complete",
  );
}

/** Mae confirm body — soft salvage, no freaking labels. */
export function demolishConfirmBody(buildingId: BuildingId): string {
  const name = demolishShortName(buildingId);
  const refund = softSellbackRefund(demolishRecipeBasis(buildingId));
  const bits = (Object.keys(refund) as MaterialId[])
    .filter((k) => (refund[k] ?? 0) > 0)
    .map((k) => `${refund[k]} ${MATERIALS[k].name}`);
  const salvage =
    bits.length > 0 ? bits.join(", ") : "a scrap or two";
  const dwellingBit = isDwellingLureBuilding(buildingId)
    ? " That neighbor won't have a roof after."
    : "";
  const lure = lureForBuilding(buildingId);
  const specialistBit =
    lure && !isDwellingLureBuilding(buildingId)
      ? ` ${lure.specialistName} packs up if the workplace goes.`
      : "";
  return `Mae: Tear down the ${name}? We'll salvage about half the mats (${salvage}).${dwellingBit}${specialistBit}`;
}

/** Mae line when prosperity tier drops after teardown. */
export function demolishProsperityDropLine(
  prevTierId: string,
  nextTierId: string,
): string | null {
  if (prevTierId === nextTierId) return null;
  return `Mae: Town feels thinner without that roof — score slipped a notch.`;
}
