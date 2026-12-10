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
import { WANTS, type WantResident } from "../data/wants";

const RESIDENT_NAME: Record<WantResident, string> = {
  barkeeper: "The barkeeper",
  rust: "Rust",
  cal: "Cal",
  june: "June",
  teacher: "Miss Hale",
};

/**
 * Mae's nudge when a resident's wish is open: someone might need help.
 * Null when no wish is waiting on the player.
 */
export function wishHelpHint(): string | null {
  const open = WANTS.find((d) => {
    const st = GameState.tableWantState(d.id);
    return st.status === "active" && !st.rewarded;
  });
  if (!open) return null;
  return `${RESIDENT_NAME[open.resident]} might need help. Go and talk to them.`;
}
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
  /** Someone in town needs help with a wish, so Mae points at them. */
  helpHint: string | null;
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
    ? "Sleep at your campfire or in your Homestead bed to heal and skip ahead to morning, evening or night."
    : "Sleep at your campfire to heal and skip ahead to morning, evening or night.";
  const roofTip =
    completed.has("rusts_cabin") && !completed.has("cals_cabin")
      ? " Every new home brings a new neighbor."
      : "";
  const howToPlay = hasFire
    ? `How it works: gather wood and hide in the Forest, then ore, scrap metal and relics in the Cave, then talk to me and rebuild. Some buildings need a new neighbor to finish them. Ask me who might move in.${roofTip} ${sleepTip}`
    : "Drag to walk. Tap people and gates to talk and enter. The Forest has easy materials; the Cave has better ones. Talk to me to rebuild. You can only sleep at a built campfire.";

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
      suggestText = `A wagon is on its way. Watch it arrive at the ${BUILDINGS[lureRecipe.builds].name} site.`;
    } else {
      suggestId = null;
      suggestText = "A wagon is on its way. Watch it arrive at the site.";
    }
  } else if (constructing) {
    suggestId = constructing.recipe.builds;
    suggestText = constructing.stillShort;
  } else if (plantedSite) {
    suggestId = plantedSite.recipe.builds;
    suggestText = `${BUILDINGS[plantedSite.recipe.builds].name} site is placed. ${plantedSite.stillShort}`;
  } else if (missing.length === 0) {
    suggestText =
      "You've built everything available. Lay more roads or explore deeper in the Cave.";
  } else {
    suggestId = pickSuggestion(missing, inv, !hasFire);
    const def = BUILDINGS[suggestId];
    const recipe = GameState.placementRecipe(suggestId);
    if (isLureSiteBuilding(suggestId)) {
      if (canAfford(inv, recipe)) {
        suggestText = `Next: place the ${def.name} site (just the frame). A neighbor will finish it once the town is ready.`;
      } else {
        const short = formatMissingMaterials(inv, recipe);
        suggestText = `I'd place the ${def.name} site next. You still need ${short} for the frame.`;
      }
    } else if (canAfford(inv, recipe)) {
      suggestText = hasFire
        ? `Next: ${def.name}. You have the materials. Open the Build menu and place it. (${def.benefitText})`
        : `Build the Campfire first. You have the materials. Open the Build menu and place it somewhere central. That's where you sleep and heal.`;
    } else {
      const short = formatMissingMaterials(inv, recipe);
      if (!hasFire) {
        suggestText = `We need a campfire before anything else. Gather materials in the Forest. You still need ${short}. Then open the Build menu and place the campfire.`;
      } else {
        const needsCave = missingMaterials(inv, recipe).some(
          (m) => m.id === "ore" || m.id === "relics" || m.id === "scrap",
        );
        const caveBit = needsCave
          ? " Ore and relics come from the Cave."
          : "";
        suggestText = `I'd go for ${def.name} next (${def.benefitText}). You still need ${short}.${caveBit}`;
      }
    }
  }

  // Nudge toward a ready lure if nothing else is urgent
  if (hasFire && !constructing && !plantedSite && !arriving) {
    for (const recipe of GameState.unlockedLures()) {
      const status = evaluateLure(recipe);
      if (status.ready) {
        suggestText = `${status.recipe.specialistName} is ready to move in. Stay in town and watch the wagon arrive.`;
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
      "You don't have a campfire yet. Gather wood and scrap metal in the Forest, then talk to me and open the Build menu.";
  } else if (packUsed <= THIN_PACK) {
    forageNudge =
      "Your pack is nearly empty. Gather wood and hide in the Forest, then ore and scrap metal in the Cave.";
  } else if (forestFat && nextScrap) {
    // Cave-as-engine: Forest-fat pack still needs Canyon-only mats / scraps
    forageNudge =
      nextScrap.floor === 3 && deepest < 3
        ? "You have plenty of Forest wood. The Watchtower plans are hidden on Cave Floor 3, and blueprint scraps unlock new buildings."
        : `You have plenty of Forest materials but still need things from the Cave. Floor ${nextScrap.floor} hides ${nextScrap.title.toLowerCase()}.`;
  } else if (forestFat) {
    forageNudge =
      "You have plenty of Forest wood. For ore, relics and scrap metal, go into the Cave.";
  } else if (deepest < 1 && (owned.has("stash") || shortOnCanyon)) {
    forageNudge =
      "You have enough from the Forest. The Saloon, Workshop and job board need materials from the Cave, so head in when you're ready.";
  } else if (nextScrap && deepest < nextScrap.floor) {
    forageNudge =
      nextScrap.floor === 3
        ? "The Watchtower plans are hidden on Cave Floor 3. They unlock the Watchtower and a scout."
        : `Goal: reach Cave Floor ${nextScrap.floor}, where ${nextScrap.title.toLowerCase()} is hidden. Blueprint scraps unlock new buildings.`;
  } else if (deepest < 3 && shortOnCanyon) {
    forageNudge =
      "Need more materials? Go a floor or two deeper in the Cave. Ore, relics and rare scrap don't grow in the Forest.";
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

  return { howToPlay, suggestId, suggestText, forageNudge, helpHint: wishHelpHint() };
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
