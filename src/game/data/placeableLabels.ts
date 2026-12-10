/** Short Build-menu words: one name, one short line. */

import type { PlaceableId } from "./buildings";

export const MENU_NAME: Partial<Record<PlaceableId, string>> = {
  stash: "Stash",
  well: "Well",
  caravan_pad: "Wagon Pad",
  saloon: "Saloon",
  workshop: "Workshop",
  trading_post: "Trade Post",
  maes_hut: "Mae's Hut",
  rusts_cabin: "Rust's Cabin",
  cals_cabin: "Cal's Cabin",
};

export const MENU_TIP: Record<PlaceableId, string> = {
  campfire: "Bed and full heal",
  stash: "Stores 50 materials",
  livery_stable: "Horses rest here",
  schoolhouse: "Where the kids learn",
  well: "Town water",
  water_tower: "Water after dark",
  caravan_pad: "Builders park here",
  saloon: "+20 max HP",
  workshop: "+4 melee damage",
  watchtower: "Shows the Cave exit",
  trading_post: "Cheaper building",
  maes_hut: "+5 pack space",
  rusts_cabin: "+3 pack space",
  cals_cabin: "+3 pack space",
  homestead: "Bed, +4 pack space",
  road_straight: "Drag to draw",
  road_corner: "Road bend",
  scenery_tree: "Shade",
  scenery_cactus: "Desert green",
  scenery_boulder: "Big rock",
  scenery_pond: "Still water",
  scenery_flowers: "Walk over it",
  scenery_grave: "For Wes",
  scenery_bell: "Calls the kids",
  scenery_bridge: "Cross the creek",
  scenery_supply_post: "Hermit's drop",
  scenery_reading_nook: "Kids' primers",
};

export function menuName(id: PlaceableId, fallback: string): string {
  return MENU_NAME[id] ?? fallback;
}
