/**
 * Lure C status + Mae coach lines for open ops recipes.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import { type LureRecipe } from "../data/lureRecipes";
import {
  MATERIALS,
  canAfford,
  formatMissingMaterials,
  type Inventory,
  type MaterialId,
} from "../data/materials";
import {
  GameState,
  type BuildPhase,
  type PlacedBuilding,
} from "../GameState";
import { PAD_HARD_BLOCK_HINT, PAD_NEEDED_HINT } from "./caravanArrival";

export interface LureChecklistRow {
  key: string;
  label: string;
  met: boolean;
  detail?: string;
}

export interface LureStatus {
  recipe: LureRecipe;
  rows: LureChecklistRow[];
  /** True when every requirement is met and the finish can start. */
  ready: boolean;
  /** True when the landmark is already complete + resident settled. */
  settled: boolean;
  /** Single Mae coach line for the biggest remaining gap. */
  stillShort: string;
  site: PlacedBuilding | null;
}

export function buildingPhase(p: PlacedBuilding): BuildPhase {
  return p.phase ?? "complete";
}

export function isSitePhase(p: PlacedBuilding): boolean {
  const ph = buildingPhase(p);
  return ph === "site" || ph === "constructing";
}

export function isCompletePhase(p: PlacedBuilding): boolean {
  return buildingPhase(p) === "complete";
}

/** Mae + settled specialists. Player is the hauler — does not count. */
export function townCitizenCount(): number {
  let n = 1; // Mae
  n += GameState.data.lure.settledSpecialists.length;
  return n;
}

export function findBuildingPlacement(
  buildingId: BuildingId,
): PlacedBuilding | null {
  return (
    GameState.data.placements.find((p) => p.buildingId === buildingId) ?? null
  );
}

export function evaluateLure(recipe: LureRecipe): LureStatus {
  const site = findBuildingPlacement(recipe.builds);
  const phase = site ? buildingPhase(site) : null;
  const settled =
    !!site &&
    isCompletePhase(site) &&
    GameState.isSpecialistSettled(recipe.id);

  const hasSite = !!site;

  const ownedComplete = new Set(GameState.completedBuildings());
  const buildingRows: LureChecklistRow[] = recipe.requiresBuildings.map(
    (id) => {
      const def = BUILDINGS[id];
      return {
        key: `bldg:${id}`,
        label: def.name,
        met: ownedComplete.has(id),
      };
    },
  );

  const pop = townCitizenCount();
  const popMet = pop >= recipe.requiresPopulation;

  const inv = GameState.data.inventory;
  const mats = recipe.requiresStashMats;
  const matsMet = canAfford(inv, mats);
  const matDetail = (Object.keys(mats) as MaterialId[])
    .map((k) => {
      const need = mats[k] ?? 0;
      const have = inv[k] ?? 0;
      return `${MATERIALS[k].name} ${Math.min(have, need)}/${need}`;
    })
    .join(", ");

  const bName = BUILDINGS[recipe.builds].name;
  const arriving =
    !!site &&
    !!GameState.activeArrival() &&
    GameState.activeArrival()!.placementId === site.id;
  const hasPad = GameState.hasCaravanPad();
  const siteLabel =
    phase === "complete"
      ? `${bName} finished`
      : phase === "constructing"
        ? `${bName} going up…`
        : arriving
          ? `${bName} — caravan rolling in`
          : `${bName} site planted`;

  const rows: LureChecklistRow[] = [
    {
      key: "site",
      label: siteLabel,
      met: hasSite,
    },
    ...buildingRows,
    {
      key: "pop",
      label: `Folks in town (${recipe.requiresPopulation})`,
      met: popMet,
      detail: `${pop}/${recipe.requiresPopulation}`,
    },
    {
      key: "mats",
      label: "Stash mats for finish",
      met: matsMet,
      detail: matDetail,
    },
    {
      key: "pad",
      label: "Caravan Pad",
      met: hasPad,
    },
  ];

  const ready =
    !settled &&
    !!site &&
    phase === "site" &&
    !arriving &&
    buildingRows.every((r) => r.met) &&
    popMet &&
    matsMet;

  const stillShort = settled
    ? recipe.id === "lure_rust"
      ? "Rust has a roof — you'll find him on the porch by day, Saloon come evening."
      : `They're settled in — the ${bName}'s open for business.`
    : phase === "constructing"
      ? `They're raising the ${bName} now — hang around and watch.`
      : arriving
        ? `Caravan's rolling in for the ${bName} — watch the pad.`
        : ready && !hasPad
          ? GameState.lureConstructHardBlocked()
            ? PAD_HARD_BLOCK_HINT
            : PAD_NEEDED_HINT
          : pickStillShort(recipe, {
              hasSite: hasSite && phase !== "complete",
              buildingRows,
              popMet,
              matsMet,
              inv,
              hasPad,
            });
  return { recipe, rows, ready, settled, stillShort, site };
}

function pickStillShort(
  recipe: LureRecipe,
  state: {
    hasSite: boolean;
    buildingRows: LureChecklistRow[];
    popMet: boolean;
    matsMet: boolean;
    inv: Inventory;
    hasPad: boolean;
  },
): string {
  const bName = BUILDINGS[recipe.builds].name;
  if (!state.hasSite) {
    return `Plant the ${bName} site from the catalog.`;
  }
  const missingBldg = state.buildingRows.find((r) => !r.met);
  if (missingBldg) {
    return `We still need a ${missingBldg.label}.`;
  }
  if (!state.popMet) {
    return "Town's too quiet — need more folks around.";
  }
  if (!state.matsMet) {
    const short = formatMissingMaterials(state.inv, recipe.requiresStashMats);
    return short
      ? `Site's up — still short ${short} for the finish.`
      : "Park more mats in the pack — they'll use it to finish.";
  }
  if (!state.hasPad) {
    return GameState.lureConstructHardBlocked()
      ? PAD_HARD_BLOCK_HINT
      : PAD_NEEDED_HINT;
  }
  return "They're on the way — watch that site.";
}

export interface LureBoardPage {
  text: string;
  pageIndex: number;
  pageCount: number;
  specialistName: string;
  nextName: string | null;
  prevName: string | null;
}

/** One specialist checklist — sized for Mae's Board body on 390×780. */
export function formatLureBoardPage(pageIndex: number): LureBoardPage {
  const lures = GameState.unlockedLures();
  const pageCount = lures.length;
  const i =
    pageCount === 0
      ? 0
      : ((Math.floor(pageIndex) % pageCount) + pageCount) % pageCount;
  const recipe = lures[i];
  if (!recipe) {
    return {
      text: "Mae: Nobody's sniffing around yet.",
      pageIndex: 0,
      pageCount: 0,
      specialistName: "",
      nextName: null,
      prevName: null,
    };
  }

  const status = evaluateLure(recipe);
  // Tight lines — one page must fit Mae's Board body under the choice band.
  const lines = [
    "Mae: Neighbors I can smell coming —",
    `${recipe.specialistName} → ${BUILDINGS[recipe.builds].name}`,
  ];
  for (const row of status.rows) {
    const mark = row.met ? "✓" : "✗";
    const extra = row.detail ? `  ${row.detail}` : "";
    lines.push(`${mark} ${row.label}${extra}`);
  }
  lines.push(
    status.settled
      ? status.stillShort
      : `Still short: ${status.stillShort}`,
  );

  const next =
    pageCount > 1 ? lures[(i + 1) % pageCount]!.specialistName : null;
  const prev =
    pageCount > 1
      ? lures[(i - 1 + pageCount) % pageCount]!.specialistName
      : null;

  return {
    text: lines.join("\n"),
    pageIndex: i,
    pageCount,
    specialistName: recipe.specialistName,
    nextName: next,
    prevName: prev,
  };
}

/** All open recipes joined — debug / tests only; Board uses formatLureBoardPage. */
export function formatLureBoardBody(): string {
  const lures = GameState.unlockedLures();
  if (lures.length === 0) {
    return "Mae: Nobody's sniffing around yet.";
  }
  return lures.map((_, i) => formatLureBoardPage(i).text).join("\n\n");
}

/** Show Mae's lure choice once Campfire exists (first Mae ask). */
export function lureTalkUnlocked(): boolean {
  return GameState.completedBuildings().includes("campfire");
}

/** First ready active lure, if any. */
export function firstReadyLure(): LureStatus | null {
  for (const recipe of GameState.unlockedLures()) {
    const status = evaluateLure(recipe);
    if (status.ready) return status;
  }
  return null;
}

/** Open unfinished ops sites that already have an active recipe. */
export function openSiteStatuses(): LureStatus[] {
  return GameState.unlockedLures()
    .map(evaluateLure)
    .filter((s) => s.site && !s.settled);
}

export function statusForBuilding(id: BuildingId): LureStatus | null {
  const recipe =
    GameState.unlockedLures().find((r) => r.builds === id) ?? null;
  return recipe ? evaluateLure(recipe) : null;
}
