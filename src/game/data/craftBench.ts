/**
 * Workshop craft bench (WES-99) — Canyon mats → watch, torch, short buffs.
 * Soft mats only; Board chrome matches barkeeper / trader. No permanent gear tree.
 * Watch + torch are must; nail kit + whetstone fill the ≤4 Board rows.
 */

import {
  MATERIALS,
  type Inventory,
  type MaterialId,
} from "./materials";

export type CraftRecipeId =
  | "pocket_watch"
  | "torch"
  | "nail_kit"
  | "whetstone"
  | "wall_lantern"
  | "axe"
  | "pickaxe"
  | "revolver_t2"
  | "revolver_t3"
  | "revolver_t4"
  | "outfit_t2"
  | "outfit_t3";

export type CraftEffectId =
  | "pocketWatch"
  | "torch"
  | "nailKit"
  | "whetstone"
  | "wallLantern"
  | "axe"
  | "pickaxe"
  | "revolver"
  | "outfit";

export interface CraftRecipe {
  id: CraftRecipeId;
  effect: CraftEffectId;
  /** Board choice label — plain words. */
  title: string;
  blurb: string;
  /** Toast after a successful craft. */
  toast: string;
  /** Short effect line shown on the Board. */
  effectLine: string;
  /** Soft mats paid from the pack. */
  cost: Partial<Inventory>;
}

/** Home Board rows (≤4) — watch + carried torch stay must. */
export const CRAFT_HOME_IDS: CraftRecipeId[] = [
  "pocket_watch",
  "torch",
  "nail_kit",
  "whetstone",
];

/** Simple crafts the player can make anywhere from the pack (no smith). */
export const CRAFT_PORTABLE_IDS: CraftRecipeId[] = [
  "torch",
  "nail_kit",
  "whetstone",
  "wall_lantern",
  "axe",
  "pickaxe",
];

/** › Other crafts — wall lantern kit (Cave mounts). */
export const CRAFT_OTHER_IDS: CraftRecipeId[] = [
  "wall_lantern",
  "axe",
  "pickaxe",
  "revolver_t2",
  "revolver_t3",
  "revolver_t4",
];

/** Smith revolver tune-ups, in order. */
export const REVOLVER_RECIPE_TIER: Partial<Record<CraftRecipeId, 2 | 3 | 4>> = {
  revolver_t2: 2,
  revolver_t3: 3,
  revolver_t4: 4,
};

/**
 * v1 recipes. Watch + torch teach time + Cave light;
 * nail / whet stay Cave→Georama sinks; wall lantern = placeable Cave pools.
 */
export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: "pocket_watch",
    effect: "pocketWatch",
    title: "Pocket watch",
    blurb: "Made from ore, scrap metal and a relic. Shows the time of day in the corner of the screen.",
    toast: "Pocket watch ready. Check the corner of the screen.",
    effectLine: "Permanent. Stays on screen once crafted.",
    cost: { ore: 2, scrap: 3, relics: 1 },
  },
  {
    id: "torch",
    effect: "torch",
    title: "Torch",
    blurb: "Made from wood and herbs from the forest. Lights the Cave for one trip. Without it the Cave is pitch black.",
    toast: "Torch ready. Take it into the Cave.",
    effectLine: "Lights one Cave trip (used up when you leave)",
    cost: { wood: 2, herbs: 2 },
  },
  {
    id: "nail_kit",
    effect: "nailKit",
    title: "Nail kit",
    blurb:
      "Made from scrap metal and ore. Your next building site costs 1 less wood, or you can use it to finish a neighbor's porch request.",
    toast: "Nail kit ready. Saves 1 wood on a site, or finishes a porch request.",
    effectLine:
      "Next site costs 1 less wood, or use it on a neighbor's porch request (until used or the next morning)",
    cost: { scrap: 4, ore: 2 },
  },
  {
    id: "whetstone",
    effect: "whetstone",
    title: "Whetstone",
    blurb: "Made from ore. Your hits do more damage for one Cave trip.",
    toast: "Whetstone ready. You hit harder in the Cave.",
    effectLine: "+1 damage for one Cave trip",
    cost: { ore: 3, scrap: 2 },
  },
  {
    id: "wall_lantern",
    effect: "wallLantern",
    title: "Wall lantern",
    blurb: "A lantern for Cave walls. Hang it to light a corridor, and refill it with scrap metal when it burns out.",
    toast: "Wall lantern ready. Hang it in the Cave.",
    effectLine: "Tap the marker next to a Cave wall to hang it (lasts 4 floors)",
    cost: { wood: 1, scrap: 2, ore: 1 },
  },
  {
    id: "axe",
    effect: "axe",
    title: "Axe",
    blurb: "Made from wood and scrap metal. Lets you chop down trees in the Forest for firewood.",
    toast: "Axe ready. Walk up to a tree in the Forest.",
    effectLine: "Permanent. Chop trees in the Forest",
    cost: { wood: 2, scrap: 2 },
  },
  {
    id: "pickaxe",
    effect: "pickaxe",
    title: "Pickaxe",
    blurb: "Made from wood, scrap metal and ore. Lets you mine ore deposits in the Cave.",
    toast: "Pickaxe ready. Look for glinting rock in the Cave.",
    effectLine: "Permanent. Mine ore deposits in the Cave",
    cost: { wood: 2, scrap: 2, ore: 1 },
  },
  {
    id: "revolver_t2",
    effect: "revolver",
    title: "Rifled barrel",
    blurb: "The Smith rifles your revolver's barrel. Shots hit harder.",
    toast: "Revolver tuned. Shots hit harder.",
    effectLine: "Permanent. Revolver damage 6 to 8",
    cost: { ore: 4, scrap: 3, relics: 1 },
  },
  {
    id: "revolver_t3",
    effect: "revolver",
    title: "Long cylinder",
    blurb: "A longer cylinder holds 8 shots and the barrel hits harder still. Needs the rifled barrel first and the cylinder plans from Cave Floor 9.",
    toast: "Revolver tuned. It holds 8 shots now.",
    effectLine: "Permanent. Damage 10, 8 shots per reload",
    cost: { ore: 6, scrap: 4, relics: 2 },
  },
  {
    id: "revolver_t4",
    effect: "revolver",
    title: "Marshal's Colt",
    blurb: "The Smith rebuilds your revolver from the Marshal's plans. Hits hardest of all. Needs the long cylinder first.",
    toast: "Revolver tuned. It's a Marshal's Colt now.",
    effectLine: "Permanent. Damage 12, 8 shots per reload",
    cost: { ore: 8, scrap: 5, relics: 3 },
  },
  {
    id: "outfit_t2",
    effect: "outfit",
    title: "Patched coat",
    blurb: "The tailor sews your coat from hide and patches it with ore rivets. Adds a little toughness.",
    toast: "The tailor patched your coat. You feel tougher.",
    effectLine: "Permanent. +10 max HP",
    cost: { hide: 3, ore: 1 },
  },
  {
    id: "outfit_t3",
    effect: "outfit",
    title: "Trail duster",
    blurb: "A long duster lined with hide, for Cave nights. Needs the patched coat first.",
    toast: "The tailor finished your trail duster.",
    effectLine: "Permanent. +20 max HP",
    cost: { hide: 5, ore: 2, scrap: 1 },
  },
];

/** Full fuel floors after place / refill (generous). */
export const WALL_LANTERN_FULL_FUEL = 4;
/** Soft cap on mounts per save. */
export const WALL_LANTERN_CAP = 6;
/** Fixed pool radius (tiles) — same family as carried torch. */
export const WALL_LANTERN_VISION_TILES = 3.5;

export function craftRecipeById(id: CraftRecipeId): CraftRecipe | undefined {
  return CRAFT_RECIPES.find((r) => r.id === id);
}

export function craftRecipesFor(ids: CraftRecipeId[]): CraftRecipe[] {
  return ids
    .map((id) => craftRecipeById(id))
    .filter((r): r is CraftRecipe => !!r);
}

/** Persisted Cave wall mount (WES-99). */
export interface WallLanternMount {
  dungeonSeed: number;
  floor: number;
  gx: number;
  gy: number;
  /** Remaining floor visits while lit; 0 = burned out. */
  fuelFloors: number;
}

export function formatCraftCost(cost: Partial<Inventory>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

/** Dense tile chip: "4 scrap · 2 ore" (≥11px on phone). */
export function formatCraftCostShort(cost: Partial<Inventory>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name.toLowerCase()}`)
    .join(" · ");
}

/** BootScene texture key for a craft tile icon. */
export function craftIconKey(id: CraftRecipeId): string {
  switch (id) {
    case "pocket_watch":
      return "icon-craft-pocket-watch";
    case "torch":
      return "icon-craft-torch";
    case "nail_kit":
      return "icon-craft-nail-kit";
    case "whetstone":
      return "icon-craft-whetstone";
    case "wall_lantern":
      return "icon-craft-wall-lantern";
    case "axe":
      return "icon-craft-axe";
    case "pickaxe":
      return "icon-craft-pickaxe";
    case "revolver_t2":
    case "revolver_t3":
    case "revolver_t4":
      return "icon-craft-revolver";
    case "outfit_t2":
    case "outfit_t3":
      return "icon-craft-outfit";
  }
}

/** Cave main-view vision (tiles) when a torch is active for this run. */
export const CAVE_TORCH_VISION_TILES = 3.6;
/** Unlit Cave: tiny glint only (≤½ tile) — pitch black beyond. */
export const CAVE_UNLIT_VISION_TILES = 0.45;
