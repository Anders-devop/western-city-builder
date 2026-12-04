/**
 * Georama-style building paint palette (Dark Cloud paint feel).
 * Mid-brightness Western tones so Night wash still leaves landmarks readable.
 */

import { BUILDINGS, type BuildingId } from "./buildings";

export type BuildingPaintId =
  | "adobe"
  | "cedar"
  | "sage"
  | "clay"
  | "slate"
  | "barn"
  | "prairie";

export interface BuildingPaint {
  id: BuildingPaintId;
  /** Wall / body fill */
  wall: number;
  /** Roof band — darker companion that still pops under dusk/night wash */
  roof: number;
}

/** Small fixed palette — pick one stain, no free RGB. */
export const BUILDING_PAINTS: Record<BuildingPaintId, BuildingPaint> = {
  adobe: { id: "adobe", wall: 0xc4a070, roof: 0x8a6848 },
  cedar: { id: "cedar", wall: 0xa85a3a, roof: 0x6a3828 },
  sage: { id: "sage", wall: 0x6a8a5a, roof: 0x4a6a3a },
  clay: { id: "clay", wall: 0xb87868, roof: 0x7a4838 },
  slate: { id: "slate", wall: 0x6a7a8a, roof: 0x4a5a6a },
  barn: { id: "barn", wall: 0xa84848, roof: 0x6a2828 },
  prairie: { id: "prairie", wall: 0xc4a048, roof: 0x8a7030 },
};

export const BUILDING_PAINT_LIST: BuildingPaint[] = Object.values(
  BUILDING_PAINTS,
);

export function isBuildingPaintId(raw: unknown): raw is BuildingPaintId {
  return typeof raw === "string" && raw in BUILDING_PAINTS;
}

export function normalizePaintId(raw: unknown): BuildingPaintId | undefined {
  return isBuildingPaintId(raw) ? raw : undefined;
}

/** Darken a hex RGB toward night-safe roof companion (~35% darker). */
export function companionRoof(wall: number): number {
  const r = Math.max(0, Math.round(((wall >> 16) & 0xff) * 0.65));
  const g = Math.max(0, Math.round(((wall >> 8) & 0xff) * 0.65));
  const b = Math.max(0, Math.round((wall & 0xff) * 0.65));
  return (r << 16) | (g << 8) | b;
}

export interface BuildingColors {
  wall: number;
  roof: number;
  /** Set when the player picked a palette stain (undefined = catalog default). */
  paintId?: BuildingPaintId;
}

/**
 * Resolve wall/roof fills for a placement.
 * Unpainted buildings keep their catalog color + a derived roof band.
 */
export function resolveBuildingColors(
  buildingId: BuildingId,
  paintId?: BuildingPaintId | null,
): BuildingColors {
  if (paintId && isBuildingPaintId(paintId)) {
    const paint = BUILDING_PAINTS[paintId];
    return { wall: paint.wall, roof: paint.roof, paintId };
  }
  const wall = BUILDINGS[buildingId]?.color ?? 0x8a6a3a;
  return { wall, roof: companionRoof(wall) };
}

/** Campfire / Caravan Pad are ground props — not paintable landmarks. */
export function isPaintableBuilding(buildingId: BuildingId): boolean {
  return buildingId !== "campfire" && buildingId !== "caravan_pad";
}
