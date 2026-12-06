/**
 * Material catalog — what you gather in forage / dungeon and spend on buildings.
 * Keep ids stable: they are saved in localStorage.
 */

export type MaterialId = "wood" | "ore" | "hide" | "herbs" | "relics" | "scrap";

export interface MaterialDef {
  id: MaterialId;
  name: string;
  color: number;
  /** Short tip shown in the HUD */
  tip: string;
}

export const MATERIALS: Record<MaterialId, MaterialDef> = {
  wood: { id: "wood", name: "Wood", color: 0x8b5a2b, tip: "Used for planks and frames" },
  ore: {
    id: "ore",
    name: "Ore",
    color: 0x7a8a9a,
    tip: "Cave only. Used for tools and nails.",
  },
  hide: { id: "hide", name: "Hide", color: 0xa67c52, tip: "Used for leather and tents" },
  herbs: { id: "herbs", name: "Herbs", color: 0x5a8f4a, tip: "Used for healing and trading" },
  relics: {
    id: "relics",
    name: "Relics",
    color: 0xd4a017,
    tip: "Cave only. Rare finds from deep floors.",
  },
  scrap: {
    id: "scrap",
    name: "Scrap metal",
    color: 0x6b6b6b,
    tip: "A little in the Forest, more in the Cave",
  },
};

export type Inventory = Record<MaterialId, number>;

export function emptyInventory(): Inventory {
  return { wood: 0, ore: 0, hide: 0, herbs: 0, relics: 0, scrap: 0 };
}

export function canAfford(inv: Inventory, cost: Partial<Inventory>): boolean {
  return (Object.keys(cost) as MaterialId[]).every(
    (k) => (inv[k] ?? 0) >= (cost[k] ?? 0),
  );
}

/** How much of each recipe mat the pack is short (empty when affordable). */
export function missingMaterials(
  inv: Inventory,
  cost: Partial<Inventory>,
): { id: MaterialId; short: number }[] {
  return (Object.keys(cost) as MaterialId[])
    .map((id) => {
      const need = cost[id] ?? 0;
      const have = inv[id] ?? 0;
      return { id, short: Math.max(0, need - have) };
    })
    .filter((m) => m.short > 0);
}

/** Player-facing shortage line: "3 Wood (have 0), 1 Ore (have 2)". */
export function formatMissingMaterials(
  inv: Inventory,
  cost: Partial<Inventory>,
): string {
  const miss = missingMaterials(inv, cost);
  if (miss.length === 0) return "";
  return miss
    .map((m) => {
      const need = cost[m.id] ?? 0;
      const have = inv[m.id] ?? 0;
      const name = MATERIALS[m.id].name;
      return `${m.short} ${name} (need ${need}, have ${have})`;
    })
    .join(", ");
}

/** Short material names for the Build yard mats strip (fits 390px). */
export const MATERIAL_SHORT: Record<MaterialId, string> = {
  wood: "W",
  ore: "O",
  hide: "H",
  herbs: "Hb",
  relics: "R",
  scrap: "Sc",
};

/** BootScene silhouette textures — world pickups + backpack rows (no letter chips). */
export const MATERIAL_ICON: Record<MaterialId, string> = {
  wood: "icon-mat-wood",
  herbs: "icon-mat-herbs",
  hide: "icon-mat-hide",
  scrap: "icon-mat-scrap",
  ore: "icon-mat-ore",
  relics: "icon-mat-relics",
};

export function materialIconKey(id: MaterialId): string {
  return MATERIAL_ICON[id];
}

export function payCost(inv: Inventory, cost: Partial<Inventory>): Inventory {
  const next = { ...inv };
  for (const k of Object.keys(cost) as MaterialId[]) {
    next[k] = Math.max(0, next[k] - (cost[k] ?? 0));
  }
  return next;
}

export function addLoot(inv: Inventory, loot: Partial<Inventory>): Inventory {
  const next = { ...inv };
  for (const k of Object.keys(loot) as MaterialId[]) {
    next[k] = (next[k] ?? 0) + (loot[k] ?? 0);
  }
  return next;
}
