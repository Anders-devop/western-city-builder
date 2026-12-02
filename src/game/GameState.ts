/**
 * Central game state + localStorage autosave.
 * Scenes read/write through this singleton so progress survives reloads.
 */

import {
  BUILDINGS,
  effectiveRecipe,
  type BuildingId,
  type BenefitId,
} from "./data/buildings";
import {
  emptyInventory,
  type Inventory,
  type MaterialId,
  addLoot,
  canAfford,
  payCost,
} from "./data/materials";

const SAVE_KEY = "western-city-builder-v1";

export interface PlotState {
  id: number;
  /** World-ish grid coords used for layout in TownScene */
  gx: number;
  gy: number;
  buildingId: BuildingId | null;
}

export interface DungeonProgress {
  seed: number;
  deepestFloor: number;
  /** Next floor to enter when you leave town for the dungeon */
  currentFloor: number;
}

export interface SaveData {
  version: 1;
  inventory: Inventory;
  plots: PlotState[];
  dungeon: DungeonProgress;
  hp: number;
  maxHp: number;
}

const DEFAULT_PLOTS: PlotState[] = [
  { id: 0, gx: 2, gy: 2, buildingId: null },
  { id: 1, gx: 5, gy: 2, buildingId: null },
  { id: 2, gx: 8, gy: 2, buildingId: null },
  { id: 3, gx: 2, gy: 5, buildingId: null },
  { id: 4, gx: 5, gy: 5, buildingId: null },
  { id: 5, gx: 8, gy: 5, buildingId: null },
];

function defaultSave(): SaveData {
  return {
    version: 1,
    inventory: emptyInventory(),
    plots: DEFAULT_PLOTS.map((p) => ({ ...p })),
    dungeon: {
      seed: Math.floor(Math.random() * 1_000_000),
      deepestFloor: 0,
      currentFloor: 1,
    },
    hp: 100,
    maxHp: 100,
  };
}

class GameStateStore {
  data: SaveData = defaultSave();

  load(): void {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        this.data = defaultSave();
        this.save();
        return;
      }
      const parsed = JSON.parse(raw) as SaveData;
      if (parsed.version !== 1) {
        this.data = defaultSave();
        this.save();
        return;
      }
      this.data = {
        ...defaultSave(),
        ...parsed,
        inventory: { ...emptyInventory(), ...parsed.inventory },
        plots: parsed.plots?.length ? parsed.plots : DEFAULT_PLOTS.map((p) => ({ ...p })),
      };
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    } catch {
      this.data = defaultSave();
      this.save();
    }
  }

  save(): void {
    localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
  }

  reset(): void {
    this.data = defaultSave();
    this.save();
  }

  /** How many free plot slots remain */
  emptyPlotCount(): number {
    return this.data.plots.filter((p) => p.buildingId === null).length;
  }

  ownedBuildings(): BuildingId[] {
    return this.data.plots
      .map((p) => p.buildingId)
      .filter((id): id is BuildingId => id !== null);
  }

  hasBenefit(benefit: BenefitId): boolean {
    return this.ownedBuildings().some((id) => BUILDINGS[id].benefit === benefit);
  }

  /** Inventory soft cap — stash building adds room */
  inventoryCap(): number {
    const base = 40;
    const bonus = this.hasBenefit("stashBonus") ? 20 : 0;
    return base + bonus;
  }

  totalItems(): number {
    return (Object.keys(this.data.inventory) as MaterialId[]).reduce(
      (sum, k) => sum + this.data.inventory[k],
      0,
    );
  }

  gainMaterials(loot: Partial<Inventory>): Partial<Inventory> {
    const gained: Partial<Inventory> = {};
    let room = Math.max(0, this.inventoryCap() - this.totalItems());
    for (const k of Object.keys(loot) as MaterialId[]) {
      const want = loot[k] ?? 0;
      const take = Math.min(want, room);
      if (take > 0) {
        gained[k] = take;
        room -= take;
      }
    }
    this.data.inventory = addLoot(this.data.inventory, gained);
    this.save();
    return gained;
  }

  recomputeMaxHp(): void {
    const base = 100;
    const bonus = this.hasBenefit("maxHpBonus") ? 20 : 0;
    this.data.maxHp = base + bonus;
  }

  playerDamage(): number {
    return 10 + (this.hasBenefit("damageBonus") ? 4 : 0);
  }

  healOnTownReturn(): void {
    const heal = this.hasBenefit("healBonus") ? 15 : 5;
    this.data.hp = Math.min(this.data.maxHp, this.data.hp + heal);
    this.save();
  }

  takeDamage(amount: number): boolean {
    this.data.hp = Math.max(0, this.data.hp - amount);
    this.save();
    return this.data.hp <= 0;
  }

  placeBuilding(plotId: number, buildingId: BuildingId): string | null {
    const plot = this.data.plots.find((p) => p.id === plotId);
    if (!plot) return "Unknown plot.";
    if (plot.buildingId) return "That plot already has a building.";
    if (this.ownedBuildings().includes(buildingId)) {
      return "You already built that.";
    }

    const def = BUILDINGS[buildingId];
    const recipe = effectiveRecipe(def, this.hasBenefit("tradeDiscount"));
    if (!canAfford(this.data.inventory, recipe)) {
      return "Not enough materials.";
    }

    this.data.inventory = payCost(this.data.inventory, recipe);
    plot.buildingId = buildingId;
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return null;
  }

  markFloorCleared(floor: number): void {
    this.data.dungeon.deepestFloor = Math.max(
      this.data.dungeon.deepestFloor,
      floor,
    );
    this.data.dungeon.currentFloor = floor + 1;
    this.save();
  }

  inventorySummary(): string {
    const inv = this.data.inventory;
    return (Object.keys(inv) as MaterialId[])
      .filter((k) => inv[k] > 0)
      .map((k) => `${k}:${inv[k]}`)
      .join("  ") || "empty pack";
  }
}

/** Shared singleton — import this everywhere */
export const GameState = new GameStateStore();
