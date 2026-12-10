/**
 * Boot: load save, generate placeholder textures, jump into Town.
 */

import { BUILDINGS } from "../data/buildings";
import { resolveBuildingColors } from "../data/buildingPaint";
import {
  makeBossTexture,
  makeLarsBossTexture,
  makeBuildingMenuIcons,
  makeCaravanTextures,
  makeCaveTextures,
  makeForestGroundTextures,
  makeCharacterTextures,
  makeDoorTextures,
  makeFenceTexture,
  makeGateTextures,
  makeWantedBoardTexture,
  makePorchLanternTexture,
  makeGroundTextures,
  makeRoadAutotiles,
  makeRoadTextures,
  makeSceneryTextures,
} from "../art/jrpgArt";
import Phaser from "phaser";
import { makePlaceableIcons } from "../ui/placeableIconArt";
import { GameAudio } from "../audio/GameAudio";
import { preferredDoorSpawnTile } from "../data/doorFacing";
import {
  TILE,
  WANTED_BOARD_TILE,
  inBounds,
  isBorder,
  isReservedTownProp,
} from "../data/townGrid";
import { GameState } from "../GameState";
import {
  setMoonPhaseOverride,
  setTownPeriodOverride,
  type MoonPhase,
} from "../systems/townTime";
import { APP_VERSION, APP_VERSION_NOTES } from "../../version";
import { Fonts, Theme } from "../ui/theme";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  create(): void {
    GameState.load();
    const params = new URLSearchParams(window.location.search);
    // Test seed for phone / Try Live: ?mats=100 keeps town, fills every resource
    const matsParam = params.get("mats");
    if (matsParam) {
      const n = Number.parseInt(matsParam, 10);
      if (Number.isFinite(n) && n > 0) {
        GameState.seedAllMaterials(n);
      }
    }
    // ?interiors=1 places Mae's hut + Saloon + Stash + Homestead (if missing) for door playtests
    if (params.get("interiors") === "1") {
      GameState.seedEnterableBuildings();
    }
    // ?watchtower=1 finishes a Watchtower (dungeonHint) for WES-39 scout-ping Try Live
    if (params.get("watchtower") === "1") {
      GameState.debugForceWatchtowerComplete();
    }
    // ?tradingpost=1 plants Campfire+Stash+Trading Post site + mats (Lure C Try Live)
    // ?tradingpost=done also force-finishes so trader routines are ready immediately
    const tradingPost = params.get("tradingpost");
    if (tradingPost === "1" || tradingPost === "done") {
      GameState.debugForceTradingPostReady();
      if (tradingPost === "done") {
        GameState.debugForceFinishConstruction();
      }
    }
    // ?barkeeper=done settles Saloon barkeeper + mats for goods trade Try Live
    if (params.get("barkeeper") === "done") {
      GameState.debugForceBarkeeperSettled();
    }
    // ?tradershop=1 — finished Trading Post + settled trader + soft mats (WES-98)
    const startTraderShop = params.get("tradershop") === "1";
    let traderShopSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startTraderShop) {
      traderShopSpawn = GameState.seedTraderShopPlaytest();
    }
    // ?craftbench=1 — finished Workshop + settled smith + Canyon mats (WES-99)
    // ?smith=1 — same gate + Tip/Edge mats + nicked HP (WES-116 soft consult)
    const startCraftBench = params.get("craftbench") === "1";
    const startSmithConsult = params.get("smith") === "1";
    let craftBenchSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startSmithConsult) {
      craftBenchSpawn = GameState.seedSmithConsultPlaytest();
    } else if (startCraftBench) {
      craftBenchSpawn = GameState.seedCraftBenchPlaytest();
    }
    // ?routines=1 settles Mae hut + ops specialists for job×period Try Live (WES-89)
    if (params.get("routines") === "1") {
      GameState.seedNpcJobRoutines();
    }
    // ?bedsleep=1 — Mae hut + Rust/Cal cabins; Eve/Night bed sleepers (WES-144)
    const startBedSleep = params.get("bedsleep") === "1";
    let bedSleepSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startBedSleep) {
      bedSleepSpawn = GameState.seedBedSleepPlaytest();
    }
    // ?dayops=1 — Saloon/Workshop/Post settled; Day indoor ops (WES-144)
    const startDayOps = params.get("dayops") === "1";
    let dayOpsSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startDayOps) {
      dayOpsSpawn = GameState.seedDayOpsPlaytest();
    }
    // ?period=evening|night|day — jump the town clock
    const periodParam = params.get("period");
    if (
      periodParam === "day" ||
      periodParam === "evening" ||
      periodParam === "night"
    ) {
      setTownPeriodOverride(periodParam);
    } else if (startBedSleep) {
      // Default Evening so cabin/hut bed sleep is the first read
      setTownPeriodOverride("evening");
    } else if (startDayOps) {
      // Default Day so indoor-native shops read as open/operating
      setTownPeriodOverride("day");
    } else if (startCraftBench || startSmithConsult) {
      // Day indoor ops — anvil Board is the first indoor read
      setTownPeriodOverride("day");
    } else if (startTraderShop) {
      // Day indoor ops — Post counter shop is the first indoor read
      setTownPeriodOverride("day");
    } else if (params.get("routines") === "1") {
      // Default Day so outdoor yard / indoor ops coexist by job
      setTownPeriodOverride("day");
    }
    // ?moon=new|waxing|full|waning — pin outdoor Night moon (WES-99 Try Live)
    const moonParam = params.get("moon");
    if (
      moonParam === "new" ||
      moonParam === "waxing" ||
      moonParam === "full" ||
      moonParam === "waning"
    ) {
      setMoonPhaseOverride(moonParam as MoonPhase);
    }
    this.makeTextures();

    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(Theme.bgCss);

    this.add
      .text(width / 2, height / 2 - 40, "Dustwell", {
        fontFamily: Fonts.display,
        fontSize: "28px",
        color: Theme.ink,
        align: "center",
      })
      .setOrigin(0.5);

    this.add
      .text(
        width / 2,
        height / 2 + 8,
        `Rebuild a dusty frontier town · v${APP_VERSION}`,
        {
          fontFamily: Fonts.body,
          fontSize: "15px",
          color: Theme.inkMutedCss,
        },
      )
      .setOrigin(0.5);

    this.add
      .text(width / 2, height / 2 + 28, APP_VERSION_NOTES, {
        fontFamily: Fonts.body,
        fontSize: "12px",
        color: Theme.inkMutedCss,
        align: "center",
      })
      .setOrigin(0.5);

    const seeded = matsParam && Number.parseInt(matsParam, 10) > 0;
    this.add
      .text(
        width / 2,
        height / 2 + 50,
        seeded ? `Tap to start · pack seeded ×${matsParam}` : "Tap to start",
        {
          fontFamily: Fonts.body,
          fontSize: "18px",
          color: Theme.accentCss,
        },
      )
      .setOrigin(0.5);

    // ?dungeon=1 jumps straight into the Cave after the boot tap (scout-ping / floor tests)
    const startDungeon = params.get("dungeon") === "1";
    // ?wanted=1 seeds a ready Ore haul + spawns beside the Wanted board (D6 Try Live)
    const startWanted = params.get("wanted") === "1";
    // ?blueprint=1 unlocks Floor 3 tower plans (Watchtower + Scout lure)
    // ?blueprint=all unlocks every milestone scrap
    const blueprintParam = params.get("blueprint");
    if (blueprintParam === "1" || blueprintParam === "all") {
      GameState.debugUnlockBlueprints(blueprintParam === "all");
    }
    // ?georama=1 — early Cave-teaches seed: tower plans + campfire/stash mats
    if (params.get("georama") === "1") {
      GameState.debugUnlockBlueprints(false);
      if (!GameState.hasCampfire()) {
        GameState.seedEnterableBuildings();
      }
      GameState.seedAllMaterials(40);
    }
    // ?caveengine=1 — set 1 phone seed: Night camp + want zone (Build) + Mae Cave tips
    const startCaveEngine = params.get("caveengine") === "1";
    let caveEngineSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startCaveEngine) {
      caveEngineSpawn = GameState.seedCaveEnginePlaytest();
      setTownPeriodOverride("night");
    }
    // ?caravanpath=1 — WES-108: ready lure + roads, no pad; Day caravan→site
    const startCaravanPath = params.get("caravanpath") === "1";
    let caravanPathSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startCaravanPath) {
      caravanPathSpawn = GameState.seedCaravanPathPlaytest();
      setTownPeriodOverride("day");
    }
    // ?regtrade=1 — Regular soft trade: Rust + Cal settled, Day, thin mats
    const startRegTrade = params.get("regtrade") === "1";
    let regTradeSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startRegTrade) {
      regTradeSpawn = GameState.seedRegularSoftTradePlaytest();
      setTownPeriodOverride("day");
    }
    // ?cal=1 — WES-100: Saloon + Rust + Cal settled; Eve pin for Saloon Regulars
    const startCal = params.get("cal") === "1";
    // ?calwant=1 — Cal soft multi-want: settled + idle want, Day porch
    const startCalWant = params.get("calwant") === "1";
    let calSpawn: { spawnX: number; spawnY: number } | null = null;
    let calWantSpawn: { spawnX: number; spawnY: number } | null = null;
    if (!startRegTrade && startCalWant) {
      calWantSpawn = GameState.seedCalWantPlaytest();
      setTownPeriodOverride("day");
    } else if (!startRegTrade && startCal) {
      calSpawn = GameState.seedCalPlaytest();
      setTownPeriodOverride("evening");
    }
    // ?prosper=1 — WES-87: roads + both cabins + satisfied want ≥ Settled; Day Mae
    const startProsper = params.get("prosper") === "1";
    let prosperSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startProsper) {
      prosperSpawn = GameState.seedProsperityPlaytest();
      setTownPeriodOverride("day");
    }
    // ?roads=1 — roads matter: Campfire + Saloon + road run + Day Mae; thin HP
    const startRoadsMatter = params.get("roads") === "1";
    let roadsMatterSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startRoadsMatter) {
      roadsMatterSpawn = GameState.seedRoadsMatterPlaytest();
      setTownPeriodOverride("day");
    }
    // ?demolish=1 — soft sell-back: ≥2 finished landmarks + Day Mae Board
    const startDemolish = params.get("demolish") === "1";
    let demolishSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startDemolish) {
      demolishSpawn = GameState.seedDemolishPlaytest();
      setTownPeriodOverride("day");
    }
    // ?barkeeper=done — spawn by the Saloon door for goods-trade Try Live
    const startBarkeeper = params.get("barkeeper") === "done";
    // ?fireTalk=1 — Mae hut + campfire on her yard; Day pinned for Talk-vs-Rest A check
    const startFireTalk = params.get("fireTalk") === "1";
    // ?homestead=1 — Campfire + Homestead; spawn at the door for bed Rest Try Live
    const startHomestead = params.get("homestead") === "1";
    // ?routines=1 — spawn mid-town for Day outdoor worker read
    const startRoutines = params.get("routines") === "1";
    // ?want=1 — immigrant wants v1: settled barkeeper + Well near Saloon, Day porch
    const startWant = params.get("want") === "1";
    // ?craftwant=1 — craft → want wire: active barkeeper want + layout met + nail kit
    const startCraftWant = params.get("craftwant") === "1";
    if (startWanted) {
      GameState.debugSeedWantedReady();
    }
    let fireTalkSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startFireTalk) {
      fireTalkSpawn = GameState.seedFireTalkPriority();
      setTownPeriodOverride("day");
    }
    let homesteadSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startHomestead) {
      homesteadSpawn = GameState.seedHomesteadRest();
    }
    let routinesSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startRoutines) {
      // Seed already ran above; only need spawn coords
      routinesSpawn = { spawnX: 5.5 * TILE, spawnY: 5.5 * TILE };
    }
    let wantSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startWant) {
      wantSpawn = GameState.seedBarkeeperWantPlaytest();
      setTownPeriodOverride("day");
    }
    let craftWantSpawn: { spawnX: number; spawnY: number } | null = null;
    if (startCraftWant) {
      craftWantSpawn = GameState.seedCraftWantPlaytest();
      // Day porch — barkeeper Ask → › Use nail kit
      setTownPeriodOverride("day");
    }
    this.input.once("pointerdown", () => {
      // First gesture unlocks Web Audio on mobile browsers
      GameAudio.unlock();
      if (startDungeon) {
        this.scene.start("Dungeon");
        return;
      }
      if (startCaveEngine && caveEngineSpawn) {
        this.scene.start("Town", {
          spawnX: caveEngineSpawn.spawnX,
          spawnY: caveEngineSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startCaravanPath && caravanPathSpawn) {
        this.scene.start("Town", {
          spawnX: caravanPathSpawn.spawnX,
          spawnY: caravanPathSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startRegTrade && regTradeSpawn) {
        this.scene.start("Town", {
          spawnX: regTradeSpawn.spawnX,
          spawnY: regTradeSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startCalWant && calWantSpawn) {
        this.scene.start("Town", {
          spawnX: calWantSpawn.spawnX,
          spawnY: calWantSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startCal && calSpawn) {
        this.scene.start("Town", {
          spawnX: calSpawn.spawnX,
          spawnY: calSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startProsper && prosperSpawn) {
        this.scene.start("Town", {
          spawnX: prosperSpawn.spawnX,
          spawnY: prosperSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startRoadsMatter && roadsMatterSpawn) {
        this.scene.start("Town", {
          spawnX: roadsMatterSpawn.spawnX,
          spawnY: roadsMatterSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startDemolish && demolishSpawn) {
        this.scene.start("Town", {
          spawnX: demolishSpawn.spawnX,
          spawnY: demolishSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startWanted) {
        // One tile west of the Wanted board — floating A ready
        const gx = WANTED_BOARD_TILE.gx - 1;
        const gy = WANTED_BOARD_TILE.gy;
        this.scene.start("Town", {
          spawnX: (gx + 0.5) * TILE,
          spawnY: (gy + 0.5) * TILE,
          skipHeal: true,
        });
        return;
      }
      if (startWant && wantSpawn) {
        this.scene.start("Town", {
          spawnX: wantSpawn.spawnX,
          spawnY: wantSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startCraftWant && craftWantSpawn) {
        this.scene.start("Town", {
          spawnX: craftWantSpawn.spawnX,
          spawnY: craftWantSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if ((startCraftBench || startSmithConsult) && craftBenchSpawn) {
        this.scene.start("Town", {
          spawnX: craftBenchSpawn.spawnX,
          spawnY: craftBenchSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startTraderShop && traderShopSpawn) {
        this.scene.start("Town", {
          spawnX: traderShopSpawn.spawnX,
          spawnY: traderShopSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startBarkeeper) {
        const saloon = GameState.data.placements.find(
          (p) => p.buildingId === "saloon",
        );
        if (saloon) {
          const { w, h } = GameState.footprintFor(
            saloon.buildingId,
            saloon.rotation,
          );
          const spawn = preferredDoorSpawnTile(
            saloon.gx,
            saloon.gy,
            w,
            h,
            saloon.rotation,
            (tx, ty) =>
              !inBounds(tx, ty) ||
              isBorder(tx, ty) ||
              isReservedTownProp(tx, ty),
          );
          this.scene.start("Town", {
            spawnX: (spawn.gx + 0.5) * TILE,
            spawnY: (spawn.gy + 0.5) * TILE,
            skipHeal: true,
          });
          return;
        }
      }
      if (startFireTalk && fireTalkSpawn) {
        this.scene.start("Town", {
          spawnX: fireTalkSpawn.spawnX,
          spawnY: fireTalkSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startHomestead && homesteadSpawn) {
        this.scene.start("Town", {
          spawnX: homesteadSpawn.spawnX,
          spawnY: homesteadSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startRoutines && routinesSpawn) {
        this.scene.start("Town", {
          spawnX: routinesSpawn.spawnX,
          spawnY: routinesSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startBedSleep && bedSleepSpawn) {
        this.scene.start("Town", {
          spawnX: bedSleepSpawn.spawnX,
          spawnY: bedSleepSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      if (startDayOps && dayOpsSpawn) {
        this.scene.start("Town", {
          spawnX: dayOpsSpawn.spawnX,
          spawnY: dayOpsSpawn.spawnY,
          skipHeal: true,
        });
        return;
      }
      this.scene.start("Town");
    });
  }

  private makeTextures(): void {
    // Shared world tiles used by every outdoor / dungeon scene
    const mk = (key: string, color: number, size = 32) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(color, 1);
      g.fillRect(0, 0, size, size);
      g.lineStyle(1, 0x000000, 0.15);
      g.strokeRect(0, 0, size, size);
      g.generateTexture(key, size, size);
      g.destroy();
    };

    mk("tile-dust", 0xb89a6a);
    mk("tile-dirt", 0x8a6e45);
    mk("tile-adobe", 0xc4a574);
    mk("tile-canyon", 0x6b4e3a);
    mk("tile-wall", 0x3d2a1a);
    mk("tile-plot", 0x5a4632);
    // JRPG art kit (docs/design/art-style.md): scenery first so the legacy
    // block-art below is skipped for the same keys.
    makeSceneryTextures(this, 50);
    makeGroundTextures(this, TILE);
    makeRoadTextures(this, 50);
    makeRoadAutotiles(this, TILE);
    makeFenceTexture(this, TILE);
    makeDoorTextures(this);
    makeCharacterTextures(this);
    makeCaveTextures(this);
    makeBossTexture(this);
    makeLarsBossTexture(this);
    makeCaravanTextures(this);
    makeForestGroundTextures(this);
    makeBuildingMenuIcons(
      this,
      (
        [
          "saloon",
          "workshop",
          "watchtower",
          "trading_post",
          "maes_hut",
          "rusts_cabin",
          "cals_cabin",
          "homestead",
          "well",
          "stash",
        ] as const
      ).map((id) => {
        const { w, h } = BUILDINGS[id].footprint;
        const c = resolveBuildingColors(id, undefined);
        return { id, w, h, wall: c.wall, roof: c.roof };
      }),
    );
    makeGateTextures(this, TILE);
    makeWantedBoardTexture(this);
    makePorchLanternTexture(this);
    this.makeRoadTextures();
    this.makeSceneryTextures();
    makePlaceableIcons(this);
    mk("tile-forage", 0x9aaf6a);
    mk("pickup", 0xd4c4a0, 16);
    mk("chest", 0xd4a017, 24);
    mk("exit", 0x5ad4a0, 28);
    this.makeCaveWallLanternTextures();
    this.makeCoyoteTexture();
    mk("enemy-bandit", 0x6b3030, 28);
    this.makeDenTextures();
    this.makeBossTexture();
    this.makeFloorMapTexture();
    this.makeRiderMapTexture();
    this.makeBlueprintScrapTexture();

    this.makeIconTextures();
    this.makeMaterialIconTextures();
    this.makeCraftIconTextures();
  }

  /**
   * Craft Board tile silhouettes (WES craft image tiles) — 40×40 forge icons.
   * Read as the crafted thing on a phone tile; BootScene-generated shapes OK v1.
   */
  private makeCraftIconTextures(): void {
    // Pocket watch — brass rim + face + hand
    if (!this.textures.exists("icon-craft-pocket-watch")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xc4a574, 1);
      g.fillCircle(20, 20, 16);
      g.fillStyle(0xe0c090, 1);
      g.fillCircle(20, 20, 13);
      g.fillStyle(0x2e2118, 1);
      g.fillCircle(20, 20, 2);
      g.fillRect(19, 8, 2, 12);
      g.fillStyle(0xd4a05a, 1);
      g.fillRect(18, 4, 4, 3);
      g.generateTexture("icon-craft-pocket-watch", 40, 40);
      g.destroy();
    }

    // Torch — stick + warm flame
    if (!this.textures.exists("icon-craft-torch")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x6b4428, 1);
      g.fillRoundedRect(17, 16, 6, 20, 1);
      g.fillStyle(0xe8a040, 1);
      g.fillTriangle(20, 2, 10, 18, 30, 18);
      g.fillStyle(0xffe080, 0.95);
      g.fillCircle(20, 12, 5);
      g.fillStyle(0xfff0c0, 0.9);
      g.fillCircle(20, 9, 2.5);
      g.generateTexture("icon-craft-torch", 40, 40);
      g.destroy();
    }

    // Nail kit — small crate + three nails
    if (!this.textures.exists("icon-craft-nail-kit")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x8b5a2b, 1);
      g.fillRoundedRect(6, 18, 28, 16, 2);
      g.fillStyle(0x5a3a22, 1);
      g.fillRect(6, 24, 28, 3);
      g.fillStyle(0xa8b0b8, 1);
      g.fillRect(11, 6, 3, 16);
      g.fillRect(19, 4, 3, 18);
      g.fillRect(27, 8, 3, 14);
      g.fillStyle(0xd4a05a, 1);
      g.fillTriangle(12.5, 4, 10, 8, 15, 8);
      g.fillTriangle(20.5, 2, 18, 6, 23, 6);
      g.fillTriangle(28.5, 6, 26, 10, 31, 10);
      g.generateTexture("icon-craft-nail-kit", 40, 40);
      g.destroy();
    }

    // Axe — wooden haft, steel head
    if (!this.textures.exists("icon-craft-axe")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3a2414, 1);
      g.fillRect(17, 6, 6, 32);
      g.fillStyle(0x8b5a2b, 1);
      g.fillRect(18, 7, 4, 30);
      g.fillStyle(0x2a2f36, 1);
      g.fillTriangle(8, 6, 21, 8, 21, 22);
      g.fillTriangle(8, 6, 8, 20, 21, 22);
      g.fillStyle(0xa8b0b8, 1);
      g.fillTriangle(10, 8, 20, 10, 20, 20);
      g.generateTexture("icon-craft-axe", 40, 40);
      g.destroy();
    }

    // Pickaxe — haft with a curved double-pointed steel head
    if (!this.textures.exists("icon-craft-pickaxe")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3a2414, 1);
      g.fillRect(17, 10, 6, 28);
      g.fillStyle(0x8b5a2b, 1);
      g.fillRect(18, 11, 4, 26);
      g.fillStyle(0x2a2f36, 1);
      g.fillTriangle(3, 16, 20, 4, 20, 12);
      g.fillTriangle(37, 16, 20, 4, 20, 12);
      g.fillRect(14, 4, 12, 8);
      g.fillStyle(0xa8b0b8, 1);
      g.fillTriangle(6, 15, 20, 6, 20, 10);
      g.fillTriangle(34, 15, 20, 6, 20, 10);
      g.generateTexture("icon-craft-pickaxe", 40, 40);
      g.destroy();
    }

    // Forest stump (left after chopping)
    if (!this.textures.exists("forest-stump")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x2a1a0e, 1);
      g.fillRoundedRect(7, 14, 18, 14, 4);
      g.fillStyle(0x8b5a2b, 1);
      g.fillRoundedRect(8, 17, 16, 10, 3);
      g.fillStyle(0xe0c08a, 1);
      g.fillEllipse(16, 16, 16, 8);
      g.lineStyle(1, 0xb08850, 1);
      g.strokeEllipse(16, 16, 8, 4);
      g.generateTexture("forest-stump", 32, 32);
      g.destroy();
    }

    // Cave ore deposit — dark rock with copper/silver glints
    if (!this.textures.exists("ore-deposit")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x1c1410, 1);
      g.fillRoundedRect(3, 8, 26, 20, 6);
      g.fillStyle(0x5a4a3c, 1);
      g.fillRoundedRect(5, 9, 22, 16, 5);
      g.fillStyle(0x7a6652, 1);
      g.fillRoundedRect(7, 10, 12, 6, 3);
      g.fillStyle(0xe0a050, 1);
      g.fillTriangle(10, 22, 13, 15, 16, 22);
      g.fillTriangle(17, 20, 21, 13, 24, 20);
      g.fillStyle(0xf8e0a8, 1);
      g.fillRect(12, 17, 2, 2);
      g.fillRect(20, 15, 2, 2);
      g.generateTexture("ore-deposit", 32, 32);
      g.destroy();
    }

    // Whetstone — stacked slate + brass edge
    if (!this.textures.exists("icon-craft-whetstone")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x5a6068, 1);
      g.fillRoundedRect(6, 14, 28, 16, 3);
      g.fillStyle(0x7a848e, 1);
      g.fillRoundedRect(8, 10, 24, 14, 2);
      g.fillStyle(0xd4a05a, 1);
      g.fillRect(10, 12, 20, 3);
      g.fillStyle(0x3a4048, 1);
      g.fillRect(12, 20, 16, 2);
      g.generateTexture("icon-craft-whetstone", 40, 40);
      g.destroy();
    }

    // Tailor outfit — folded coat with a hide patch
    if (!this.textures.exists("icon-craft-outfit")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x6a4a2e, 1);
      g.fillRoundedRect(10, 8, 20, 26, 3);
      g.fillStyle(0x8a6a48, 1);
      g.fillRoundedRect(12, 10, 16, 22, 2);
      g.fillStyle(0x3a2a1a, 1);
      g.fillRect(18, 10, 4, 22);
      g.fillStyle(0xd4a05a, 1);
      g.fillRect(14, 20, 5, 4);
      g.generateTexture("icon-craft-outfit", 40, 40);
      g.destroy();
    }

    // Revolver — barrel + grip + cylinder
    if (!this.textures.exists("icon-craft-revolver")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3a4048, 1);
      g.fillRect(6, 12, 24, 7);
      g.fillStyle(0x7a848e, 1);
      g.fillCircle(24, 18, 7);
      g.fillStyle(0x4a3828, 1);
      g.fillRect(24, 20, 7, 14);
      g.fillStyle(0xd4a05a, 1);
      g.fillCircle(24, 18, 2);
      g.generateTexture("icon-craft-revolver", 40, 40);
      g.destroy();
    }

    // Wall lantern — bracket + warm lamp (matches Cave mount language)
    if (!this.textures.exists("icon-craft-wall-lantern")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x4a3828, 1);
      g.fillRect(16, 26, 8, 10);
      g.fillStyle(0x2e2118, 1);
      g.fillRect(12, 24, 16, 4);
      g.fillStyle(0xe8a040, 1);
      g.fillTriangle(20, 4, 10, 24, 30, 24);
      g.fillStyle(0xffe080, 0.9);
      g.fillCircle(20, 14, 4);
      g.generateTexture("icon-craft-wall-lantern", 40, 40);
      g.destroy();
    }
  }

  /** Cave wall lantern bracket — lit warm flame / burned-out cold iron (WES-99). */
  private makeCaveWallLanternTextures(): void {
    if (!this.textures.exists("cave-wall-lantern")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x4a3828, 1);
      g.fillRect(8, 18, 8, 10);
      g.fillStyle(0x2e2118, 1);
      g.fillRect(6, 16, 12, 4);
      g.fillStyle(0xe8a040, 1);
      g.fillTriangle(12, 4, 6, 16, 18, 16);
      g.fillStyle(0xffe080, 0.9);
      g.fillCircle(12, 10, 3);
      g.generateTexture("cave-wall-lantern", 24, 28);
      g.destroy();
    }
    if (!this.textures.exists("cave-wall-lantern-out")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3a3028, 1);
      g.fillRect(8, 18, 8, 10);
      g.fillStyle(0x2a2218, 1);
      g.fillRect(6, 16, 12, 4);
      g.fillStyle(0x5a5048, 1);
      g.fillTriangle(12, 6, 7, 16, 17, 16);
      g.generateTexture("cave-wall-lantern-out", 24, 28);
      g.destroy();
    }
  }

  /**
   * Coyote silhouette — ears + snout + tail so Forest risk reads as an animal,
   * not a brown square (Anders dens/coyotes feedback).
   */
  private makeCoyoteTexture(): void {
    if (this.textures.exists("enemy-coyote")) return;
    const g = this.make.graphics({ x: 0, y: 0 });
    // Body
    g.fillStyle(0x8b5a2b, 1);
    g.fillEllipse(16, 18, 22, 14);
    // Head
    g.fillStyle(0x9a6840, 1);
    g.fillCircle(26, 14, 6);
    // Snout
    g.fillStyle(0xb88858, 1);
    g.fillEllipse(31, 15, 7, 4);
    // Ears
    g.fillStyle(0x6b4226, 1);
    g.fillTriangle(22, 10, 24, 2, 27, 9);
    g.fillTriangle(27, 9, 30, 2, 31, 11);
    // Tail
    g.fillStyle(0x7a4e28, 1);
    g.fillTriangle(4, 16, 0, 10, 8, 18);
    // Eye
    g.fillStyle(0x1a1410, 1);
    g.fillCircle(27, 13, 1.2);
    g.generateTexture("enemy-coyote", 34, 28);
    g.destroy();
  }

  /** Den hole + collapsed fill — readable as a burrow, never a letter tag. */
  private makeDenTextures(): void {
    if (!this.textures.exists("den-hole")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Dirt rim
      g.fillStyle(0x5a4230, 1);
      g.fillEllipse(20, 18, 36, 26);
      g.fillStyle(0x6b5344, 1);
      g.fillEllipse(20, 17, 32, 22);
      // Deep hole
      g.fillStyle(0x1a1008, 1);
      g.fillEllipse(20, 18, 22, 14);
      g.fillStyle(0x0a0604, 1);
      g.fillEllipse(20, 19, 14, 9);
      // Small rock accents on the rim
      g.fillStyle(0x4a3a32, 1);
      g.fillCircle(8, 14, 3);
      g.fillCircle(31, 22, 2.5);
      g.fillCircle(12, 24, 2);
      g.generateTexture("den-hole", 40, 36);
      g.destroy();
    }
    if (!this.textures.exists("den-ruined")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Collapsed dirt mound — hole filled in
      g.fillStyle(0x6b5344, 1);
      g.fillEllipse(20, 18, 34, 22);
      g.fillStyle(0x8a7a60, 1);
      g.fillEllipse(20, 16, 26, 14);
      g.fillStyle(0x5a4632, 0.85);
      g.fillCircle(14, 17, 4);
      g.fillCircle(24, 19, 3);
      g.generateTexture("den-ruined", 40, 36);
      g.destroy();
    }
  }

  /** Paper scrap with a tiny grid — floor map pickup (A3c). */
  private makeFloorMapTexture(): void {
    if (this.textures.exists("floor-map")) return;
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xe8d5b0, 1);
    g.fillRoundedRect(2, 2, 28, 28, 3);
    g.lineStyle(1, 0x6b5344, 1);
    g.strokeRoundedRect(2, 2, 28, 28, 3);
    g.lineStyle(1, 0x8b6a4a, 0.9);
    g.strokeRect(8, 8, 16, 16);
    g.fillStyle(0x5ad4a0, 1);
    g.fillRect(10, 10, 3, 3);
    g.fillStyle(0xd4a017, 1);
    g.fillRect(20, 18, 3, 3);
    g.generateTexture("floor-map", 32, 32);
    g.destroy();
  }

  /** Rider's map (story beat 3): parchment, dashed trail, red X at the mine. */
  private makeRiderMapTexture(): void {
    if (this.textures.exists("rider-map")) return;
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xe8d5b0, 1);
    g.fillRoundedRect(3, 5, 26, 22, 2);
    g.lineStyle(1.5, 0x6b5344, 1);
    g.strokeRoundedRect(3, 5, 26, 22, 2);
    // Fold crease
    g.lineStyle(1, 0x8b6a4a, 0.8);
    g.lineBetween(16, 5, 16, 27);
    // Dashed trail
    g.fillStyle(0x6b5344, 1);
    for (let i = 0; i < 4; i++) g.fillRect(7 + i * 4, 13 + (i % 2) * 3, 2, 2);
    // Red X at the old mine
    g.lineStyle(2.5, 0xb03a2e, 1);
    g.lineBetween(20, 15, 26, 21);
    g.lineBetween(26, 15, 20, 21);
    g.generateTexture("rider-map", 32, 32);
    g.destroy();
  }

  /**
   * Blueprint scrap (D4g) — folded plan paper + brass pin + warm glow rim.
   * Distinct from floor-map grid so the Geostone find reads as treasure under fog.
   */
  private makeBlueprintScrapTexture(): void {
    if (this.textures.exists("blueprint-scrap")) return;
    const g = this.make.graphics({ x: 0, y: 0 });
    // Soft warm halo so the scrap pops under dungeon fog
    g.fillStyle(0xd4a05a, 0.35);
    g.fillCircle(16, 16, 15);
    // Cream plan sheet (slightly skewed fold)
    g.fillStyle(0xf3e6d0, 1);
    g.fillRoundedRect(3, 4, 26, 24, 2);
    g.fillStyle(0xe8d5b0, 1);
    g.fillTriangle(22, 4, 29, 4, 29, 11);
    g.lineStyle(1.5, 0x6b5344, 1);
    g.strokeRoundedRect(3, 4, 26, 24, 2);
    // Plan lines (building footprint sketch — not letters)
    g.lineStyle(1, 0x8b6a4a, 0.9);
    g.strokeRect(8, 10, 14, 12);
    g.lineBetween(8, 16, 22, 16);
    g.lineBetween(15, 10, 15, 22);
    // Tiny tower peek so Floor 3 plans read as "building plans"
    g.fillStyle(0xc4a574, 1);
    g.fillRect(17, 12, 3, 8);
    g.fillTriangle(16, 12, 18.5, 8, 21, 12);
    // Brass pin
    g.fillStyle(0xd4a05a, 1);
    g.fillCircle(9, 8, 2.4);
    g.fillStyle(0xffe08a, 1);
    g.fillCircle(9, 8, 1.1);
    g.generateTexture("blueprint-scrap", 32, 32);
    g.destroy();
  }

  /** Bigger silhouette + gold rim so milestone bosses read at a glance. */
  private makeBossTexture(): void {
    if (this.textures.exists("enemy-boss")) return;
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x4a1010, 1);
    g.fillRoundedRect(2, 2, 44, 44, 6);
    g.fillStyle(0x8b2020, 1);
    g.fillRoundedRect(8, 8, 32, 32, 4);
    g.lineStyle(3, 0xd4a017, 1);
    g.strokeRoundedRect(4, 4, 40, 40, 6);
    // Simple "horns" so it doesn't look like a chest
    g.fillStyle(0xd4a017, 1);
    g.fillTriangle(10, 10, 16, 2, 18, 12);
    g.fillTriangle(38, 10, 32, 2, 30, 12);
    g.generateTexture("enemy-boss", 48, 48);
    g.destroy();
  }

  /** Placeholder scenery art, 32px, transparent so the dirt shows through. */
  private makeSceneryTextures(): void {
    const make = (key: string, draw: (g: Phaser.GameObjects.Graphics) => void) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 });
      draw(g);
      g.generateTexture(key, 32, 32);
      g.destroy();
    };
    make("scenery-tree", (g) => {
      g.fillStyle(0x000000, 0.18);
      g.fillEllipse(16, 28, 20, 6);
      g.fillStyle(0x6b4a2a, 1);
      g.fillRect(14, 18, 5, 11);
      g.fillStyle(0x3f6b34, 1);
      g.fillCircle(16, 12, 10);
      g.fillStyle(0x56874a, 1);
      g.fillCircle(12, 9, 5);
    });
    make("scenery-cactus", (g) => {
      g.fillStyle(0x000000, 0.18);
      g.fillEllipse(16, 29, 16, 5);
      g.fillStyle(0x4f8a4a, 1);
      g.fillRoundedRect(13, 4, 7, 25, 3);
      g.fillRoundedRect(5, 12, 5, 9, 2);
      g.fillRect(5, 18, 9, 4);
      g.fillRoundedRect(23, 8, 5, 9, 2);
      g.fillRect(19, 14, 9, 4);
    });
    make("scenery-boulder", (g) => {
      g.fillStyle(0x000000, 0.18);
      g.fillEllipse(16, 27, 24, 6);
      g.fillStyle(0x7d746a, 1);
      g.fillEllipse(16, 19, 26, 18);
      g.fillStyle(0x978d82, 1);
      g.fillEllipse(12, 15, 12, 8);
    });
    make("scenery-pond", (g) => {
      g.fillStyle(0x2d6288, 1);
      g.fillEllipse(16, 17, 30, 22);
      g.fillStyle(0x3a7ca8, 1);
      g.fillEllipse(16, 16, 26, 18);
      g.fillStyle(0x8fc4e0, 0.8);
      g.fillRect(9, 13, 8, 2);
      g.fillRect(16, 19, 7, 2);
    });
    make("scenery-flowers", (g) => {
      g.fillStyle(0x3f6b34, 1);
      g.fillRect(9, 16, 2, 8);
      g.fillRect(17, 12, 2, 12);
      g.fillRect(24, 18, 2, 6);
      g.fillStyle(0xd96a8a, 1);
      g.fillCircle(10, 14, 4);
      g.fillStyle(0xf2d25a, 1);
      g.fillCircle(18, 10, 4);
      g.fillStyle(0x8f7ae0, 1);
      g.fillCircle(25, 16, 3);
    });
  }

  /** Packed-dirt roads with a clear mark so Straight vs Corner read at a glance. */
  private makeRoadTextures(): void {
    if (!this.textures.exists("tile-road")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x6a5a48, 1);
      g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x8a7a60, 1);
      g.fillRect(4, 12, 24, 8);
      g.lineStyle(1, 0x3d2a1a, 0.35);
      g.strokeRect(0, 0, 32, 32);
      g.generateTexture("tile-road", 32, 32);
      g.destroy();
    }
    if (!this.textures.exists("tile-road-corner")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x5e4e3c, 1);
      g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x8a7a60, 1);
      g.fillRect(4, 12, 16, 8);
      g.fillRect(12, 4, 8, 16);
      g.lineStyle(1, 0x3d2a1a, 0.35);
      g.strokeRect(0, 0, 32, 32);
      g.generateTexture("tile-road-corner", 32, 32);
      g.destroy();
    }
  }

  /**
   * D1 silhouettes (~32px art): one-fill shapes, readable as black-on-white.
   * Forest = ground + 3 pines; Cave = mound + arch; Backpack = body/flap/straps.
   */
  private makeIconTextures(): void {
    if (!this.textures.exists("icon-backpack")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x2a1d14;
      // Top handle loop
      g.lineStyle(3, O, 1);
      g.strokeRoundedRect(12, 2, 8, 7, 2);
      // Outlined body
      g.fillStyle(O, 1);
      g.fillRoundedRect(4, 7, 24, 24, 5);
      g.fillStyle(0xa9672f, 1);
      g.fillRoundedRect(6, 9, 20, 20, 4);
      // Flap (darker) + strap + gold buckle
      g.fillStyle(0x7a4520, 1);
      g.fillRoundedRect(6, 9, 20, 10, 4);
      g.fillStyle(O, 1);
      g.fillRect(10, 17, 3, 8);
      g.fillRect(19, 17, 3, 8);
      g.fillStyle(0xe0b040, 1);
      g.fillRect(14, 15, 4, 5);
      // Front pocket
      g.fillStyle(0x8b5a2b, 1);
      g.fillRoundedRect(10, 23, 12, 5, 1);
      g.generateTexture("icon-backpack", 32, 32);
      g.destroy();
    }

    if (!this.textures.exists("icon-forest")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Coloured pines (dark outline + two-tone foliage + brown trunks) so the
      // gate reads as "trees" at a glance, not a grey arrow cluster.
      const pine = (cx: number, base: number, h: number, w: number): void => {
        g.fillStyle(0x5a3a22, 1);
        g.fillRect(cx - 1.5, base, 3, 4);
        g.fillStyle(0x16381f, 1);
        g.fillTriangle(cx, base - h - 1, cx - w / 2 - 1, base + 1, cx + w / 2 + 1, base + 1);
        g.fillStyle(0x2f6b3a, 1);
        g.fillTriangle(cx, base - h + 2, cx - w / 2 + 1, base - 1, cx + w / 2 - 1, base - 1);
        g.fillStyle(0x4f9a52, 1);
        g.fillTriangle(cx, base - h + 2, cx - w / 2 + 1, base - 1, cx, base - 1);
      };
      pine(9, 24, 14, 13);
      pine(23, 24, 14, 13);
      pine(16, 25, 21, 17);
      g.fillStyle(0x16381f, 1);
      g.fillRect(3, 28, 26, 2);
      g.generateTexture("icon-forest", 32, 32);
      g.destroy();
    }

    if (!this.textures.exists("icon-cave")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x1c1410;
      // Rocky hill with outline, boulders, and a dark cave mouth with fangs
      g.fillStyle(O, 1);
      g.fillEllipse(16, 20, 31, 25);
      g.fillStyle(0x8a8478, 1);
      g.fillEllipse(16, 19, 28, 22);
      g.fillStyle(0xa8a294, 1);
      g.fillEllipse(11, 12, 10, 6);
      g.fillStyle(0x6a6458, 1);
      g.fillCircle(5, 24, 3);
      g.fillCircle(27, 23, 3);
      g.fillStyle(O, 1);
      g.fillEllipse(16, 23, 15, 15);
      g.fillRect(8, 23, 16, 8);
      g.fillStyle(0xa8a294, 1);
      g.fillTriangle(11, 17, 15, 17, 13, 22);
      g.fillTriangle(17, 17, 21, 17, 19, 21);
      g.generateTexture("icon-cave", 32, 32);
      g.destroy();
    }

    if (!this.textures.exists("icon-hammer")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Handle
      g.fillStyle(0x8b5a2b, 1);
      g.fillRect(14, 12, 4, 18);
      // Head
      g.fillStyle(0x8a9098, 1);
      g.fillRoundedRect(6, 6, 20, 10, 2);
      g.fillStyle(0xc4c8cc, 1);
      g.fillRect(8, 8, 6, 6);
      g.generateTexture("icon-hammer", 32, 32);
      g.destroy();
    }

    // Simple western builder silhouette for Foreman Mae
    if (!this.textures.exists("npc-builder")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Hat brim
      g.fillStyle(0x3d2a1a, 1);
      g.fillEllipse(16, 8, 22, 6);
      // Hat crown
      g.fillStyle(0x5a3a22, 1);
      g.fillRoundedRect(10, 2, 12, 8, 2);
      // Head
      g.fillStyle(0xc4a574, 1);
      g.fillCircle(16, 14, 5);
      // Bandana
      g.fillStyle(0xb85c38, 1);
      g.fillRect(11, 16, 10, 3);
      // Coat
      g.fillStyle(0x6b4f2a, 1);
      g.fillRoundedRect(9, 18, 14, 12, 2);
      // Legs
      g.fillStyle(0x3d2a1a, 1);
      g.fillRect(11, 29, 4, 3);
      g.fillRect(17, 29, 4, 3);
      // Tiny hammer mark on coat
      g.fillStyle(0xd4a017, 1);
      g.fillRect(19, 20, 3, 2);
      g.generateTexture("npc-builder", 32, 32);
      g.destroy();
    }

    // D3 Regular — wider hat brim + vest (panelRaised body, accent hat band)
    if (!this.textures.exists("npc-rust")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Wider brim
      g.fillStyle(0x3d2a1a, 1);
      g.fillEllipse(16, 8, 26, 7);
      // Crown
      g.fillStyle(0x5a3a22, 1);
      g.fillRoundedRect(10, 2, 12, 8, 2);
      // Accent hat band
      g.fillStyle(0xd4a05a, 1);
      g.fillRect(10, 8, 12, 2);
      // Head
      g.fillStyle(0xc4a574, 1);
      g.fillCircle(16, 14, 5);
      // Vest (panelRaised)
      g.fillStyle(0x3d2a1a, 1);
      g.fillRoundedRect(8, 18, 16, 12, 2);
      // Shirt peek
      g.fillStyle(0x8a6a48, 1);
      g.fillRect(14, 19, 4, 8);
      // Legs
      g.fillStyle(0x2a1c12, 1);
      g.fillRect(11, 29, 4, 3);
      g.fillRect(17, 29, 4, 3);
      g.generateTexture("npc-rust", 32, 32);
      g.destroy();
    }

    // WES-100 Cal — shorter brim + scarf (distinct from Rust / Mae / ops)
    if (!this.textures.exists("npc-cal")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Short brim
      g.fillStyle(0x2a1c14, 1);
      g.fillEllipse(16, 9, 18, 5);
      // Crown
      g.fillStyle(0x4a3220, 1);
      g.fillRoundedRect(11, 3, 10, 7, 2);
      // Soft scarf tint band
      g.fillStyle(0xc45a48, 1);
      g.fillRect(10, 15, 12, 3);
      // Head
      g.fillStyle(0xb89070, 1);
      g.fillCircle(16, 13, 5);
      // Coat
      g.fillStyle(0x5a4030, 1);
      g.fillRoundedRect(9, 18, 14, 12, 2);
      // Shirt peek
      g.fillStyle(0x8a7050, 1);
      g.fillRect(14, 19, 4, 7);
      // Legs
      g.fillStyle(0x2a1c12, 1);
      g.fillRect(11, 29, 4, 3);
      g.fillRect(17, 29, 4, 3);
      g.generateTexture("npc-cal", 32, 32);
      g.destroy();
    }

    // Smith — apron + hammer silhouette (distinct from Mae / barkeeper tint)
    if (!this.textures.exists("npc-smith")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Cap / short brim
      g.fillStyle(0x2a2a32, 1);
      g.fillEllipse(16, 9, 18, 5);
      g.fillStyle(0x3a3a44, 1);
      g.fillRoundedRect(11, 3, 10, 7, 2);
      // Head
      g.fillStyle(0xb89070, 1);
      g.fillCircle(16, 14, 5);
      // Leather apron
      g.fillStyle(0x5a3a22, 1);
      g.fillRoundedRect(8, 18, 16, 12, 2);
      // Apron bib
      g.fillStyle(0x6b4a2e, 1);
      g.fillRect(12, 17, 8, 4);
      // Hammer peek
      g.fillStyle(0x8a9098, 1);
      g.fillRect(20, 20, 5, 3);
      g.fillStyle(0x3d2a1a, 1);
      g.fillRect(21, 23, 2, 5);
      // Legs
      g.fillStyle(0x2a1c12, 1);
      g.fillRect(11, 29, 4, 3);
      g.fillRect(17, 29, 4, 3);
      g.generateTexture("npc-smith", 32, 32);
      g.destroy();
    }

    // Trader — wide hat + satchel (distinct from smith apron / Mae vest)
    if (!this.textures.exists("npc-trader")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Broad brim
      g.fillStyle(0x6b542e, 1);
      g.fillEllipse(16, 10, 22, 6);
      g.fillStyle(0x8a6a38, 1);
      g.fillRoundedRect(10, 2, 12, 8, 2);
      // Head
      g.fillStyle(0xc4a078, 1);
      g.fillCircle(16, 14, 5);
      // Coat
      g.fillStyle(0x7a5c3a, 1);
      g.fillRoundedRect(8, 18, 16, 12, 2);
      // Satchel strap
      g.fillStyle(0x4a3420, 1);
      g.fillRect(9, 19, 3, 10);
      // Coin pouch peek
      g.fillStyle(0xd4a05a, 1);
      g.fillCircle(22, 24, 3);
      // Legs
      g.fillStyle(0x2a1c12, 1);
      g.fillRect(11, 29, 4, 3);
      g.fillRect(17, 29, 4, 3);
      g.generateTexture("npc-trader", 32, 32);
      g.destroy();
    }

    // Anonymous passer-by — muted silhouette, no nameplate art
    if (!this.textures.exists("npc-passer")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x4a3a2a, 1);
      g.fillEllipse(16, 8, 18, 5);
      g.fillStyle(0x5a4a38, 1);
      g.fillRoundedRect(11, 3, 10, 7, 2);
      g.fillStyle(0xa89070, 1);
      g.fillCircle(16, 14, 4);
      g.fillStyle(0x4a3a2c, 1);
      g.fillRoundedRect(10, 18, 12, 11, 2);
      g.fillStyle(0x2e2118, 1);
      g.fillRect(12, 29, 3, 3);
      g.fillRect(17, 29, 3, 3);
      g.generateTexture("npc-passer", 32, 32);
      g.destroy();
    }

    if (!this.textures.exists("sign-wood")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Post
      g.fillStyle(0x5a3a22, 1);
      g.fillRect(14, 18, 4, 14);
      // Board
      g.fillStyle(0x8b5a2b, 1);
      g.fillRoundedRect(2, 4, 28, 16, 2);
      g.lineStyle(1, 0x3d2a1a, 0.8);
      g.strokeRoundedRect(2, 4, 28, 16, 2);
      // Nail dots
      g.fillStyle(0xd4a017, 1);
      g.fillCircle(6, 8, 1.5);
      g.fillCircle(26, 8, 1.5);
      g.generateTexture("sign-wood", 32, 32);
      g.destroy();
    }

    // Soft radial used as a RenderTexture eraser for night light pockets
    if (!this.textures.exists("light-mask")) {
      const size = 128;
      const tex = this.textures.createCanvas("light-mask", size, size);
      if (tex) {
        const ctx = tex.getContext();
        const mid = size / 2;
        const grd = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
        grd.addColorStop(0, "rgba(255,255,255,1)");
        grd.addColorStop(0.35, "rgba(255,255,255,0.92)");
        grd.addColorStop(0.7, "rgba(255,255,255,0.35)");
        grd.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, size, size);
        tex.refresh();
      }
    }
  }

  /**
   * Forage / loot mat silhouettes (WES-42) — flat Saloon Board shapes, no letters.
   * Spec: docs/design/forage-pickup-icons-ui.md in Project store.
   */
  private makeMaterialIconTextures(): void {
    // Wood — a stack of chopped logs with pale cut ends
    if (!this.textures.exists("icon-mat-wood")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x2a1a0e;
      const log = (x: number, y: number) => {
        g.fillStyle(O, 1);
        g.fillRoundedRect(x - 1, y - 1, 24, 10, 3);
        g.fillStyle(0x8b5a2b, 1);
        g.fillRoundedRect(x, y, 22, 8, 3);
        g.fillStyle(0xa8743c, 1);
        g.fillRect(x + 3, y + 1, 16, 2);
        g.fillStyle(O, 1);
        g.fillCircle(x + 2, y + 4, 5);
        g.fillStyle(0xe0c08a, 1);
        g.fillCircle(x + 2, y + 4, 4);
        g.lineStyle(1, 0xb08850, 1);
        g.strokeCircle(x + 2, y + 4, 2);
      };
      log(4, 20);
      log(7, 11);
      log(5, 2);
      g.generateTexture("icon-mat-wood", 32, 32);
      g.destroy();
    }

    // Forest tree (world prop, choppable with an axe)
    if (!this.textures.exists("forest-tree")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x1f3a1a;
      // Trunk
      g.fillStyle(0x3a2414, 1);
      g.fillRect(13, 16, 7, 14);
      g.fillTriangle(13, 30, 9, 31, 13, 26);
      g.fillTriangle(20, 30, 24, 31, 20, 26);
      g.fillStyle(0x8b5a2b, 1);
      g.fillRect(14, 17, 5, 13);
      g.fillStyle(0xa8743c, 1);
      g.fillRect(14, 17, 2, 13);
      // Canopy: outline pass then fills
      g.fillStyle(O, 1);
      g.fillCircle(16, 9, 9);
      g.fillCircle(8, 14, 7);
      g.fillCircle(24, 14, 7);
      g.fillStyle(0x3f8a3a, 1);
      g.fillCircle(16, 9, 8);
      g.fillCircle(8, 14, 6);
      g.fillCircle(24, 14, 6);
      g.fillStyle(0x56a84a, 1);
      g.fillCircle(13, 7, 4);
      g.fillCircle(7, 12, 3);
      g.fillCircle(21, 10, 3);
      g.fillStyle(0x2f6b2a, 1);
      g.fillCircle(19, 15, 3);
      g.generateTexture("forest-tree", 32, 32);
      g.destroy();
    }

    // Herbs — a leafy bush dotted with flowers/herb sprigs
    if (!this.textures.exists("icon-mat-herbs")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x1f3a1a;
      g.fillStyle(O, 1);
      g.fillCircle(16, 14, 11);
      g.fillCircle(7, 21, 7);
      g.fillCircle(25, 21, 7);
      g.fillRect(4, 22, 24, 8);
      g.fillStyle(0x3f8a3a, 1);
      g.fillCircle(16, 14, 10);
      g.fillCircle(7, 21, 6);
      g.fillCircle(25, 21, 6);
      g.fillRect(5, 22, 22, 7);
      g.fillStyle(0x5aa84a, 1);
      g.fillCircle(13, 11, 5);
      g.fillCircle(8, 19, 3);
      g.fillCircle(22, 17, 4);
      g.fillStyle(0x2f6b2a, 1);
      g.fillCircle(19, 22, 3);
      g.fillCircle(11, 25, 3);
      // Herb blossoms (purple + white + pink)
      g.fillStyle(0xb06ad0, 1);
      g.fillCircle(12, 9, 2);
      g.fillCircle(21, 12, 2);
      g.fillCircle(9, 22, 2);
      g.fillStyle(0xf4eedc, 1);
      g.fillCircle(17, 17, 2);
      g.fillCircle(24, 23, 2);
      g.fillStyle(0xe86a8a, 1);
      g.fillCircle(16, 6, 2);
      g.fillCircle(15, 25, 2);
      g.fillStyle(0xf0c040, 1);
      g.fillRect(12, 9, 1, 1);
      g.fillRect(17, 17, 1, 1);
      g.fillRect(16, 6, 1, 1);
      g.generateTexture("icon-mat-herbs", 32, 32);
      g.destroy();
    }

    // Hide — hanging stretched pelt (4 corner stubs, no ear-head silhouette)
    if (!this.textures.exists("icon-mat-hide")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      // Full dark outline (incl. stubs) so tan pelt doesn't melt into grass
      g.fillStyle(0x5a3a22, 1);
      g.beginPath();
      g.moveTo(16, 3);
      g.lineTo(27, 9);
      g.lineTo(29, 22);
      g.lineTo(23, 31);
      g.lineTo(9, 31);
      g.lineTo(3, 22);
      g.lineTo(5, 9);
      g.closePath();
      g.fillPath();
      g.fillRect(4, 7, 6, 7);
      g.fillRect(22, 7, 6, 7);
      g.fillRect(6, 25, 6, 7);
      g.fillRect(20, 25, 6, 7);
      // Inner pelt (slightly warmer than dust tiles)
      g.fillStyle(0xb07a48, 1);
      g.beginPath();
      g.moveTo(16, 5);
      g.lineTo(25, 10);
      g.lineTo(27, 21);
      g.lineTo(22, 29);
      g.lineTo(10, 29);
      g.lineTo(5, 21);
      g.lineTo(7, 10);
      g.closePath();
      g.fillPath();
      g.fillRect(5, 8, 4, 5);
      g.fillRect(23, 8, 4, 5);
      g.fillRect(7, 26, 4, 5);
      g.fillRect(21, 26, 4, 5);
      // Soft center fold
      g.fillStyle(0x8b5a2b, 1);
      g.fillEllipse(16, 17, 8, 10);
      g.generateTexture("icon-mat-hide", 32, 32);
      g.destroy();
    }

    // Scrap metal — rusty Old West junk heap: bent sheet, horseshoe (open end up), nails
    if (!this.textures.exists("icon-mat-scrap")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x2a1a12;
      // Rusty bent sheet (back, lower)
      g.fillStyle(O, 1);
      g.fillTriangle(1, 30, 9, 16, 31, 30);
      g.fillStyle(0x9a5a30, 1);
      g.fillTriangle(3, 29, 10, 18, 28, 29);
      g.fillStyle(0x7a4222, 1);
      g.fillTriangle(14, 29, 10, 18, 22, 29);
      g.fillStyle(0xc88050, 1);
      g.fillRect(10, 21, 2, 5);
      // Horseshoe, U with the opening facing UP
      g.lineStyle(7, O, 1);
      g.beginPath();
      g.arc(16, 15, 7, 0, Math.PI, false);
      g.strokePath();
      g.lineBetween(9, 15, 9, 6);
      g.lineBetween(23, 15, 23, 6);
      g.lineStyle(4, 0xb4bac2, 1);
      g.beginPath();
      g.arc(16, 15, 7, 0, Math.PI, false);
      g.strokePath();
      g.lineBetween(9, 15, 9, 7);
      g.lineBetween(23, 15, 23, 7);
      // Nail holes
      g.fillStyle(O, 1);
      g.fillRect(8, 11, 2, 1);
      g.fillRect(22, 11, 2, 1);
      g.fillRect(15, 21, 2, 1);
      // Loose nails
      g.fillStyle(0x4a4a50, 1);
      g.fillRect(4, 20, 2, 8);
      g.fillRect(3, 19, 4, 2);
      g.fillRect(27, 22, 2, 7);
      g.fillRect(26, 21, 4, 2);
      g.generateTexture("icon-mat-scrap", 32, 32);
      g.destroy();
    }

    // Ore — dark rock with glinting metal veins and sparkles
    if (!this.textures.exists("icon-mat-ore")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x2a2a30;
      g.fillStyle(O, 1);
      g.beginPath();
      g.moveTo(15, 3); g.lineTo(27, 9); g.lineTo(30, 21); g.lineTo(22, 30);
      g.lineTo(8, 30); g.lineTo(2, 20); g.lineTo(5, 8);
      g.closePath(); g.fillPath();
      g.fillStyle(0x5a5e66, 1);
      g.beginPath();
      g.moveTo(15, 5); g.lineTo(25, 10); g.lineTo(28, 20); g.lineTo(21, 28);
      g.lineTo(9, 28); g.lineTo(4, 20); g.lineTo(7, 10);
      g.closePath(); g.fillPath();
      g.fillStyle(0x7a808a, 1);
      g.fillTriangle(15, 5, 25, 10, 15, 16);
      // Metal veins
      g.fillStyle(0xe8c860, 1);
      g.fillRect(9, 17, 6, 3);
      g.fillRect(14, 20, 7, 3);
      g.fillRect(19, 14, 4, 3);
      g.fillStyle(0xfff3b0, 1);
      g.fillRect(10, 17, 2, 1);
      g.fillRect(15, 20, 2, 1);
      // Sparkle
      g.fillRect(24, 3, 2, 6);
      g.fillRect(22, 5, 6, 2);
      g.generateTexture("icon-mat-ore", 32, 32);
      g.destroy();
    }

    // Relics — ancient clay jug with a gold rim/band and a crack
    if (!this.textures.exists("icon-mat-relics")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x3a2414;
      // Handles
      g.lineStyle(3, O, 1);
      g.strokeCircle(6, 16, 4);
      g.strokeCircle(26, 16, 4);
      // Body + neck
      g.fillStyle(O, 1);
      g.fillEllipse(16, 20, 22, 20);
      g.fillRect(11, 4, 10, 10);
      g.fillStyle(0xc87840, 1);
      g.fillEllipse(16, 20, 19, 17);
      g.fillRect(12, 5, 8, 9);
      // Gold rim + band
      g.fillStyle(0xe8b830, 1);
      g.fillRect(10, 2, 12, 4);
      g.fillRect(8, 18, 16, 3);
      // Highlight + crack
      g.fillStyle(0xe8a068, 1);
      g.fillEllipse(11, 22, 4, 7);
      g.lineStyle(1.5, O, 1);
      g.lineBetween(20, 22, 18, 25);
      g.lineBetween(18, 25, 21, 28);
      g.generateTexture("icon-mat-relics", 32, 32);
      g.destroy();
    }

    // Food — steaming bowl of stew with a spoon
    if (!this.textures.exists("icon-consumable-food")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      const O = 0x2a1d14;
      // Steam
      g.lineStyle(2, 0xf0e2c0, 1);
      g.lineBetween(11, 4, 13, 8);
      g.lineBetween(13, 8, 11, 12);
      g.lineBetween(18, 3, 20, 7);
      g.lineBetween(20, 7, 18, 11);
      // Spoon
      g.lineStyle(3, O, 1);
      g.lineBetween(27, 6, 21, 17);
      g.fillStyle(O, 1);
      g.fillCircle(28, 5, 3);
      // Bowl
      g.fillStyle(O, 1);
      g.fillEllipse(15, 17, 27, 9);
      g.fillRect(3, 17, 24, 3);
      g.fillEllipse(15, 23, 24, 14);
      g.fillStyle(0xb86a3a, 1);
      g.fillEllipse(15, 17, 23, 6);
      g.fillStyle(0x7a3a1a, 1);
      g.fillCircle(10, 17, 1.5);
      g.fillCircle(17, 16, 1.5);
      g.fillCircle(21, 18, 1.5);
      g.fillStyle(0xc4a070, 1);
      g.fillEllipse(15, 23, 21, 11);
      g.fillStyle(0xb88a58, 1);
      g.fillRect(5, 19, 20, 3);
      g.fillStyle(0xb86a3a, 1);
      g.fillEllipse(15, 18, 21, 5);
      g.fillStyle(0x7a3a1a, 1);
      g.fillCircle(10, 18, 1.5);
      g.fillCircle(17, 17, 1.5);
      g.fillCircle(21, 19, 1.5);
      g.generateTexture("icon-consumable-food", 32, 32);
      g.destroy();
    }

    // Drink — short mug + foam (pack consumable from barkeeper)
    if (!this.textures.exists("icon-consumable-drink")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x8a6038, 1);
      g.fillRoundedRect(8, 10, 14, 18, 2);
      g.fillStyle(0xd4a05a, 1);
      g.fillRoundedRect(9, 11, 12, 6, 1);
      g.fillStyle(0xc4a070, 1);
      g.fillRect(22, 14, 4, 8);
      g.fillStyle(0xf3e6d0, 1);
      g.fillEllipse(15, 11, 10, 4);
      g.generateTexture("icon-consumable-drink", 32, 32);
      g.destroy();
    }
  }
}
