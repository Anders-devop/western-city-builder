/**
 * Which placed buildings can be entered, plus stub interior flavor.
 * Keep this separate from BuildScene / placement math so rotate-relocate PRs stay clean.
 */

import type { BuildingId } from "./buildings";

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
}

/** Enterable set: Mae's hut, Saloon, Workshop, Trading Post, Stash, Rust/Cal/Vera cabins, Homestead. */
export type EnterableBuildingId =
  | "maes_hut"
  | "saloon"
  | "workshop"
  | "trading_post"
  | "stash"
  | "rusts_cabin"
  | "cals_cabin"
  | "veras_cabin"
  | "homestead";

export const ENTERABLE_BUILDINGS: readonly EnterableBuildingId[] = [
  "maes_hut",
  "saloon",
  "workshop",
  "trading_post",
  "stash",
  "rusts_cabin",
  "cals_cabin",
  "veras_cabin",
  "homestead",
];

export function isEnterable(buildingId: BuildingId): buildingId is EnterableBuildingId {
  return (ENTERABLE_BUILDINGS as readonly string[]).includes(buildingId);
}

export const INTERIORS: Record<EnterableBuildingId, InteriorDef> = {
  maes_hut: {
    buildingId: "maes_hut",
    title: "Mae's Foreman Hut",
    blurb: "Spare crates, a coffee pot, and dusty blueprints.",
    floorColor: 0x6a4e32,
    // Keep clear of HUD blurb (top) and south door / spawn row
    // Desk tip only — player sleeps at Homestead bed or campfire.
    props: [
      { gx: 2, gy: 4, label: "Desk", color: 0x5a3a22, verb: "desk" },
      { gx: 6, gy: 4, label: "Crates", color: 0x7a5a38 },
      { gx: 4, gy: 6, label: "Pot", color: 0x4a5560 },
    ],
  },
  saloon: {
    buildingId: "saloon",
    title: "Frontier Saloon",
    blurb: "A quiet barroom. Stories wait for louder nights.",
    floorColor: 0x5a3828,
    // Sip soft-heal only — full Rest stays campfire / Homestead bed.
    props: [
      { gx: 2, gy: 4, label: "Bar", color: 0x3d2418, verb: "sip" },
      { gx: 6, gy: 4, label: "Stools", color: 0x6b4030 },
      { gx: 4, gy: 6, label: "Piano", color: 0x2a1a12 },
    ],
  },
  workshop: {
    buildingId: "workshop",
    title: "Tinker Workshop",
    blurb: "Heat, hammers, and canyon ore waiting on the anvil.",
    floorColor: 0x4a3a28,
    // Props only — Tip/Edge live on smith A Board (WES-116), not prop verbs.
    props: [
      { gx: 2, gy: 4, label: "Anvil", color: 0x5a5a62 },
      { gx: 6, gy: 4, label: "Forge", color: 0x8a3a22 },
      { gx: 4, gy: 6, label: "Bellows", color: 0x6b542e },
    ],
  },
  trading_post: {
    buildingId: "trading_post",
    title: "Trading Post",
    blurb: "Hides on the rail, a scale on the counter, caravan dust in the air.",
    floorColor: 0x5a4830,
    // Props only — trader shop Board is on the NPC (WES-98), not a counter verb.
    props: [
      { gx: 2, gy: 4, label: "Counter", color: 0x6b4a28 },
      { gx: 6, gy: 4, label: "Scale", color: 0x8a9098 },
      { gx: 4, gy: 6, label: "Crates", color: 0x7a5a38 },
    ],
  },
  stash: {
    buildingId: "stash",
    title: "Stash Shed",
    blurb: "Dry shelves for wood, scrap, and whatever else you haul.",
    floorColor: 0x5a4a32,
    props: [
      { gx: 2, gy: 4, label: "Shelves", color: 0x4a3820, verb: "browse" },
      { gx: 6, gy: 5, label: "Barrel", color: 0x6b542e },
    ],
  },
  rusts_cabin: {
    buildingId: "rusts_cabin",
    title: "Rust's Cabin",
    blurb: "A cot, a table, and canyon dust on the sill.",
    floorColor: 0x5a4228,
    props: [
      { gx: 2, gy: 4, label: "Cot", color: 0x4a3420 },
      { gx: 6, gy: 5, label: "Table", color: 0x6b4a2e },
    ],
  },
  cals_cabin: {
    buildingId: "cals_cabin",
    title: "Cal's Cabin",
    blurb: "Sparse cot, a stool, and a scarf on the peg.",
    floorColor: 0x524028,
    props: [
      { gx: 2, gy: 4, label: "Cot", color: 0x3a3020 },
      { gx: 6, gy: 5, label: "Stool", color: 0x5a4830 },
    ],
  },
  veras_cabin: {
    buildingId: "veras_cabin",
    title: "Vera's Cabin",
    blurb: "A tidy cot, a window sill, and canyon dust swept neat.",
    floorColor: 0x485040,
    props: [
      { gx: 2, gy: 4, label: "Cot", color: 0x3a4030 },
      { gx: 6, gy: 5, label: "Sill", color: 0x6a6850 },
    ],
  },
  homestead: {
    buildingId: "homestead",
    title: "Homestead",
    blurb: "Your roof. A bed waits when the trail's done.",
    floorColor: 0x5c4630,
    // Bed opens the same Rest picker as the campfire (floating A only).
    props: [
      { gx: 2, gy: 4, label: "Bed", color: 0x4a3828, verb: "rest" },
      { gx: 6, gy: 4, label: "Table", color: 0x6b4a2e },
      { gx: 4, gy: 6, label: "Trunk", color: 0x5a4028 },
    ],
  },
};

export function getInterior(buildingId: BuildingId): InteriorDef | null {
  if (!isEnterable(buildingId)) return null;
  return INTERIORS[buildingId];
}
