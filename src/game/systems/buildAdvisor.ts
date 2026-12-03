/**
 * Town builder NPC advice: which unique building to chase next.
 * Keep rules simple and readable — director can tune the starter order later.
 */

import {
  BUILDINGS,
  BUILDING_LIST,
  effectiveRecipe,
  type BuildingId,
} from "../data/buildings";
import {
  canAfford,
  formatMissingMaterials,
  missingMaterials,
  type Inventory,
} from "../data/materials";
import { GameState } from "../GameState";

/** Prefer these early rebuilds — campfire is always first. */
const STARTER_ORDER: BuildingId[] = [
  "campfire",
  "stash",
  "workshop",
  "watchtower",
  "maes_hut",
  "well",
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
  const inv = GameState.data.inventory;
  const hasTrade = GameState.hasBenefit("tradeDiscount");
  const packUsed = GameState.totalItems();
  const hasFire = owned.has("campfire");

  // D2 first-run trim when no fire; keep Cave-necessity loop copy after Campfire
  const howToPlay = hasFire
    ? "Loop: Forest for wood/hide → Cave for ore, scrap depth, and relics → talk to me → rebuild. Rest at your campfire when you're hurt. Forest alone won't finish the town."
    : "Walk with the stick. A talks and enters gates. Forest = quick mats. Cave = deeper haul. Talk to me to rebuild. Rest only at a built campfire.";

  const missing = STARTER_ORDER.filter((id) => !owned.has(id));
  // Any catalog building not in starter order (future-proof)
  for (const def of BUILDING_LIST) {
    if (!owned.has(def.id) && !missing.includes(def.id)) missing.push(def.id);
  }

  let suggestId: BuildingId | null = null;
  let suggestText: string;

  if (missing.length === 0) {
    suggestText =
      "Town's looking proud — every landmark's up. Lay more roads if you like, or delve deeper.";
  } else {
    suggestId = pickSuggestion(missing, inv, hasTrade, !hasFire);
    const def = BUILDINGS[suggestId];
    const recipe = effectiveRecipe(def, hasTrade);
    if (canAfford(inv, recipe)) {
      suggestText = hasFire
        ? `Next up: ${def.name}. You've got the mats — open the yard and plant it. (${def.benefitText})`
        : `Plant the Campfire first — you've got the mats. Open the yard and drop it somewhere central. That's our rest fire.`;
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

  const deepest = GameState.data.dungeon.deepestFloor;
  const shortOnCanyon =
    (inv.ore ?? 0) < 3 || (inv.relics ?? 0) < 1 || (inv.scrap ?? 0) < 4;

  let forageNudge: string | null = null;
  if (!hasFire) {
    forageNudge =
      "No campfire yet — Forest gate for wood and scrap, then talk to me and open the Build yard.";
  } else if (packUsed <= THIN_PACK) {
    forageNudge =
      "Pack's thin — Forest for wood/hide, then the Cave for ore and scrap depth.";
  } else if (deepest < 1 && (owned.has("stash") || shortOnCanyon)) {
    // After the first shed (or when canyon mats are clearly missing), push Cave
    forageNudge =
      "Stash is fine from the flats — but Workshop, Well, and Mae's hut want canyon ore. Take the Cave gate when you're ready.";
  } else if (deepest < 3 && shortOnCanyon) {
    forageNudge =
      "Need more metal? Push a Cave floor or two — ore and relics don't grow in the sagebrush.";
  }

  return { howToPlay, suggestId, suggestText, forageNudge };
}

/**
 * Prefer: campfire if missing → affordable starters → nearly affordable → first missing.
 */
function pickSuggestion(
  missing: BuildingId[],
  inv: Inventory,
  hasTrade: boolean,
  needCampfire: boolean,
): BuildingId {
  if (needCampfire && missing.includes("campfire")) return "campfire";

  const affordable = missing.filter((id) =>
    canAfford(inv, effectiveRecipe(BUILDINGS[id], hasTrade)),
  );
  if (affordable.length > 0) return affordable[0]!;

  // "Almost" = fewest missing units across the recipe
  let best = missing[0]!;
  let bestShort = Number.POSITIVE_INFINITY;
  for (const id of missing) {
    const recipe = effectiveRecipe(BUILDINGS[id], hasTrade);
    const short = missingMaterials(inv, recipe).reduce((n, m) => n + m.short, 0);
    if (short < bestShort) {
      bestShort = short;
      best = id;
    }
  }
  return best;
}
