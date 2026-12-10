/**
 * Entrance / door facing follows building rotation.
 *
 * Catalog default front is **south** at rotation 0. Each +90° clockwise
 * turns the front: south → west → north → east.
 *
 * Orientation persists as `PlacedBuilding.rotation` — no separate doorSide
 * save field. Outdoor work tiles / NPC porch stands (WES-89 isWorkTile) must
 * use these helpers so job stand points stay on the rotated door face.
 */

import {
  normalizeRotation,
  type Rotation,
} from "./buildings";
import { TILE } from "./townGrid";

export type DoorSide = "north" | "east" | "south" | "west";

/** Catalog-south front mapped through clockwise rotation. */
export function doorSideForRotation(rotation: Rotation): DoorSide {
  const r = normalizeRotation(rotation);
  if (r === 90) return "west";
  if (r === 180) return "north";
  if (r === 270) return "east";
  return "south";
}

export interface DoorWorldMark {
  side: DoorSide;
  /** Pixel center of the door slab on the building edge. */
  x: number;
  y: number;
  /** Slab size — horizontal on N/S faces, vertical on E/W. */
  slabW: number;
  slabH: number;
}

/**
 * World-space door mark for floating A, visual slab, and night glow.
 * `gx,gy,w,h` are the rotated AABB (top-left + footprint after rotation).
 */
/** Buildings with a front to show while placing. Round things (fire, wells) have none. */
export function hasFacing(buildingId: string): boolean {
  return buildingId !== "campfire" && buildingId !== "well" && buildingId !== "water_tower";
}

export function doorWorldMark(
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
  tileSize: number = TILE,
): DoorWorldMark {
  const side = doorSideForRotation(rotation);
  const cx = (gx + w / 2) * tileSize;
  const cy = (gy + h / 2) * tileSize;
  const inset = 10;
  const short = 8;

  switch (side) {
    case "north":
      return {
        side,
        x: cx,
        y: gy * tileSize + inset,
        slabW: Math.min(28, w * tileSize - 16),
        slabH: short,
      };
    case "south":
      return {
        side,
        x: cx,
        y: (gy + h) * tileSize - inset,
        slabW: Math.min(28, w * tileSize - 16),
        slabH: short,
      };
    case "west":
      return {
        side,
        x: gx * tileSize + inset,
        y: cy,
        slabW: short,
        slabH: Math.min(28, h * tileSize - 16),
      };
    case "east":
      return {
        side,
        x: (gx + w) * tileSize - inset,
        y: cy,
        slabW: short,
        slabH: Math.min(28, h * tileSize - 16),
      };
  }
}

/** Footprint edge tiles that form the door face. */
export function doorEdgeTiles(
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
): Array<{ gx: number; gy: number }> {
  const side = doorSideForRotation(rotation);
  const out: Array<{ gx: number; gy: number }> = [];
  if (side === "south") {
    for (let dx = 0; dx < w; dx++) out.push({ gx: gx + dx, gy: gy + h - 1 });
  } else if (side === "north") {
    for (let dx = 0; dx < w; dx++) out.push({ gx: gx + dx, gy });
  } else if (side === "west") {
    for (let dy = 0; dy < h; dy++) out.push({ gx, gy: gy + dy });
  } else {
    for (let dy = 0; dy < h; dy++) out.push({ gx: gx + w - 1, gy: gy + dy });
  }
  return out;
}

/**
 * Outdoor tiles immediately outside the door (1 deep along the front).
 * Used for Try Live spawns, Mae/resident porch starts, and job work tiles.
 */
export function doorOutdoorTiles(
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
): Array<{ gx: number; gy: number }> {
  const side = doorSideForRotation(rotation);
  const out: Array<{ gx: number; gy: number }> = [];
  if (side === "south") {
    for (let dx = 0; dx < w; dx++) out.push({ gx: gx + dx, gy: gy + h });
  } else if (side === "north") {
    for (let dx = 0; dx < w; dx++) out.push({ gx: gx + dx, gy: gy - 1 });
  } else if (side === "west") {
    for (let dy = 0; dy < h; dy++) out.push({ gx: gx - 1, gy: gy + dy });
  } else {
    for (let dy = 0; dy < h; dy++) out.push({ gx: gx + w, gy: gy + dy });
  }
  return out;
}

/**
 * True when a tile is on the door porch band (outdoor face ± 1 tile deep).
 * WES-89 `isWorkTile` / `pickWorkTile` should call this instead of hardcoding south.
 */
export function isDoorPorchTile(
  tileGx: number,
  tileGy: number,
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
): boolean {
  const outdoor = doorOutdoorTiles(gx, gy, w, h, rotation);
  const edge = doorEdgeTiles(gx, gy, w, h, rotation);
  // Outdoor face + one step further out + the edge itself
  for (const t of outdoor) {
    if (tileGx === t.gx && tileGy === t.gy) return true;
    const side = doorSideForRotation(rotation);
    if (side === "south" && tileGx === t.gx && tileGy === t.gy + 1) return true;
    if (side === "north" && tileGx === t.gx && tileGy === t.gy - 1) return true;
    if (side === "west" && tileGy === t.gy && tileGx === t.gx - 1) return true;
    if (side === "east" && tileGy === t.gy && tileGx === t.gx + 1) return true;
  }
  return edge.some((t) => t.gx === tileGx && t.gy === tileGy);
}

/** Prefer porch outdoor tiles from a candidate yard pool (NPC start / work). */
export function preferDoorPorchTiles(
  yard: Array<{ gx: number; gy: number }>,
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
): Array<{ gx: number; gy: number }> {
  const porch = yard.filter((t) =>
    isDoorPorchTile(t.gx, t.gy, gx, gy, w, h, rotation),
  );
  return porch.length > 0 ? porch : yard;
}

/**
 * First usable outdoor spawn tile outside the door (Try Live seeds).
 * Falls back through outdoor face tiles, then west/south of AABB.
 */
export function preferredDoorSpawnTile(
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
  isBlocked: (tx: number, ty: number) => boolean,
): { gx: number; gy: number } {
  for (const t of doorOutdoorTiles(gx, gy, w, h, rotation)) {
    if (!isBlocked(t.gx, t.gy)) return t;
  }
  // Fallbacks if the door face is fenced / reserved
  const fallbacks = [
    { gx: gx + Math.min(1, w - 1), gy: gy + h },
    { gx: Math.max(0, gx - 1), gy: gy + Math.floor(h / 2) },
    { gx: gx + w, gy: gy + Math.floor(h / 2) },
    { gx: gx + Math.floor(w / 2), gy: Math.max(0, gy - 1) },
  ];
  for (const t of fallbacks) {
    if (!isBlocked(t.gx, t.gy)) return t;
  }
  return doorOutdoorTiles(gx, gy, w, h, rotation)[0] ?? {
    gx: gx + Math.floor(w / 2),
    gy: gy + h,
  };
}

/** Chebyshev ≤ 1 of door outdoor or edge tiles — enter / floating A range. */
export function nearDoorEntrance(
  playerGx: number,
  playerGy: number,
  gx: number,
  gy: number,
  w: number,
  h: number,
  rotation: Rotation,
): boolean {
  const spots = [
    ...doorOutdoorTiles(gx, gy, w, h, rotation),
    ...doorEdgeTiles(gx, gy, w, h, rotation),
  ];
  return spots.some(
    (t) =>
      Math.max(Math.abs(playerGx - t.gx), Math.abs(playerGy - t.gy)) <= 1,
  );
}

/**
 * How much of a front face the camera can see. Doors on the south face the camera;
 * east and west faces are seen at an angle; north faces are the back, out of view.
 */
export function frontFaceAlpha(side: DoorSide): number {
  switch (side) {
    case "south":
      return 1;
    case "east":
    case "west":
      return 0.55;
    case "north":
      return 0;
  }
}
