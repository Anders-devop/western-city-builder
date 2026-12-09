/**
 * Lure C status + Mae coach lines for open ops recipes.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import { type LureRecipe } from "../data/lureRecipes";
import {
  MATERIALS,
  canAfford,
  type Inventory,
  type MaterialId,
} from "../data/materials";
import {
  GameState,
  type BuildPhase,
  type PlacedBuilding,
} from "../GameState";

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

  // Pack plus Stash: settlers build from both (GameState.buildMats)
  const inv = GameState.buildMats();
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
  const siteLabel =
    phase === "complete"
      ? `${bName} finished`
      : phase === "constructing"
        ? `${bName} under construction…`
        : arriving
          ? `${bName}: wagon on its way`
          : `${bName} site placed`;

  const rows: LureChecklistRow[] = [
    {
      key: "site",
      label: siteLabel,
      met: hasSite,
    },
    ...buildingRows,
    {
      key: "pop",
      label: `Town population (${recipe.requiresPopulation})`,
      met: popMet,
      detail: `${pop}/${recipe.requiresPopulation}`,
    },
    {
      key: "mats",
      label: "Materials in your pack or Stash to finish it",
      met: matsMet,
      detail: matDetail,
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
      ? "Rust has a cabin now. He sits on the porch by day and sleeps at home in the evening."
      : recipe.id === "lure_cal"
        ? "A new home brings a new neighbor, who sits on the porch by day and sleeps at home in the evening."
        : `They've moved in. The ${bName} is open.`
    : phase === "constructing"
      ? `The ${recipe.specialistName.toLowerCase()} is building the ${bName} now. Stay in town and watch.`
      : arriving
        ? `A wagon is on its way for the ${bName}. It'll pull up at the site.`
        : pickStillShort(recipe, {
              hasSite: hasSite && phase !== "complete",
              buildingRows,
              popMet,
              matsMet,
              inv,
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
  },
): string {
  const bName = BUILDINGS[recipe.builds].name;
  const who = `a ${recipe.specialistName.toLowerCase()}`;
  if (!state.hasSite) {
    return `A ${bName} would bring ${who} to Dustwell. Lay down a site for one and see who turns up.`;
  }
  const missingBldg = state.buildingRows.find((r) => !r.met);
  if (missingBldg) {
    return `${who[0]!.toUpperCase()}${who.slice(1)} won't settle without a ${missingBldg.label} close by. I'd start there.`;
  }
  if (!state.popMet) {
    return `Dustwell's too quiet for ${who} yet. Folks want company before they move in.`;
  }
  if (!state.matsMet) {
    const mats = recipe.requiresStashMats;
    const names = (Object.keys(mats) as MaterialId[])
      .filter((k) => (state.inv[k] ?? 0) < (mats[k] ?? 0))
      .map((k) => MATERIALS[k].name.toLowerCase());
    return names.length > 0
      ? `The site's down. The builder will want some ${joinNames(names)} on hand to finish it.`
      : "The site's down. Keep materials in your pack or Stash and the builder will finish it.";
  }
  return "They're on their way. Keep an eye on the site.";
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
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
      text: "Nobody is thinking of moving in yet.",
      pageIndex: 0,
      pageCount: 0,
      specialistName: "",
      nextName: null,
      prevName: null,
    };
  }

  const status = evaluateLure(recipe);
  // Mae just says it: no checklist, no counts.
  const text = status.stillShort;

  const next =
    pageCount > 1 ? lures[(i + 1) % pageCount]!.specialistName : null;
  const prev =
    pageCount > 1
      ? lures[(i - 1 + pageCount) % pageCount]!.specialistName
      : null;

  return {
    text,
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
    return "Nobody is thinking of moving in yet.";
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
