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
  normalizeRotation,
  rotatedFootprint,
  type BuildingId,
  type BenefitId,
  type PlaceableId,
  type RoadId,
  type Rotation,
} from "./data/buildings";
import {
  LURE_RECIPES,
  isLureLockedBuilding,
  lotFitsRecipe,
  lotFootprint,
  type LotSize,
  type MarkedLot,
} from "./data/lureRecipes";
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

/** Active specialist construction on a staked lot (Lure B). */
export interface LureConstruction {
  recipeId: string;
  lotId: number;
  /** Wall-clock ms when staging began (Date.now). */
  startedAt: number;
  /** 0–2 visual build steps before the landmark appears. */
  stage: 0 | 1 | 2;
}

export interface LureSave {
  completedRecipeIds: string[];
  construction: LureConstruction | null;
  /** Barkeeper (or future specialists) counts toward population. */
  barkeeperPresent: boolean;
}

export interface PlacedBuilding {
  id: number;
  buildingId: BuildingId;
  /** Top-left tile of the footprint */
  gx: number;
  gy: number;
  /** Clockwise orientation; 90/270 swaps footprint w↔h */
  rotation: Rotation;
}

export interface PlacedRoad {
  id: number;
  roadId: RoadId;
  gx: number;
  gy: number;
  rotation: Rotation;
}

/** Options when checking / applying a footprint (relocate ignores self). */
export interface PlaceOptions {
  rotation?: Rotation;
  /** Skip collision against this existing building placement id */
  ignorePlacementId?: number;
  /** Skip collision against this existing road placement id */
  ignoreRoadId?: number;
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
  /** Lure B — sized empty lots waiting for a specialist build. */
  lots: MarkedLot[];
  lure: LureSave;
  dungeon: DungeonProgress;
  hp: number;
  maxHp: number;
  nextPlacementId: number;
  nextLotId: number;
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

function defaultLure(): LureSave {
  return {
    completedRecipeIds: [],
    construction: null,
    barkeeperPresent: false,
  };
}

function defaultSave(): SaveData {
  return {
    version: 2,
    inventory: emptyInventory(),
    placements: [],
    roads: [],
    lots: [],
    lure: defaultLure(),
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
    nextLotId: 1,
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
      rotation: 0,
    });
  }
  next.nextPlacementId = id;
  return next;
}

/** Fill missing rotation on older v2 saves so rotate/relocate always has a value. */
function normalizePlacements(
  raw: PlacedBuilding[] | undefined,
): PlacedBuilding[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && p.buildingId in BUILDINGS)
    .map((p) => ({
      id: p.id,
      buildingId: p.buildingId,
      gx: p.gx,
      gy: p.gy,
      rotation: normalizeRotation(p.rotation),
    }));
}

function normalizeRoads(raw: PlacedRoad[] | undefined): PlacedRoad[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && typeof p.roadId === "string")
    .map((p) => ({
      id: p.id,
      roadId: p.roadId,
      gx: p.gx,
      gy: p.gy,
      rotation: normalizeRotation(p.rotation),
    }));
}

const LOT_SIZES: LotSize[] = ["1x1", "2x1", "2x2"];

function normalizeLots(raw: MarkedLot[] | undefined): MarkedLot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (l) =>
        l &&
        typeof l.gx === "number" &&
        typeof l.gy === "number" &&
        LOT_SIZES.includes(l.size),
    )
    .map((l) => ({
      id: typeof l.id === "number" ? l.id : 0,
      gx: l.gx,
      gy: l.gy,
      size: l.size,
      rotation: normalizeRotation(l.rotation),
      reservedFor: l.reservedFor ?? null,
    }));
}

function normalizeLure(
  raw: Partial<LureSave> | undefined,
  placements: PlacedBuilding[],
): LureSave {
  const completed = Array.isArray(raw?.completedRecipeIds)
    ? raw!.completedRecipeIds.filter((id) => typeof id === "string")
    : [];
  // Old saves that already placed Saloon from catalog: treat barkeeper lure as done
  const ownedSaloon = placements.some((p) => p.buildingId === "saloon");
  if (ownedSaloon && !completed.includes("lure_barkeeper")) {
    completed.push("lure_barkeeper");
  }
  let construction: LureConstruction | null = null;
  const c = raw?.construction;
  if (
    c &&
    typeof c.recipeId === "string" &&
    typeof c.lotId === "number" &&
    typeof c.startedAt === "number"
  ) {
    const stage = c.stage === 1 || c.stage === 2 ? c.stage : 0;
    construction = {
      recipeId: c.recipeId,
      lotId: c.lotId,
      startedAt: c.startedAt,
      stage,
    };
  }
  return {
    completedRecipeIds: completed,
    construction,
    barkeeperPresent:
      typeof raw?.barkeeperPresent === "boolean"
        ? raw.barkeeperPresent
        : ownedSaloon,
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
      const placements = normalizePlacements(v2.placements);
      this.data = {
        ...defaultSave(),
        ...v2,
        version: 2,
        inventory: { ...emptyInventory(), ...v2.inventory },
        placements,
        roads: normalizeRoads(v2.roads),
        lots: normalizeLots(v2.lots),
        lure: normalizeLure(v2.lure, placements),
        dungeon: normalizeDungeon(v2.dungeon),
        nextPlacementId:
          typeof v2.nextPlacementId === "number" ? v2.nextPlacementId : 1,
        nextLotId:
          typeof v2.nextLotId === "number"
            ? v2.nextLotId
            : Math.max(1, ...(normalizeLots(v2.lots).map((l) => l.id + 1) || [1])),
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
        rotation: 0,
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

  /** Footprint size for a catalog piece at a given rotation. */
  footprintFor(
    placeableId: PlaceableId,
    rotation: Rotation = 0,
  ): { w: number; h: number } {
    return rotatedFootprint(getPlaceable(placeableId).footprint, rotation);
  }

  /**
   * Why a tile is blocked for a footprint.
   * Buildings block buildings; roads need empty ground (no building / portal / border).
   * Pass ignorePlacementId / ignoreRoadId when relocating so the piece doesn't collide with itself.
   */
  canPlace(
    placeableId: PlaceableId,
    gx: number,
    gy: number,
    options: PlaceOptions = {},
  ): string | null {
    const def = getPlaceable(placeableId);
    const rotation = normalizeRotation(options.rotation ?? 0);
    const { w, h } = this.footprintFor(placeableId, rotation);
    const tiles = footprintTiles(gx, gy, w, h);

    for (const t of tiles) {
      if (!inBounds(t.gx, t.gy)) return "Footprint goes off the map.";
      if (isBorder(t.gx, t.gy)) return "Can't build on the fence.";
      if (isReservedPortal(t.gx, t.gy)) return "That tile is a town gate.";
    }

    if (def.kind === "building") {
      // Unique-check only for brand-new places (relocate already owns it)
      if (
        options.ignorePlacementId === undefined &&
        this.ownedBuildings().includes(def.id)
      ) {
        return "You already built that.";
      }
      // Lure B: Saloon (etc.) is raised by a specialist — not catalog PLACE
      if (
        options.ignorePlacementId === undefined &&
        isLureLockedBuilding(def.id)
      ) {
        return "Raised by barkeeper lure — stake a lot instead.";
      }
      for (const other of this.data.placements) {
        if (other.id === options.ignorePlacementId) continue;
        const o = this.footprintFor(other.buildingId, other.rotation);
        if (rectsOverlap(gx, gy, w, h, other.gx, other.gy, o.w, o.h)) {
          return "Overlaps another building.";
        }
      }
      // Don't plant on a marked lure lot (lots are reserved ground)
      for (const lot of this.data.lots) {
        const lf = lotFootprint(lot.size, lot.rotation);
        if (rectsOverlap(gx, gy, w, h, lot.gx, lot.gy, lf.w, lf.h)) {
          return "Overlaps a staked lot.";
        }
      }
      // Buildings may sit on roads (cover them) — roads stay under for look
    } else {
      // Roads: one per tile, no stacking on buildings
      for (const t of tiles) {
        if (
          this.data.roads.some(
            (r) =>
              r.gx === t.gx &&
              r.gy === t.gy &&
              r.id !== options.ignoreRoadId,
          )
        ) {
          return "Road already there.";
        }
        for (const other of this.data.placements) {
          if (other.id === options.ignorePlacementId) continue;
          const o = this.footprintFor(other.buildingId, other.rotation);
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

  placeAt(
    placeableId: PlaceableId,
    gx: number,
    gy: number,
    rotation: Rotation = 0,
  ): string | null {
    const rot = normalizeRotation(rotation);
    const blocked = this.canPlace(placeableId, gx, gy, { rotation: rot });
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
        rotation: rot,
      });
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    } else {
      this.data.roads.push({
        id,
        roadId: placeableId,
        gx,
        gy,
        rotation: rot,
      });
    }

    this.save();
    return null;
  }

  /**
   * Free relocate of an already-placed building (no material cost).
   * Keeps the same placement id so Mae/benefits stay attached.
   */
  moveBuilding(
    placementId: number,
    gx: number,
    gy: number,
    rotation?: Rotation,
  ): string | null {
    const placed = this.data.placements.find((p) => p.id === placementId);
    if (!placed) return "Building not found.";
    const rot = normalizeRotation(rotation ?? placed.rotation);
    const blocked = this.canPlace(placed.buildingId, gx, gy, {
      rotation: rot,
      ignorePlacementId: placementId,
    });
    if (blocked) return blocked;
    placed.gx = gx;
    placed.gy = gy;
    placed.rotation = rot;
    this.save();
    return null;
  }

  /** Free relocate of an already-placed road tile. */
  moveRoad(
    roadPlacementId: number,
    gx: number,
    gy: number,
    rotation?: Rotation,
  ): string | null {
    const placed = this.data.roads.find((r) => r.id === roadPlacementId);
    if (!placed) return "Road not found.";
    const rot = normalizeRotation(rotation ?? placed.rotation);
    const blocked = this.canPlace(placed.roadId, gx, gy, {
      rotation: rot,
      ignoreRoadId: roadPlacementId,
    });
    if (blocked) return blocked;
    placed.gx = gx;
    placed.gy = gy;
    placed.rotation = rot;
    this.save();
    return null;
  }

  /**
   * Rotate a placed building in place by +90°.
   * If the new footprint doesn't fit, refuse and leave it unchanged.
   */
  rotateBuilding(placementId: number): string | null {
    const placed = this.data.placements.find((p) => p.id === placementId);
    if (!placed) return "Building not found.";
    const next = ((placed.rotation + 90) % 360) as Rotation;
    return this.moveBuilding(placementId, placed.gx, placed.gy, next);
  }

  /** Rotate a placed road in place by +90°. */
  rotateRoad(roadPlacementId: number): string | null {
    const placed = this.data.roads.find((r) => r.id === roadPlacementId);
    if (!placed) return "Road not found.";
    const next = ((placed.rotation + 90) % 360) as Rotation;
    return this.moveRoad(roadPlacementId, placed.gx, placed.gy, next);
  }

  /** True if a town tile is blocked for walking (buildings only; roads are walkable). */
  isBuildingTile(gx: number, gy: number): boolean {
    for (const p of this.data.placements) {
      const fp = this.footprintFor(p.buildingId, p.rotation);
      if (rectsOverlap(gx, gy, 1, 1, p.gx, p.gy, fp.w, fp.h)) return true;
    }
    return false;
  }

  /** Hit-test a grid cell → building placement id, if any. */
  buildingAt(gx: number, gy: number): PlacedBuilding | null {
    for (const p of this.data.placements) {
      const fp = this.footprintFor(p.buildingId, p.rotation);
      if (rectsOverlap(gx, gy, 1, 1, p.gx, p.gy, fp.w, fp.h)) return p;
    }
    return null;
  }

  /** Hit-test a grid cell → road placement, if any (buildings win visually above). */
  roadAt(gx: number, gy: number): PlacedRoad | null {
    return this.data.roads.find((r) => r.gx === gx && r.gy === gy) ?? null;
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

  // ─── Lure B: lot stakes + specialist construction ───────────────────

  lotAt(gx: number, gy: number): MarkedLot | null {
    for (const lot of this.data.lots) {
      const { w, h } = lotFootprint(lot.size, lot.rotation);
      if (rectsOverlap(gx, gy, 1, 1, lot.gx, lot.gy, w, h)) return lot;
    }
    return null;
  }

  /**
   * Why a lot stake is blocked (same fence/gate/building rules as placeables).
   * Lots also refuse overlapping other lots.
   */
  canStakeLot(
    size: LotSize,
    gx: number,
    gy: number,
    rotation: Rotation = 0,
    ignoreLotId?: number,
  ): string | null {
    const rot = normalizeRotation(rotation);
    const { w, h } = lotFootprint(size, rot);
    const tiles = footprintTiles(gx, gy, w, h);
    for (const t of tiles) {
      if (!inBounds(t.gx, t.gy)) return "Footprint goes off the map.";
      if (isBorder(t.gx, t.gy)) return "Can't stake on the fence.";
      if (isReservedPortal(t.gx, t.gy)) return "That tile is a town gate.";
    }
    for (const other of this.data.placements) {
      const o = this.footprintFor(other.buildingId, other.rotation);
      if (rectsOverlap(gx, gy, w, h, other.gx, other.gy, o.w, o.h)) {
        return "Overlaps a building.";
      }
    }
    for (const road of this.data.roads) {
      if (rectsOverlap(gx, gy, w, h, road.gx, road.gy, 1, 1)) {
        return "Overlaps a road.";
      }
    }
    for (const lot of this.data.lots) {
      if (lot.id === ignoreLotId) continue;
      const lf = lotFootprint(lot.size, lot.rotation);
      if (rectsOverlap(gx, gy, w, h, lot.gx, lot.gy, lf.w, lf.h)) {
        return "Overlaps another lot.";
      }
    }
    return null;
  }

  stakeLot(
    size: LotSize,
    gx: number,
    gy: number,
    rotation: Rotation = 0,
  ): string | null {
    const rot = normalizeRotation(rotation);
    const blocked = this.canStakeLot(size, gx, gy, rot);
    if (blocked) return blocked;
    this.data.lots.push({
      id: this.data.nextLotId++,
      gx,
      gy,
      size,
      rotation: rot,
      reservedFor: null,
    });
    this.save();
    return null;
  }

  moveLot(
    lotId: number,
    gx: number,
    gy: number,
    rotation?: Rotation,
  ): string | null {
    const lot = this.data.lots.find((l) => l.id === lotId);
    if (!lot) return "Lot not found.";
    const rot = normalizeRotation(rotation ?? lot.rotation);
    const blocked = this.canStakeLot(lot.size, gx, gy, rot, lotId);
    if (blocked) return blocked;
    lot.gx = gx;
    lot.gy = gy;
    lot.rotation = rot;
    this.save();
    return null;
  }

  rotateLot(lotId: number): string | null {
    const lot = this.data.lots.find((l) => l.id === lotId);
    if (!lot) return "Lot not found.";
    const next = ((lot.rotation + 90) % 360) as Rotation;
    return this.moveLot(lotId, lot.gx, lot.gy, next);
  }

  clearLot(lotId: number): string | null {
    const idx = this.data.lots.findIndex((l) => l.id === lotId);
    if (idx < 0) return "Lot not found.";
    // Cancel in-progress construction on this lot
    if (this.data.lure.construction?.lotId === lotId) {
      this.data.lure.construction = null;
    }
    this.data.lots.splice(idx, 1);
    this.save();
    return null;
  }

  clearAllLots(): void {
    this.data.lots = [];
    this.data.lure.construction = null;
    this.save();
  }

  /**
   * If all Barkeeper (etc.) requirements are met and no construction is running,
   * start staging on a fitting lot and deduct the stash tax.
   * Returns a toast line, or null when nothing started.
   */
  tryStartLureConstruction(): string | null {
    if (this.data.lure.construction) return null;

    for (const recipe of LURE_RECIPES) {
      if (this.data.lure.completedRecipeIds.includes(recipe.id)) continue;
      if (this.ownedBuildings().includes(recipe.builds)) {
        if (!this.data.lure.completedRecipeIds.includes(recipe.id)) {
          this.data.lure.completedRecipeIds.push(recipe.id);
          if (recipe.builds === "saloon") this.data.lure.barkeeperPresent = true;
          this.save();
        }
        continue;
      }

      const lot =
        this.data.lots.find(
          (l) =>
            (l.reservedFor === recipe.builds || !l.reservedFor) &&
            lotFitsRecipe(l, recipe),
        ) ?? null;
      if (!lot) continue;

      if (!recipe.requiresBuildings.every((b) => this.ownedBuildings().includes(b))) {
        continue;
      }

      // Population: Mae = 1; barkeeper adds later — player does not count
      const pop = 1 + (this.data.lure.barkeeperPresent ? 1 : 0);
      if (pop < recipe.requiresPopulation) continue;

      const tax = recipe.requiresStashMats ?? {};
      if (!canAfford(this.data.inventory, tax)) continue;

      this.data.inventory = payCost(this.data.inventory, tax);
      lot.reservedFor = recipe.builds;
      this.data.lure.construction = {
        recipeId: recipe.id,
        lotId: lot.id,
        startedAt: Date.now(),
        stage: 0,
      };
      this.save();
      return `${recipe.specialistName} rode in — raising the ${BUILDINGS[recipe.builds].name.split(" ").pop()}`;
    }
    return null;
  }

  /**
   * Advance construction stages. Completes after ~5s (or immediately when
   * forceComplete / returning after a long absence).
   */
  tickLureConstruction(nowMs = Date.now()): {
    stageChanged: boolean;
    completed: BuildingId | null;
    toast: string | null;
  } {
    const c = this.data.lure.construction;
    if (!c) return { stageChanged: false, completed: null, toast: null };

    const recipe = LURE_RECIPES.find((r) => r.id === c.recipeId);
    if (!recipe) {
      this.data.lure.construction = null;
      this.save();
      return { stageChanged: false, completed: null, toast: null };
    }

    const elapsed = nowMs - c.startedAt;
    // ~5s total → stage every ~1.7s; stage 2 held briefly then complete
    let wantStage: 0 | 1 | 2 = 0;
    if (elapsed >= 3400) wantStage = 2;
    else if (elapsed >= 1700) wantStage = 1;

    let stageChanged = false;
    if (wantStage !== c.stage) {
      c.stage = wantStage;
      stageChanged = true;
      this.save();
    }

    // Complete after ~5s
    if (elapsed < 5000) {
      return { stageChanged, completed: null, toast: null };
    }

    return this.finishLureConstruction();
  }

  /** Force-complete the active construction (DEBUG / skip-with-leave). */
  finishLureConstruction(): {
    stageChanged: boolean;
    completed: BuildingId | null;
    toast: string | null;
  } {
    const c = this.data.lure.construction;
    if (!c) return { stageChanged: false, completed: null, toast: null };
    const recipe = LURE_RECIPES.find((r) => r.id === c.recipeId);
    if (!recipe) {
      this.data.lure.construction = null;
      this.save();
      return { stageChanged: false, completed: null, toast: null };
    }
    const lot = this.data.lots.find((l) => l.id === c.lotId);
    if (!lot) {
      this.data.lure.construction = null;
      this.save();
      return { stageChanged: false, completed: null, toast: null };
    }

    // Place the landmark free on the lot footprint
    if (!this.ownedBuildings().includes(recipe.builds)) {
      this.data.placements.push({
        id: this.data.nextPlacementId++,
        buildingId: recipe.builds,
        gx: lot.gx,
        gy: lot.gy,
        rotation: 0,
      });
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    }

    // Consume the lot stake
    this.data.lots = this.data.lots.filter((l) => l.id !== lot.id);
    if (!this.data.lure.completedRecipeIds.includes(recipe.id)) {
      this.data.lure.completedRecipeIds.push(recipe.id);
    }
    if (recipe.builds === "saloon") this.data.lure.barkeeperPresent = true;
    this.data.lure.construction = null;
    this.save();

    return {
      stageChanged: true,
      completed: recipe.builds,
      toast: `${recipe.specialistName} raised the ${BUILDINGS[recipe.builds].name}!`,
    };
  }

  /**
   * DEBUG: grant stash tax mats, ensure Stash+Well, stake a free 2×2 if needed,
   * then start (or finish) the focus barkeeper lure.
   */
  debugForceLure(): string {
    const placeFree = (
      buildingId: BuildingId,
      spots: Array<{ gx: number; gy: number }>,
    ): void => {
      if (this.ownedBuildings().includes(buildingId)) return;
      for (const c of spots) {
        const { w, h } = this.footprintFor(buildingId, 0);
        const tiles = footprintTiles(c.gx, c.gy, w, h);
        let ok = true;
        for (const t of tiles) {
          if (
            !inBounds(t.gx, t.gy) ||
            isBorder(t.gx, t.gy) ||
            isReservedPortal(t.gx, t.gy)
          ) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        for (const other of this.data.placements) {
          const o = this.footprintFor(other.buildingId, other.rotation);
          if (rectsOverlap(c.gx, c.gy, w, h, other.gx, other.gy, o.w, o.h)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        for (const lot of this.data.lots) {
          const lf = lotFootprint(lot.size, lot.rotation);
          if (rectsOverlap(c.gx, c.gy, w, h, lot.gx, lot.gy, lf.w, lf.h)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        this.data.placements.push({
          id: this.data.nextPlacementId++,
          buildingId,
          gx: c.gx,
          gy: c.gy,
          rotation: 0,
        });
        return;
      }
    };

    placeFree("stash", [
      { gx: 2, gy: 2 },
      { gx: 1, gy: 2 },
      { gx: 3, gy: 2 },
    ]);
    placeFree("well", [
      { gx: 4, gy: 2 },
      { gx: 3, gy: 3 },
      { gx: 5, gy: 2 },
    ]);

    const tax = LURE_RECIPES[0]?.requiresStashMats ?? {};
    for (const k of Object.keys(tax) as MaterialId[]) {
      const need = tax[k] ?? 0;
      this.data.inventory[k] = Math.max(this.data.inventory[k], need);
    }

    const recipe = LURE_RECIPES[0];
    if (recipe && !this.data.lots.some((l) => lotFitsRecipe(l, recipe))) {
      const candidates = [
        { gx: 6, gy: 4 },
        { gx: 5, gy: 4 },
        { gx: 7, gy: 3 },
        { gx: 3, gy: 5 },
        { gx: 6, gy: 6 },
      ];
      for (const c of candidates) {
        if (this.canStakeLot("2x2", c.gx, c.gy, 0) === null) {
          this.stakeLot("2x2", c.gx, c.gy, 0);
          break;
        }
      }
    }

    if (!this.ownedBuildings().includes("saloon")) {
      this.data.lure.completedRecipeIds = this.data.lure.completedRecipeIds.filter(
        (id) => id !== "lure_barkeeper",
      );
      this.data.lure.construction = null;
      this.save();
      const toast = this.tryStartLureConstruction();
      if (toast) {
        const done = this.finishLureConstruction();
        return done.toast ?? toast;
      }
      return "Force lure: conditions still blocked (check lot space).";
    }

    this.data.lure.barkeeperPresent = true;
    if (!this.data.lure.completedRecipeIds.includes("lure_barkeeper")) {
      this.data.lure.completedRecipeIds.push("lure_barkeeper");
    }
    this.save();
    return "Saloon already up — barkeeper marked present.";
  }

  /** DEBUG: wipe lots + lure construction / completion (keeps buildings). */
  debugResetLure(): string {
    this.data.lots = [];
    this.data.lure = defaultLure();
    // If Saloon still stands from a prior lure, keep completion so catalog stays locked
    if (this.ownedBuildings().includes("saloon")) {
      this.data.lure.completedRecipeIds = ["lure_barkeeper"];
      this.data.lure.barkeeperPresent = true;
    }
    this.save();
    return "Lure lots cleared.";
  }
}

/** Shared singleton — import this everywhere */
export const GameState = new GameStateStore();
