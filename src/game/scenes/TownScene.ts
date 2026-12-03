/**
 * Town hub: free-placed buildings + roads, icon gates to Forest / Cave.
 * Build yard opens by talking to Foreman Mae (not a Build gate).
 *
 * Buildings block walking (so roads matter). Roads are visual walkable dirt.
 */

import Phaser from "phaser";
import { BUILDINGS, ROADS } from "../data/buildings";
import { MAP_H, MAP_W, TILE } from "../data/townGrid";
import { GameState } from "../GameState";
import { Player } from "../entities/Player";
import { buildAdvice } from "../systems/buildAdvisor";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";
import { NpcDialogue } from "../ui/NpcDialogue";

const PORTAL_NAMES: Record<string, string> = {
  forest: "Forest",
  cave: "Cave",
};

/** Builder NPC stand — same tile the old Build gate used. */
const NPC_GX = 8;
const NPC_GY = 9;
const NPC_NAME = "Foreman Mae";

export class TownScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private portals!: Phaser.Physics.Arcade.StaticGroup;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private dialogue!: NpcDialogue;
  private nearLabel = "";
  private npcX = 0;
  private npcY = 0;

  constructor() {
    super("Town");
  }

  create(): void {
    GameState.healOnTownReturn();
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

    // Roads under buildings
    for (const road of GameState.data.roads) {
      const def = ROADS[road.roadId];
      const px = road.gx * TILE + TILE / 2;
      const py = road.gy * TILE + TILE / 2;
      const key =
        def.variant === "corner" ? "tile-road-corner" : "tile-road";
      this.add.image(px, py, key).setDisplaySize(TILE - 2, TILE - 2);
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

    // Free-placed buildings (footprints + walk blockers)
    for (const placed of GameState.data.placements) {
      const def = BUILDINGS[placed.buildingId];
      const { w, h } = def.footprint;
      const cx = (placed.gx + w / 2) * TILE;
      const cy = (placed.gy + h / 2) * TILE;
      this.add
        .rectangle(cx, cy, w * TILE - 8, h * TILE - 8, def.color)
        .setStrokeStyle(2, 0xf0d9b5)
        .setDepth(3);
      this.add
        .text(cx, cy, def.name.split(" ")[0]!, {
          fontSize: w > 1 || h > 1 ? "12px" : "11px",
          color: "#fff8e7",
          fontFamily: "Trebuchet MS, sans-serif",
          align: "center",
        })
        .setOrigin(0.5)
        .setDepth(4);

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

    // Icon gates — Forest + Cave only (Build is NPC-driven now)
    this.makePortal(2, 9, "forest", 0x5a8f4a, "icon-forest");
    this.makePortal(5, 9, "cave", 0x8b3a2a, "icon-cave");
    this.placeBuilderNpc();

    // Spawn: prefer a clear tile near center
    const spawn = this.findSpawn();
    this.player = new Player(this, spawn.x, spawn.y);
    this.physics.add.collider(this.player, this.walls);

    this.controls = new TouchControls(this);
    this.hud = new Hud(
      this,
      "Stick to move · A near Mae or a gate",
    );
    this.dialogue = new NpcDialogue(this);

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    const d = GameState.data.dungeon;
    const built = GameState.data.placements.length;
    const roads = GameState.data.roads.length;
    this.hud.flash(
      `Town: ${built} building${built === 1 ? "" : "s"}, ${roads} road${roads === 1 ? "" : "s"}. Floor ${d.currentFloor}.`,
    );
  }

  /** Western silhouette + nameplate where the Build hammer gate used to be. */
  private placeBuilderNpc(): void {
    this.npcX = NPC_GX * TILE + TILE / 2;
    this.npcY = NPC_GY * TILE + TILE / 2;
    this.add
      .image(this.npcX, this.npcY, "npc-builder")
      .setDisplaySize(40, 44)
      .setDepth(4);
    this.add
      .text(this.npcX, this.npcY - 28, "Mae", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#f0d9b5",
        backgroundColor: "#00000088",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(5);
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

  /** Same wide Chebyshev ≤ 1 adjacency as Forest/Cave gates. */
  private nearBuilderNpc(): boolean {
    const pgx = Math.floor(this.player.x / TILE);
    const pgy = Math.floor(this.player.y / TILE);
    return Math.max(Math.abs(pgx - NPC_GX), Math.abs(pgy - NPC_GY)) <= 1;
  }

  update(): void {
    if (this.dialogue.isOpen()) {
      // Freeze movement while talking; still refresh HP/pack badge
      this.player.move(new Phaser.Math.Vector2(0, 0));
      this.hud.refresh();
      this.controls.consumeAction();
      return;
    }

    const move = this.controls.getMoveVector();
    this.player.move(move);
    this.hud.refresh();

    // NPC wins if both are in range (she stands next to Cave)
    if (this.nearBuilderNpc()) {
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
        this.hud.setHint("Stick to move · A near Mae or a gate");
      }
      this.controls.consumeAction();
    }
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
        this.hud.setHint("Stick to move · A near Mae or a gate");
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
