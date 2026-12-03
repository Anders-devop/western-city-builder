/**
 * Town hub: free-placed buildings + roads, icon gates to Forest / Cave.
 * Build yard opens by talking to Foreman Mae (wandering NPC + RPG dialogue).
 * Enterable buildings (Mae's hut, Saloon, Stash) open a stub Interior scene.
 *
 * Buildings block walking (so roads matter) — except the campfire, which is a
 * walkable rest pad once the player builds it. No permanent name tags on plots;
 * in-range interactables get a floating A (InteractPrompt), not HUD text boxes.
 */

import Phaser from "phaser";
import { BUILDINGS, ROADS, type BuildingId } from "../data/buildings";
import { BARKEEPER_LURE, lureById } from "../data/lureRecipes";
import { isEnterable } from "../data/interiors";
import { MAP_H, MAP_W, TILE, footprintTiles } from "../data/townGrid";
import { GameState, type PlacedBuilding } from "../GameState";
import { Player } from "../entities/Player";
import { TownNpc } from "../entities/TownNpc";
import { TownResident } from "../entities/TownResident";
import { buildAdvice } from "../systems/buildAdvisor";
import { firstReadyLure } from "../systems/lureAdvisor";
import {
  getTownPeriodLook,
  LIGHT_RADIUS_CAMPFIRE,
  LIGHT_RADIUS_WINDOW,
  LIGHT_STRENGTH_EVENING,
  PERIOD_OVERLAY_DEPTH,
  SKY_STRIP_H,
  TOWN_PERIOD_TRANSITION_MS,
  type TownPeriod,
  type TownPeriodLook,
} from "../systems/townTime";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { NpcDialogue } from "../ui/NpcDialogue";
<<<<<<< HEAD
import { Theme } from "../ui/theme";
=======
import { Fonts, Theme } from "../ui/theme";
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)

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
}

export class TownScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private prompt!: InteractPrompt;
  private portals!: Phaser.Physics.Arcade.StaticGroup;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private dialogue!: NpcDialogue;
  private mae!: TownNpc;
  /** Settled workplace residents (barkeeper, …) with Mae-parity routines. */
  private residents: TownResident[] = [];
  /** Worker silhouettes while a site is under construction. */
  private builders: Phaser.GameObjects.Image[] = [];
  private enterData: TownEnterData = {};
  /** Ignore A briefly after returning from an interior (stops door bounce). */
  private actionUnlockAt = 0;
  /** Last construct toast time — avoid spamming every frame. */
  private lastConstructTickAt = 0;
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
  /** Walk-on rest fires once per visit onto the campfire tile until you leave it. */
  private campfireWalkRestDone = false;

  constructor() {
    super("Town");
  }

  init(data?: TownEnterData): void {
    this.enterData = data ?? {};
    // Phaser reuses the scene instance — clear per-visit interaction state
    this.actionUnlockAt = 0;
  }

  create(): void {
    // Passive town-return heal removed — rest only at a player-built campfire.
    // Returning from a door: brief lock so a held A doesn't re-enter
    this.actionUnlockAt = this.enterData.skipHeal ? this.time.now + 450 : 0;
    this.cameras.main.setBackgroundColor("#2a2118");

    this.walls = this.physics.add.staticGroup();
    this.portals = this.physics.add.staticGroup();

    // Ground
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const key = (x + y) % 2 === 0 ? "tile-dust" : "tile-dirt";
        this.add
          .image(x * TILE + TILE / 2, y * TILE + TILE / 2, key)
          .setDisplaySize(TILE, TILE);
      }
    }

    // Roads under buildings (rotation flips straight / corner art)
    for (const road of GameState.data.roads) {
      const def = ROADS[road.roadId];
      const px = road.gx * TILE + TILE / 2;
      const py = road.gy * TILE + TILE / 2;
      const key =
        def.variant === "corner" ? "tile-road-corner" : "tile-road";
      this.add
        .image(px, py, key)
        .setDisplaySize(TILE - 2, TILE - 2)
        .setAngle(road.rotation);
    }

    // Border fence
    for (let x = 0; x < MAP_W; x++) {
      this.placeWall(x, 0);
      this.placeWall(x, MAP_H - 1);
    }
    for (let y = 1; y < MAP_H - 1; y++) {
      this.placeWall(0, y);
      this.placeWall(MAP_W - 1, y);
    }

    // Free-placed buildings (color blocks + door markers — no name tags)
    for (const placed of GameState.data.placements) {
      const def = BUILDINGS[placed.buildingId];
      const { w, h } = GameState.footprintFor(
        placed.buildingId,
        placed.rotation,
      );
      const cx = (placed.gx + w / 2) * TILE;
      const cy = (placed.gy + h / 2) * TILE;

      if (placed.buildingId === "campfire") {
        this.drawCampfireAt(cx, cy);
        // Walkable rest pad — no wall collider
        continue;
      }

      const site = GameState.isConstructionSite(placed);
      const stage = placed.constructStage ?? 0;
      // Sites: scaffold stages (frame → walls → roof). No permanent name tags.
      const alpha = site ? (stage === 0 ? 0.28 : stage === 1 ? 0.55 : 0.78) : 1;
      this.add
        .rectangle(cx, cy, w * TILE - 8, h * TILE - 8, def.color, alpha)
        .setStrokeStyle(3, site ? 0xe8a050 : 0xf0d9b5)
        .setDepth(3);

      if (site) {
        this.drawScaffoldExtras(cx, cy, w, h, stage);
      } else if (isEnterable(placed.buildingId)) {
        // South-edge door mark (no "IN" text — floating A when in range)
        const doorX = cx;
        const doorY = (placed.gy + h) * TILE - 10;
        this.add
          .rectangle(doorX, doorY, Math.min(28, w * TILE - 16), 8, 0x1a1410, 0.85)
          .setStrokeStyle(1, 0xc4a574, 0.9)
          .setDepth(5);
      }

      // One collider body covering the whole footprint
      const body = this.walls
        .create(cx, cy, "tile-plot")
        .setDisplaySize(w * TILE - 10, h * TILE - 10)
        .setVisible(false)
        .refreshBody();
      void body;
    }

<<<<<<< HEAD
    // No permanent world title chip — HUD / toasts carry place names

    // D5: sky strip + wash (+ local light cutouts) so Day/Evening/Night is felt
    this.createPeriodOverlay();
    this.refreshPeriodChrome(true);
=======
    // Title sits in world space below the HUD band
    this.add
      .text(MAP_W * TILE * 0.5, TILE + 8, "Dustwell · Frontier Town", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
        backgroundColor: "#1A141066",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(5);

    // Screen-space so the period stays readable while the camera follows
    this.periodText = this.add
      .text(this.scale.width * 0.5, 72, "", {
        fontFamily: Fonts.body,
        fontSize: "12px",
        color: Theme.inkMutedCss,
        backgroundColor: "#1A141055",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(8)
      .setScrollFactor(0);
    this.refreshPeriodLabel();
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)

    // Icon gates — Forest + Cave only (Build is NPC-driven now)
    this.makePortal(2, 9, "forest", 0x5a8f4a, "icon-forest");
    this.makePortal(5, 9, "cave", 0x8b3a2a, "icon-cave");

    // Mae: outdoors by day; hidden evenings/nights when her hut exists
    this.mae = new TownNpc(this);
    this.spawnSettledResidents();
    this.spawnConstructionWorkers();

    const spawn = this.resolveSpawn();
    this.player = new Player(this, spawn.x, spawn.y);
    this.physics.add.collider(this.player, this.walls);

    this.controls = new TouchControls(this);
    // No idle banner / period chip / scene title — HP, pack, DEBUG, stick, A only
    this.hud = new Hud(this, "");
    this.prompt = new InteractPrompt(this);
    this.dialogue = new NpcDialogue(this);

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    // Snap first when coming back from an interior so the view doesn't ease
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    // Short toast only (auto-clears) — never a permanent Stick-to-move banner
    if (!this.enterData.skipHeal) {
      const tut = GameState.data.tutorial;
      if (
        tut.firstForestReturn &&
        !tut.coachReturnMae &&
        !GameState.hasCampfire()
      ) {
        this.hud.flash("Talk to Mae — plant a Campfire");
      }
    }

    // Lure C: tick day-aware construction + start ready jobs
    this.time.delayedCall(400, () => this.syncLureConstruction(true));
  }

  /** Phone-readable scaffold extras (no text labels). */
  private drawScaffoldExtras(
    cx: number,
    cy: number,
    w: number,
    h: number,
    stage: number,
  ): void {
    this.add
      .rectangle(cx, cy, w * TILE - 18, h * TILE - 18)
      .setStrokeStyle(1, 0xc4a574, 0.85)
      .setFillStyle()
      .setDepth(3);
    const hw = (w * TILE - 8) / 2 - 3;
    const hh = (h * TILE - 8) / 2 - 3;
    for (const [ox, oy] of [
      [-hw, -hh],
      [hw, -hh],
      [-hw, hh],
      [hw, hh],
    ] as const) {
      this.add
        .rectangle(cx + ox, cy + oy, 8, 8, 0xe8a050, 0.95)
        .setDepth(4);
    }
    if (stage === 0) {
      this.add
        .text(cx, cy, "╳", {
          fontSize: "22px",
          color: "#e8a050",
          fontFamily: "Trebuchet MS, sans-serif",
        })
        .setOrigin(0.5)
        .setDepth(4);
    } else if (stage === 1) {
      // Boarded walls — horizontal planks
      for (const oy of [-10, 0, 10]) {
        this.add
          .rectangle(cx, cy + oy, w * TILE - 22, 4, 0xc4a574, 0.7)
          .setDepth(4);
      }
    } else {
      // Roof / sign silhouette (simple peak bar — phone-readable)
      this.add
        .rectangle(cx, cy - h * TILE * 0.28, w * TILE - 14, 8, 0xe8a050, 0.9)
        .setDepth(4);
      this.add
        .rectangle(cx, cy - h * TILE * 0.18, Math.min(18, w * TILE * 0.35), 10, 0xc45a28, 0.9)
        .setDepth(4);
    }
  }

  private spawnSettledResidents(): void {
    this.residents = [];
    for (const recipe of GameState.settledResidentRecipes()) {
      // Barkeeper first; other roles inherit the same period table later
      if (recipe.id !== BARKEEPER_LURE.id) continue;
      this.residents.push(
        new TownResident(this, {
          recipeId: recipe.id,
          workplaceId: recipe.builds,
          textureKey: "npc-builder",
          tint: 0xc4a070,
        }),
      );
    }
  }

  private spawnConstructionWorkers(): void {
    this.builders = [];
    for (const job of GameState.data.lure.jobs) {
      const site = GameState.data.placements.find(
        (p) => p.id === job.placementId,
      );
      const recipe = lureById(job.recipeId);
      if (!site || !recipe) continue;
      const { w, h } = GameState.footprintFor(site.buildingId, site.rotation);
      const cx = (site.gx + w / 2) * TILE;
      const cy = (site.gy + h) * TILE + 6;
      const worker = this.add
        .image(cx, cy, "npc-builder")
        .setDisplaySize(36, 40)
        .setDepth(12)
        .setTint(0x8a5a38);
      this.tweens.add({
        targets: worker,
        x: cx + 10,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
      this.builders.push(worker);
    }
  }

  /**
   * Day-aware construction: start ready lures, tick stages/finish on the clock.
   * Progress keeps going while the player is away (finish toast on return).
   */
  private syncLureConstruction(fromEnter: boolean): void {
    if (this.dialogue.isOpen()) {
      this.time.delayedCall(400, () => this.syncLureConstruction(fromEnter));
      return;
    }

    // Begin any ready active recipe (tax paid once)
    const ready = firstReadyLure();
    if (ready?.site) {
      const err = GameState.beginLureConstruction(ready.recipe);
      if (!err) {
        this.hud.flash(ready.recipe.raisingToast);
        // Refresh so scaffold / worker appear
        this.time.delayedCall(500, () => this.reloadTownPreservePos());
        return;
      }
      if (fromEnter) this.hud.flash(err);
    }

    const toasts = GameState.tickLureConstruction();
    for (const t of toasts) this.hud.flash(t);
    if (toasts.some((t) => t.includes("open") || t.includes("moved in") || t.includes("up —"))) {
      this.time.delayedCall(800, () => this.reloadTownPreservePos());
      return;
    }
    // Mid-build stage change — redraw scaffold without a full soft reset if possible
    if (toasts.length > 0) {
      this.time.delayedCall(600, () => this.reloadTownPreservePos());
    }
  }

  private reloadTownPreservePos(): void {
    this.controls.destroy();
    this.dialogue.destroy();
    this.prompt.destroy();
    this.scene.start("Town", {
      skipHeal: true,
      spawnX: this.player.x,
      spawnY: this.player.y,
    });
  }

  /** Glow-only campfire (no permanent Rest text tag). */
  private drawCampfireAt(cx: number, cy: number): void {
    const glow = this.add.circle(cx, cy, 28, 0xff8a3a, 0.35).setDepth(2);
    this.tweens.add({
      targets: glow,
      scale: 1.18,
      alpha: 0.55,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    this.add
      .circle(cx, cy + 2, 14, 0x3a2418, 0.95)
      .setStrokeStyle(2, 0x6b3a1a, 1)
      .setDepth(3);
    this.add.circle(cx, cy - 2, 10, 0xff6a1a, 1).setDepth(4);
    this.add.circle(cx - 3, cy - 6, 5, 0xffc04a, 0.95).setDepth(5);
    this.add.circle(cx + 3, cy - 8, 4, 0xffe08a, 0.9).setDepth(5);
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

  private restAtCampfire(): void {
    const before = GameState.data.hp;
    const result = GameState.restAtCampfire();
    if (!result) {
      this.hud.flash("No campfire yet — forage, then ask Mae to open the yard.");
      return;
    }
    this.hud.refresh();
    const { healedTo, clearedStatus } = result;
    const gained = healedTo - before;
    const statusBit = clearedStatus ? ` · cleared ${clearedStatus}` : "";
    if (gained <= 0 && !clearedStatus) {
      this.hud.flash(
        `Campfire · already rested · HP ${healedTo}/${GameState.data.maxHp}`,
      );
    } else {
      this.hud.flash(
        `Campfire rest · HP ${healedTo}/${GameState.data.maxHp}${gained > 0 ? ` (+${gained})` : ""}${statusBit}`,
      );
    }
  }

  /**
   * Screen-fixed dual sky strip + world-space wash RTs with light cutouts.
   * Depth stays below HUD so stick / pack stay crisp.
   */
  private createPeriodOverlay(): void {
    const w = this.scale.width;
    const half = SKY_STRIP_H / 2;
    const d = PERIOD_OVERLAY_DEPTH;
    const worldW = MAP_W * TILE;
    const worldH = MAP_H * TILE;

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
        isEnterable(placed.buildingId) &&
        !GameState.isConstructionSite(placed)
      ) {
        lights.push({
          x: cx,
          y: (placed.gy + h) * TILE - 10,
          radius: LIGHT_RADIUS_WINDOW,
          warm: true,
        });
      }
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

    const worldW = MAP_W * TILE;
    const worldH = MAP_H * TILE;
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
  private refreshPeriodChrome(instant = false): void {
    const look = getTownPeriodLook();
    if (this.appliedPeriod === look.period) return;

    const prev = this.appliedPeriod;
    this.appliedPeriod = look.period;
    const duration =
      instant || prev === null ? 0 : TOWN_PERIOD_TRANSITION_MS;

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

  private placeWall(gx: number, gy: number): void {
    const img = this.walls
      .create(gx * TILE + TILE / 2, gy * TILE + TILE / 2, "tile-wall")
      .setDisplaySize(TILE, TILE)
      .refreshBody();
    void img;
  }

  private makePortal(
    gx: number,
    gy: number,
    kind: string,
    color: number,
    iconKey: string,
  ): void {
    const x = gx * TILE + TILE / 2;
    const y = gy * TILE + TILE / 2;
    const zone = this.portals.create(
      x,
      y,
      "tile-adobe",
    ) as Phaser.Physics.Arcade.Sprite;
    zone.setDisplaySize(TILE, TILE).setTint(color).refreshBody();
    zone.setData("kind", kind);
    zone.setData("gx", gx);
    zone.setData("gy", gy);
    this.add.image(x, y, iconKey).setDisplaySize(34, 34).setDepth(4);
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
   * Used after campfire checks (fire must beat doors when both are adjacent).
   * Prefer buildings over Mae when both are in range so hut doors stay usable
   * even when Mae is standing on her home tiles.
   */
  private nearestEnterableBuilding(): PlacedBuilding | null {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    let best: PlacedBuilding | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const placed of GameState.data.placements) {
      if (!isEnterable(placed.buildingId)) continue;
      // Ops sites are not enterable until the resident finishes them
      if (GameState.isConstructionSite(placed)) continue;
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

  update(_time: number, delta: number): void {
    const talking = this.dialogue.isOpen();
    this.mae.setPaused(talking);
    this.mae.update(this.time.now, delta);
    for (const r of this.residents) {
      r.setPaused(talking);
      r.update(this.time.now, delta);
    }
    this.refreshPeriodChrome();

    // Construction keeps ticking on the day clock (even mid-visit)
    if (!talking && this.time.now - this.lastConstructTickAt > 2000) {
      this.lastConstructTickAt = this.time.now;
      if (GameState.data.lure.jobs.length > 0 || firstReadyLure()) {
        this.syncLureConstruction(false);
      }
    }

    if (talking) {
      // Freeze player while talking; still refresh HP/pack badge
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.prompt.hide();
      this.controls.consumeAction();
      return;
    }

    const move = this.controls.getMoveVector();
    this.player.move(move);
    this.hud.refresh();

    const actionReady = this.time.now >= this.actionUnlockAt;

    const onFire = this.onCampfireTile();
    const besideFire = this.nearCampfire();

    // Campfire before doors — a fire beside hut/saloon/stash must still rest
    // (review: nearestEnterableBuilding used to steal A forever near enterables).
    if (onFire || besideFire) {
      const firePos = this.campfireWorldPos();
      if (firePos) this.prompt.showAt(firePos.x, firePos.y, -40);
      else this.prompt.hide();
      if (onFire && !this.campfireWalkRestDone) {
        this.campfireWalkRestDone = true;
        this.restAtCampfire();
        this.controls.consumeAction();
        return;
      }
      if (!onFire) this.campfireWalkRestDone = false;
      if (this.controls.consumeAction()) {
        this.restAtCampfire();
      }
      return;
    }
    this.campfireWalkRestDone = false;

    // Doors win over outdoor Mae — evenings she's only reachable inside
    const enterable = this.nearestEnterableBuilding();
    if (enterable) {
      const door = this.doorWorldPos(enterable);
      this.prompt.showAt(door.x, door.y, -28);
      if (actionReady && this.controls.consumeAction()) {
        this.enterBuilding(enterable.buildingId);
      } else if (!actionReady) {
        this.controls.consumeAction();
      }
      return;
    }

    // Outdoor residents (barkeeper Day porch) before Mae
    const nearResident = this.residents.find((r) =>
      r.isNear(this.player.x, this.player.y),
    );
    if (nearResident) {
      this.prompt.showAt(nearResident.sprite.x, nearResident.sprite.y, -42);
      if (this.controls.consumeAction()) {
        this.talkToResident(nearResident);
      }
      return;
    }

    // Outdoor Mae talk / Build (daytime only when hut exists)
    if (this.mae.isNear(this.player.x, this.player.y)) {
      this.prompt.showAt(this.mae.sprite.x, this.mae.sprite.y, -42);
      if (this.controls.consumeAction()) {
        this.openBuilderTalk();
      }
      return;
    }

    const nearest = this.nearestAdjacentGate();

    if (nearest) {
      this.prompt.showAt(nearest.x, nearest.y, -36);
      const kind = nearest.getData("kind") as string;
      if (this.controls.consumeAction()) {
        this.leaveTo(kind);
      }
    } else {
      this.prompt.hide();
      this.controls.consumeAction();
    }
  }

  private talkToResident(resident: TownResident): void {
    const recipe = lureById(resident.recipeId);
    const name = recipe?.specialistName ?? "Neighbor";
    if (resident.recipeId === BARKEEPER_LURE.id) {
      this.hud.flash(`${name}: Porch is open — belly up inside come evening.`);
    } else {
      this.hud.flash(`${name}: Workin's done for now.`);
    }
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
    return {
      x: (placed.gx + w / 2) * TILE,
      y: (placed.gy + h) * TILE - 10,
    };
  }

  private enterBuilding(buildingId: BuildingId): void {
    this.prompt.destroy();
    this.controls.destroy();
    this.dialogue.destroy();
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
    this.dialogue.show(advice, (result) => {
      if (result === "build") {
        GameState.markCoachReturnMae();
        this.prompt.destroy();
        this.controls.destroy();
        this.dialogue.destroy();
        this.scene.start("Build");
      }
    });
  }

  private leaveTo(kind: string): void {
    this.prompt.destroy();
    this.controls.destroy();
    this.dialogue.destroy();
    if (kind === "forest") this.scene.start("Forage");
    else if (kind === "cave") this.scene.start("Dungeon");
  }
}
