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
    ? `${bName} missing`
    : upgrading
      ? `${bName} improving…`
      : done
        ? `${bName} Tier 2`
        : complete
          ? `${bName} standing`
          : `${bName} not finished`;

  const rows: UpgradeChecklistRow[] = [
    {
      key: "landmark",
      label: landmarkLabel,
      met: complete,
    },
    {
      key: "specialist",
      label: recipe.requiresSpecialistId
        ? `${recipe.specialistName} settled`
        : `${recipe.specialistName} (optional)`,
      met: specialistOk,
    },
    {
      key: "mats",
      label: "Stash mats for improve",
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
    ? `${bName}'s already reinforced — that's as far as we go for now.`
    : upgrading
      ? `They're reinforcing the ${bName} — hang around and watch.`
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
    return `Finish the ${bName} first — then we can improve it.`;
  }
  if (!state.specialistOk) {
    return `Need ${recipe.specialistName} settled before they can improve it.`;
  }
  if (state.busy) {
    return "Someone's already swinging on an improvement — wait for them.";
  }
  if (!state.matsMet) {
    const short = formatMissingMaterials(state.inv, recipe.requiresStashMats);
    return short
      ? `Still short ${short} for the improve.`
      : "Park more mats in the pack for the improve.";
  }
  return "Mats are ready — hand them over when you want the work started.";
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
      text: "Mae: Nothing standing worth improving yet.",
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
    "Mae: Improve what's standing —",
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
      : `Still short: ${status.stillShort}`,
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
