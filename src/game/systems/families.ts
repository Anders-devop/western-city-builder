/**
 * Where a resident family is drawn. Pure rules so they can be tested.
 *  - Cabin finished: outside around the cabin by Day, hidden Evening/Night.
 *  - Cabin in construction: spouse helps on site, kids play nearby (Day/Evening);
 *    hidden at Night (campfire sleep) and while the caravan rolls in.
 *  - No cabin placed yet: hidden.
 */
import type { TownPeriod } from "./townTime";
import type { ArrivalVisualBeat } from "./caravanArrival";

export type FamilyPlace = "hidden" | "site" | "yard";
export type FamilyHomeState = "none" | "building" | "complete";

export interface FamilyPlaceInput {
  home: FamilyHomeState;
  period: TownPeriod;
  /** A construct job is running on this cabin (builder crew has started). */
  constructing: boolean;
  /** Beat of the caravan only when it is carrying this home's build; else null. */
  caravanBeat: ArrivalVisualBeat | null;
}

export function familyPlace(input: FamilyPlaceInput): FamilyPlace {
  if (input.home === "none") return "hidden";
  if (input.home === "complete") {
    return input.period === "day" ? "yard" : "hidden";
  }
  // Cabin placed but the caravan is still riding in: nobody is out yet.
  if (input.caravanBeat === "enter") return "hidden";
  if (input.caravanBeat === null && !input.constructing) return "hidden";
  if (input.period === "night") return "hidden";
  return "site";
}

export interface TileXY {
  gx: number;
  gy: number;
}

/**
 * Walkable tiles within `radius` of a footprint (gx,gy,w,h), excluding the
 * footprint itself. `isWander` is the town walkability check.
 */
export function familyTilesAround(
  gx: number,
  gy: number,
  w: number,
  h: number,
  radius: number,
  isWander: (x: number, y: number) => boolean,
): TileXY[] {
  const out: TileXY[] = [];
  for (let y = gy - radius; y < gy + h + radius; y++) {
    for (let x = gx - radius; x < gx + w + radius; x++) {
      const inside = x >= gx && x < gx + w && y >= gy && y < gy + h;
      if (inside) continue;
      if (!isWander(x, y)) continue;
      out.push({ gx: x, gy: y });
    }
  }
  return out;
}
