/** Build-menu symbols (emoji, placeholder until real icon art). */

import type { PlaceableId } from "./buildings";
import type { MaterialId } from "./materials";

export const PLACEABLE_ICON: Record<PlaceableId, string> = {
  campfire: "🔥",
  stash: "📦",
  well: "🪣",
  caravan_pad: "🛞",
  saloon: "🍺",
  workshop: "🔨",
  watchtower: "🗼",
  trading_post: "⚖️",
  maes_hut: "🛖",
  rusts_cabin: "🏚️",
  cals_cabin: "🏠",
  homestead: "🏡",
  road_straight: "➖",
  road_corner: "↪️",
  scenery_tree: "🌳",
  scenery_cactus: "🌵",
  scenery_boulder: "🪨",
  scenery_pond: "💧",
  scenery_flowers: "🌼",
};

export const MATERIAL_ICON: Record<MaterialId, string> = {
  wood: "🪵",
  ore: "⛏️",
  hide: "🐂",
  herbs: "🌿",
  relics: "🏺",
  scrap: "🔩",
};
