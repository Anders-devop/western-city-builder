/**
 * Which placed buildings can be entered, plus stub interior flavor.
 * Keep this separate from BuildScene / placement math so rotate-relocate PRs stay clean.
 */

import { BUILDINGS, STASH_BARN_FOOTPRINT, type BuildingId } from "./buildings";
import type { NpcJobId } from "../systems/npcRoutines";

/** Soft D4 / bed verb on a prop — never rendered as a world label. */
export type InteriorPropVerb = "browse" | "desk" | "sip" | "rest" | "bin";

export interface InteriorProp {
  /** Tile coords inside the interior map (not the town grid) */
  gx: number;
  gy: number;
  /** Code identity only — never drawn as a name tag (prefs: no freaking labels). */
  label: string;
  color: number;
  /** Optional soft interior verb (D4). */
  verb?: InteriorPropVerb;
  /** Barn only: which stash slot this crate opens (0 = first). */
  bin?: number;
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
  /** Where the shop owner stands while working (tile in the main room). */
  npcSpot?: { gx: number; gy: number };
  /** Saloon customer seats (tiles in the main room). */
  seats?: Array<{ gx: number; gy: number }>;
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
  | "watchtower"
  | "schoolhouse";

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
  "schoolhouse",
];

/**
 * Room size follows the outside footprint: 1 outdoor tile = about 3 interior
 * tiles of floor (plus walls). 1 wide = 5 floor columns, 2 wide = 7; 1 deep =
 * 4 floor rows, 2 deep = 7. Bedrooms share the width and are 3 rows deep.
 */
export function interiorRoomSize(
  buildingId: BuildingId,
  room: "front" | "back",
): { w: number; h: number } {
  // Only the Barn (the upgraded Stash) can be entered, and it is 2×2 outside
  const fp = buildingId === "stash" ? STASH_BARN_FOOTPRINT : BUILDINGS[buildingId].footprint;
  const w = (fp.w >= 2 ? 7 : 5) + 2;
  const h = room === "back" ? 5 : (fp.h >= 2 ? 7 : 4) + 2;
  return { w, h };
}

/** Column of the doors: the middle of the room. */
export function interiorDoorGx(roomW: number): number {
  return Math.floor(roomW / 2);
}

/** Bed tile in a bedroom: top-right corner of the floor. */
export function bedTile(buildingId: BuildingId): { gx: number; gy: number } {
  return { gx: interiorRoomSize(buildingId, "back").w - 2, gy: 1 };
}

const rug = (gx: number, gy: number): InteriorProp => ({ gx, gy, label: "Rug", color: 0x8a3a2a, walk: true });
const win = (gx: number): InteriorProp => ({ gx, gy: 1, label: "Window", color: 0x6aa8c8, walk: true });
const p = (gx: number, gy: number, label: string, color = 0x6b4a2e): InteriorProp => ({ gx, gy, label, color });
const wall = (gx: number, label: string): InteriorProp => ({ gx, gy: 1, label, color: 0x6b4a2e, walk: true });

/** Bedroom: bed in the corner, nightstand, window, rug, one owner prop. */
function bedroom(
  id: EnterableBuildingId,
  extra: string,
  bedColor: number,
  verb?: InteriorPropVerb,
): InteriorProp[] {
  const { w } = interiorRoomSize(id, "back");
  const door = interiorDoorGx(w);
  const b = bedTile(id);
  return [
    { gx: b.gx, gy: b.gy, label: "Bed", color: bedColor, verb },
    p(b.gx - 1, 1, "Nightstand"),
    win(2),
    rug(door, 2),
    p(1, 1, extra),
  ];
}

export function isEnterable(buildingId: BuildingId): buildingId is EnterableBuildingId {
  return (ENTERABLE_BUILDINGS as readonly string[]).includes(buildingId);
}

export const INTERIORS: Record<EnterableBuildingId, InteriorDef> = {
  maes_hut: {
    buildingId: "maes_hut",
    title: "Mae's Foreman Hut",
    blurb: "Spare crates, a coffee pot and dusty blueprints.",
    floorColor: 0x6a4e32,
    props: [
      wall(2, "Blueprints"), wall(3, "Blueprints"), win(6),
      { gx: 2, gy: 3, label: "Desk", color: 0x5a3a22, verb: "desk" },
      { gx: 6, gy: 3, label: "Crates", color: 0x7a5a38 },
      p(3, 5, "Pot"), p(7, 5, "Stove"), p(1, 6, "Crate"), rug(4, 4),
    ],
    back: {
      owner: "mae",
      ownerName: "Mae",
      blurb: "A cot and a lantern. Mae turns in here.",
      floorColor: 0x5e442c,
      props: bedroom("maes_hut", "Footlocker", 0x3a3228),
    },
  },
  saloon: {
    buildingId: "saloon",
    title: "Frontier Saloon",
    blurb: "A quiet bar. The stories come out on busier nights.",
    floorColor: 0x5a3828,
    npcSpot: { gx: 2, gy: 2 },
    seats: [{ gx: 5, gy: 3 }, { gx: 7, gy: 3 }],
    props: [
      p(2, 1, "Bottle shelf"), p(3, 1, "Bottle shelf"), win(6), p(7, 1, "Barrel"),
      { gx: 2, gy: 3, label: "Bar", color: 0x3d2418, verb: "sip" },
      { gx: 6, gy: 3, label: "Stools", color: 0x6b4030 },
      p(2, 5, "Table set"), p(6, 5, "Table set"), rug(4, 4),
      { gx: 6, gy: 7, label: "Stage", color: 0x7a4e2a, walk: true },
      { gx: 7, gy: 7, label: "Stage", color: 0x7a4e2a, walk: true },
      p(7, 7, "Piano"),
    ],
    back: {
      owner: "barkeeper",
      ownerName: "The barkeeper",
      blurb: "A narrow bed behind the bar.",
      floorColor: 0x52301f,
      props: bedroom("saloon", "Keg", 0x4a2a22),
    },
  },
  workshop: {
    buildingId: "workshop",
    title: "Tinker Workshop",
    blurb: "Heat, hammers and Cave ore waiting on the anvil.",
    floorColor: 0x4a3a28,
    npcSpot: { gx: 2, gy: 2 },
    props: [
      p(1, 1, "Tool rack"), p(2, 1, "Tool rack"), win(3),
      p(6, 1, "Forge"), p(7, 1, "Bellows"),
      p(1, 3, "Coal sacks"), p(2, 3, "Anvil"),
      p(6, 3, "Workbench"), p(7, 3, "Water trough"),
    ],
    back: {
      owner: "smith",
      ownerName: "The smith",
      blurb: "A plain bed and a chest of tools.",
      floorColor: 0x423422,
      props: bedroom("workshop", "Tool chest", 0x3e2f22),
    },
  },
  trading_post: {
    buildingId: "trading_post",
    title: "Trading Post",
    blurb: "Hides on the rail and a scale on the counter.",
    floorColor: 0x5a4830,
    npcSpot: { gx: 2, gy: 2 },
    props: [
      p(1, 1, "Shelves"), p(2, 1, "Shelves"), p(6, 1, "Shelves"), p(7, 1, "Shelves"), win(5),
      p(2, 3, "Counter"), p(3, 3, "Scale"),
      p(1, 3, "Hides"), p(6, 3, "Barrel"), p(7, 3, "Crates"), rug(5, 2),
    ],
    back: {
      owner: "trader",
      ownerName: "The trader",
      blurb: "A bed tucked between stacked hides.",
      floorColor: 0x54422c,
      props: bedroom("trading_post", "Hides", 0x4a3a2a),
    },
  },
  stash: {
    // The Stash is a plain storage spot; only its upgrade, the Barn, can be entered.
    buildingId: "stash",
    title: "Barn",
    blurb: "Hay, harness and room for everything the town hauls in.",
    floorColor: 0x5a4a32,
    // A barn: nobody lives here, so no back door.
    // Six stash crates along the walls (tap one to open that stash), plus the
    // shelves that read out the total. A crate with no stash behind it is empty.
    props: [
      { gx: 1, gy: 1, label: "Crates", color: 0x6a4a28, verb: "bin", bin: 0 },
      { gx: 2, gy: 1, label: "Crates", color: 0x6a4a28, verb: "bin", bin: 1 },
      { gx: 6, gy: 1, label: "Crates", color: 0x6a4a28, verb: "bin", bin: 2 },
      { gx: 1, gy: 3, label: "Crates", color: 0x6a4a28, verb: "bin", bin: 3 },
      { gx: 7, gy: 3, label: "Crates", color: 0x6a4a28, verb: "bin", bin: 4 },
      { gx: 1, gy: 5, label: "Crates", color: 0x6a4a28, verb: "bin", bin: 5 },
      { gx: 7, gy: 1, label: "Shelves", color: 0x4a3820, verb: "browse" },
      p(7, 5, "Barrel"), p(6, 5, "Crate"),
    ],
  },
  rusts_cabin: {
    buildingId: "rusts_cabin",
    title: "Rust's Cabin",
    blurb: "A table and dust on the windowsill.",
    floorColor: 0x5a4228,
    props: [
      p(1, 1, "Stove"), p(2, 1, "Cupboard"), win(5),
      p(1, 3, "Armchair"), p(5, 3, "Table set"), rug(3, 3),
    ],
    back: {
      owner: "rust",
      ownerName: "Rust",
      blurb: "A cot with a patched blanket.",
      floorColor: 0x503a24,
      props: bedroom("rusts_cabin", "Boots", 0x3a2a1c),
    },
  },
  cals_cabin: {
    buildingId: "cals_cabin",
    title: "Cal's Cabin",
    blurb: "A stool and a scarf on a peg.",
    floorColor: 0x524028,
    props: [
      p(1, 1, "Cupboard"), wall(2, "Peg rack"), win(5),
      p(1, 3, "Crate"), p(5, 3, "Table set"), rug(3, 3),
    ],
    back: {
      owner: "cal",
      ownerName: "Cal",
      blurb: "A bare cot by the window.",
      floorColor: 0x4a3822,
      props: bedroom("cals_cabin", "Peg rack", 0x322818),
    },
  },
  homestead: {
    buildingId: "homestead",
    title: "Homestead",
    blurb: "Your home. The bed is through the back door.",
    floorColor: 0x5c4630,
    props: [
      p(1, 1, "Cupboard"), p(2, 1, "Stove"), p(3, 1, "Cupboard"), win(6),
      p(2, 4, "Armchair"), p(6, 4, "Table set"), p(7, 6, "Trunk"), rug(4, 4),
    ],
    back: {
      owner: "player",
      ownerName: "You",
      blurb: "Your bed. Tap it to rest.",
      floorColor: 0x624a34,
      // Bed opens the same Rest picker as the campfire (floating A only).
      props: bedroom("homestead", "Wardrobe", 0x4a3828, "rest"),
    },
  },
  schoolhouse: {
    buildingId: "schoolhouse",
    title: "Schoolhouse",
    blurb: "Rows of small desks and a slate board.",
    floorColor: 0x5a4a34,
    // One classroom: no owner room. Miss Hale stands by her desk by day.
    props: [
      wall(4, "Slate board"), win(1), win(7),
      p(6, 2, "Desk"),
      p(2, 3, "Desk"), p(6, 3, "Desk"), p(3, 4, "Desk"),
      p(5, 4, "Desk"), p(2, 5, "Desk"), p(6, 5, "Desk"),
    ],
    npcSpot: { gx: 4, gy: 2 },
  },
  watchtower: {
    buildingId: "watchtower",
    title: "Watchtower",
    blurb: "A map table and a spyglass by the window.",
    floorColor: 0x4e4230,
    props: [
      p(1, 1, "Spyglass"), win(4), p(5, 1, "Rifle rack"),
      p(1, 3, "Map table"), p(5, 3, "Crate"), p(5, 5, "Barrel"), rug(3, 5),
    ],
    back: {
      owner: "scout",
      ownerName: "The scout",
      blurb: "A narrow bunk under the lantern.",
      floorColor: 0x463a2a,
      props: bedroom("watchtower", "Lantern", 0x3a4a2e),
    },
  },
};

export function getInterior(buildingId: BuildingId): InteriorDef | null {
  if (!isEnterable(buildingId)) return null;
  return INTERIORS[buildingId];
}
