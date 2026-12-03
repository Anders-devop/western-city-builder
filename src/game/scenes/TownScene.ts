/**
 * Town hub: free-placed buildings + roads, icon gates to Forest / Cave.
 * Build yard opens by talking to Foreman Mae (wandering NPC + RPG dialogue).
 * Enterable buildings (Mae's hut, Saloon, Stash) open a stub Interior scene.
 *
 * Buildings block walking (so roads matter). Roads are visual walkable dirt.
 */

import Phaser from "phaser";
import { BUILDINGS, ROADS, type BuildingId } from "../data/buildings";
import { isEnterable } from "../data/interiors";
import { MAP_H, MAP_W, TILE, footprintTiles } from "../data/townGrid";
import { GameState, type PlacedBuilding } from "../GameState";
import { Player } from "../entities/Player";
import { TownNpc } from "../entities/TownNpc";
import { buildAdvice } from "../systems/buildAdvisor";
import { evaluateLure } from "../systems/lureAdvisor";
import {
  getTownPeriod,
  maeIsIndoors,
  townPeriodLabel,
} from "../systems/townTime";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";
import { NpcDialogue } from "../ui/NpcDialogue";

const PORTAL_NAMES: Record<string, string> = {
  forest: "Forest",
  cave: "Cave",
};

const NPC_NAME = "Foreman Mae";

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
    if (!this.enterData.skipHeal) {
      GameState.healOnTownReturn();
    }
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

    // Free-placed buildings (rotated footprints + walk blockers + door markers)
    for (const placed of GameState.data.placements) {
      const def = BUILDINGS[placed.buildingId];
      const { w, h } = GameState.footprintFor(
        placed.buildingId,
        placed.rotation,
      );
      const cx = (placed.gx + w / 2) * TILE;
      const cy = (placed.gy + h / 2) * TILE;
      const site = GameState.isConstructionSite(placed);
      const finished = !site;

      // Sites: scaffold silhouette + X, NO permanent name label (phone-readable)
      const rect = this.add
        .rectangle(
          cx,
          cy,
          w * TILE - 8,
          h * TILE - 8,
          def.color,
          site ? 0.32 : 1,
        )
        .setStrokeStyle(3, site ? 0xe8a050 : 0xf0d9b5)
        .setDepth(3);
      if (site) {
        rect.setData("lureSite", placed.id);
        // Dashed-feel frame via inset stroke + corner nails + scaffold X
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
        this.add
          .text(cx, cy, "╳", {
            fontSize: "22px",
            color: "#e8a050",
            fontFamily: "Trebuchet MS, sans-serif",
          })
          .setOrigin(0.5)
          .setDepth(4);
      } else {
        this.add
          .text(
            cx,
            cy - (isEnterable(placed.buildingId) ? 6 : 0),
            def.name.split(" ")[0]!,
            {
              fontSize: w > 1 || h > 1 ? "12px" : "11px",
              color: "#fff8e7",
              fontFamily: "Trebuchet MS, sans-serif",
              align: "center",
            },
          )
          .setOrigin(0.5)
          .setDepth(4);
      }

      if (finished && isEnterable(placed.buildingId)) {
        // South-edge door hint so phones can spot "walk up and press A"
        const doorX = cx;
        const doorY = (placed.gy + h) * TILE - 10;
        this.add
          .rectangle(doorX, doorY, Math.min(28, w * TILE - 16), 8, 0x1a1410, 0.85)
          .setStrokeStyle(1, 0xc4a574, 0.9)
          .setDepth(5);
        this.add
          .text(doorX, doorY, "IN", {
            fontSize: "9px",
            color: "#f0d9b5",
            fontFamily: "Trebuchet MS, sans-serif",
          })
          .setOrigin(0.5)
          .setDepth(6);
      }

      // One collider body covering the whole footprint
      const body = this.walls
        .create(cx, cy, "tile-plot")
        .setDisplaySize(w * TILE - 10, h * TILE - 10)
        .setVisible(false)
        .refreshBody();
      void body;
    }

    // Title sits in world space below the HUD band
    this.add
      .text(MAP_W * TILE * 0.5, TILE + 8, "Dustwell · Frontier Town", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "16px",
        color: "#f0d9b5",
        backgroundColor: "#00000066",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(5);

    // Screen-space so the period stays readable while the camera follows
    this.periodText = this.add
      .text(this.scale.width * 0.5, 72, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#d4c4a0",
        backgroundColor: "#00000055",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(8)
      .setScrollFactor(0);
    this.refreshPeriodLabel();

    // Icon gates — Forest + Cave only (Build is NPC-driven now)
    this.makePortal(2, 9, "forest", 0x5a8f4a, "icon-forest");
    this.makePortal(5, 9, "cave", 0x8b3a2a, "icon-cave");

    // Mae: outdoors by day; hidden evenings/nights when her hut exists
    this.mae = new TownNpc(this);

    const spawn = this.resolveSpawn();
    this.player = new Player(this, spawn.x, spawn.y);
    this.physics.add.collider(this.player, this.walls);

    this.controls = new TouchControls(this);
    this.hud = new Hud(
      this,
      "Stick to move · A near Mae, a door, or a gate",
    );
    this.dialogue = new NpcDialogue(this);

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    // Snap first when coming back from an interior so the view doesn't ease
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    // Don't bury the door hint under the arrival toast after an interior exit
    if (!this.enterData.skipHeal) {
      const d = GameState.data.dungeon;
      const built = GameState.data.placements.length;
      const roads = GameState.data.roads.length;
      const period = townPeriodLabel();
      this.hud.flash(
        `Town · ${period}: ${built} building${built === 1 ? "" : "s"}, ${roads} road${roads === 1 ? "" : "s"}. Floor ${d.currentFloor}.`,
      );
    }

    // Lure C: resume mid-build, or start when conditions + site are ready
    this.time.delayedCall(500, () => this.tryLureConstruction());
  }

  /**
   * When the Saloon site + town conditions are met, the barkeeper arrives
   * and finishes the building with a short staging animation.
   */
  private tryLureConstruction(): void {
    if (this.dialogue.isOpen()) {
      this.time.delayedCall(400, () => this.tryLureConstruction());
      return;
    }

    const pendingId = GameState.data.lure.pendingConstructionId;
    if (pendingId != null) {
      const pending = GameState.data.placements.find((p) => p.id === pendingId);
      if (pending && GameState.buildingPhaseOf(pending) === "constructing") {
        this.playLureConstruction(pending);
        return;
      }
    }

    const status = evaluateLure();
    if (!status.ready || !status.site) return;

    const err = GameState.beginLureConstruction();
    if (err) {
      this.hud.flash(err);
      return;
    }
    const site = GameState.data.placements.find(
      (p) => p.id === status.site!.id,
    );
    if (site) this.playLureConstruction(site);
  }

  /** 2–3 step scaffold → finished Saloon; toast + pulse; no permanent labels. */
  private playLureConstruction(site: PlacedBuilding): void {
    const { w, h } = GameState.footprintFor(site.buildingId, site.rotation);
    const cx = (site.gx + w / 2) * TILE;
    const cy = (site.gy + h / 2) * TILE;
    const def = BUILDINGS[site.buildingId];

    this.hud.flash("Barkeeper rode in — raising the Saloon");

    // Specialist silhouette walks in from the Forest gate
    const barkeeper = this.add
      .rectangle(2.5 * TILE, 9 * TILE, 18, 28, 0x5a3a28)
      .setStrokeStyle(2, 0xf0d9b5)
      .setDepth(12)
      .setAlpha(0.9);

    this.tweens.add({
      targets: barkeeper,
      x: cx,
      y: cy + 10,
      duration: 1400,
      ease: "Sine.easeInOut",
      onComplete: () => {
        // Construction pulse on the footprint (accentHot-ish)
        const pulse = this.add
          .rectangle(cx, cy, w * TILE - 4, h * TILE - 4, 0xe07040, 0.35)
          .setStrokeStyle(3, 0xe8a050)
          .setDepth(11);

        this.tweens.add({
          targets: pulse,
          alpha: 0.15,
          scaleX: 1.06,
          scaleY: 1.06,
          yoyo: true,
          duration: 350,
          repeat: 2,
        });

        // Grow the building in 3 steps over ~5s
        const shell = this.add
          .rectangle(cx, cy, w * TILE - 8, h * TILE - 8, def.color, 0.55)
          .setStrokeStyle(2, 0xf0d9b5)
          .setDepth(10)
          .setScale(0.55);

        this.tweens.add({
          targets: shell,
          scaleX: 0.78,
          scaleY: 0.78,
          alpha: 0.75,
          duration: 1600,
          delay: 200,
          onComplete: () => {
            this.tweens.add({
              targets: shell,
              scaleX: 1,
              scaleY: 1,
              alpha: 1,
              duration: 1600,
              onComplete: () => {
                GameState.completeLureConstruction(site.id);
                pulse.destroy();
                barkeeper.destroy();
                this.hud.flash("Saloon's up — barkeeper moved in!");
                // Refresh town so doors / benefits / finished look land cleanly
                this.time.delayedCall(700, () => {
                  this.controls.destroy();
                  this.dialogue.destroy();
                  this.scene.start("Town", {
                    skipHeal: true,
                    spawnX: this.player.x,
                    spawnY: this.player.y,
                  });
                });
              },
            });
          },
        });
      },
    });
  }

  private hasMaeHut(): boolean {
    return GameState.data.placements.some((p) => p.buildingId === "maes_hut");
  }

  private refreshPeriodLabel(): void {
    const period = getTownPeriod();
    const maeNote =
      this.hasMaeHut() && maeIsIndoors(true)
        ? " · Mae inside hut"
        : this.hasMaeHut()
          ? " · Mae outside"
          : "";
    this.periodText.setText(`${townPeriodLabel(period)}${maeNote}`);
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

  /** Avoid spawning inside a newly placed building footprint. */
  private findSpawn(): { x: number; y: number } {
    const candidates = [
      { gx: 5, gy: 5 },
      { gx: 4, gy: 5 },
      { gx: 6, gy: 5 },
      { gx: 5, gy: 4 },
      { gx: 5, gy: 7 },
      { gx: 3, gy: 7 },
      { gx: 7, gy: 7 },
    ];
    for (const c of candidates) {
      if (!GameState.isBuildingTile(c.gx, c.gy)) {
        return { x: (c.gx + 0.5) * TILE, y: (c.gy + 0.5) * TILE };
      }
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
   * Prefer buildings over Mae when both are in range so hut doors stay usable
   * even when Mae is standing on her home tiles.
   */
  private nearestEnterableBuilding(): PlacedBuilding | null {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    let best: PlacedBuilding | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const placed of GameState.data.placements) {
      // Lure C sites are not enterable until the resident finishes them
      if (!isEnterable(placed.buildingId)) continue;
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
    this.refreshPeriodLabel();

    if (talking) {
      // Freeze player while talking; still refresh HP/pack badge
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.controls.consumeAction();
      return;
    }

    const move = this.controls.getMoveVector();
    this.player.move(move);
    this.hud.refresh();

    const actionReady = this.time.now >= this.actionUnlockAt;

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
        this.hud.setHint("Stick to move · A near Mae, a door, or a gate");
      }
      this.controls.consumeAction();
    }
  }

  private enterBuilding(buildingId: BuildingId): void {
    this.controls.destroy();
    this.dialogue.destroy();
    this.scene.start("Interior", {
      buildingId,
      returnX: this.player.x,
      returnY: this.player.y,
    });
  }

  private openBuilderTalk(): void {
    // RPG flow: Mae greets → player picks what to ask → answers / Build / goodbye
    const advice = buildAdvice();
    this.dialogue.show(advice, (result) => {
      if (result === "build") {
        this.controls.destroy();
        this.dialogue.destroy();
        this.scene.start("Build");
      } else {
        this.nearLabel = "";
        this.hud.setHint("Stick to move · A near Mae, a door, or a gate");
      }
    });
  }

  private leaveTo(kind: string): void {
    this.controls.destroy();
    this.dialogue.destroy();
    if (kind === "forest") this.scene.start("Forage");
    else if (kind === "cave") this.scene.start("Dungeon");
  }
}
