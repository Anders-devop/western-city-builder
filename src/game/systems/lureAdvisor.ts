/**
 * Lure B coach — one focus recipe, checklist rows, single "still short" line.
 * Never dumps full recipe JSON into Mae dialogue.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import {
  LURE_RECIPES,
  getLureRecipe,
  lotFitsRecipe,
  lotSizeLabel,
  type LureRecipe,
  type MarkedLot,
} from "../data/lureRecipes";
import {
  MATERIALS,
  type Inventory,
  type MaterialId,
} from "../data/materials";
import { GameState } from "../GameState";

export type CheckState = "met" | "missing";

export interface LureCheckRow {
  key: string;
  label: string;
  state: CheckState;
  /** Optional progress like "1/2" or "wood 3/8" */
  detail?: string;
}

export type LureGapKind =
  | "lot"
  | "building"
  | "population"
  | "mats"
  | "ready"
  | "done"
  | "building_now";

export interface LureFocus {
  recipe: LureRecipe;
  rows: LureCheckRow[];
  /** How many requirements are met (0–1 scale for sorting). */
  progress: number;
  gapKind: LureGapKind;
  /** Single Mae coach line — never a spreadsheet. */
  stillShort: string;
}

/** Citizen count for recipes: Mae always counts; player does not. */
export function townPopulation(): number {
  // Mae is the standing foreman NPC — always present in Dustwell.
  let n = 1;
  if (GameState.data.lure.barkeeperPresent) n += 1;
  return n;
}

function lotForRecipe(recipe: LureRecipe): MarkedLot | null {
  const lots = GameState.data.lots;
  // Prefer a reserved lot, else any lot that fits
  const reserved = lots.find(
    (l) => l.reservedFor === recipe.builds && lotFitsRecipe(l, recipe),
  );
  if (reserved) return reserved;
  return lots.find((l) => lotFitsRecipe(l, recipe)) ?? null;
}

function matProgress(
  inv: Inventory,
  need: Partial<Record<MaterialId, number>>,
): { ok: boolean; detail: string; missingLabel: string } {
  const bits: string[] = [];
  const shortBits: string[] = [];
  let ok = true;
  for (const id of Object.keys(need) as MaterialId[]) {
    const want = need[id] ?? 0;
    const have = inv[id] ?? 0;
    bits.push(`${MATERIALS[id].name.toLowerCase()} ${Math.min(have, want)}/${want}`);
    if (have < want) {
      ok = false;
      shortBits.push(`${want - have} more ${MATERIALS[id].name}`);
    }
  }
  return {
    ok,
    detail: bits.join(" · "),
    missingLabel: shortBits.join(", "),
  };
}

export function evaluateRecipe(recipe: LureRecipe): LureFocus {
  const owned = new Set(GameState.ownedBuildings());
  const inv = GameState.data.inventory;
  const construction = GameState.data.lure.construction;

  if (owned.has(recipe.builds) || GameState.data.lure.completedRecipeIds.includes(recipe.id)) {
    return {
      recipe,
      rows: [
        {
          key: "done",
          label: `${BUILDINGS[recipe.builds].name} is up`,
          state: "met",
        },
      ],
      progress: 1,
      gapKind: "done",
      stillShort: `${recipe.specialistName} already settled in — town's got their place.`,
    };
  }

  if (construction?.recipeId === recipe.id) {
    return {
      recipe,
      rows: [
        {
          key: "build",
          label: `${recipe.specialistName} raising ${BUILDINGS[recipe.builds].name}`,
          state: "met",
          detail: `stage ${construction.stage + 1}/3`,
        },
      ],
      progress: 0.95,
      gapKind: "building_now",
      stillShort: "They're on the way — watch that lot.",
    };
  }

  const rows: LureCheckRow[] = [];
  let met = 0;
  let total = 0;

  // Lot
  total += 1;
  const lot = lotForRecipe(recipe);
  const lotOk = !!lot;
  if (lotOk) met += 1;
  rows.push({
    key: "lot",
    label: `Lot ${lotSizeLabel(recipe.requiresLotSize)} marked`,
    state: lotOk ? "met" : "missing",
  });

  // Buildings
  for (const bid of recipe.requiresBuildings) {
    total += 1;
    const has = owned.has(bid);
    if (has) met += 1;
    rows.push({
      key: `b:${bid}`,
      label: `${BUILDINGS[bid].name} built`,
      state: has ? "met" : "missing",
    });
  }

  // Population
  total += 1;
  const pop = townPopulation();
  const popOk = pop >= recipe.requiresPopulation;
  if (popOk) met += 1;
  rows.push({
    key: "pop",
    label: `Folks in town (${recipe.requiresPopulation})`,
    state: popOk ? "met" : "missing",
    detail: `${pop}/${recipe.requiresPopulation}`,
  });

  // Stash mats
  const tax = recipe.requiresStashMats ?? {};
  if (Object.keys(tax).length > 0) {
    total += 1;
    const mats = matProgress(inv, tax);
    if (mats.ok) met += 1;
    rows.push({
      key: "mats",
      label: "Stash mats",
      state: mats.ok ? "met" : "missing",
      detail: mats.detail,
    });
  }

  const progress = total === 0 ? 1 : met / total;

  // Priority gap (UI spec order)
  let gapKind: LureGapKind = "ready";
  let stillShort = "They're on the way — watch that lot.";

  if (!lotOk) {
    gapKind = "lot";
    stillShort = `Stake a ${lotSizeLabel(recipe.requiresLotSize)} lot in the yard first.`;
  } else {
    const missingBuilding = recipe.requiresBuildings.find((b) => !owned.has(b));
    if (missingBuilding) {
      gapKind = "building";
      stillShort = `We still need a ${BUILDINGS[missingBuilding].name}.`;
    } else if (!popOk) {
      gapKind = "population";
      stillShort =
        "Town's too quiet — need more folks around (or finish the Saloon Regular path).";
    } else if (Object.keys(tax).length > 0) {
      const mats = matProgress(inv, tax);
      if (!mats.ok) {
        gapKind = "mats";
        stillShort = `Park ${mats.missingLabel} in the Stash / pack — they'll use it to raise their place.`;
      }
    }
  }

  if (gapKind === "ready") {
    stillShort = "They're on the way — watch that lot.";
  }

  return { recipe, rows, progress, gapKind, stillShort };
}

/** Closest incomplete recipe (or first done recipe if all complete). */
export function focusLure(recipeIndex = 0): LureFocus | null {
  if (LURE_RECIPES.length === 0) return null;
  const scored = LURE_RECIPES.map((r) => evaluateRecipe(r)).sort(
    (a, b) => {
      // Prefer incomplete with highest progress, then ready
      const aDone = a.gapKind === "done" ? 1 : 0;
      const bDone = b.gapKind === "done" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return b.progress - a.progress;
    },
  );
  const incomplete = scored.filter((f) => f.gapKind !== "done");
  const pool = incomplete.length > 0 ? incomplete : scored;
  const idx = ((recipeIndex % pool.length) + pool.length) % pool.length;
  return pool[idx] ?? null;
}

export function nextFocusIndex(current: number): number {
  return current + 1;
}

export function formatChecklistBody(focus: LureFocus): string {
  const name = focus.recipe.specialistName;
  const builds = BUILDINGS[focus.recipe.builds].name;
  const lines = [
    `Mae: Next neighbor I can smell coming —`,
    ``,
    `${name} → ${builds}`,
  ];
  for (const row of focus.rows) {
    if (row.key === "done" || row.key === "build") {
      lines.push(`• ${row.label}${row.detail ? `  ${row.detail}` : ""}`);
      continue;
    }
    const glyph = row.state === "met" ? "✓" : "✗";
    const detail = row.detail ? `  ${row.detail}` : "";
    lines.push(`${glyph} ${row.label}${detail}`);
  }
  if (focus.gapKind === "done" || focus.gapKind === "building_now") {
    lines.push(``, focus.stillShort);
  } else {
    lines.push(``, `Still short: ${focus.stillShort}`);
  }
  return lines.join("\n");
}

/** True when Mae should offer the lure choice (town has started rebuilding). */
export function lureChoiceAvailable(): boolean {
  // Campfire-first when that building exists; until then, any foundation building.
  const owned = GameState.ownedBuildings();
  if (owned.includes("stash" as BuildingId) || owned.includes("well" as BuildingId)) {
    return true;
  }
  // Also allow if a lot is already staked (player practiced early)
  return GameState.data.lots.length > 0;
}

export function recipeById(id: string): LureRecipe | undefined {
  return getLureRecipe(id);
}
