/**
 * Central game state + localStorage autosave.
 * Scenes read/write through this singleton so progress survives reloads.
 *
 * Save v2: free Georama placements (buildings + roads) instead of fixed Vacant plots.
 */

import {
  BUILDINGS,
  effectiveRecipe,
  getPlaceable,
  isBuildingId,
  type BuildingId,
  type BenefitId,
  type PlaceableId,
  type RoadId,
} from "./data/buildings";
import {
  footprintTiles,
  inBounds,
  isBorder,
  isReservedPortal,
  rectsOverlap,
} from "./data/townGrid";
import {
  emptyInventory,
  type Inventory,
  type MaterialId,
  addLoot,
  canAfford,
  formatMissingMaterials,
  payCost,
} from "./data/materials";
import {
  depthGoalHint,
  getMilestone,
  isMilestoneFloor,
  scaleLootByContinue,
  type MilestoneFloor,
} from "./data/dungeonDepth";

const SAVE_KEY = "western-city-builder-v1";

export interface PlacedBuilding {
  id: number;
  buildingId: BuildingId;
  /** Top-left tile of the footprint */
  gx: number;
  gy: number;
}

export interface PlacedRoad {
  id: number;
  roadId: RoadId;
  gx: number;
  gy: number;
}

export interface DungeonProgress {
  seed: number;
  deepestFloor: number;
  /** Next floor to enter when you leave town for the dungeon */
  currentFloor: number;
  /** Milestone floors (3/5/7) whose first-clear cache was already claimed */
  milestonesClaimed: MilestoneFloor[];
  /**
   * A3b: how many floors you've Continued in this dive (0 = fresh from town).
   * Resets on Leave / Flee / death. Drives additive loot bonus.
   */
  continueStreak: number;
}

export interface SaveData {
  version: 2;
  inventory: Inventory;
  placements: PlacedBuilding[];
  roads: PlacedRoad[];
  dungeon: DungeonProgress;
  hp: number;
  maxHp: number;
  nextPlacementId: number;
}

/** Legacy v1 plot slots — only used when migrating old saves */
interface LegacyPlotState {
  id: number;
  gx: number;
  gy: number;
  buildingId: BuildingId | null;
}

interface LegacySaveV1 {
  version: 1;
  inventory?: Inventory;
  plots?: LegacyPlotState[];
  dungeon?: DungeonProgress;
  hp?: number;
  maxHp?: number;
}

function defaultSave(): SaveData {
  return {
    version: 2,
    inventory: emptyInventory(),
    placements: [],
    roads: [],
    dungeon: {
      seed: Math.floor(Math.random() * 1_000_000),
      deepestFloor: 0,
      currentFloor: 1,
      milestonesClaimed: [],
      continueStreak: 0,
    },
    hp: 100,
    maxHp: 100,
    nextPlacementId: 1,
  };
}

/** Keep dungeon progress fields complete across old saves / partial merges. */
function normalizeDungeon(
  raw: Partial<DungeonProgress> | undefined,
): DungeonProgress {
  const base = defaultSave().dungeon;
  const claimed = Array.isArray(raw?.milestonesClaimed)
    ? raw!.milestonesClaimed.filter(isMilestoneFloor)
    : [];
  return {
    seed: typeof raw?.seed === "number" ? raw.seed : base.seed,
    deepestFloor:
      typeof raw?.deepestFloor === "number" ? raw.deepestFloor : base.deepestFloor,
    currentFloor:
      typeof raw?.currentFloor === "number" ? raw.currentFloor : base.currentFloor,
    milestonesClaimed: claimed,
    continueStreak:
      typeof raw?.continueStreak === "number" && raw.continueStreak >= 0
        ? Math.floor(raw.continueStreak)
        : 0,
  };
}

function migrateV1(legacy: LegacySaveV1): SaveData {
  const next = defaultSave();
  if (legacy.inventory) {
    next.inventory = { ...emptyInventory(), ...legacy.inventory };
  }
  if (legacy.dungeon) {
    next.dungeon = normalizeDungeon({
      ...next.dungeon,
      ...legacy.dungeon,
    });
  }
  if (typeof legacy.hp === "number") next.hp = legacy.hp;
  if (typeof legacy.maxHp === "number") next.maxHp = legacy.maxHp;

  let id = 1;
  for (const plot of legacy.plots ?? []) {
    if (!plot.buildingId) continue;
    if (!(plot.buildingId in BUILDINGS)) continue;
    next.placements.push({
      id: id++,
      buildingId: plot.buildingId,
      gx: plot.gx,
      gy: plot.gy,
    });
  }
  next.nextPlacementId = id;
  return next;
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
      const parsed = JSON.parse(raw) as { version?: number };
      if (parsed.version === 1) {
        this.data = migrateV1(parsed as LegacySaveV1);
        this.recomputeMaxHp();
        this.data.hp = Math.min(this.data.hp, this.data.maxHp);
        this.save();
        return;
      }
      if (parsed.version !== 2) {
        this.data = defaultSave();
        this.save();
        return;
      }
      const v2 = parsed as SaveData;
      this.data = {
        ...defaultSave(),
        ...v2,
        version: 2,
        inventory: { ...emptyInventory(), ...v2.inventory },
        placements: Array.isArray(v2.placements) ? v2.placements : [],
        roads: Array.isArray(v2.roads) ? v2.roads : [],
        dungeon: normalizeDungeon(v2.dungeon),
        nextPlacementId:
          typeof v2.nextPlacementId === "number" ? v2.nextPlacementId : 1,
      };
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    } catch {
      this.data = defaultSave();
      this.save();
    }
  }

  /**
   * Phone / Try Live test helper: set every material to `amount`.
   * Keeps placements, roads, dungeon progress, and HP as-is.
   */
  seedAllMaterials(amount: number): void {
    const inv = emptyInventory();
    for (const k of Object.keys(inv) as MaterialId[]) {
      inv[k] = amount;
    }
    this.data.inventory = inv;
    this.save();
  }

  /**
   * Phone / Try Live helper (?interiors=1): free-place Mae's hut + Saloon + Stash
   * if missing, so enter/exit can be tested without a full Build-yard loop.
   * Does not touch materials, roads, or dungeon progress.
   */
  seedEnterableBuildings(): void {
    const spots: Array<{
      buildingId: BuildingId;
      candidates: Array<{ gx: number; gy: number }>;
    }> = [
      {
        buildingId: "maes_hut",
        candidates: [
          { gx: 2, gy: 2 },
          { gx: 1, gy: 2 },
          { gx: 3, gy: 3 },
        ],
      },
      {
        buildingId: "saloon",
        candidates: [
          { gx: 5, gy: 2 },
          { gx: 6, gy: 2 },
          { gx: 4, gy: 3 },
        ],
      },
      {
        buildingId: "stash",
        candidates: [
          { gx: 8, gy: 3 },
          { gx: 8, gy: 4 },
          { gx: 7, gy: 5 },
        ],
      },
    ];
    let changed = false;
    for (const spot of spots) {
      if (this.ownedBuildings().includes(spot.buildingId)) continue;
      // Bypass recipes — this is a debug seed, not a normal placeAt
      const open = spot.candidates.find(
        (c) => this.canPlace(spot.buildingId, c.gx, c.gy) === null,
      );
      if (!open) continue;
      this.data.placements.push({
        id: this.data.nextPlacementId++,
        buildingId: spot.buildingId,
        gx: open.gx,
        gy: open.gy,
      });
      changed = true;
    }
    if (changed) {
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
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

  ownedBuildings(): BuildingId[] {
    return this.data.placements.map((p) => p.buildingId);
  }

  hasBenefit(benefit: BenefitId): boolean {
    return this.ownedBuildings().some((id) => BUILDINGS[id].benefit === benefit);
  }

  /** Inventory soft cap — stash + Mae's hut add room */
  inventoryCap(): number {
    const base = 40;
    const bonus = this.hasBenefit("stashBonus") ? 20 : 0;
    const hut = this.hasBenefit("foremanHome") ? 5 : 0;
    return base + bonus + hut;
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

  /**
   * Dungeon loot with A3b continue-streak bonus applied, then inventory cap.
   * Use for enemies / chests / clear rewards / boss drops inside the canyon.
   */
  gainDungeonLoot(loot: Partial<Inventory>): Partial<Inventory> {
    return this.gainMaterials(
      scaleLootByContinue(loot, this.data.dungeon.continueStreak),
    );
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

  /**
   * Why a tile is blocked for a new footprint.
   * Roads do not collide with other roads or buildings for walkability —
   * buildings block buildings; roads only need empty ground (no building / portal / border).
   */
  canPlace(placeableId: PlaceableId, gx: number, gy: number): string | null {
    const def = getPlaceable(placeableId);
    const { w, h } = def.footprint;
    const tiles = footprintTiles(gx, gy, w, h);

    for (const t of tiles) {
      if (!inBounds(t.gx, t.gy)) return "Footprint goes off the map.";
      if (isBorder(t.gx, t.gy)) return "Can't build on the fence.";
      if (isReservedPortal(t.gx, t.gy)) return "That tile is a town gate.";
    }

    if (def.kind === "building") {
      if (this.ownedBuildings().includes(def.id)) {
        return "You already built that.";
      }
      for (const other of this.data.placements) {
        const o = BUILDINGS[other.buildingId].footprint;
        if (
          rectsOverlap(gx, gy, w, h, other.gx, other.gy, o.w, o.h)
        ) {
          return "Overlaps another building.";
        }
      }
      // Buildings may sit on roads (cover them) — roads stay under for look
    } else {
      // Roads: one per tile, no stacking on buildings
      for (const t of tiles) {
        if (this.data.roads.some((r) => r.gx === t.gx && r.gy === t.gy)) {
          return "Road already there.";
        }
        for (const other of this.data.placements) {
          const o = BUILDINGS[other.buildingId].footprint;
          if (
            rectsOverlap(t.gx, t.gy, 1, 1, other.gx, other.gy, o.w, o.h)
          ) {
            return "Can't pave under a building.";
          }
        }
      }
    }

    return null;
  }

  placeAt(placeableId: PlaceableId, gx: number, gy: number): string | null {
    const blocked = this.canPlace(placeableId, gx, gy);
    if (blocked) return blocked;

    const def = getPlaceable(placeableId);
    const recipe = effectiveRecipe(def, this.hasBenefit("tradeDiscount"));
    if (!canAfford(this.data.inventory, recipe)) {
      const missing = formatMissingMaterials(this.data.inventory, recipe);
      return missing
        ? `Can't afford — need ${missing}.`
        : "Can't afford — not enough materials.";
    }

    this.data.inventory = payCost(this.data.inventory, recipe);
    const id = this.data.nextPlacementId++;

    if (isBuildingId(placeableId)) {
      this.data.placements.push({
        id,
        buildingId: placeableId,
        gx,
        gy,
      });
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    } else {
      this.data.roads.push({
        id,
        roadId: placeableId,
        gx,
        gy,
      });
    }

    this.save();
    return null;
  }

  /** True if a town tile is blocked for walking (buildings only; roads are walkable). */
  isBuildingTile(gx: number, gy: number): boolean {
    for (const p of this.data.placements) {
      const fp = BUILDINGS[p.buildingId].footprint;
      if (rectsOverlap(gx, gy, 1, 1, p.gx, p.gy, fp.w, fp.h)) return true;
    }
    return false;
  }

  markFloorCleared(floor: number): void {
    this.data.dungeon.deepestFloor = Math.max(
      this.data.dungeon.deepestFloor,
      floor,
    );
    this.data.dungeon.currentFloor = floor + 1;
    this.save();
  }

  /** End the dive streak (Leave, Flee, or death). */
  resetContinueStreak(): void {
    if (this.data.dungeon.continueStreak === 0) return;
    this.data.dungeon.continueStreak = 0;
    this.save();
  }

  /** After choosing Continue — next floor gets a higher loot bonus. */
  bumpContinueStreak(): void {
    this.data.dungeon.continueStreak += 1;
    this.save();
  }

  /** True if this floor's first-clear milestone cache is still available. */
  canClaimMilestone(floor: number): boolean {
    return (
      isMilestoneFloor(floor) &&
      !this.data.dungeon.milestonesClaimed.includes(floor)
    );
  }

  /**
   * Claim first-clear milestone (or return repeat loot). Does not mark the floor
   * cleared — call markFloorCleared after applying loot in the scene.
   */
  milestoneClearLoot(floor: number): {
    loot: Partial<Inventory>;
    firstClear: boolean;
    title: string | null;
  } {
    const milestone = getMilestone(floor);
    if (!milestone) {
      return { loot: {}, firstClear: false, title: null };
    }
    const firstClear = this.canClaimMilestone(milestone.floor);
    if (firstClear) {
      this.data.dungeon.milestonesClaimed = [
        ...this.data.dungeon.milestonesClaimed,
        milestone.floor,
      ];
      this.save();
      return {
        loot: { ...milestone.firstClearLoot },
        firstClear: true,
        title: milestone.title,
      };
    }
    return {
      loot: { ...milestone.repeatClearLoot },
      firstClear: false,
      title: milestone.title,
    };
  }

  /** Town / cave toast: what depth goal is next. */
  depthGoalText(): string {
    const d = this.data.dungeon;
    return depthGoalHint(d.deepestFloor, d.milestonesClaimed, d.currentFloor);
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
