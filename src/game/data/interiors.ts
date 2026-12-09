/**
 * Which placed buildings can be entered, plus stub interior flavor.
 * Keep this separate from BuildScene / placement math so rotate-relocate PRs stay clean.
 */

import type { BuildingId } from "./buildings";
import type { NpcJobId } from "../systems/npcRoutines";

/** Soft D4 / bed verb on a prop — never rendered as a world label. */
export type InteriorPropVerb = "browse" | "desk" | "sip" | "rest";

export interface InteriorProp {
  /** Tile coords inside the interior map (not the town grid) */
  gx: number;
  gy: number;
  /** Code identity only — never drawn as a name tag (prefs: no freaking labels). */
  label: string;
  color: number;
  /** Optional soft interior verb (D4). */
  verb?: InteriorPropVerb;
  /** Decor you can walk over or that hangs on the wall (rug, window, poster). */
  walk?: boolean;
}

/** Who sleeps in a building's back room. "player" = the Homestead bed. */
export type BackRoomOwner = NpcJobId | "player";

/**
 * Bedroom behind the main room, reached by the north door.
 * The owner sleeps here at night (see systems/npcRoutines.ts ownerSleepsAtHome).
 */
export interface BackRoomDef {
  owner: BackRoomOwner;
  /** Soft line shown when the owner is asleep ("Mae is asleep"). */
  ownerName: string;
  blurb: string;
  floorColor: number;
  /** The bed is the prop labelled "Bed"; its tile is where the owner sleeps. */
  props: InteriorProp[];
}

export interface InteriorDef {
  buildingId: BuildingId;
  /** Short title shown in the interior HUD band */
  title: string;
  /** One-line flavor under the title */
  blurb: string;
  /** Warm room tint for floor tiles */
  floorColor: number;
  props: InteriorProp[];
  /** Bedroom door (north wall of the main room). Absent = no owner (Stash). */
  back?: BackRoomDef;
}

/** Enterable set: every building you can walk into (not Campfire, Well, Caravan pad, roads). */
export type EnterableBuildingId =
  | "maes_hut"
  | "saloon"
  | "workshop"
  | "trading_post"
  | "stash"
  | "rusts_cabin"
  | "cals_cabin"
  | "homestead"
  | "watchtower";

export const ENTERABLE_BUILDINGS: readonly EnterableBuildingId[] = [
  "maes_hut",
  "saloon",
  "workshop",
  "trading_post",
  "stash",
  "rusts_cabin",
  "cals_cabin",
  "homestead",
  "watchtower",
];

/** Tile of the north door in the main room, and the south door in the back room. */
export const BACK_DOOR_GX = 4;
/** Where the bed sits in every back room. */
export const BED_GX = 6;
export const BED_GY = 2;

const rug = (gx: number, gy: number): InteriorProp => ({ gx, gy, label: "Rug", color: 0x8a3a2a, walk: true });
const win = (gx: number): InteriorProp => ({ gx, gy: 1, label: "Window", color: 0x6aa8c8, walk: true });
const p = (gx: number, gy: number, label: string, color = 0x6b4a2e): InteriorProp => ({ gx, gy, label, color });

/** Shared bedroom dressing: window, rug, bedside table. */
const bedroomExtras = (): InteriorProp[] => [
  win(3),
  rug(5, 4),
  p(7, 2, "Nightstand"),
];

const bed = (color = 0x4a3828, verb?: InteriorPropVerb): InteriorProp => ({
  gx: BED_GX,
  gy: BED_GY,
  label: "Bed",
  color,
  verb,
});

export function isEnterable(buildingId: BuildingId): buildingId is EnterableBuildingId {
  return (ENTERABLE_BUILDINGS as readonly string[]).includes(buildingId);
}

export const INTERIORS: Record<EnterableBuildingId, InteriorDef> = {
  maes_hut: {
    buildingId: "maes_hut",
    title: "Mae's Foreman Hut",
    blurb: "Spare crates, a coffee pot and dusty blueprints.",
    floorColor: 0x6a4e32,
    // Keep clear of HUD blurb (top), the north door lane and the south door
    props: [
      { gx: 2, gy: 4, label: "Desk", color: 0x5a3a22, verb: "desk" },
      { gx: 6, gy: 4, label: "Crates", color: 0x7a5a38 },
      { gx: 4, gy: 6, label: "Pot", color: 0x4a5560 },
      p(2, 1, "Blueprints"),
      win(6),
      p(7, 6, "Stove"),
      p(1, 7, "Crate"),
      rug(4, 5),
    ],
    back: {
      owner: "mae",
      ownerName: "Mae",
      blurb: "A cot and a lantern. Mae turns in here.",
      floorColor: 0x5e442c,
      props: [...bedroomExtras(), bed(0x3a3228), { gx: 2, gy: 2, label: "Footlocker", color: 0x6b4a2e }],
    },
  },
  saloon: {
    buildingId: "saloon",
    title: "Frontier Saloon",
    blurb: "A quiet bar. The stories come out on busier nights.",
    floorColor: 0x5a3828,
    // Sip soft-heal only — full Rest stays campfire / Homestead bed.
    props: [
      { gx: 2, gy: 4, label: "Bar", color: 0x3d2418, verb: "sip" },
      { gx: 6, gy: 4, label: "Stools", color: 0x6b4030 },
      { gx: 2, gy: 7, label: "Table set", color: 0x6b4030 },
      p(2, 1, "Bottle shelf"),
      p(3, 1, "Bottle shelf"),
      win(6),
      p(6, 6, "Table set"),
      rug(4, 5),
      { gx: 6, gy: 8, label: "Stage", color: 0x7a4e2a, walk: true },
      { gx: 7, gy: 8, label: "Stage", color: 0x7a4e2a, walk: true },
      p(7, 8, "Piano"),
      p(7, 2, "Barrel"),
    ],
    back: {
      owner: "barkeeper",
      ownerName: "The barkeeper",
      blurb: "A narrow bed behind the bar.",
      floorColor: 0x52301f,
      props: [...bedroomExtras(), bed(0x4a2a22), { gx: 2, gy: 2, label: "Keg", color: 0x6b542e }],
    },
  },
  workshop: {
    buildingId: "workshop",
    title: "Tinker Workshop",
    blurb: "Heat, hammers and Cave ore waiting on the anvil.",
    floorColor: 0x4a3a28,
    // Props only — Tip/Edge live on smith A Board (WES-116), not prop verbs.
    props: [
      { gx: 2, gy: 4, label: "Anvil", color: 0x5a5a62 },
      { gx: 6, gy: 4, label: "Forge", color: 0x8a3a22 },
      { gx: 4, gy: 6, label: "Bellows", color: 0x6b542e },
      p(2, 1, "Tool rack"),
      p(3, 1, "Tool rack"),
      win(6),
      p(7, 6, "Water trough"),
      p(1, 7, "Coal sacks"),
      p(6, 8, "Workbench"),
    ],
    back: {
      owner: "smith",
      ownerName: "The smith",
      blurb: "A plain bed and a chest of tools.",
      floorColor: 0x423422,
      props: [...bedroomExtras(), bed(0x3e2f22), { gx: 2, gy: 2, label: "Tool chest", color: 0x5a5a62 }],
    },
  },
  trading_post: {
    buildingId: "trading_post",
    title: "Trading Post",
    blurb: "Hides on the rail and a scale on the counter.",
    floorColor: 0x5a4830,
    // Props only — trader shop Board is on the NPC (WES-98), not a counter verb.
    props: [
      { gx: 2, gy: 4, label: "Counter", color: 0x6b4a28 },
      { gx: 6, gy: 4, label: "Scale", color: 0x8a9098 },
      { gx: 4, gy: 6, label: "Crates", color: 0x7a5a38 },
      p(2, 1, "Shelves"),
      p(3, 1, "Shelves"),
      p(6, 1, "Shelves"),
      p(7, 2, "Hides"),
      p(7, 6, "Barrel"),
      p(1, 7, "Crates"),
      rug(5, 5),
    ],
    back: {
      owner: "trader",
      ownerName: "The trader",
      blurb: "A bed tucked between stacked hides.",
      floorColor: 0x54422c,
      props: [...bedroomExtras(), bed(0x4a3a2a), { gx: 2, gy: 2, label: "Hides", color: 0x7a5a38 }],
    },
  },
  stash: {
    buildingId: "stash",
    title: "Stash Shed",
    blurb: "Dry shelves for wood, scrap metal and whatever else you haul.",
    floorColor: 0x5a4a32,
    // A shed: nobody lives here, so no back door.
    props: [
      { gx: 2, gy: 4, label: "Shelves", color: 0x4a3820, verb: "browse" },
      { gx: 6, gy: 5, label: "Barrel", color: 0x6b542e },
      p(2, 1, "Shelves"),
      p(3, 1, "Shelves"),
      p(6, 1, "Shelves"),
      p(1, 7, "Barrel"),
      p(7, 7, "Crates"),
      p(6, 8, "Crate"),
    ],
  },
  rusts_cabin: {
    buildingId: "rusts_cabin",
    title: "Rust's Cabin",
    blurb: "A table and dust on the windowsill.",
    floorColor: 0x5a4228,
    props: [
      { gx: 2, gy: 1, label: "Stove", color: 0x3a3a40 },
      p(3, 1, "Cupboard"),
      win(6),
      p(6, 5, "Table set"),
      p(2, 6, "Armchair"),
      rug(4, 6),
      p(7, 8, "Crate"),
    ],
    back: {
      owner: "rust",
      ownerName: "Rust",
      blurb: "A cot with a patched blanket.",
      floorColor: 0x503a24,
      props: [...bedroomExtras(), bed(0x3a2a1c), { gx: 2, gy: 2, label: "Boots", color: 0x4a3820 }],
    },
  },
  cals_cabin: {
    buildingId: "cals_cabin",
    title: "Cal's Cabin",
    blurb: "A stool and a scarf on a peg.",
    floorColor: 0x524028,
    props: [
      p(2, 1, "Cupboard"),
      { gx: 6, gy: 1, label: "Peg rack", color: 0x5a4830, walk: true },
      win(7),
      p(6, 5, "Table set"),
      p(2, 6, "Armchair"),
      rug(4, 6),
      p(1, 8, "Crate"),
    ],
    back: {
      owner: "cal",
      ownerName: "Cal",
      blurb: "A bare cot by the window.",
      floorColor: 0x4a3822,
      props: [...bedroomExtras(), bed(0x322818), { gx: 2, gy: 2, label: "Peg rack", color: 0x5a4830 }],
    },
  },
  homestead: {
    buildingId: "homestead",
    title: "Homestead",
    blurb: "Your home. The bed is through the back door.",
    floorColor: 0x5c4630,
    props: [
      { gx: 2, gy: 1, label: "Stove", color: 0x3a3a40 },
      p(3, 1, "Cupboard"),
      win(6),
      p(6, 5, "Table set"),
      { gx: 2, gy: 6, label: "Armchair", color: 0x6b4a2e },
      { gx: 7, gy: 8, label: "Trunk", color: 0x5a4028 },
      rug(4, 5),
      p(7, 2, "Wardrobe"),
    ],
    back: {
      owner: "player",
      ownerName: "You",
      blurb: "Your bed. Tap it to rest.",
      floorColor: 0x624a34,
      // Bed opens the same Rest picker as the campfire (floating A only).
      props: [...bedroomExtras(), bed(0x4a3828, "rest"), { gx: 2, gy: 2, label: "Wardrobe", color: 0x5a4028 }],
    },
  },
  watchtower: {
    buildingId: "watchtower",
    title: "Watchtower",
    blurb: "A map table and a spyglass by the window.",
    floorColor: 0x4e4230,
    props: [
      { gx: 2, gy: 4, label: "Map table", color: 0x6b4a2e },
      p(6, 1, "Rifle rack"),
      p(2, 1, "Spyglass"),
      win(7),
      p(6, 5, "Crate"),
      p(1, 7, "Barrel"),
      rug(4, 6),
    ],
    back: {
      owner: "scout",
      ownerName: "The scout",
      blurb: "A hammock-narrow bunk under the lantern.",
      floorColor: 0x463a2a,
      props: [...bedroomExtras(), bed(0x3a4a2e), { gx: 2, gy: 2, label: "Lantern", color: 0x8a7a3a }],
    },
  },
};

export function getInterior(buildingId: BuildingId): InteriorDef | null {
  if (!isEnterable(buildingId)) return null;
  return INTERIORS[buildingId];
}
