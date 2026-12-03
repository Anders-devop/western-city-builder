/**
 * Town hub: free-placed buildings + roads, icon gates to Forest / Cave.
 * Build yard opens by talking to Foreman Mae (wandering NPC + RPG dialogue).
 * Enterable buildings (Mae's hut, Saloon, Stash) open a stub Interior scene.
 *
 * Buildings block walking (so roads matter) — except the campfire, which is a
 * walkable rest pad once the player builds it. No permanent name tags on plots;
 * HUD hints carry interaction names.
 */

import Phaser from "phaser";
import { BUILDINGS, ROADS, type BuildingId } from "../data/buildings";
import { isEnterable } from "../data/interiors";
import { MAP_H, MAP_W, TILE, footprintTiles } from "../data/townGrid";
import { GameState, type PlacedBuilding } from "../GameState";
import { Player } from "../entities/Player";
import { TownNpc } from "../entities/TownNpc";
import { buildAdvice } from "../systems/buildAdvisor";
import {
  getTownPeriodLook,
  LIGHT_RADIUS_CAMPFIRE,
  LIGHT_RADIUS_WINDOW,
  LIGHT_STRENGTH_EVENING,
  maeIsIndoors,
  PERIOD_OVERLAY_DEPTH,
  SKY_STRIP_H,
  TOWN_PERIOD_TRANSITION_MS,
  townPeriodLabel,
  type TownPeriod,
  type TownPeriodLook,
} from "../systems/townTime";
import { TouchControls } from "../systems/TouchControls";
import { CoachMark, type CoachMarkId } from "../ui/CoachMark";
import { Hud } from "../ui/Hud";
import { NpcDialogue } from "../ui/NpcDialogue";
import { showSceneIntroOnce } from "../ui/SceneIntro";
import { Fonts, Theme } from "../ui/theme";

/** Natural light pool used to punch holes in the night/evening wash. */
interface TownLight {
  x: number;
  y: number;
  radius: number;
  /** Warm glow under the cutout (campfire already draws its own). */
  warm: boolean;
}

const PORTAL_NAMES: Record<string, string> = {
  forest: "Forest",
  cave: "Cave",
};

const NPC_NAME = "Foreman Mae";
/** Match buildAdvisor thin-pack so coach #2 goes obsolete the same way. */
const THIN_PACK = 6;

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
  private portals!: Phaser.Physics.Arcade.StaticGroup;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private dialogue!: NpcDialogue;
  private mae!: TownNpc;
  private nearLabel = "";
  private enterData: TownEnterData = {};
  /** Ignore A briefly after returning from an interior (stops door bounce). */
  private actionUnlockAt = 0;
  private periodText!: Phaser.GameObjects.Text;
  /**
   * D5: dual-layer strip + wash so period changes true-crossfade.
   * Colors never swap under the previous period’s alpha (no white flash).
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
  private coach!: CoachMark;
  private forestGateWx = 0;
  private forestGateWy = 0;

  constructor() {
    super("Town");
  }

  init(data?: TownEnterData): void {
    this.enterData = data ?? {};
    // Phaser reuses the scene instance — clear per-visit interaction state
    this.nearLabel = "";
    this.actionUnlockAt = 0;
  }

  create(): void {
    // Passive town-return heal removed — rest only at a player-built campfire.
    // Returning from a door: brief lock so a held A doesn't re-enter
    this.actionUnlockAt = this.enterData.skipHeal ? this.time.now + 450 : 0;
    this.nearLabel = "";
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

      this.add
        .rectangle(cx, cy, w * TILE - 8, h * TILE - 8, def.color)
        .setStrokeStyle(2, 0xf0d9b5)
        .setDepth(3);

      if (isEnterable(placed.buildingId)) {
        // South-edge door mark (no "IN" text — HUD hints name the building)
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

    // No permanent world title chip — HUD / toasts carry place names

    // D5: sky strip + wash (+ local light cutouts) so Day/Evening/Night is felt
    this.createPeriodOverlay();

    // Small period chip — top-right under DEBUG, clear of long HUD hints
    this.periodText = this.add
      .text(this.scale.width - 16, 78, "", {
        fontFamily: Fonts.body,
        fontSize: "12px",
        color: Theme.ink,
        backgroundColor: Theme.panelCss,
        padding: { x: 6, y: 2 },
      })
      .setOrigin(1, 0.5)
      .setDepth(PERIOD_OVERLAY_DEPTH + 20)
      .setScrollFactor(0);
    this.refreshPeriodChrome(true);

    // Icon gates — Forest + Cave only (Build is NPC-driven now)
    this.makePortal(2, 9, "forest", 0x5a8f4a, "icon-forest");
    this.makePortal(5, 9, "cave", 0x8b3a2a, "icon-cave");
    this.forestGateWx = 2 * TILE + TILE / 2;
    this.forestGateWy = 9 * TILE + TILE / 2;

    // Mae: outdoors by day; hidden evenings/nights when her hut exists
    this.mae = new TownNpc(this);

    const spawn = this.resolveSpawn();
    this.player = new Player(this, spawn.x, spawn.y);
    this.physics.add.collider(this.player, this.walls);

    this.controls = new TouchControls(this);
    this.hud = new Hud(this, this.idleHint());
    this.dialogue = new NpcDialogue(this);
    this.coach = new CoachMark(this);
    this.coach.setSoftSkipHandler((id) => this.onCoachSoftSkip(id));
    // First visit only — no permanent Dustwell world title chip
    showSceneIntroOnce(this, "town", "Dustwell · Frontier Town");

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    // Snap first when coming back from an interior so the view doesn't ease
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    // D2: after first Forest return with mats, flash once then idle
    const tut = GameState.data.tutorial;
    if (
      !this.enterData.skipHeal &&
      tut.firstForestReturn &&
      !tut.coachReturnMae &&
      !GameState.hasCampfire()
    ) {
      this.hud.flash("Talk to Mae — plant a Campfire");
    } else if (!this.enterData.skipHeal) {
      const d = GameState.data.dungeon;
      const built = GameState.data.placements.length;
      const roads = GameState.data.roads.length;
      const period = townPeriodLabel();
      const restBit = GameState.hasCampfire()
        ? "Rest at your campfire when hurt."
        : "Talk to Mae — forage, then build a campfire.";
      this.hud.flash(
        `Town · ${period}: ${built} building${built === 1 ? "" : "s"}, ${roads} road${roads === 1 ? "" : "s"}. ${restBit} Floor ${d.currentFloor}.`,
      );
    }

    // Fresh save: soft "Talk to Mae" hint for 2s alongside coach #1
    if (!tut.coachMae && !GameState.hasCampfire()) {
      this.hud.setHint("Talk to Mae");
      this.time.delayedCall(2000, () => {
        if (!this.dialogue.isOpen() && this.coach.isShowing()) {
          this.hud.setHint("");
        }
      });
    }

    this.refreshCoach();
  }

  private idleHint(): string {
    return GameState.hasCampfire()
      ? "Stick to move · A near fire, Mae, a door, or a gate"
      : "Stick to move · Talk to Mae · Forest for mats";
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
      if (isEnterable(placed.buildingId)) {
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

    this.stylePeriodChip(look);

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

  private stylePeriodChip(look: TownPeriodLook): void {
    // Chip stays tiny — strip + tint tell the story; Mae note dropped for size
    this.periodText.setText(townPeriodLabel(look.period));
    if (look.period === "day") {
      this.periodText.setColor(Theme.ink);
      this.periodText.setBackgroundColor("#00000055");
    } else if (look.period === "evening") {
      this.periodText.setColor(Theme.inkMutedCss);
      this.periodText.setBackgroundColor("#00000066");
    } else {
      this.periodText.setColor(Theme.ink);
      this.periodText.setBackgroundColor(Theme.panelCss);
    }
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
    this.refreshPeriodChrome();
    this.refreshCoach();

    if (talking) {
      // Freeze player while talking; still refresh HP/pack badge
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.controls.consumeAction();
      // Hide coach while Mae Board is open
      if (this.coach.isShowing()) this.coach.hideImmediate();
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
      if (this.nearLabel !== "campfire") {
        this.nearLabel = "campfire";
        this.hud.setHint(
          onFire
            ? "Press A (or walk onto) to rest — full heal"
            : "Press A to rest at the campfire (full heal)",
        );
      }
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
      const label = `enter:${enterable.buildingId}`;
      if (this.nearLabel !== label) {
        this.nearLabel = label;
        const name = BUILDINGS[enterable.buildingId].name;
        const maeHome =
          enterable.buildingId === "maes_hut" && maeIsIndoors(true);
        this.hud.setHint(
          maeHome
            ? `Press A to enter ${name} · Mae is inside`
            : `Press A to enter ${name}`,
        );
      }
      if (actionReady && this.controls.consumeAction()) {
        this.enterBuilding(enterable.buildingId);
      } else if (!actionReady) {
        this.controls.consumeAction();
      }
      return;
    }

    // Outdoor Mae talk / Build (daytime only when hut exists)
    if (this.mae.isNear(this.player.x, this.player.y)) {
      if (this.nearLabel !== "npc") {
        this.nearLabel = "npc";
        this.hud.setHint(`Press A to talk to ${NPC_NAME}`);
      }
      if (this.controls.consumeAction()) {
        this.openBuilderTalk();
      }
      return;
    }

    const nearest = this.nearestAdjacentGate();

    if (nearest) {
      const kind = nearest.getData("kind") as string;
      if (this.nearLabel !== kind) {
        this.nearLabel = kind;
        const name = PORTAL_NAMES[kind] ?? kind;
        this.hud.setHint(`Press A to enter ${name}`);
      }
      if (this.controls.consumeAction()) {
        this.leaveTo(kind);
      }
    } else {
      if (this.nearLabel) {
        this.nearLabel = "";
        this.hud.setHint(this.idleHint());
      }
      this.controls.consumeAction();
    }
  }

  private enterBuilding(buildingId: BuildingId): void {
    this.controls.destroy();
    this.dialogue.destroy();
    this.coach.destroy();
    this.scene.start("Interior", {
      buildingId,
      returnX: this.player.x,
      returnY: this.player.y,
    });
  }

  private openBuilderTalk(): void {
    // D2 success: talking to Mae clears coach #1 and #3
    const towardX = this.mae.sprite.x;
    const towardY = this.mae.sprite.y;
    if (this.coach.isShowing()) {
      this.coach.dismissSuccess(towardX, towardY);
    }
    GameState.markCoachMae();
    if (GameState.data.tutorial.firstForestReturn) {
      GameState.markCoachReturnMae();
    }

    const advice = buildAdvice();
    this.dialogue.show(advice, (result) => {
      if (result === "build") {
        GameState.markCoachReturnMae();
        this.controls.destroy();
        this.dialogue.destroy();
        this.coach.destroy();
        this.scene.start("Build");
      } else {
        this.nearLabel = "";
        this.hud.setHint(this.idleHint());
      }
    });
  }

  private leaveTo(kind: string): void {
    this.controls.destroy();
    this.dialogue.destroy();
    this.coach.destroy();
    if (kind === "forest") this.scene.start("Forage");
    else if (kind === "cave") this.scene.start("Dungeon");
  }

  private onCoachSoftSkip(id: CoachMarkId): void {
    if (id === "mae") GameState.markCoachMae();
    else if (id === "forest") GameState.markCoachForest();
    else if (id === "return") GameState.markCoachReturnMae();
  }

  /**
   * D2: at most one coach scrap. Priority return (#3) > Mae (#1) > Forest (#2).
   * Repositions every frame; only re-pulses when the active mark id changes.
   */
  private refreshCoach(): void {
    if (!this.coach || this.dialogue.isOpen()) return;

    const tut = GameState.data.tutorial;
    const hasFire = GameState.hasCampfire();
    const packUsed = GameState.totalItems();

    type Desired = {
      id: CoachMarkId;
      title: string;
      body: string;
      chip: string;
      x: number;
      y: number;
    };
    let desired: Desired | null = null;

    // #3 — Talk to Mae to rebuild (after first Forest return, before campfire)
    if (tut.firstForestReturn && !tut.coachReturnMae && !hasFire) {
      const anchor = this.coachMaeOrHutAnchor();
      if (anchor) {
        desired = {
          id: "return",
          title: "Rebuild",
          body: "Talk to Mae · plant a Campfire",
          chip: "M",
          x: anchor.x,
          y: anchor.y,
        };
      }
    } else if (
      !tut.coachMae &&
      !hasFire &&
      this.mae.isOutdoorsVisible()
    ) {
      // #1 — Talk to Mae (fresh save / no campfire yet — don't nag mid-saves)
      desired = {
        id: "mae",
        title: "Start here",
        body: "Walk to Mae · press A",
        chip: "M",
        x: this.mae.sprite.x,
        y: this.mae.sprite.y - 48,
      };
    } else {
      // #2 — Forest gate (after Mae, before fire / while pack empty)
      const forestObsolete = hasFire && packUsed > THIN_PACK;
      if (tut.coachMae && !tut.coachForest && !forestObsolete) {
        desired = {
          id: "forest",
          title: "Gather mats",
          body: "Forest gate · press A",
          chip: "F",
          x: this.forestGateWx,
          y: this.forestGateWy - 40,
        };
      }
    }

    if (!desired) {
      if (this.coach.isShowing()) this.coach.hideImmediate();
      return;
    }

    // Follow Mae as she walks without re-triggering the spawn pulse
    if (this.coach.current() === desired.id && this.coach.isShowing()) {
      this.coach.reposition(desired.x, desired.y);
      return;
    }

    this.coach.show(
      {
        id: desired.id,
        title: desired.title,
        body: desired.body,
        chip: desired.chip,
      },
      desired.x,
      desired.y,
    );
  }

  private coachMaeOrHutAnchor(): { x: number; y: number } | null {
    if (this.mae.isOutdoorsVisible()) {
      return { x: this.mae.sprite.x, y: this.mae.sprite.y - 48 };
    }
    const hut = GameState.data.placements.find((p) => p.buildingId === "maes_hut");
    if (!hut) return null;
    const { w, h } = GameState.footprintFor(hut.buildingId, hut.rotation);
    const cx = (hut.gx + w / 2) * TILE;
    const doorY = (hut.gy + h) * TILE - 10;
    return { x: cx, y: doorY - 36 };
  }
}
