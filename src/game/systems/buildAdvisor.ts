/**
 * Town builder NPC advice: which unique building to chase next.
 * Keep rules simple and readable — director can tune the starter order later.
 */

import {
  BUILDINGS,
  BUILDING_LIST,
  type BuildingId,
} from "../data/buildings";
import { isLureSiteBuilding } from "../data/lureRecipes";
import {
  canAfford,
  formatMissingMaterials,
  missingMaterials,
  type Inventory,
} from "../data/materials";
import { GameState } from "../GameState";
import { evaluateLure, openSiteStatuses } from "./lureAdvisor";
import { prosperityAdvisorNudge } from "./prosperity";

/** Prefer these early rebuilds — campfire is always first; pad after fire. */
const STARTER_ORDER: BuildingId[] = [
  "campfire",
  "caravan_pad",
  "stash",
  "homestead",
  "well",
  "saloon",
  "workshop",
  "trading_post",
  "watchtower",
  "maes_hut",
];

/** Pack counts at or below this get a Forest/Cave nudge. */
const THIN_PACK = 6;

export interface BuildAdvice {
  /** Short line for dialogue body */
  howToPlay: string;
  /** Suggested next piece (or null if every unique building is up) */
  suggestId: BuildingId | null;
  /** Plain-language suggestion paragraph */
  suggestText: string;
  /** Extra tip when the pack is light */
  forageNudge: string | null;
}

export function buildAdvice(): BuildAdvice {
  const owned = new Set(GameState.ownedBuildings());
  const completed = new Set(GameState.completedBuildings());
  const inv = GameState.data.inventory;
  const packUsed = GameState.totalItems();
  const hasFire = completed.has("campfire");

  // D2 first-run trim when no fire; keep Cave-necessity loop copy after Campfire
  const hasHome = completed.has("homestead");
  const sleepTip = hasHome
    ? "Sleep at your campfire or your Homestead bed to heal and wake in Day, Evening, or Night."
    : "Sleep at your campfire to heal and wake in Day, Evening, or Night.";
  const roofTip =
    (completed.has("rusts_cabin") && !completed.has("cals_cabin")) ||
    (completed.has("cals_cabin") && !completed.has("veras_cabin"))
      ? " Another roof means another neighbor."
      : "";
  const howToPlay = hasFire
    ? `Loop: Forest for wood/hide → Cave for ore, scrap depth, and relics → talk to me → rebuild. Ops sites need a neighbor to finish — ask who might move in.${roofTip} ${sleepTip}`
    : "Drag to walk. A talks and enters gates. Forest = quick mats. Cave = deeper haul. Talk to me to rebuild. Sleep only at a built campfire.";

  const missing = STARTER_ORDER.filter((id) => {
    if (owned.has(id)) return false;
    if (id === "caravan_pad") return GameState.isCaravanPadUnlocked();
    return GameState.isCatalogBuildingUnlocked(id);
  });
  for (const def of BUILDING_LIST) {
    if (
      !owned.has(def.id) &&
      !missing.includes(def.id) &&
      (def.id === "caravan_pad"
        ? GameState.isCaravanPadUnlocked()
        : GameState.isCatalogBuildingUnlocked(def.id))
    ) {
      missing.push(def.id);
    }
  }

  let suggestId: BuildingId | null = null;
  let suggestText: string;

  // Unfinished ops site — steer to lure checklist
  const openSites = openSiteStatuses();
  const constructing = openSites.find(
    (s) => s.site && GameState.buildingPhaseOf(s.site) === "constructing",
  );
  const plantedSite = openSites.find(
    (s) => s.site && GameState.buildingPhaseOf(s.site) === "site",
  );
  const arriving = GameState.activeArrival();

  if (arriving) {
    const lureRecipe =
      GameState.unlockedLures().find((r) => r.id === arriving.recipeId) ?? null;
    if (lureRecipe) {
      suggestId = lureRecipe.builds;
      suggestText = `Caravan's rolling in — watch them park on the ${BUILDINGS[lureRecipe.builds].name} site.`;
    } else {
      suggestId = null;
      suggestText = "Caravan's rolling in — watch them park on the site.";
    }
  } else if (constructing) {
    suggestId = constructing.recipe.builds;
    suggestText = constructing.stillShort;
  } else if (plantedSite) {
    suggestId = plantedSite.recipe.builds;
    suggestText = `${BUILDINGS[plantedSite.recipe.builds].name} site's planted — ${plantedSite.stillShort}`;
  } else if (missing.length === 0) {
    suggestText =
      "Town's looking proud — every landmark's up. Lay more roads if you like, or delve deeper.";
  } else {
    suggestId = pickSuggestion(missing, inv, !hasFire);
    const def = BUILDINGS[suggestId];
    const recipe = GameState.placementRecipe(suggestId);
    if (isLureSiteBuilding(suggestId)) {
      if (canAfford(inv, recipe)) {
        suggestText = `Next up: plant the ${def.name} site (frame only). A neighbor finishes it when the town's ready.`;
      } else {
        const short = formatMissingMaterials(inv, recipe);
        suggestText = `I'd plant the ${def.name} site next. Still short for the frame: ${short}.`;
      }
    } else if (canAfford(inv, recipe)) {
      suggestText = hasFire
        ? `Next up: ${def.name}. You've got the mats — open the yard and plant it. (${def.benefitText})`
        : `Plant the Campfire first — you've got the mats. Open the yard and drop it somewhere central. That's where you sleep and heal.`;
    } else {
      const short = formatMissingMaterials(inv, recipe);
      if (!hasFire) {
        suggestText = `We need a campfire before anything else. Forage the Forest — still short: ${short}. Then open the yard and plant the fire.`;
      } else {
        const needsCave = missingMaterials(inv, recipe).some(
          (m) => m.id === "ore" || m.id === "relics" || m.id === "scrap",
        );
        const caveBit = needsCave
          ? " Cave gate's where ore and relics come from."
          : "";
        suggestText = `I'd chase ${def.name} next (${def.benefitText}). Still short: ${short}.${caveBit}`;
      }
    }
  }

  // Nudge toward a ready lure if nothing else is urgent
  if (hasFire && !constructing && !plantedSite && !arriving) {
    for (const recipe of GameState.unlockedLures()) {
      const status = evaluateLure(recipe);
      if (status.ready) {
        suggestText = `${status.recipe.specialistName} is ready — hang around town and watch the caravan.`;
        suggestId = status.recipe.builds;
        break;
      }
    }
  }

  // D4g: name a blueprint scrap find / next Canyon unlock when Build is quiet
  const scrapTip = GameState.blueprintMaeTip();
  if (
    hasFire &&
    !constructing &&
    !plantedSite &&
    !arriving &&
    scrapTip &&
    !GameState.isCatalogBuildingUnlocked("watchtower") &&
    !owned.has("watchtower")
  ) {
    suggestText = scrapTip;
    suggestId = null;
  }

  const deepest = GameState.data.dungeon.deepestFloor;
  const shortOnCanyon =
    (inv.ore ?? 0) < 3 || (inv.relics ?? 0) < 1 || (inv.scrap ?? 0) < 4;
  const forestFat =
    (inv.wood ?? 0) + (inv.hide ?? 0) >= 16 &&
    (inv.ore ?? 0) + (inv.relics ?? 0) + (inv.scrap ?? 0) < 6;
  const nextScrap = GameState.nextBlueprintGoal();

  // Soft once-tip: smith craft needs Canyon ore (WES-99)
  const craftTip = GameState.craftMaeCanyonTip();

  let forageNudge: string | null = null;
  if (craftTip) {
    forageNudge = craftTip;
  } else if (!hasFire) {
    forageNudge =
      "No campfire yet — Forest gate for wood and scrap, then talk to me and open the Build yard.";
  } else if (packUsed <= THIN_PACK) {
    forageNudge =
      "Pack's thin — Forest for wood/hide, then the Cave for ore and scrap depth.";
  } else if (forestFat && nextScrap) {
    // Cave-as-engine: Forest-fat pack still needs Canyon-only mats / scraps
    forageNudge =
      nextScrap.floor === 3 && deepest < 3
        ? "Pack's fat on forest wood — Floor 3 plans still in the dark. Cave teaches what Dustwell can plant."
        : `Pack's forest-fat — still need Canyon haul. Floor ${nextScrap.floor} hides ${nextScrap.title.toLowerCase()}.`;
  } else if (forestFat) {
    forageNudge =
      "Pack's fat on forest wood — Cave gate's where ore, relics, and deep scrap come from.";
  } else if (deepest < 1 && (owned.has("stash") || shortOnCanyon)) {
    forageNudge =
      "Stash is fine from the flats — Saloon scrap, Workshop ore, and the Wanted board live in the Cave. Take that gate when you're ready.";
  } else if (nextScrap && deepest < nextScrap.floor) {
    forageNudge =
      nextScrap.floor === 3
        ? "Floor 3 plans still in the dark — Cave scraps unlock Watchtower + Scout."
        : `Depth goal Floor ${nextScrap.floor} hides ${nextScrap.title.toLowerCase()} — Cave scraps unlock what Dustwell can plant.`;
  } else if (deepest < 3 && shortOnCanyon) {
    forageNudge =
      "Need more canyon haul? Push a Cave floor or two — ore, relics, and deep scrap don't grow in the sagebrush.";
  } else if (scrapTip && GameState.data.blueprints.unlocked.length > 0) {
    forageNudge = scrapTip;
  }

  // WES-87: soft prosperity nudge only while still Dust (< Stirring)
  const prosperTip = prosperityAdvisorNudge(GameState.prosperityScore());
  if (prosperTip && !forageNudge && hasFire) {
    forageNudge = prosperTip;
  } else if (prosperTip && hasFire && suggestText && !constructing && !plantedSite) {
    // Append one short line when Build advice is quiet on mats
    if (!suggestText.includes("Dust") && GameState.prosperityScore() < 20) {
      suggestText = `${suggestText} ${prosperTip}`;
    }
  }

  return { howToPlay, suggestId, suggestText, forageNudge };
}

/**
 * Prefer: campfire if missing → affordable starters → nearly affordable → first missing.
 */
function pickSuggestion(
  missing: BuildingId[],
  inv: Inventory,
  needCampfire: boolean,
): BuildingId {
  if (needCampfire && missing.includes("campfire")) return "campfire";

  const affordable = missing.filter((id) =>
    canAfford(inv, GameState.placementRecipe(id)),
  );
  if (affordable.length > 0) return affordable[0]!;

  let best = missing[0]!;
  let bestShort = Number.POSITIVE_INFINITY;
  for (const id of missing) {
    const recipe = GameState.placementRecipe(id);
    const short = missingMaterials(inv, recipe).reduce((n, m) => n + m.short, 0);
    if (short < bestShort) {
      bestShort = short;
      best = id;
    }
  }
  return best;
}
