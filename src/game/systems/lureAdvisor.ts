/**
 * Lure C status + Mae coach lines.
 * Keeps GameState free of circular imports with recipe data.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import {
  FOCUS_LURE,
  type LureRecipe,
} from "../data/lureRecipes";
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

/** Mae + future residents. Player is the hauler — does not count. */
export function townCitizenCount(): number {
  let n = 1; // Mae
  if (GameState.data.lure.barkeeperSettled) n += 1;
  return n;
}

export function findBuildingPlacement(
  buildingId: BuildingId,
): PlacedBuilding | null {
  return (
    GameState.data.placements.find((p) => p.buildingId === buildingId) ?? null
  );
}

export function evaluateLure(recipe: LureRecipe = FOCUS_LURE): LureStatus {
  const site = findBuildingPlacement(recipe.builds);
  const phase = site ? buildingPhase(site) : null;
  const settled =
    !!site &&
    isCompletePhase(site) &&
    (recipe.builds !== "saloon" || GameState.data.lure.barkeeperSettled);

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

  const siteLabel =
    phase === "complete"
      ? "Saloon finished"
      : phase === "constructing"
        ? "Saloon going up…"
        : "Saloon site planted";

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
  ];

  const ready =
    !settled &&
    !!site &&
    phase === "site" &&
    buildingRows.every((r) => r.met) &&
    popMet &&
    matsMet;

  const stillShort = settled
    ? "They're settled in — the Saloon's open for business."
    : phase === "constructing"
      ? "They're raising the Saloon now — hang around and watch."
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
  if (!state.hasSite) {
    return "Plant the Saloon site from the catalog.";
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
  return "They're on the way — watch that site.";
}

/** Compact Board body for Mae's lure checklist. */
export function formatLureBoardBody(status: LureStatus): string {
  const r = status.recipe;
  const lines = [
    `Mae: Next neighbor I can smell coming —`,
    "",
    `${r.specialistName} → ${BUILDINGS[r.builds].name}`,
  ];
  for (const row of status.rows) {
    const mark = row.met ? "✓" : "✗";
    const extra = row.detail ? `  ${row.detail}` : "";
    lines.push(`${mark} ${row.label}${extra}`);
  }
  lines.push("");
  lines.push(
    status.settled
      ? status.stillShort
      : `Still short: ${status.stillShort}`,
  );
  return lines.join("\n");
}

/** Show Mae's lure choice once a foundation building exists (Stash stand-in for Campfire). */
export function lureTalkUnlocked(): boolean {
  return GameState.completedBuildings().includes("stash");
}
