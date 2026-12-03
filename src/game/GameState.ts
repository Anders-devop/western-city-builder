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

/** D2 first-run coach flags — set once, never nag again (DEBUG can reset). */
export interface TutorialFlags {
  /** Player opened Mae talk (or soft-skipped coach #1). */
  coachMae: boolean;
  /** Player entered Forest (or soft-skipped coach #2). */
  coachForest: boolean;
  /** Player talked to Mae / opened Build after first Forest return (or soft-skipped #3). */
  coachReturnMae: boolean;
  /** First Forest → Town trip that brought home any mats. */
  firstForestReturn: boolean;
}

/**
 * First-visit scene title banners (Anders). Keys like `town`, `forage`,
 * `dungeon:3`, `interior:maes_hut`. True = already shown.
 */
export type SceneIntroFlags = Record<string, boolean>;

export interface SaveData {
  version: 2;
  inventory: Inventory;
  placements: PlacedBuilding[];
  roads: PlacedRoad[];
  dungeon: DungeonProgress;
  hp: number;
  maxHp: number;
  nextPlacementId: number;
  /**
   * Optional wound / ailment label (future combat). Cleared by campfire rest.
   * null = healthy.
   */
  status: string | null;
  /** First-run guidance (D2) — absent on older saves → treated as all false. */
  tutorial: TutorialFlags;
  /** Scene title intros already played (brief banner, not permanent labels). */
  sceneIntros: SceneIntroFlags;
  /**
   * Forage node id → town cycle index when harvested.
   * Respawns after FORAGE_REGROW_CYCLES full day loops.
   */
  forageHarvests: Record<string, number>;
  /**
   * Destroyed coyote den ids (Forest). Permanent until save reset —
   * a smashed den never spawns again.
   */
  destroyedDens: string[];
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

function defaultTutorial(): TutorialFlags {
  return {
    coachMae: false,
    coachForest: false,
    coachReturnMae: false,
    firstForestReturn: false,
  };
}

function normalizeTutorial(raw: unknown): TutorialFlags {
  const base = defaultTutorial();
  if (!raw || typeof raw !== "object") return base;
  const t = raw as Partial<TutorialFlags>;
  return {
    coachMae: !!t.coachMae,
    coachForest: !!t.coachForest,
    coachReturnMae: !!t.coachReturnMae,
    firstForestReturn: !!t.firstForestReturn,
  };
}

function normalizeSceneIntros(raw: unknown): SceneIntroFlags {
  if (!raw || typeof raw !== "object") return {};
  const out: SceneIntroFlags = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k === "string" && v) out[k] = true;
  }
  return out;
}

/** nodeId → cycle index (number). Drop junk. */
function normalizeForageHarvests(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k === "string" && typeof v === "number" && Number.isFinite(v)) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

/** Den ids the player has smashed — unique strings only. */
function normalizeDestroyedDens(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v === "string" && v && !out.includes(v)) out.push(v);
  }
  return out;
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
    status: null,
    tutorial: defaultTutorial(),
    sceneIntros: {},
    forageHarvests: {},
    destroyedDens: [],
  };
}

function normalizeStatus(raw: unknown): string | null {
  if (typeof raw === "string" && raw.trim().length > 0) return raw.trim();
  return null;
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
        placements: normalizePlacements(v2.placements),
        roads: normalizeRoads(v2.roads),
        dungeon: normalizeDungeon(v2.dungeon),
        nextPlacementId:
          typeof v2.nextPlacementId === "number" ? v2.nextPlacementId : 1,
        status: normalizeStatus(v2.status),
        tutorial: normalizeTutorial(
          (v2 as SaveData & { tutorial?: unknown }).tutorial,
        ),
        sceneIntros: normalizeSceneIntros(
          (v2 as SaveData & { sceneIntros?: unknown }).sceneIntros,
        ),
        forageHarvests: normalizeForageHarvests(
          (v2 as SaveData & { forageHarvests?: unknown }).forageHarvests,
        ),
        destroyedDens: normalizeDestroyedDens(
          (v2 as SaveData & { destroyedDens?: unknown }).destroyedDens,
        ),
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
   * Phone / Try Live helper (?interiors=1): free-place Campfire + Mae's hut +
   * Saloon + Stash if missing, so enter/exit can be tested without a full
   * Build-yard loop. Does not touch materials, roads, or dungeon progress.
   */
  seedEnterableBuildings(): void {
    const spots: Array<{
      buildingId: BuildingId;
      candidates: Array<{ gx: number; gy: number }>;
    }> = [
      {
        buildingId: "campfire",
        candidates: [
          { gx: 5, gy: 5 },
          { gx: 4, gy: 5 },
          { gx: 6, gy: 5 },
        ],
      },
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
      // Bypass recipes — this is a debug seed, not a normal placeAt.
      // Still respect geometry; campfire-first gate is skipped by placing fire first.
      const open = spot.candidates.find((c) => {
        if (spot.buildingId === "campfire") {
          return (
            inBounds(c.gx, c.gy) &&
            !isBorder(c.gx, c.gy) &&
            !isReservedPortal(c.gx, c.gy) &&
            !this.buildingAt(c.gx, c.gy)
          );
        }
        return this.canPlace(spot.buildingId, c.gx, c.gy) === null;
      });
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

  /** DEBUG: clear D2 coach flags so first-run can be replayed. */
  resetTutorialFlags(): void {
    this.data.tutorial = defaultTutorial();
    this.data.sceneIntros = {};
    this.save();
  }

  /**
   * Optional one-shot flags (kept for save compat). Titles/coaches no longer use this.
   */
  consumeSceneIntro(key: string): boolean {
    if (!key) return false;
    if (this.data.sceneIntros[key]) return false;
    this.data.sceneIntros[key] = true;
    this.save();
    return true;
  }

  /** True when a forage node may appear (never harvested, or regrown). */
  isForageNodeReady(
    nodeId: string,
    cycleIndex: number,
    regrowCycles: number,
  ): boolean {
    const harvestedAt = this.data.forageHarvests[nodeId];
    if (harvestedAt === undefined) return true;
    return cycleIndex - harvestedAt >= regrowCycles;
  }

  /** Mark a forage node harvested on the given town cycle index. */
  markForageHarvested(nodeId: string, cycleIndex: number): void {
    if (!nodeId) return;
    this.data.forageHarvests[nodeId] = cycleIndex;
    this.save();
  }

  /** True when this coyote den was smashed with A (stops further spawns). */
  isDenDestroyed(denId: string): boolean {
    return this.data.destroyedDens.includes(denId);
  }

  /** Persist a smashed den id. Idempotent. */
  destroyDen(denId: string): void {
    if (!denId || this.data.destroyedDens.includes(denId)) return;
    this.data.destroyedDens = [...this.data.destroyedDens, denId];
    this.save();
  }

  private setTutorialFlag(key: keyof TutorialFlags): void {
    if (this.data.tutorial[key]) return;
    this.data.tutorial[key] = true;
    this.save();
  }

  markCoachMae(): void {
    this.setTutorialFlag("coachMae");
  }

  markCoachForest(): void {
    this.setTutorialFlag("coachForest");
  }

  markCoachReturnMae(): void {
    this.setTutorialFlag("coachReturnMae");
  }

  markFirstForestReturn(): void {
    this.setTutorialFlag("firstForestReturn");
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

  /**
   * Deprecated: passive +5/+15 town-return heal replaced by a built campfire.
   * Kept as a no-op so old scene calls / saves stay harmless.
   */
  healOnTownReturn(): void {
    /* no passive heal — build + use restAtCampfire() */
  }

  /** True once the player has placed the Campfire (first Mae-guided build). */
  hasCampfire(): boolean {
    return this.ownedBuildings().includes("campfire");
  }

  /** Placement of the unique campfire, if built. */
  campfirePlacement(): PlacedBuilding | null {
    return this.data.placements.find((p) => p.buildingId === "campfire") ?? null;
  }

  /**
   * Full rest at a placed campfire: max HP + clear any status label.
   * No-op (returns null) until the campfire exists.
   */
  restAtCampfire(): {
    healedTo: number;
    clearedStatus: string | null;
  } | null {
    if (!this.hasCampfire()) return null;
    this.recomputeMaxHp();
    const clearedStatus = this.data.status;
    this.data.hp = this.data.maxHp;
    this.data.status = null;
    this.save();
    return { healedTo: this.data.hp, clearedStatus };
  }

  /** Debug / future combat: set a status label the campfire can clear. */
  setStatus(label: string | null): void {
    this.data.status = normalizeStatus(label);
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
      // Campfire is the first build — Mae won't green-light other landmarks yet
      if (
        options.ignorePlacementId === undefined &&
        def.id !== "campfire" &&
        !this.hasCampfire()
      ) {
        return "Mae wants a campfire first — forage, then plant the fire.";
      }
      for (const other of this.data.placements) {
        if (other.id === options.ignorePlacementId) continue;
        const o = this.footprintFor(other.buildingId, other.rotation);
        if (rectsOverlap(gx, gy, w, h, other.gx, other.gy, o.w, o.h)) {
          return "Overlaps another building.";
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
        ? `Can't afford — short ${missing}.`
        : "Can't afford — short on materials.";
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
}

/** Shared singleton — import this everywhere */
export const GameState = new GameStateStore();
