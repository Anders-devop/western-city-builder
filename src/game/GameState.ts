/**
 * Central game state + localStorage autosave.
 * Scenes read/write through this singleton so progress survives reloads.
 *
 * Save v2: free Georama placements (buildings + roads) instead of fixed Vacant plots.
 */

import { storyLineForThreshold } from "./data/storyBeats";
import {
  nextStoryBeatScene,
  type BeatFacts,
  type StoryBeatScene,
} from "./data/storyBeatScenes";
import { storyJournal, type StoryJournal } from "./data/storyJournal";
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
  type SceneryId,
  ROADS,
  SCENERY,
  isBlockingScenery,
  isSceneryId,
  STASH_BARN_FOOTPRINT,
  STASH_CAPACITY,
  STASH_NAME_MAX,
  BARN_MIN_BINS,
  type Rotation,
} from "./data/buildings";
import {
  isPaintableBuilding,
  normalizePaintId,
  type BuildingPaintId,
} from "./data/buildingPaint";
import {
  ACTIVE_LURES,
  BARKEEPER_LURE,
  SCHOOL_BUILD,
  CAL_LURE,
  RUST_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
  isLureSiteBuilding,
  lureById,
  sitePlacementRecipe,
  type LureRecipe,
} from "./data/lureRecipes";
import {
  ACTIVE_UPGRADES,
  type BuildingTier,
  isUpgradeRecipeId,
  upgradeById,
  type UpgradeRecipe,
} from "./data/upgradeRecipes";
import { frontFaceAlpha, preferredDoorSpawnTile } from "./data/doorFacing";
import {
  BLUEPRINT_SCRAPS,
  BLUEPRINT_SCRAP_LIST,
  CATALOG_LOCKED_BUILDINGS,
  PAINT_LOCKED_STAINS,
  UPGRADE_LOCKED_IDS,
  blueprintScrapForFloor,
  isBlueprintScrapId,
  type BlueprintScrapDef,
  type BlueprintScrapId,
} from "./data/blueprintScraps";
import { BUILD_UNLOCKS } from "./data/buildUnlocks";
import {
  LAND_STEPS,
  setLandTierSource,
  setBridgedSource,
  isStreamTile,
  isStreamBankTile,
  mapH,
  mapW,
  TILE,
  footprintTiles,
  inBounds,
  isBorder,
  isReservedTownProp,
  rectsOverlap,
} from "./data/townGrid";
import { isEnterable } from "./data/interiors";
import {
  emptyInventory,
  type Inventory,
  type MaterialId,
  MATERIALS,
  addLoot,
  canAfford,
  formatMissingMaterials,
  payCost,
} from "./data/materials";
import {
  HERMIT_AXE_COST,
  HERMIT_PICK_COST,
  HERMIT_RATION_CAP,
  HERMIT_RATION_COST,
  HERMIT_RATION_TRIPS,
  defaultHermit,
  hermitStockTotal,
  hermitWorks,
  normalizeHermit,
  type HermitSave,
} from "./data/hermit";
import {
  discountedShopPay,
  matUnitCount,
  traderDealById,
  type TraderDealId,
} from "./data/traderShop";
import {
  regularSoftDealById,
  regularSoftDealsFor,
  type RegularSoftDealId,
  type RegularTrader,
} from "./data/regularSoftTrade";
import {
  CRAFT_PORTABLE_IDS,
  REVOLVER_RECIPE_TIER,
  WALL_LANTERN_CAP,
  WALL_LANTERN_FULL_FUEL,
  craftRecipeById,
  type CraftEffectId,
  type CraftRecipeId,
  type WallLanternMount,
} from "./data/craftBench";
import type { FishCatch } from "./systems/fishing";
import {
  DISCOVERY_SCRAPS,
  DISCOVERY_SCRAP_ORDER,
  isDiscoveryScrapId,
  rollChestDiscovery,
  type DiscoveryScrapDef,
  type DiscoveryScrapId,
} from "./data/discoveryScraps";
import {
  clampRevolverTier,
  revolverStats,
  type RevolverTier,
} from "./data/revolver";
import {
  BARKEEPER_OFFERS,
  CONSUMABLES,
  CONSUMABLE_IDS,
  consumableTotal,
  emptyConsumables,
  type ConsumableBag,
  type ConsumableId,
} from "./data/barkeeperTrade";
import {
  depthGoalHint,
  getMilestone,
  isMilestoneFloor,
  scaleLootByContinue,
  type MilestoneFloor,
} from "./data/dungeonDepth";
import {
  formatWantedDeliver,
  wantedJobById,
  type WantedJobId,
} from "./data/wantedJobs";
import {
  computeConstructionFinishAt,
  constructionComplete,
  stageFromProgress,
  type ConstructStage,
} from "./systems/lureConstruction";
import {
  arrivalVisualBeat,
  ARRIVAL_TOTAL_MS,
  BEHIND_MOVE_MS,
  DEFAULT_CARAVAN_POLICY,
  hasAnyOpsSiteStaked,
  normalizeArrivalPath,
  normalizeCaravanPolicy,
  planArrivalPath,
  planBehindPark,
  type CaravanParkSave,
  type CaravanPolicy,
  type LureArrivalSave,
} from "./systems/caravanArrival";
import type { TownPathingPlacement } from "./systems/townPathing";
import {
  FORAGE_REGROW_CYCLES,
  forageCycleDeltaForSleep,
  getTownCycleIndex,
  getTownPeriod,
} from "./systems/townTime";
import {
  BARKEEPER_WANT_ID,
  CAL_WANT_ID,
  MAX_ACTIVE_RESIDENT_WANTS,
  PORCH_LANTERN_TAX,
  RUST_WANT_ID,
  barkeeperLayoutShortage,
  calLayoutShortage,
  defaultResidentWants,
  isBarkeeperLayoutMet,
  isCalWellLayoutMet,
  isRustFireLayoutMet,
  normalizeResidentWants,
  porchLanternWorldPos,
  porchLanternSide,
  type CalWantState,
  type ExtraWantState,
  isWantMet,
  wantAnchorReady,
  wantShortage,
  wantZoneTilesFor,
  type ResidentWantState,
  type ResidentWantStatus,
  type ResidentWantsSave,
  type RustWantState,
} from "./systems/residentWants";
import { planRoadPath, type PlannedRoadTile } from "./systems/roadPath";
import {
  JUNE_MAP_WANT_ID,
  TEACHER_BELL_WANT_ID,
  RUST_WATER_WANT_ID,
  tableWantsFor,
  wantById,
  type WantDef,
  type WantPerkId,
  type WantResident,
} from "./data/wants";
import {
  CAMP_RESIDENTS,
  campResidentById,
  type CampResidentDef,
} from "./data/campResidents";
import type { CampWantView } from "./systems/campResidents";
import type { CaveRunSummary } from "./data/caveRunSummary";
import {
  assertSaveShape,
  decodeSaveString,
  encodeSaveString,
} from "./systems/saveTransfer";
import {
  computeProsperity,
  defaultProsperity,
  formatMaeTownReport,
  newProsperityToastThresholds,
  normalizeProsperity,
  prosperityTier,
  PROSPERITY_TIERS,
  prosperityTierToast,
  type ProsperityBreakdown,
  type ProsperitySave,
  type ProsperitySnapshot,
  type ProsperityTier,
} from "./systems/prosperity";
import {
  demolishBlockReason,
  demolishProsperityDropLine,
  demolishRecipeBasis,
  demolishShortName,
  isDemolishableBuildingId,
  salvageToastLine,
  softSellbackRefund,
} from "./systems/demolishAdvisor";
import {
  roadsLinkLandmarks,
  tryRoadsMatterPayoff,
  type RoadsLinkResult,
  type RoadsPayoffResult,
} from "./systems/roadsMatter";

const SAVE_KEY = "western-city-builder-v1";
const SAVE_BACKUP_KEY = "western-city-builder-v1-backup";
/** Cost of one extra land step past Flourishing. */
const LAND_BUY_COST: Partial<Inventory> = { wood: 10, hide: 4 };

/** Lure C: scaffold → constructing → finished landmark. */
export type BuildPhase = "site" | "constructing" | "complete";

/**
 * Sleep time-skip result — advances construction/forage silently.
 * No overnight / morning report Board (Anders 2026-12-04).
 * `buildToasts` stay the same stage/finish strings tickLureConstruction emits
 * (used for soft Town reload, not a status Board).
 */
export interface SleepAdvanceReport {
  buildToasts: string[];
  /** Short forage line, or null when the sleep did not age patches. */
  forageLine: string | null;
  /** How many full day-cycles forage harvest stamps aged. */
  forageCycleDelta: number;
  /** True when any lure/upgrade job finished during the skip. */
  anyFinished: boolean;
  /** True when any mid-build stage advanced (without a finish). */
  anyStageAdvance: boolean;
  /** Internal lines (builds + forage) — not shown as a sleep Board. */
  reportLines: string[];
}

export interface PlacedBuilding {
  id: number;
  buildingId: BuildingId;
  /** Who raised it. Missing = the player. "mae" = Mae built it at dusk; "reward" = a free wish reward. */
  builtBy?: "player" | "mae" | "reward";
  /** Top-left tile of the footprint */
  gx: number;
  gy: number;
  /** Clockwise orientation; 90/270 swaps footprint w↔h */
  rotation: Rotation;
  /**
   * Lure C phase. Missing / undefined = complete (legacy saves + infra buildings).
   * Sites reserve the footprint but do not grant benefits.
   */
  phase?: BuildPhase;
  /** 0=frame, 1=walls, 2=roof — only while constructing or upgrading. */
  constructStage?: ConstructStage;
  /**
   * A2 Georama tier. Missing / undefined = 1 (legacy saves).
   * Tier stays on during an upgrade job — benefits never drop mid-work.
   */
  tier?: BuildingTier;
  /**
   * Georama paint stain. Missing / undefined = catalog default color.
   * Campfire is never painted (rest-pad art).
   */
  paintId?: BuildingPaintId;
  /** Stashes only: what is stored in this one. */
  storage?: Inventory;
  /** Stashes only: the name the player gave it. */
  label?: string;
  /** Barn only: the extra bins inside it (the Barn holds at least BARN_MIN_BINS). */
  bins?: Array<{ label?: string; storage: Inventory }>;
}

/** One place to store materials: a stash, a Barn, or a bin inside a Barn. */
export interface StashSlot {
  key: string;
  name: string;
  storage: Inventory;
  capacity: number;
  stored: number;
  placement: PlacedBuilding;
  binIndex?: number;
}

function sumInventory(inv: Inventory): number {
  return (Object.keys(inv) as MaterialId[]).reduce((n, k) => n + (inv[k] ?? 0), 0);
}

/** One in-progress citizen build or Tier-2 improve (persists across Town visits). */
export interface LureConstructionJob {
  placementId: number;
  recipeId: string;
  /** Missing / undefined = lure finish. */
  kind?: "lure" | "upgrade";
  startedAtMs: number;
  finishAtMs: number;
  /** Last stage the player was toasted about (avoid spam). */
  lastToastedStage: ConstructStage;
}

/** Persist lure progress across Town visits. */
export interface LureSave {
  /** Recipe ids whose specialist has settled (e.g. lure_barkeeper). */
  settledSpecialists: string[];
  jobs: LureConstructionJob[];
  /** Active caravan arrival beat (null when idle). */
  arrival: LureArrivalSave | null;
  /**
   * Wagons parked on site during construct, or behind after finish.
   * Survives after arrival clears (WES-108).
   */
  caravanParks: CaravanParkSave[];
  /**
   * Where the horse is tied after its caravan came apart for boards
   * (beside the finished house, off the road). Absent / null = no horse out.
   */
  horseTie?: { gx: number; gy: number } | null;
  /**
   * Wall-clock ms when Night last froze job windows.
   * Absent / cleared outside Night — construction does not advance at Night.
   */
  nightFrozenAtMs?: number;
}

/** Soft NPC meet flags — no permanent world labels. */
export interface NpcFlags {
  metRust: boolean;
  sawRustToast: boolean;
  metCal: boolean;
  sawCalToast: boolean;
}

/**
 * A placed road tile, or a scenery piece (trees, pond…) that shares this list so
 * move / undo / relocate work the same. Use `roadOnlyTiles()` for road logic.
 */
export interface PlacedRoad {
  id: number;
  roadId: RoadId | SceneryId;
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
  /** Placed by a free wish reward (the water tower is only placeable this way). */
  fromReward?: boolean;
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
  /** Materials kept in the Stash / Barn. Settlers draw building mats from here too. */
  storage: Inventory;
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
  /** Lure C site → resident finish progress. */
  lure: LureSave;
  /** Optional meet / toast flags (absent on older saves → false). */
  npcs: NpcFlags;
  /** D4 soft interior verbs (sip once per town period). */
  interiorVerbs: InteriorVerbSave;
  /** D6 Wanted scrap board — soft Cave jobs. */
  wanted: WantedSave;
  /**
   * Pack consumables from citizen shops (barkeeper food/drink).
   * Count toward inventoryCap; absent on older saves → empty bag.
   */
  consumables: ConsumableBag;
  /**
   * D4g blueprint scraps (Geostones-lite) claimed from milestone floors.
   * Absent on older saves → empty (with grandfather for owned unlocks).
   */
  blueprints: BlueprintSave;
  /**
   * Immigrant wants — absent on older saves → {}.
   * Barkeeper · Rust · Cal layout wants (cap 2 active).
   */
  residentWants: ResidentWantsSave;
  /**
   * Caravan arrival A/B policy for Anders phone tests.
   * A = soft + pad after Campfire · B = hard + pad after first stake.
   * Absent on older saves → A.
   */
  caravanPolicy: CaravanPolicy;
  /**
   * Workshop craft bench short buffs (WES-99).
   * Absent on older saves → all clear.
   */
  craft: CraftBuffSave;
  /**
   * WES-87 soft prosperity score + toast / stain-tease flags.
   * Absent on older saves → score 0; recomputed on town enter.
   */
  prosperity: ProsperitySave;
  /** Story beat cutscene ids already played (data/storyBeatScenes.ts). */
  storyBeatsSeen: string[];
  /** Forage visits (story beat 3 waits on three). */
  forageTrips: number;
  /** The far-bank hermit's tools, rations and stock (data/hermit.ts). */
  hermit: HermitSave;
  /** The dead rider's map was picked up in the Forage (story beat 3). */
  riderMapFound: boolean;
  /** Free water tower earned from the water crew wish; the player places it. */
  towerToken: boolean;
  /** Find tips Mae has already given once (blueprint scrap ids). */
  maeFindTipsShown: string[];
  /** Highest land step opened (0 = start map). Only ever grows. */
  landTier?: number;
  /** One-shot "new land" line for the next Town visit. */
  landNotice?: string | null;
}

/** Workshop crafts — watch / torch / short buffs / wall lanterns (WES-99). */
export interface CraftBuffSave {
  /** Pocket watch owned — corner HUD persists. */
  hasPocketWatch: boolean;
  /** Torch crafted — lights one Cave run, spent on leave. */
  torchReady: boolean;
  /** Next ops site plant pays −1 wood (until used or next Day). */
  nailKitReady: boolean;
  /** +1 Cave hit damage until leave Cave or next Day. */
  whetstoneReady: boolean;
  /** Axe owned: chop Forest trees. */
  hasAxe: boolean;
  /** Pickaxe owned: mine Cave ore deposits. */
  hasPickaxe: boolean;
  /**
   * Recipes the player knows how to make from the pack menu. Torch is known
   * from the start; others are taught by the Smith (first forge craft) or
   * found as blueprints (`learnCraftRecipe`).
   */
  learned: CraftRecipeId[];
  /** Revolver tier 1-3 (owned from the start; Smith tunes it up). */
  revolverTier: number;
  /** Tailor outfit tier 1-3 (patched coat, trail duster). */
  outfitTier: number;
  /** Pack count of unplaced Cave wall-lantern kits. */
  wallLanternKits: number;
  /** Placed Cave wall mounts (persist; fuel pauses in Town). */
  wallLanterns: WallLanternMount[];
  /** Mae once-tip about canyon ore for craft. */
  maeCanyonTipShown: boolean;
  /** First pitch-black Cave toast already shown. */
  darkCaveToastShown: boolean;
  /**
   * Once-tip: active layout want + Workshop unlocked + no nail kit
   * (WES-120 craft → want wire).
   */
  craftWantNailNudgeShown: boolean;
}

/** Claimed Canyon blueprint scraps — unlock catalog / lure / paint / improve. */
export interface BlueprintSave {
  unlocked: BlueprintScrapId[];
  /** D11 discovery scraps found in Cave chests. */
  found: DiscoveryScrapId[];
}

/** Soft Cave jobs pinned on the town Wanted board. */
export interface WantedSave {
  /** Currently pinned job, or null when the board is idle. */
  activeId: WantedJobId | null;
  /** deepestFloor snapshot when the active job was accepted (depth jobs). */
  deepestAtAccept: number;
  /** Successful turn-ins — soft-unlocks harder scraps. */
  turnIns: number;
}

/** Persisted soft-verb cooldowns — absent on older saves → defaults. */
export interface InteriorVerbSave {
  /** `${townCycleIndex}:${period}` of last Saloon sip, or null. */
  lastSipStamp: string | null;
  /** `${townCycleIndex}:${period}` of last smith Tip, or null (WES-116). */
  lastSmithTipStamp: string | null;
  /** `${townCycleIndex}:${period}` of last smith Edge, or null (WES-116). */
  lastSmithEdgeStamp: string | null;
  /** `${townCycleIndex}:${period}` of last roads comfort heal, or null. */
  lastRoadsComfortStamp: string | null;
  /** `${townCycleIndex}:${period}` of last roads Mae tip toast, or null. */
  lastRoadsTipStamp: string | null;
  /** `${townCycleIndex}:${period}` of last Rust soft trade, or null. */
  lastRustTradeStamp: string | null;
  /** `${townCycleIndex}:${period}` of last Cal soft trade, or null. */
  lastCalTradeStamp: string | null;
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

function defaultLure(): LureSave {
  return {
    settledSpecialists: [],
    jobs: [],
    arrival: null,
    caravanParks: [],
  };
}

function normalizeArrival(raw: unknown): LureArrivalSave | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Partial<LureArrivalSave>;
  if (
    typeof a.placementId !== "number" ||
    typeof a.recipeId !== "string" ||
    typeof a.startedAtMs !== "number"
  ) {
    return null;
  }
  const side = a.entrySide;
  if (
    side !== "north" &&
    side !== "south" &&
    side !== "east" &&
    side !== "west"
  ) {
    return null;
  }
  const path = normalizeArrivalPath(a.path);
  // Old pad-centric saves without a path cannot resume — drop cleanly
  if (path.length === 0) return null;
  return {
    placementId: a.placementId,
    recipeId: a.recipeId,
    startedAtMs: a.startedAtMs,
    entrySide: side,
    path,
    holdForDay: a.holdForDay === true ? true : undefined,
    reachedSite: a.reachedSite === true ? true : undefined,
    ...(typeof a.padPlacementId === "number"
      ? { padPlacementId: a.padPlacementId }
      : {}),
  };
}

function normalizeHorseTie(raw: unknown): { gx: number; gy: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { gx?: unknown; gy?: unknown };
  if (typeof r.gx !== "number" || typeof r.gy !== "number") return null;
  return { gx: r.gx, gy: r.gy };
}

function normalizeCaravanParks(raw: unknown): CaravanParkSave[] {
  if (!Array.isArray(raw)) return [];
  const out: CaravanParkSave[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const row = p as Partial<CaravanParkSave>;
    if (
      typeof row.placementId !== "number" ||
      typeof row.recipeId !== "string" ||
      typeof row.parkGx !== "number" ||
      typeof row.parkGy !== "number"
    ) {
      continue;
    }
    const mode = row.mode;
    if (
      mode !== "on_site" &&
      mode !== "moving_behind" &&
      mode !== "behind" &&
      mode !== "hidden"
    ) {
      continue;
    }
    const next: CaravanParkSave = {
      placementId: row.placementId,
      recipeId: row.recipeId,
      mode,
      parkGx: row.parkGx,
      parkGy: row.parkGy,
    };
    if (typeof row.behindGx === "number") next.behindGx = row.behindGx;
    if (typeof row.behindGy === "number") next.behindGy = row.behindGy;
    if (typeof row.moveStartedAtMs === "number") {
      next.moveStartedAtMs = row.moveStartedAtMs;
    }
    out.push(next);
  }
  return out;
}

function defaultNpcs(): NpcFlags {
  return {
    metRust: false,
    sawRustToast: false,
    metCal: false,
    sawCalToast: false,
  };
}

function defaultInteriorVerbs(): InteriorVerbSave {
  return {
    lastSipStamp: null,
    lastSmithTipStamp: null,
    lastSmithEdgeStamp: null,
    lastRoadsComfortStamp: null,
    lastRoadsTipStamp: null,
    lastRustTradeStamp: null,
    lastCalTradeStamp: null,
  };
}

function normalizeInteriorVerbs(raw: unknown): InteriorVerbSave {
  const base = defaultInteriorVerbs();
  if (!raw || typeof raw !== "object") return base;
  const v = raw as Partial<InteriorVerbSave>;
  return {
    lastSipStamp:
      typeof v.lastSipStamp === "string" && v.lastSipStamp.length > 0
        ? v.lastSipStamp
        : null,
    lastSmithTipStamp:
      typeof v.lastSmithTipStamp === "string" && v.lastSmithTipStamp.length > 0
        ? v.lastSmithTipStamp
        : null,
    lastSmithEdgeStamp:
      typeof v.lastSmithEdgeStamp === "string" &&
      v.lastSmithEdgeStamp.length > 0
        ? v.lastSmithEdgeStamp
        : null,
    lastRoadsComfortStamp:
      typeof v.lastRoadsComfortStamp === "string" &&
      v.lastRoadsComfortStamp.length > 0
        ? v.lastRoadsComfortStamp
        : null,
    lastRoadsTipStamp:
      typeof v.lastRoadsTipStamp === "string" && v.lastRoadsTipStamp.length > 0
        ? v.lastRoadsTipStamp
        : null,
    lastRustTradeStamp:
      typeof v.lastRustTradeStamp === "string" &&
      v.lastRustTradeStamp.length > 0
        ? v.lastRustTradeStamp
        : null,
    lastCalTradeStamp:
      typeof v.lastCalTradeStamp === "string" && v.lastCalTradeStamp.length > 0
        ? v.lastCalTradeStamp
        : null,
  };
}

function normalizePhase(raw: unknown): BuildPhase | undefined {
  if (raw === "site" || raw === "constructing" || raw === "complete") {
    return raw;
  }
  return undefined;
}

function normalizeConstructStage(raw: unknown): ConstructStage | undefined {
  if (raw === 0 || raw === 1 || raw === 2) return raw;
  return undefined;
}

function normalizeTier(raw: unknown): BuildingTier | undefined {
  if (raw === 2) return 2;
  if (raw === 1) return 1;
  return undefined;
}

function normalizeJobKind(raw: unknown): "lure" | "upgrade" | undefined {
  if (raw === "upgrade") return "upgrade";
  if (raw === "lure") return "lure";
  if (typeof raw === "string" && isUpgradeRecipeId(raw)) return "upgrade";
  return undefined;
}

function normalizeLure(raw: Partial<LureSave> | undefined): LureSave {
  const base = defaultLure();
  if (!raw || typeof raw !== "object") return base;
  const settled = Array.isArray(raw.settledSpecialists)
    ? raw.settledSpecialists.filter((s) => typeof s === "string")
    : [];
  // Migrate prototype field barkeeperSettled → settledSpecialists
  const legacy = raw as LureSave & { barkeeperSettled?: boolean };
  if (legacy.barkeeperSettled && !settled.includes(BARKEEPER_LURE.id)) {
    settled.push(BARKEEPER_LURE.id);
  }
  const jobs: LureConstructionJob[] = Array.isArray(raw.jobs)
    ? raw.jobs
        .filter(
          (j) =>
            j &&
            typeof j.placementId === "number" &&
            typeof j.recipeId === "string" &&
            typeof j.startedAtMs === "number" &&
            typeof j.finishAtMs === "number",
        )
        .map((j) => {
          const kind =
            normalizeJobKind(j.kind) ??
            (isUpgradeRecipeId(j.recipeId) ? "upgrade" : "lure");
          return {
            placementId: j.placementId,
            recipeId: j.recipeId,
            kind,
            startedAtMs: j.startedAtMs,
            finishAtMs: j.finishAtMs,
            lastToastedStage: normalizeConstructStage(j.lastToastedStage) ?? 0,
          };
        })
    : [];
  // Migrate pendingConstructionId → empty jobs (Town will re-begin if site ready)
  const nightFrozenRaw = (raw as LureSave).nightFrozenAtMs;
  const nightFrozenAtMs =
    typeof nightFrozenRaw === "number" && Number.isFinite(nightFrozenRaw)
      ? nightFrozenRaw
      : undefined;
  return {
    settledSpecialists: settled,
    jobs,
    arrival: normalizeArrival(
      (raw as LureSave & { arrival?: unknown }).arrival,
    ),
    caravanParks: normalizeCaravanParks(
      (raw as LureSave & { caravanParks?: unknown }).caravanParks,
    ),
    horseTie: normalizeHorseTie(
      (raw as LureSave & { horseTie?: unknown }).horseTie,
    ),
    ...(nightFrozenAtMs != null ? { nightFrozenAtMs } : {}),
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
/** Non-negative whole number from an unknown save value; 0 when absent. */
function normalizeCount(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0
    ? Math.floor(raw)
    : 0;
}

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
    storage: emptyInventory(),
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
    lure: defaultLure(),
    npcs: defaultNpcs(),
    interiorVerbs: defaultInteriorVerbs(),
    wanted: defaultWanted(),
    consumables: defaultConsumables(),
    blueprints: defaultBlueprints(),
    residentWants: defaultResidentWants(),
    caravanPolicy: DEFAULT_CARAVAN_POLICY,
    craft: defaultCraftBuffs(),
    prosperity: defaultProsperity(),
    storyBeatsSeen: [],
    forageTrips: 0,
    hermit: defaultHermit(),
    riderMapFound: false,
    towerToken: false,
    maeFindTipsShown: [],
    landTier: 0,
    landNotice: null,
  };
}

function defaultCraftBuffs(): CraftBuffSave {
  return {
    hasPocketWatch: false,
    torchReady: false,
    nailKitReady: false,
    whetstoneReady: false,
    hasAxe: false,
    hasPickaxe: false,
    revolverTier: 1,
    outfitTier: 1,
    learned: ["torch", "axe", "pickaxe"],
    wallLanternKits: 0,
    wallLanterns: [],
    maeCanyonTipShown: false,
    darkCaveToastShown: false,
    craftWantNailNudgeShown: false,
  };
}

function normalizeWallLanterns(raw: unknown): WallLanternMount[] {
  if (!Array.isArray(raw)) return [];
  const out: WallLanternMount[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const m = row as Partial<WallLanternMount>;
    if (
      typeof m.dungeonSeed !== "number" ||
      typeof m.floor !== "number" ||
      typeof m.gx !== "number" ||
      typeof m.gy !== "number"
    ) {
      continue;
    }
    out.push({
      dungeonSeed: Math.floor(m.dungeonSeed),
      floor: Math.max(1, Math.floor(m.floor)),
      gx: Math.floor(m.gx),
      gy: Math.floor(m.gy),
      fuelFloors:
        typeof m.fuelFloors === "number" && m.fuelFloors > 0
          ? Math.min(WALL_LANTERN_FULL_FUEL, Math.floor(m.fuelFloors))
          : 0,
    });
  }
  return out.slice(0, WALL_LANTERN_CAP);
}

function normalizeCraftBuffs(raw: unknown): CraftBuffSave {
  const base = defaultCraftBuffs();
  if (!raw || typeof raw !== "object") return base;
  const c = raw as Partial<CraftBuffSave>;
  const kits =
    typeof c.wallLanternKits === "number" && c.wallLanternKits > 0
      ? Math.floor(c.wallLanternKits)
      : 0;
  // Torch, axe and pickaxe are known from the start.
  const learned: CraftRecipeId[] = ["torch", "axe", "pickaxe"];
  if (Array.isArray(c.learned)) {
    for (const id of c.learned) {
      if (craftRecipeById(id as CraftRecipeId) && !learned.includes(id)) {
        learned.push(id);
      }
    }
  } else {
    // Older save: whatever the player already made counts as known.
    if (c.nailKitReady) learned.push("nail_kit");
    if (c.whetstoneReady) learned.push("whetstone");
    if (kits > 0 || (Array.isArray(c.wallLanterns) && c.wallLanterns.length > 0)) {
      learned.push("wall_lantern");
    }
  }
  return {
    hasPocketWatch: !!c.hasPocketWatch,
    torchReady: !!c.torchReady,
    nailKitReady: !!c.nailKitReady,
    whetstoneReady: !!c.whetstoneReady,
    hasAxe: !!c.hasAxe,
    hasPickaxe: !!c.hasPickaxe,
    revolverTier: clampRevolverTier(c.revolverTier),
    outfitTier: Math.min(3, Math.max(1, Math.floor(Number(c.outfitTier) || 1))),
    learned,
    wallLanternKits: kits,
    wallLanterns: normalizeWallLanterns(c.wallLanterns),
    maeCanyonTipShown: !!c.maeCanyonTipShown,
    darkCaveToastShown: !!c.darkCaveToastShown,
    craftWantNailNudgeShown: !!c.craftWantNailNudgeShown,
  };
}

/** storyBeatsSeen key for Mae's one-time canyon tip (no save field of its own). */
const MAE_CANYON_MINE_TIP_ID = "mae_canyon_mine_tip";
/** storyBeatsSeen key for Mae's one-time Stash tip. */
const MAE_STASH_TIP_ID = "mae_stash_tip";

function defaultWanted(): WantedSave {
  return {
    activeId: null,
    deepestAtAccept: 0,
    turnIns: 0,
  };
}

function defaultBlueprints(): BlueprintSave {
  return { unlocked: [], found: [] };
}

function normalizeBlueprints(raw: unknown): BlueprintSave {
  const base = defaultBlueprints();
  if (!raw || typeof raw !== "object") return base;
  const b = raw as Partial<BlueprintSave>;
  const unlocked: BlueprintScrapId[] = [];
  if (Array.isArray(b.unlocked)) {
    for (const id of b.unlocked) {
      if (isBlueprintScrapId(id) && !unlocked.includes(id)) unlocked.push(id);
    }
  }
  const found: DiscoveryScrapId[] = [];
  if (Array.isArray(b.found)) {
    for (const id of b.found) {
      if (isDiscoveryScrapId(id) && !found.includes(id)) found.push(id);
    }
  }
  return { unlocked, found };
}

function defaultConsumables(): ConsumableBag {
  return emptyConsumables();
}

function normalizeConsumables(raw: unknown): ConsumableBag {
  const base = defaultConsumables();
  if (!raw || typeof raw !== "object") return base;
  const bag = raw as Partial<ConsumableBag>;
  const next = emptyConsumables();
  for (const id of CONSUMABLE_IDS) {
    const n = bag[id];
    next[id] =
      typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  return next;
}

function normalizeWanted(raw: unknown): WantedSave {
  const base = defaultWanted();
  if (!raw || typeof raw !== "object") return base;
  const w = raw as Partial<WantedSave>;
  const job = wantedJobById(w.activeId ?? null);
  return {
    activeId: job ? job.id : null,
    deepestAtAccept:
      typeof w.deepestAtAccept === "number" && w.deepestAtAccept >= 0
        ? Math.floor(w.deepestAtAccept)
        : 0,
    turnIns:
      typeof w.turnIns === "number" && w.turnIns >= 0
        ? Math.floor(w.turnIns)
        : 0,
  };
}

function normalizeNpcs(raw: unknown): NpcFlags {
  const base = defaultNpcs();
  if (!raw || typeof raw !== "object") return base;
  const n = raw as Partial<NpcFlags>;
  return {
    metRust: !!n.metRust,
    sawRustToast: !!n.sawRustToast,
    metCal: !!n.metCal,
    sawCalToast: !!n.sawCalToast,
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

/** Fill missing rotation / phase / tier / paint on older v2 saves. */
function normalizePlacements(
  raw: PlacedBuilding[] | undefined,
): PlacedBuilding[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && p.buildingId in BUILDINGS)
    .map((p) => {
      const phase = normalizePhase(p.phase);
      const constructStage = normalizeConstructStage(p.constructStage);
      const tier = normalizeTier(p.tier);
      const paintId = normalizePaintId(p.paintId);
      const next: PlacedBuilding = {
        id: p.id,
        buildingId: p.buildingId,
        gx: p.gx,
        gy: p.gy,
        rotation: normalizeRotation(p.rotation),
      };
      if (phase) next.phase = phase;
      if (constructStage !== undefined) next.constructStage = constructStage;
      if (tier) next.tier = tier;
      if (paintId && isPaintableBuilding(p.buildingId)) next.paintId = paintId;
      return next;
    });
}

function normalizeRoads(raw: PlacedRoad[] | undefined): PlacedRoad[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (p) =>
        p &&
        typeof p.roadId === "string" &&
        (p.roadId in ROADS || isSceneryId(p.roadId)),
    )
    .map((p) => ({
      id: p.id,
      roadId: p.roadId,
      gx: p.gx,
      gy: p.gy,
      rotation: normalizeRotation(p.rotation),
    }));
}

/** Session-only Build-yard undo (not saved). v1: last PLACE / MOVE / ROTATE. */
export type PlaceUndoKind = "place" | "move" | "rotate";

export interface PlaceUndoEntry {
  kind: PlaceUndoKind;
  editKind: "building" | "road";
  id: number;
  placeableId: PlaceableId;
  /** Mats restored on place-undo */
  recipe?: Partial<Inventory>;
  /** Drag-drawn road: every tile placed in one go (undone together). */
  ids?: number[];
  fromGx?: number;
  fromGy?: number;
  fromRot?: Rotation;
  toGx?: number;
  toGy?: number;
  toRot?: Rotation;
}

const PLACE_UNDO_MAX = 3;

class GameStateStore {
  /** Ephemeral phone place UX undo — cleared on BACK / wipe, not persisted. */
  private placeUndoStack: PlaceUndoEntry[] = [];
  /** Floor picked at the Cave gate for the next run; ephemeral, not saved. */
  private caveEntryFloor: number | null = null;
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
        storage: { ...emptyInventory(), ...(v2.storage ?? {}) },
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
        lure: normalizeLure((v2 as SaveData & { lure?: Partial<LureSave> }).lure),
        npcs: normalizeNpcs((v2 as SaveData & { npcs?: unknown }).npcs),
        interiorVerbs: normalizeInteriorVerbs(
          (v2 as SaveData & { interiorVerbs?: unknown }).interiorVerbs,
        ),
        wanted: normalizeWanted(
          (v2 as SaveData & { wanted?: unknown }).wanted,
        ),
        consumables: normalizeConsumables(
          (v2 as SaveData & { consumables?: unknown }).consumables,
        ),
        blueprints: normalizeBlueprints(
          (v2 as SaveData & { blueprints?: unknown }).blueprints,
        ),
        residentWants: normalizeResidentWants(
          (v2 as SaveData & { residentWants?: unknown }).residentWants,
        ),
        caravanPolicy: normalizeCaravanPolicy(
          (v2 as SaveData & { caravanPolicy?: unknown }).caravanPolicy,
        ),
        craft: normalizeCraftBuffs(
          (v2 as SaveData & { craft?: unknown }).craft,
        ),
        prosperity: normalizeProsperity(
          (v2 as SaveData & { prosperity?: unknown }).prosperity,
        ),
        landTier:
          typeof (v2 as SaveData).landTier === "number"
            ? (v2 as SaveData).landTier
            : 0,
        landNotice:
          typeof (v2 as SaveData).landNotice === "string"
            ? (v2 as SaveData).landNotice
            : null,
        towerToken: (v2 as SaveData & { towerToken?: unknown }).towerToken === true,
        maeFindTipsShown: Array.isArray(
          (v2 as SaveData & { maeFindTipsShown?: unknown }).maeFindTipsShown,
        )
          ? (v2 as SaveData & { maeFindTipsShown: unknown[] }).maeFindTipsShown.filter(
              (s): s is string => typeof s === "string",
            )
          : [],
        forageTrips: normalizeCount(
          (v2 as SaveData & { forageTrips?: unknown }).forageTrips,
        ),
        hermit: normalizeHermit((v2 as SaveData & { hermit?: unknown }).hermit),
        riderMapFound:
          (v2 as SaveData & { riderMapFound?: unknown }).riderMapFound === true,
        storyBeatsSeen: Array.isArray(
          (v2 as SaveData & { storyBeatsSeen?: unknown }).storyBeatsSeen,
        )
          ? (v2 as SaveData & { storyBeatsSeen: unknown[] }).storyBeatsSeen.filter(
              (s): s is string => typeof s === "string",
            )
          : [],
      };
      this.clearCreekPlacements();
      this.grandfatherBlueprintUnlocks();
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
      this.recomputeProsperity({ persist: true });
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
   * Saloon + Workshop + Trading Post + Stash + Homestead if missing, so
   * enter/exit (and bed Rest) can be tested without a full Build-yard loop.
   * Does not touch materials, roads, or dungeon progress.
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
        buildingId: "workshop",
        candidates: [
          { gx: 3, gy: 6 },
          { gx: 2, gy: 6 },
          { gx: 4, gy: 6 },
          { gx: 7, gy: 6 },
        ],
      },
      {
        buildingId: "trading_post",
        candidates: [
          { gx: 6, gy: 7 },
          { gx: 5, gy: 7 },
          { gx: 7, gy: 7 },
          { gx: 4, gy: 7 },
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
      {
        buildingId: "homestead",
        candidates: [
          { gx: 1, gy: 6 },
          { gx: 1, gy: 7 },
          { gx: 2, gy: 7 },
          { gx: 7, gy: 2 },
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
            !isReservedTownProp(c.gx, c.gy) &&
            !this.buildingAt(c.gx, c.gy)
          );
        }
        return this.canPlace(spot.buildingId, c.gx, c.gy) === null;
      });
      if (!open) continue;
      // Debug interiors seed places finished landmarks (not Lure C sites)
      const placed: PlacedBuilding = {
        id: this.data.nextPlacementId++,
        buildingId: spot.buildingId,
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
        phase: "complete",
      };
      this.data.placements.push(placed);
      if (spot.buildingId === "saloon") {
        this.markSpecialistSettled(BARKEEPER_LURE.id);
      }
      if (spot.buildingId === "workshop") {
        this.markSpecialistSettled(SMITH_LURE.id);
      }
      if (spot.buildingId === "trading_post") {
        this.markSpecialistSettled(TRADER_LURE.id);
      }
      changed = true;
    }
    if (changed) {
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
      this.save();
    }
  }

  /**
   * Try Live (?routines=1): settle Mae hut + workplace ops (+ Rust + scout)
   * so job×period schedules are visible (WES-89 / WES-144).
   * Pair with ?period=day|evening|night. Returns a spawn near town center.
   */
  seedNpcJobRoutines(): { spawnX: number; spawnY: number } {
    // Mae hut so Day outdoor / Eve+Night bed rule is checkable
    this.seedEnterableBuildings();
    // Workplace ops finished + specialists settled
    this.debugForceBarkeeperSettled();
    this.debugForceWorkshopReady();
    this.debugForceFinishConstruction();
    this.debugForceTradingPostReady();
    this.debugForceFinishConstruction();
    this.debugForceRustSettle();
    this.debugForceWatchtowerComplete();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    // Plaza-ish spawn so several outdoor workers are on screen by Day
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?homestead=1): Campfire + finished Homestead + spawn by the door.
   * Jump straight into bed Rest without a Build-yard loop.
   */
  seedHomesteadRest(): { spawnX: number; spawnY: number } {
    // Campfire first so canPlace gate is happy for Homestead
    const fireSpots = [
      { gx: 5, gy: 5 },
      { gx: 4, gy: 5 },
      { gx: 6, gy: 5 },
    ];
    if (!this.ownedBuildings().includes("campfire")) {
      const open = fireSpots.find(
        (c) =>
          inBounds(c.gx, c.gy) &&
          !isBorder(c.gx, c.gy) &&
          !isReservedTownProp(c.gx, c.gy) &&
          !this.buildingAt(c.gx, c.gy),
      );
      if (open) {
        this.data.placements.push({
          id: this.data.nextPlacementId++,
          buildingId: "campfire",
          gx: open.gx,
          gy: open.gy,
          rotation: 0,
          phase: "complete",
        });
      }
    }

    const homeSpots = [
      { gx: 1, gy: 6 },
      { gx: 1, gy: 7 },
      { gx: 2, gy: 7 },
      { gx: 7, gy: 2 },
      { gx: 3, gy: 6 },
    ];
    let home = this.data.placements.find((p) => p.buildingId === "homestead");
    if (!home) {
      const open = homeSpots.find(
        (c) => this.canPlace("homestead", c.gx, c.gy) === null,
      );
      if (open) {
        home = {
          id: this.data.nextPlacementId++,
          buildingId: "homestead",
          gx: open.gx,
          gy: open.gy,
          rotation: 0,
          phase: "complete",
        };
        this.data.placements.push(home);
      }
    }

    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    const hx = home?.gx ?? 1;
    const hy = home?.gy ?? 6;
    const rot = home?.rotation ?? 0;
    const { w, h } = this.footprintFor("homestead", rot);
    // Spawn outside the rotated door face (catalog south at 0°)
    const spawn = preferredDoorSpawnTile(hx, hy, w, h, rot, (tx, ty) => {
      return (
        !inBounds(tx, ty) ||
        isBorder(tx, ty) ||
        isReservedTownProp(tx, ty)
      );
    });
    return {
      spawnX: (spawn.gx + 0.5) * TILE,
      spawnY: (spawn.gy + 0.5) * TILE,
    };
  }

  /**
   * Try Live / playtest (?fireTalk=1): Mae's hut + a campfire on her yard so
   * Talk-vs-Rest floating-A priority can be checked without waiting on wander.
   */
  seedFireTalkPriority(): { spawnX: number; spawnY: number } {
    this.seedEnterableBuildings();
    const hut =
      this.data.placements.find((p) => p.buildingId === "maes_hut") ?? null;
    const hx = hut?.gx ?? 2;
    const hy = hut?.gy ?? 2;
    const existing = this.data.placements.find((p) => p.buildingId === "campfire");
    const candidates = [
      { gx: hx + 2, gy: hy + 2 },
      { gx: hx + 2, gy: hy + 1 },
      { gx: hx + 1, gy: hy + 2 },
      { gx: hx + 2, gy: hy + 3 },
      { gx: 4, gy: 4 },
      { gx: 5, gy: 5 },
    ];
    const open = candidates.find((c) => {
      if (!inBounds(c.gx, c.gy) || isBorder(c.gx, c.gy) || isReservedTownProp(c.gx, c.gy)) {
        return false;
      }
      const blocker = this.buildingAt(c.gx, c.gy);
      return !blocker || blocker.buildingId === "campfire";
    }) ?? { gx: 4, gy: 4 };

    if (existing) {
      existing.gx = open.gx;
      existing.gy = open.gy;
      existing.rotation = 0;
      existing.phase = "complete";
    } else {
      this.data.placements.push({
        id: this.data.nextPlacementId++,
        buildingId: "campfire",
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
        phase: "complete",
      });
    }
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    // Stand on the tile west of the fire — in range of Rest + Mae's yard
    return {
      spawnX: (open.gx - 1 + 0.5) * TILE,
      spawnY: (open.gy + 0.5) * TILE,
    };
  }

  save(): void {
    localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
  }

  reset(): void {
    this.data = defaultSave();
    this.save();
  }

  /** Phase 0: portable copy of the current town, as a paste-able text string. */
  exportSaveString(): string {
    this.save();
    return encodeSaveString(JSON.stringify(this.data));
  }

  /**
   * Phase 0: replace the local save with a pasted string. The old save is kept
   * under SAVE_BACKUP_KEY first, so a bad paste can be undone by hand.
   * Throws a readable Error and changes nothing when the text is not valid.
   */
  importSaveString(text: string): void {
    const json = decodeSaveString(text);
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error("The save text is damaged.");
    }
    assertSaveShape(parsed);
    const previous = localStorage.getItem(SAVE_KEY);
    if (previous) localStorage.setItem(SAVE_BACKUP_KEY, previous);
    localStorage.setItem(SAVE_KEY, json);
    this.load();
  }

  // --- WES-87 Soft prosperity ------------------------------------------------

  /** Snapshot inputs for the soft score (no per-frame churn). */
  prosperitySnapshot(): ProsperitySnapshot {
    return {
      placements: this.data.placements,
      roads: this.roadOnlyTiles(),
      settledSpecialists: this.data.lure.settledSpecialists,
      residentWants: this.data.residentWants,
    };
  }

  prosperityBreakdown(): ProsperityBreakdown {
    return computeProsperity(this.prosperitySnapshot());
  }

  prosperityScore(): number {
    return this.data.prosperity?.score ?? this.prosperityBreakdown().score;
  }

  currentProsperityTier(): ProsperityTier {
    return prosperityTier(this.prosperityScore());
  }

  /** True while the free water tower is waiting to be placed. */
  hasTowerToken(): boolean {
    return this.data.towerToken;
  }

  /** Facts the story beat cutscenes read from. */
  private storyBeatFacts(): BeatFacts {
    return {
      prosperity: this.data.prosperity.score,
      milestonesClaimed: this.data.dungeon.milestonesClaimed,
      waterWishDone: this.tableWantState(RUST_WATER_WANT_ID).rewarded === true,
      forageTrips: this.data.forageTrips,
    };
  }

  /** Count one Forage visit (called when the Forage scene starts). */
  recordForageTrip(): void {
    this.data.forageTrips += 1;
    this.hermitTrip();
  }

  // ── The far-bank hermit (data/hermit.ts) ───────────────────────────

  private hermitTrip(): void {
    this.data.hermit = hermitWorks(this.data.hermit).state;
    this.save();
  }

  hermit(): HermitSave {
    return this.data.hermit;
  }

  markHermitMet(): void {
    this.data.hermit.met = true;
    this.save();
  }

  /** Hand over his axe or pick. Returns an error line, or null on success. */
  giveHermitTool(tool: "axe" | "pick"): string | null {
    const h = this.data.hermit;
    if (h[tool]) return null;
    const cost = tool === "axe" ? HERMIT_AXE_COST : HERMIT_PICK_COST;
    if (!canAfford(this.data.inventory, cost)) {
      return `Needs ${formatMissingMaterials(this.data.inventory, cost)}.`;
    }
    this.data.inventory = payCost(this.data.inventory, cost);
    h[tool] = true;
    this.save();
    return null;
  }

  /** Hand over one ration. Returns an error line, or null on success. */
  giveHermitRation(): string | null {
    const h = this.data.hermit;
    if (h.rations + HERMIT_RATION_TRIPS > HERMIT_RATION_CAP) return "He's fed up for now.";
    if (!canAfford(this.data.inventory, HERMIT_RATION_COST)) {
      return `Needs ${formatMissingMaterials(this.data.inventory, HERMIT_RATION_COST)}.`;
    }
    this.data.inventory = payCost(this.data.inventory, HERMIT_RATION_COST);
    h.rations += HERMIT_RATION_TRIPS;
    this.save();
    return null;
  }

  /** Take what he has gathered. Returns what fit in the pack. */
  collectHermitStock(): Partial<Inventory> {
    const h = this.data.hermit;
    const got = this.gainMaterials({ wood: h.stock.wood, ore: h.stock.ore });
    h.stock.wood -= got.wood ?? 0;
    h.stock.ore -= got.ore ?? 0;
    this.save();
    return got;
  }

  /** The Supply post stands: he is reached from town. */
  hasSupplyPost(): boolean {
    return this.sceneryPieces().some((r) => r.roadId === "scenery_supply_post");
  }

  /**
   * Visit the post: take his stock, and pay a ration from the pack when he
   * has run dry. Returns a line to show, or null when there is nothing to do.
   */
  useSupplyPost(): string | null {
    const h = this.data.hermit;
    const parts: string[] = [];
    if (hermitStockTotal(h) > 0) {
      const got = this.collectHermitStock();
      const t = (Object.keys(got) as MaterialId[]).map((k) => `${got[k]} ${k}`);
      if (t.length) parts.push(`Picked up ${t.join(", ")}.`);
    }
    if (h.rations <= 0 && (h.axe || h.pick)) {
      if (this.giveHermitRation() === null) parts.push("Left him a ration.");
      else parts.push("He's out of rations. Needs herbs and hide.");
    }
    return parts.length ? parts.join(" ") : null;
  }

  isStoryBeatSeen(id: string): boolean {
    return this.data.storyBeatsSeen.includes(id);
  }

  isRiderMapFound(): boolean {
    return this.data.riderMapFound;
  }

  /** The rider's map is found once; later calls do nothing. */
  markRiderMapFound(): void {
    if (this.data.riderMapFound) return;
    this.data.riderMapFound = true;
    this.save();
  }

  /** The next story beat cutscene to play, or null. */
  nextStoryBeat(): StoryBeatScene | null {
    return nextStoryBeatScene(this.data.storyBeatsSeen, this.storyBeatFacts());
  }

  /** Unsaved: the journal signature the Town last showed. */
  private journalShownSig: string | null = null;

  /** Goal and story so far (data/storyJournal.ts). */
  journal(): StoryJournal {
    return storyJournal(this.data.storyBeatsSeen, this.data.dungeon.milestonesClaimed);
  }

  /** True when the journal has changed since the Town last showed it. */
  journalIsNew(): boolean {
    return this.journalShownSig !== this.journal().signature;
  }

  markJournalShown(): void {
    this.journalShownSig = this.journal().signature;
  }

  /** Mark a story beat cutscene as played so it never repeats. */
  markStoryBeatSeen(id: string): void {
    if (this.data.storyBeatsSeen.includes(id)) return;
    this.data.storyBeatsSeen = [...this.data.storyBeatsSeen, id];
    this.save();
  }

  /**
   * Cheap sync recompute — call on town enter / place / finish / paint / want.
   * Returns one-shot outdoor toast lines for newly crossed tiers (upward only).
   */
  recomputeProsperity(opts?: {
    persist?: boolean;
  }): { score: number; toasts: string[] } {
    if (!this.data.prosperity) {
      this.data.prosperity = defaultProsperity();
    }
    const prev = this.data.prosperity.score;
    const breakdown = computeProsperity(this.prosperitySnapshot());
    const next = breakdown.score;
    const fresh = newProsperityToastThresholds(
      prev,
      next,
      this.data.prosperity.toastedTiers,
    );
    this.data.prosperity.score = next;
    this.growLand(next);
    if (fresh.length > 0) {
      this.data.prosperity.toastedTiers = [
        ...this.data.prosperity.toastedTiers,
        ...fresh,
      ];
    }
    // Soft Settled gate: unlock Canyon slate ledger once (no new shop)
    this.maybeSoftUnlockProsperityStain(next);
    if (opts?.persist !== false) this.save();
    return {
      score: next,
      toasts: fresh.map((t) => storyLineForThreshold(t) ?? prosperityTierToast(t)),
    };
  }

  /** For the Build menu: hidden at max size, locked before Flourishing. */
  landBuyInfo(): { hidden: boolean; locked: boolean; cost: Partial<Inventory> } {
    const tier = this.data.landTier ?? 0;
    return {
      hidden: tier >= LAND_STEPS.length - 1,
      locked: tier < 4,
      cost: LAND_BUY_COST,
    };
  }

  /**
   * Buy the next land step past Flourishing with wood and hide. The first
   * four steps still open with the Town Rank.
   */
  buyLandStep(): { ok: boolean; message: string } {
    const tier = this.data.landTier ?? 0;
    if (tier >= LAND_STEPS.length - 1) {
      return { ok: false, message: "The land is all claimed." };
    }
    if (tier < 4) {
      return { ok: false, message: "More land opens as the town grows." };
    }
    if (!canAfford(this.data.inventory, LAND_BUY_COST)) {
      return { ok: false, message: "Not enough wood and hide for new land." };
    }
    this.data.inventory = payCost(this.data.inventory, LAND_BUY_COST);
    this.data.landTier = tier + 1;
    const dir = LAND_STEPS[this.data.landTier]!.opens;
    const message = `New land has opened up to the ${dir}.`;
    this.data.landNotice = message;
    this.save();
    return { ok: true, message };
  }

  /** Land opens with the hidden Town Rank and never closes again. */
  private growLand(score: number): void {
    const idx = PROSPERITY_TIERS.findIndex((t) => t.id === prosperityTier(score).id);
    const have = this.data.landTier ?? 0;
    if (idx <= have) return;
    this.data.landTier = Math.min(idx, LAND_STEPS.length - 1);
    const dir = LAND_STEPS[this.data.landTier]!.opens;
    this.data.landNotice = `New land has opened up to the ${dir}.`;
  }

  /** True when a plank bridge covers this tile. */
  isBridged(gx: number, gy: number): boolean {
    return (this.data?.roads ?? []).some(
      (r) => r.roadId === "scenery_bridge" && r.gx === gx && r.gy === gy,
    );
  }

  /** One-time find on the far bank. Returns the line to show, or null if already taken. */
  openProspectorCache(): string | null {
    const key = "prospector_cache";
    if (this.data.storyBeatsSeen.includes(key)) return null;
    this.data.storyBeatsSeen.push(key);
    const got = this.gainMaterials({ relics: 2, ore: 6, scrap: 3 });
    const parts = (Object.keys(got) as MaterialId[]).map((k) => `${got[k]} ${k}`);
    this.save();
    return `An old prospector's cache. Inside: ${parts.join(", ") || "nothing you can carry"}. A note: "Sweeter water on the far side."`;
  }

  hasOpenedProspectorCache(): boolean {
    return this.data.storyBeatsSeen.includes("prospector_cache");
  }

  /** Current land step: stored value, or what the score already earns. */
  currentLandTier(): number {
    const stored = this.data?.landTier ?? 0;
    const score = this.data?.prosperity?.score ?? 0;
    const earned = PROSPERITY_TIERS.findIndex(
      (t) => t.id === prosperityTier(score).id,
    );
    return Math.max(stored, earned);
  }

  /** Show-once notice when land just opened. */
  consumeLandNotice(): string | null {
    const n = this.data.landNotice ?? null;
    if (n) {
      this.data.landNotice = null;
      this.save();
    }
    return n;
  }

  /**
   * At Settled (40+), soft-unlock Floor-5 slate scrap if still sealed.
   * Skip when ledger already open — praise-only path.
   */
  private maybeSoftUnlockProsperityStain(score: number): void {
    if (score < 40) return;
    if (this.data.prosperity.stainTeaseDone) return;
    if (this.isBlueprintUnlocked("stain_ledger")) {
      this.data.prosperity.stainTeaseDone = true;
      return;
    }
    this.unlockBlueprintScrap("stain_ledger");
    this.data.prosperity.stainTeaseDone = true;
    this.data.prosperity.stainTeasePending = true;
  }

  /**
   * Mae Board body for › How's the town?
   * Mentions Canyon slate soft-unlock once when Settled just opened it.
   */
  maeTownReportText(): string {
    const snap = this.prosperitySnapshot();
    let stainTeaseLine: string | null = null;
    if (this.data.prosperity.stainTeasePending) {
      stainTeaseLine =
        "New paint color unlocked: Slate. Pick it from the paint tray.";
      this.data.prosperity.stainTeasePending = undefined;
      this.save();
    }
    // Optional one-line craft→want nudge reuse (scoring untouched).
    const craftWantLine = this.craftWantNailNudge();
    // Soft roads-matter line when landmarks share a road network
    const roadsLine = this.maeRoadsLine();
    const body = formatMaeTownReport(snap, { stainTeaseLine });
    const extras: string[] = [];
    if (roadsLine) extras.push(`${roadsLine}`);
    if (craftWantLine) extras.push(`${craftWantLine}`);
    if (extras.length === 0) return body;
    return `${body}\n\n${extras.join("\n\n")}`;
  }

  /** DEBUG: show raw score + tier + breakdown. */
  debugProsperityStatus(): string {
    const b = this.prosperityBreakdown();
    const tier = prosperityTier(b.score);
    return `Prosperity ${b.score} · ${tier.name} (ops${b.ops} dwell${b.dwellings} road${b.roads} want${b.wants} paint${b.paint} spec${b.specialists})`;
  }

  /** DEBUG: force score/tier by writing a synthetic toast baseline. */
  debugForceProsperityScore(score: number): string {
    if (!this.data.prosperity) this.data.prosperity = defaultProsperity();
    const next = Math.max(0, Math.min(100, Math.floor(score)));
    this.data.prosperity.score = next;
    // Mark all thresholds ≤ score as toasted so force doesn't spam outdoor toasts
    this.data.prosperity.toastedTiers = [20, 40, 60, 80].filter(
      (t) => t <= next,
    );
    this.maybeSoftUnlockProsperityStain(next);
    this.save();
    const tier = prosperityTier(next);
    return `Prosperity forced → ${next} · ${tier.name}`;
  }

  /**
   * Try Live (?prosper=1): roads + both cabins + satisfied barkeeper want
   * → score ≥ Settled. Spawn near Mae for Board check.
   */
  seedProsperityPlaytest(): { spawnX: number; spawnY: number } {
    // Saloon + Well + Stash + Rust + Cal (+ campfire/pad from lure ready)
    this.debugForceCalSettle();
    // Mae hut helps ops score + outdoor talk target
    this.seedEnterableBuildings();
    // Satisfied immigrant want (+8)
    this.debugForceBarkeeperWantComplete();
    // Road ribbon — up to +15
    this.debugSeedProsperityRoads(15);
    // Leave stain_ledger locked so Settled soft-unlock can fire on recompute
    this.data.blueprints.unlocked = this.data.blueprints.unlocked.filter(
      (id) => id !== "stain_ledger",
    );
    if (this.data.prosperity) {
      this.data.prosperity.stainTeaseDone = undefined;
      this.data.prosperity.stainTeasePending = undefined;
      this.data.prosperity.toastedTiers = [];
    }
    this.recomputeProsperity({ persist: true });
    // Seed already lands Settled+ — suppress enter toasts so Mae Board is the beat
    this.data.prosperity.toastedTiers = [20, 40, 60, 80].filter(
      (t) => t <= this.data.prosperity.score,
    );
    this.seedAllMaterials(40);
    this.save();

    const hut = this.data.placements.find((p) => p.buildingId === "maes_hut");
    if (hut) {
      const { w, h } = this.footprintFor(hut.buildingId, hut.rotation);
      const spawn = preferredDoorSpawnTile(
        hut.gx,
        hut.gy,
        w,
        h,
        hut.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /** Place up to `count` road tiles on free ground for prosperity seeds. */
  private debugSeedProsperityRoads(count: number): void {
    const need = Math.max(0, count - this.data.roads.length);
    if (need <= 0) return;
    let placed = 0;
    for (let gy = 3; gy <= 8 && placed < need; gy++) {
      for (let gx = 1; gx <= 10 && placed < need; gx++) {
        if (this.canPlace("road_straight", gx, gy) !== null) continue;
        this.data.roads.push({
          id: this.data.nextPlacementId++,
          roadId: "road_straight",
          gx,
          gy,
          rotation: 0,
        });
        placed++;
      }
    }
  }

  /**
   * Lay a short L-path of roads that orthogonally touches both finished
   * footprints (roads-matter seed). Skips occupied / border / reserved tiles.
   */
  private debugSeedRoadsConnecting(
    a: PlacedBuilding,
    b: PlacedBuilding,
  ): void {
    const adjOf = (p: PlacedBuilding): Array<{ gx: number; gy: number }> => {
      const { w, h } = this.footprintFor(p.buildingId, p.rotation);
      const body = new Set(
        footprintTiles(p.gx, p.gy, w, h).map((t) => `${t.gx},${t.gy}`),
      );
      const out: Array<{ gx: number; gy: number }> = [];
      const seen = new Set<string>();
      for (const t of footprintTiles(p.gx, p.gy, w, h)) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const gx = t.gx + dx;
          const gy = t.gy + dy;
          const key = `${gx},${gy}`;
          if (body.has(key) || seen.has(key)) continue;
          seen.add(key);
          if (!inBounds(gx, gy) || isBorder(gx, gy)) continue;
          if (isReservedTownProp(gx, gy)) continue;
          if (this.buildingAt(gx, gy)) continue;
          out.push({ gx, gy });
        }
      }
      return out;
    };

    const starts = adjOf(a);
    const goals = new Set(adjOf(b).map((t) => `${t.gx},${t.gy}`));
    if (starts.length === 0 || goals.size === 0) return;

    // BFS on free ground (buildings block; existing roads OK)
    const walkOk = (gx: number, gy: number): boolean => {
      if (!inBounds(gx, gy) || isBorder(gx, gy)) return false;
      if (isReservedTownProp(gx, gy)) return false;
      if (this.buildingAt(gx, gy)) return false;
      return true;
    };

    const came = new Map<string, string | null>();
    const q: Array<{ gx: number; gy: number }> = [];
    for (const s of starts) {
      const k = `${s.gx},${s.gy}`;
      if (came.has(k)) continue;
      came.set(k, null);
      q.push(s);
    }
    let goalKey: string | null = null;
    while (q.length > 0) {
      const cur = q.shift()!;
      const ck = `${cur.gx},${cur.gy}`;
      if (goals.has(ck)) {
        goalKey = ck;
        break;
      }
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = cur.gx + dx;
        const ny = cur.gy + dy;
        const nk = `${nx},${ny}`;
        if (came.has(nk) || !walkOk(nx, ny)) continue;
        came.set(nk, ck);
        q.push({ gx: nx, gy: ny });
      }
    }
    if (!goalKey) return;

    // Reconstruct path → place road tiles
    const path: Array<{ gx: number; gy: number }> = [];
    let walk: string | null = goalKey;
    while (walk) {
      const [gx, gy] = walk.split(",").map(Number) as [number, number];
      path.push({ gx, gy });
      walk = came.get(walk) ?? null;
    }
    for (const spot of path) {
      if (this.data.roads.some((r) => r.gx === spot.gx && r.gy === spot.gy)) {
        continue;
      }
      this.data.roads.push({
        id: this.data.nextPlacementId++,
        roadId: "road_straight",
        gx: spot.gx,
        gy: spot.gy,
        rotation: 0,
      });
    }
  }

  // --- Roads matter (soft plaza payoff) ------------------------------------

  /** Finished landmarks sharing a road-only network component? */
  roadsLinkSnapshot(): RoadsLinkResult {
    return roadsLinkLandmarks(this.data.placements, this.roadOnlyTiles());
  }

  roadsLinked(): boolean {
    return this.roadsLinkSnapshot().linked;
  }

  /** Mae Board / desk line when linked — null when roads don't tie landmarks. */
  maeRoadsLine(): string | null {
    return this.roadsLinkSnapshot().maeLine;
  }

  /**
   * Town enter / period change: once-per-period tip + +5 HP when linked.
   * No link → no tip claim, no heal.
   */
  tryRoadsMatterPayoff(opts?: {
    tip?: boolean;
    heal?: boolean;
  }): RoadsPayoffResult {
    return tryRoadsMatterPayoff(opts);
  }

  /** DEBUG: linked yes/no (+ pair when yes). */
  debugRoadsLinkedStatus(): string {
    const link = this.roadsLinkSnapshot();
    if (!link.linked || !link.pair) return "Roads linked: no";
    return `Roads linked: yes (${link.pair[0]} ↔ ${link.pair[1]})`;
  }

  /**
   * Try Live (?roads=1): Campfire + Saloon + connecting road run + Day Mae.
   * HP nicked so once-per-period comfort heal reads; stamps cleared.
   */
  seedRoadsMatterPlaytest(): { spawnX: number; spawnY: number } {
    // Finished Campfire + Saloon (+ Mae hut for Day talk)
    this.seedEnterableBuildings();
    const fire = this.data.placements.find((p) => p.buildingId === "campfire");
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (fire) fire.phase = "complete";
    if (saloon) {
      saloon.phase = "complete";
      delete saloon.constructStage;
      if (!this.isSpecialistSettled(BARKEEPER_LURE.id)) {
        this.markSpecialistSettled(BARKEEPER_LURE.id);
      }
    }
    // Clear stray roads so the link is the intentional fire↔Saloon run
    this.data.roads = [];
    if (fire && saloon) {
      this.debugSeedRoadsConnecting(fire, saloon);
    }
    this.data.interiorVerbs = {
      ...this.data.interiorVerbs,
      lastRoadsComfortStamp: null,
      lastRoadsTipStamp: null,
    };
    this.recomputeMaxHp();
    // Leave room for +5 comfort so the heal toast is obvious on phone
    this.data.hp = Math.max(1, this.data.maxHp - 20);
    this.seedAllMaterials(30);
    this.save();

    const hut = this.data.placements.find((p) => p.buildingId === "maes_hut");
    if (hut) {
      const { w, h } = this.footprintFor(hut.buildingId, hut.rotation);
      const spawn = preferredDoorSpawnTile(
        hut.gx,
        hut.gy,
        w,
        h,
        hut.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    if (fire) {
      return {
        spawnX: (fire.gx + 0.5) * TILE,
        spawnY: (fire.gy + 1.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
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

  /** Any placement of a building id (includes unfinished sites) — unique checks. */
  ownedBuildings(): BuildingId[] {
    return this.data.placements.map((p) => p.buildingId);
  }

  /** Why a building isn't on the menu yet (null = open). Placed ones stay open. */
  buildUnlockHint(id: BuildingId): string | null {
    const rule = BUILD_UNLOCKS[id];
    if (!rule) return null;
    if (this.ownedBuildings().includes(id)) return null;
    const n = rule.need;
    let ok = false;
    switch (n.type) {
      case "campfire":
        ok = this.hasCampfire();
        break;
      case "placed":
        ok = this.ownedBuildings().includes(n.id);
        break;
      case "finished":
        ok = this.completedBuildings().includes(n.id);
        break;
      case "floor":
        ok = this.data.dungeon.deepestFloor >= n.floor;
        break;
      case "rank":
        ok = this.currentLandTier() >= n.step;
        break;
      case "resident": {
        const camp = campResidentById(n.id as WantResident);
        ok = !!camp && this.isCampResidentHere(camp);
        break;
      }
    }
    return ok ? null : rule.hint;
  }

  /** Finished landmarks only — benefits / enterables / Mae foundation gates. */
  completedBuildings(): BuildingId[] {
    return this.data.placements
      .filter((p) => (p.phase ?? "complete") === "complete")
      .map((p) => p.buildingId);
  }

  buildingPhaseOf(p: PlacedBuilding): BuildPhase {
    return p.phase ?? "complete";
  }

  isConstructionSite(p: PlacedBuilding): boolean {
    const ph = this.buildingPhaseOf(p);
    return ph === "site" || ph === "constructing";
  }

  /** Georama tier — legacy / missing = 1. */
  buildingTierOf(p: PlacedBuilding): BuildingTier {
    return p.tier === 2 ? 2 : 1;
  }

  /** Tier used to pick the sprite. The schoolhouse shows its bell once hung. */
  buildingArtTier(p: PlacedBuilding): BuildingTier {
    if (p.buildingId === "schoolhouse") {
      return this.sceneryPieces().some((r) => r.roadId === "scenery_bell") ? 2 : 1;
    }
    return this.buildingTierOf(p);
  }

  /** Tier of a completed building id, or 1 if missing / unfinished. */
  buildingTier(id: BuildingId): BuildingTier {
    const p = this.data.placements.find((x) => x.buildingId === id);
    if (!p || (p.phase ?? "complete") !== "complete") return 1;
    return this.buildingTierOf(p);
  }

  /** True while an A2 improve job is running on this building. */
  isUpgrading(buildingId: BuildingId): boolean {
    const p = this.data.placements.find((x) => x.buildingId === buildingId);
    if (!p) return false;
    return this.data.lure.jobs.some(
      (j) =>
        j.placementId === p.id &&
        (j.kind === "upgrade" || isUpgradeRecipeId(j.recipeId)),
    );
  }

  hasActiveUpgradeJob(): boolean {
    return this.data.lure.jobs.some(
      (j) => j.kind === "upgrade" || isUpgradeRecipeId(j.recipeId),
    );
  }

  /** Trading Post discount steps: T1 = 1, T2 = 2. */
  tradeDiscountSteps(): number {
    if (!this.hasBenefit("tradeDiscount")) return 0;
    return this.buildingTier("trading_post") >= 2 ? 2 : 1;
  }

  isSpecialistSettled(recipeId: string): boolean {
    return this.data.lure.settledSpecialists.includes(recipeId);
  }

  /**
   * True when this specialist is the active site worker (lure raise or Tier-2
   * improve). Town must not also spawn their settled outdoor/indoor sprite —
   * that was the double Trader (staging bob + roaming porch) during upgrades.
   */
  isSpecialistBusyOnJob(recipeId: string): boolean {
    const lure = lureById(recipeId);
    for (const job of this.data.lure.jobs) {
      if (job.kind === "upgrade" || isUpgradeRecipeId(job.recipeId)) {
        const upgrade = upgradeById(job.recipeId);
        if (!upgrade) continue;
        if (upgrade.requiresSpecialistId === recipeId) return true;
        // Watchtower T2 has no required lure id — match by specialist name
        if (lure && upgrade.specialistName === lure.specialistName) return true;
        continue;
      }
      if (job.recipeId === recipeId) return true;
    }
    return false;
  }

  markSpecialistSettled(recipeId: string): void {
    if (this.data.lure.settledSpecialists.includes(recipeId)) return;
    this.data.lure.settledSpecialists.push(recipeId);
  }

  /** D3: Rust is a named Regular only after his cabin + Saloon are finished. */
  isRustSettled(): boolean {
    if (!this.isSpecialistSettled(RUST_LURE.id)) return false;
    const cabin = this.data.placements.find(
      (p) => p.buildingId === "rusts_cabin",
    );
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    return (
      !!cabin &&
      (cabin.phase ?? "complete") === "complete" &&
      !!saloon &&
      (saloon.phase ?? "complete") === "complete"
    );
  }

  /**
   * WES-100: Cal is a named Regular only after his own cabin + Saloon finish.
   * Saloon alone never unlocks a named Regular.
   */
  isCalSettled(): boolean {
    if (!this.isSpecialistSettled(CAL_LURE.id)) return false;
    const cabin = this.data.placements.find(
      (p) => p.buildingId === "cals_cabin",
    );
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    return (
      !!cabin &&
      (cabin.phase ?? "complete") === "complete" &&
      !!saloon &&
      (saloon.phase ?? "complete") === "complete"
    );
  }

  /** Finished Saloon landmark (passers-by gate). */
  hasFinishedSaloon(): boolean {
    return this.completedBuildings().includes("saloon");
  }

  markMetRust(): void {
    if (this.data.npcs.metRust) return;
    this.data.npcs.metRust = true;
    this.save();
  }

  markMetCal(): void {
    if (this.data.npcs.metCal) return;
    this.data.npcs.metCal = true;
    this.save();
  }

  /** One-shot settle toast so we don't spam after reload. */
  consumeRustSettleToast(): boolean {
    if (this.data.npcs.sawRustToast) return false;
    if (!this.isRustSettled()) return false;
    this.data.npcs.sawRustToast = true;
    this.save();
    return true;
  }

  consumeCalSettleToast(): boolean {
    if (this.data.npcs.sawCalToast) return false;
    if (!this.isCalSettled()) return false;
    this.data.npcs.sawCalToast = true;
    this.save();
    return true;
  }

  // ── Immigrant wants v1 (barkeeper · Well near Saloon) ──────────────

  barkeeperWant(): ResidentWantState {
    const existing = this.data.residentWants.barkeeper;
    if (existing) return existing;
    return { wantId: BARKEEPER_WANT_ID, status: "idle" };
  }

  barkeeperWantStatus(): ResidentWantStatus {
    this.tickBarkeeperWantBuild();
    return this.barkeeperWant().status;
  }

  /** Settled barkeeper is the only Ask target in v1. */
  canAskBarkeeperWant(): boolean {
    return (
      this.isSpecialistSettled(BARKEEPER_LURE.id) &&
      this.hasFinishedSaloon()
    );
  }

  isBarkeeperWantLayoutMet(): boolean {
    return isBarkeeperLayoutMet(this.data.placements);
  }

  barkeeperWantShortageText(): string {
    return barkeeperLayoutShortage(this.data.placements);
  }

  /** How many layout wants are currently active or building. */
  activeResidentWantCount(): number {
    let n = 0;
    const b = this.data.residentWants.barkeeper;
    if (b && (b.status === "active" || b.status === "building")) n += 1;
    const r = this.data.residentWants.rust;
    if (r && (r.status === "active" || r.status === "building")) n += 1;
    const c = this.data.residentWants.cal;
    if (c && (c.status === "active" || c.status === "building")) n += 1;
    for (const e of Object.values(this.data.residentWants.extra ?? {})) {
      if (e.status === "active") n += 1;
    }
    return n;
  }

  acceptBarkeeperWant(): void {
    if (!this.canAskBarkeeperWant()) return;
    const cur = this.barkeeperWant();
    if (cur.status !== "idle") return;
    // Cap blocks a new accept when other wants already fill the slots
    if (this.activeResidentWantCount() >= MAX_ACTIVE_RESIDENT_WANTS) return;
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "active",
    };
    this.save();
  }

  // ── Rust second want (campfire near cabin) ─────────────────────────

  rustWant(): RustWantState {
    const existing = this.data.residentWants.rust;
    if (existing) return existing;
    return { wantId: RUST_WANT_ID, status: "idle" };
  }

  canAskRustWant(): boolean {
    return this.isRustSettled() && this.hasCampfire();
  }

  isRustWantLayoutMet(): boolean {
    return isRustFireLayoutMet(this.data.placements);
  }

  acceptRustWant(): void {
    if (!this.canAskRustWant()) return;
    const cur = this.rustWant();
    if (cur.status !== "idle") return;
    if (this.activeResidentWantCount() >= MAX_ACTIVE_RESIDENT_WANTS) return;
    this.data.residentWants.rust = {
      wantId: RUST_WANT_ID,
      status: "active",
    };
    this.save();
  }

  completeRustWant(): string {
    const cur = this.rustWant();
    if (cur.status === "satisfied" && cur.rewarded) {
      return "Rust's porch stool is already set up.";
    }
    if (cur.status !== "active") return "Rust hasn't asked for this yet.";
    if (!this.isRustWantLayoutMet()) {
      return "The campfire is too far from Rust's cabin.";
    }
    this.data.residentWants.rust = {
      wantId: RUST_WANT_ID,
      status: "satisfied",
      rewarded: true,
    };
    this.recomputeProsperity({ persist: false });
    this.save();
    return "Rust set out a porch stool.";
  }

  hasRustPorchStool(): boolean {
    return !!this.data.residentWants.rust?.rewarded;
  }

  // ── Cal soft multi-want (Well near cabin) ──────────────────────────

  calWant(): CalWantState {
    const existing = this.data.residentWants.cal;
    if (existing) return existing;
    return { wantId: CAL_WANT_ID, status: "idle" };
  }

  /** Settled Cal is the Ask target — cabin complete via isCalSettled. */
  canAskCalWant(): boolean {
    return this.isCalSettled();
  }

  isCalWantLayoutMet(): boolean {
    return isCalWellLayoutMet(this.data.placements);
  }

  calWantShortageText(): string {
    return calLayoutShortage(this.data.placements);
  }

  /**
   * Accept Cal want. Soft-refuses when the active cap (2) is already full.
   * Returns busy so Board can show western copy (no want_* jargon).
   */
  acceptCalWant(): "accepted" | "busy" | "noop" {
    if (!this.canAskCalWant()) return "noop";
    const cur = this.calWant();
    if (cur.status !== "idle") return "noop";
    if (this.activeResidentWantCount() >= MAX_ACTIVE_RESIDENT_WANTS) {
      return "busy";
    }
    this.data.residentWants.cal = {
      wantId: CAL_WANT_ID,
      status: "active",
    };
    this.save();
    return "accepted";
  }

  /** Path A cheapest — toast + once prosperity bump via satisfied want. */
  completeCalWant(): string {
    const cur = this.calWant();
    if (cur.status === "satisfied" && cur.rewarded) {
      return "Cal already thanked you for the well.";
    }
    if (cur.status !== "active") return "Cal hasn't asked for this yet.";
    if (!this.isCalWantLayoutMet()) {
      return this.calWantShortageText() || "The well is too far from Cal's cabin.";
    }
    this.data.residentWants.cal = {
      wantId: CAL_WANT_ID,
      status: "satisfied",
      rewarded: true,
    };
    this.recomputeProsperity({ persist: false });
    this.save();
    return "Cal is happy: the well is close to his porch.";
  }

  // ── Table-driven wants (D10, data/wants.ts) ────────────────────────

  private wantWorld() {
    return {
      placements: this.data.placements,
      roads: this.roadOnlyTiles(),
      scenery: this.sceneryPieces().map((r) => ({
        gx: r.gx,
        gy: r.gy,
        id: r.roadId,
      })),
      riderMapFound: this.data.riderMapFound,
    };
  }

  /**
   * Next table want worth showing for a resident: first one not yet
   * rewarded and askable, else the first askable (so finished ones still talk).
   */
  nextTableWant(list: readonly WantDef[]): WantDef | undefined {
    const askable = list.filter((d) => this.canAskTableWant(d));
    return (
      askable.find((d) => !this.tableWantState(d.id).rewarded) ?? askable[0]
    );
  }

  tableWantState(id: string): ExtraWantState {
    return this.data.residentWants.extra?.[id] ?? { status: "idle" };
  }

  /** Asking is allowed once the resident's anchor building is finished. */
  canAskTableWant(def: WantDef): boolean {
    const camp = campResidentById(def.resident);
    if (camp && !this.isCampResidentHere(camp)) return false;
    if (def.resident === "rust" && !this.isRustSettled()) return false;
    if (def.resident === "cal" && !this.isCalSettled()) return false;
    if (def.after && !this.tableWantState(def.after).rewarded) return false;
    return wantAnchorReady(def, this.wantWorld());
  }

  // ── Camp residents (data/campResidents.ts) ─────────────────────────

  isCampResidentHere(def: CampResidentDef): boolean {
    return def.arrives({
      riderMapFound: this.data.riderMapFound,
      firstFireSeen: this.data.storyBeatsSeen.includes("beat2_first_fire"),
    });
  }

  campResidentsHere(): CampResidentDef[] {
    return CAMP_RESIDENTS.filter((d) => this.isCampResidentHere(d));
  }

  /** Their wish rows with live state, in table order. */
  campWantViews(def: CampResidentDef): CampWantView[] {
    return tableWantsFor(def.id).map((w) => {
      const st = this.tableWantState(w.id);
      return {
        def: w,
        status: st.status,
        rewarded: st.rewarded === true,
        met: this.isTableWantMet(w),
      };
    });
  }

  /** Scenery that a wish has to unlock before it shows in the Build menu. */
  isSceneryLocked(id: string): boolean {
    if (id === "scenery_grave") {
      return this.tableWantState(JUNE_MAP_WANT_ID).rewarded !== true;
    }
    if (id === "scenery_bell") {
      // The bell hangs on the schoolhouse, so it waits for one
      return !this.completedBuildings().includes("schoolhouse");
    }
    if (id === "scenery_reading_nook") {
      return this.tableWantState(TEACHER_BELL_WANT_ID).rewarded !== true;
    }
    if (id === "scenery_supply_post") {
      const h = this.data.hermit;
      return !(h.axe && h.pick);
    }
    if (id === "scenery_bridge") {
      // Settled (Town Rank 2): the town can afford to reach across the stream
      return this.currentLandTier() < 2;
    }
    return false;
  }

  isTableWantMet(def: WantDef): boolean {
    return isWantMet(def, this.wantWorld());
  }

  tableWantShortage(def: WantDef): string {
    return wantShortage(def, this.wantWorld());
  }

  tableWantZoneTiles(def: WantDef): Array<{ gx: number; gy: number }> {
    return wantZoneTilesFor(def, this.wantWorld());
  }

  acceptTableWant(id: string): "accepted" | "busy" | "noop" {
    const def = wantById(id);
    if (!def || def.saveKey || !this.canAskTableWant(def)) return "noop";
    if (this.tableWantState(id).status !== "idle") return "noop";
    if (this.activeResidentWantCount() >= MAX_ACTIVE_RESIDENT_WANTS) {
      return "busy";
    }
    this.data.residentWants.extra = {
      ...this.data.residentWants.extra,
      [id]: { status: "active" },
    };
    this.save();
    return "accepted";
  }

  /** Phase 0 wish scene: reward toast waiting for the town scene to show. */
  private pendingWishToast: string | null = null;

  /** Returns and clears the reward toast from the last finished table want. */
  takePendingWishToast(): string | null {
    const t = this.pendingWishToast;
    this.pendingWishToast = null;
    return t;
  }

  /** Gives the reward once the condition holds. Returns the toast. */
  completeTableWant(id: string): string {
    const def = wantById(id);
    if (!def || def.saveKey) return "";
    const cur = this.tableWantState(id);
    if (cur.status === "satisfied" && cur.rewarded) return def.done;
    if (cur.status !== "active") return "They haven't asked for this yet.";
    if (!this.isTableWantMet(def)) return this.tableWantShortage(def);
    this.data.residentWants.extra = {
      ...this.data.residentWants.extra,
      [id]: { status: "satisfied", rewarded: true },
    };
    if (def.reward.type === "blueprint") {
      this.unlockBlueprintScrap(def.reward.scrap);
    } else if (def.reward.type === "materials") {
      this.gainMaterials(def.reward.loot);
    } else if (def.reward.type === "building") {
      this.placeRewardBuilding(def.reward.building, def.reward.near);
    }
    this.recomputeProsperity({ persist: false });
    this.pendingWishToast = def.reward.toast;
    this.save();
    return def.reward.toast;
  }

  /**
   * Free building from a wish reward: first open spot in a ring around the
   * anchor. Skips silently if the map has no room (the reward still counts).
   */
  private placeRewardBuilding(buildingId: BuildingId, nearId: BuildingId): void {
    if (this.data.placements.some((p) => p.buildingId === buildingId)) return;
    // The water tower is the player's to place: hand over a token, not a spot.
    if (buildingId === "water_tower") {
      this.data.towerToken = true;
      return;
    }
    const anchor = this.data.placements.find((p) => p.buildingId === nearId);
    if (!anchor) return;
    for (let r = 1; r <= 4; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const gx = anchor.gx + dx;
          const gy = anchor.gy + dy;
          if (!inBounds(gx, gy) || isBorder(gx, gy) || isReservedTownProp(gx, gy)) continue;
          if (this.canPlace(buildingId, gx, gy, { fromReward: true }) !== null) continue;
          this.data.placements.push({
            id: this.data.nextPlacementId++,
            buildingId,
            gx,
            gy,
            rotation: 0,
            phase: "complete",
            builtBy: "reward",
          });
          return;
        }
      }
    }
  }

  /**
   * Water for the town at this time. The well covers the day; the water tower
   * covers the night. Nothing in the game reads this yet (see PR notes).
   */
  townHasWater(nowMs: number = Date.now()): boolean {
    const built = this.completedBuildings();
    if (getTownPeriod(nowMs) === "night") return built.includes("water_tower");
    return built.includes("well") || built.includes("water_tower");
  }

  /** True when a satisfied table want granted this perk. */
  hasWantPerk(perk: WantPerkId): boolean {
    return Object.entries(this.data.residentWants.extra ?? {}).some(([id, e]) => {
      const r = wantById(id)?.reward;
      return !!e.rewarded && r?.type === "perk" && r.perk === perk;
    });
  }

  /** Path A — layout met → instant porch lantern. */
  completeBarkeeperWantPathA(): string {
    this.tickBarkeeperWantBuild();
    const cur = this.barkeeperWant();
    if (cur.status === "satisfied" && cur.rewarded) {
      return "The porch is already finished.";
    }
    if (cur.status !== "active" && cur.status !== "building") {
      return "They haven't asked for this yet.";
    }
    if (!this.isBarkeeperWantLayoutMet()) {
      return this.barkeeperWantShortageText() || "The well is too far away.";
    }
    this.applyBarkeeperLanternReward();
    return "Porch lantern hung";
  }

  /** True when a crafted nail kit is packed (day-bound soft craft). */
  hasNailKitReady(): boolean {
    return this.data.craft.nailKitReady;
  }

  /**
   * Workshop craft unlock for Board nudges — finished Workshop + settled smith.
   * Does not require the smith sprite to be present right now.
   */
  isWorkshopCraftUnlocked(): boolean {
    return (
      this.completedBuildings().includes("workshop") &&
      this.isSpecialistSettled(SMITH_LURE.id)
    );
  }

  /**
   * Craft → want wire: layout met + nail kit → instant porch, no Path B tax.
   */
  canUseNailKitOnBarkeeperWant(): boolean {
    this.tickBarkeeperWantBuild();
    const cur = this.barkeeperWant();
    return (
      cur.status === "active" &&
      this.isBarkeeperWantLayoutMet() &&
      this.data.craft.nailKitReady
    );
  }

  /**
   * Consume nail kit → porch lantern now (no mat tax / no Path B wait).
   * Layout unmet leaves the kit alone.
   */
  completeBarkeeperWantWithNailKit(): string {
    this.tickBarkeeperWantBuild();
    const cur = this.barkeeperWant();
    if (cur.status === "satisfied" && cur.rewarded) {
      return "The porch is already finished.";
    }
    if (cur.status === "building") {
      return "The lantern is already being hung. Give it a moment.";
    }
    if (cur.status !== "active") {
      return "They haven't asked for this yet.";
    }
    if (!this.isBarkeeperWantLayoutMet()) {
      return this.barkeeperWantShortageText() || "The well is too far away.";
    }
    if (!this.data.craft.nailKitReady) {
      return "You need a nail kit. Craft one at the Workshop.";
    }
    this.data.craft.nailKitReady = false;
    this.applyBarkeeperLanternReward();
    return "Nail kit used · porch lantern hung";
  }

  /**
   * Once Board tip when a layout want is active, Workshop craft is open,
   * and the nail kit is missing — teaches Cave → craft → porch.
   */
  craftWantNailNudge(): string | null {
    if (this.data.craft.craftWantNailNudgeShown) return null;
    if (!this.isWorkshopCraftUnlocked()) return null;
    if (this.data.craft.nailKitReady) return null;
    const barkeeperActive = this.barkeeperWant().status === "active";
    const rustActive = this.rustWant().status === "active";
    const calActive = this.calWant().status === "active";
    if (!barkeeperActive && !rustActive && !calActive) return null;
    this.data.craft.craftWantNailNudgeShown = true;
    this.save();
    return "A nail kit from the Workshop would finish the porch faster.";
  }

  /** Path B — leave mats after layout met; short build beat. */
  startBarkeeperWantPathB(): string {
    this.tickBarkeeperWantBuild();
    const cur = this.barkeeperWant();
    if (cur.status === "satisfied" && cur.rewarded) {
      return "The porch is already finished.";
    }
    if (cur.status !== "active") {
      return "They haven't asked for this yet.";
    }
    if (!this.isBarkeeperWantLayoutMet()) {
      return this.barkeeperWantShortageText() || "The well is too far away.";
    }
    if (!canAfford(this.data.inventory, PORCH_LANTERN_TAX)) {
      return formatMissingMaterials(this.data.inventory, PORCH_LANTERN_TAX);
    }
    payCost(this.data.inventory, PORCH_LANTERN_TAX);
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "building",
      buildingEndsAt: Date.now() + 4500,
    };
    this.save();
    return "The barkeeper is hanging a porch lantern…";
  }

  canAffordBarkeeperLanternTax(): boolean {
    return canAfford(this.data.inventory, PORCH_LANTERN_TAX);
  }

  /** Advance Path B build; returns toast when it just finished. */
  tickBarkeeperWantBuild(): string | null {
    const cur = this.data.residentWants.barkeeper;
    if (!cur || cur.status !== "building") return null;
    const ends = cur.buildingEndsAt ?? 0;
    if (Date.now() < ends) return null;
    this.applyBarkeeperLanternReward();
    return "Porch lantern hung";
  }

  hasBarkeeperPorchLantern(): boolean {
    const cur = this.data.residentWants.barkeeper;
    return !!cur?.rewarded;
  }

  /** How visible the lantern is from the camera, 0 (hidden) to 1, by its face. */
  porchLanternFaceAlpha(): number {
    if (!this.hasBarkeeperPorchLantern()) return 0;
    const side = porchLanternSide(this.data.placements);
    return side ? frontFaceAlpha(side) : 0;
  }

  porchLanternPos(): { x: number; y: number } | null {
    if (!this.hasBarkeeperPorchLantern()) return null;
    return porchLanternWorldPos(this.data.placements);
  }

  private applyBarkeeperLanternReward(): void {
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "satisfied",
      rewarded: true,
    };
    this.recomputeProsperity({ persist: false });
    this.save();
  }

  /**
   * Try Live (?want=1): Saloon finished + barkeeper settled + Well in range,
   * want idle, Day pinned spawn near porch. Ask → Accept → That's done.
   */
  seedBarkeeperWantPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceLureReady();
    this.debugForceFinishConstruction();
    if (!this.isSpecialistSettled(BARKEEPER_LURE.id)) {
      this.markSpecialistSettled(BARKEEPER_LURE.id);
    }
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "idle",
    };
    this.save();
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon) {
      const { w, h } = this.footprintFor(saloon.buildingId, saloon.rotation);
      return {
        spawnX: (saloon.gx + w / 2) * TILE,
        spawnY: (saloon.gy + h) * TILE + TILE * 0.6,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?craftwant=1): Saloon + barkeeper want active + Well in range,
   * Workshop + smith, nail kit packed. Day porch — › Use nail kit.
   */
  seedCraftWantPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceBarkeeperSettled();
    this.debugForceFinishConstruction();
    // Ensure Well sits within want radius of Saloon
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon) {
      let well = this.data.placements.find((p) => p.buildingId === "well");
      if (!well || (well.phase ?? "complete") !== "complete") {
        const spot = this.debugFindWellNearSaloon(saloon);
        if (spot) {
          this.data.placements = this.data.placements.filter(
            (p) => p.buildingId !== "well",
          );
          this.data.placements.push({
            id: this.data.nextPlacementId++,
            buildingId: "well",
            gx: spot.gx,
            gy: spot.gy,
            rotation: 0,
          });
        }
      } else if (!isBarkeeperLayoutMet(this.data.placements)) {
        const spot = this.debugFindWellNearSaloon(saloon);
        if (spot) {
          well.gx = spot.gx;
          well.gy = spot.gy;
        }
      }
    }
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "active",
    };
    // Workshop + smith so the craft → want loop is on the map
    this.debugForceWorkshopReady();
    this.debugForceFinishConstruction();
    const workshop = this.data.placements.find((p) => p.buildingId === "workshop");
    if (workshop && (workshop.phase ?? "complete") !== "complete") {
      workshop.phase = "complete";
      delete workshop.constructStage;
    }
    if (!this.isSpecialistSettled(SMITH_LURE.id)) {
      this.markSpecialistSettled(SMITH_LURE.id);
    }
    // Nail kit packed; leave Canyon mats so a second craft is possible
    this.data.craft = {
      ...defaultCraftBuffs(),
      nailKitReady: true,
    };
    this.data.inventory = {
      ...emptyInventory(),
      wood: 10,
      scrap: 14,
      ore: 12,
      relics: 2,
      hide: 4,
      herbs: 4,
    };
    this.data.consumables = emptyConsumables();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    if (saloon) {
      const { w, h } = this.footprintFor(saloon.buildingId, saloon.rotation);
      return {
        spawnX: (saloon.gx + w / 2) * TILE,
        spawnY: (saloon.gy + h) * TILE + TILE * 0.6,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?caravanpath=1): Campfire + stash + well + Saloon site + mats
   * + a short road stretch so road-prefer pathing reads. No pad required.
   * Day pinned — ready lure starts caravan → site park on enter.
   */
  seedCaravanPathPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceLureReady();
    // Drop pad if seeded — WES-108 must work without it
    this.data.placements = this.data.placements.filter(
      (p) => p.buildingId !== "caravan_pad",
    );
    // Lay a short road toward the Saloon site (south approach)
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon) {
      const roadSpots = [
        { gx: saloon.gx, gy: saloon.gy + 2 },
        { gx: saloon.gx, gy: saloon.gy + 3 },
        { gx: saloon.gx, gy: saloon.gy + 4 },
        { gx: saloon.gx + 1, gy: saloon.gy + 4 },
      ];
      for (const spot of roadSpots) {
        if (!inBounds(spot.gx, spot.gy) || isBorder(spot.gx, spot.gy)) continue;
        if (isReservedTownProp(spot.gx, spot.gy)) continue;
        if (this.buildingAt(spot.gx, spot.gy)) continue;
        if (this.data.roads.some((r) => r.gx === spot.gx && r.gy === spot.gy)) {
          continue;
        }
        this.data.roads.push({
          id: this.data.nextPlacementId++,
          roadId: "road_straight",
          gx: spot.gx,
          gy: spot.gy,
          rotation: 0,
        });
      }
    }
    this.data.lure.arrival = null;
    this.data.lure.caravanParks = [];
    this.seedAllMaterials(80);
    this.save();
    // Spawn near south edge to watch the caravan enter
    return { spawnX: 5.5 * TILE, spawnY: 8.5 * TILE };
  }

  /**
   * Try Live (?caveengine=1): Campfire + settled specialists + active
   * barkeeper want (zone glow in Build mode) + Night pin + spawn near the fire.
   * Phone check for Night camp sleep + Build want highlight (+ scrap tips via Mae).
   * Leaves Watchtower mid-build so scaffolds show with no Night workers.
   */
  seedCaveEnginePlaytest(): { spawnX: number; spawnY: number } {
    this.seedNpcJobRoutines();
    // Active want so the Saloon yard zone reads on 390
    if (!this.isSpecialistSettled(BARKEEPER_LURE.id)) {
      this.markSpecialistSettled(BARKEEPER_LURE.id);
    }
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "active",
    };
    // Second want when Rust is home — cap = 2
    if (this.isRustSettled()) {
      this.data.residentWants.rust = {
        wantId: RUST_WANT_ID,
        status: "active",
      };
    }
    // Mid-build Watchtower: scaffold visible, Scout sleeps at the fire (not on site)
    const tower = this.data.placements.find((p) => p.buildingId === "watchtower");
    if (tower) {
      tower.phase = "constructing";
      tower.constructStage = 1;
      this.data.lure.settledSpecialists =
        this.data.lure.settledSpecialists.filter((id) => id !== SCOUT_LURE.id);
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== tower.id,
      );
      const now = Date.now();
      this.data.lure.jobs.push({
        placementId: tower.id,
        recipeId: SCOUT_LURE.id,
        kind: "lure",
        startedAtMs: now - 40_000,
        finishAtMs: now + 90_000,
        lastToastedStage: 1,
      });
    }
    // Leave Floor 3 scrap locked so Mae tip can name "plans still in the dark"
    this.data.blueprints.unlocked = this.data.blueprints.unlocked.filter(
      (id) => id !== "tower_plans",
    );
    this.seedAllMaterials(36);
    // Forest-fat pack so Cave-as-engine tip fires
    this.data.inventory.wood = Math.max(this.data.inventory.wood ?? 0, 24);
    this.data.inventory.hide = Math.max(this.data.inventory.hide ?? 0, 10);
    this.data.inventory.ore = Math.min(this.data.inventory.ore ?? 0, 1);
    this.data.inventory.relics = Math.min(this.data.inventory.relics ?? 0, 0);
    this.data.inventory.scrap = Math.min(this.data.inventory.scrap ?? 0, 2);
    this.save();
    const fire = this.campfirePlacement();
    if (fire) {
      return {
        spawnX: (fire.gx + 0.5) * TILE,
        spawnY: (fire.gy + 1.2) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /** DEBUG: accept + force layout-complete Path A (needs Saloon; places Well if missing). */
  debugForceBarkeeperWantComplete(): string {
    if (!this.hasFinishedSaloon()) {
      const lure = this.debugForceLureReady();
      if (!this.hasFinishedSaloon()) return lure;
      this.debugForceFinishConstruction();
    }
    if (!this.isSpecialistSettled(BARKEEPER_LURE.id)) {
      this.markSpecialistSettled(BARKEEPER_LURE.id);
    }
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (!saloon) return "You need a Saloon first.";
    // Ensure a Well within 2 tiles of Saloon (prefer south/east free tile)
    let well = this.data.placements.find((p) => p.buildingId === "well");
    if (!well || (well.phase ?? "complete") !== "complete") {
      const spot = this.debugFindWellNearSaloon(saloon);
      if (!spot) return "No free space for a Well near the Saloon.";
      // Remove unfinished well if any
      this.data.placements = this.data.placements.filter(
        (p) => p.buildingId !== "well",
      );
      this.data.placements.push({
        id: this.data.nextPlacementId++,
        buildingId: "well",
        gx: spot.gx,
        gy: spot.gy,
        rotation: 0,
      });
    } else if (!isBarkeeperLayoutMet(this.data.placements)) {
      const spot = this.debugFindWellNearSaloon(saloon);
      if (spot) {
        well.gx = spot.gx;
        well.gy = spot.gy;
      }
    }
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "active",
    };
    this.applyBarkeeperLanternReward();
    this.save();
    return "Barkeeper's request done · porch lantern hung";
  }

  debugClearBarkeeperWant(): string {
    this.data.residentWants.barkeeper = {
      wantId: BARKEEPER_WANT_ID,
      status: "idle",
    };
    this.save();
    return "Barkeeper's request cleared";
  }

  /** DEBUG: accept + force layout-complete (needs Cal cabin; places Well if missing). */
  debugForceCalWantComplete(): string {
    if (!this.isCalSettled()) {
      const settle = this.debugForceCalSettle();
      if (!this.isCalSettled()) return settle;
    }
    const cabin = this.data.placements.find((p) => p.buildingId === "cals_cabin");
    if (!cabin) return "Cal's cabin isn't built yet.";
    let well = this.data.placements.find((p) => p.buildingId === "well");
    if (!well || (well.phase ?? "complete") !== "complete") {
      const spot = this.debugFindWellNearCalCabin(cabin);
      if (!spot) return "No free space for a Well near Cal's cabin.";
      this.data.placements = this.data.placements.filter(
        (p) => p.buildingId !== "well",
      );
      this.data.placements.push({
        id: this.data.nextPlacementId++,
        buildingId: "well",
        gx: spot.gx,
        gy: spot.gy,
        rotation: 0,
      });
    } else if (!isCalWellLayoutMet(this.data.placements)) {
      const spot = this.debugFindWellNearCalCabin(cabin);
      if (spot) {
        well.gx = spot.gx;
        well.gy = spot.gy;
      }
    }
    this.data.residentWants.cal = {
      wantId: CAL_WANT_ID,
      status: "satisfied",
      rewarded: true,
    };
    this.recomputeProsperity({ persist: false });
    this.save();
    return "Cal's request done · well built by his porch";
  }

  debugClearCalWant(): string {
    this.data.residentWants.cal = {
      wantId: CAL_WANT_ID,
      status: "idle",
    };
    this.save();
    return "Cal's request cleared";
  }

  private debugFindWellNearCalCabin(
    cabin: PlacedBuilding,
  ): { gx: number; gy: number } | null {
    const { w, h } = this.footprintFor(cabin.buildingId, cabin.rotation);
    const candidates: Array<{ gx: number; gy: number }> = [
      { gx: cabin.gx + w, gy: cabin.gy + h - 1 },
      { gx: cabin.gx - 1, gy: cabin.gy },
      { gx: cabin.gx, gy: cabin.gy + h },
      { gx: cabin.gx + w - 1, gy: cabin.gy - 1 },
      { gx: cabin.gx + w, gy: cabin.gy },
      { gx: cabin.gx - 1, gy: cabin.gy + h - 1 },
    ];
    for (const c of candidates) {
      if (this.canPlace("well", c.gx, c.gy) === null) return c;
    }
    // Wider search ring around cabin
    for (let dy = -2; dy <= h + 1; dy++) {
      for (let dx = -2; dx <= w + 1; dx++) {
        const gx = cabin.gx + dx;
        const gy = cabin.gy + dy;
        if (this.canPlace("well", gx, gy) === null) return { gx, gy };
      }
    }
    return null;
  }

  private debugFindWellNearSaloon(
    saloon: PlacedBuilding,
  ): { gx: number; gy: number } | null {
    const { w, h } = this.footprintFor(saloon.buildingId, saloon.rotation);
    const candidates: Array<{ gx: number; gy: number }> = [
      { gx: saloon.gx + w, gy: saloon.gy + h - 1 },
      { gx: saloon.gx - 1, gy: saloon.gy },
      { gx: saloon.gx + w, gy: saloon.gy },
      { gx: saloon.gx, gy: saloon.gy + h },
      { gx: saloon.gx + 1, gy: saloon.gy + h },
    ];
    for (const c of candidates) {
      if (this.canPlace("well", c.gx, c.gy) === null) return c;
    }
    return null;
  }

  hasBenefit(benefit: BenefitId): boolean {
    return this.completedBuildings().some(
      (id) => BUILDINGS[id].benefit === benefit,
    );
  }

  /** Recipe charged for a brand-new place (ops sites use the cheap frame). */
  placementRecipe(placeableId: PlaceableId): Partial<Inventory> {
    const def = getPlaceable(placeableId);
    if (def.kind === "building" && isLureSiteBuilding(def.id)) {
      const site = sitePlacementRecipe(def.id);
      if (site) {
        // Nail kit: next ops site frame −1 wood (WES-99)
        if (this.data.craft.nailKitReady && (site.wood ?? 0) > 0) {
          const next: Partial<Inventory> = {
            ...site,
            wood: Math.max(0, (site.wood ?? 0) - 1),
          };
          if ((next.wood ?? 0) <= 0) delete next.wood;
          return next;
        }
        return site;
      }
    }
    const steps = this.tradeDiscountSteps();
    return effectiveRecipe(def, steps > 0, steps || 1);
  }

  /** Inventory soft cap — stash + Mae's hut + dwellings + homestead add room */
  inventoryCap(): number {
    const base = 40;
    const bonus = 0; // the Stash now stores things itself (see stashCapacity)
    const hut = this.hasBenefit("foremanHome") ? 5 : 0;
    const cabin = this.hasBenefit("dwellingHome") ? 3 : 0;
    const home = this.hasBenefit("playerHome") ? 4 : 0;
    return base + bonus + hut + cabin + home;
  }

  totalItems(): number {
    const mats = (Object.keys(this.data.inventory) as MaterialId[]).reduce(
      (sum, k) => sum + this.data.inventory[k],
      0,
    );
    return mats + consumableTotal(this.data.consumables);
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
    const gained = this.gainMaterials(
      scaleLootByContinue(loot, this.data.dungeon.continueStreak),
    );
    for (const k of Object.keys(gained) as MaterialId[]) {
      this.caveRun.gained[k] = (this.caveRun.gained[k] ?? 0) + (gained[k] ?? 0);
    }
    return gained;
  }

  /** Start tallying loot for a new Cave run (not saved). */
  beginCaveRun(): void {
    this.caveRun = { gained: {}, deepestFloor: 1 };
  }

  /** Close the Cave run; the town shows the summary on arrival. */
  endCaveRun(deepestFloor: number, collapsed: boolean): void {
    this.caveRunSummary = {
      gained: { ...this.caveRun.gained },
      deepestFloor: Math.max(this.caveRun.deepestFloor, deepestFloor),
      collapsed,
    };
    this.caveRun = { gained: {}, deepestFloor: 1 };
    this.hermitTrip();
  }

  /** Placement just made in build mode; the town plays a squash on arrival (not saved). */
  private recentPlacementId: number | null = null;

  noteRecentPlacement(placementId: number | undefined): void {
    this.recentPlacementId = placementId ?? null;
  }

  takeRecentPlacement(): number | null {
    const id = this.recentPlacementId;
    this.recentPlacementId = null;
    return id;
  }

  /** Read and clear the last Cave run summary, or null. */
  takeCaveRunSummary(): CaveRunSummary | null {
    const s = this.caveRunSummary;
    this.caveRunSummary = null;
    return s;
  }

  recomputeMaxHp(): void {
    const base = 100;
    let bonus = 0;
    if (this.hasBenefit("maxHpBonus")) {
      // T1 +20 · T2 +35 (not instant max — room for a later T3)
      bonus = this.buildingTier("saloon") >= 2 ? 35 : 20;
    }
    // Tailor's outfit: patched coat +10, trail duster +20 (tiers 2 and 3)
    bonus += [0, 10, 20][this.data.craft.outfitTier - 1] ?? 0;
    this.data.maxHp = base + bonus;
  }

  playerDamage(): number {
    let bonus = 0;
    if (this.hasBenefit("damageBonus")) {
      // T1 +4 · T2 +7
      bonus = this.buildingTier("workshop") >= 2 ? 7 : 4;
    }
    // Whetstone craft: +1 for one Cave run (stacks with Workshop benefit)
    if (this.data.craft.whetstoneReady) {
      bonus += 1;
    }
    return 10 + bonus;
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
    return this.completedBuildings().includes("campfire");
  }

  /** True once the player's Homestead is finished (indoor bed Rest). */
  hasHomestead(): boolean {
    return this.completedBuildings().includes("homestead");
  }

  /** Placement of the unique campfire, if built. */
  campfirePlacement(): PlacedBuilding | null {
    return this.data.placements.find((p) => p.buildingId === "campfire") ?? null;
  }

  /**
   * Evening / night with no campfire yet: Mae lights one herself, a few tiles
   * from her hut (or from the plaza if she has none). Free, finished at once,
   * and counts as built for every campfire rule. Flagged builtBy "mae".
   * Returns the new placement, or null if one already exists or no spot is open.
   */
  ensureMaeCampfire(): PlacedBuilding | null {
    if (this.campfirePlacement()) return null;
    // With a house she sleeps inside; the campfire is only for a houseless Mae.
    if (this.completedBuildings().includes("maes_hut")) return null;
    const hut = this.data.placements.find((p) => p.buildingId === "maes_hut");
    const hx = hut?.gx ?? 5;
    const hy = hut?.gy ?? 5;
    for (let r = 2; r <= 5; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const gx = hx + dx;
          const gy = hy + dy;
          if (!inBounds(gx, gy) || isBorder(gx, gy) || isReservedTownProp(gx, gy)) continue;
          if (this.canPlace("campfire", gx, gy) !== null) continue;
          const placed: PlacedBuilding = {
            id: this.data.nextPlacementId++,
            buildingId: "campfire",
            gx,
            gy,
            rotation: 0,
            phase: "complete",
            builtBy: "mae",
          };
          this.data.placements.push(placed);
          this.save();
          return placed;
        }
      }
    }
    return null;
  }

  /** Finished Caravan Pad, if built. */
  caravanPadPlacement(): PlacedBuilding | null {
    const p = this.data.placements.find((x) => x.buildingId === "caravan_pad");
    if (!p || (p.phase ?? "complete") !== "complete") return null;
    return p;
  }

  hasCaravanPad(): boolean {
    return this.caravanPadPlacement() !== null;
  }

  getCaravanPolicy(): CaravanPolicy {
    return normalizeCaravanPolicy(this.data.caravanPolicy);
  }

  /** DEBUG / Anders phone test — flip A ↔ B and persist. */
  setCaravanPolicy(policy: CaravanPolicy): string {
    this.data.caravanPolicy = policy;
    this.save();
    return policy === "A"
      ? "Caravan policy → A (soft + pad after Campfire)"
      : "Caravan policy → B (hard + pad after first stake)";
  }

  toggleCaravanPolicy(): string {
    const next: CaravanPolicy =
      this.getCaravanPolicy() === "A" ? "B" : "A";
    return this.setCaravanPolicy(next);
  }

  /**
   * Pad catalog unlock:
   * A → after Campfire · B → after first ops/dwelling site is staked.
   */
  isCaravanPadUnlocked(): boolean {
    if (!this.hasCampfire()) return false;
    if (this.getCaravanPolicy() === "A") return true;
    return hasAnyOpsSiteStaked(this.data.placements);
  }

  /**
   * @deprecated Pad deferred (WES-108) — always false; site/behind park is the truth.
   */
  needsPadBeforeConstruct(): boolean {
    return false;
  }

  /**
   * @deprecated Pad deferred (WES-108) — never hard-blocks construct.
   */
  lureConstructHardBlocked(): boolean {
    return false;
  }

  activeArrival(): LureArrivalSave | null {
    return this.data.lure.arrival ?? null;
  }

  clearArrival(): void {
    if (!this.data.lure.arrival) return;
    this.data.lure.arrival = null;
    this.save();
  }

  /**
   * Full heal used by campfire Rest and Homestead bed Rest.
   * Max HP + clear any status label.
   */
  fullRestHeal(): {
    healedTo: number;
    clearedStatus: string | null;
  } {
    this.recomputeMaxHp();
    const clearedStatus = this.data.status;
    this.data.hp = this.data.maxHp;
    this.data.status = null;
    this.save();
    return { healedTo: this.data.hp, clearedStatus };
  }

  /**
   * Full heal at a placed campfire (paired with sleepUntilPeriod in Town).
   * No-op (returns null) until the fire exists.
   */
  restAtCampfire(): {
    healedTo: number;
    clearedStatus: string | null;
    /** True when the night rest healed only half (no water tower yet). */
    dry?: boolean;
  } | null {
    if (!this.hasCampfire()) return null;
    // Without the water tower the town is dry at night: half the missing HP.
    if (getTownPeriod() === "night" && !this.townHasWater()) {
      this.recomputeMaxHp();
      const clearedStatus = this.data.status;
      const missing = Math.max(0, this.data.maxHp - this.data.hp);
      this.data.hp = Math.min(this.data.maxHp, this.data.hp + Math.ceil(missing / 2));
      this.data.status = null;
      this.save();
      return { healedTo: this.data.hp, clearedStatus, dry: true };
    }
    return this.fullRestHeal();
  }

  /** The drought is fixed once the water tower stands. */
  droughtFixed(): boolean {
    return this.completedBuildings().includes("water_tower");
  }

  /**
   * Full heal at the Homestead bed (paired with sleepUntilPeriod in Interior).
   * No-op until Homestead is built. Campfire stays the first Mae rest ask outdoors.
   */
  restAtHomestead(): {
    healedTo: number;
    clearedStatus: string | null;
  } | null {
    if (!this.hasHomestead()) return null;
    return this.fullRestHeal();
  }

  /**
   * After Rest / sleepUntilPeriod (campfire or Homestead bed): advance
   * construction + forage by the same in-game span the sleep skipped
   * (equivalent to waiting awake that long).
   *
   * - Pulls lure/upgrade job windows earlier by `skippedMs` (finishAtMs /
   *   startedAtMs / stages), then ticks so completed builds settle now.
   * - Ages forage harvest stamps by how many day-cycle indices that span
   *   crosses on the wall clock.
   *
   * Sleep settle always runs once even when waking into Night (so finishes
   * that elapsed during the skip land). Remaining open jobs then re-freeze.
   * Period lighting stays on cycleAnchorMs (unchanged here).
   * No overnight / morning status Board — callers use heal toast only.
   */
  applySleepTimeSkip(
    skippedMs: number,
    nowMs: number = Date.now(),
  ): SleepAdvanceReport {
    let forageCycleDelta = 0;
    let forageLine: string | null = null;

    // Clear Night freeze so the settle tick can finish elapsed jobs
    delete this.data.lure.nightFrozenAtMs;

    if (skippedMs > 0) {
      for (const job of this.data.lure.jobs) {
        job.startedAtMs -= skippedMs;
        job.finishAtMs -= skippedMs;
      }

      forageCycleDelta = forageCycleDeltaForSleep(skippedMs, nowMs);
      if (forageCycleDelta > 0) {
        const cycleNow = getTownCycleIndex(nowMs);
        let newlyReady = 0;
        for (const id of Object.keys(this.data.forageHarvests)) {
          const wasReady = this.isForageNodeReady(
            id,
            cycleNow,
            FORAGE_REGROW_CYCLES,
          );
          this.data.forageHarvests[id]! -= forageCycleDelta;
          const nowReady = this.isForageNodeReady(
            id,
            cycleNow,
            FORAGE_REGROW_CYCLES,
          );
          if (!wasReady && nowReady) newlyReady += 1;
        }
        const dayBit =
          forageCycleDelta === 1
            ? "The Forest grew back a little (1 day)"
            : `The Forest grew back a little (${forageCycleDelta} days)`;
        forageLine =
          newlyReady > 0
            ? `${dayBit} · ${newlyReady} forage spot${newlyReady === 1 ? "" : "s"} ready again`
            : dayBit;
      }

      this.save();
    }

    // Force settle once (ignore Night gate) so sleep-into-Night still finishes
    // builds whose windows elapsed during the skip — same as waiting awake.
    const buildToasts = this.tickLureConstruction(nowMs, {
      ignoreNightFreeze: true,
    });
    // Re-arm Night freeze for any jobs still open after settle
    if (getTownPeriod(nowMs) === "night") {
      this.freezeLureJobsForNight(nowMs);
    }

    // Sleep → next Day clears unused day-bound crafts (nail kit / whetstone)
    if (forageCycleDelta > 0) {
      this.clearDayBoundCraftBuffs();
    }

    const anyFinished = buildToasts.some((t) => this.isFinishToast(t));
    const anyStageAdvance = buildToasts.some((t) => !this.isFinishToast(t));
    const reportLines = [...buildToasts];
    if (forageLine) reportLines.push(forageLine);

    return {
      buildToasts,
      forageLine,
      forageCycleDelta,
      anyFinished,
      anyStageAdvance,
      reportLines,
    };
  }

  /** Settled / open finish lines from lure + upgrade recipes. */
  isFinishToast(toast: string): boolean {
    return (
      toast.includes("open") ||
      toast.includes("moved in") ||
      toast.includes("up —") ||
      toast.includes("Neighbor settled") ||
      toast.includes("porch") ||
      toast.includes("sturdier") ||
      toast.includes("hotter") ||
      toast.includes("humming") ||
      toast.includes("taller")
    );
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
    if (placeableId === "stash" && this.stashIsBarnSized()) {
      return rotatedFootprint(STASH_BARN_FOOTPRINT, rotation);
    }
    return rotatedFootprint(getPlaceable(placeableId).footprint, rotation);
  }

  /** The Stash is a Barn once upgraded, and reserves the bigger footprint while it grows. */
  private stashIsBarnSized(): boolean {
    const p = this.data.placements.find((x) => x.buildingId === "stash");
    if (!p) return false;
    if (this.buildingTierOf(p) >= 2) return true;
    return this.data.lure.jobs.some(
      (j) => j.placementId === p.id && isUpgradeRecipeId(j.recipeId),
    );
  }

  /**
   * Every finished Stash (tier 1) or Barn (tier 2), oldest first. Each keeps its
   * own storage. Saves from before several stashes kept one shared pool in
   * `data.storage`; it moves into the oldest stash the first time we look.
   */
  stashPlacements(): PlacedBuilding[] {
    const list = this.data.placements.filter(
      (x) => x.buildingId === "stash" && (x.phase ?? "complete") === "complete",
    );
    const legacy = this.data.storage;
    if (list.length > 0 && legacy && Object.values(legacy).some((n) => n > 0)) {
      const first = list[0]!;
      first.storage = addLoot(first.storage ?? emptyInventory(), legacy);
      this.data.storage = emptyInventory();
    }
    return list;
  }

  /** The oldest finished stash, or null (existence checks, Barn upgrade). */
  stashPlacement(): PlacedBuilding | null {
    return this.stashPlacements()[0] ?? null;
  }

  isBarn(): boolean {
    return this.stashPlacements().some((p) => this.buildingTierOf(p) >= 2);
  }

  /** Can a placed building be walked into right now? (Stash only once it is a Barn.) */
  isEnterableNow(p: PlacedBuilding): boolean {
    if (!isEnterable(p.buildingId)) return false;
    if (p.buildingId === "stash") return this.buildingTierOf(p) >= 2;
    return true;
  }

  /** Why the Stash can't grow into a Barn where it stands (null = it fits). */
  barnFitError(site: PlacedBuilding): string | null {
    const { w, h } = rotatedFootprint(STASH_BARN_FOOTPRINT, site.rotation);
    const tiles = footprintTiles(site.gx, site.gy, w, h);
    const blocked =
      tiles.some(
        (t) =>
          !inBounds(t.gx, t.gy) ||
          isBorder(t.gx, t.gy) ||
          isReservedTownProp(t.gx, t.gy),
      ) ||
      this.data.placements.some((o) => {
        if (o.id === site.id) return false;
        const f = this.footprintFor(o.buildingId, o.rotation);
        return rectsOverlap(site.gx, site.gy, w, h, o.gx, o.gy, f.w, f.h);
      }) ||
      this.data.roads.some(
        (sc) =>
          isSceneryId(sc.roadId) &&
          rectsOverlap(site.gx, site.gy, w, h, sc.gx, sc.gy, 1, 1),
      );
    return blocked
      ? `The Barn needs a ${w}×${h} spot and something is in the way. Move the Stash in the Build menu to clearer ground, then try again.`
      : null;
  }

  // ----- Stash / Barn storage -----

  /** A stash's own storage (created on first use). */
  stashStorageOf(p: PlacedBuilding): Inventory {
    if (!p.storage) p.storage = emptyInventory();
    return p.storage;
  }

  /**
   * Every place materials can be stored: each finished stash, plus the extra
   * bins inside a Barn. The Barn holds at least BARN_MIN_BINS bins in total;
   * the first time we see a Barn, its extra bins fill up to that minimum.
   * Stashes built in town later keep working in town and also show in the Barn.
   */
  stashSlots(): StashSlot[] {
    const list = this.stashPlacements();
    const slots: StashSlot[] = [];
    let stashNo = 0;
    for (const p of list) {
      const isBarn = this.buildingTierOf(p) >= 2;
      if (!isBarn) stashNo += 1;
      const storage = this.stashStorageOf(p);
      slots.push({
        key: `p:${p.id}`,
        name: p.label?.trim() || (isBarn ? "Barn" : list.length > 1 ? `Stash ${stashNo}` : "Stash"),
        storage,
        capacity: STASH_CAPACITY,
        stored: sumInventory(storage),
        placement: p,
      });
    }
    const barn = list.find((p) => this.buildingTierOf(p) >= 2);
    if (barn) {
      if (!barn.bins) {
        const extra = Math.max(0, BARN_MIN_BINS - list.length);
        barn.bins = Array.from({ length: extra }, () => ({ storage: emptyInventory() }));
        this.save();
      }
      barn.bins.forEach((bin, i) => {
        slots.push({
          key: `b:${barn.id}:${i}`,
          name: bin.label?.trim() || `Barn bin ${i + 1}`,
          storage: bin.storage,
          capacity: STASH_CAPACITY,
          stored: sumInventory(bin.storage),
          placement: barn,
          binIndex: i,
        });
      });
    }
    return slots;
  }

  stashSlot(key: string | undefined): StashSlot | null {
    const slots = this.stashSlots();
    return (key === undefined ? slots[0] : slots.find((x) => x.key === key)) ?? null;
  }

  /** Name shown over / for a stash building. */
  stashName(p: PlacedBuilding): string {
    return this.stashSlot(`p:${p.id}`)?.name ?? "Stash";
  }

  /** Give a stash or Barn bin its own name (empty clears it). Returns the saved name. */
  renameStashSlot(key: string, raw: string): string {
    const slot = this.stashSlot(key);
    if (!slot?.placement) return "";
    const clean = raw.replace(/[^\p{L}\p{N} '\-.!&]/gu, "").trim().slice(0, STASH_NAME_MAX);
    const target =
      slot.binIndex !== undefined ? slot.placement.bins![slot.binIndex]! : slot.placement;
    if (clean) target.label = clean;
    else delete target.label;
    this.save();
    return this.stashSlot(key)?.name ?? "";
  }

  /** Total room across every stash and bin. 0 with none. */
  stashCapacity(): number {
    return this.stashSlots().reduce((n, x) => n + x.capacity, 0);
  }

  /** Total stored across every stash and bin. */
  stashStored(): number {
    return this.stashSlots().reduce((n, x) => n + x.stored, 0);
  }

  /** Move materials from the pack into one stash or bin. Returns a message on failure. */
  storeMaterial(id: MaterialId, amount: number, key?: string): string | null {
    const slot = this.stashSlot(key);
    if (!slot) return "There's no stash to store things in.";
    const n = Math.min(amount, this.data.inventory[id], slot.capacity - slot.stored);
    if (n <= 0) {
      return this.data.inventory[id] <= 0
        ? `No ${MATERIALS[id].name.toLowerCase()} in your pack.`
        : "This stash is full.";
    }
    this.data.inventory[id] -= n;
    slot.storage[id] += n;
    this.save();
    return null;
  }

  /** Move materials from one stash or bin into the pack (limited by pack space). */
  takeMaterial(id: MaterialId, amount: number, key?: string): string | null {
    const slot = this.stashSlot(key);
    if (!slot) return "There's no stash here.";
    const room = Math.max(0, this.inventoryCap() - this.totalItems());
    const n = Math.min(amount, slot.storage[id], room);
    if (n <= 0) {
      return slot.storage[id] <= 0
        ? `No ${MATERIALS[id].name.toLowerCase()} stored.`
        : "Your pack is full.";
    }
    slot.storage[id] -= n;
    this.data.inventory[id] += n;
    this.save();
    return null;
  }

  /** Pack plus every stash and bin: what settlers can build with. */
  buildMats(): Inventory {
    const out = { ...this.data.inventory };
    for (const slot of this.stashSlots()) {
      for (const k of Object.keys(out) as MaterialId[]) out[k] += slot.storage[k] ?? 0;
    }
    return out;
  }

  /** Pay a build cost: pack first, then the stashes (oldest first) cover the rest. */
  payBuildCost(cost: Partial<Inventory>): void {
    const slots = this.stashSlots();
    for (const k of Object.keys(cost) as MaterialId[]) {
      let need = cost[k] ?? 0;
      const fromPack = Math.min(need, this.data.inventory[k]);
      this.data.inventory[k] -= fromPack;
      need -= fromPack;
      for (const slot of slots) {
        if (need <= 0) break;
        const take = Math.min(need, slot.storage[k] ?? 0);
        slot.storage[k] -= take;
        need -= take;
      }
    }
  }

  /**
   * Why a tile is blocked for a footprint.
   * Buildings block buildings; roads need empty ground (no building / portal / border).
   * Pass ignorePlacementId / ignoreRoadId when relocating so the piece doesn't collide with itself.
   */
  /**
   * Older saves can have a building or road on the creek or its banks, from before
   * the stream moved. Remove those so the rule holds. The bridge is kept.
   */
  private clearCreekPlacements(): void {
    const onBank = (
      gx: number,
      gy: number,
      w: number,
      h: number,
    ): boolean =>
      footprintTiles(gx, gy, w, h).some((t) => isStreamBankTile(t.gx, t.gy));
    this.data.placements = this.data.placements.filter((p) => {
      if ((p.buildingId as string) === "scenery_bridge") return true;
      const { w, h } = this.footprintFor(p.buildingId, p.rotation);
      return !onBank(p.gx, p.gy, w, h);
    });
  }

  canPlace(
    placeableId: PlaceableId,
    gx: number,
    gy: number,
    options: PlaceOptions = {},
  ): string | null {
    if (
      placeableId === "water_tower" &&
      !options.fromReward &&
      !this.data.towerToken
    ) {
      return "Rust's crew raises the water tower after the well by his cabin.";
    }
    const def = getPlaceable(placeableId);
    const rotation = normalizeRotation(options.rotation ?? 0);
    const { w, h } = this.footprintFor(placeableId, rotation);
    const tiles = footprintTiles(gx, gy, w, h);

    for (const t of tiles) {
      if (!inBounds(t.gx, t.gy)) return "That doesn't fit on the map.";
      if (placeableId === "scenery_bridge") {
        // A bridge goes on open water only, never on the map edge
        if (t.gx <= 0 || t.gy <= 0 || t.gx >= mapW() - 1 || t.gy >= mapH() - 1) {
          return "You can't build on the fence.";
        }
        if (!isStreamTile(t.gx, t.gy)) return "A bridge only goes over the water.";
        if (this.isBridged(t.gx, t.gy)) return "There's already a bridge there.";
        continue;
      }
      if (isBorder(t.gx, t.gy)) return "You can't build on the fence.";
      if (placeableId === "scenery_bell") {
        const school = this.data.placements.find(
          (p) => p.buildingId === "schoolhouse" && (p.phase ?? "complete") === "complete",
        );
        if (!school) return "The bell hangs on the schoolhouse. Build that first.";
        const sw = this.footprintFor("schoolhouse", school.rotation ?? 0);
        const near = footprintTiles(school.gx, school.gy, sw.w, sw.h).some(
          (s) => Math.max(Math.abs(s.gx - gx), Math.abs(s.gy - gy)) <= 1,
        );
        if (!near) return "Hang the bell right by the schoolhouse.";
      }
      if (isStreamBankTile(t.gx, t.gy)) {
        return "Nothing goes on the creek or its banks. Only the bridge crosses it.";
      }
      if (isReservedTownProp(t.gx, t.gy)) {
        return "That tile is reserved for decorations.";
      }
    }

    if (def.kind === "building") {
      // Unique-check only for brand-new places (relocate already owns it)
      if (
        options.ignorePlacementId === undefined &&
        def.unique &&
        this.ownedBuildings().includes(def.id)
      ) {
        return "You've already built that.";
      }
      // Progression: most buildings wait on a milestone
      if (options.ignorePlacementId === undefined) {
        const waiting = this.buildUnlockHint(def.id);
        if (waiting) return waiting;
      }
      // Campfire is the first build — Mae won't green-light other landmarks yet
      if (
        options.ignorePlacementId === undefined &&
        def.id !== "campfire" &&
        !this.hasCampfire()
      ) {
        return "Mae wants a campfire first. Gather materials in the Forest, then place the campfire.";
      }
      // Caravan Pad unlock (policy A after fire · B after first stake)
      if (
        options.ignorePlacementId === undefined &&
        def.id === "caravan_pad" &&
        !this.isCaravanPadUnlocked()
      ) {
        return this.getCaravanPolicy() === "B"
          ? "Place a building site first, then the Caravan Pad."
          : "Build the campfire before the Caravan Pad.";
      }
      // D4g: some catalog rows wait on Canyon blueprint scraps
      if (
        options.ignorePlacementId === undefined &&
        !this.isCatalogBuildingUnlocked(def.id)
      ) {
        const scrap = BLUEPRINT_SCRAP_LIST.find((s) =>
          (s.catalogBuildings as readonly string[]).includes(def.id),
        );
        return scrap
          ? `You need the ${scrap.title} from Cave Floor ${scrap.floor} first.`
          : "You need a blueprint scrap from the Cave first.";
      }
      for (const other of this.data.placements) {
        if (other.id === options.ignorePlacementId) continue;
        const o = this.footprintFor(other.buildingId, other.rotation);
        if (rectsOverlap(gx, gy, w, h, other.gx, other.gy, o.w, o.h)) {
          return "That overlaps another building.";
        }
      }
      for (const sc of this.data.roads) {
        if (!isSceneryId(sc.roadId)) continue;
        if (rectsOverlap(gx, gy, w, h, sc.gx, sc.gy, 1, 1)) {
          return `The ${SCENERY[sc.roadId].name.toLowerCase()} is in the way. Remove it first.`;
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
          return "There's already a road or decoration there.";
        }
        for (const other of this.data.placements) {
          if (other.id === options.ignorePlacementId) continue;
          const o = this.footprintFor(other.buildingId, other.rotation);
          if (
            rectsOverlap(t.gx, t.gy, 1, 1, other.gx, other.gy, o.w, o.h)
          ) {
            return "You can't lay a road under a building.";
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

    const recipe = this.placementRecipe(placeableId);
    if (!canAfford(this.buildMats(), recipe)) {
      const missing = formatMissingMaterials(this.buildMats(), recipe);
      return missing
        ? `Not enough materials. Still need: ${missing}.`
        : "Not enough materials.";
    }

    this.payBuildCost(recipe);
    const id = this.data.nextPlacementId++;
    const recipePaid: Partial<Inventory> = { ...recipe };

    if (isBuildingId(placeableId)) {
      const asSite = isLureSiteBuilding(placeableId);
      const placed: PlacedBuilding = {
        id,
        buildingId: placeableId,
        gx,
        gy,
        rotation: rot,
      };
      if (asSite) {
        // Ops buildings: catalog plants a scaffold — benefit waits for the resident.
        placed.phase = "site";
        // Consume nail kit once a discounted site plant lands
        if (this.data.craft.nailKitReady) {
          this.data.craft.nailKitReady = false;
        }
      }
      if (placeableId === "schoolhouse") {
        // Paid in full up front, then it goes up in stages like the others
        const now = Date.now();
        placed.phase = "constructing";
        placed.constructStage = 0;
        this.data.lure.jobs.push({
          placementId: id,
          recipeId: SCHOOL_BUILD.id,
          kind: "lure",
          startedAtMs: now,
          finishAtMs: computeConstructionFinishAt(now),
          lastToastedStage: 0,
        });
      }
      this.data.placements.push(placed);
      if (placeableId === "water_tower") this.data.towerToken = false;
      this.recomputeMaxHp();
      this.data.hp = Math.min(this.data.hp, this.data.maxHp);
      this.pushPlaceUndo({
        kind: "place",
        editKind: "building",
        id,
        placeableId,
        recipe: recipePaid,
      });
    } else {
      this.data.roads.push({
        id,
        roadId: placeableId,
        gx,
        gy,
        rotation: rot,
      });
      this.pushPlaceUndo({
        kind: "place",
        editKind: "road",
        id,
        placeableId,
        recipe: recipePaid,
      });
    }

    this.recomputeProsperity({ persist: false });
    this.save();
    return null;
  }

  /** Cost of a planned road path: new tiles only (existing road is free). */
  roadPathPlan(path: ReadonlyArray<{ gx: number; gy: number }>): {
    tiles: PlannedRoadTile[];
    cost: Partial<Inventory>;
  } {
    const tiles = planRoadPath(path, (c) =>
      !this.canPlace(c.roadId, c.gx, c.gy, { rotation: c.rotation }),
    ).filter(
      (t) => !this.data.roads.some((r) => r.gx === t.gx && r.gy === t.gy),
    );
    const cost: Partial<Inventory> = {};
    for (const t of tiles) {
      const r = this.placementRecipe(t.roadId);
      for (const k of Object.keys(r) as MaterialId[]) {
        cost[k] = (cost[k] ?? 0) + (r[k] ?? 0);
      }
    }
    return { tiles, cost };
  }

  /** Lay a whole drawn road for one payment; undo removes it in one step. */
  placeRoadPath(
    path: ReadonlyArray<{ gx: number; gy: number }>,
  ): string | null {
    const { tiles, cost } = this.roadPathPlan(path);
    if (tiles.length === 0) return "That road is already there.";
    for (const t of tiles) {
      const err = this.canPlace(t.roadId, t.gx, t.gy, { rotation: t.rotation });
      if (err) return err;
    }
    if (!canAfford(this.buildMats(), cost)) {
      const missing = formatMissingMaterials(this.buildMats(), cost);
      return missing
        ? `Not enough materials. Still need: ${missing}.`
        : "Not enough materials.";
    }
    this.payBuildCost(cost);
    const ids: number[] = [];
    for (const t of tiles) {
      const id = this.data.nextPlacementId++;
      ids.push(id);
      this.data.roads.push({
        id,
        roadId: t.roadId,
        gx: t.gx,
        gy: t.gy,
        rotation: t.rotation,
      });
    }
    this.pushPlaceUndo({
      kind: "place",
      editKind: "road",
      id: ids[0]!,
      ids,
      placeableId: tiles[0]!.roadId,
      recipe: { ...cost },
    });
    this.recomputeProsperity({ persist: false });
    this.save();
    return null;
  }

  /**
   * Clear a construction site — frees the footprint, no mat refund.
   * Finished buildings cannot be cleared this way.
   */
  clearConstructionSite(placementId: number): string | null {
    const idx = this.data.placements.findIndex((p) => p.id === placementId);
    if (idx < 0) return "That building site no longer exists.";
    const placed = this.data.placements[idx]!;
    if (!this.isConstructionSite(placed)) {
      return "Only unfinished building sites can be cleared.";
    }
    this.data.placements.splice(idx, 1);
    this.data.lure.jobs = this.data.lure.jobs.filter(
      (j) => j.placementId !== placementId,
    );
    if (this.data.lure.arrival?.placementId === placementId) {
      this.data.lure.arrival = null;
    }
    this.save();
    return null;
  }

  /**
   * Demolish a finished landmark — soft mat refund + specialty cleanup.
   * Campfire and mid-build footprints are blocked (see demolishAdvisor).
   */
  demolishBuilding(placementId: number): {
    ok: boolean;
    error: string | null;
    toast: string | null;
    refund: Partial<Inventory>;
    prosperityDropLine: string | null;
    buildingId: BuildingId | null;
  } {
    const idx = this.data.placements.findIndex((p) => p.id === placementId);
    if (idx < 0) {
      return {
        ok: false,
        error: "That building no longer exists.",
        toast: null,
        refund: {},
        prosperityDropLine: null,
        buildingId: null,
      };
    }
    const placed = this.data.placements[idx]!;
    const block = demolishBlockReason(placed);
    if (block) {
      return {
        ok: false,
        error: block,
        toast: null,
        refund: {},
        prosperityDropLine: null,
        buildingId: placed.buildingId,
      };
    }

    const buildingId = placed.buildingId;
    const prevTier = prosperityTier(this.prosperityScore());
    const basis = demolishRecipeBasis(buildingId);
    const refundPlan = softSellbackRefund(basis);

    // Remove footprint first so benefits / specialists drop before refund cap
    const removedStorage = this.data.placements[idx]!.storage;
    const removedBins = this.data.placements[idx]!.bins ?? [];
    this.data.placements.splice(idx, 1);
    this.data.lure.jobs = this.data.lure.jobs.filter(
      (j) => j.placementId !== placementId,
    );
    if (this.data.lure.arrival?.placementId === placementId) {
      this.data.lure.arrival = null;
    }
    this.data.lure.caravanParks = (this.data.lure.caravanParks ?? []).filter(
      (park) => park.placementId !== placementId,
    );

    this.clearDemolishLinkedState(buildingId);

    if (buildingId === "stash" && removedStorage) {
      // Whatever was stored in it goes back into the pack (the pack cap is soft)
      this.data.inventory = addLoot(this.data.inventory, removedStorage);
      for (const bin of removedBins) {
        this.data.inventory = addLoot(this.data.inventory, bin.storage);
      }
    }

    const refund = this.gainMaterials(refundPlan);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);

    const prosper = this.recomputeProsperity({ persist: false });
    const nextTier = prosperityTier(prosper.score);
    const prosperityDropLine = demolishProsperityDropLine(
      prevTier.id,
      nextTier.id,
    );
    // Demolish can drop a tier — don't flash upward toast leftovers
    void prosper.toasts;

    this.save();
    return {
      ok: true,
      error: null,
      toast: salvageToastLine(buildingId, refund),
      refund,
      prosperityDropLine,
      buildingId,
    };
  }

  /** Unsettle specialists / Regulars tied to a demolished landmark. */
  private clearDemolishLinkedState(buildingId: BuildingId): void {
    const lure = (() => {
      for (const r of [
        BARKEEPER_LURE,
        SMITH_LURE,
        TRADER_LURE,
        SCOUT_LURE,
        RUST_LURE,
        CAL_LURE,
      ]) {
        if (r.builds === buildingId) return r;
      }
      return null;
    })();

    if (lure) {
      this.data.lure.settledSpecialists =
        this.data.lure.settledSpecialists.filter((id) => id !== lure.id);
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.recipeId !== lure.id,
      );
    }

    if (buildingId === "rusts_cabin") {
      this.data.npcs.metRust = false;
      this.data.npcs.sawRustToast = false;
      this.data.interiorVerbs.lastRustTradeStamp = null;
      // Cal's roof still needs Rust's — keep Cal flags if cabin stands
    }
    if (buildingId === "cals_cabin") {
      this.data.npcs.metCal = false;
      this.data.npcs.sawCalToast = false;
      this.data.interiorVerbs.lastCalTradeStamp = null;
    }
    if (buildingId === "saloon") {
      this.data.residentWants.barkeeper = {
        wantId: BARKEEPER_WANT_ID,
        status: "idle",
      };
      this.data.interiorVerbs.lastSipStamp = null;
    }
    if (buildingId === "workshop") {
      this.data.interiorVerbs.lastSmithTipStamp = null;
      this.data.interiorVerbs.lastSmithEdgeStamp = null;
    }
  }

  /**
   * Try Live (?demolish=1): ≥2 finished demolishable landmarks + Day Mae pin.
   * Seeds Saloon + Stash (+ campfire/pad civic) so Tear-down Board is ready.
   */
  seedDemolishPlaytest(): { spawnX: number; spawnY: number } {
    // Finished Saloon + barkeeper (ops landmark to tear)
    const barkMsg = this.debugForceBarkeeperSettled();
    void barkMsg;
    // Stash + Well + Mae hut for a second tear target + Day talk spot
    this.seedEnterableBuildings();
    // Ensure stash is complete if seedEnterable skipped it somehow
    const stash = this.data.placements.find((p) => p.buildingId === "stash");
    if (stash) stash.phase = "complete";
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon) {
      saloon.phase = "complete";
      delete saloon.constructStage;
    }
    this.recomputeProsperity({ persist: true });
    // Quiet enter — Mae Board is the beat, not outdoor tier toasts
    if (this.data.prosperity) {
      this.data.prosperity.toastedTiers = [20, 40, 60, 80].filter(
        (t) => t <= this.data.prosperity.score,
      );
    }
    // Thin pack so soft salvage reads clearly after tear-down
    this.data.inventory = emptyInventory();
    this.data.inventory.wood = 2;
    this.data.inventory.scrap = 1;
    this.save();

    const hut = this.data.placements.find((p) => p.buildingId === "maes_hut");
    if (hut) {
      const { w, h } = this.footprintFor(hut.buildingId, hut.rotation);
      const spawn = preferredDoorSpawnTile(
        hut.gx,
        hut.gy,
        w,
        h,
        hut.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /** DEBUG: tear down the nearest finished demolishable landmark. */
  debugForceDemolish(nearGx = 5, nearGy = 5): string {
    const candidates = this.data.placements
      .filter(
        (p) =>
          isDemolishableBuildingId(p.buildingId) &&
          (p.phase ?? "complete") === "complete" &&
          !demolishBlockReason(p),
      )
      .map((p) => {
        const { w, h } = this.footprintFor(p.buildingId, p.rotation);
        const cx = p.gx + (w - 1) / 2;
        const cy = p.gy + (h - 1) / 2;
        const dx = cx - nearGx;
        const dy = cy - nearGy;
        return { p, dist2: dx * dx + dy * dy };
      })
      .sort((a, b) => a.dist2 - b.dist2);
    const first = candidates[0];
    if (!first) return "There's no finished building to tear down.";
    const result = this.demolishBuilding(first.p.id);
    if (!result.ok) return result.error ?? "Couldn't tear it down.";
    const name = demolishShortName(first.p.buildingId);
    return result.toast ?? `${name} torn down.`;
  }

  /** Placements shaped for town pathing (footprint after rotation). */
  pathingPlacements(): TownPathingPlacement[] {
    return this.data.placements.map((p) => {
      const { w, h } = this.footprintFor(p.buildingId, p.rotation);
      return {
        id: p.id,
        buildingId: p.buildingId,
        gx: p.gx,
        gy: p.gy,
        rotation: p.rotation,
        phase: p.phase,
        w,
        h,
      };
    });
  }

  /**
   * Start the caravan arrival beat when a lure is ready.
   * No pad required (WES-108). Does not pay tax / start scaffold —
   * that waits until the team reaches the building site.
   */
  beginLureArrival(
    recipe: LureRecipe,
    nowMs: number = Date.now(),
  ): string | null {
    if (this.data.lure.arrival) {
      return "A wagon is already on its way.";
    }
    const site = this.data.placements.find((p) => p.buildingId === recipe.builds);
    if (!site) return `Place a ${BUILDINGS[recipe.builds].name} site first.`;
    if ((site.phase ?? "complete") !== "site") {
      return `${BUILDINGS[recipe.builds].name} is already being built or finished.`;
    }
    if (this.data.lure.jobs.some((j) => j.placementId === site.id)) {
      return "Already under construction.";
    }
    for (const id of recipe.requiresBuildings) {
      if (!this.completedBuildings().includes(id)) {
        return `You need a ${BUILDINGS[id].name} first.`;
      }
    }
    const tax = recipe.requiresStashMats;
    if (!canAfford(this.buildMats(), tax)) {
      const missing = formatMissingMaterials(this.buildMats(), tax);
      return missing
        ? `You still need ${missing} (pack or stash) so the builder can finish.`
        : "You don't have enough materials to finish the building.";
    }
    const { w, h } = this.footprintFor(site.buildingId, site.rotation);
    const siteP: TownPathingPlacement = {
      id: site.id,
      buildingId: site.buildingId,
      gx: site.gx,
      gy: site.gy,
      rotation: site.rotation,
      phase: site.phase,
      w,
      h,
    };
    const planned = planArrivalPath(
      siteP,
      this.pathingPlacements(),
      this.data.roads,
    );
    if (!planned) {
      return "The wagon can't reach the site. Leave a clear path around the buildings.";
    }
    this.data.lure.arrival = {
      placementId: site.id,
      recipeId: recipe.id,
      startedAtMs: nowMs,
      entrySide: planned.entrySide,
      path: planned.path,
    };
    this.save();
    return null;
  }

  /**
   * Advance a persisted arrival: path to site → Night hold / Day construct.
   * Returns { toast, startedConstruct } for TownScene to flash / reload.
   */
  tickLureArrival(nowMs: number = Date.now()): {
    toast: string | null;
    startedConstruct: boolean;
    holdingNight: boolean;
  } {
    const arrival = this.data.lure.arrival;
    if (!arrival) {
      return { toast: null, startedConstruct: false, holdingNight: false };
    }
    const recipe = lureById(arrival.recipeId);
    const site = this.data.placements.find((p) => p.id === arrival.placementId);
    if (!recipe || !site || (site.phase ?? "complete") !== "site") {
      this.data.lure.arrival = null;
      this.save();
      return { toast: null, startedConstruct: false, holdingNight: false };
    }

    // Day/Evening after Night hold at site: start construct (park + sleep → build)
    if (arrival.holdForDay && getTownPeriod(nowMs) !== "night") {
      arrival.holdForDay = undefined;
      arrival.reachedSite = true;
      arrival.startedAtMs = nowMs - ARRIVAL_TOTAL_MS;
      this.save();
      // Fall through to done → construct
    }

    const beat = arrivalVisualBeat(arrival, nowMs);
    if (beat === "enter" || beat === "park_site") {
      if (beat === "park_site" && !arrival.reachedSite) {
        arrival.reachedSite = true;
        this.save();
      }
      return { toast: null, startedConstruct: false, holdingNight: false };
    }
    if (beat === "hold_night") {
      if (!arrival.holdForDay) {
        arrival.holdForDay = true;
        arrival.reachedSite = true;
        this.save();
      }
      return {
        toast: null,
        startedConstruct: false,
        holdingNight: true,
      };
    }
    if (beat !== "done") {
      return { toast: null, startedConstruct: false, holdingNight: false };
    }

    // At site in Day/Evening — park on lot + start scaffold
    const parkTile = arrival.path[arrival.path.length - 1]!;
    this.data.lure.arrival = null;
    this.upsertCaravanPark({
      placementId: site.id,
      recipeId: recipe.id,
      mode: "on_site",
      parkGx: parkTile.gx,
      parkGy: parkTile.gy,
    });
    const err = this.beginLureConstruction(recipe, nowMs);
    if (err) {
      this.save();
      return { toast: err, startedConstruct: false, holdingNight: false };
    }
    return {
      toast: recipe.raisingToast,
      startedConstruct: true,
      holdingNight: false,
    };
  }

  upsertCaravanPark(park: CaravanParkSave): void {
    const parks = this.data.lure.caravanParks ?? [];
    const i = parks.findIndex((p) => p.placementId === park.placementId);
    if (i >= 0) parks[i] = park;
    else parks.push(park);
    this.data.lure.caravanParks = parks;
  }

  caravanParks(): CaravanParkSave[] {
    return this.data.lure.caravanParks ?? [];
  }

  /** After OPEN: roll wagon from on-site park to behind the building. */
  beginCaravanBehindPark(placementId: number, nowMs: number = Date.now()): void {
    const parks = this.data.lure.caravanParks ?? [];
    const park = parks.find((p) => p.placementId === placementId);
    const site = this.data.placements.find((p) => p.id === placementId);
    if (!park || !site || park.mode === "behind") return;
    const { w, h } = this.footprintFor(site.buildingId, site.rotation);
    const siteP: TownPathingPlacement = {
      id: site.id,
      buildingId: site.buildingId,
      gx: site.gx,
      gy: site.gy,
      rotation: site.rotation,
      phase: site.phase,
      w,
      h,
    };
    const behind = planBehindPark(
      siteP,
      this.pathingPlacements(),
      this.data.roads,
    );
    if (!behind) {
      // No free off-road tile: the wagon doesn't park and isn't drawn
      park.mode = "hidden";
      this.save();
      return;
    }
    park.mode = "moving_behind";
    park.behindGx = behind.gx;
    park.behindGy = behind.gy;
    park.moveStartedAtMs = nowMs;
    this.save();
  }

  /**
   * Finished house: the caravan is taken apart for boards (wood to the stash)
   * and the horse is tied off-road beside the house. Without a free spot the
   * horse stays out of sight. A Livery Stable will take the horse later.
   */
  private dismantleCaravan(site: PlacedBuilding): void {
    const parks = this.data.lure.caravanParks ?? [];
    if (!parks.some((p) => p.placementId === site.id)) return;
    this.data.lure.caravanParks = parks.filter((p) => p.placementId !== site.id);
    this.gainMaterials({ wood: 3 });
    const { w, h } = this.footprintFor(site.buildingId, site.rotation);
    this.pendingDismantle = {
      gx: site.gx,
      gy: site.gy,
      w,
      h,
      toast:
        "The caravan came apart for boards: +3 wood. The horse is tied up beside the house.",
    };
    const tie = planBehindPark(
      {
        id: site.id,
        buildingId: site.buildingId,
        gx: site.gx,
        gy: site.gy,
        rotation: site.rotation,
        phase: site.phase,
        w,
        h,
      },
      this.pathingPlacements(),
      this.data.roads,
    );
    this.data.lure.horseTie = tie ? { gx: tie.gx, gy: tie.gy } : null;
    this.save();
  }

  /** One-shot flair for the Town scene: a caravan came apart this tick. */
  private pendingDismantle: {
    gx: number;
    gy: number;
    w: number;
    h: number;
    toast: string;
  } | null = null;

  takeDismantleFlair(): {
    gx: number;
    gy: number;
    w: number;
    h: number;
    toast: string;
  } | null {
    const flair = this.pendingDismantle;
    this.pendingDismantle = null;
    return flair;
  }

  /**
   * Where the horse stands: at the Livery Stable's rear once it is built,
   * otherwise the tie beside the finished house (null = no horse out).
   */
  horseSpot(): { gx: number; gy: number } | null {
    const stable = this.data.placements.find(
      (p) => p.buildingId === "livery_stable" && (p.phase ?? "complete") === "complete",
    );
    if (stable) {
      const { w, h } = this.footprintFor(stable.buildingId, stable.rotation);
      const rear = planBehindPark(
        {
          id: stable.id,
          buildingId: stable.buildingId,
          gx: stable.gx,
          gy: stable.gy,
          rotation: stable.rotation,
          phase: stable.phase,
          w,
          h,
        },
        this.pathingPlacements(),
        this.data.roads,
      );
      if (rear) return { gx: rear.gx, gy: rear.gy };
    }
    return this.data.lure.horseTie ?? null;
  }

  /** Advance behind-park tweens to idle `behind`. */
  tickCaravanParks(nowMs: number = Date.now()): boolean {
    let changed = false;
    for (const park of this.data.lure.caravanParks ?? []) {
      if (park.mode !== "moving_behind" || park.moveStartedAtMs == null) continue;
      if (nowMs - park.moveStartedAtMs >= BEHIND_MOVE_MS) {
        park.mode = "behind";
        if (park.behindGx != null) park.parkGx = park.behindGx;
        if (park.behindGy != null) park.parkGy = park.behindGy;
        changed = true;
      }
    }
    if (changed) this.save();
    return changed;
  }

  /** Start resident construction when a lure recipe is ready (after arrival). */
  beginLureConstruction(recipe: LureRecipe, nowMs: number = Date.now()): string | null {
    if (getTownPeriod(nowMs) === "night") {
      return "Everyone sleeps at night. Building resumes in the morning.";
    }
    const site = this.data.placements.find((p) => p.buildingId === recipe.builds);
    if (!site) return `Place a ${BUILDINGS[recipe.builds].name} site first.`;
    if ((site.phase ?? "complete") !== "site") {
      return `${BUILDINGS[recipe.builds].name} is already being built or finished.`;
    }
    if (this.data.lure.jobs.some((j) => j.placementId === site.id)) {
      return "Already under construction.";
    }
    // Arrival must finish first (DEBUG force-finish may skip via clearArrival)
    if (
      this.data.lure.arrival &&
      this.data.lure.arrival.placementId === site.id
    ) {
      return "The wagon is still on its way.";
    }
    for (const id of recipe.requiresBuildings) {
      if (!this.completedBuildings().includes(id)) {
        return `You need a ${BUILDINGS[id].name} first.`;
      }
    }
    const tax = recipe.requiresStashMats;
    if (!canAfford(this.buildMats(), tax)) {
      const missing = formatMissingMaterials(this.buildMats(), tax);
      return missing
        ? `You still need ${missing} (pack or stash) so the builder can finish.`
        : "You don't have enough materials to finish the building.";
    }
    this.payBuildCost(tax);
    site.phase = "constructing";
    site.constructStage = 0;
    const finishAtMs = computeConstructionFinishAt(nowMs);
    this.data.lure.jobs.push({
      placementId: site.id,
      recipeId: recipe.id,
      kind: "lure",
      startedAtMs: nowMs,
      finishAtMs,
      lastToastedStage: 0,
    });
    this.save();
    return null;
  }

  /**
   * A2: start Tier-2 improve on a finished ops building (Mae hands over mats).
   * Landmark stays complete — Tier 1 benefits stay on during the watch beat.
   */
  beginUpgradeConstruction(
    recipe: UpgradeRecipe,
    nowMs: number = Date.now(),
  ): string | null {
    if (getTownPeriod(nowMs) === "night") {
      return "Everyone sleeps at night. Upgrades resume in the morning.";
    }
    const site = this.data.placements.find(
      (p) => p.buildingId === recipe.buildingId,
    );
    const bName = BUILDINGS[recipe.buildingId].name;
    if (!this.isUpgradeRecipeUnlocked(recipe.id)) {
      return "You need a blueprint scrap from deeper in the Cave before this upgrade.";
    }
    if (!site || (site.phase ?? "complete") !== "complete") {
      return `Finish the ${bName} before upgrading it.`;
    }
    if (this.buildingTierOf(site) >= recipe.toTier) {
      return `${bName} is already upgraded.`;
    }
    if (this.hasActiveUpgradeJob()) {
      return "Another building is already being upgraded.";
    }
    if (this.data.lure.jobs.some((j) => j.placementId === site.id)) {
      return "Already under construction.";
    }
    if (
      recipe.requiresSpecialistId &&
      !this.isSpecialistSettled(recipe.requiresSpecialistId)
    ) {
      return `The ${recipe.specialistName} needs to have moved in first.`;
    }
    if (recipe.buildingId === "stash") {
      const fit = this.barnFitError(site);
      if (fit) return fit;
    }
    const tax = recipe.requiresStashMats;
    if (!canAfford(this.buildMats(), tax)) {
      const missing = formatMissingMaterials(this.buildMats(), tax);
      return missing
        ? `You still need ${missing} (pack or stash) to start the upgrade.`
        : "You don't have enough materials for the upgrade.";
    }
    this.payBuildCost(tax);
    site.constructStage = 0;
    const finishAtMs = computeConstructionFinishAt(nowMs);
    this.data.lure.jobs.push({
      placementId: site.id,
      recipeId: recipe.id,
      kind: "upgrade",
      startedAtMs: nowMs,
      finishAtMs,
      lastToastedStage: 0,
    });
    this.save();
    return null;
  }

  /**
   * Shift job windows forward while Night so progress freezes.
   * Wall-clock Night must not count as construction time.
   * Throttles localStorage writes — stamp in memory every tick; save ≤1/15s.
   */
  private freezeLureJobsForNight(nowMs: number): void {
    const last = this.data.lure.nightFrozenAtMs;
    let dirty = false;
    if (last != null && nowMs > last && this.data.lure.jobs.length > 0) {
      const dt = nowMs - last;
      for (const job of this.data.lure.jobs) {
        job.startedAtMs += dt;
        job.finishAtMs += dt;
      }
      dirty = true;
    }
    if (this.data.lure.nightFrozenAtMs !== nowMs) {
      this.data.lure.nightFrozenAtMs = nowMs;
      dirty = true;
    }
    if (!dirty) return;
    // Persist at most every 15s while Night holds open jobs
    const lastSave = this.nightFreezeSavedAtMs ?? 0;
    if (nowMs - lastSave >= 15_000 || lastSave === 0) {
      this.nightFreezeSavedAtMs = nowMs;
      this.save();
    }
  }

  /** Wall-clock of last Night-freeze persist (memory only — not in save). */
  private nightFreezeSavedAtMs = 0;

  /**
   * Tick all jobs against the day clock.
   * Returns toasts for stage advances / completions (caller flashes).
   * Night: nobody constructs — freeze job windows so wall-clock Night
   * does not eat build time (campfire sleep picture).
   * Pass `ignoreNightFreeze` for sleep settle so wake-into-Night still finishes
   * jobs whose windows already elapsed during the skip.
   */
  tickLureConstruction(
    nowMs: number = Date.now(),
    opts?: { ignoreNightFreeze?: boolean },
  ): string[] {
    if (!opts?.ignoreNightFreeze && getTownPeriod(nowMs) === "night") {
      this.freezeLureJobsForNight(nowMs);
      return [];
    }
    if (this.data.lure.nightFrozenAtMs != null) {
      delete this.data.lure.nightFrozenAtMs;
      this.nightFreezeSavedAtMs = 0;
      this.save();
    }

    const toasts: string[] = [];
    const remaining: LureConstructionJob[] = [];

    for (const job of this.data.lure.jobs) {
      const site = this.data.placements.find((p) => p.id === job.placementId);
      if (!site) continue;

      const isUpgrade =
        job.kind === "upgrade" || isUpgradeRecipeId(job.recipeId);

      if (isUpgrade) {
        const upgrade = upgradeById(job.recipeId);
        if (!upgrade || (site.phase ?? "complete") !== "complete") {
          continue;
        }
        if (constructionComplete(job.finishAtMs, nowMs)) {
          this.finishUpgradeJob(site, upgrade);
          toasts.push(upgrade.settledToast);
          continue;
        }
        const stage = stageFromProgress(job.startedAtMs, job.finishAtMs, nowMs);
        if (stage !== site.constructStage) {
          site.constructStage = stage;
        }
        if (stage > job.lastToastedStage) {
          job.lastToastedStage = stage;
          if (stage === 1) toasts.push(upgrade.stageWallsToast);
          else if (stage === 2) toasts.push(upgrade.stageRoofToast);
        }
        remaining.push(job);
        continue;
      }

      const recipe = lureById(job.recipeId);
      if (!recipe || (site.phase ?? "complete") !== "constructing") {
        continue;
      }

      if (constructionComplete(job.finishAtMs, nowMs)) {
        this.finishLureJob(site, recipe);
        toasts.push(recipe.settledToast);
        continue;
      }

      const stage = stageFromProgress(job.startedAtMs, job.finishAtMs, nowMs);
      if (stage !== site.constructStage) {
        site.constructStage = stage;
      }
      if (stage > job.lastToastedStage) {
        job.lastToastedStage = stage;
        if (stage === 1) {
          toasts.push(`${recipe.specialistName} is building the walls…`);
        } else if (stage === 2) {
          toasts.push(`${recipe.specialistName} is putting on the roof…`);
        }
      }
      remaining.push(job);
    }

    this.data.lure.jobs = remaining;
    if (toasts.length > 0) {
      this.recomputeProsperity({ persist: false });
      this.save();
    }
    return toasts;
  }

  private finishLureJob(site: PlacedBuilding, recipe: LureRecipe): void {
    site.phase = "complete";
    delete site.constructStage;
    if (recipe.id === SCHOOL_BUILD.id) {
      // Plain building job: no specialist moves in and no caravan comes apart
      this.recomputeProsperity({ persist: false });
      return;
    }
    this.markSpecialistSettled(recipe.id);
    if (recipe.id === RUST_LURE.id) {
      // Allow the one-shot settle toast on next Town flash path
      this.data.npcs.sawRustToast = false;
    }
    if (recipe.id === CAL_LURE.id) {
      this.data.npcs.sawCalToast = false;
    }
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    // The caravan comes apart for boards; the horse ties up beside the house
    this.dismantleCaravan(site);
    this.recomputeProsperity({ persist: false });
  }

  private finishUpgradeJob(site: PlacedBuilding, recipe: UpgradeRecipe): void {
    delete site.constructStage;
    site.tier = recipe.toTier;
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
  }

  /** Finish whichever job is active (lure or upgrade). */
  private finishActiveJob(
    site: PlacedBuilding,
    job: LureConstructionJob,
  ): string {
    if (job.kind === "upgrade" || isUpgradeRecipeId(job.recipeId)) {
      const upgrade = upgradeById(job.recipeId);
      if (!upgrade) return "That upgrade is no longer available.";
      this.finishUpgradeJob(site, upgrade);
      return upgrade.settledToast;
    }
    const recipe = lureById(job.recipeId);
    if (!recipe) return "That construction job is no longer available.";
    this.finishLureJob(site, recipe);
    return recipe.settledToast;
  }

  /** DEBUG: skip one visual stage (or finish if already at roof). */
  debugSkipConstructStage(): string {
    const job = this.data.lure.jobs[0];
    if (!job) return "Nothing is being built right now.";
    const site = this.data.placements.find((p) => p.id === job.placementId);
    if (!site) return "That construction job is no longer available.";

    const isUpgrade =
      job.kind === "upgrade" || isUpgradeRecipeId(job.recipeId);
    const upgrade = isUpgrade ? upgradeById(job.recipeId) : null;
    const lure = !isUpgrade ? lureById(job.recipeId) : null;
    if (isUpgrade && !upgrade) return "That upgrade is no longer available.";
    if (!isUpgrade && !lure) return "That construction job is no longer available.";

    const stage = site.constructStage ?? 0;
    if (stage >= 2) {
      const toast = this.finishActiveJob(site, job);
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== site.id,
      );
      this.save();
      return toast;
    }

    const next = (stage + 1) as ConstructStage;
    site.constructStage = next;
    job.lastToastedStage = next;
    // Pull finish window forward so stage math stays coherent
    const span = Math.max(1, job.finishAtMs - job.startedAtMs);
    const now = Date.now();
    job.startedAtMs = now - (next / 3) * span;
    job.finishAtMs = job.startedAtMs + span;
    this.save();
    if (upgrade) {
      return next === 1 ? upgrade.stageWallsToast : upgrade.stageRoofToast;
    }
    return next === 1
      ? `${lure!.specialistName} is building the walls…`
      : `${lure!.specialistName} is putting on the roof…`;
  }

  /** DEBUG: instantly finish the first active job (or force-ready site). */
  debugForceFinishConstruction(): string {
    const job = this.data.lure.jobs[0];
    if (job) {
      const site = this.data.placements.find((p) => p.id === job.placementId);
      if (site) {
        const toast = this.finishActiveJob(site, job);
        this.data.lure.jobs = this.data.lure.jobs.filter(
          (j) => j.placementId !== site.id,
        );
        this.save();
        return toast;
      }
    }
    // Mid-arrival — skip the caravan beat and start construct
    if (this.data.lure.arrival) {
      this.data.lure.arrival = null;
      this.save();
    }
    // No job — try Saloon / Workshop / Trading Post site
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon && (saloon.phase ?? "complete") === "site") {
      const err = this.beginLureConstruction(BARKEEPER_LURE);
      if (!err) {
        return this.debugForceFinishConstruction();
      }
    }
    const workshop = this.data.placements.find(
      (p) => p.buildingId === "workshop",
    );
    if (workshop && (workshop.phase ?? "complete") === "site") {
      const err = this.beginLureConstruction(SMITH_LURE);
      if (!err) {
        return this.debugForceFinishConstruction();
      }
    }
    const tradingPost = this.data.placements.find(
      (p) => p.buildingId === "trading_post",
    );
    if (tradingPost && (tradingPost.phase ?? "complete") === "site") {
      const err = this.beginLureConstruction(TRADER_LURE);
      if (!err) {
        return this.debugForceFinishConstruction();
      }
    }
    return "Nothing to force-finish — plant a site first.";
  }

  /**
   * DEBUG: campfire + pad + stash + well + saloon site + mats (does not auto-finish).
   */
  debugForceLureReady(): string {
    // Saloon before pad so policy B unlock is satisfied if canPlace runs.
    const spots: Array<{ buildingId: BuildingId; gx: number; gy: number }> = [
      { buildingId: "campfire", gx: 5, gy: 5 },
      { buildingId: "stash", gx: 2, gy: 2 },
      { buildingId: "well", gx: 4, gy: 2 },
      { buildingId: "saloon", gx: 6, gy: 2 },
      { buildingId: "caravan_pad", gx: 3, gy: 6 },
    ];
    for (const spot of spots) {
      if (this.ownedBuildings().includes(spot.buildingId)) continue;
      const candidates = [
        { gx: spot.gx, gy: spot.gy },
        { gx: spot.gx + 1, gy: spot.gy },
        { gx: spot.gx, gy: spot.gy + 1 },
        { gx: 2, gy: 4 },
        { gx: 5, gy: 4 },
        { gx: 7, gy: 5 },
        { gx: 8, gy: 6 },
      ];
      const open = candidates.find((c) => {
        // DEBUG seed bypasses campfire-first / pad-unlock gates
        if (
          spot.buildingId === "campfire" ||
          spot.buildingId === "caravan_pad"
        ) {
          const { w, h } = this.footprintFor(spot.buildingId, 0);
          for (let dy = 0; dy < h; dy++) {
            for (let dx = 0; dx < w; dx++) {
              const tx = c.gx + dx;
              const ty = c.gy + dy;
              if (
                !inBounds(tx, ty) ||
                isBorder(tx, ty) ||
                isReservedTownProp(tx, ty) ||
                this.buildingAt(tx, ty)
              ) {
                return false;
              }
            }
          }
          return true;
        }
        return this.canPlace(spot.buildingId, c.gx, c.gy) === null;
      });
      if (!open) continue;
      const placed: PlacedBuilding = {
        id: this.data.nextPlacementId++,
        buildingId: spot.buildingId,
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
      };
      if (isLureSiteBuilding(spot.buildingId)) {
        placed.phase = "site";
      } else {
        placed.phase = "complete";
      }
      this.data.placements.push(placed);
    }
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon && (saloon.phase ?? "complete") === "complete") {
      saloon.phase = "site";
      delete saloon.constructStage;
      this.data.lure.settledSpecialists =
        this.data.lure.settledSpecialists.filter(
          (id) => id !== BARKEEPER_LURE.id,
        );
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== saloon.id,
      );
      if (this.data.lure.arrival?.placementId === saloon.id) {
        this.data.lure.arrival = null;
      }
    }
    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Lure ready: Campfire + Pad + Stash + Well + Saloon site + mats.";
  }

  /** DEBUG: wipe lure progress and remove ops sites/buildings. */
  debugResetLure(): string {
    this.data.placements = this.data.placements.filter(
      (p) => !isLureSiteBuilding(p.buildingId),
    );
    this.data.lure = defaultLure();
    this.data.npcs = defaultNpcs();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Lure reset — ops buildings cleared.";
  }

  /**
   * DEBUG (A2): finish all four ops landmarks at Tier 1 + settle specialists + mats.
   * Does not start upgrades — Mae "Hand over the mats" / force-finish still needed.
   */
  debugForceOpsTier1Ready(): string {
    // Civic foundations
    const civic: Array<{ buildingId: BuildingId; gx: number; gy: number }> = [
      { buildingId: "campfire", gx: 5, gy: 5 },
      { buildingId: "stash", gx: 2, gy: 2 },
      { buildingId: "well", gx: 4, gy: 2 },
    ];
    for (const spot of civic) {
      if (this.ownedBuildings().includes(spot.buildingId)) continue;
      const candidates = [
        { gx: spot.gx, gy: spot.gy },
        { gx: spot.gx + 1, gy: spot.gy },
        { gx: 2, gy: 4 },
        { gx: 5, gy: 4 },
        { gx: 7, gy: 5 },
      ];
      const open = candidates.find((c) => {
        if (spot.buildingId === "campfire") {
          return (
            inBounds(c.gx, c.gy) &&
            !isBorder(c.gx, c.gy) &&
            !isReservedTownProp(c.gx, c.gy) &&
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
        phase: "complete",
      });
    }

    const ops: Array<{
      buildingId: BuildingId;
      gx: number;
      gy: number;
      specialistId: string | null;
    }> = [
      { buildingId: "saloon", gx: 6, gy: 2, specialistId: BARKEEPER_LURE.id },
      { buildingId: "workshop", gx: 2, gy: 6, specialistId: SMITH_LURE.id },
      {
        buildingId: "trading_post",
        gx: 6,
        gy: 6,
        specialistId: TRADER_LURE.id,
      },
      { buildingId: "watchtower", gx: 8, gy: 2, specialistId: null },
    ];
    for (const spot of ops) {
      let placed = this.data.placements.find(
        (p) => p.buildingId === spot.buildingId,
      );
      if (!placed) {
        const candidates = [
          { gx: spot.gx, gy: spot.gy },
          { gx: spot.gx + 1, gy: spot.gy },
          { gx: spot.gx, gy: spot.gy + 1 },
          { gx: 3, gy: 6 },
          { gx: 7, gy: 4 },
          { gx: 8, gy: 4 },
          { gx: 4, gy: 7 },
        ];
        const open = candidates.find(
          (c) => this.canPlace(spot.buildingId, c.gx, c.gy) === null,
        );
        if (!open) continue;
        placed = {
          id: this.data.nextPlacementId++,
          buildingId: spot.buildingId,
          gx: open.gx,
          gy: open.gy,
          rotation: 0,
          phase: "complete",
          tier: 1,
        };
        this.data.placements.push(placed);
      }
      placed.phase = "complete";
      placed.tier = 1;
      delete placed.constructStage;
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== placed!.id,
      );
      if (spot.specialistId) this.markSpecialistSettled(spot.specialistId);
    }

    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Ops Tier 1 ready — talk Mae › Improve what's standing?";
  }

  /** DEBUG: begin the first ready Tier-2 upgrade (or finish if already upgrading). */
  debugForceUpgradeStart(): string {
    if (this.hasActiveUpgradeJob()) {
      return this.debugForceFinishConstruction();
    }
    for (const recipe of this.unlockedUpgrades()) {
      const site = this.data.placements.find(
        (p) => p.buildingId === recipe.buildingId,
      );
      if (!site || (site.phase ?? "complete") !== "complete") continue;
      if (this.buildingTierOf(site) >= 2) continue;
      if (
        recipe.requiresSpecialistId &&
        !this.isSpecialistSettled(recipe.requiresSpecialistId)
      ) {
        continue;
      }
      this.seedAllMaterials(100);
      const err = this.beginUpgradeConstruction(recipe);
      if (!err) return recipe.raisingToast;
      return err;
    }
    return "No Tier-2 upgrade ready — run Ops T1 ready first (and Floor 7 scrap for tower).";
  }

  /**
   * DEBUG: campfire + stash + workshop site + mats (does not auto-finish).
   * Second ops lure Try Live path — no Well/Saloon required.
   */
  debugForceWorkshopReady(): string {
    const spots: Array<{ buildingId: BuildingId; gx: number; gy: number }> = [
      { buildingId: "campfire", gx: 5, gy: 5 },
      { buildingId: "stash", gx: 2, gy: 2 },
      { buildingId: "workshop", gx: 6, gy: 3 },
    ];
    for (const spot of spots) {
      if (this.ownedBuildings().includes(spot.buildingId)) continue;
      const candidates = [
        { gx: spot.gx, gy: spot.gy },
        { gx: spot.gx + 1, gy: spot.gy },
        { gx: spot.gx, gy: spot.gy + 1 },
        { gx: 2, gy: 4 },
        { gx: 5, gy: 4 },
        { gx: 7, gy: 5 },
        { gx: 3, gy: 6 },
      ];
      const open = candidates.find((c) => {
        if (spot.buildingId === "campfire") {
          return (
            inBounds(c.gx, c.gy) &&
            !isBorder(c.gx, c.gy) &&
            !isReservedTownProp(c.gx, c.gy) &&
            !this.buildingAt(c.gx, c.gy)
          );
        }
        return this.canPlace(spot.buildingId, c.gx, c.gy) === null;
      });
      if (!open) continue;
      const placed: PlacedBuilding = {
        id: this.data.nextPlacementId++,
        buildingId: spot.buildingId,
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
      };
      if (isLureSiteBuilding(spot.buildingId)) {
        placed.phase = "site";
      } else {
        placed.phase = "complete";
      }
      this.data.placements.push(placed);
    }
    const workshop = this.data.placements.find(
      (p) => p.buildingId === "workshop",
    );
    if (workshop && (workshop.phase ?? "complete") === "complete") {
      workshop.phase = "site";
      delete workshop.constructStage;
      this.data.lure.settledSpecialists =
        this.data.lure.settledSpecialists.filter((id) => id !== SMITH_LURE.id);
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== workshop.id,
      );
    }
    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Workshop ready: Campfire + Stash + Workshop site + mats.";
  }

  /**
   * DEBUG: campfire + stash + trading post site + mats (does not auto-finish).
   * Third ops lure Try Live path — relic in the seeded pack for stash tax.
   */
  debugForceTradingPostReady(): string {
    const spots: Array<{ buildingId: BuildingId; gx: number; gy: number }> = [
      { buildingId: "campfire", gx: 5, gy: 5 },
      { buildingId: "stash", gx: 2, gy: 2 },
      { buildingId: "trading_post", gx: 6, gy: 3 },
    ];
    for (const spot of spots) {
      if (this.ownedBuildings().includes(spot.buildingId)) continue;
      const candidates = [
        { gx: spot.gx, gy: spot.gy },
        { gx: spot.gx + 1, gy: spot.gy },
        { gx: spot.gx, gy: spot.gy + 1 },
        { gx: 2, gy: 4 },
        { gx: 5, gy: 4 },
        { gx: 7, gy: 5 },
        { gx: 3, gy: 6 },
        { gx: 6, gy: 7 },
      ];
      const open = candidates.find((c) => {
        if (spot.buildingId === "campfire") {
          return (
            inBounds(c.gx, c.gy) &&
            !isBorder(c.gx, c.gy) &&
            !isReservedTownProp(c.gx, c.gy) &&
            !this.buildingAt(c.gx, c.gy)
          );
        }
        return this.canPlace(spot.buildingId, c.gx, c.gy) === null;
      });
      if (!open) continue;
      const placed: PlacedBuilding = {
        id: this.data.nextPlacementId++,
        buildingId: spot.buildingId,
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
      };
      if (isLureSiteBuilding(spot.buildingId)) {
        placed.phase = "site";
      } else {
        placed.phase = "complete";
      }
      this.data.placements.push(placed);
    }
    const tradingPost = this.data.placements.find(
      (p) => p.buildingId === "trading_post",
    );
    if (tradingPost && (tradingPost.phase ?? "complete") === "complete") {
      tradingPost.phase = "site";
      delete tradingPost.constructStage;
      this.data.lure.settledSpecialists =
        this.data.lure.settledSpecialists.filter((id) => id !== TRADER_LURE.id);
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== tradingPost.id,
      );
    }
    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Trading Post ready: Campfire + Stash + Trading Post site + mats.";
  }

  /**
   * DEBUG: plant a finished Watchtower (dungeonHint) for WES-39 scout-ping Try Live.
   * Also unlocks tower_plans scrap so Scout lure / catalog stay consistent.
   */
  debugForceWatchtowerComplete(): string {
    this.unlockBlueprintScrap("tower_plans");
    const spots: Array<{ buildingId: BuildingId; gx: number; gy: number }> = [
      { buildingId: "campfire", gx: 5, gy: 5 },
      { buildingId: "stash", gx: 2, gy: 2 },
      { buildingId: "watchtower", gx: 8, gy: 2 },
    ];
    for (const spot of spots) {
      if (this.ownedBuildings().includes(spot.buildingId)) continue;
      const candidates = [
        { gx: spot.gx, gy: spot.gy },
        { gx: spot.gx + 1, gy: spot.gy },
        { gx: spot.gx, gy: spot.gy + 1 },
        { gx: 2, gy: 4 },
        { gx: 5, gy: 4 },
        { gx: 7, gy: 5 },
        { gx: 3, gy: 6 },
        { gx: 8, gy: 4 },
      ];
      const open = candidates.find((c) => {
        if (spot.buildingId === "campfire") {
          return (
            inBounds(c.gx, c.gy) &&
            !isBorder(c.gx, c.gy) &&
            !isReservedTownProp(c.gx, c.gy) &&
            !this.buildingAt(c.gx, c.gy)
          );
        }
        return this.canPlace(spot.buildingId, c.gx, c.gy) === null;
      });
      if (!open) continue;
      const placed: PlacedBuilding = {
        id: this.data.nextPlacementId++,
        buildingId: spot.buildingId,
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
        phase: "complete",
      };
      this.data.placements.push(placed);
    }
    const tower = this.data.placements.find(
      (p) => p.buildingId === "watchtower",
    );
    if (tower) {
      tower.phase = "complete";
      delete tower.constructStage;
    }
    // Scout routine (WES-89): outdoor watch at the tower all periods
    this.markSpecialistSettled(SCOUT_LURE.id);
    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Watchtower finished. The scout can now point you to the Cave exit.";
  }

  /**
   * DEBUG: finish Saloon + plant/finish Rust cabin so the Regular spawns.
   * Leaves Campfire/Stash/Well if missing.
   */
  debugForceRustSettle(): string {
    // Ensure civic + Saloon complete first
    const forceReady = this.debugForceLureReady();
    void forceReady;
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (saloon && (saloon.phase ?? "complete") !== "complete") {
      const err = this.beginLureConstruction(BARKEEPER_LURE);
      if (!err) {
        this.finishLureJob(saloon, BARKEEPER_LURE);
        this.data.lure.jobs = this.data.lure.jobs.filter(
          (j) => j.placementId !== saloon.id,
        );
      } else {
        // Mats / gates already seeded by force ready — finish if still site
        saloon.phase = "complete";
        delete saloon.constructStage;
        this.markSpecialistSettled(BARKEEPER_LURE.id);
      }
    }

    let cabin = this.data.placements.find((p) => p.buildingId === "rusts_cabin");
    if (!cabin) {
      const candidates = [
        { gx: 3, gy: 5 },
        { gx: 7, gy: 4 },
        { gx: 2, gy: 6 },
        { gx: 8, gy: 3 },
        { gx: 4, gy: 6 },
      ];
      const open = candidates.find(
        (c) => this.canPlace("rusts_cabin", c.gx, c.gy) === null,
      );
      if (!open) return "No free space for Rust's cabin.";
      cabin = {
        id: this.data.nextPlacementId++,
        buildingId: "rusts_cabin",
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
        phase: "site",
      };
      this.data.placements.push(cabin);
    }

    if ((cabin.phase ?? "complete") !== "complete") {
      cabin.phase = "complete";
      delete cabin.constructStage;
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== cabin!.id,
      );
      this.markSpecialistSettled(RUST_LURE.id);
      this.data.npcs.sawRustToast = false;
    }

    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return RUST_LURE.settledToast;
  }

  /** DEBUG: remove Rust cabin + unsettled Regular (keep Saloon). */
  debugClearRust(): string {
    this.data.placements = this.data.placements.filter(
      (p) => p.buildingId !== "rusts_cabin",
    );
    this.data.lure.settledSpecialists =
      this.data.lure.settledSpecialists.filter((id) => id !== RUST_LURE.id);
    this.data.lure.jobs = this.data.lure.jobs.filter(
      (j) => j.recipeId !== RUST_LURE.id,
    );
    this.data.npcs = defaultNpcs();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Rust removed. Only passing customers visit the Saloon.";
  }

  /**
   * DEBUG / ?cal=1: finish Saloon + Rust cabin, then plant/finish Cal cabin
   * so the second Regular spawns (WES-100).
   */
  debugForceCalSettle(): string {
    const rustMsg = this.debugForceRustSettle();
    void rustMsg;

    let cabin = this.data.placements.find((p) => p.buildingId === "cals_cabin");
    if (!cabin) {
      const candidates = [
        { gx: 2, gy: 4 },
        { gx: 8, gy: 5 },
        { gx: 1, gy: 5 },
        { gx: 9, gy: 4 },
        { gx: 3, gy: 7 },
        { gx: 7, gy: 3 },
      ];
      const open = candidates.find(
        (c) => this.canPlace("cals_cabin", c.gx, c.gy) === null,
      );
      if (!open) return "No free space for Cal's cabin.";
      cabin = {
        id: this.data.nextPlacementId++,
        buildingId: "cals_cabin",
        gx: open.gx,
        gy: open.gy,
        rotation: 0,
        phase: "site",
      };
      this.data.placements.push(cabin);
    }

    if ((cabin.phase ?? "complete") !== "complete") {
      cabin.phase = "complete";
      delete cabin.constructStage;
      this.data.lure.jobs = this.data.lure.jobs.filter(
        (j) => j.placementId !== cabin!.id,
      );
      this.markSpecialistSettled(CAL_LURE.id);
      this.data.npcs.sawCalToast = false;
    }

    this.seedAllMaterials(100);
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return CAL_LURE.settledToast;
  }

  /** DEBUG: remove Cal cabin + unsettle (keep Rust / Saloon). */
  debugClearCal(): string {
    this.data.placements = this.data.placements.filter(
      (p) => p.buildingId !== "cals_cabin",
    );
    this.data.lure.settledSpecialists =
      this.data.lure.settledSpecialists.filter((id) => id !== CAL_LURE.id);
    this.data.lure.jobs = this.data.lure.jobs.filter(
      (j) => j.recipeId !== CAL_LURE.id,
    );
    this.data.npcs.metCal = false;
    this.data.npcs.sawCalToast = false;
    delete this.data.residentWants.cal;
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();
    return "Cal removed.";
  }

  /**
   * Try Live (?cal=1): Saloon + Rust + Cal settled; spawn near Cal cabin.
   * Pair with Day for porch, or Evening/Night for cabin bed sleep (WES-144).
   */
  seedCalPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceCalSettle();
    const cabin = this.data.placements.find((p) => p.buildingId === "cals_cabin");
    if (cabin) {
      const { w, h } = this.footprintFor(cabin.buildingId, cabin.rotation);
      const spawn = preferredDoorSpawnTile(
        cabin.gx,
        cabin.gy,
        w,
        h,
        cabin.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?bedsleep=1): Mae hut + Rust + Cal cabins settled.
   * Spawn by Rust cabin door — enter for Eve/Night bed sleeper read (WES-144).
   * Pair with ?period=evening|night (Boot defaults Evening when unset).
   */
  seedBedSleepPlaytest(): { spawnX: number; spawnY: number } {
    // Mae hut + Saloon + civic enterables
    this.seedEnterableBuildings();
    // Rust + Cal cabins finished (also ensures Saloon / barkeeper)
    this.debugForceCalSettle();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    const cabin =
      this.data.placements.find((p) => p.buildingId === "rusts_cabin") ??
      this.data.placements.find((p) => p.buildingId === "cals_cabin") ??
      this.data.placements.find((p) => p.buildingId === "maes_hut");
    if (cabin) {
      const { w, h } = this.footprintFor(cabin.buildingId, cabin.rotation);
      const spawn = preferredDoorSpawnTile(
        cabin.gx,
        cabin.gy,
        w,
        h,
        cabin.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?dayops=1): Saloon + Workshop + Trading Post settled.
   * Spawn by Saloon door — enter for Day indoor ops read (WES-144).
   * Boot pins Day when unset. Barkeeper / smith / trader work indoors until Evening.
   */
  seedDayOpsPlaytest(): { spawnX: number; spawnY: number } {
    this.seedEnterableBuildings();
    this.debugForceBarkeeperSettled();
    this.debugForceWorkshopReady();
    this.debugForceFinishConstruction();
    this.debugForceTradingPostReady();
    this.debugForceFinishConstruction();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    const workplace =
      this.data.placements.find((p) => p.buildingId === "saloon") ??
      this.data.placements.find((p) => p.buildingId === "workshop") ??
      this.data.placements.find((p) => p.buildingId === "trading_post");
    if (workplace) {
      const { w, h } = this.footprintFor(
        workplace.buildingId,
        workplace.rotation,
      );
      const spawn = preferredDoorSpawnTile(
        workplace.gx,
        workplace.gy,
        w,
        h,
        workplace.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?calwant=1): Cal settled + cabin, want idle, Day porch pin.
   * Well removed when already in range so player places near the cabin.
   */
  seedCalWantPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceCalSettle();
    this.data.residentWants.cal = {
      wantId: CAL_WANT_ID,
      status: "idle",
    };
    // Keep Well out of Cal radius so Ask → Accept → place is the beat
    if (isCalWellLayoutMet(this.data.placements)) {
      this.data.placements = this.data.placements.filter(
        (p) => p.buildingId !== "well",
      );
    }
    // Mats so Mae → Build → Well is reachable without a Forest trip
    this.seedAllMaterials(40);
    this.save();
    const cabin = this.data.placements.find((p) => p.buildingId === "cals_cabin");
    if (cabin) {
      const { w, h } = this.footprintFor(cabin.buildingId, cabin.rotation);
      const spawn = preferredDoorSpawnTile(
        cabin.gx,
        cabin.gy,
        w,
        h,
        cabin.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /** Active construction job for a placement, if any. */
  constructionJobFor(placementId: number): LureConstructionJob | null {
    return this.data.lure.jobs.find((j) => j.placementId === placementId) ?? null;
  }

  /** Recipes currently mid-build (for Town staging sprites). */
  activeConstructionRecipes(): LureRecipe[] {
    return this.data.lure.jobs
      .map((j) => lureById(j.recipeId))
      .filter((r): r is LureRecipe => !!r);
  }

  /** Settled recipe ids that should spawn outdoor residents. */
  settledResidentRecipes(): LureRecipe[] {
    return this.unlockedLures()
      .filter((r) => this.isSpecialistSettled(r.id))
      .filter((r) => !this.isSpecialistBusyOnJob(r.id))
      .filter((r) => {
        const p = this.data.placements.find((x) => x.buildingId === r.builds);
        return !!p && (p.phase ?? "complete") === "complete";
      });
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
    opts?: { recordUndo?: boolean },
  ): string | null {
    const placed = this.data.placements.find((p) => p.id === placementId);
    if (!placed) return "That building no longer exists.";
    const fromGx = placed.gx;
    const fromGy = placed.gy;
    const fromRot = placed.rotation;
    const rot = normalizeRotation(rotation ?? placed.rotation);
    const blocked = this.canPlace(placed.buildingId, gx, gy, {
      rotation: rot,
      ignorePlacementId: placementId,
    });
    if (blocked) return blocked;
    placed.gx = gx;
    placed.gy = gy;
    placed.rotation = rot;
    if (opts?.recordUndo !== false) {
      const isRotateOnly =
        fromGx === gx && fromGy === gy && fromRot !== rot;
      this.pushPlaceUndo({
        kind: isRotateOnly ? "rotate" : "move",
        editKind: "building",
        id: placementId,
        placeableId: placed.buildingId,
        fromGx,
        fromGy,
        fromRot,
        toGx: gx,
        toGy: gy,
        toRot: rot,
      });
    }
    this.save();
    return null;
  }

  /** Free relocate of an already-placed road tile. */
  moveRoad(
    roadPlacementId: number,
    gx: number,
    gy: number,
    rotation?: Rotation,
    opts?: { recordUndo?: boolean },
  ): string | null {
    const placed = this.data.roads.find((r) => r.id === roadPlacementId);
    if (!placed) return "That road no longer exists.";
    const fromGx = placed.gx;
    const fromGy = placed.gy;
    const fromRot = placed.rotation;
    const rot = normalizeRotation(rotation ?? placed.rotation);
    const blocked = this.canPlace(placed.roadId, gx, gy, {
      rotation: rot,
      ignoreRoadId: roadPlacementId,
    });
    if (blocked) return blocked;
    placed.gx = gx;
    placed.gy = gy;
    placed.rotation = rot;
    if (opts?.recordUndo !== false) {
      const isRotateOnly =
        fromGx === gx && fromGy === gy && fromRot !== rot;
      this.pushPlaceUndo({
        kind: isRotateOnly ? "rotate" : "move",
        editKind: "road",
        id: roadPlacementId,
        placeableId: placed.roadId,
        fromGx,
        fromGy,
        fromRot,
        toGx: gx,
        toGy: gy,
        toRot: rot,
      });
    }
    this.save();
    return null;
  }

  /**
   * Rotate a placed building in place by +90°.
   * If the new footprint doesn't fit, refuse and leave it unchanged.
   */
  rotateBuilding(placementId: number, step: 90 | 270 = 90): string | null {
    const placed = this.data.placements.find((p) => p.id === placementId);
    if (!placed) return "That building no longer exists.";
    const next = ((placed.rotation + step) % 360) as Rotation;
    return this.moveBuilding(placementId, placed.gx, placed.gy, next);
  }

  /** True when Build yard UNDO has something to rewind. */
  canPlaceUndo(): boolean {
    return this.placeUndoStack.length > 0;
  }

  /** Drop session undo (BACK to town / cancel place mode). */
  clearPlaceUndo(): void {
    this.placeUndoStack = [];
  }

  private pushPlaceUndo(entry: PlaceUndoEntry): void {
    this.placeUndoStack.push(entry);
    while (this.placeUndoStack.length > PLACE_UNDO_MAX) {
      this.placeUndoStack.shift();
    }
  }

  /**
   * Phone place UX: undo last PLACE (refund mats), MOVE, or ROTATE.
   * Returns a short status flash on success.
   */
  undoLastPlaceAction(): string | null {
    const entry = this.placeUndoStack.pop();
    if (!entry) return null;

    if (entry.kind === "place") {
      if (entry.editKind === "building") {
        const idx = this.data.placements.findIndex((p) => p.id === entry.id);
        if (idx < 0) return "Nothing to undo.";
        this.data.placements.splice(idx, 1);
        this.data.lure.jobs = this.data.lure.jobs.filter(
          (j) => j.placementId !== entry.id,
        );
        this.recomputeMaxHp();
        this.data.hp = Math.min(this.data.hp, this.data.maxHp);
      } else {
        const gone = new Set(entry.ids ?? [entry.id]);
        const before = this.data.roads.length;
        this.data.roads = this.data.roads.filter((r) => !gone.has(r.id));
        if (this.data.roads.length === before) return "Nothing to undo.";
      }
      if (entry.recipe) {
        this.data.inventory = addLoot(this.data.inventory, entry.recipe);
      }
      this.save();
      return "Undid last placement";
    }

    if (
      entry.fromGx === undefined ||
      entry.fromGy === undefined ||
      entry.fromRot === undefined
    ) {
      return "Nothing to undo.";
    }

    const err =
      entry.editKind === "building"
        ? this.moveBuilding(
            entry.id,
            entry.fromGx,
            entry.fromGy,
            entry.fromRot,
            { recordUndo: false },
          )
        : this.moveRoad(
            entry.id,
            entry.fromGx,
            entry.fromGy,
            entry.fromRot,
            { recordUndo: false },
          );
    if (err) return err;
    return entry.kind === "rotate" ? "Undid rotate" : "Undid move";
  }

  /**
   * True when a placement can take Georama paint (finished landmark, not campfire).
   * Sites / scaffolds wait until the resident finishes.
   */
  canPaintBuilding(placed: PlacedBuilding): boolean {
    if (!isPaintableBuilding(placed.buildingId)) return false;
    if (this.isConstructionSite(placed)) return false;
    return (placed.phase ?? "complete") === "complete";
  }

  /**
   * Apply or clear a Georama paint stain on a finished building.
   * `paintId: null` restores the catalog default color.
   */
  setBuildingPaint(
    placementId: number,
    paintId: BuildingPaintId | null,
  ): string | null {
    const placed = this.data.placements.find((p) => p.id === placementId);
    if (!placed) return "That building no longer exists.";
    if (!this.canPaintBuilding(placed)) {
      return "Only finished buildings can be painted.";
    }
    if (paintId === null) {
      delete placed.paintId;
    } else {
      const id = normalizePaintId(paintId);
      if (!id) return "Unknown paint color.";
      if (!this.isPaintUnlocked(id)) {
        return "That paint color is locked. Reach a deeper Cave floor to unlock it.";
      }
      placed.paintId = id;
    }
    this.recomputeProsperity({ persist: false });
    this.save();
    return null;
  }

  /** Rotate a placed road in place by +90°. */
  rotateRoad(roadPlacementId: number): string | null {
    const placed = this.data.roads.find((r) => r.id === roadPlacementId);
    if (!placed) return "That road no longer exists.";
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

  /** Road tiles only (scenery shares the list but never counts as road). */
  roadOnlyTiles(): PlacedRoad[] {
    return this.data.roads.filter((r) => r.roadId in ROADS);
  }

  /** Placed scenery pieces. */
  sceneryPieces(): PlacedRoad[] {
    return this.data.roads.filter((r) => isSceneryId(r.roadId));
  }

  /** Scenery that blocks walking (trees, pond…). */
  blockingSceneryTiles(): PlacedRoad[] {
    return this.data.roads.filter((r) => isBlockingScenery(r.roadId));
  }

  /**
   * True if scenery `id` sits within `radius` tiles (Chebyshev) of a tile.
   * Hook for wants like "wants a view of a pond".
   */
  hasSceneryNear(
    id: SceneryId,
    gx: number,
    gy: number,
    radius = 2,
  ): boolean {
    return this.data.roads.some(
      (r) =>
        r.roadId === id &&
        Math.max(Math.abs(r.gx - gx), Math.abs(r.gy - gy)) <= radius,
    );
  }

  /** Hit-test a grid cell → road placement, if any (buildings win visually above). */
  roadAt(gx: number, gy: number): PlacedRoad | null {
    return this.data.roads.find((r) => r.gx === gx && r.gy === gy) ?? null;
  }

  /** Floors the player may start a Cave run on: every floor reached so far. */
  caveReachableFloors(): number[] {
    const d = this.data.dungeon;
    const top = Math.max(d.deepestFloor + 1, d.currentFloor, 1);
    return Array.from({ length: top }, (_, i) => i + 1);
  }

  /** Remember the floor picked at the Cave gate for the next run (not saved). */
  setCaveEntryFloor(floor: number): void {
    this.caveEntryFloor = floor;
  }

  /** The floor the next Cave run starts on; falls back to the frontier. */
  private caveRun: { gained: Partial<Inventory>; deepestFloor: number } = {
    gained: {},
    deepestFloor: 1,
  };
  private caveRunSummary: CaveRunSummary | null = null;

  takeCaveEntryFloor(): number {
    const floor = this.caveEntryFloor ?? this.data.dungeon.currentFloor;
    this.caveEntryFloor = null;
    return floor;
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

  // --- D4g Blueprint scraps (Geostones-lite) ------------------------------

  isBlueprintUnlocked(id: BlueprintScrapId): boolean {
    return this.data.blueprints.unlocked.includes(id);
  }

  /**
   * Older saves that already planted a gated unlock keep it (no soft-lock).
   * Runs once on load; may write if grandfather adds ids.
   */
  grandfatherBlueprintUnlocks(): void {
    let changed = false;
    const unlock = (id: BlueprintScrapId): void => {
      if (!this.data.blueprints.unlocked.includes(id)) {
        this.data.blueprints.unlocked.push(id);
        changed = true;
      }
    };
    // Watchtower already planted / Scout settled → tower plans known
    if (
      this.ownedBuildings().includes("watchtower") ||
      this.isSpecialistSettled(SCOUT_LURE.id)
    ) {
      unlock("tower_plans");
    }
    // Existing painted stains from the locked set → stain ledger known
    const usedLockedPaint = this.data.placements.some(
      (p) =>
        !!p.paintId &&
        (PAINT_LOCKED_STAINS as readonly string[]).includes(p.paintId),
    );
    if (usedLockedPaint) unlock("stain_ledger");
    // Revolver already tuned past a plan-gated tier → those plans are known
    if (this.data.craft.revolverTier >= 3) unlock("cylinder_plans");
    if (this.data.craft.revolverTier >= 4) unlock("marshal_plans");
    // Watchtower already Tier 2 → tower glass known
    const tower = this.data.placements.find((p) => p.buildingId === "watchtower");
    if (tower && this.buildingTierOf(tower) >= 2) unlock("tower_glass");
    // Scraps already claimed also taught their craft recipes
    for (const id of this.data.blueprints.unlocked) {
      for (const cid of BLUEPRINT_SCRAPS[id]?.craftIds ?? []) {
        if (this.learnCraftRecipe(cid)) changed = true;
      }
    }
    if (changed) this.save();
  }

  /**
   * Scrap still waiting on this milestone floor (not yet picked / claimed).
   * Used to spawn a visible find pickup after the boss drops.
   */
  pendingBlueprintForFloor(floor: number): BlueprintScrapDef | null {
    const scrap = blueprintScrapForFloor(floor);
    if (!scrap || this.isBlueprintUnlocked(scrap.id)) return null;
    return scrap;
  }

  /** Claim the scrap for a milestone floor (pickup or EXIT fallback). */
  claimBlueprintFromFloor(floor: number): BlueprintScrapDef | null {
    const scrap = blueprintScrapForFloor(floor);
    if (!scrap) return null;
    if (this.isBlueprintUnlocked(scrap.id)) return null;
    this.data.blueprints.unlocked = [
      ...this.data.blueprints.unlocked,
      scrap.id,
    ];
    for (const id of scrap.craftIds ?? []) this.learnCraftRecipe(id);
    this.save();
    return scrap;
  }

  // --- D11 Discovery scraps (rare chest finds) ------------------------------

  isDiscoveryFound(id: DiscoveryScrapId): boolean {
    return this.data.blueprints.found.includes(id);
  }

  /** Roll an opened Cave chest; claims and returns the scrap if one turns up. */
  rollChestDiscoveryScrap(floor: number): DiscoveryScrapDef | null {
    const id = rollChestDiscovery(floor, this.data.blueprints.found);
    return id ? this.claimDiscoveryScrap(id) : null;
  }

  claimDiscoveryScrap(id: DiscoveryScrapId): DiscoveryScrapDef | null {
    const def = DISCOVERY_SCRAPS[id];
    if (!def || this.isDiscoveryFound(id)) return null;
    this.data.blueprints.found = [...this.data.blueprints.found, id];
    for (const cid of def.craftIds ?? []) this.learnCraftRecipe(cid);
    this.save();
    return def;
  }

  /** Force-unlock one scrap (DEBUG / Try Live). */
  unlockBlueprintScrap(id: BlueprintScrapId): BlueprintScrapDef | null {
    const scrap = BLUEPRINT_SCRAPS[id];
    if (!scrap) return null;
    if (!this.isBlueprintUnlocked(id)) {
      this.data.blueprints.unlocked = [...this.data.blueprints.unlocked, id];
      for (const cid of scrap.craftIds ?? []) this.learnCraftRecipe(cid);
      this.save();
    }
    return scrap;
  }

  /** DEBUG / ?blueprint=1 — unlock Floor 3 tower plans (+ optional all). */
  debugUnlockBlueprints(all = false): string {
    if (all) {
      for (const scrap of BLUEPRINT_SCRAP_LIST) {
        this.unlockBlueprintScrap(scrap.id);
      }
      for (const id of DISCOVERY_SCRAP_ORDER) this.claimDiscoveryScrap(id);
      return "All blueprint scraps unlocked.";
    }
    const scrap = this.unlockBlueprintScrap("tower_plans");
    return scrap
      ? `${scrap.title} unlocked: you can now build the Watchtower and a scout will move in.`
      : "Tower plans already unlocked.";
  }

  isCatalogBuildingUnlocked(buildingId: BuildingId): boolean {
    if (!(CATALOG_LOCKED_BUILDINGS as readonly string[]).includes(buildingId)) {
      return true;
    }
    return BLUEPRINT_SCRAP_LIST.some(
      (s) =>
        this.isBlueprintUnlocked(s.id) &&
        (s.catalogBuildings as readonly string[]).includes(buildingId),
    );
  }

  isLureRecipeUnlocked(recipeId: string): boolean {
    // Base active lures ship unlocked; scrap-gated lures need their scrap
    if (ACTIVE_LURES.some((r) => r.id === recipeId)) return true;
    return BLUEPRINT_SCRAP_LIST.some(
      (s) =>
        this.isBlueprintUnlocked(s.id) &&
        (s.lureIds as readonly string[]).includes(recipeId),
    );
  }

  /** ACTIVE_LURES plus scrap-unlocked lure pages (Scout after Floor 3). */
  unlockedLures(): LureRecipe[] {
    const out: LureRecipe[] = [...ACTIVE_LURES];
    for (const scrap of BLUEPRINT_SCRAP_LIST) {
      if (!this.isBlueprintUnlocked(scrap.id)) continue;
      for (const lureId of scrap.lureIds) {
        const recipe = lureById(lureId);
        if (recipe && !out.some((r) => r.id === recipe.id)) out.push(recipe);
      }
    }
    return out;
  }

  isPaintUnlocked(paintId: BuildingPaintId): boolean {
    if (!(PAINT_LOCKED_STAINS as readonly string[]).includes(paintId)) {
      return true;
    }
    return BLUEPRINT_SCRAP_LIST.some(
      (s) =>
        this.isBlueprintUnlocked(s.id) &&
        (s.paintIds as readonly string[]).includes(paintId),
    );
  }

  isUpgradeRecipeUnlocked(upgradeId: string): boolean {
    if (!(UPGRADE_LOCKED_IDS as readonly string[]).includes(upgradeId)) {
      return true;
    }
    return BLUEPRINT_SCRAP_LIST.some(
      (s) =>
        this.isBlueprintUnlocked(s.id) &&
        (s.upgradeIds as readonly string[]).includes(upgradeId),
    );
  }

  /** ACTIVE_UPGRADES filtered by scrap unlocks (Watchtower T2 after Floor 7). */
  unlockedUpgrades(): UpgradeRecipe[] {
    return ACTIVE_UPGRADES.filter((r) => this.isUpgradeRecipeUnlocked(r.id));
  }

  /** Next unclaimed scrap (for Mae / Wanted tips), or null when all claimed. */
  nextBlueprintGoal(): BlueprintScrapDef | null {
    for (const scrap of BLUEPRINT_SCRAP_LIST) {
      if (!this.isBlueprintUnlocked(scrap.id)) return scrap;
    }
    return null;
  }

  /** Once, after the canyon beat: Mae points the player at the old mine. */
  takeMaeCanyonMineTip(): string | null {
    const id = MAE_CANYON_MINE_TIP_ID;
    if (this.data.storyBeatsSeen.includes(id)) return null;
    if (!this.data.storyBeatsSeen.includes("beat4_canyon_boss")) return null;
    this.markStoryBeatSeen(id);
    return "Lars's men came out of the old mine past the canyon. Once the Widow is down, that's where to look next.";
  }

  /** Once, when the Stash first stands: Mae says builders draw from it. */
  takeMaeStashTip(): string | null {
    const id = MAE_STASH_TIP_ID;
    if (this.data.storyBeatsSeen.includes(id)) return null;
    if (!this.completedBuildings().includes("stash")) return null;
    this.markStoryBeatSeen(id);
    return "Keep spare materials in the Stash. Builders draw from it when you place something, so you don't have to carry it all.";
  }

  /** Mae tip naming the latest scrap find, or the next depth goal. */
  blueprintMaeTip(): string | null {
    // Plan held and materials in pack: Mae sends the player to the Smith.
    const tune = this.nextRevolverTuneId();
    if (
      tune &&
      this.revolverRecipeAvailable(tune) &&
      canAfford(this.data.inventory, craftRecipeById(tune)?.cost ?? {})
    ) {
      return `You have the plans and the materials for ${craftRecipeById(tune)?.title ?? "a revolver upgrade"}. Visit the Smith to upgrade your revolver.`;
    }
    // Each find gets one tip from Mae, then it is dropped (newest find first).
    const shown = this.data.maeFindTipsShown;
    const fresh = this.data.blueprints.unlocked
      .filter((id) => !this.scrapTipDone(id as BlueprintScrapId))
      .filter((id) => !shown.includes(id))
      .reverse();
    const pick = fresh.find((id) => BLUEPRINT_SCRAPS[id as BlueprintScrapId]);
    if (pick) {
      const last = BLUEPRINT_SCRAPS[pick as BlueprintScrapId];
      // Saved with the next save; a read like this should not write storage itself.
      this.data.maeFindTipsShown = [...shown, pick];
      // Revolver plans: say what the Smith still needs, in the same words the Smith uses.
      const next = this.nextRevolverTuneId();
      const reason = next ? this.revolverLockReason(next) : null;
      if (reason && (pick === "cylinder_plans" || pick === "marshal_plans")) {
        return `${last.maeTip} Next: ${reason.replace(/^Locked: /, "")}`;
      }
      return last.maeTip;
    }
    const next = this.nextBlueprintGoal();
    if (!next) return null;
    if (next.floor === 3) {
      return "The Watchtower plans are hidden on Cave Floor 3. Find them and a scout will want to move in.";
    }
    return `Cave Floor ${next.floor} hides ${next.title.toLowerCase()}. Blueprint scraps unlock new things to build.`;
  }

  /**
   * A find's tip stops once what it unlocks is used: the Watchtower built,
   * the Watchtower upgraded, or the revolver tier it gives reached.
   */
  private scrapTipDone(id: BlueprintScrapId): boolean {
    switch (id) {
      case "tower_plans":
        return this.buildingTier("watchtower") >= 1;
      case "tower_glass":
        return this.buildingTier("watchtower") >= 2;
      case "cylinder_plans":
        return this.data.craft.revolverTier >= 3;
      case "marshal_plans":
        return this.data.craft.revolverTier >= 4;
      default:
        return false;
    }
  }

  /** Wanted board tip — names a find or points at the next milestone scrap. */
  blueprintWantedTip(): string {
    const unlocked = this.data.blueprints.unlocked.filter(
      (id) => !this.scrapTipDone(id as BlueprintScrapId),
    );
    if (unlocked.length > 0) {
      const lastId = unlocked[unlocked.length - 1]!;
      const last = BLUEPRINT_SCRAPS[lastId];
      if (last) {
        const next = this.nextBlueprintGoal();
        return next
          ? `${last.wantedTip} Next blueprint scrap: Floor ${next.floor}.`
          : last.wantedTip;
      }
    }
    const next = this.nextBlueprintGoal();
    if (!next) {
      return "You've found every blueprint scrap.";
    }
    if (next.floor === 3) {
      return "The Watchtower plans are on Cave Floor 3, not in the Forest.";
    }
    return next.wantedTip;
  }

  // --- D6 Wanted scrap board ---------------------------------------------

  acceptWantedJob(id: WantedJobId): boolean {
    if (this.data.wanted.activeId) return false;
    const job = wantedJobById(id);
    if (!job) return false;
    this.data.wanted.activeId = job.id;
    this.data.wanted.deepestAtAccept = this.data.dungeon.deepestFloor;
    this.save();
    return true;
  }

  abandonWantedJob(): void {
    this.data.wanted.activeId = null;
    this.data.wanted.deepestAtAccept = 0;
    this.save();
  }

  /** Whether the pinned job can be turned in right now. */
  wantedJobReady(): boolean {
    const job = wantedJobById(this.data.wanted.activeId);
    if (!job) return false;
    if (job.kind === "deliver" && job.deliver) {
      return canAfford(this.data.inventory, job.deliver);
    }
    if (job.kind === "depth" && typeof job.minDeepest === "number") {
      const deepest = this.data.dungeon.deepestFloor;
      return (
        deepest >= job.minDeepest &&
        deepest > this.data.wanted.deepestAtAccept
      );
    }
    return false;
  }

  /** Short status line for the Board body. */
  wantedStatusLine(): string {
    const job = wantedJobById(this.data.wanted.activeId);
    if (!job) return "No job posted.";
    if (job.kind === "deliver" && job.deliver) {
      if (this.wantedJobReady()) {
        return `Ready. Hand over ${formatWantedDeliver(job.deliver)}.`;
      }
      return `Still need: ${formatMissingMaterials(this.data.inventory, job.deliver)}.`;
    }
    if (job.kind === "depth" && typeof job.minDeepest === "number") {
      const deepest = this.data.dungeon.deepestFloor;
      if (this.wantedJobReady()) {
        return `Cave depth reached: Floor ${deepest}.`;
      }
      if (deepest >= job.minDeepest) {
        return `You've been past Floor ${job.minDeepest} before. Go deeper than Floor ${this.data.wanted.deepestAtAccept} to complete this job.`;
      }
      return `Deepest so far: Floor ${deepest}. Reach Floor ${job.minDeepest}.`;
    }
    return "Check the job.";
  }

  turnInWantedJob():
    | { ok: true; reward: Partial<Inventory>; title: string }
    | { ok: false; message: string } {
    const job = wantedJobById(this.data.wanted.activeId);
    if (!job) return { ok: false, message: "No job taken from the board." };
    if (!this.wantedJobReady()) {
      return { ok: false, message: this.wantedStatusLine() };
    }
    if (job.kind === "deliver" && job.deliver) {
      this.data.inventory = payCost(this.data.inventory, job.deliver);
    }
    const gained = this.gainMaterials(job.reward);
    this.data.wanted.activeId = null;
    this.data.wanted.deepestAtAccept = 0;
    this.data.wanted.turnIns += 1;
    this.save();
    return {
      ok: true,
      reward: gained,
      title: job.title,
    };
  }

  /** DEBUG / Try Live: pin ore haul + seed canyon mats so turn-in is one tap away. */
  debugSeedWantedReady(): string {
    this.data.wanted.activeId = "ore_haul";
    this.data.wanted.deepestAtAccept = this.data.dungeon.deepestFloor;
    this.data.inventory = addLoot(this.data.inventory, { ore: 2 });
    this.save();
    return "Job board: Ore haul taken, 2 Ore added.";
  }

  /**
   * Barkeeper shop — pay soft mats, gain a pack consumable (food / drink).
   * Requires settled barkeeper (caller gates UI on presence).
   */
  buyBarkeeperGoods(
    id: ConsumableId,
  ): { ok: true; id: ConsumableId } | { ok: false; message: string } {
    if (!this.isSpecialistSettled(BARKEEPER_LURE.id)) {
      return { ok: false, message: "Nobody is behind the bar yet." };
    }
    const offer = BARKEEPER_OFFERS.find((o) => o.id === id);
    if (!offer) return { ok: false, message: "That isn't on the menu." };
    if (!canAfford(this.data.inventory, offer.cost)) {
      return {
        ok: false,
        message: `Still need: ${formatMissingMaterials(this.data.inventory, offer.cost)}.`,
      };
    }
    const room = Math.max(0, this.inventoryCap() - this.totalItems());
    if (room < 1) {
      return { ok: false, message: "Your pack is full. Make room first." };
    }
    this.data.inventory = payCost(this.data.inventory, offer.cost);
    this.data.consumables[id] = (this.data.consumables[id] ?? 0) + 1;
    this.save();
    return { ok: true, id };
  }

  /** D9 fishing: put a catch in the pack. False when the pack is full. */
  addFishCatch(c: FishCatch): boolean {
    if (this.inventoryCap() - this.totalItems() < 1) return false;
    if (c.kind === "food") {
      this.data.consumables.food = (this.data.consumables.food ?? 0) + 1;
    } else {
      this.gainMaterials({ [c.mat]: 1 });
    }
    this.save();
    return true;
  }

  /**
   * Use a pack consumable for a soft heal (campfire remains full rest).
   * Food / drink from the barkeeper — separate from free Saloon Sip.
   */
  useConsumable(
    id: ConsumableId,
  ):
    | { ok: true; healed: number; hp: number; maxHp: number; toast: string }
    | { ok: false; message: string } {
    const have = this.data.consumables[id] ?? 0;
    if (have < 1) {
      return { ok: false, message: `You have no ${CONSUMABLES[id].name.toLowerCase()} in your pack.` };
    }
    const def = CONSUMABLES[id];
    const { hp, maxHp } = this.data;
    this.data.consumables[id] = have - 1;
    if (hp >= maxHp) {
      this.save();
      return {
        ok: true,
        healed: 0,
        hp,
        maxHp,
        toast: `${def.name} · already at full health`,
      };
    }
    const healed = Math.min(def.heal, maxHp - hp);
    this.data.hp = hp + healed;
    this.save();
    return {
      ok: true,
      healed,
      hp: this.data.hp,
      maxHp,
      toast: `${def.name} · +${healed} HP`,
    };
  }

  /**
   * Trading Post shop gate — finished Post + settled trader (WES-98).
   * Caller still checks sprite presence / busy-on-job for A.
   */
  canOpenTraderShop(): boolean {
    return (
      this.completedBuildings().includes("trading_post") &&
      this.isSpecialistSettled(TRADER_LURE.id) &&
      !this.isSpecialistBusyOnJob(TRADER_LURE.id)
    );
  }

  /** Soft period stamp shared with sip / smith / roads comfort. */
  private currentSoftTradeStamp(nowMs = Date.now()): string {
    return `${getTownCycleIndex(nowMs)}:${getTownPeriod(nowMs)}`;
  }

  /**
   * Regular soft trade gate — own cabin settled (Citizen life).
   * Unsettled Regulars never open Trade; Board itself only mounts when settled.
   */
  canSoftTradeWith(who: RegularTrader): boolean {
    return who === "rust" ? this.isRustSettled() : this.isCalSettled();
  }

  /** Once-per-period soft cap — one completed porch swap each. */
  canSoftTradeThisPeriod(who: RegularTrader): boolean {
    const stamp = this.currentSoftTradeStamp();
    if (who === "rust") {
      return this.data.interiorVerbs.lastRustTradeStamp !== stamp;
    }
    return this.data.interiorVerbs.lastCalTradeStamp !== stamp;
  }

  softTradeDeals(who: RegularTrader) {
    return regularSoftDealsFor(who);
  }

  /**
   * Thin mat swap with settled Rust / Cal. Honors once-per-period soft cap.
   * Fail messages stay short for Board body.
   */
  tradeWithRegular(
    id: RegularSoftDealId,
  ):
    | {
        ok: true;
        id: RegularSoftDealId;
        paid: Partial<Inventory>;
        gained: Partial<Inventory>;
      }
    | { ok: false; message: string } {
    const deal = regularSoftDealById(id);
    if (!deal) return { ok: false, message: "That isn't offered." };

    if (!this.canSoftTradeWith(deal.who)) {
      return {
        ok: false,
        message:
          deal.who === "rust"
            ? "Rust needs his cabin built first."
            : "Cal needs his cabin built first.",
      };
    }

    if (!this.canSoftTradeThisPeriod(deal.who)) {
      return {
        ok: false,
        message: "Already traded this time of day. Try again later.",
      };
    }

    if (!canAfford(this.data.inventory, deal.pay)) {
      return {
        ok: false,
        message: `Still need: ${formatMissingMaterials(this.data.inventory, deal.pay)}.`,
      };
    }

    const payUnits = matUnitCount(deal.pay);
    const getUnits = matUnitCount(deal.get);
    const room = Math.max(0, this.inventoryCap() - this.totalItems());
    if (room + payUnits < getUnits) {
      return { ok: false, message: "Your pack is full. Make room first." };
    }

    this.data.inventory = payCost(this.data.inventory, deal.pay);
    this.data.inventory = addLoot(this.data.inventory, deal.get);
    // Cal perk (D10): one extra unit of the first material, if it fits.
    if (deal.who === "cal" && this.hasWantPerk("cal_bonus_swap")) {
      const first = Object.keys(deal.get)[0] as keyof Inventory | undefined;
      if (first && this.totalItems() < this.inventoryCap()) {
        this.data.inventory = addLoot(this.data.inventory, { [first]: 1 });
      }
    }
    if (deal.who === "rust") {
      this.data.interiorVerbs.lastRustTradeStamp = this.currentSoftTradeStamp();
    } else {
      this.data.interiorVerbs.lastCalTradeStamp = this.currentSoftTradeStamp();
    }
    this.save();
    return { ok: true, id, paid: deal.pay, gained: deal.get };
  }

  /**
   * Try Live (?regtrade=1): Rust + Cal settled, Day pin, thin mats for porch swaps.
   * Spawn by Rust cabin so both Regulars are outdoor-day reachable.
   */
  seedRegularSoftTradePlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceCalSettle();
    this.data.inventory = {
      ...emptyInventory(),
      wood: 6,
      herbs: 6,
      scrap: 5,
      hide: 3,
      ore: 2,
      relics: 0,
    };
    this.data.consumables = emptyConsumables();
    this.data.interiorVerbs.lastRustTradeStamp = null;
    this.data.interiorVerbs.lastCalTradeStamp = null;
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    const cabin = this.data.placements.find((p) => p.buildingId === "rusts_cabin");
    if (cabin) {
      const { w, h } = this.footprintFor(cabin.buildingId, cabin.rotation);
      const spawn = preferredDoorSpawnTile(
        cabin.gx,
        cabin.gy,
        w,
        h,
        cabin.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) ||
          isBorder(tx, ty) ||
          isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Workshop craft gate — finished Workshop + settled smith (WES-99).
   * Caller still checks sprite presence / busy-on-job for A.
   */
  canOpenCraftBench(): boolean {
    return (
      this.completedBuildings().includes("workshop") &&
      this.isSpecialistSettled(SMITH_LURE.id) &&
      !this.isSpecialistBusyOnJob(SMITH_LURE.id)
    );
  }

  craftEffectArmed(effect: CraftEffectId): boolean {
    if (effect === "pocketWatch") return this.data.craft.hasPocketWatch;
    if (effect === "torch") return this.data.craft.torchReady;
    if (effect === "nailKit") return this.data.craft.nailKitReady;
    if (effect === "whetstone") return this.data.craft.whetstoneReady;
    if (effect === "wallLantern") return this.data.craft.wallLanternKits > 0;
    if (effect === "axe") return this.data.craft.hasAxe;
    if (effect === "pickaxe") return this.data.craft.hasPickaxe;
    return false;
  }

  /** Current revolver stats (D8b). */
  revolver(): RevolverTier {
    return revolverStats(this.data.craft.revolverTier);
  }

  /** Whether a revolver tune-up recipe is the next one in line and unlocked. */
  revolverRecipeAvailable(id: CraftRecipeId): boolean {
    const target = REVOLVER_RECIPE_TIER[id];
    if (target === undefined || this.data.craft.revolverTier !== target - 1) return false;
    return this.revolverTuneUnlocked(target);
  }

  /** The next revolver tune-up in line (shown on the Craft home page), or null when done. */
  nextRevolverTuneId(): CraftRecipeId | null {
    const next = this.data.craft.revolverTier + 1;
    return (
      (Object.keys(REVOLVER_RECIPE_TIER) as CraftRecipeId[]).find(
        (id) => REVOLVER_RECIPE_TIER[id] === next,
      ) ?? null
    );
  }

  /** Plain-words reason a revolver tune-up can't be made yet, or null when it can. */
  revolverLockReason(id: CraftRecipeId): string | null {
    const target = REVOLVER_RECIPE_TIER[id];
    if (target === undefined) return null;
    if (this.data.craft.revolverTier >= target) return "Your revolver already has this upgrade.";
    if (this.data.craft.revolverTier < target - 1) return "Locked: do the rifled barrel first.";
    if (!this.revolverTuneUnlocked(target)) {
      return target === 2
        ? "Locked: you need a barrel sketch from a Cave chest first."
        : "Locked: you need the plans from deeper in the Cave first.";
    }
    return null;
  }

  /** Each tune-up waits on a find: sketch from a chest, plans from Floor 9 / 11. */
  private revolverTuneUnlocked(target: 2 | 3 | 4): boolean {
    if (target === 2) return this.isDiscoveryFound("barrel_sketch");
    if (target === 3) return this.isBlueprintUnlocked("cylinder_plans");
    return this.isBlueprintUnlocked("marshal_plans");
  }

  wallLanternKitCount(): number {
    return this.data.craft.wallLanternKits;
  }

  hasAxe(): boolean {
    return this.data.craft.hasAxe;
  }

  hasPickaxe(): boolean {
    return this.data.craft.hasPickaxe;
  }

  hasPocketWatch(): boolean {
    return this.data.craft.hasPocketWatch;
  }

  /** True when stepping into the Cave now would be pitch black (no torch, no lit wall lantern). */
  caveNeedsTorch(): boolean {
    if (this.data.craft.torchReady) return false;
    const floor = this.data.dungeon.currentFloor;
    return !this.wallLanternsOnFloor(floor).some((m) => m.fuelFloors > 0);
  }

  /** True when a torch is packed for the next Cave run. */
  hasTorchReady(): boolean {
    return this.data.craft.torchReady;
  }

  /**
   * Craft at the smith — pay Canyon mats, arm watch / torch / short buff.
   * Fail messages stay short for phone toasts / Board body.
   */
  craftAtSmith(
    id: CraftRecipeId,
  ):
    | { ok: true; id: CraftRecipeId; toast: string; paid: Partial<Inventory> }
    | { ok: false; message: string } {
    if (!this.canOpenCraftBench()) {
      return { ok: false, message: "The smith is away. Come back when the Workshop is open." };
    }
    const result = this.craftRecipe(id);
    // The Smith shows you how the first time you forge something together.
    if (result.ok && this.learnCraftRecipe(id)) this.save();
    return result;
  }

  knowsCraftRecipe(id: CraftRecipeId): boolean {
    return this.data.craft.learned.includes(id);
  }

  /** Teach a recipe (Smith lesson or blueprint find). True if it was new. */
  learnCraftRecipe(id: CraftRecipeId): boolean {
    if (this.data.craft.learned.includes(id)) return false;
    this.data.craft.learned.push(id);
    return true;
  }

  /**
   * Craft from the pack menu — no smith needed. Simple crafts only
   * (torch, nail kit, whetstone, wall lantern); the watch stays at the forge.
   */
  craftFromPack(
    id: CraftRecipeId,
  ):
    | { ok: true; id: CraftRecipeId; toast: string; paid: Partial<Inventory> }
    | { ok: false; message: string } {
    if (!CRAFT_PORTABLE_IDS.includes(id)) {
      return { ok: false, message: "That one needs the Smith's forge." };
    }
    if (!this.knowsCraftRecipe(id)) {
      return { ok: false, message: "You don't know how to make that yet." };
    }
    return this.craftRecipe(id);
  }

  private craftRecipe(
    id: CraftRecipeId,
  ):
    | { ok: true; id: CraftRecipeId; toast: string; paid: Partial<Inventory> }
    | { ok: false; message: string } {
    const recipe = craftRecipeById(id);
    if (!recipe) return { ok: false, message: "That isn't offered." };

    if (recipe.effect === "pocketWatch" && this.data.craft.hasPocketWatch) {
      return { ok: false, message: "You already own a pocket watch." };
    }

    if (recipe.effect === "outfit") {
      const target = id === "outfit_t3" ? 3 : 2;
      if (this.data.craft.outfitTier >= target) {
        return { ok: false, message: "You already have that outfit." };
      }
      if (this.data.craft.outfitTier < target - 1) {
        return { ok: false, message: "Patch the coat first." };
      }
    }
    if (recipe.effect === "torch" && this.data.craft.torchReady) {
      return { ok: false, message: "You already have a torch ready." };
    }
    if (recipe.effect === "axe" && this.data.craft.hasAxe) {
      return { ok: false, message: "You already have an axe." };
    }
    if (recipe.effect === "pickaxe" && this.data.craft.hasPickaxe) {
      return { ok: false, message: "You already have a pickaxe." };
    }
    if (recipe.effect === "nailKit" && this.data.craft.nailKitReady) {
      return { ok: false, message: "You already have a nail kit ready." };
    }
    if (recipe.effect === "whetstone" && this.data.craft.whetstoneReady) {
      return { ok: false, message: "You already have a whetstone ready." };
    }

    if (recipe.effect === "revolver") {
      const target = REVOLVER_RECIPE_TIER[id] ?? 2;
      if (this.data.craft.revolverTier >= target) {
        return { ok: false, message: "Your revolver already has that." };
      }
      if (this.data.craft.revolverTier < target - 1) {
        return { ok: false, message: "Do the rifled barrel first." };
      }
      if (!this.revolverTuneUnlocked(target)) {
        return {
          ok: false,
          message:
            target === 2
              ? "You need a barrel sketch from a Cave chest first."
              : "You need the plans from deeper in the Cave first.",
        };
      }
    }

    if (!canAfford(this.data.inventory, recipe.cost)) {
      return {
        ok: false,
        message: `Still need: ${formatMissingMaterials(this.data.inventory, recipe.cost)}.`,
      };
    }

    this.data.inventory = payCost(this.data.inventory, recipe.cost);
    if (recipe.effect === "revolver") {
      this.data.craft.revolverTier = REVOLVER_RECIPE_TIER[id] ?? 2;
    }
    if (recipe.effect === "outfit") {
      this.data.craft.outfitTier = id === "outfit_t3" ? 3 : 2;
      this.recomputeMaxHp();
    }
    if (recipe.effect === "pocketWatch") this.data.craft.hasPocketWatch = true;
    if (recipe.effect === "torch") this.data.craft.torchReady = true;
    if (recipe.effect === "axe") this.data.craft.hasAxe = true;
    if (recipe.effect === "pickaxe") this.data.craft.hasPickaxe = true;
    if (recipe.effect === "nailKit") this.data.craft.nailKitReady = true;
    if (recipe.effect === "whetstone") this.data.craft.whetstoneReady = true;
    if (recipe.effect === "wallLantern") {
      this.data.craft.wallLanternKits += 1;
    }
    this.save();
    return { ok: true, id, toast: recipe.toast, paid: recipe.cost };
  }

  /** Mounts for the active dungeon seed + floor. */
  wallLanternsOnFloor(floor: number): WallLanternMount[] {
    const seed = this.data.dungeon.seed;
    return this.data.craft.wallLanterns.filter(
      (m) => m.dungeonSeed === seed && m.floor === floor,
    );
  }

  /**
   * Entering a Cave floor burns 1 fuel on each lit mount already on that floor.
   * Place mid-visit does not burn until the next create() (generous).
   */
  tickWallLanternFuelOnFloorEnter(floor: number): string[] {
    const seed = this.data.dungeon.seed;
    const toasts: string[] = [];
    let dirty = false;
    for (const m of this.data.craft.wallLanterns) {
      if (m.dungeonSeed !== seed || m.floor !== floor) continue;
      if (m.fuelFloors <= 0) continue;
      m.fuelFloors -= 1;
      dirty = true;
      if (m.fuelFloors <= 0) {
        m.fuelFloors = 0;
        toasts.push("Lantern burned out");
      }
    }
    // Drop orphan mounts from old dungeon seeds
    const before = this.data.craft.wallLanterns.length;
    this.data.craft.wallLanterns = this.data.craft.wallLanterns.filter(
      (m) => m.dungeonSeed === seed,
    );
    if (this.data.craft.wallLanterns.length !== before) dirty = true;
    if (dirty) this.save();
    return toasts;
  }

  /**
   * Hang a wall lantern kit on a Cave floor cell (wall-adjacent).
   */
  placeWallLantern(
    floor: number,
    gx: number,
    gy: number,
  ): { ok: true; toast: string } | { ok: false; message: string } {
    if (this.data.craft.wallLanternKits < 1) {
      return { ok: false, message: "You need a wall lantern kit. Craft one at the Workshop." };
    }
    if (this.data.craft.wallLanterns.length >= WALL_LANTERN_CAP) {
      return { ok: false, message: "You can't hang more lanterns right now." };
    }
    const seed = this.data.dungeon.seed;
    const taken = this.data.craft.wallLanterns.some(
      (m) =>
        m.dungeonSeed === seed &&
        m.floor === floor &&
        m.gx === gx &&
        m.gy === gy,
    );
    if (taken) {
      return { ok: false, message: "There's already a lantern here." };
    }
    this.data.craft.wallLanternKits -= 1;
    this.data.craft.wallLanterns.push({
      dungeonSeed: seed,
      floor,
      gx,
      gy,
      fuelFloors: WALL_LANTERN_FULL_FUEL,
    });
    this.save();
    return { ok: true, toast: "Lantern hung" };
  }

  /**
   * Refill a burned-out mount with 1 Scrap → full fuel.
   */
  refillWallLantern(
    floor: number,
    gx: number,
    gy: number,
  ): { ok: true; toast: string } | { ok: false; message: string } {
    const seed = this.data.dungeon.seed;
    const mount = this.data.craft.wallLanterns.find(
      (m) =>
        m.dungeonSeed === seed &&
        m.floor === floor &&
        m.gx === gx &&
        m.gy === gy,
    );
    if (!mount) return { ok: false, message: "There's no lantern here." };
    if (mount.fuelFloors > 0) {
      return { ok: false, message: "It's still burning." };
    }
    if ((this.data.inventory.scrap ?? 0) < 1) {
      return { ok: false, message: "You need 1 scrap metal to refill it." };
    }
    this.data.inventory = payCost(this.data.inventory, { scrap: 1 });
    mount.fuelFloors = WALL_LANTERN_FULL_FUEL;
    this.save();
    return { ok: true, toast: "Lantern refilled" };
  }

  /** DEBUG — grant wall lantern kits. */
  debugGrantWallLanternKits(n = 2): void {
    this.data.craft.wallLanternKits += Math.max(1, Math.floor(n));
    this.save();
  }

  /** DEBUG — clear all Cave wall mounts. */
  debugClearWallLanterns(): void {
    this.data.craft.wallLanterns = [];
    this.save();
  }

  /**
   * Enter Cave: torch (if packed) lights this run.
   * Returns whether the Cave is lit + optional first-dark toast.
   */
  beginCaveRunLight(): { lit: boolean; darkToast: string | null } {
    const lit = this.data.craft.torchReady;
    const floor = this.data.dungeon.currentFloor;
    const wallLit = this.wallLanternsOnFloor(floor).some((m) => m.fuelFloors > 0);
    let darkToast: string | null = null;
    if (!lit && !wallLit && !this.data.craft.darkCaveToastShown) {
      this.data.craft.darkCaveToastShown = true;
      darkToast = "Too dark to see. Head back out, open your pack and tap Craft to make a torch.";
      this.save();
    }
    return { lit, darkToast };
  }

  /** Leave Cave — torch spent + whetstone expires. */
  clearCraftBuffsOnLeaveCave(): void {
    const craft = this.data.craft;
    if (!craft.torchReady && !craft.whetstoneReady) return;
    craft.torchReady = false;
    craft.whetstoneReady = false;
    this.save();
  }

  /** Sleep into a new Day — unused nail kit / whetstone expire (torch keeps). */
  clearDayBoundCraftBuffs(): void {
    const craft = this.data.craft;
    if (!craft.nailKitReady && !craft.whetstoneReady) return;
    craft.nailKitReady = false;
    craft.whetstoneReady = false;
    this.save();
  }

  /** Mae once-tip — Canyon ore for craft (soft same-PR). */
  craftMaeCanyonTip(): string | null {
    if (this.data.craft.maeCanyonTipShown) return null;
    if (!this.completedBuildings().includes("workshop")) return null;
    if (!this.isSpecialistSettled(SMITH_LURE.id)) return null;
    this.data.craft.maeCanyonTipShown = true;
    this.save();
    return "The smith needs ore from the Cave. The Forest has none.";
  }

  /** DEBUG / Try Live — grant pocket watch without mats. */
  debugGrantPocketWatch(): void {
    this.data.craft.hasPocketWatch = true;
    this.save();
  }

  /** DEBUG / Try Live — arm a torch for the next Cave run. */
  debugGrantTorch(): void {
    this.data.craft.torchReady = true;
    this.save();
  }

  /**
   * Try Live (?craftbench=1): finished Workshop + settled smith + Canyon mats.
   * Spawn by the Workshop door; pin Evening separately for indoor anvil.
   */
  seedCraftBenchPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceWorkshopReady();
    this.debugForceFinishConstruction();
    const workshop = this.data.placements.find((p) => p.buildingId === "workshop");
    if (workshop && (workshop.phase ?? "complete") !== "complete") {
      workshop.phase = "complete";
      delete workshop.constructStage;
    }
    if (!this.isSpecialistSettled(SMITH_LURE.id)) {
      this.markSpecialistSettled(SMITH_LURE.id);
    }
    // Canyon-heavy pack so watch / torch / buffs are craftable
    this.data.inventory = {
      ...emptyInventory(),
      wood: 10,
      scrap: 14,
      ore: 12,
      relics: 4,
      hide: 4,
      herbs: 4,
    };
    this.data.consumables = emptyConsumables();
    this.data.craft = defaultCraftBuffs();
    // One wall-lantern kit ready so Cave hang beat is one craft less
    this.data.craft.wallLanternKits = 1;
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    if (workshop) {
      const { w, h } = this.footprintFor(workshop.buildingId, workshop.rotation);
      const spawn = preferredDoorSpawnTile(
        workshop.gx,
        workshop.gy,
        w,
        h,
        workshop.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) || isBorder(tx, ty) || isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live (?smith=1): Workshop + settled smith + Eve pin mats for Tip/Edge.
   * HP nicked so soft Edge heal is readable; Tip/Edge stamps cleared.
   */
  seedSmithConsultPlaytest(): { spawnX: number; spawnY: number } {
    const spawn = this.seedCraftBenchPlaytest();
    // Enough for several Edge pays without drowning the pack
    this.data.inventory = {
      ...emptyInventory(),
      wood: 6,
      scrap: 8,
      ore: 6,
      relics: 2,
      hide: 2,
      herbs: 2,
    };
    this.data.interiorVerbs = {
      ...this.data.interiorVerbs,
      lastSmithTipStamp: null,
      lastSmithEdgeStamp: null,
    };
    this.recomputeMaxHp();
    // Leave room for +5 Edge so the heal toast is obvious on phone
    this.data.hp = Math.max(1, this.data.maxHp - 20);
    this.save();
    return spawn;
  }

  /**
   * Trader shop — soft mats in, soft mats out. Honors tradeDiscount steps.
   * Fail messages stay short for phone toasts / Board body.
   */
  tradeAtTrader(
    id: TraderDealId,
  ):
    | {
        ok: true;
        id: TraderDealId;
        paid: Partial<Inventory>;
        gained: Partial<Inventory>;
      }
    | { ok: false; message: string } {
    if (!this.canOpenTraderShop()) {
      return { ok: false, message: "The trader is away. Come back when the Trading Post is open." };
    }
    const deal = traderDealById(id);
    if (!deal) return { ok: false, message: "That isn't offered." };

    const pay = discountedShopPay(deal.pay, this.tradeDiscountSteps());
    if (!canAfford(this.data.inventory, pay)) {
      return {
        ok: false,
        message: `Still need: ${formatMissingMaterials(this.data.inventory, pay)}.`,
      };
    }

    const payUnits = matUnitCount(pay);
    const getUnits = matUnitCount(deal.get);
    const room = Math.max(0, this.inventoryCap() - this.totalItems());
    // Paying frees slots first; require room for the full receive.
    if (room + payUnits < getUnits) {
      return { ok: false, message: "Your pack is full. Make room first." };
    }

    this.data.inventory = payCost(this.data.inventory, pay);
    this.data.inventory = addLoot(this.data.inventory, deal.get);
    this.save();
    return { ok: true, id, paid: pay, gained: deal.get };
  }

  /**
   * Try Live (?tradershop=1): finished Trading Post + settled trader + soft mats.
   * Spawn by the Post door; pin Evening separately for indoor counter.
   */
  seedTraderShopPlaytest(): { spawnX: number; spawnY: number } {
    this.debugForceTradingPostReady();
    this.debugForceFinishConstruction();
    const post = this.data.placements.find((p) => p.buildingId === "trading_post");
    if (post && (post.phase ?? "complete") !== "complete") {
      post.phase = "complete";
      delete post.constructStage;
    }
    if (!this.isSpecialistSettled(TRADER_LURE.id)) {
      this.markSpecialistSettled(TRADER_LURE.id);
    }
    // Soft mats for buys + one sell — leave pack headroom.
    this.data.inventory = {
      ...emptyInventory(),
      wood: 6,
      herbs: 14,
      scrap: 10,
      hide: 6,
      ore: 8,
      relics: 1,
    };
    this.data.consumables = emptyConsumables();
    this.recomputeMaxHp();
    this.data.hp = Math.min(this.data.hp, this.data.maxHp);
    this.save();

    if (post) {
      const { w, h } = this.footprintFor(post.buildingId, post.rotation);
      const spawn = preferredDoorSpawnTile(
        post.gx,
        post.gy,
        w,
        h,
        post.rotation,
        (tx, ty) =>
          !inBounds(tx, ty) || isBorder(tx, ty) || isReservedTownProp(tx, ty),
      );
      return {
        spawnX: (spawn.gx + 0.5) * TILE,
        spawnY: (spawn.gy + 0.5) * TILE,
      };
    }
    return { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
  }

  /**
   * Try Live / DEBUG: plant Saloon + settle barkeeper + soft mats for trade.
   * Does not force Rust home — Regular rules stay independent.
   */
  debugForceBarkeeperSettled(): string {
    const ready = this.debugForceLureReady();
    void ready;
    const saloon = this.data.placements.find((p) => p.buildingId === "saloon");
    if (!saloon) return "No free space to settle in the Saloon.";
    if ((saloon.phase ?? "complete") !== "complete") {
      const err = this.beginLureConstruction(BARKEEPER_LURE);
      if (!err) {
        this.finishLureJob(saloon, BARKEEPER_LURE);
        this.data.lure.jobs = this.data.lure.jobs.filter(
          (j) => j.placementId !== saloon.id,
        );
      } else {
        saloon.phase = "complete";
        delete saloon.constructStage;
        this.markSpecialistSettled(BARKEEPER_LURE.id);
      }
    } else if (!this.isSpecialistSettled(BARKEEPER_LURE.id)) {
      this.markSpecialistSettled(BARKEEPER_LURE.id);
    }
    // Soft mats for a few buys — leave pack headroom (seedAllMaterials ignores cap).
    this.data.inventory = {
      ...emptyInventory(),
      wood: 12,
      herbs: 16,
      scrap: 12,
      hide: 8,
      ore: 6,
      relics: 2,
    };
    this.data.consumables = emptyConsumables();
    // Hurt a little so pack food/drink heals read clearly in Try Live
    this.recomputeMaxHp();
    this.data.hp = Math.max(1, Math.min(this.data.maxHp - 35, this.data.maxHp));
    this.save();
    return BARKEEPER_LURE.settledToast;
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
setLandTierSource(() => GameState.currentLandTier());
setBridgedSource((gx, gy) => GameState.isBridged(gx, gy));
