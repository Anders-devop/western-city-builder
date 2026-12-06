/**
 * A2 — Mae Board status for Tier-2 ops upgrades.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import { type UpgradeRecipe } from "../data/upgradeRecipes";
import {
  MATERIALS,
  canAfford,
  formatMissingMaterials,
  type Inventory,
  type MaterialId,
} from "../data/materials";
import { GameState, type PlacedBuilding } from "../GameState";

export interface UpgradeChecklistRow {
  key: string;
  label: string;
  met: boolean;
  detail?: string;
}

export interface UpgradeStatus {
  recipe: UpgradeRecipe;
  rows: UpgradeChecklistRow[];
  ready: boolean;
  /** Already at Tier 2. */
  done: boolean;
  stillShort: string;
  site: PlacedBuilding | null;
  /** True while resident is reinforcing. */
  upgrading: boolean;
}

export function evaluateUpgrade(recipe: UpgradeRecipe): UpgradeStatus {
  const site = GameState.data.placements.find(
    (p) => p.buildingId === recipe.buildingId,
  );
  const complete =
    !!site && (site.phase ?? "complete") === "complete";
  const tier = site ? GameState.buildingTierOf(site) : 1;
  const done = complete && tier >= recipe.toTier;
  const upgrading = GameState.isUpgrading(recipe.buildingId);

  const specialistOk =
    !recipe.requiresSpecialistId ||
    GameState.isSpecialistSettled(recipe.requiresSpecialistId);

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

  const bName = BUILDINGS[recipe.buildingId].name;
  const landmarkLabel = !site
    ? `${bName}: not built`
    : upgrading
      ? `${bName}: upgrade in progress…`
      : done
        ? `${bName}: upgraded`
        : complete
          ? `${bName}: built`
          : `${bName}: not finished`;

  const rows: UpgradeChecklistRow[] = [
    {
      key: "landmark",
      label: landmarkLabel,
      met: complete,
    },
    {
      key: "specialist",
      label: recipe.requiresSpecialistId
        ? `${recipe.specialistName} has moved in`
        : `${recipe.specialistName} (not required)`,
      met: specialistOk,
    },
    {
      key: "mats",
      label: "Materials in your pack for the upgrade",
      met: matsMet,
      detail: matDetail,
    },
  ];

  const ready =
    !done &&
    !upgrading &&
    complete &&
    specialistOk &&
    matsMet &&
    !GameState.hasActiveUpgradeJob();

  const stillShort = done
    ? `${bName} is already fully upgraded.`
    : upgrading
      ? `They're upgrading the ${bName}. Stay in town and watch.`
      : pickStillShort(recipe, {
          hasLandmark: complete,
          specialistOk,
          matsMet,
          inv,
          busy: GameState.hasActiveUpgradeJob(),
        });

  return { recipe, rows, ready, done, stillShort, site: site ?? null, upgrading };
}

function pickStillShort(
  recipe: UpgradeRecipe,
  state: {
    hasLandmark: boolean;
    specialistOk: boolean;
    matsMet: boolean;
    inv: Inventory;
    busy: boolean;
  },
): string {
  const bName = BUILDINGS[recipe.buildingId].name;
  if (!state.hasLandmark) {
    return `Finish the ${bName} first, then we can upgrade it.`;
  }
  if (!state.specialistOk) {
    return `The ${recipe.specialistName} needs to move in before the upgrade.`;
  }
  if (state.busy) {
    return "Another upgrade is already in progress. Wait for it to finish.";
  }
  if (!state.matsMet) {
    const short = formatMissingMaterials(state.inv, recipe.requiresStashMats);
    return short
      ? `You still need ${short} for the upgrade.`
      : "Carry more materials in your pack for the upgrade.";
  }
  return "You have the materials. Hand them over when you want the upgrade to start.";
}

export interface UpgradeBoardPage {
  text: string;
  pageIndex: number;
  pageCount: number;
  specialistName: string;
  buildingName: string;
  nextName: string | null;
  ready: boolean;
  done: boolean;
  upgrading: boolean;
}

/** One ops upgrade checklist — sized for Mae's Board body on 390×780. */
export function formatUpgradeBoardPage(pageIndex: number): UpgradeBoardPage {
  const upgrades = GameState.unlockedUpgrades();
  const pageCount = upgrades.length;
  const i =
    pageCount === 0
      ? 0
      : ((Math.floor(pageIndex) % pageCount) + pageCount) % pageCount;
  const recipe = upgrades[i];
  if (!recipe) {
    return {
      text: "Mae: There's nothing ready to upgrade yet.",
      pageIndex: 0,
      pageCount: 0,
      specialistName: "",
      buildingName: "",
      nextName: null,
      ready: false,
      done: false,
      upgrading: false,
    };
  }

  const status = evaluateUpgrade(recipe);
  const bName = BUILDINGS[recipe.buildingId].name;
  const lines = [
    "Mae: Available upgrades:",
    `${recipe.specialistName} → ${bName}`,
    `Goal: ${recipe.benefitText}`,
  ];
  for (const row of status.rows) {
    const mark = row.met ? "✓" : "✗";
    const extra = row.detail ? `  ${row.detail}` : "";
    lines.push(`${mark} ${row.label}${extra}`);
  }
  lines.push(
    status.done || status.upgrading
      ? status.stillShort
      : `Still needed: ${status.stillShort}`,
  );

  const next =
    pageCount > 1
      ? upgrades[(i + 1) % pageCount]!.specialistName
      : null;

  return {
    text: lines.join("\n"),
    pageIndex: i,
    pageCount,
    specialistName: recipe.specialistName,
    buildingName: bName,
    nextName: next,
    ready: status.ready,
    done: status.done,
    upgrading: status.upgrading,
  };
}

/** True once any unlocked ops landmark is complete (upgrade talk unlock). */
export function upgradeTalkUnlocked(): boolean {
  return GameState.unlockedUpgrades().some((r) => {
    const p = GameState.data.placements.find((x) => x.buildingId === r.buildingId);
    return !!p && (p.phase ?? "complete") === "complete";
  });
}

export function firstReadyUpgrade(): UpgradeStatus | null {
  for (const recipe of GameState.unlockedUpgrades()) {
    const status = evaluateUpgrade(recipe);
    if (status.ready) return status;
  }
  return null;
}

export function statusForUpgradeBuilding(id: BuildingId): UpgradeStatus | null {
  const recipe =
    GameState.unlockedUpgrades().find((r) => r.buildingId === id) ?? null;
  return recipe ? evaluateUpgrade(recipe) : null;
}
