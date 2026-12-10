/**
 * Town hub: free-placed buildings + roads, icon gates to Forest / Cave.
 * Build yard opens by talking to Foreman Mae (wandering NPC + RPG dialogue).
 * Enterable buildings (Mae's hut, Saloon, Workshop, Trading Post, Stash, Rust/Cal cabins,
 * Homestead) open Interior. Homestead bed shares the campfire Rest picker.
 *
 * Buildings block walking (so roads matter), the campfire included. A beside the fire opens Sleep until
 * Day / Evening / Night (full heal + town clock). No permanent name tags;
 * in-range interactables get a floating A (InteractPrompt), not HUD text boxes.
 * A-priority outdoors: Talk / Wanted Board beat Rest when both are in range;
 * Rest still beats doors (fire beside a hut must sleep); doors beat Talk when
 * the fire is not overlapping. Combat > loot stays in Cave / Forest.
 * D6 Wanted scrap board (near Cave) pins soft canyon jobs.
 */

import { OpeningIntro } from "../ui/OpeningIntro";
import { StoryBeatPanel } from "../ui/StoryBeatPanel";
import { caveRunSummaryLines } from "../data/caveRunSummary";
import { OPENING_INTRO_KEY } from "../data/openingIntro";
import { runInteraction, type InteractCand } from "../systems/interactPick";
import {
  makeBuildingTextures,
  makeConstructionTexture,
  charFrameKey,
  attachWalkAnim,
  makeCaravanPadTexture,
  makeRidgeTexture,
  makeCampfireTextures,
  makeForestSignpost,
} from "../art/jrpgArt";
import Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio";
import { resolveBuildingColors } from "../data/buildingPaint";
import { SCENERY, isSceneryId, type BuildingId, type Rotation, type SceneryId } from "../data/buildings";
import {
  BARKEEPER_LURE,
  CAL_LURE,
  RUST_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
  lureById,
} from "../data/lureRecipes";
import {
  isUpgradeRecipeId,
  upgradeById,
} from "../data/upgradeRecipes";
import { isEnterable } from "../data/interiors";
import { doorWorldMark, frontFaceAlpha, nearDoorEntrance } from "../data/doorFacing";
import { buildingSignKey } from "../art/buildingSigns";
import {
  mapH,
  mapW,
  TILE,
  WANTED_BOARD_TILE,
  PROSPECTOR_CACHE_TILE,
  HERMIT_TILE,
  landTier,
  FISHING_CREEK,
  isNearFishingCreek,
  isStreamTile,
  streamXf,
  footprintTiles,
  FOREST_GATE,
  isForestGateTile,
} from "../data/townGrid";
import { GameState, type PlacedBuilding } from "../GameState";
import { Player } from "../entities/Player";
import { TownNpc } from "../entities/TownNpc";
import { TownResident } from "../entities/TownResident";
import { TownFamilyMember } from "../entities/TownFamilyMember";
import { registerTownActor } from "../systems/outdoorGridStep";
import {
  FAMILIES,
  type FamilyDef,
  type FamilyMemberDef,
} from "../data/families";
import {
  familyPlace,
  familyTilesAround,
  type FamilyHomeState,
} from "../systems/families";
import { isTownWanderTile } from "../systems/townWalkability";
import { JrpgPanel, type JrpgTile } from "../ui/jrpgPanel";
import { queueSettlerIntro, takeSettlerIntro } from "../data/settlerIntros";
import { buildAdvice } from "../systems/buildAdvisor";
import {
  arrivalSegmentProgress,
  arrivalVisualBeat,
  arrivalWorldPolyline,
  caravanParkWorld,
  pointAlongPolyline,
  siteParkWorld,
  siteWorkerWorld,
} from "../systems/caravanArrival";
import { firstReadyLure } from "../systems/lureAdvisor";
import {
  dayJobToast,
  homeBuildingForRecipe,
  isBedSleepPeriod,
  jobIdForRecipe,
  ownerSleepsAtHome,
} from "../systems/npcRoutines";
import {
  isTownWalkableTile,
  nearestTownWalkableTile,
} from "../systems/townWalkability";
import {
  getTownPeriod,
  getTownPeriodLook,
  LIGHT_RADIUS_CAMPFIRE,
  LIGHT_RADIUS_WINDOW,
  LIGHT_STRENGTH_EVENING,
  PERIOD_OVERLAY_DEPTH,
  SKY_STRIP_H,
  sleepUntilPeriod,
  TOWN_PERIOD_TRANSITION_MS,
  type TownPeriod,
  type TownPeriodLook,
} from "../systems/townTime";
import {
  asWorld,
  classifyUiLayer,
  coverWorldCamera,
  softNudgeThenFollow,
} from "../systems/cameraCover";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { NpcDialogue } from "../ui/NpcDialogue";
import { BeatBoard, playWorldBeatBurst } from "../ui/BeatBoard";
import { PaintPicker } from "../ui/PaintPicker";
import { BarkeeperBoard } from "../ui/BarkeeperBoard";
import { SmithBoard } from "../ui/SmithBoard";
import { RestMenu, restWakeToast } from "../ui/RestMenu";
import { CalDialogue } from "../ui/CalDialogue";
import { RustDialogue } from "../ui/RustDialogue";
import {
  campIntroKey,
  type CampResidentDef,
} from "../data/campResidents";
import { campTalk, type CampTalk } from "../systems/campResidents";
import {
  HERMIT_LINES,
  HERMIT_RATION_CAP,
  HERMIT_RATION_TRIPS,
  HERMIT_STOCK_CAP,
  hermitStockTotal,
} from "../data/hermit";
import { wantById } from "../data/wants";
import { TraderBoard } from "../ui/TraderBoard";
import { StashBoard } from "../ui/StashBoard";
import { WantedBoard } from "../ui/WantedBoard";
import { FishingSession, rollCatch } from "../systems/fishing";
import { CaveTorchPrompt } from "../ui/CaveTorchPrompt";
import { CaveFloorPicker } from "../ui/CaveFloorPicker";
import { Theme } from "../ui/theme";
import {
  TEMP_BUILDING_LABEL,
  placeTempNameLabel,
  syncTempNameFollowers,
  type TempNameFollow,
  makeTempNameLabel,
} from "../ui/TempNameLabel";

/** Live wall/roof fills so town paint can update without a full scene restart. */
interface BuildingArt {
  wall: Phaser.GameObjects.Image;
  roof: Phaser.GameObjects.Image;
  /** Footprint size in px, needed to re-bake the layers after a repaint. */
  placed: { id: BuildingId; w: number; h: number };
}

/** Natural light pool used to punch holes in the night/evening wash. */
interface TownLight {
  x: number;
  y: number;
  radius: number;
  /** Warm glow under the cutout (campfire already draws its own). */
  warm: boolean;
}

/** Optional handoff when returning from Interior (or future scenes). */
export interface TownEnterData {
  spawnX?: number;
  spawnY?: number;
  /** Skip heal-on-return (used when leaving an interior, not Forest/Cave). */
  skipHeal?: boolean;
  /** A settler intro that was open when a soft reload restarted the town. */
  settlerResume?: { lines: string[]; index: number };
}

export class TownScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private prompt!: InteractPrompt;
  private portals!: Phaser.Physics.Arcade.StaticGroup;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private dialogue!: NpcDialogue;
  private restMenu!: RestMenu;
  private rustDialogue!: RustDialogue;
  private calDialogue!: CalDialogue;
  private barkeeperBoard!: BarkeeperBoard;
  private traderBoard!: TraderBoard;
  private stashBoard!: StashBoard;
  private smithBoard!: SmithBoard;
  private wantedBoard!: WantedBoard;
  private caveTorchPrompt!: CaveTorchPrompt;
  private caveFloorPicker!: CaveFloorPicker;
  private paintPicker!: PaintPicker;
  /** Ephemeral finish / morning Board (auto-clears — no permanent labels). */
  private beatBoard!: BeatBoard;
  private openingIntro!: OpeningIntro;
  private storyBeatPanel!: StoryBeatPanel;
  /** True while the opening caravan cutscene owns the player and Mae. */
  private introActive = false;
  private maeTween: Phaser.Tweens.Tween | null = null;
  /** placementId → wall/roof rects for live Georama paint. */
  private buildingArt = new Map<number, BuildingArt>();
  /** World anchor for the Wanted scrap board (no permanent label). */
  private wantedBoardPos = { x: 0, y: 0 };
  private cachePos = { x: 0, y: 0 };
  /** Name hovering over each stash while the player is near it. */
  private stashLabels = new Map<number, Phaser.GameObjects.Text>();
  /** The far-bank hermit (static) and his open talk panel. */
  private hermitSprite?: Phaser.GameObjects.Image;
  private hermitPanel: JrpgPanel | null = null;
  private cacheImage?: Phaser.GameObjects.Image;
  /** D9 fishing */
  private fishing = new FishingSession();
  private creekPos = { x: 0, y: 0 };
  /** The stream's painted layer; repainted when the drought ends. */
  private streamGfx?: Phaser.GameObjects.Graphics;
  /** True while the creek shows its dry bed (until the water tower stands). */
  private creekDrained = true;
  private nextDroughtCheck = 0;
  /** Next time a due story beat is checked while the town is idle. */
  private nextBeatCheckAt = 0;
  private bobber?: Phaser.GameObjects.Arc;
  private fishBang?: Phaser.GameObjects.Text;
  private mae!: TownNpc;
  /** Settled residents (barkeeper porch / Rust cabin) with Mae-parity routines. */
  private residents: TownResident[] = [];
  /** Resident families (spouse + kids) — data/families.ts. */
  private families: Array<{ def: FamilyDef; members: TownFamilyMember[] }> = [];
  /** One bottom panel per family member, created with the scene (UI cam). */
  private familyPanels = new Map<TownFamilyMember, JrpgPanel>();
  /** Open family line, if any. */
  private familyTalk: JrpgPanel | null = null;
  /** Houseless residents camped by the fire (data/campResidents.ts). */
  private campResidents: Array<{ def: CampResidentDef; member: TownFamilyMember }> = [];
  /** Open camp resident talk: panel and the lines still to show. */
  private campTalk: {
    panel: JrpgPanel;
    def: CampResidentDef;
    lines: string[];
    index: number;
    talk: CampTalk;
  } | null = null;
  /** Horse tied up after its caravan was dismantled (absent when none). */
  private tiedHorse: Phaser.GameObjects.Image | null = null;
  /** Arrival self-intro: panel and the lines still to show. */
  private settlerPanel: JrpgPanel | null = null;
  private settlerLines: string[] = [];
  private settlerIndex = 0;
  /** Intro carried over from before a soft reload; shown once menus are clear. */
  private settlerResume: { lines: string[]; index: number } | null = null;
  /** Worker silhouettes while a site is under construction. */
  private builders: Phaser.GameObjects.Image[] = [];
  /** Night campfire sleep mats / blankets / sleepers (no permanent labels). */
  private campSleepers: Phaser.GameObjects.GameObject[] = [];
  /**
   * Day↔Night camp/scaffold swap deferred while Rest/talk Boards are open.
   * Applied once menus close so soft-reload never kills mid-Board UI.
   */
  private pendingNightCampResync = false;
  /** Wagon + hitch + citizen during an active caravan arrival. */
  private arrivalWagon: Phaser.GameObjects.Container | null = null;
  private arrivalCitizen: Phaser.GameObjects.Image | null = null;
  private arrivalHorse: Phaser.GameObjects.Image | null = null;
  /**
   * Temporary name floats (Anders clarity) — follow sprites in update.
   * Delete with TempNameLabel.ts when permanent identity ships.
   */
  private tempNameFollowers: TempNameFollow[] = [];
  private enterData: TownEnterData = {};
  /** Ignore A briefly after returning from an interior (stops door bounce). */
  private actionUnlockAt = 0;
  /** Last construct toast time — avoid spamming every frame. */
  private lastConstructTickAt = 0;
  /** Night-hold toast once while parked waiting for Day. */
  private nightHoldHintShown = false;
  /** Parked wagons on site / behind (after arrival clears). */
  private parkedCaravans: Array<{
    placementId: number;
    wagon: Phaser.GameObjects.Container;
    horse: Phaser.GameObjects.Image;
    /** Invisible player collider covering wagon + horse. */
    body: Phaser.Physics.Arcade.Sprite;
  }> = [];
  /**
   * Soft-reload generation — bump to cancel pending reloadTownPreservePos
   * (e.g. begin-construction reload must not wipe a morning/finish Board).
   */
  private townReloadGen = 0;
  /**
   * D5: dual-layer strip + wash so period changes true-crossfade.
   * Colors never swap under the previous period’s alpha (no white flash).
   * No period chip / world title — DEBUG panel shows time if needed.
   */
  private stripTopLayers!: [
    Phaser.GameObjects.Rectangle,
    Phaser.GameObjects.Rectangle,
  ];
  private stripBottomLayers!: [
    Phaser.GameObjects.Rectangle,
    Phaser.GameObjects.Rectangle,
  ];
  /**
   * World-space wash RTs (dual-layer crossfade). Holes erased at light sources
   * so Night reads dark with warm pockets — not a flat full-map wash.
   */
  private washLayers!: [
    Phaser.GameObjects.RenderTexture,
    Phaser.GameObjects.RenderTexture,
  ];
  /** Soft warm circles at windows (campfire uses its own drawn glow). */
  private windowGlows: Phaser.GameObjects.Arc[] = [];
  /** Which dual-layer slot currently holds the visible period look. */
  private periodLayer = 0;
  private appliedPeriod: TownPeriod | null = null;
  /** Track moon so Night wash refreshes across multi-day phases (WES-99). */
  private appliedMoon: string | null = null;

  constructor() {
    super("Town");
  }

  init(data?: TownEnterData): void {
    this.enterData = data ?? {};
    this.settlerResume = data?.settlerResume ?? null;
    // Phaser reuses the scene instance — clear per-visit interaction state
    this.actionUnlockAt = 0;
  }

  create(): void {
    // A scene restart (town reload, door return) reuses this instance, so
    // panels left open by the last visit would still count as open menus and
    // lock movement. Their display objects are gone, so drop the references.
    this.settlerPanel = null;
    this.settlerLines = [];
    this.settlerIndex = 0;
    this.familyTalk = null;
    this.campTalk = null;
    // Passive town-return heal removed — rest only at a player-built campfire.
    // Returning from a door: brief lock so a held A doesn't re-enter
    this.actionUnlockAt = this.enterData.skipHeal ? this.time.now + 450 : 0;
    this.cameras.main.setBackgroundColor("#2a2118");

    this.walls = this.physics.add.staticGroup();
    this.portals = this.physics.add.staticGroup();

    // Ground
    for (let y = 0; y < mapH(); y++) {
      for (let x = 0; x < mapW(); x++) {
        const v = (x * 7 + y * 13 + ((x * y) % 5)) % 3;
        this.add.image(x * TILE + TILE / 2, y * TILE + TILE / 2, `jrpg-ground-${v}`);
      }
    }

    // Roads under buildings (rotation flips straight / corner art)
    for (const road of GameState.data.roads) {
      const px = road.gx * TILE + TILE / 2;
      const py = road.gy * TILE + TILE / 2;
      if (isSceneryId(road.roadId)) {
        const sc = SCENERY[road.roadId];
        // The school bell is drawn on the schoolhouse roof, not as its own piece
        if (road.roadId === "scenery_bell" && GameState.completedBuildings().includes("schoolhouse")) {
          continue;
        }
        this.add
          .image(px, py, sc.texture)
          .setDisplaySize(TILE - 2, TILE - 2)
          // Bridges lie over the water, so they sit above the stream paint
          .setDepth(road.roadId === "scenery_bridge" ? 3 : py / 1000);
        if (sc.blocks) {
          this.walls
            .create(px, py, "tile-wall")
            .setDisplaySize(TILE - 14, TILE - 14)
            .setVisible(false)
            .refreshBody();
        }
        continue;
      }
      const mask = this.roadMaskAt(road.gx, road.gy);
      this.add.image(px, py, `jrpg-roadm-${mask}`);
    }

    // Border fence
    for (let x = 0; x < mapW(); x++) {
      this.placeWall(x, 0);
      this.placeWall(x, mapH() - 1);
    }
    for (let y = 1; y < mapH() - 1; y++) {
      // The west fence has the Forest gate on one tile; that tile stays open.
      if (!isForestGateTile(0, y)) this.placeWall(0, y);
      this.placeWall(mapW() - 1, y);
    }
    // Winding stream from the ridge past town: water you can see, and walls you can't cross.
    this.drawStream();

    // Free-placed buildings (painted wall/roof blocks + door markers)
    // Temp short name floats — Anders clarity override (not ship polish banners)
    this.buildingArt.clear();
    this.tempNameFollowers = [];
    this.introActive = false;
    this.maeTween = null;
    for (const placed of GameState.data.placements) {
      const { w, h } = GameState.footprintFor(
        placed.buildingId,
        placed.rotation,
      );
      const cx = (placed.gx + w / 2) * TILE;
      const cy = (placed.gy + h / 2) * TILE;
      const tempName = TEMP_BUILDING_LABEL[placed.buildingId];
      // Float above footprint; taller buildings need a bit more lift
      const labelLift = -(h * TILE * 0.42 + 10);

      if (placed.buildingId === "campfire") {
        this.drawCampfireAt(cx, cy);
        placeTempNameLabel(this, cx, cy, tempName, -28);
        // Solid like other buildings: player and NPCs walk around the fire
        this.walls
          .create(cx, cy, "tile-plot")
          .setDisplaySize(w * TILE - 10, h * TILE - 10)
          .setVisible(false)
          .refreshBody();
        continue;
      }

      if (placed.buildingId === "caravan_pad") {
        this.drawCaravanPadAt(placed.gx, placed.gy, w, h, placed.rotation);
        placeTempNameLabel(this, cx, cy, tempName, labelLift);
        const body = this.walls
          .create(cx, cy, "tile-plot")
          .setDisplaySize(w * TILE - 10, h * TILE - 10)
          .setVisible(false)
          .refreshBody();
        void body;
        continue;
      }

      const phase = GameState.buildingPhaseOf(placed);
      const site = GameState.isConstructionSite(placed);
      const stakedOnly = phase === "site";
      const constructing = phase === "constructing";
      const upgrading = GameState.isUpgrading(placed.buildingId);
      const stage = placed.constructStage ?? 0;
      const tier2 =
        !site &&
        !upgrading &&
        GameState.buildingTierOf(placed) >= 2;
      // Stake: ghost of finished landmark. Constructing: staged scaffold fill.
      // Upgrades keep the solid landmark + scaffold overlay (benefits stay on).
      // No permanent name tags.
      const wallAlpha = stakedOnly
        ? 0.22
        : constructing
          ? stage === 0
            ? 0.18
            : stage === 1
              ? 0.58
              : 0.82
          : 1;
      const roofAlpha = stakedOnly
        ? 0.28
        : constructing
          ? stage === 0
            ? 0
            : stage === 1
              ? 0.2
              : 0.88
          : 1;
      const stroke = stakedOnly
        ? 0xc4a574
        : site || upgrading
          ? 0xe8a050
          : tier2
            ? 0xd4a84a
            : 0xf0d9b5;
      const colors = resolveBuildingColors(placed.buildingId, placed.paintId);
      const bw = w * TILE - 8;
      const bh = h * TILE - 8;
      const tex = makeBuildingTextures(
        this,
        placed.buildingId,
        bw,
        bh,
        colors.wall,
        colors.roof,
        placed.buildingId === "schoolhouse" ? GameState.buildingArtTier(placed) : tier2 ? 2 : 1,
      );
      // Bottom-align so a building's base sits on its footprint's lower edge.
      const by = cy + bh / 2 - tex.heightPx / 2;
      const wall = this.add
        .image(cx, by, tex.wallKey)
        .setAlpha(wallAlpha)
        .setDepth(3);
      const roof = this.add
        .image(cx, by, tex.roofKey)
        .setAlpha(roofAlpha)
        .setDepth(4)
        .setVisible(roofAlpha > 0.01);
      void stroke;
      this.buildingArt.set(placed.id, {
        wall,
        roof,
        placed: { id: placed.buildingId, w: bw, h: bh },
      });

      if (stakedOnly) {
        // Ghost preview of the finished place — stake reward beat (no text tag)
        this.drawStakeGhost(cx, cy, w, h, wall, roof);
      } else if (constructing && !upgrading) {
        // Western building site: same phased art for every building
        wall.setVisible(false);
        roof.setVisible(false);
        const siteArt = makeConstructionTexture(this, stage, bw, bh);
        this.add
          .image(cx, cy + bh / 2 - siteArt.heightPx / 2, siteArt.key)
          .setDepth(4);
      } else if (upgrading) {
        this.drawScaffoldExtras(cx, cy, w, h, stage);
      } else if (GameState.isEnterableNow(placed)) {
        // Door mark follows rotation (catalog south at 0°) — floating A when in range
        const door = doorWorldMark(
          placed.gx,
          placed.gy,
          w,
          h,
          placed.rotation,
        );
        this.add
          .image(
            door.x,
            door.y,
            door.slabW > door.slabH ? "jrpg-door-h" : "jrpg-door-v",
          )
          .setDepth(5);
      }

      if (!stakedOnly && !constructing && !upgrading) {
        this.placeBuildingSign(placed.buildingId, placed.gx, placed.gy, w, h, placed.rotation);
      }

      // A2 Tier-2: brass peak accent only — no letter / "T2" labels
      if (tier2) {
        this.drawTier2Accent(cx, cy, w, h);
      }

      placeTempNameLabel(this, cx, cy, tempName, labelLift);

      // One collider body covering the whole footprint
      const body = this.walls
        .create(cx, cy, "tile-plot")
        .setDisplaySize(w * TILE - 10, h * TILE - 10)
        .setVisible(false)
        .refreshBody();
      void body;
    }

    // D5: sky strip + wash (+ local light cutouts) so Day/Evening/Night is felt
    this.createPeriodOverlay();
    this.refreshPeriodChrome(true);

    // Icon gates — Forest + Cave only (Build is NPC-driven now)
    this.makePortal(FOREST_GATE.gx, FOREST_GATE.gy, "forest", 0x5a8f4a, "icon-forest", -Math.PI / 2);
    this.makePortal(5, 1, "cave", 0x8b3a2a, "icon-cave");

    // D6 Wanted scrap board — silhouette prop near Cave (no world text label)
    this.placeWantedBoard();
    this.placeProspectorCache();
    this.placeHermit();
    this.placeStashLabels();
    this.placeFishingCreek();

    // Immigrant wants v1 — porch lantern prop (no catalog / no label)
    this.placePorchLantern();
    this.placeRustPorchStool();
    // Want-zone glow: BuildScene only (kickoff / Anders 2026-12-04) — not Town walk

    // Mae: outdoors by day; evenings/nights she sleeps by the campfire
    this.mae = new TownNpc(this);
    this.attachTempFollowLabel(this.mae.sprite, "Mae", -40);
    this.spawnSettledResidents();
    this.spawnFamilies();
    this.spawnCampResidents();
    this.spawnConstructionWorkers();
    if (isBedSleepPeriod(getTownPeriod())) this.ensureMaeCampfireAtDusk();
    this.spawnNightCampSleepers();
    this.spawnArrivalActors();
    this.spawnParkedCaravans();

    const spawn = this.resolveSpawn();
    this.player = new Player(this, spawn.x, spawn.y);
    registerTownActor(this.player, "player");
    this.attachTempFollowLabel(this.player, "You", -40);
    this.physics.add.collider(this.player, this.walls, (_p, wall) => {
      const w = wall as Phaser.GameObjects.GameObject;
      if (w.getData?.("edge") && this.time.now > this.edgeHintUntil) {
        this.edgeHintUntil = this.time.now + 5000;
        this.hud.flash(
          "There's nothing but desert out there, best not go this way.",
          3000,
        );
      }
    });

    this.controls = new TouchControls(this);
    // No idle banner / period chip / scene title — HP, pack, DEBUG, A only
    this.hud = new Hud(this, "");
    this.prompt = new InteractPrompt(this);
    this.prompt.bindControls(this.controls);
    this.controls.bindPlayer(() => ({ x: this.player.x, y: this.player.y }));
    this.dialogue = new NpcDialogue(this);
    this.restMenu = new RestMenu(this);
    this.rustDialogue = new RustDialogue(this);
    this.calDialogue = new CalDialogue(this);
    this.barkeeperBoard = new BarkeeperBoard(this);
    this.traderBoard = new TraderBoard(this);
    this.stashBoard = new StashBoard(this);
    this.smithBoard = new SmithBoard(this);
    this.wantedBoard = new WantedBoard(this);
    this.caveTorchPrompt = new CaveTorchPrompt(this);
    this.caveFloorPicker = new CaveFloorPicker(this);
    this.paintPicker = new PaintPicker(this);
    this.beatBoard = new BeatBoard(this);
    this.openingIntro = new OpeningIntro(this);
    this.storyBeatPanel = new StoryBeatPanel(this);
    // Once per new save: a fresh town (nothing built) that has not seen the arrival yet.
    if (this.isFreshTown() && GameState.consumeSceneIntro(OPENING_INTRO_KEY)) {
      this.introActive = true;
      this.player.setVisible(false);
      this.mae.setIntroHidden(true);
      this.time.delayedCall(350, () => this.playOpeningCutscene());
    }

    const landNotice = GameState.consumeLandNotice();
    if (landNotice) this.time.delayedCall(900, () => this.hud.flash(landNotice, 4200));
    this.cameras.main.setBounds(0, 0, mapW() * TILE, mapH() * TILE);
    // Cover tall phones + UI camera so tiles fill under sharp A/HUD (no brown dock).
    coverWorldCamera(this, mapW() * TILE, mapH() * TILE, () => this.player);
    classifyUiLayer(this);
    this.physics.world.setBounds(0, 0, mapW() * TILE, mapH() * TILE);

    // Short toast only (auto-clears) — never a permanent Stick-to-move banner
    if (!this.enterData.skipHeal) {
      const tut = GameState.data.tutorial;
      if (
        tut.firstForestReturn &&
        !tut.coachReturnMae &&
        !GameState.hasCampfire()
      ) {
        this.hud.flash("Talk to Mae to build a campfire");
      }
    }

    // WES-87: soft prosperity sync on town enter — Board-only, optional tier toast
    const prosper = GameState.recomputeProsperity({ persist: true });
    if (prosper.toasts.length > 0) {
      this.time.delayedCall(550, () => {
        this.hud.flash(prosper.toasts[0]!);
      });
    }

    // Story beat cutscene: one per beat, after the town settles in
    this.time.delayedCall(1400, () => this.maybeShowStoryBeat());

    // Build feedback: a building just placed settles in with a short squash
    const placedId = GameState.takeRecentPlacement();
    if (placedId !== null) {
      this.time.delayedCall(120, () => this.squashBuildingIn(placedId));
    }

    // Cave trip summary: shown once after coming back from the Cave
    const caveRun = GameState.takeCaveRunSummary();
    const caveLines = caveRun ? caveRunSummaryLines(caveRun) : [];
    if (caveLines.length > 0) {
      this.time.delayedCall(1800, () => {
        if (this.openingIntro.isOpen() || this.storyBeatPanel.isOpen()) return;
        this.storyBeatPanel.show(
          {
            id: "cave_run_summary",
            title: "Back from the Cave",
            lines: caveLines,
            when: () => false,
          },
          () => {},
        );
      });
    }

    // Where things stand: goal + story so far, once per new beat or milestone.
    // Waits behind the Cave summary, so it never stacks on top of it.
    if (GameState.journalIsNew() && GameState.journal().soFar.length > 0) {
      this.time.delayedCall(caveLines.length > 0 ? 5600 : 1800, () => {
        if (this.openingIntro.isOpen() || this.storyBeatPanel.isOpen()) return;
        const j = GameState.journal();
        GameState.markJournalShown();
        this.storyBeatPanel.show(
          {
            id: "journal",
            title: "Where things stand",
            lines: [j.goal, `So far: ${j.soFar.join(" · ")}`],
            when: () => false,
          },
          () => {},
        );
      });
    }

    // Roads matter: once-per-period Mae tip + comfort heal when landmarks share roads
    this.queueRoadsMatterPayoff(700);

    // Lure C: tick day-aware construction + start ready jobs
    this.time.delayedCall(400, () => this.syncLureConstruction(true));

    // No wind bed in town: the filtered-noise gusts read as ocean waves under the music.
    GameAudio.stopAmbience();
    GameAudio.playMusic("town");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      GameAudio.stopAmbience();
    });
  }

  /** Phone-readable Tier-2 brass peak (no text labels). */
  private drawTier2Accent(
    cx: number,
    cy: number,
    w: number,
    h: number,
  ): void {
    this.add
      .rectangle(cx, cy - h * TILE * 0.32, w * TILE - 16, 6, 0xd4a84a, 0.95)
      .setDepth(4);
    this.add
      .rectangle(cx, cy - h * TILE * 0.22, Math.min(14, w * TILE * 0.3), 8, 0xb88840, 0.9)
      .setDepth(4);
  }

  /**
   * Stake beat: translucent finished silhouette + breathing outline.
   * Phone must read “this is what will rise here” without a name tag.
   */
  private drawStakeGhost(
    cx: number,
    cy: number,
    w: number,
    h: number,
    wall: Phaser.GameObjects.Image,
    roof: Phaser.GameObjects.Image,
  ): void {
    const bw = w * TILE - 8;
    const bh = h * TILE - 8;
    const outline = this.add
      .rectangle(cx, cy, bw + 4, bh + 4)
      .setStrokeStyle(2, 0xe8a050, 0.55)
      .setFillStyle()
      .setDepth(5);
    // Soft breath so the ghost reads as “promised building,” not a dead stub
    this.tweens.add({
      targets: wall,
      alpha: { from: 0.18, to: 0.34 },
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.tweens.add({
      targets: roof,
      alpha: { from: 0.22, to: 0.4 },
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.tweens.add({
      targets: outline,
      alpha: { from: 0.45, to: 0.95 },
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    // Corner stakes — site markers (no letter / name)
    const hw = bw / 2 - 2;
    const hh = bh / 2 - 2;
    for (const [ox, oy] of [
      [-hw, -hh],
      [hw, -hh],
      [-hw, hh],
      [hw, hh],
    ] as const) {
      this.add
        .rectangle(cx + ox, cy + oy, 7, 7, 0xe8a050, 0.95)
        .setDepth(6);
    }
  }

  /**
   * Constructing / upgrade scaffold extras — stages must read apart on phone.
   * Stage 0 frame → 1 boarded walls → 2 roof peak. No text labels.
   */
  private drawScaffoldExtras(
    cx: number,
    cy: number,
    w: number,
    h: number,
    stage: number,
  ): void {
    const bw = w * TILE - 8;
    const bh = h * TILE - 8;
    this.add
      .rectangle(cx, cy, bw - 10, bh - 10)
      .setStrokeStyle(1, 0xc4a574, 0.85)
      .setFillStyle()
      .setDepth(3);
    const hw = bw / 2 - 3;
    const hh = bh / 2 - 3;
    for (const [ox, oy] of [
      [-hw, -hh],
      [hw, -hh],
      [-hw, hh],
      [hw, hh],
    ] as const) {
      // Tall posts read better than tiny squares at stage 0
      const postH = stage === 0 ? 14 : 8;
      this.add
        .rectangle(cx + ox, cy + oy, 6, postH, 0xe8a050, 0.95)
        .setDepth(4);
    }
    if (stage === 0) {
      // Cross-brace frame (not an ╳ letter tag — geometric braces)
      const brace = this.add.graphics().setDepth(4);
      brace.lineStyle(3, 0xe8a050, 0.9);
      const inset = 10;
      brace.lineBetween(cx - hw + inset, cy - hh + inset, cx + hw - inset, cy + hh - inset);
      brace.lineBetween(cx + hw - inset, cy - hh + inset, cx - hw + inset, cy + hh - inset);
    } else if (stage === 1) {
      // Boarded walls — denser planks + mid rail
      for (const oy of [-14, -5, 4, 13]) {
        this.add
          .rectangle(cx, cy + oy, bw - 16, 5, 0xc4a574, 0.78)
          .setDepth(4);
      }
      this.add
        .rectangle(cx, cy, 4, bh - 18, 0xe8a050, 0.7)
        .setDepth(4);
    } else {
      // Roof / sign silhouette — peak + ridge clearly denser than stage 1
      this.add
        .rectangle(cx, cy - h * TILE * 0.3, bw - 6, 10, 0xe8a050, 0.95)
        .setDepth(5);
      this.add
        .rectangle(cx, cy - h * TILE * 0.2, Math.min(20, bw * 0.4), 12, 0xc45a28, 0.95)
        .setDepth(5);
      // Remaining scaffold poles peek at corners
      for (const [ox, oy] of [
        [-hw, -hh],
        [hw, -hh],
      ] as const) {
        this.add
          .rectangle(cx + ox, cy + oy - 4, 5, 16, 0xc4a574, 0.75)
          .setDepth(4);
      }
    }
  }

  private spawnSettledResidents(): void {
    this.residents = [];
    for (const recipe of GameState.settledResidentRecipes()) {
      // Regulars: only after cabin home — Day porch; Eve+Night bed at home
      if (recipe.id === RUST_LURE.id) {
        if (!GameState.isRustSettled()) continue;
        // Anchors / radii / textures come from npcRoutines (WES-89 / WES-144)
        this.pushResidentWithLabel(recipe.id, recipe.specialistName);
        continue;
      }
      // WES-100: second Regular — same home-before-citizen gate
      if (recipe.id === CAL_LURE.id) {
        if (!GameState.isCalSettled()) continue;
        this.pushResidentWithLabel(recipe.id, recipe.specialistName);
        continue;
      }
      // Workplace ops + scout: schedule from npcRoutines job table
      this.pushResidentWithLabel(recipe.id, recipe.specialistName);
    }
    // Scout may be marked settled via Watchtower debug without ACTIVE_LURES
    if (
      GameState.isSpecialistSettled(SCOUT_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(SCOUT_LURE.id) &&
      GameState.completedBuildings().includes("watchtower") &&
      !this.residents.some((r) => r.recipeId === SCOUT_LURE.id)
    ) {
      this.pushResidentWithLabel(SCOUT_LURE.id, SCOUT_LURE.specialistName);
    }
  }

  private pushResidentWithLabel(recipeId: string, name: string): void {
    const resident = new TownResident(this, { recipeId });
    this.residents.push(resident);
    this.attachTempFollowLabel(resident.sprite, name, -40);
  }

  /**
   * World sprites created after create()'s classifyUiLayer keep cameraFilter=0
   * and draw on the UI cam too (zoom 1, scroll 0) — Anders "tiny duplicate"
   * outdoor Barkeeper/Smith ghosts near the NW edge / wagon. Re-tag world vs UI.
   */
  private markTownWorldLayer(): void {
    if (!this.cameras.getCamera("ui")) return;
    classifyUiLayer(this);
  }

  /** Temp clarity tag that tracks a moving sprite (NPC / site worker / you). */
  private attachTempFollowLabel(
    target: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
    name: string,
    offsetY = -40,
  ): void {
    const label = makeTempNameLabel(this, target.x, target.y + offsetY, name);
    // Mid-game attaches (arrival / night camp) must not land on the UI cam.
    if (this.cameras.getCamera("ui")) {
      asWorld(this, target);
      asWorld(this, label);
    }
    this.tempNameFollowers.push({ label, target, offsetY });
  }

  private spawnConstructionWorkers(): void {
    this.builders = [];
    // Night: nobody on scaffolds — crew sleeps at the campfire ring
    if (getTownPeriod() === "night") return;
    for (const job of GameState.data.lure.jobs) {
      const site = GameState.data.placements.find(
        (p) => p.id === job.placementId,
      );
      if (!site) continue;

      const isUpgrade =
        job.kind === "upgrade" || isUpgradeRecipeId(job.recipeId);
      const upgrade = isUpgrade ? upgradeById(job.recipeId) : null;
      const recipe = !isUpgrade ? lureById(job.recipeId) : null;
      if (!upgrade && !recipe) continue;

      const { w, h } = GameState.footprintFor(site.buildingId, site.rotation);
      // Stand on a walkable porch/south tile — never inside a footprint (WES-129)
      const preferGx = site.gx + Math.floor((w - 1) / 2);
      const preferGy = site.gy + h;
      const stand =
        nearestTownWalkableTile(preferGx, preferGy) ??
        nearestTownWalkableTile(
          Math.floor(site.gx + w / 2),
          Math.floor(site.gy + h / 2),
        );
      const cx = stand
        ? (stand.gx + 0.5) * TILE
        : (site.gx + w / 2) * TILE;
      const cy = stand
        ? (stand.gy + 0.5) * TILE
        : (site.gy + h) * TILE + 6;
      const specialist =
        upgrade?.specialistName ?? recipe?.specialistName ?? "Builder";
      const smithWork =
        specialist === "Smith" || recipe?.id === SMITH_LURE.id;
      const traderWork =
        specialist === "Trader" || recipe?.id === TRADER_LURE.id;
      const scoutWork = specialist === "Scout";
      const rustWork = specialist === "Rust" || recipe?.id === RUST_LURE.id;
      const calWork = specialist === "Cal" || recipe?.id === CAL_LURE.id;
      const tex = smithWork
        ? "npc-smith"
        : traderWork
          ? "npc-trader"
          : rustWork
            ? "npc-rust"
            : calWork
              ? "npc-cal"
              : "npc-builder";
      const tint = smithWork
        ? 0x8a6a48
        : traderWork
          ? 0x8a7048
          : scoutWork
            ? 0x6a7a48
            : calWork
              ? 0xa87858
              : 0x8a5a38;
      // Site worker is the sole specialist presence while the job runs
      // (settled outdoor/indoor sprites skip when isSpecialistBusyOnJob).
      // Full outdoor size on porch/south edge — never a mini inside the footprint.
      const worker = this.add
        .image(cx, cy, tex)
        .setDisplaySize(40, 52)
        .setDepth(12)
        .setTint(tint);
      // Face the building and hammer: the hammer swings from the shoulder in
      // short beats, the body dips on each strike, with a small dust puff.
      worker.setTexture(charFrameKey(tex, "up", 0));
      const hammer = this.add
        .image(cx + 11, cy - 4, "jrpg-hammer")
        .setOrigin(0.5, 1)
        .setDepth(13)
        .setAngle(-70);
      const swing = this.tweens.add({
        targets: hammer,
        angle: 25,
        duration: 220,
        ease: "Cubic.easeIn",
        yoyo: true,
        hold: 60,
        repeat: -1,
        repeatDelay: 420,
        onYoyo: () => {
          if (!worker.active) return;
          worker.setY(cy + 1);
          const puff = this.add
            .circle(cx + 14, cy - 14, 2, 0xdcbb7c, 0.8)
            .setDepth(13);
          this.tweens.add({
            targets: puff,
            y: puff.y - 8,
            alpha: 0,
            duration: 380,
            onComplete: () => puff.destroy(),
          });
        },
        onRepeat: () => worker.active && worker.setY(cy),
      });
      worker.once("destroy", () => {
        swing.stop();
        hammer.destroy();
      });
      this.builders.push(worker);
      registerTownActor(worker, "npc");
      this.attachTempFollowLabel(worker, specialist, -38);
    }
  }

  /**
   * Night campfire sleep — mats + blankets + sleeper silhouettes.
   * Only residents without a finished home building + generic builders.
   * Anyone with a Saloon / Workshop / Post / Tower / cabin sleeps in that
   * building's back room instead (Interior scene).
   * Floating A Rest unchanged.
   */
  private spawnNightCampSleepers(): void {
    for (const g of this.campSleepers) g.destroy();
    this.campSleepers = [];
    if (getTownPeriod() !== "night") return;
    const fire = GameState.campfirePlacement();
    if (!fire) return;

    const cx = (fire.gx + 0.5) * TILE;
    const cy = (fire.gy + 0.5) * TILE;

    type Sleeper = { name: string; tex: string; tint?: number };
    const sleepers: Sleeper[] = [];
    const seen = new Set<string>();

    const push = (name: string, tex: string, tint?: number, key?: string) => {
      const id = key ?? name;
      if (seen.has(id)) return;
      seen.add(id);
      sleepers.push({ name, tex, tint });
    };

    // Houseless Mae sleeps by the fire; with a house she sleeps inside
    if (!GameState.completedBuildings().includes("maes_hut")) {
      push("Mae", "npc-mae", undefined, "mae");
    }

    /** Residents with a finished home building sleep in its back room, not here. */
    const skipsHomeBed = (recipeId: string): boolean => {
      const home = homeBuildingForRecipe(recipeId);
      return !!home && GameState.completedBuildings().includes(home);
    };

    // Construction crew first (would otherwise be on scaffolds)
    // Anyone on a site job sleeps by the fire, even if their own building is
    // finished (e.g. Smith upgrading the Workshop): they are away from home.
    for (const job of GameState.data.lure.jobs) {
      const isUpgrade =
        job.kind === "upgrade" || isUpgradeRecipeId(job.recipeId);
      const upgrade = isUpgrade ? upgradeById(job.recipeId) : null;
      const recipe = !isUpgrade ? lureById(job.recipeId) : null;
      const specialist =
        upgrade?.specialistName ?? recipe?.specialistName ?? "Builder";
      const smithWork =
        specialist === "Smith" || recipe?.id === SMITH_LURE.id;
      const traderWork =
        specialist === "Trader" || recipe?.id === TRADER_LURE.id;
      const tex = smithWork
        ? "npc-smith"
        : traderWork
          ? "npc-trader"
          : specialist === "Rust"
            ? "npc-rust"
            : specialist === "Cal"
              ? "npc-cal"
              : "npc-builder";
      const tint = smithWork
        ? 0x8a6a48
        : traderWork
          ? 0x8a7048
          : 0x8a5a38;
      push(specialist, tex, tint, job.recipeId);
    }

    // Settled specialists not already listed — unhoused only (ops / scout)
    for (const recipe of GameState.settledResidentRecipes()) {
      if (GameState.isSpecialistBusyOnJob(recipe.id)) continue;
      if (skipsHomeBed(recipe.id)) continue;
      if (recipe.id === RUST_LURE.id && !GameState.isRustSettled()) continue;
      if (recipe.id === CAL_LURE.id && !GameState.isCalSettled()) continue;
      const routineTex =
        recipe.id === SMITH_LURE.id
          ? "npc-smith"
          : recipe.id === TRADER_LURE.id
            ? "npc-trader"
            : recipe.id === RUST_LURE.id
              ? "npc-rust"
              : recipe.id === CAL_LURE.id
                ? "npc-cal"
                : "npc-builder";
      push(recipe.specialistName, routineTex, undefined, recipe.id);
    }
    if (
      GameState.isSpecialistSettled(SCOUT_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(SCOUT_LURE.id) &&
      GameState.completedBuildings().includes("watchtower") &&
      !skipsHomeBed(SCOUT_LURE.id)
    ) {
      push(SCOUT_LURE.specialistName, "npc-builder", 0x6a7a48, SCOUT_LURE.id);
    }

    if (sleepers.length === 0) return;

    // Ring around the fire — readable on 390 without crowding Rest A
    const radius = 42 + Math.min(sleepers.length, 4) * 4;
    sleepers.forEach((s, i) => {
      const angle = -Math.PI / 2 + (i / sleepers.length) * Math.PI * 2;
      const sx = cx + Math.cos(angle) * radius;
      const sy = cy + Math.sin(angle) * radius * 0.72;

      // Camping mat — cooler/darker so bedroll reads under firelight
      const mat = this.add
        .ellipse(sx, sy + 6, 30, 15, 0x3a3228, 0.95)
        .setStrokeStyle(1, 0x1a1410, 0.85)
        .setDepth(5);
      this.campSleepers.push(mat);

      // Blanket — cooler slate-blue fold over warm mat (mat-under-blanket read)
      const blanket = this.add
        .ellipse(sx, sy + 2, 24, 11, 0x4a5a6a, 0.95)
        .setDepth(5);
      this.campSleepers.push(blanket);
      const fold = this.add
        .ellipse(sx + 2, sy, 17, 7, 0x7a8a9a, 0.9)
        .setDepth(5);
      this.campSleepers.push(fold);
      // Light bedroll stripe for 390 contrast
      const stripe = this.add
        .ellipse(sx - 3, sy + 1, 10, 3, 0xc4d0dc, 0.75)
        .setDepth(5);
      this.campSleepers.push(stripe);

      // Sleeper silhouette (sideways / tucked)
      const body = this.add
        .image(sx, sy - 2, s.tex)
        .setDisplaySize(30, 22)
        .setAngle(72 + (i % 2 === 0 ? -8 : 8))
        .setDepth(6)
        .setAlpha(0.92);
      if (s.tint != null) body.setTint(s.tint);
      this.campSleepers.push(body);
      this.attachTempFollowLabel(body, s.name, -22);
    });
  }

  /**
   * Swap scaffold workers ↔ campfire sleep mats without a full Town restart.
   * Safe while Rest/talk Boards are closed — used on Day↔Night chrome flips.
   */
  private resyncNightCampVisuals(): void {
    // Drop old builder labels + sprites
    const builderSet = new Set(this.builders);
    this.tempNameFollowers = this.tempNameFollowers.filter((f) => {
      if (builderSet.has(f.target as Phaser.GameObjects.Image)) {
        f.label.destroy();
        return false;
      }
      return true;
    });
    for (const b of this.builders) b.destroy();
    this.builders = [];

    // Drop camp sleeper art + any floats that tracked them
    const sleeperSet = new Set(
      this.campSleepers.filter(
        (g): g is Phaser.GameObjects.Image =>
          g instanceof Phaser.GameObjects.Image,
      ),
    );
    this.tempNameFollowers = this.tempNameFollowers.filter((f) => {
      if (sleeperSet.has(f.target as Phaser.GameObjects.Image)) {
        f.label.destroy();
        return false;
      }
      return true;
    });
    for (const g of this.campSleepers) g.destroy();
    this.campSleepers = [];

    this.spawnConstructionWorkers();
    this.spawnNightCampSleepers();
    this.pendingNightCampResync = false;
    // Workers / sleepers / labels were added after create() classify
    this.markTownWorldLayer();
  }

  /**
   * Opening: the player's own caravan rolls in (driver wagon sprite), stops,
   * the player steps off, then Mae walks up while her lines play. Then the
   * wagon rolls on out of town. Skip drops straight to the town.
   */
  private playOpeningCutscene(): void {
    const px = this.player.x;
    const py = this.player.y;
    const worldW = mapW() * TILE;
    const startX = Math.max(40, px - 340);
    const stopX = px - 40;
    const wagon = this.add
      .image(startX, py + 8, "jrpg-wagon-driver")
      .setDepth(14);
    const horse = this.add
      .image(startX + 34, py + 12, "jrpg-horse")
      .setDepth(13);
    this.markTownWorldLayer();
    this.cameras.main.centerOn(px, py);

    let skipped = false;
    const follow = () => {
      horse.setPosition(wagon.x + 34, wagon.y + 4 + (Math.sin(this.time.now / 90) > 0 ? 0 : 1));
    };
    const leave = () => {
      this.introActive = false;
      this.player.setVisible(true);
      this.mae.setIntroHidden(false);
      this.mae.setPaused(false);
      this.tweens.add({
        targets: wagon,
        x: Math.min(worldW + 80, wagon.x + 420),
        duration: 2200,
        ease: "Sine.easeIn",
        onUpdate: follow,
        onComplete: () => {
          wagon.destroy();
          horse.destroy();
        },
      });
    };
    const roll = this.tweens.add({
      targets: wagon,
      x: stopX,
      duration: 3200,
      ease: "Sine.easeOut",
      onUpdate: follow,
      onComplete: () => {
        if (skipped) return;
        // Player steps down from the seat, then the talk starts.
        this.player.setPosition(wagon.x + 8, wagon.y - 6).setVisible(true);
        this.tweens.add({
          targets: this.player,
          x: px + 34,
          y: py + 16,
          duration: 700,
          onComplete: () => {
            if (skipped) return;
            this.openingIntro.show(
              () => {
                skipped = true;
                this.maeTween?.stop();
                leave();
              },
              (i) => {
                if (i !== 1 || this.maeTween) return;
                // Mae walks in from the east while the narrator speaks.
                const mx = Math.min(worldW - 40, px + 300);
                this.mae.setIntroHidden(false);
                this.mae.sprite.setPosition(mx, py + 16).setVisible(true);
                this.mae.setPaused(true);
                this.maeTween = this.tweens.add({
                  targets: this.mae.sprite,
                  x: px + 78,
                  y: py + 16,
                  duration: 2600,
                  ease: "Sine.easeOut",
                });
              },
            );
          },
        });
      },
    });
    void roll;
  }

  private isFreshTown(): boolean {
    return GameState.data.placements.length === 0;
  }

  private townMenusOpen(): boolean {
    return (
      this.familyTalk !== null ||
      this.campTalk !== null ||
      this.hermitPanel !== null ||
      this.settlerPanel !== null ||
      this.dialogue.isOpen() ||
      this.restMenu.isOpen() ||
      this.rustDialogue.isOpen() ||
      this.calDialogue.isOpen() ||
      this.barkeeperBoard.isOpen() ||
      this.traderBoard.isOpen() ||
      this.stashBoard.isOpen() ||
      this.smithBoard.isOpen() ||
      this.wantedBoard.isOpen() ||
      this.caveTorchPrompt.isOpen() ||
      this.paintPicker.isOpen() ||
      this.beatBoard.isOpen() ||
      this.openingIntro.isOpen() ||
      this.storyBeatPanel.isOpen() ||
      this.caveFloorPicker.isOpen() ||
      this.introActive ||
      this.hud.isCraftOpen()
    );
  }

  /**
   * Day-aware construction: start arrival → construct → tick stages/finish.
   * Progress keeps going while the player is away (finish toast on return).
   * Night: jobs freeze; camp sleepers show instead of scaffold workers.
   */
  /**
   * Soft roads-matter payoff — Mae tip + once-per-period +5 HP when linked.
   * Staggered so it doesn't stack under prosperity / enter toasts.
   */
  /** Play the next story beat cutscene, if one is due and nothing else is open. */
  private maybeShowStoryBeat(): void {
    if (this.openingIntro.isOpen() || this.storyBeatPanel.isOpen()) return;
    const beat = GameState.nextStoryBeat();
    if (!beat) {
      // After the canyon beat, Mae's one-time tip points at the old mine
      const tip = GameState.takeMaeCanyonMineTip();
      if (tip) this.hud.flash(tip, 3200);
      const stashTip = GameState.takeMaeStashTip();
      if (stashTip) this.hud.flash(stashTip, 3600);
      return;
    }
    this.storyBeatPanel.show(beat, () => GameState.markStoryBeatSeen(beat.id));
  }

  private queueRoadsMatterPayoff(delayMs: number): void {
    this.time.delayedCall(delayMs, () => {
      const payoff = GameState.tryRoadsMatterPayoff();
      if (payoff.healToast) {
        this.hud.flash(payoff.healToast);
      }
      if (payoff.tipToast) {
        const tipDelay = payoff.healToast ? 2400 : 0;
        this.time.delayedCall(tipDelay, () => {
          this.hud.flash(payoff.tipToast!, 3200);
        });
      }
    });
  }

  private syncLureConstruction(fromEnter: boolean): void {
    if (
      this.dialogue.isOpen() ||
      this.restMenu.isOpen() ||
      this.rustDialogue.isOpen() ||
      this.calDialogue.isOpen() ||
      this.barkeeperBoard.isOpen() ||
      this.traderBoard.isOpen() ||
      this.stashBoard.isOpen() ||
      this.smithBoard.isOpen() ||
      this.beatBoard.isOpen()
    ) {
      this.time.delayedCall(400, () => this.syncLureConstruction(fromEnter));
      return;
    }

    // Active caravan — advance path / Night hold / start construct at site
    if (GameState.activeArrival()) {
      const arrivalRecipeId = GameState.activeArrival()?.recipeId;
      const result = GameState.tickLureArrival();
      if (result.holdingNight && !this.nightHoldHintShown) {
        this.nightHoldHintShown = true;
        this.hud.flash(
          GameState.hasCampfire()
            ? "Everyone is asleep. Building resumes in the morning."
            : "The wagon is parked for the night. Building resumes in the morning.",
        );
        // Night camp sleepers pick up construction crew once jobs exist;
        // arrival hold keeps them at site until Day — soft reload for camp art
        this.scheduleTownReload(600);
      }
      if (result.startedConstruct) {
        queueSettlerIntro(arrivalRecipeId ?? "");
        if (result.toast) this.hud.flash(result.toast);
        playWorldBeatBurst(this, this.player.x, this.player.y - 20);
        // Arrival save cleared — drop dual-cam citizen/wagon now; park owns the cart
        this.clearArrivalActors();
        this.spawnParkedCaravans();
        this.scheduleTownReload(500);
        return;
      }
      if (result.toast && fromEnter) this.hud.flash(result.toast);
      return;
    }

    // Ready lure → start caravan arrival (no pad — WES-108)
    const ready = firstReadyLure();
    if (ready?.site) {
      const err = GameState.beginLureArrival(ready.recipe);
      if (!err) {
        this.hud.flash(
          `${ready.recipe.specialistName} is arriving in Dustwell…`,
        );
        const pos = this.buildingWorldPos(ready.site);
        playWorldBeatBurst(this, pos.x, pos.y, 0xc4a574);
        this.spawnArrivalActors();
        const entry = this.arrivalWagon?.getData("entry") as
          | { x: number; y: number }
          | undefined;
        if (entry) {
          softNudgeThenFollow(this, entry, this.player);
        }
        // spawnArrivalActors runs mid-visit — retag so UI cam doesn't ghost minis
        this.markTownWorldLayer();
        return;
      }
      if (fromEnter) this.hud.flash(err);
    }

    GameState.tickCaravanParks();
    this.syncParkedCaravanVisuals();

    const toasts = GameState.tickLureConstruction();
    // A caravan came apart for boards: puff of dust, toast, horse moves to its spot
    const flair = GameState.takeDismantleFlair();
    if (flair) {
      const center = siteParkWorld(flair.gx, flair.gy, flair.w, flair.h);
      playWorldBeatBurst(this, center.x, center.y, 0xc4a574);
      this.hud.flash(flair.toast, 3200);
      this.spawnTiedHorse({ x: center.x + 34, y: center.y + 4 });
    }
    if (toasts.length === 0) return;

    const finished = toasts.filter((t) => GameState.isFinishToast(t));
    const stages = toasts.filter((t) => !GameState.isFinishToast(t));

    for (const t of stages) this.hud.flash(t);
    if (stages.length > 0) {
      playWorldBeatBurst(this, this.player.x, this.player.y - 20, 0xc4a574);
    }

    if (finished.length > 0) {
      this.cancelPendingTownReloads();
      playWorldBeatBurst(this, this.player.x, this.player.y - 24);
      this.beatBoard.show({
        title: "OPEN",
        lines: finished,
        holdMs: 2800,
        celebrate: true,
      });
      // Behind-park move starts in finishLureJob — reload after OPEN
      this.scheduleTownReload(2000);
      return;
    }

    if (stages.length > 0) {
      this.scheduleTownReload(600);
    }
  }

  /** Queue a soft Town restart; bumping townReloadGen cancels older queues. */
  private scheduleTownReload(delayMs: number): void {
    const gen = ++this.townReloadGen;
    this.time.delayedCall(delayMs, () => {
      if (gen !== this.townReloadGen) return;
      this.reloadTownPreservePos();
    });
  }

  /** Drop any pending soft reloads (finish Board / heal toast must stay readable). */
  private cancelPendingTownReloads(): void {
    this.townReloadGen += 1;
  }

  private reloadTownPreservePos(): void {
    this.controls.destroy();
    this.dialogue.destroy();
    this.restMenu.destroy();
    this.rustDialogue.destroy();
    this.calDialogue.destroy();
    this.barkeeperBoard.destroy();
    this.traderBoard.destroy();
    this.stashBoard.destroy();
    this.smithBoard.destroy();
    this.wantedBoard.destroy();
    this.paintPicker.destroy();
    this.beatBoard.destroy();
    this.openingIntro.destroy();
    this.storyBeatPanel.destroy();
    this.caveFloorPicker.destroy();
    this.prompt.destroy();
    // An open settler intro was already taken from the queue; hand it to the new scene
    const settlerResume = this.settlerPanel
      ? { lines: this.settlerLines, index: this.settlerIndex }
      : undefined;
    this.settlerPanel?.destroy();
    this.settlerPanel = null;
    this.scene.start("Town", {
      skipHeal: true,
      spawnX: this.player.x,
      spawnY: this.player.y,
      settlerResume,
    });
  }

  /** Immigrant wants v1 — porch lantern after barkeeper want (no world label). */
  private placePorchLantern(): void {
    const pos = GameState.porchLanternPos();
    if (!pos) return;
    // The lamp hangs on the Saloon's front. Off camera (back face) it is not drawn.
    const face = GameState.porchLanternFaceAlpha();
    this.addPropBody(pos.x, pos.y + 4, 14, 14);
    if (face <= 0) return;
    // Soft warm halo under the lamp (two stacked discs, no hard edge)
    this.add.circle(pos.x, pos.y - 4, 22, 0xffc070, 0.12 * face).setDepth(4);
    this.add.circle(pos.x, pos.y - 4, 13, 0xffc070, 0.14 * face).setDepth(4);
    if (this.textures.exists("prop-porch-lantern")) {
      this.add
        .image(pos.x, pos.y, "prop-porch-lantern")
        .setDisplaySize(28, 36)
        .setDepth(6)
        .setAlpha(face);
    } else {
      this.add
        .rectangle(pos.x, pos.y, 12, 20, 0xc4a574, 0.95 * face)
        .setStrokeStyle(1, 0xe8a050, face)
        .setDepth(6);
      this.add.circle(pos.x, pos.y - 10, 6, 0xffc070, 0.9 * face).setDepth(6);
    }
  }

  /** A small name sign on the front wall above the door, dimmed on side faces, hidden at the back. */
  private placeBuildingSign(
    id: BuildingId,
    gx: number,
    gy: number,
    w: number,
    h: number,
    rotation: Rotation,
  ): void {
    const key = buildingSignKey(this, id);
    if (!key) return;
    const door = doorWorldMark(gx, gy, w, h, rotation);
    const face = frontFaceAlpha(door.side);
    if (face <= 0) return;
    const img = this.add
      .image(door.x, door.y - 22, key)
      .setDepth(5)
      .setAlpha(face);
    if (door.side === "east" || door.side === "west") img.setScale(0.6, 1);
  }

  /** Rust want payoff — small porch stool by the cabin (no world label). */
  private placeRustPorchStool(): void {
    if (!GameState.hasRustPorchStool()) return;
    const cabin = GameState.data.placements.find(
      (p) => p.buildingId === "rusts_cabin",
    );
    if (!cabin || (cabin.phase ?? "complete") !== "complete") return;
    const { w, h } = GameState.footprintFor(cabin.buildingId, cabin.rotation);
    const x = (cabin.gx + w / 2) * TILE + 14;
    const y = (cabin.gy + h) * TILE + 4;
    this.addPropBody(x, y + 2, 16, 14);
    this.add
      .rectangle(x, y, 14, 10, 0x6b4f2a, 0.95)
      .setStrokeStyle(1, 0x3d2a1a, 0.8)
      .setDepth(5);
    this.add.rectangle(x - 4, y + 6, 3, 6, 0x5a3a22, 1).setDepth(5);
    this.add.rectangle(x + 4, y + 6, 3, 6, 0x5a3a22, 1).setDepth(5);
  }

  /** Glow-only campfire (no permanent Rest text tag). */
  private drawCampfireAt(cx: number, cy: number): void {
    makeCampfireTextures(this);
    // Warm ground glow, stronger at night
    const night = getTownPeriod() === "night";
    const glow = this.add
      .circle(cx, cy, 34, 0xff8a3a, night ? 0.42 : 0.22)
      .setDepth(2);
    this.tweens.add({
      targets: glow,
      scale: 1.12,
      alpha: night ? 0.32 : 0.14,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    const fire = this.add.image(cx, cy, "jrpg-campfire").setDepth(4).setScale(1.25);
    let frame = 0;
    this.time.addEvent({
      delay: 170,
      loop: true,
      callback: () => {
        frame = 1 - frame;
        fire.setTexture(frame ? "jrpg-campfire~1" : "jrpg-campfire");
      },
    });

    // Sparks drift up from the fire and fade
    this.time.addEvent({
      delay: 480,
      loop: true,
      callback: () => {
        const spark = this.add
          .circle(cx + Phaser.Math.Between(-4, 4), cy - 4, 1.5, 0xffc04a, 1)
          .setDepth(5);
        this.tweens.add({
          targets: spark,
          x: spark.x + Phaser.Math.Between(-6, 6),
          y: spark.y - Phaser.Math.Between(18, 30),
          alpha: 0,
          duration: Phaser.Math.Between(800, 1100),
          onComplete: () => spark.destroy(),
        });
      },
    });
  }

  /** Dusty 2×2 pad + hitch post (temp placeholder art). */
  private drawCaravanPadAt(
    gx: number,
    gy: number,
    w: number,
    h: number,
    rotation: import("../data/buildings").Rotation,
  ): void {
    const cx = (gx + w / 2) * TILE;
    const cy = (gy + h / 2) * TILE;
    const bw = w * TILE - 8;
    const bh = h * TILE - 8;
    this.add
      .image(cx, cy, makeCaravanPadTexture(this, bw, bh))
      .setDepth(3);
    // Hitch post on the entrance / approach face
    const hitch = doorWorldMark(gx, gy, w, h, rotation);
    this.add
      .rectangle(hitch.x, hitch.y, 6, 18, 0x4a3828, 1)
      .setDepth(5);
    this.add
      .rectangle(hitch.x, hitch.y - 10, 14, 4, 0x5a4830, 1)
      .setDepth(5);
  }

  /**
   * Wagon + horse + citizen for an in-progress arrival (path to site).
   * Positions are wall-clock driven so leave/re-enter Town resumes cleanly.
   */
  private spawnArrivalActors(): void {
    this.clearArrivalActors();
    const arrival = GameState.activeArrival();
    if (!arrival) return;

    const site = GameState.data.placements.find(
      (p) => p.id === arrival.placementId,
    );
    const recipe = lureById(arrival.recipeId);
    if (!site || !recipe || !arrival.path?.length) return;

    const { w: sw, h: sh } = GameState.footprintFor(
      site.buildingId,
      site.rotation,
    );
    const poly = arrivalWorldPolyline(arrival);
    const entry = poly[0] ?? { x: 0, y: 0 };
    // The arrival horse takes over; the tied one waits until the wagon is gone
    this.tiedHorse?.setVisible(false);
    const park = siteParkWorld(site.gx, site.gy, sw, sh);
    // Porch / south-edge stand — never footprint center (Anders outdoor mini critique)
    const porch = siteWorkerWorld(site.gx, site.gy, sw, sh);

    const wagon = this.makeWagonContainer(entry.x, entry.y, true);
    this.arrivalWagon = wagon;

    const horse = this.add
      .image(park.x + 34, park.y + 4, "jrpg-horse")
      .setDepth(13)
      .setVisible(false);
    this.arrivalHorse = horse;

    const smithWork = recipe.id === SMITH_LURE.id;
    const traderWork = recipe.id === TRADER_LURE.id;
    const tex = smithWork
      ? "npc-smith"
      : traderWork
        ? "npc-trader"
        : "npc-builder";
    const tint = smithWork
      ? 0x8a6a48
      : traderWork
        ? 0x8a7048
        : recipe.id === SCOUT_LURE.id
          ? 0x6a7a48
          : 0x8a5a38;
    const citizen = this.add
      .image(porch.x, porch.y, tex)
      .setDisplaySize(40, 52)
      .setDepth(15)
      .setTint(tint)
      .setVisible(false);
    this.arrivalCitizen = citizen;
    attachWalkAnim(this, citizen, tex);
    this.attachTempFollowLabel(citizen, recipe.specialistName, -38);

    wagon.setData("entry", entry);
    wagon.setData("park", park);
    wagon.setData("porch", porch);
    wagon.setData("poly", poly);
    this.updateArrivalVisuals();
    // Mid-visit spawn: wagon + citizen + label must stay world-cam only
    this.markTownWorldLayer();
  }

  /**
   * Oregon Trail–ish covered wagon — wood bed, canvas hoop roof, four wheels.
   * Top-down / phone readable (WES-122). No coach banners.
   */
  private makeWagonContainer(
    x: number,
    y: number,
    withDriver = false,
  ): Phaser.GameObjects.Container {
    const wagon = this.add.container(x, y).setDepth(14);

    wagon.add(
      this.add.image(0, 0, withDriver ? "jrpg-wagon-driver" : "jrpg-wagon"),
    );
    return wagon;
  }

  private clearArrivalActors(): void {
    const citizen = this.arrivalCitizen;
    if (citizen) {
      this.tempNameFollowers = this.tempNameFollowers.filter((f) => {
        if (f.target === citizen) {
          f.label.destroy();
          return false;
        }
        return true;
      });
    }
    this.arrivalWagon?.destroy(true);
    this.arrivalWagon = null;
    this.arrivalHorse?.destroy();
    this.arrivalHorse = null;
    this.arrivalCitizen?.destroy();
    this.arrivalCitizen = null;
  }

  /** Drive caravan along road-prefer path from persisted wall-clock progress. */
  private updateArrivalVisuals(): void {
    const arrival = GameState.activeArrival();
    if (!arrival || !this.arrivalWagon) return;

    const park = this.arrivalWagon.getData("park") as { x: number; y: number };
    const porch = (this.arrivalWagon.getData("porch") as {
      x: number;
      y: number;
    } | null) ?? { x: park.x, y: park.y + 18 };
    const poly = (this.arrivalWagon.getData("poly") as Array<{
      x: number;
      y: number;
    }>) ?? [];
    const { beat, t } = arrivalSegmentProgress(arrival);

    if (beat === "enter") {
      const pos = pointAlongPolyline(poly, t);
      this.arrivalWagon.setPosition(pos.x, pos.y).setVisible(true);
      this.arrivalHorse?.setVisible(false);
      // One sprite: wagon with the driver seated in front; family rides inside.
      this.arrivalCitizen?.setVisible(false);
      return;
    }

    // Wagon parked on the building lot; citizen stands on porch — never footprint center
    this.arrivalWagon.setPosition(park.x, park.y).setVisible(true);
    this.arrivalHorse
      ?.setPosition(park.x + 34, park.y + 4)
      .setVisible(true);

    if (beat === "park_site" || beat === "hold_night") {
      // Night: unhoused crew → campfire mats (housed Regulars sleep at home)
      const hideCitizen =
        beat === "hold_night" && GameState.hasCampfire();
      this.arrivalCitizen
        ?.setPosition(porch.x, porch.y)
        .setVisible(!hideCitizen);
      return;
    }

    // done — construct handoff; park save takes over wagon.
    // Hide arrival citizen outdoors: site worker (south edge) is the sole body
    // so we don't double with a mini-in-footprint / porch duplicate (WES-122).
    this.arrivalCitizen?.setVisible(false);
  }

  /** Wagons parked on site during construct, or rolling/idle behind after OPEN. */
  /**
   * Neighbour mask for the autotiled road at a tile: connects to adjacent road
   * tiles, and a lone road end reaches into an adjacent building so paths lead
   * to doors instead of stopping short.
   */
  private roadMaskAt(gx: number, gy: number): number {
    const isRoad = (x: number, y: number) => {
      const id = GameState.roadAt(x, y)?.roadId;
      return !!id && !isSceneryId(id);
    };
    const dirs: Array<[number, number, number]> = [
      [0, -1, 1],
      [1, 0, 2],
      [0, 1, 4],
      [-1, 0, 8],
    ];
    let mask = 0;
    for (const [dx, dy, bit] of dirs) if (isRoad(gx + dx, gy + dy)) mask |= bit;
    const count = [1, 2, 4, 8].filter((b) => mask & b).length;
    if (count <= 1) {
      for (const [dx, dy, bit] of dirs) {
        if (mask & bit) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        const hit = GameState.data.placements.some((p) => {
          if (p.buildingId === "campfire") return false;
          const { w, h } = GameState.footprintFor(p.buildingId, p.rotation);
          return nx >= p.gx && nx < p.gx + w && ny >= p.gy && ny < p.gy + h;
        });
        if (hit) mask |= bit;
      }
    }
    return mask;
  }

  /** Invisible solid for props the player must not walk through. */
  private addPropBody(
    x: number,
    y: number,
    w: number,
    h: number,
  ): Phaser.Physics.Arcade.Sprite {
    return this.walls
      .create(x, y, "tile-wall")
      .setDisplaySize(w, h)
      .setVisible(false)
      .refreshBody() as Phaser.Physics.Arcade.Sprite;
  }

  private spawnParkedCaravans(): void {
    for (const c of this.parkedCaravans) {
      c.wagon.destroy(true);
      c.horse.destroy();
      c.body.destroy();
    }
    this.parkedCaravans = [];
    this.spawnTiedHorse();
    // Active arrival owns the rolling wagon — don't double-draw
    if (GameState.activeArrival()) return;
    for (const park of GameState.caravanParks()) {
      if (park.mode === "hidden") continue;
      const pos = caravanParkWorld(park);
      const wagon = this.makeWagonContainer(pos.x, pos.y);
      const horse = this.add
        .image(pos.x + 34, pos.y + 4, "jrpg-horse")
        .setDepth(13);
      const body = this.addPropBody(pos.x + 14, pos.y + 6, 80, 28);
      this.parkedCaravans.push({
        placementId: park.placementId,
        wagon,
        horse,
        body,
      });
    }
    // Mid-visit respawn (syncParkedCaravanVisuals) — keep carts off the UI cam
    if (this.parkedCaravans.length > 0) this.markTownWorldLayer();
  }

  /**
   * Horse tied beside a finished house or the Livery Stable. When `from` is
   * given (the caravan's old spot), the horse walks over to its tie instead
   * of appearing there.
   */
  private spawnTiedHorse(from?: { x: number; y: number }): void {
    this.tiedHorse?.destroy();
    this.tiedHorse = null;
    const tie = GameState.horseSpot();
    if (!tie || GameState.activeArrival()) return;
    const x = (tie.gx + 0.5) * TILE;
    const y = (tie.gy + 0.5) * TILE + 6;
    const horse = this.add
      .image(from?.x ?? x, from?.y ?? y, "jrpg-horse")
      .setDepth(13);
    this.tiedHorse = horse;
    if (from) {
      this.tweens.add({
        targets: horse,
        x,
        y,
        duration: 1400,
        ease: "Sine.easeInOut",
      });
    }
    this.markTownWorldLayer();
  }

  private syncParkedCaravanVisuals(): void {
    if (this.parkedCaravans.length === 0 && GameState.caravanParks().length > 0) {
      this.spawnParkedCaravans();
      return;
    }
    for (const park of GameState.caravanParks()) {
      if (park.mode === "hidden") continue;
      const row = this.parkedCaravans.find(
        (c) => c.placementId === park.placementId,
      );
      if (!row) continue;
      const pos = caravanParkWorld(park);
      row.wagon.setPosition(pos.x, pos.y);
      row.horse.setPosition(pos.x + 34, pos.y + 4);
      row.body.setPosition(pos.x + 14, pos.y + 6).refreshBody();
    }
  }

  private onCampfireTile(): boolean {
    const fire = GameState.campfirePlacement();
    if (!fire) return false;
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    return pgx === fire.gx && pgy === fire.gy;
  }

  private nearCampfire(): boolean {
    const fire = GameState.campfirePlacement();
    if (!fire) return false;
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    const { w, h } = GameState.footprintFor(fire.buildingId, fire.rotation);
    return footprintTiles(fire.gx, fire.gy, w, h).some(
      (t) => Math.max(Math.abs(pgx - t.gx), Math.abs(pgy - t.gy)) <= 1,
    );
  }

  /** Open sleep-until-period picker at the built campfire (heal + clock advance). */
  private openCampfireRest(): void {
    if (!GameState.hasCampfire()) {
      this.hud.flash("You need a campfire first. Gather materials, then ask Mae to open the Build menu.");
      return;
    }
    if (
      this.restMenu.isOpen() ||
      this.dialogue.isOpen() ||
      this.rustDialogue.isOpen() ||
      this.calDialogue.isOpen() ||
      this.barkeeperBoard.isOpen() ||
      this.traderBoard.isOpen() ||
      this.stashBoard.isOpen() ||
      this.smithBoard.isOpen()
    ) {
      return;
    }
    this.prompt.hide();
    this.restMenu.show((result) => {
      if (result === "cancel") return;
      this.sleepAtCampfire(result);
    });
  }

  /**
   * Full heal + advance town clock to the next matching period boundary.
   * Also advances construction + forage by the skipped in-game span so Rest
   * matches waiting awake (period look still via cycleAnchorMs).
   * No overnight / morning status Board (Anders cut) — heal toast only.
   * Avoids immediate Town reload so the heal toast stays readable (~2.2s).
   */
  private sleepAtCampfire(target: TownPeriod): void {
    const before = GameState.data.hp;
    const heal = GameState.restAtCampfire();
    if (!heal) {
      this.hud.flash("You need a campfire first. Gather materials, then ask Mae to open the Build menu.");
      return;
    }
    const periodBefore = getTownPeriod();
    const { skippedMs } = sleepUntilPeriod(target);
    const report = GameState.applySleepTimeSkip(skippedMs);
    this.refreshPeriodChrome();
    this.hud.refresh();
    const gained = heal.healedTo - before;
    this.hud.flash(
      restWakeToast(
        target,
        heal.healedTo,
        GameState.data.maxHp,
        gained,
        heal.clearedStatus,
        heal.dry === true,
      ),
      2800,
    );
    const crossedNight =
      periodBefore === "night" || target === "night" || getTownPeriod() === "night";
    // Full reload only when builds advanced — delay past toast hold
    if (report.anyFinished || report.anyStageAdvance) {
      this.scheduleTownReload(2900);
      return;
    }
    // Period/camp swap: rebuild sleepers/workers in place (keep Hud toast alive)
    if (crossedNight || periodBefore !== getTownPeriod()) {
      this.resyncNightCampVisuals();
    }
  }

  /**
   * Screen-fixed dual sky strip + world-space wash RTs with light cutouts.
   * Depth stays below HUD so pack / A stay crisp.
   */
  private createPeriodOverlay(): void {
    const w = this.scale.width;
    const half = SKY_STRIP_H / 2;
    const d = PERIOD_OVERLAY_DEPTH;
    const worldW = mapW() * TILE;
    const worldH = mapH() * TILE;

    const makeStrip = (y: number, color: number) =>
      this.add
        .rectangle(0, y, w, half, color, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(d)
        .setAlpha(0);

    const makeWash = () =>
      this.add
        .renderTexture(0, 0, worldW, worldH)
        .setOrigin(0, 0)
        .setDepth(d + 1)
        .setAlpha(0);

    // Soft 2-stop band at screen top (behind HUD chrome; wash carries most feel)
    this.stripTopLayers = [makeStrip(0, 0xc4a574), makeStrip(0, 0xc4a574)];
    this.stripBottomLayers = [
      makeStrip(half, 0xc4a574),
      makeStrip(half, 0xc4a574),
    ];
    this.washLayers = [makeWash(), makeWash()];
    this.periodLayer = 0;
    this.appliedPeriod = null;
    this.appliedMoon = null;
    this.createWindowGlows();
  }

  /** Warm accent pools on enterable south faces (visible through wash holes). */
  private createWindowGlows(): void {
    this.windowGlows = [];
    for (const light of this.collectTownLights()) {
      if (!light.warm) continue;
      const glow = this.add
        .circle(light.x, light.y, light.radius * 0.55, Theme.accent, 0)
        .setDepth(PERIOD_OVERLAY_DEPTH - 1);
      this.windowGlows.push(glow);
    }
  }

  private collectTownLights(): TownLight[] {
    const lights: TownLight[] = [];
    for (const placed of GameState.data.placements) {
      const { w, h } = GameState.footprintFor(
        placed.buildingId,
        placed.rotation,
      );
      const cx = (placed.gx + w / 2) * TILE;
      const cy = (placed.gy + h / 2) * TILE;
      if (placed.buildingId === "campfire") {
        lights.push({
          x: cx,
          y: cy,
          radius: LIGHT_RADIUS_CAMPFIRE,
          warm: false,
        });
        continue;
      }
      if (
        GameState.isEnterableNow(placed) &&
        !GameState.isConstructionSite(placed)
      ) {
        const door = doorWorldMark(
          placed.gx,
          placed.gy,
          w,
          h,
          placed.rotation,
        );
        lights.push({
          x: door.x,
          y: door.y,
          radius: LIGHT_RADIUS_WINDOW,
          warm: true,
        });
      }
    }
    const lantern = GameState.porchLanternPos();
    if (lantern && GameState.porchLanternFaceAlpha() > 0) {
      lights.push({
        x: lantern.x,
        y: lantern.y,
        radius: Math.max(28, LIGHT_RADIUS_WINDOW * 0.85),
        warm: true,
      });
    }
    return lights;
  }

  private lightStrengthFor(period: TownPeriod): number {
    if (period === "night") return 1;
    if (period === "evening") return LIGHT_STRENGTH_EVENING;
    return 0;
  }

  /** Fill a wash RT with period color, then erase soft holes at light sources. */
  private paintWashLayer(slot: 0 | 1, look: TownPeriodLook): void {
    const rt = this.washLayers[slot];
    rt.clear();
    if (look.washAlpha <= 0) return;

    const worldW = mapW() * TILE;
    const worldH = mapH() * TILE;
    // Phaser: fill(rgb, alpha, x, y, width, height) — not (x,y,w,h,color)
    rt.fill(look.washColor, 1, 0, 0, worldW, worldH);

    const strength = this.lightStrengthFor(look.period);
    if (strength <= 0 || !this.textures.exists("light-mask")) return;

    const eraser = this.make.image({
      x: 0,
      y: 0,
      key: "light-mask",
      add: false,
    });
    for (const light of this.collectTownLights()) {
      const diameter = light.radius * 2 * strength;
      eraser.setDisplaySize(diameter, diameter);
      eraser.setPosition(light.x, light.y);
      rt.erase(eraser);
    }
    eraser.destroy();
  }

  private periodOverlayTargets(): Phaser.GameObjects.GameObject[] {
    return [
      this.stripTopLayers[0],
      this.stripTopLayers[1],
      this.stripBottomLayers[0],
      this.stripBottomLayers[1],
      this.washLayers[0],
      this.washLayers[1],
      ...this.windowGlows,
    ];
  }

  private applyLookToLayer(slot: 0 | 1, look: TownPeriodLook, alphaScale = 1): void {
    this.stripTopLayers[slot]
      .setFillStyle(look.stripTopColor, 1)
      .setAlpha(look.stripTopAlpha * alphaScale);
    this.stripBottomLayers[slot]
      .setFillStyle(look.stripBottomColor, 1)
      .setAlpha(look.stripBottomAlpha * alphaScale);
    this.paintWashLayer(slot, look);
    this.washLayers[slot].setAlpha(look.washAlpha * alphaScale);
  }

  private syncWindowGlowAlpha(look: TownPeriodLook, alphaScale = 1): void {
    const strength = this.lightStrengthFor(look.period) * alphaScale;
    // Accent pools stay subtle — cutouts do the readability work
    const a = strength * (look.period === "night" ? 0.34 : 0.22);
    for (const glow of this.windowGlows) {
      glow.setAlpha(a);
    }
  }

  /**
   * Apply strip + wash (+ chip). Instant on first paint; dual-layer cross-fade
   * when the period changes (auto clock or DEBUG pin) — no color-snap flash.
   */
  /**
   * Mae makes the campfire herself if none exists yet at dusk. Draws it live
   * (create() only draws placements that existed at scene start).
   */
  private ensureMaeCampfireAtDusk(): void {
    const had = !!GameState.campfirePlacement();
    const fire = GameState.ensureMaeCampfire();
    if (had || !fire) return;
    const { w, h } = GameState.footprintFor(fire.buildingId, fire.rotation);
    const cx = (fire.gx + w / 2) * TILE;
    const cy = (fire.gy + h / 2) * TILE;
    this.drawCampfireAt(cx, cy);
    placeTempNameLabel(this, cx, cy, TEMP_BUILDING_LABEL.campfire, -28);
  }

  private refreshPeriodChrome(instant = false): void {
    const look = getTownPeriodLook();
    if (this.appliedPeriod === look.period && this.appliedMoon === look.moon) {
      return;
    }

    // Retune wind with the visual period (incl. DEBUG pin)
    GameAudio.setTownPeriod(look.period);

    const prev = this.appliedPeriod;
    const moonOnly =
      prev === look.period && this.appliedMoon !== look.moon;
    this.appliedPeriod = look.period;
    this.appliedMoon = look.moon;

    // Period rolled — roads comfort resets with the stamp; try soft payoff
    if (prev != null && prev !== look.period) {
      this.queueRoadsMatterPayoff(400);
    }

    // Dusk with no campfire: Mae lights one herself before the camp swap.
    if (prev !== look.period && isBedSleepPeriod(look.period)) {
      this.ensureMaeCampfireAtDusk();
    }

    // Day↔Night swaps scaffold workers ↔ campfire sleep mats (in-place).
    // Never soft-reload while Rest/talk Boards are open — defer instead.
    if (
      prev != null &&
      (prev === "night" || look.period === "night") &&
      prev !== look.period
    ) {
      if (this.townMenusOpen()) {
        this.pendingNightCampResync = true;
      } else {
        this.resyncNightCampVisuals();
      }
    }
    // Moon-only Night retints — short fade, no camp resync
    const duration =
      instant || prev === null || moonOnly
        ? moonOnly && !instant
          ? Math.min(400, TOWN_PERIOD_TRANSITION_MS)
          : 0
        : TOWN_PERIOD_TRANSITION_MS;

    this.tweens.killTweensOf(this.periodOverlayTargets());

    if (duration <= 0) {
      const slot = this.periodLayer as 0 | 1;
      const other = (1 - slot) as 0 | 1;
      this.applyLookToLayer(slot, look, 1);
      this.applyLookToLayer(other, look, 0);
      this.syncWindowGlowAlpha(look, 1);
      return;
    }

    // Incoming layer starts at 0 with the new colors; outgoing fades out.
    // Colors never swap under the previous period’s alpha → no flash.
    const from = this.periodLayer as 0 | 1;
    const to = (1 - from) as 0 | 1;
    this.periodLayer = to;

    this.applyLookToLayer(to, look, 0);

    const ease = "Sine.easeInOut";
    this.tweens.add({
      targets: [
        this.stripTopLayers[from],
        this.stripBottomLayers[from],
        this.washLayers[from],
      ],
      alpha: 0,
      duration,
      ease,
    });
    this.tweens.add({
      targets: this.stripTopLayers[to],
      alpha: look.stripTopAlpha,
      duration,
      ease,
    });
    this.tweens.add({
      targets: this.stripBottomLayers[to],
      alpha: look.stripBottomAlpha,
      duration,
      ease,
    });
    this.tweens.add({
      targets: this.washLayers[to],
      alpha: look.washAlpha,
      duration,
      ease,
    });
    const glowTarget =
      this.lightStrengthFor(look.period) *
      (look.period === "night" ? 0.34 : 0.22);
    this.tweens.add({
      targets: this.windowGlows,
      alpha: glowTarget,
      duration,
      ease,
    });
  }

  private resolveSpawn(): { x: number; y: number } {
    if (
      typeof this.enterData.spawnX === "number" &&
      typeof this.enterData.spawnY === "number"
    ) {
      return { x: this.enterData.spawnX, y: this.enterData.spawnY };
    }
    return this.findSpawn();
  }

  /**
   * Prefer open ground. Skip solid buildings and the campfire pad so walk-on
   * rest doesn't fire for free every time you return from Forest/Cave.
   */
  private findSpawn(): { x: number; y: number } {
    const candidates = [
      { gx: 5, gy: 5 },
      { gx: 5, gy: 6 },
      { gx: 4, gy: 6 },
      { gx: 6, gy: 6 },
      { gx: 4, gy: 5 },
      { gx: 6, gy: 5 },
      { gx: 5, gy: 7 },
      { gx: 3, gy: 7 },
      { gx: 7, gy: 7 },
      { gx: 5, gy: 4 },
    ];
    for (const c of candidates) {
      const here = GameState.buildingAt(c.gx, c.gy);
      if (here?.buildingId === "campfire") continue;
      if (here) continue;
      return { x: (c.gx + 0.5) * TILE, y: (c.gy + 0.5) * TILE };
    }
    return { x: 5.5 * TILE, y: 8 * TILE };
  }

  /**
   * Town edge: no fence. Open desert with boulders, cacti and trees that
   * block the way (invisible collider underneath, same as before).
   */
  private placeWall(gx: number, gy: number): void {
    const px = gx * TILE + TILE / 2;
    const py = gy * TILE + TILE / 2;
    const v = (gx * 7 + gy * 13 + ((gx * gy) % 5)) % 3;
    if (gy === 0) {
      // North edge: the foothill ridge, so the hill side reads as hills.
      this.add.image(px, py, makeRidgeTexture(this, TILE)).setDepth(py / 1000);
    } else {
      this.add.image(px, py, `jrpg-ground-${v}`);
    }
    if (!isStreamTile(gx, gy)) {
      // Mostly open desert: only about one edge tile in five gets a prop,
      // and most of those are trees rather than rocks or cacti.
      const roll = (gx * 5 + gy * 3 + ((gx + gy) % 2)) % 10;
      const kind =
        roll === 0 ? "scenery-tree" : roll === 5 ? "scenery-tree" : roll === 3 ? "scenery-boulder" : roll === 8 ? "scenery-cactus" : null;
      if (kind) {
        this.add
          .image(px, py, kind)
          .setDisplaySize(TILE, TILE)
          .setDepth(py / 1000 + 0.2);
      }
    }
    this.walls
      .create(px, py, "tile-wall")
      .setData("edge", true)
      .setDisplaySize(TILE, TILE)
      .setVisible(false)
      .refreshBody();
  }

  private makePortal(
    gx: number,
    gy: number,
    kind: string,
    color: number,
    iconKey: string,
    rotation = 0,
  ): void {
    const x = gx * TILE + TILE / 2;
    const y = gy * TILE + TILE / 2;
    const zone = this.portals.create(
      x,
      y,
      "tile-adobe",
    ) as Phaser.Physics.Arcade.Sprite;
    zone.setDisplaySize(TILE, TILE).refreshBody();
    zone.setVisible(false);
    void color;
    zone.setData("kind", kind);
    zone.setData("gx", gx);
    zone.setData("gy", gy);
    void iconKey;
    this.add.image(x, y, `jrpg-gate-${kind}`).setDepth(1).setRotation(rotation);
    if (rotation !== 0) {
      // Upright signpost beside the trail, where the turned gate's board sits
      this.add
        .image(x + 3, y - 16, makeForestSignpost(this))
        .setDepth(2);
    }
    // Pines along the fence on both sides of the gate, from the gate to the corners.
    const edge: { gx: number; gy: number }[] = [];
    if (rotation !== 0) {
      for (let ty = 1; ty <= mapH() - 2; ty++) if (Math.abs(ty - gy) >= 1) edge.push({ gx, gy: ty });
    } else {
      for (let tx = 1; tx <= mapW() - 2; tx++) if (Math.abs(tx - gx) >= 2) edge.push({ gx: tx, gy: gy - 1 });
    }
    for (const t of edge) {
      const tx = t.gx * TILE + TILE / 2;
      const ty = t.gy * TILE + TILE / 2;
      this.add
        .image(tx, ty, "scenery-tree")
        .setDisplaySize(TILE, TILE)
        .setDepth(ty / 1000 + 0.2);
    }
  }

  /**
   * Phone thumbs often approach gates from a diagonal / side tile.
   * Chebyshev ≤ 1 = stand on the gate tile or any adjacent tile.
   */
  private nearestAdjacentGate(): Phaser.Physics.Arcade.Sprite | null {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    let nearest: Phaser.Physics.Arcade.Sprite | null = null;
    let best = Number.POSITIVE_INFINITY;

    this.portals.children.each((child) => {
      const s = child as Phaser.Physics.Arcade.Sprite;
      const gx = s.getData("gx") as number;
      const gy = s.getData("gy") as number;
      const chebyshev = Math.max(Math.abs(pgx - gx), Math.abs(pgy - gy));
      if (chebyshev > 1) return true;

      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        s.x,
        s.y,
      );
      if (d < best) {
        best = d;
        nearest = s;
      }
      return true;
    });

    return nearest;
  }

  /**
   * Nearest enterable building whose footprint is within Chebyshev ≤ 1 of the player.
   * Used after Rest (fire beats doors when both adjacent) and after the Talk/Board
   * vs-fire exception. Prefer buildings over Mae when both are in range (no fire)
   * so hut doors stay usable even when Mae is standing on her home tiles.
   */
  private nearestEnterableBuilding(): PlacedBuilding | null {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    let best: PlacedBuilding | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const placed of GameState.data.placements) {
      if (!GameState.isEnterableNow(placed)) continue;
      // Ops sites are not enterable until the resident finishes them
      if (GameState.isConstructionSite(placed)) continue;
      const { w, h } = GameState.footprintFor(
        placed.buildingId,
        placed.rotation,
      );
      // Enter / floating A only on the rotated door face — not the back wall
      if (
        !nearDoorEntrance(
          pgx,
          pgy,
          placed.gx,
          placed.gy,
          w,
          h,
          placed.rotation,
        )
      ) {
        continue;
      }

      const door = doorWorldMark(
        placed.gx,
        placed.gy,
        w,
        h,
        placed.rotation,
      );
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        door.x,
        door.y,
      );
      if (d < bestDist) {
        bestDist = d;
        best = placed;
      }
    }
    return best;
  }

  /**
   * Finished outdoor landmarks that are not doors (well / watchtower).
   * Enterables keep A for enter; Mae → Build yard paints those.
   */
  private nearestPaintableOutdoor(): PlacedBuilding | null {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    let best: PlacedBuilding | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const placed of GameState.data.placements) {
      if (!GameState.canPaintBuilding(placed)) continue;
      if (isEnterable(placed.buildingId)) continue;
      const { w, h } = GameState.footprintFor(
        placed.buildingId,
        placed.rotation,
      );
      const tiles = footprintTiles(placed.gx, placed.gy, w, h);
      const adjacent = tiles.some(
        (t) => Math.max(Math.abs(pgx - t.gx), Math.abs(pgy - t.gy)) <= 1,
      );
      if (!adjacent) continue;

      const cx = (placed.gx + w / 2) * TILE;
      const cy = (placed.gy + h / 2) * TILE;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, cx, cy);
      if (d < bestDist) {
        bestDist = d;
        best = placed;
      }
    }
    return best;
  }

  private buildingWorldPos(placed: PlacedBuilding): { x: number; y: number } {
    const { w, h } = GameState.footprintFor(placed.buildingId, placed.rotation);
    return {
      x: (placed.gx + w / 2) * TILE,
      y: (placed.gy + h / 2) * TILE,
    };
  }

  private openPaintPicker(placementId: number): void {
    this.prompt.hide();
    this.paintPicker.show({
      placementId,
      onDone: (result) => {
        if (result === "cancel") return;
        const err =
          result === "reset"
            ? GameState.setBuildingPaint(placementId, null)
            : GameState.setBuildingPaint(placementId, result);
        if (err) {
          this.hud.flash(err);
          return;
        }
        this.refreshBuildingArt(placementId);
        this.hud.flash(result === "reset" ? "Paint removed." : "Painted.");
      },
    });
  }

  /** Squash-and-settle for a freshly placed building (wall and roof). */
  private squashBuildingIn(placementId: number): void {
    const art = this.buildingArt.get(placementId);
    if (!art) return;
    for (const img of [art.wall, art.roof]) {
      const baseY = img.scaleY;
      img.setScale(img.scaleX, baseY * 0.72);
      this.tweens.add({
        targets: img,
        scaleY: baseY,
        duration: 260,
        ease: "Back.easeOut",
      });
    }
  }

  private refreshBuildingArt(placementId: number): void {
    const placed = GameState.data.placements.find((p) => p.id === placementId);
    const art = this.buildingArt.get(placementId);
    if (!placed || !art) return;
    const colors = resolveBuildingColors(placed.buildingId, placed.paintId);
    const tex = makeBuildingTextures(
      this,
      art.placed.id,
      art.placed.w,
      art.placed.h,
      colors.wall,
      colors.roof,
      GameState.buildingArtTier(placed),
    );
    art.wall.setTexture(tex.wallKey);
    art.roof.setTexture(tex.roofKey);
  }

  /** Far-bank cache: shows once the east land is open; tap it to open it once. */
  private placeProspectorCache(): void {
    if (landTier() < 1) return;
    const x = PROSPECTOR_CACHE_TILE.gx * TILE + TILE / 2;
    const y = PROSPECTOR_CACHE_TILE.gy * TILE + TILE / 2;
    this.cachePos = { x, y };
    const opened = GameState.hasOpenedProspectorCache();
    this.cacheImage = this.add
      .image(x, y, "prop-cache")
      .setDisplaySize(36, 32)
      .setDepth(4)
      .setAlpha(opened ? 0.55 : 1);
    this.addPropBody(x, y + 2, 30, 22);
  }

  /** The hermit camps on the far bank once the east land is open. */
  private placeHermit(): void {
    if (landTier() < 1) return;
    const x = HERMIT_TILE.gx * TILE + TILE / 2;
    const y = HERMIT_TILE.gy * TILE + TILE / 2;
    this.hermitSprite = this.add
      .image(x, y, "npc-hermit")
      .setDisplaySize(40, 52)
      .setDepth(7);
    this.attachTempFollowLabel(this.hermitSprite, "Hob", -40);
    this.addPropBody(x, y + 10, 26, 24);
  }

  private nearHermit(): boolean {
    const h = this.hermitSprite;
    if (!h) return false;
    return Math.hypot(this.player.x - h.x, this.player.y - h.y) <= TILE * 1.6;
  }

  private nearSupplyPost(): { x: number; y: number } | null {
    const post = GameState.sceneryPieces().find((r) => r.roadId === "scenery_supply_post");
    if (!post) return null;
    const x = (post.gx + 0.5) * TILE;
    const y = (post.gy + 0.5) * TILE;
    return Math.hypot(this.player.x - x, this.player.y - y) <= TILE * 1.6 ? { x, y } : null;
  }

  private openHermitTalk(): void {
    this.prompt.hide();
    this.closeHermitTalk();
    this.hermitPanel = new JrpgPanel(this, "Hob");
    const first = GameState.hermit().met ? [] : [...HERMIT_LINES.intro];
    GameState.markHermitMet();
    this.hermitPanel.show();
    this.showHermit(first);
  }

  /** Redraw the hermit panel: lines first, then what you can hand over. */
  private showHermit(said: string[]): void {
    const panel = this.hermitPanel;
    if (!panel) return;
    const h = GameState.hermit();
    const lines = [...said];
    if (!h.axe) lines.push(HERMIT_LINES.needAxe);
    else if (!h.pick) lines.push(HERMIT_LINES.needPick);
    if (h.axe || h.pick) {
      if (h.rations <= 0) lines.push(HERMIT_LINES.hungry);
      else if (hermitStockTotal(h) === 0 && said.length === 0) lines.push(HERMIT_LINES.working);
      else if (hermitStockTotal(h) >= HERMIT_STOCK_CAP) lines.push(HERMIT_LINES.full);
    }
    if (h.axe && h.pick && !GameState.hasSupplyPost() && said.length === 0) {
      lines.push(HERMIT_LINES.post);
    }
    panel.body.setText(lines.join("\n"));
    const tiles: JrpgTile[] = [];
    const act = (fn: () => string | null, ok: string) => () => {
      const err = fn();
      this.hud.refresh();
      this.showHermit([err ?? ok]);
    };
    if (!h.axe)
      tiles.push({
        label: "Give axe",
        tone: "normal",
        run: act(() => GameState.giveHermitTool("axe"), HERMIT_LINES.thanksAxe),
      });
    if (!h.pick)
      tiles.push({
        label: "Give pick",
        tone: "normal",
        run: act(() => GameState.giveHermitTool("pick"), HERMIT_LINES.thanksPick),
      });
    if ((h.axe || h.pick) && h.rations + HERMIT_RATION_TRIPS <= HERMIT_RATION_CAP)
      tiles.push({
        label: "Give food",
        tone: "normal",
        run: act(() => GameState.giveHermitRation(), HERMIT_LINES.fed),
      });
    if (hermitStockTotal(h) > 0)
      tiles.push({
        label: "Take goods",
        tone: "normal",
        run: act(() => {
          const got = GameState.collectHermitStock();
          return Object.keys(got).length ? null : "Your pack is full.";
        }, HERMIT_LINES.collected),
      });
    tiles.push({ label: "Leave", tone: "exit", run: () => this.closeHermitTalk() });
    panel.setTiles(tiles);
  }

  private closeHermitTalk(): void {
    const p = this.hermitPanel;
    this.hermitPanel = null;
    p?.clearTiles();
    p?.hide();
    p?.destroy();
  }

  private nearProspectorCache(): boolean {
    if (landTier() < 1) return false;
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    return (
      Math.max(
        Math.abs(pgx - PROSPECTOR_CACHE_TILE.gx),
        Math.abs(pgy - PROSPECTOR_CACHE_TILE.gy),
      ) <= 1
    );
  }

  private openProspectorCache(): void {
    const line = GameState.openProspectorCache();
    this.hud.flash(line ?? "The tin is empty. Just dust and a few nails.", 5200);
    this.cacheImage?.setAlpha(0.55);
    this.hud.refresh();
  }

  /** Wooden post + paper scraps — readable without a letter tag. */
  private placeWantedBoard(): void {
    const gx = WANTED_BOARD_TILE.gx;
    const gy = WANTED_BOARD_TILE.gy;
    const x = gx * TILE + TILE / 2;
    const y = gy * TILE + TILE / 2;
    this.wantedBoardPos = { x, y };
    this.add.image(x, y, "prop-wanted").setDisplaySize(40, 44).setDepth(4);
    // Solid board: block the posts and board face, keep the tile edge walkable
    this.addPropBody(x, y + 2, 34, 28);
  }

  /** Water strip over the east fence + a bobber used while casting. */
  private placeFishingCreek(): void {
    this.fishing = new FishingSession();
    const x = FISHING_CREEK.gx * TILE + TILE / 2;
    const rows = FISHING_CREEK.gyMax - FISHING_CREEK.gyMin + 1;
    const y = (FISHING_CREEK.gyMin + rows / 2) * TILE;
    this.creekPos = { x, y };
    this.creekDrained = !GameState.droughtFixed();
    // The stream itself is drawn by drawStream(); the fishing spot just marks it.
    this.bobber = this.add.circle(x - 22, y, 5, 0xd9503a, 1).setDepth(7).setVisible(false);
    this.fishBang = this.add
      .text(x - 22, y - 24, "!", {
        fontFamily: "monospace",
        fontSize: "22px",
        color: "#ffe9a8",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setDepth(8)
      .setVisible(false);
  }

  /**
   * Pixel-art stream down the east side: chunky 4px blocks in deep teal with
   * light horizontal streaks and sandy shore pixels, plus invisible walls on
   * its tiles. The centreline still winds; its edges snap to the 4px grid.
   */
  private drawStream(): void {
    const rows = mapH();
    this.streamGfx = this.add.graphics().setDepth(2);
    this.paintStream(this.streamGfx, !GameState.droughtFixed());
    // blocking walls on every stream tile (dry arroyo or water, same footprint)
    for (let gy = 1; gy <= rows - 2; gy++) {
      for (let gx = 1; gx < mapW() - 1; gx++) {
        if (!isStreamTile(gx, gy)) continue;
        if (GameState.isBridged(gx, gy)) continue;
        this.walls
          .create(gx * TILE + TILE / 2, gy * TILE + TILE / 2, "tile-wall")
          .setDisplaySize(TILE, TILE)
          .setVisible(false)
          .refreshBody();
      }
    }
  }

  /**
   * Paint the stream. Water while the drought is fixed. During the drought it is a
   * dry arroyo: a cracked sand bed between steep, crumbling cut banks.
   */
  private paintStream(g: Phaser.GameObjects.Graphics, drained: boolean): void {
    const rows = mapH();
    this.creekDrained = drained;
    const B = 4;
    if (drained) {
      const bed = 0xcdb07a;
      const bedDark = 0xa8844e;
      const bedPebble = 0x7e5c34;
      const cutFace = 0x6e4a2c;
      const cutLight = 0xa88050;
      const cutShadow = 0x4a3020;
      const half = TILE * 0.36;
      for (let py = TILE; py < (rows - 1) * TILE; py += B) {
        const cx = Math.round(((streamXf(py / TILE) + 0.5) * TILE) / B) * B;
        const row = py / B;
        for (let x = cx - TILE * 0.8; x <= cx + TILE * 0.8; x += B) {
          const d = Math.abs(x + B / 2 - cx);
          const col = Math.floor(x / B);
          if (d < half - B) {
            // dry bed with cracked, darker patches
            const crack = (row * 7 + col * 3) % 11 === 0;
            const pebble = (row * 5 + col) % 13 === 0;
            g.fillStyle(pebble ? bedPebble : crack ? bedDark : bed, 1).fillRect(x, py, B, B);
          } else if (d < half + B) {
            // lip: the top of the steep cut bank
            g.fillStyle(cutLight, 1).fillRect(x, py, B, B);
          } else if (d < half + TILE * 0.2) {
            // steep cut face, shaded at the foot
            const shade = (row + col) % 4 === 0 ? cutShadow : cutFace;
            g.fillStyle(shade, 1).fillRect(x, py, B, B);
          }
        }
      }
      return;
    }
    const deep = 0x1d5e4a;
    const mid = 0x2a7d5e;
    const streak = 0xbfe3c0;
    const shore = 0xd8b27a;
    const sandLo = 0xc8a46a;
    const half = TILE * 0.36;
    for (let py = TILE; py < (rows - 1) * TILE; py += B) {
      const cx = Math.round(((streamXf(py / TILE) + 0.5) * TILE) / B) * B;
      const row = py / B;
      for (let x = cx - TILE * 0.8; x <= cx + TILE * 0.8; x += B) {
        const d = Math.abs(x + B / 2 - cx);
        if (d < half - B) {
          const c = (row * 3 + Math.floor(x / B)) % 7 === 0 ? mid : deep;
          g.fillStyle(c, 1).fillRect(x, py, B, B);
        } else if (d < half + B) {
          g.fillStyle(shore, 1).fillRect(x, py, B, B);
        } else if (d < half + TILE * 0.25 && (row + Math.floor(x / B)) % 5 === 0) {
          g.fillStyle(sandLo, 1).fillRect(x, py, B, B);
        }
      }
      if ((row * 5) % 9 === 0) {
        g.fillStyle(streak, 0.85).fillRect(cx - half * 0.5 + (row % 3) * B, py, B * 3, B / 2);
      }
    }
  }

  private nearFishingCreek(): boolean {
    return isNearFishingCreek(
      Math.floor(this.player.x / TILE),
      Math.floor(this.player.y / TILE),
    );
  }

  private stopFishingVisuals(): void {
    this.bobber?.setVisible(false).setY(this.creekPos.y);
    this.fishBang?.setVisible(false);
  }

  /** Runs each frame while a line is in the water. Returns true if it used the frame. */
  private updateFishing(delta: number, moving: boolean): boolean {
    if (!this.fishing.active) return false;
    if (moving || !this.nearFishingCreek()) {
      this.fishing.cancel();
      this.stopFishingVisuals();
      this.hud.flash("You reeled the line in.");
      return false;
    }
    this.prompt.showAt(this.creekPos.x, this.creekPos.y, -44, "interact");
    const ev = this.fishing.update(delta);
    if (ev === "bite") {
      this.bobber?.setY(this.creekPos.y + 6);
      this.fishBang?.setVisible(true);
      GameAudio.play("fishBite");
    }
    if (ev === "missed") {
      GameAudio.play("fishFail");
      this.stopFishingVisuals();
      this.hud.flash("It got away.");
      return true;
    }
    const pressed = this.controls.consumeAction();
    if (pressed) {
      const res = this.fishing.press();
      this.stopFishingVisuals();
      if (res === "tooEarly") {
        GameAudio.play("fishFail");
        this.hud.flash("Too early. The fish spooked.");
      } else if (res === "caught") {
        GameAudio.play("fishCatch");
        const fish = rollCatch(getTownPeriod());
        if (GameState.addFishCatch(fish)) {
          this.hud.flash(
            fish.kind === "food"
              ? `You caught ${fish.label}. It's food in your pack.`
              : `You pulled up ${fish.label}.`,
          );
        } else {
          this.hud.flash("Your pack is full. You let it go.");
        }
        this.hud.refresh();
      }
    }
    return true;
  }

  /** Swap the creek between dry bed and water when the drought state changes. */
  private syncCreekWater(): void {
    const drained = !GameState.droughtFixed();
    if (!this.streamGfx || drained === this.creekDrained) return;
    this.streamGfx.clear();
    this.paintStream(this.streamGfx, drained);
    if (!drained) this.hud.flash("Water is back in the creek.");
  }

  private startFishing(): void {
    if (this.creekDrained) {
      this.hud.flash("The creek is dry. Fix the drought first.");
      return;
    }
    this.fishing.cast();
    GameAudio.play("fishCast");
    this.bobber?.setPosition(this.creekPos.x - 22, this.creekPos.y).setVisible(true);
    this.hud.flash("Line in. Wait for the bite, then tap the marker.");
  }

  private nearWantedBoard(): boolean {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    return (
      Math.max(
        Math.abs(pgx - WANTED_BOARD_TILE.gx),
        Math.abs(pgy - WANTED_BOARD_TILE.gy),
      ) <= 1
    );
  }

  private edgeHintUntil = 0;

  update(_time: number, delta: number): void {
    // A family line closes on the next action press (before menus gate input)
    if (this.familyTalk && this.controls.consumeAction()) {
      this.closeFamilyTalk();
    }
    if (this.campTalk && this.controls.consumeAction()) {
      this.advanceCampTalk();
    }
    if (this.hermitPanel && this.controls.consumeAction()) {
      this.closeHermitTalk();
    }
    if (this.settlerPanel && this.controls.consumeAction()) {
      this.advanceSettlerIntro();
    }
    const menuOpen = this.townMenusOpen();
    // Story beats: a due beat plays as soon as no menu is open (retries, so it is never missed)
    if (!menuOpen && this.time.now >= this.nextBeatCheckAt) {
      this.nextBeatCheckAt = this.time.now + 1500;
      this.maybeShowStoryBeat();
    }
    if (!menuOpen && !this.settlerPanel) {
      const resume = this.settlerResume;
      if (resume) {
        this.settlerResume = null;
        this.startSettlerIntro(resume.lines);
        this.settlerIndex = resume.index;
        this.showSettlerLine();
      } else {
        const lines = takeSettlerIntro(this.settlerName());
        if (lines) this.startSettlerIntro(lines);
      }
    }
    this.mae.setPaused(menuOpen);
    this.mae.update(this.time.now, delta);
    for (const r of this.residents) {
      r.setPaused(menuOpen);
      r.update(this.time.now, delta);
    }
    this.updateFamilies(this.time.now, delta);
    this.updateCampResidents(menuOpen, delta);
    this.updateStashLabels();
    // Temp name floats track Mae / residents / site workers / you
    syncTempNameFollowers(this.tempNameFollowers);
    this.refreshPeriodChrome();
    if (this.time.now > this.nextDroughtCheck) {
      this.nextDroughtCheck = this.time.now + 1000;
      this.syncCreekWater();
    }
    // Apply deferred Day↔Night camp swap after Boards close
    if (this.pendingNightCampResync && !menuOpen) {
      this.resyncNightCampVisuals();
    }

    // Caravan arrival / behind-park moves are wall-clock driven
    if (!menuOpen && GameState.activeArrival()) {
      this.updateArrivalVisuals();
    }
    if (!menuOpen && GameState.caravanParks().length > 0) {
      GameState.tickCaravanParks();
      this.syncParkedCaravanVisuals();
    }

    // Construction / arrival keep ticking on the day clock (even mid-visit)
    const arrivalActive = !!GameState.activeArrival();
    const tickMs = arrivalActive ? 400 : 2000;
    if (!menuOpen && this.time.now - this.lastConstructTickAt > tickMs) {
      this.lastConstructTickAt = this.time.now;
      if (
        arrivalActive ||
        GameState.data.lure.jobs.length > 0 ||
        firstReadyLure()
      ) {
        this.syncLureConstruction(false);
      }
      const wantToast = GameState.tickBarkeeperWantBuild();
      if (wantToast) {
        this.hud.flash(wantToast);
        this.time.delayedCall(600, () => this.reloadTownPreservePos());
      }
    }

    if (menuOpen) {
      // Freeze player while talking / picking rest; still refresh HP/pack badge
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.prompt.hide();
      this.controls.consumeAction();
      return;
    }

    const move = this.controls.getMoveVector();
    const stepFromX = this.player.x;
    const stepFromY = this.player.y;
    this.player.move(move);
    this.pushPlayerOutOfNpcs(stepFromX, stepFromY);
    this.hud.refresh();

    const actionReady = this.time.now >= this.actionUnlockAt;

    if (this.updateFishing(delta, move.x !== 0 || move.y !== 0)) return;

    const onFire = this.onCampfireTile();
    const besideFire = this.nearCampfire();
    const atFire = onFire || besideFire;

    // Gather everything in reach. List order is the old fixed priority and is
    // the fallback; when several are in reach the one the player FACES wins,
    // and tapping a specific target beats both.
    const isRegular = (id: string) =>
      id === RUST_LURE.id || id === CAL_LURE.id;
    const nearWorker = this.residents.find(
      (r) =>
        !isRegular(r.recipeId) &&
        r.isNear(this.player.x, this.player.y),
    );
    const nearMae = this.mae.isNear(this.player.x, this.player.y);
    const nearRegular = this.residents.find(
      (r) =>
        isRegular(r.recipeId) &&
        r.isNear(this.player.x, this.player.y),
    );
    const nearBoard = this.nearWantedBoard();
    // Tap a scenery piece with an epitaph (June's grave marker) to read it
    const epitaphPiece = GameState.sceneryPieces().find(
      (r) =>
        !!SCENERY[r.roadId as SceneryId]?.epitaph &&
        Math.max(
          Math.abs(Math.floor(this.player.x / TILE) - r.gx),
          Math.abs(Math.floor(this.player.y / TILE) - r.gy),
        ) <= 1,
    );

    const cands: InteractCand[] = [];
    const addTalk = (
      sprite: { x: number; y: number },
      lift: number,
      act: () => void,
    ) => cands.push({ x: sprite.x, y: sprite.y, lift, kind: "talk", act });
    const addBoard = () => {
      if (nearBoard)
        cands.push({
          x: this.wantedBoardPos.x,
          y: this.wantedBoardPos.y,
          lift: -40,
          kind: "read",
          act: () => this.openWantedBoard(),
        });
    };
    const addPeople = () => {
      if (nearWorker)
        addTalk(nearWorker.sprite, -42, () => this.talkToResident(nearWorker));
      if (nearMae) addTalk(this.mae.sprite, -42, () => this.openBuilderTalk());
      if (nearRegular)
        addTalk(nearRegular.sprite, -42, () => this.talkToResident(nearRegular));
    };

    const addDoor = () => {
      const enterable = this.nearestEnterableBuilding();
      if (enterable) {
        const door = this.doorWorldPos(enterable);
        cands.push({
          x: door.x,
          y: door.y,
          lift: -28,
          kind: "enter",
          act: () => {
            if (!actionReady) return;
            // Barkeeper asleep: the Saloon is closed, nobody goes in
            if (enterable.buildingId === "saloon" && this.saloonClosed()) {
              this.hud.flash("The saloon is closed for the night");
              return;
            }
            this.enterBuilding(enterable.buildingId);
          },
        });
      }
    };

    if (atFire) {
      // Rest is always an option beside the fire; people and the board first
      addPeople();
      addBoard();
      const firePos = this.campfireWorldPos();
      if (firePos)
        cands.push({
          x: firePos.x,
          y: firePos.y,
          // Higher than the other badges: the "Campfire" name label sits
          // just above the fire and the badge used to cover it.
          lift: -64,
          act: () => this.openCampfireRest(),
        });
      // A door you are facing must stay usable beside the fire. Listed last so
      // with no facing the fire still wins, as before.
      addDoor();
    } else {
      addDoor();
      addPeople();
      const nearFamily = this.families
        .flatMap((f) => f.members)
        .find((m) => m.isNear(this.player.x, this.player.y));
      if (nearFamily)
        addTalk(nearFamily.sprite, -40, () => this.talkToFamily(nearFamily));
      const nearCamp = this.campResidents.find(
        (c) => !this.campResidentInSchool(c.def) && c.member.isNear(this.player.x, this.player.y),
      );
      if (nearCamp)
        addTalk(nearCamp.member.sprite, -42, () => this.openCampTalk(nearCamp.def));
      addBoard();
      if (epitaphPiece) {
        const text = SCENERY[epitaphPiece.roadId as SceneryId].epitaph!;
        cands.push({
          x: (epitaphPiece.gx + 0.5) * TILE,
          y: (epitaphPiece.gy + 0.5) * TILE,
          lift: -30,
          kind: "read",
          act: () => this.hud.flash(text, 4200),
        });
      }
      if (this.nearHermit() && this.hermitSprite)
        addTalk(this.hermitSprite, -42, () => this.openHermitTalk());
      const supplyPost = this.nearSupplyPost();
      if (supplyPost)
        cands.push({
          x: supplyPost.x,
          y: supplyPost.y,
          lift: -34,
          kind: "read",
          act: () => {
            const line = GameState.useSupplyPost();
            this.hud.flash(line ?? "Nothing here yet. The hermit works while you're out.", 3800);
            this.hud.refresh();
          },
        });
      if (this.nearProspectorCache())
        cands.push({
          x: this.cachePos.x,
          y: this.cachePos.y,
          lift: -34,
          kind: "read",
          act: () => this.openProspectorCache(),
        });
      if (this.nearFishingCreek())
        cands.push({
          x: this.creekPos.x,
          y: this.creekPos.y,
          lift: -44,
          act: () => this.startFishing(),
        });
      const stash = this.nearStash();
      if (stash) {
        const anchor = this.buildingWorldPos(stash);
        cands.push({
          x: anchor.x,
          y: anchor.y,
          lift: -36,
          kind: "read",
          act: () => this.openStash(stash),
        });
      }
      const paintTarget = this.nearestPaintableOutdoor();
      if (paintTarget) {
        const anchor = this.buildingWorldPos(paintTarget);
        cands.push({
          x: anchor.x,
          y: anchor.y,
          lift: -36,
          act: () => this.openPaintPicker(paintTarget.id),
        });
      }
      const gate = this.nearestAdjacentGate();
      if (gate) {
        const kind = gate.getData("kind") as string;
        cands.push({
          x: gate.x,
          y: gate.y,
          lift: -36,
          kind: "enter",
          act: () => {
            if (kind === "cave" && GameState.caveNeedsTorch()) {
              // No light packed: ask first, and offer to make a torch right here
              this.prompt.hide();
              this.caveTorchPrompt.show(() => this.leaveTo("cave"));
            } else {
              this.leaveTo(kind);
            }
          },
        });
      }
    }

    runInteraction(this.controls, this.prompt, this.player, cands);
  }

  /** The finished Stash / Barn when the player is beside it (tap it to open storage). */
  private nearStash(): PlacedBuilding | null {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    let best: PlacedBuilding | null = null;
    let bestD = Infinity;
    for (const stash of GameState.stashPlacements()) {
      const { w, h } = GameState.footprintFor(stash.buildingId, stash.rotation);
      const d = Math.min(
        ...footprintTiles(stash.gx, stash.gy, w, h).map((t) =>
          Math.max(Math.abs(pgx - t.gx), Math.abs(pgy - t.gy)),
        ),
      );
      if (d <= 1 && d < bestD) {
        best = stash;
        bestD = d;
      }
    }
    return best;
  }

  private openStash(stash: PlacedBuilding): void {
    this.prompt.hide();
    this.stashBoard.show(`p:${stash.id}`, () => this.hud.refresh());
  }

  /** One name text per finished stash, shown only when the player is close. */
  private placeStashLabels(): void {
    this.stashLabels.clear();
    for (const stash of GameState.stashPlacements()) {
      const { w, h } = GameState.footprintFor(stash.buildingId, stash.rotation);
      const c = this.buildingWorldPos(stash);
      const label = makeTempNameLabel(this, c.x, c.y - (h * TILE) / 2 - 2, GameState.stashName(stash))
        .setVisible(true)
        .setAlpha(0)
        .setDepth(40);
      void w;
      if (this.cameras.getCamera("ui")) asWorld(this, label);
      this.stashLabels.set(stash.id, label);
    }
  }

  private updateStashLabels(): void {
    if (this.stashLabels.size === 0) return;
    for (const stash of GameState.stashPlacements()) {
      const label = this.stashLabels.get(stash.id);
      if (!label) continue;
      const c = this.buildingWorldPos(stash);
      const near = Math.hypot(this.player.x - c.x, this.player.y - c.y) <= TILE * 3;
      const name = GameState.stashName(stash);
      if (label.text !== name) label.setText(name);
      const target = near ? 1 : 0;
      label.setAlpha(label.alpha + (target - label.alpha) * 0.25);
    }
  }

  private openWantedBoard(): void {
    this.prompt.hide();
    this.wantedBoard.show((result) => {
      if (result === "accepted") {
        this.hud.flash("Job taken. Finish it in the Cave.");
      } else if (result === "turned_in") {
        this.hud.flash("Job complete. Your pack was updated.");
      }
      this.hud.refresh();
    });
  }

  /**
   * NPCs and builders are solid: a 20×20 box at each sprite's centre, the same
   * hitbox as the player. Overlaps push the player out along the shallow axis.
   */
  /**
   * Keeps the player out of townsfolk. A small overlap is nudged clear on the
   * shallow axis, but only onto open ground. If the nudge would shove the
   * player into a building or a corner, the step is undone instead, so the
   * player is never teleported into a wall.
   */
  private pushPlayerOutOfNpcs(fromX: number, fromY: number): void {
    const sprites: Phaser.GameObjects.Image[] = [
      ...this.residents.map((r) => r.sprite),
      this.mae.sprite,
      ...this.families.flatMap((f) => f.members.map((m) => m.sprite)),
      ...this.builders,
    ].filter((s) => s.active && s.visible);
    const overlaps = (px: number, py: number) =>
      sprites.some((s) => Math.abs(px - s.x) < 20 && Math.abs(py - s.y) < 20);
    if (!overlaps(this.player.x, this.player.y)) return;

    let x = this.player.x;
    let y = this.player.y;
    for (const s of sprites) {
      const dx = x - s.x;
      const dy = y - s.y;
      const ox = 20 - Math.abs(dx);
      const oy = 20 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) x += dx < 0 ? -ox : ox;
      else y += dy < 0 ? -oy : oy;
    }
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const open =
      !overlaps(x, y) &&
      [-9, 9].every((ox) =>
        [-9, 9].every((oy) =>
          isTownWalkableTile(
            Math.floor((x + ox) / TILE),
            Math.floor((y + oy) / TILE),
          ),
        ),
      );
    if (open) {
      body.reset(x, y);
    } else {
      body.reset(fromX, fromY);
    }
  }

  /** Build family members for every FAMILIES entry; placement is set each frame. */
  private spawnFamilies(): void {
    for (const p of this.familyPanels.values()) p.destroy();
    this.familyPanels.clear();
    this.familyTalk = null;
    for (const f of this.families) for (const m of f.members) m.destroy();
    this.families = FAMILIES.map((def) => {
      const make = (
        role: "spouse" | "kid",
        m: FamilyMemberDef,
      ) => {
        const member = new TownFamilyMember(
          this,
          { name: m.name, role, textureKey: m.textureKey, tint: m.tint, lines: m.lines },
          0,
          0,
        );
        this.familyPanels.set(member, new JrpgPanel(this, m.name));
        return member;
      };
      const spouse = make("spouse", def.spouse);
      const kids = def.kids.map((k) => make("kid", k));
      // Kids play with each other; an only child plays with the spouse
      kids.forEach((kid, i) => {
        const mate = kids.length > 1 ? kids[(i + 1) % kids.length]! : spouse;
        kid.setPlaymate(mate);
      });
      const members = [spouse, ...kids];
      return { def, members };
    });
  }

  /** Place each family from the cabin build state, Day clock and caravan beat. */
  private updateFamilies(time: number, delta: number): void {
    const arrival = GameState.activeArrival();
    const period = getTownPeriod();
    for (const f of this.families) {
      const home = GameState.data.placements.find(
        (p) => p.buildingId === f.def.homeBuildingId,
      );
      const homeState: FamilyHomeState = !home
        ? "none"
        : (home.phase ?? "complete") === "complete"
          ? "complete"
          : "building";
      const caravanBeat =
        arrival && home && arrival.placementId === home.id
          ? arrivalVisualBeat(arrival)
          : null;
      const constructing =
        !!home &&
        GameState.data.lure.jobs.some((j) => j.placementId === home.id);
      const place = familyPlace({
        home: homeState,
        period,
        constructing,
        caravanBeat,
      });
      const anchor =
        home
          ? (() => {
              const { w, h } = GameState.footprintFor(home.buildingId, home.rotation);
              return { gx: home.gx, gy: home.gy, w, h };
            })()
          : null;
      for (const m of f.members) {
        m.setPlace(place, anchor);
        // Walk / idle / play. Frozen while a menu is open, like the residents.
        if (!this.townMenusOpen()) m.update(time, delta);
      }
    }
  }

  // ── Camp residents (data/campResidents.ts) ─────────────────────────

  private spawnCampResidents(): void {
    for (const c of this.campResidents) c.member.destroy();
    this.campResidents = GameState.campResidentsHere().map((def) => {
      const member = new TownFamilyMember(
        this,
        { name: def.name, role: "spouse", textureKey: def.textureKey, lines: [] },
        0,
        0,
      );
      this.attachTempFollowLabel(member.sprite, def.name, -40);
      return { def, member };
    });
  }

  /**
   * Routine: by day near their haunt (e.g. June at Wes's marker) when it
   * stands, otherwise by the fire; evening and night always by the fire.
   */
  private updateCampResidents(paused: boolean, delta: number): void {
    // Someone may arrive mid-visit (map found, then back to town)
    if (this.campResidents.length !== GameState.campResidentsHere().length) {
      this.spawnCampResidents();
    }
    const fire = GameState.campfirePlacement();
    const period = getTownPeriod();
    for (const c of this.campResidents) {
      let anchor: { gx: number; gy: number; w: number; h: number } | null = null;
      const haunt =
        period === "day" && c.def.dayHaunt
          ? GameState.sceneryPieces().find((r) => r.roadId === c.def.dayHaunt)
          : undefined;
      // A haunt boxed in by buildings falls back to the fire
      if (
        haunt &&
        familyTilesAround(haunt.gx, haunt.gy, 1, 1, 1, isTownWanderTile).length > 0
      ) {
        anchor = { gx: haunt.gx, gy: haunt.gy, w: 1, h: 1 };
      } else if (fire) {
        const { w, h } = GameState.footprintFor(fire.buildingId, fire.rotation);
        anchor = { gx: fire.gx, gy: fire.gy, w, h };
      } else {
        // No fire yet: she waits where the caravan stopped, by Mae's camp
        anchor = { gx: 5, gy: 5, w: 1, h: 1 };
      }
      c.member.setPlace("yard", anchor);
      // Evening and night she sleeps by the fire: no wandering, same as Mae.
      const asleep = period !== "day";
      if (!paused && !asleep) c.member.update(this.time.now, delta);
      // Miss Hale teaches inside the schoolhouse by day
      c.member.sprite.setVisible(!this.campResidentInSchool(c.def));
    }
  }

  private campResidentInSchool(def: CampResidentDef): boolean {
    return (
      def.id === "teacher" &&
      getTownPeriod() === "day" &&
      GameState.completedBuildings().includes("schoolhouse")
    );
  }

  private openCampTalk(def: CampResidentDef): void {
    this.prompt.hide();
    this.closeCampTalk();
    const talk = campTalk(def, {
      introSeen: GameState.isStoryBeatSeen(campIntroKey(def.id)),
      wants: GameState.campWantViews(def),
      roll: Math.random(),
    });
    if (talk.marksIntro) GameState.markStoryBeatSeen(campIntroKey(def.id));
    // Wish already done: they notice right away and the lines say thanks
    if (talk.action?.kind === "complete") this.finishCampWant(talk.action.wantId);
    this.campTalk = {
      panel: new JrpgPanel(this, def.name),
      def,
      lines: talk.lines,
      index: 0,
      talk,
    };
    this.campTalk.panel.show();
    this.showCampLine();
  }

  private showCampLine(): void {
    const t = this.campTalk;
    if (!t) return;
    const last = t.index >= t.lines.length - 1;
    t.panel.body.setText(t.lines[t.index] ?? "");
    const act = t.talk.action;
    if (last && act?.kind === "accept") {
      t.panel.setTiles([
        { label: act.label, tone: "normal", run: () => this.acceptCampWant(act.wantId) },
        { label: "Not now", tone: "exit", run: () => this.closeCampTalk() },
      ]);
      return;
    }
    t.panel.setTiles([
      {
        label: last ? "Okay" : "Next",
        tone: last ? "exit" : "normal",
        run: () => this.advanceCampTalk(),
      },
    ]);
  }

  private advanceCampTalk(): void {
    const t = this.campTalk;
    if (!t) return;
    if (t.index >= t.lines.length - 1) {
      // The accept choice needs a tap; a bare action press means "not now"
      this.closeCampTalk();
      return;
    }
    t.index += 1;
    this.showCampLine();
  }

  private acceptCampWant(wantId: string): void {
    const t = this.campTalk;
    if (!t) return;
    const def = wantById(wantId);
    const res = GameState.acceptTableWant(wantId);
    let line: string;
    if (res === "busy") {
      line = "Sounds like you've got your hands full. Ask me again when you've helped the others.";
    } else if (def && GameState.isTableWantMet(def)) {
      // e.g. the map is already in your pack: she copies it on the spot
      this.finishCampWant(wantId);
      line = def.ready;
    } else {
      line = def?.accepted ?? "";
    }
    t.talk = { ...t.talk, action: null };
    t.lines = [line];
    t.index = 0;
    this.showCampLine();
  }

  private finishCampWant(wantId: string): void {
    GameState.completeTableWant(wantId);
    const toast = GameState.takePendingWishToast();
    if (toast) this.time.delayedCall(300, () => this.hud.flash(toast));
    this.hud.refresh();
  }

  private closeCampTalk(): void {
    const t = this.campTalk;
    this.campTalk = null;
    t?.panel.clearTiles();
    t?.panel.hide();
    t?.panel.destroy();
  }

  private talkToFamily(member: TownFamilyMember): void {
    this.prompt.hide();
    this.closeFamilyTalk();
    const panel = this.familyPanels.get(member);
    if (!panel) return;
    const line =
      member.lines[Math.floor(Math.random() * member.lines.length)] ?? "";
    panel.body.setText(line);
    // setTiles lays out the window and gives the tap-to-close button
    panel.setTiles([
      { label: "Okay", tone: "exit", run: () => this.closeFamilyTalk() },
    ]);
    panel.show();
    this.familyTalk = panel;
  }

  /** Name of the settler whose caravan just arrived (for the intro fallback). */
  private settlerName(): string {
    const id = GameState.data.lure.jobs[0]?.recipeId;
    return (id && lureById(id)?.specialistName) || "Settler";
  }

  private startSettlerIntro(lines: string[]): void {
    if (lines.length === 0) return;
    this.settlerPanel?.destroy();
    this.settlerPanel = new JrpgPanel(this, "New settler");
    this.settlerLines = lines;
    this.settlerIndex = 0;
    this.settlerPanel.show();
    this.showSettlerLine();
  }

  private showSettlerLine(): void {
    const panel = this.settlerPanel;
    if (!panel) return;
    const last = this.settlerIndex >= this.settlerLines.length - 1;
    panel.body.setText(this.settlerLines[this.settlerIndex] ?? "");
    panel.setTiles([
      {
        label: last ? "Okay" : "Next",
        tone: last ? "exit" : "normal",
        run: () => this.advanceSettlerIntro(),
      },
    ]);
  }

  private advanceSettlerIntro(): void {
    if (!this.settlerPanel) return;
    if (this.settlerIndex >= this.settlerLines.length - 1) {
      this.closeSettlerIntro();
      return;
    }
    this.settlerIndex += 1;
    this.showSettlerLine();
  }

  private closeSettlerIntro(): void {
    const panel = this.settlerPanel;
    this.settlerPanel = null;
    this.settlerLines = [];
    this.settlerIndex = 0;
    panel?.clearTiles();
    panel?.hide();
    panel?.destroy();
  }

  private closeFamilyTalk(): void {
    this.familyTalk?.clearTiles();
    this.familyTalk?.hide();
    this.familyTalk = null;
  }

  private talkToResident(resident: TownResident): void {
    const recipe = lureById(resident.recipeId);
    const name = recipe?.specialistName ?? "Neighbor";
    if (resident.recipeId === RUST_LURE.id) {
      this.prompt.hide();
      this.rustDialogue.show((result) => {
        if (result === "rewarded") {
          this.hud.flash(GameState.takePendingWishToast() ?? "Rust set out a porch stool.");
          this.time.delayedCall(500, () => this.reloadTownPreservePos());
        } else if (result === "wantAccepted") {
          this.hud.flash("Rust wants a campfire near his cabin.");
          this.time.delayedCall(400, () => this.reloadTownPreservePos());
        } else if (result === "traded") {
          this.hud.refresh();
        }
      });
      return;
    }
    if (resident.recipeId === CAL_LURE.id) {
      this.prompt.hide();
      this.calDialogue.show((result) => {
        if (result === "rewarded") {
          this.hud.flash(GameState.takePendingWishToast() ?? "Cal's well is built near his porch.");
          this.time.delayedCall(500, () => this.reloadTownPreservePos());
        } else if (result === "wantAccepted") {
          this.hud.flash("Cal wants a well near his cabin.");
          // Glow is Build-only — no Town yard redraw
        } else if (result === "traded") {
          this.hud.refresh();
        }
      });
      return;
    }
    if (resident.recipeId === BARKEEPER_LURE.id) {
      this.prompt.hide();
      this.barkeeperBoard.show((result) => {
        if (result === "rewarded") {
          this.hud.flash("Porch lantern hung");
          this.time.delayedCall(500, () => this.reloadTownPreservePos());
        } else if (result === "wantAccepted") {
          // Zone glow shows in Build mode only — toast here is enough on Town walk
          this.hud.flash("The barkeeper wants a well near the Saloon.");
        } else if (result === "bought") {
          this.hud.refresh();
        }
      });
      return;
    }
    if (resident.recipeId === TRADER_LURE.id) {
      this.prompt.hide();
      if (!GameState.canOpenTraderShop()) {
        this.hud.flash("The trader is away. Come back when the Trading Post is open.");
        return;
      }
      this.traderBoard.show((result) => {
        if (result === "traded") {
          this.hud.flash("Pack updated");
        }
        this.hud.refresh();
      });
      return;
    }
    if (resident.recipeId === SMITH_LURE.id) {
      this.prompt.hide();
      if (!GameState.canOpenCraftBench()) {
        this.hud.flash("The smith is away. Come back when the Workshop is open.");
        return;
      }
      this.smithBoard.show((result) => {
        if (result === "crafted") {
          this.hud.flash("Tools ready");
        } else if (result === "tipped") {
          this.hud.flash("Smith's tip");
        } else if (result === "edged") {
          this.hud.flash("Sharpened");
        }
        this.hud.refresh();
      });
      return;
    }
    const job = jobIdForRecipe(resident.recipeId);
    if (job) {
      this.hud.flash(dayJobToast(job));
      return;
    }
    this.hud.flash(`${name}: I'm done working for today.`);
  }

  private campfireWorldPos(): { x: number; y: number } | null {
    const fire = GameState.campfirePlacement();
    if (!fire) return null;
    const { w, h } = GameState.footprintFor(fire.buildingId, fire.rotation);
    return {
      x: (fire.gx + w / 2) * TILE,
      y: (fire.gy + h / 2) * TILE,
    };
  }

  private doorWorldPos(placed: PlacedBuilding): { x: number; y: number } {
    const { w, h } = GameState.footprintFor(placed.buildingId, placed.rotation);
    const door = doorWorldMark(placed.gx, placed.gy, w, h, placed.rotation);
    return { x: door.x, y: door.y };
  }

  /** Saloon is shut while its barkeeper sleeps in the back room. */
  private saloonClosed(): boolean {
    return (
      GameState.isSpecialistSettled(BARKEEPER_LURE.id) &&
      !GameState.isSpecialistBusyOnJob(BARKEEPER_LURE.id) &&
      ownerSleepsAtHome("barkeeper", true)
    );
  }

  private enterBuilding(buildingId: BuildingId): void {
    this.prompt.destroy();
    this.controls.destroy();
    this.dialogue.destroy();
    this.restMenu.destroy();
    this.rustDialogue.destroy();
    this.calDialogue.destroy();
    this.barkeeperBoard.destroy();
    this.traderBoard.destroy();
    this.stashBoard.destroy();
    this.smithBoard.destroy();
    this.wantedBoard.destroy();
    this.paintPicker.destroy();
    this.scene.start("Interior", {
      buildingId,
      returnX: this.player.x,
      returnY: this.player.y,
    });
  }

  private openBuilderTalk(): void {
    this.prompt.hide();
    GameState.markCoachMae();
    if (GameState.data.tutorial.firstForestReturn) {
      GameState.markCoachReturnMae();
    }

    const advice = buildAdvice();
    const playerGx = Math.floor(this.player.x / TILE);
    const playerGy = Math.floor(this.player.y / TILE);
    this.dialogue.show(
      advice,
      (result) => {
        if (result === "build") {
          GameState.markCoachReturnMae();
          this.cancelPendingTownReloads();
          this.prompt.destroy();
          this.controls.destroy();
          this.dialogue.destroy();
          this.restMenu.destroy();
          this.rustDialogue.destroy();
          this.calDialogue.destroy();
          this.barkeeperBoard.destroy();
          this.traderBoard.destroy();
          this.stashBoard.destroy();
          this.smithBoard.destroy();
          this.wantedBoard.destroy();
          this.paintPicker.destroy();
          this.beatBoard.destroy();
          this.scene.start("Build");
          return;
        }
        if (result === "upgrade") {
          // A2: mats handed over — flash raise toast + redraw scaffold/worker
          const job = GameState.data.lure.jobs.find(
            (j) => j.kind === "upgrade" || isUpgradeRecipeId(j.recipeId),
          );
          const recipe = job ? upgradeById(job.recipeId) : null;
          this.hud.flash(recipe?.raisingToast ?? "Upgrade in progress…");
          this.scheduleTownReload(450);
          return;
        }
        if (result === "demolish") {
          // Soft sell-back — toast + redraw cleared footprint / NPCs
          const toast = this.dialogue.consumeDemolishToast();
          if (toast) this.hud.flash(toast);
          this.scheduleTownReload(450);
        }
      },
      { playerGx, playerGy },
    );
  }

  private leaveTo(kind: string, floorChosen = false): void {
    // Cave gate: pick a reached floor first (only when there is a choice)
    if (kind === "cave" && !floorChosen) {
      const floors = GameState.caveReachableFloors();
      if (floors.length > 1) {
        this.caveFloorPicker.show(floors, (floor) => {
          GameState.setCaveEntryFloor(floor);
          this.leaveTo("cave", true);
        });
        return;
      }
    }
    this.cancelPendingTownReloads();
    this.prompt.destroy();
    this.controls.destroy();
    this.dialogue.destroy();
    this.restMenu.destroy();
    this.rustDialogue.destroy();
    this.calDialogue.destroy();
    this.barkeeperBoard.destroy();
    this.traderBoard.destroy();
    this.stashBoard.destroy();
    this.smithBoard.destroy();
    this.wantedBoard.destroy();
    this.paintPicker.destroy();
    this.beatBoard.destroy();
    if (kind === "forest") this.scene.start("Forage");
    else if (kind === "cave") this.scene.start("Dungeon");
  }
}
