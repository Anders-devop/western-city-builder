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
import { evaluateLure } from "./lureAdvisor";

/** Prefer these early rebuilds when the town is still empty / thin. */
const STARTER_ORDER: BuildingId[] = [
  "stash",
  "well",
  "workshop",
  "watchtower",
  "maes_hut",
  "saloon",
  "trading_post",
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

  const howToPlay =
    "Loop: Forest (quick mats) → Cave (deeper haul) → talk to me → rebuild the town. Landmark sites need a neighbor to finish — ask who might move in.";

  // Unique catalog pieces not yet planted (sites count as planted)
  const missing = STARTER_ORDER.filter((id) => !owned.has(id));
  for (const def of BUILDING_LIST) {
    if (!owned.has(def.id) && !missing.includes(def.id)) missing.push(def.id);
  }

  let suggestId: BuildingId | null = null;
  let suggestText: string;

  // Lure C: if Saloon site is up but unfinished, steer to the lure checklist
  const saloonOwned = owned.has("saloon");
  const saloonDone = completed.has("saloon");
  if (saloonOwned && !saloonDone) {
    const lure = evaluateLure();
    suggestId = "saloon";
    suggestText = `Saloon site's planted — ${lure.stillShort}`;
  } else if (missing.length === 0) {
    suggestText =
      "Town's looking proud — every landmark's up. Lay more roads if you like, or delve deeper.";
  } else {
    suggestId = pickSuggestion(missing, inv, owned.size === 0);
    const def = BUILDINGS[suggestId];
    const recipe = GameState.placementRecipe(suggestId);
    if (isLureSiteBuilding(suggestId)) {
      if (canAfford(inv, recipe)) {
        suggestText = `Next up: plant the ${def.name} site (frame only). A barkeeper finishes it when the town's ready.`;
      } else {
        const short = formatMissingMaterials(inv, recipe);
        suggestText = `I'd plant the ${def.name} site next. Still short for the frame: ${short}.`;
      }
    } else if (canAfford(inv, recipe)) {
      suggestText = `Next up: ${def.name}. You've got the mats — open the yard and plant it. (${def.benefitText})`;
    } else {
      const short = formatMissingMaterials(inv, recipe);
      suggestText = `I'd chase ${def.name} next (${def.benefitText}). Still short: ${short}.`;
    }
  }

  const forageNudge =
    packUsed <= THIN_PACK
      ? "Pack's thin — hit the Forest gate for wood/scrap, or the Cave for ore and rarer finds."
      : null;

  return { howToPlay, suggestId, suggestText, forageNudge };
}

/**
 * Prefer: affordable starters → nearly affordable → first missing starter.
 * Empty town biases hard toward Stash, then Workshop.
 */
function pickSuggestion(
  missing: BuildingId[],
  inv: Inventory,
  emptyTown: boolean,
): BuildingId {
  if (emptyTown) {
    if (missing.includes("stash")) return "stash";
    if (missing.includes("workshop")) return "workshop";
  }

  const affordable = missing.filter((id) =>
    canAfford(inv, GameState.placementRecipe(id)),
  );
  if (affordable.length > 0) return affordable[0]!;

  // "Almost" = fewest missing units across the recipe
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
