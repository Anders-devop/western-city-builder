/**
 * A2 — Mae Board status for Tier-2 ops upgrades.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import { type UpgradeRecipe } from "../data/upgradeRecipes";
import {
  MATERIALS,
  canAfford,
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
      label: "Materials in your pack or stash",
      met: matsMet,
      detail: matDetail,
    },
  ];

  // The Stash grows into a bigger Barn: it must have room where it stands
  const fitError =
    recipe.buildingId === "stash" && site && complete && !done
      ? GameState.barnFitError(site)
      : null;
  if (recipe.buildingId === "stash") {
    rows.push({
      key: "room",
      label: "Room for a 2×2 Barn",
      met: !fitError,
      detail: fitError ? "Move the Stash in the Build menu" : undefined,
    });
  }

  const ready =
    !fitError &&
    !done &&
    !upgrading &&
    complete &&
    specialistOk &&
    matsMet &&
    !GameState.hasActiveUpgradeJob();

  const stillShort = done
    ? `${bName} is already fully upgraded.`
    : fitError
      ? fitError
    : upgrading
      ? `The ${recipe.specialistName.toLowerCase()} is upgrading the ${bName}. Stay in town and watch.`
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
  const spec = recipe.specialistName.toLowerCase();
  if (!state.hasLandmark) {
    return `I'd finish the ${bName} first. No sense improving what isn't standing yet.`;
  }
  if (!state.specialistOk) {
    return `I'd wait for the ${spec} to settle in before changing anything.`;
  }
  if (state.busy) {
    return "One upgrade at a time. Let the other job finish first.";
  }
  if (!state.matsMet && recipe.buildingId === "stash") {
    return "A Barn takes more wood and a bit of scrap and hide. Stash some or carry it, and Mae's crew will raise it.";
  }
  if (!state.matsMet) {
    const mats = recipe.requiresStashMats;
    const names = (Object.keys(mats) as MaterialId[])
      .filter((k) => (state.inv[k] ?? 0) < (mats[k] ?? 0))
      .map((k) => MATERIALS[k].name.toLowerCase());
    const list =
      names.length <= 1
        ? (names[0] ?? "materials")
        : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return `The ${spec} could make the ${bName} sturdier, with some ${list} on hand.`;
  }
  return "You've got what's needed. Hand it over whenever you're ready.";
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
      text: "There's nothing ready to upgrade yet.",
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
  // Mae just says it: no checklist, no counts.
  const text = status.stillShort;

  const next =
    pageCount > 1
      ? upgrades[(i + 1) % pageCount]!.specialistName
      : null;

  return {
    text,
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
