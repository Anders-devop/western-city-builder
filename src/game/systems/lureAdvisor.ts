/**
 * Lure A Mae coaching: one focus recipe checklist + a single "still short" line.
 * Never dump full recipe JSON into dialogue.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import {
  getLureRecipe,
  lureMatKeys,
  type LureRecipe,
  type LureRecipeId,
} from "../data/lureRecipes";
import { MATERIALS, type MaterialId } from "../data/materials";
import { GameState } from "../GameState";

export type LureGapKind =
  | "building"
  | "population"
  | "stash_mats"
  | "home"
  | "ready"
  | "settled";

export interface LureCheckRow {
  label: string;
  met: boolean;
  detail?: string;
}

export interface LureAdvice {
  recipeId: LureRecipeId;
  title: string;
  rows: LureCheckRow[];
  /** One Mae coach line — the primary gap only */
  stillShort: string;
  gap: LureGapKind;
  /** True when resident already lives in the landmark */
  settled: boolean;
  /** True when all conditions + home building are met (arrival can fire) */
  canArrive: boolean;
}

/** Hide "Who might move in?" until campfire exists when campfire-first is on main. */
export function lureDialogueUnlocked(): boolean {
  if ("campfire" in BUILDINGS) {
    return GameState.ownedBuildings().includes("campfire" as BuildingId);
  }
  return true;
}

/** Focus lure for Mae — only barkeeper in v1; closest % if more recipes later. */
export function focusLureId(): LureRecipeId {
  return "lure_barkeeper";
}

export function lureAdvice(recipeId: LureRecipeId = focusLureId()): LureAdvice {
  const recipe = getLureRecipe(recipeId);
  const owned = new Set(GameState.ownedBuildings());
  const pop = GameState.townPopulation();
  const settled = GameState.hasLureResident(recipeId);
  const homeBuilt = owned.has(recipe.homeBuilding);

  const rows: LureCheckRow[] = [];

  for (const id of recipe.requiresBuildings) {
    const name = BUILDINGS[id]?.name ?? id;
    rows.push({
      label: name,
      met: owned.has(id),
    });
  }

  rows.push({
    label: `Folks in town (${recipe.requiresPopulation})`,
    met: pop >= recipe.requiresPopulation,
    detail: `${pop}/${recipe.requiresPopulation}`,
  });

  for (const mat of lureMatKeys(recipe.requiresStashMats)) {
    const need = recipe.requiresStashMats[mat] ?? 0;
    const have = GameState.data.inventory[mat] ?? 0;
    rows.push({
      label: MATERIALS[mat].name,
      met: have >= need,
      detail: `${have}/${need}`,
    });
  }

  // Lure A: Saloon is player-placed — show it as a checklist row
  const homeName = BUILDINGS[recipe.homeBuilding].name;
  rows.push({
    label: `${homeName} raised`,
    met: homeBuilt,
  });

  const gap = primaryGap(recipe, owned, pop, homeBuilt, settled);
  const stillShort = stillShortLine(recipe, gap, owned);
  const canArrive =
    !settled &&
    homeBuilt &&
    recipe.requiresBuildings.every((id) => owned.has(id)) &&
    pop >= recipe.requiresPopulation &&
    stashMatsMet(recipe);

  return {
    recipeId,
    title: `${recipe.specialistName} → ${homeName}`,
    rows,
    stillShort,
    gap,
    settled,
    canArrive,
  };
}

/** Format Mae's lure board body (plain text; Board chrome may land later). */
export function formatLureBoard(advice: LureAdvice): string {
  const lines: string[] = [
    "Mae: Next neighbor I can smell coming —",
    "",
    advice.title,
  ];
  for (const row of advice.rows) {
    const mark = row.met ? "✓" : "✗";
    const detail = row.detail ? `  ${row.detail}` : "";
    lines.push(`${mark} ${row.label}${detail}`);
  }
  lines.push("");
  if (advice.settled) {
    lines.push(`Mae: ${advice.stillShort}`);
  } else {
    lines.push(`Still short: ${advice.stillShort}`);
  }
  return lines.join("\n");
}

function stashMatsMet(recipe: LureRecipe): boolean {
  for (const mat of lureMatKeys(recipe.requiresStashMats)) {
    const need = recipe.requiresStashMats[mat] ?? 0;
    if ((GameState.data.inventory[mat] ?? 0) < need) return false;
  }
  return true;
}

function primaryGap(
  recipe: LureRecipe,
  owned: Set<BuildingId>,
  pop: number,
  homeBuilt: boolean,
  settled: boolean,
): LureGapKind {
  if (settled) return "settled";

  for (const id of recipe.requiresBuildings) {
    if (!owned.has(id)) return "building";
  }
  if (pop < recipe.requiresPopulation) return "population";
  if (!stashMatsMet(recipe)) return "stash_mats";
  if (!homeBuilt) return "home";
  return "ready";
}

function stillShortLine(
  recipe: LureRecipe,
  gap: LureGapKind,
  owned: Set<BuildingId>,
): string {
  switch (gap) {
    case "settled":
      return `${recipe.specialistName} already settled into your ${BUILDINGS[recipe.homeBuilding].name}. Town's waking up.`;
    case "building": {
      const missing = recipe.requiresBuildings.find((id) => !owned.has(id));
      const name = missing ? BUILDINGS[missing].name : "another landmark";
      return `We still need a ${name}.`;
    }
    case "population":
      return "Town's too quiet — need more folks around before a neighbor settles in.";
    case "stash_mats": {
      const missing = formatStashShort(recipe);
      return `Park ${missing} in the Stash / pack — they'll use it when they move in.`;
    }
    case "home":
      // Lure A: conditions ready, building not up yet
      return `Raise the ${BUILDINGS[recipe.homeBuilding].name} in the yard — then the barkeeper will settle in.`;
    case "ready":
      return "Town's ready — they'll move into your Saloon.";
    default:
      return "Keep scrapin' mats and we'll figure it.";
  }
}

function formatStashShort(recipe: LureRecipe): string {
  const parts: string[] = [];
  for (const mat of lureMatKeys(recipe.requiresStashMats)) {
    const need = recipe.requiresStashMats[mat] ?? 0;
    const have = GameState.data.inventory[mat] ?? 0;
    if (have < need) {
      parts.push(`${need - have} more ${MATERIALS[mat as MaterialId].name}`);
    }
  }
  return parts.join(", ") || "more mats";
}
