/**
 * Generative canyon dungeon: melee combat, chests, floor exit.
 *
 * A3  — floors 3/5/7 boss-lite + milestone caches
 * A3b — after clear: Leave (town) or Continue (next floor in-run, same HP, loot streak)
 * A3c — local vision fog; minimap of explored tiles; floor-map unlocks full minimap
 * WES-39 — Watchtower scout ping: brief accent EXIT ring on minimap at floor enter
 *
 * Exit to town: walk back to the START gate (no FLEE button). Continue never
 * boots you to Town — it reloads the next floor inside this dungeon scene.
 */

import { runInteraction, type InteractCand } from "../systems/interactPick";
import { attachStepAnim } from "../art/jrpgArt";
import Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio";
import { GameState } from "../GameState";

/** One-time hint id, stored with story beats so it never repeats. */
const RIDER_MAP_HINT_ID = "hint_rider_map_cave";
import { MATERIALS, type MaterialId } from "../data/materials";
import {
  CONTINUE_LOOT_BONUS_PER_FLOOR,
  continueLootBonusPercent,
  getMilestone,
  type MilestoneDef,
} from "../data/dungeonDepth";
import {
  CAVE_TORCH_VISION_TILES,
  CAVE_UNLIT_VISION_TILES,
  WALL_LANTERN_VISION_TILES,
  type WallLanternMount,
} from "../data/craftBench";
import { Player } from "../entities/Player";
import { followPlayerInWorld } from "../systems/cameraCover";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { BeatBoard } from "../ui/BeatBoard";
import { Theme } from "../ui/theme";
import {
  REVOLVER_FIRE_COOLDOWN_MS,
  REVOLVER_RANGE,
  REVOLVER_RELOAD_MS,
  pickRevolverTarget,
  hasLineOfSight,
} from "../data/revolver";
import {
  generateDungeon,
  type DungeonMap,
  type Tile,
} from "../systems/DungeonGenerator";
import {
  ORE_MINE_HITS,
  oreDepositYield,
  placeOreDeposits,
} from "../data/oreDeposits";
import { nextStepToward, openNeighbors } from "../systems/enemyPathing";

const TILE = 36;
const FOG_DEPTH = 80;
const UI_DEPTH = 1000;

/** Minimap folded away; survives floor changes within a session. */
let minimapCollapsed = false;
/** WES-39: two accent pulses (~480ms apart) + EXIT reveal window. */
const SCOUT_PING_MS = 1100;
/** A2 Watchtower Tier-2: longer EXIT reveal. */
const SCOUT_PING_MS_T2 = 1800;
const SCOUT_PULSE_MS = 420;
const SCOUT_PULSE_GAP_MS = 480;
/** Interact radius for OUT gate / deeper EXIT (px). */
const GATE_REACH = 48;
/** Melee reach — shared by swing hit-test and A-button priority / hints. */
const ATTACK_REACH = 46;
/** How close to a chest before A can open it (only if nothing to swing at). */
const CHEST_REACH = 40;
/** How far enemies start chasing (bosses use a wider ring). */
const AGGRO_NORMAL = 220;
const AGGRO_BOSS = 300;
/** From this floor down, fewer but tougher enemies. */
const DEEP_FLOOR = 8;

export class DungeonScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private prompt!: InteractPrompt;
  /** Brief scrap-find Board (auto-clears — no permanent labels). */
  private beatBoard!: BeatBoard;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private enemies!: Phaser.Physics.Arcade.Group;
  private chests!: Phaser.Physics.Arcade.StaticGroup;
  private oreDeposits!: Phaser.Physics.Arcade.StaticGroup;
  private exit!: Phaser.Physics.Arcade.Image;
  /** Natural gate at floor start — confirm to return to town */
  private entryGate!: Phaser.Physics.Arcade.Image;
  private floor = 1;
  private milestone: MilestoneDef | null = null;
  private bossAlive = false;
  private leaving = false;
  private choosing = false;
  private lowHpVeil?: Phaser.GameObjects.Rectangle;
  /** Suppress floating-A overwrite while a toast is held after clear/leave. */
  private hintHoldUntil = 0;
  private hintArrow?: Phaser.GameObjects.Triangle;
  private attackCooldown = 0;
  /** D8b revolver runtime: shots left, cooldowns, facing. */
  private gunAmmo = 0;
  private gunCooldown = 0;
  private gunReload = 0;
  private gunReticle?: Phaser.GameObjects.Arc;
  private facing = new Phaser.Math.Vector2(0, 1);
  private choiceRoot?: Phaser.GameObjects.Container;
  /** Edge-trigger toast when EXIT is boss-locked (no sticky HUD label). */
  private bossBlockToasted = false;

  // A3c fog / minimap
  private mapTiles: Tile[][] = [];
  private mapW = 0;
  private mapH = 0;
  private fogCells: Phaser.GameObjects.Rectangle[][] = [];
  private explored: boolean[][] = [];
  private minimapFull = false;
  private minimapGfx?: Phaser.GameObjects.Graphics;
  private minimapTitle?: Phaser.GameObjects.Text;
  private minimapFrame?: Phaser.GameObjects.Rectangle;
  private minimapChip?: Phaser.GameObjects.Text;
  private mapPickup?: Phaser.Physics.Arcade.Image;
  /**
   * D4g: visible blueprint scrap after milestone boss (Geostones find beat).
   * Claim on A / walk-on; EXIT clear auto-collects if still on the floor.
   */
  private blueprintPickup?: Phaser.Physics.Arcade.Image;
  /**
   * WES-39: EXIT reveal deadline in `game.loop.time` (not scene Clock —
   * Clock.now is still 0 in create() for a freshly started Dungeon).
   */
  private scoutPingUntil = 0;
  /** Next pulse fire time (`game.loop.time`); 0 = idle. */
  private scoutNextPulseAt = 0;
  private scoutPulsesLeft = 0;
  private scoutPingRing?: Phaser.GameObjects.Arc;
  /**
   * WES-99: torch lights this Cave run. Moon never helps underground —
   * unlit = pitch black (tiny glint only). Wall lanterns add fixed pools.
   */
  private caveLit = false;
  private wallLanternSprites: Phaser.GameObjects.Image[] = [];

  constructor() {
    super("Dungeon");
  }

  /** Once, after the rider's map is found: point the player at the mine. */
  private maybeHintRiderMap(): void {
    if (!GameState.isRiderMapFound()) return;
    if (GameState.isStoryBeatSeen(RIDER_MAP_HINT_ID)) return;
    GameState.markStoryBeatSeen(RIDER_MAP_HINT_ID);
    this.hud.flash("The map's red X is past the canyon. That's the old mine.");
  }

  create(): void {
    this.floor = GameState.takeCaveEntryFloor();
    GameState.beginCaveRun();
    this.milestone = getMilestone(this.floor);
    this.bossAlive = false;
    this.leaving = false;
    this.choosing = false;
    this.minimapFull = false;
    this.showFloorBanner();
    this.time.delayedCall(1200, () => this.maybeHintRiderMap());
    this.lowHpVeil = this.makeLowHpVeil();
    this.scoutPingUntil = 0;
    this.scoutNextPulseAt = 0;
    this.scoutPulsesLeft = 0;
    this.scoutPingRing?.destroy();
    this.scoutPingRing = undefined;

    const light = GameState.beginCaveRunLight();
    this.caveLit = light.lit;
    this.wallLanternSprites = [];
    // Burn 1 fuel on lit mounts already on this floor (place mid-visit waits)
    const burnToasts = GameState.tickWallLanternFuelOnFloorEnter(this.floor);

    const map = generateDungeon(GameState.data.dungeon.seed, this.floor);
    this.mapTiles = map.tiles;
    this.mapW = map.width;
    this.mapH = map.height;
    this.explored = Array.from({ length: map.height }, () =>
      Array.from({ length: map.width }, () => false),
    );

    this.cameras.main.setBackgroundColor("#050403");

    this.walls = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();
    this.chests = this.physics.add.staticGroup();
    this.oreDeposits = this.physics.add.staticGroup();

    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const px = x * TILE + TILE / 2;
        const py = y * TILE + TILE / 2;
        if (map.tiles[y]![x] === 1) {
          this.add
            .image(px, py, "jrpg-cave-floor")
            .setDisplaySize(TILE, TILE)
            .setAlpha(0.95);
        } else {
          this.walls
            .create(px, py, "jrpg-cave-wall")
            .setDisplaySize(TILE, TILE)
            .refreshBody();
        }
      }
    }

    this.exit = this.physics.add.staticImage(
      map.exit.x * TILE + TILE / 2,
      map.exit.y * TILE + TILE / 2,
      "jrpg-exit",
    );
    this.exit.setDisplaySize(28, 28).refreshBody();
    // Icon only — no permanent EXIT text (HUD hints)

    for (const c of map.chests) {
      const chest = this.chests
        .create(c.x * TILE + TILE / 2, c.y * TILE + TILE / 2, "chest")
        .setDisplaySize(22, 22)
        .refreshBody();
      chest.setData("opened", false);
    }

    for (const d of placeOreDeposits(map, GameState.data.dungeon.seed, this.floor)) {
      const ore = this.oreDeposits
        .create(d.x * TILE + TILE / 2, d.y * TILE + TILE / 2, "ore-deposit")
        .setDisplaySize(26, 26)
        .refreshBody();
      ore.setData("hits", 0);
    }

    // Floor 8+: fewer enemies, each tougher (playtest: too many on the way down).
    const deep = this.floor >= DEEP_FLOOR;
    map.enemies.forEach((e, i) => {
      if (deep && i % 2 === 1) return;
      const isBandit = (e.x + e.y + this.floor) % 3 === 0;
      const key = isBandit ? "enemy-bandit" : "enemy-coyote";
      const enemy = this.enemies.create(
        e.x * TILE + TILE / 2,
        e.y * TILE + TILE / 2,
        key,
      ) as Phaser.Physics.Arcade.Sprite;
      enemy.setDisplaySize(26, 26);
      attachStepAnim(this, enemy, key, !isBandit);
      const baseHp = isBandit ? 20 + this.floor * 3 : 12 + this.floor * 2;
      enemy.setData("hp", deep ? Math.round(baseHp * 1.6) : baseHp);
      const baseDmg = isBandit
        ? 8 + Math.floor(this.floor / 2)
        : 5 + Math.floor(this.floor / 3);
      enemy.setData("dmg", deep ? baseDmg + 2 : baseDmg);
      enemy.setData("kind", isBandit ? "bandit" : "coyote");
      enemy.setData("isBoss", false);
      enemy.setCollideWorldBounds(true);
    });

    if (this.milestone && map.boss) {
      this.spawnBoss(map.boss.x, map.boss.y, this.milestone);
    }

    if (map.mapPickup) {
      this.mapPickup = this.physics.add.staticImage(
        map.mapPickup.x * TILE + TILE / 2,
        map.mapPickup.y * TILE + TILE / 2,
        "floor-map",
      );
      this.mapPickup.setDisplaySize(22, 22).refreshBody();
      // Icon only — no permanent MAP letter tag
    }

    // Entry gate sits on the generator start tile; player spawns one step deeper
    // so they don't immediately trip the leave confirm.
    this.entryGate = this.physics.add.staticImage(
      map.start.x * TILE + TILE / 2,
      map.start.y * TILE + TILE / 2,
      "icon-cave",
    );
    this.entryGate.setDisplaySize(30, 30).refreshBody();
    // Icon only — no permanent OUT text (HUD confirms leave)

    const spawn = this.findSpawnNearStart(map);
    this.player = new Player(
      this,
      spawn.x * TILE + TILE / 2,
      spawn.y * TILE + TILE / 2,
    );

    const worldW = map.width * TILE;
    const worldH = map.height * TILE;
    this.physics.world.setBounds(0, 0, worldW, worldH);
    followPlayerInWorld(this, this.player, worldW, worldH);

    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.enemies);

    this.physics.add.overlap(this.player, this.enemies, (_p, obj) => {
      const enemy = obj as Phaser.Physics.Arcade.Sprite;
      if (!enemy.active || this.leaving || this.choosing) return;
      const dead = this.player.tryHurt(
        enemy.getData("dmg") as number,
        this.time.now,
      );
      this.hud.refresh();
      if (dead) {
        this.leaving = true;
        GameState.resetContinueStreak();
        GameState.clearCraftBuffsOnLeaveCave();
        this.hud.flash("You collapsed… and woke up back in town.");
        GameState.endCaveRun(this.floor, true);
        GameState.data.hp = Math.max(20, Math.floor(GameState.data.maxHp * 0.35));
        GameState.save();
        this.time.delayedCall(700, () => {
          this.prompt.destroy();
          this.controls.destroy();
          this.scene.start("Town");
        });
      }
    });

    this.buildFogLayer(map);
    this.buildMinimap();
    this.spawnWallLanterns();

    this.controls = new TouchControls(this);
    this.controls.enableFire();
    this.gunAmmo = GameState.revolver().cylinder;
    this.gunReticle = undefined;
    this.gunCooldown = 0;
    this.gunReload = 0;
    const streak = GameState.data.dungeon.continueStreak;
    const bonusPct = continueLootBonusPercent(streak);
    this.bossBlockToasted = false;
    this.hud = new Hud(this, "");
    this.prompt = new InteractPrompt(this);
    this.prompt.bindControls(this.controls);
    this.controls.bindPlayer(() => ({ x: this.player.x, y: this.player.y }));
    this.beatBoard = new BeatBoard(this);

    for (const t of burnToasts) this.hud.flash(t);

    if (GameState.hasBenefit("dungeonHint")) {
      this.hintArrow = this.add
        .triangle(0, 0, 0, 12, 20, 0, 0, -12, 0x5ad4a0, 0.85)
        .setScrollFactor(0)
        .setDepth(950);
      this.hintArrow.setPosition(this.scale.width - 40, 118);
      this.playWatchtowerScoutPing();
    }

    if (light.darkToast) {
      this.hud.flash(light.darkToast);
    } else if (this.milestone) {
      const first = GameState.canClaimMilestone(this.floor);
      this.hud.flash(
        first
          ? `Boss: ${this.milestone.boss.name}`
          : `${this.milestone.boss.name} again`,
      );
    } else if (bonusPct > 0) {
      this.hud.flash(`+${bonusPct}% loot on this floor`);
    } else if (this.caveLit) {
      this.hud.flash("Your torch lights the way");
    }
    if (this.caveLit) {
      this.time.delayedCall(300, () => GameAudio.play("torchLight"));
    }

    this.revealAroundPlayer(true);

    // B4: canyon bed + enter sting; boss sting if this floor has one
    GameAudio.playDungeonAmbience();
    GameAudio.playMusic("cave");
    GameAudio.caveEnterSting();
    if (this.bossAlive) {
      this.time.delayedCall(420, () => GameAudio.bossAppearSting());
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      GameAudio.stopAmbience();
    });
  }

  /**
   * Spawn near the start room but NEVER on/next-to the OUT gate.
   * Leave trigger is 42px (~1.16 tiles); Manhattan dist 1 can still fire on entry.
   * Hard rule: only accept floor tiles with Manhattan dist >= 2 from OUT.
   */
  private findSpawnNearStart(map: DungeonMap): { x: number; y: number } {
    const sx = map.start.x;
    const sy = map.start.y;
    const minDist = 2;
    const candidates: { x: number; y: number; dist: number }[] = [];

    // Widen outward until we have a safe tile (full map is fine — maps are small)
    for (let radius = 4; radius <= Math.max(map.width, map.height); radius++) {
      candidates.length = 0;
      for (
        let y = Math.max(0, sy - radius);
        y <= Math.min(map.height - 1, sy + radius);
        y++
      ) {
        for (
          let x = Math.max(0, sx - radius);
          x <= Math.min(map.width - 1, sx + radius);
          x++
        ) {
          if (map.tiles[y]![x] !== 1) continue;
          const dist = Math.abs(x - sx) + Math.abs(y - sy);
          if (dist < minDist) continue; // never OUT tile or adjacent
          candidates.push({ x, y, dist });
        }
      }
      if (candidates.length > 0) break;
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const pick = candidates[0];
    if (pick) return { x: pick.x, y: pick.y };

    // Last resort: any floor tile with dist >= 2 (never fall back onto OUT)
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (map.tiles[y]![x] !== 1) continue;
        if (Math.abs(x - sx) + Math.abs(y - sy) >= minDist) {
          return { x, y };
        }
      }
    }

    // Pathological empty map — still refuse OUT; nudge +2,+0 if in bounds floor
    const nx = Math.min(map.width - 1, sx + 2);
    const ny = sy;
    if (map.tiles[ny]?.[nx] === 1 && Math.abs(nx - sx) + Math.abs(ny - sy) >= minDist) {
      return { x: nx, y: ny };
    }
    // Absolute last: stay off OUT even if we must pick a wall-adjacent guess
    return { x: Math.min(map.width - 1, sx + 2), y: Math.min(map.height - 1, sy) };
  }

  private buildFogLayer(map: DungeonMap): void {
    this.fogCells = [];
    for (let y = 0; y < map.height; y++) {
      const row: Phaser.GameObjects.Rectangle[] = [];
      for (let x = 0; x < map.width; x++) {
        const fog = this.add
          .rectangle(
            x * TILE + TILE / 2,
            y * TILE + TILE / 2,
            TILE + 1,
            TILE + 1,
            0x050403,
            1,
          )
          .setDepth(FOG_DEPTH);
        row.push(fog);
      }
      this.fogCells.push(row);
    }
  }

  private buildMinimap(): void {
    const pad = 10;
    const w = 112;
    const h = 84;
    const x = this.scale.width - w - pad;
    const y = pad + 106;

    this.minimapFrame = this.add
      .rectangle(x + w / 2, y + h / 2, w + 6, h + 20, 0x1a1410, 0.88)
      .setStrokeStyle(1, 0xc4a574, 0.7)
      .setScrollFactor(0)
      .setDepth(UI_DEPTH);

    // No "Map" title chip — minimap graphic only
    this.minimapTitle = undefined;

    this.minimapGfx = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(UI_DEPTH + 1);
    this.minimapGfx.setData("ox", x);
    this.minimapGfx.setData("oy", y);
    this.minimapGfx.setData("w", w);
    this.minimapGfx.setData("h", h);

    // Fold-away tab above the map; stays visible when the map is hidden
    this.minimapChip = this.add
      .text(x + w / 2, y - 18, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#f0d9b5",
        backgroundColor: "#1a1410",
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(UI_DEPTH + 3)
      .setAlpha(0.92)
      .setInteractive({ useHandCursor: true });
    this.minimapChip.on("pointerdown", () => {
      minimapCollapsed = !minimapCollapsed;
      this.applyMinimapCollapsed();
    });
    this.applyMinimapCollapsed();
  }

  private applyMinimapCollapsed(): void {
    this.minimapFrame?.setVisible(!minimapCollapsed);
    this.minimapGfx?.setVisible(!minimapCollapsed);
    this.minimapChip?.setText(minimapCollapsed ? "MAP  +" : "MAP  –");
    if (!minimapCollapsed) this.redrawMinimap();
  }

  /**
   * WES-39 — Watchtower scout ping (dungeon only).
   * Brief accent 2px ring × 2 pulses on the EXIT minimap cell; no Board chrome.
   * Arm times with `game.loop.time` so create()'s stale scene Clock can't expire them.
   */
  private playWatchtowerScoutPing(): void {
    const g = this.minimapGfx;
    if (!g) return;

    const ox = g.getData("ox") as number;
    const oy = g.getData("oy") as number;
    const w = g.getData("w") as number;
    const h = g.getData("h") as number;
    const cellW = w / this.mapW;
    const cellH = h / this.mapH;
    const ex = Math.floor(this.exit.x / TILE);
    const ey = Math.floor(this.exit.y / TILE);
    const cx = ox + ex * cellW + cellW / 2;
    const cy = oy + ey * cellH + cellH / 2;
    // Keep a readable phone-size ring even when minimap cells are tiny
    const baseR = Math.max(7, Math.max(cellW, cellH) * 1.15);

    const now = this.game.loop.time;
    const tier2 = GameState.buildingTier("watchtower") >= 2;
    this.scoutPingUntil = now + (tier2 ? SCOUT_PING_MS_T2 : SCOUT_PING_MS);
    // T1: 2 pulses · T2: 3 pulses (stronger glass, not instant map unlock)
    this.scoutPulsesLeft = tier2 ? 3 : 2;
    this.scoutNextPulseAt = now; // first pulse on next tickScoutPing
    this.redrawMinimap();

    this.scoutPingRing?.destroy();
    if (minimapCollapsed) {
      minimapCollapsed = false;
      this.applyMinimapCollapsed();
    }
    this.scoutPingRing = this.add
      .circle(cx, cy, baseR, Theme.accent, 0)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(UI_DEPTH + 2)
      .setScale(1)
      .setAlpha(0);

    // Fire pulse #1 now (loop.time already valid); #2 + cleanup via update().
    this.tickScoutPing();
  }

  /** Drive scout pulses + cleanup from the same clock as the EXIT reveal window. */
  private tickScoutPing(): void {
    const now = this.game.loop.time;
    const ring = this.scoutPingRing;

    if (this.scoutPulsesLeft > 0 && ring?.active && now >= this.scoutNextPulseAt) {
      this.scoutPulsesLeft -= 1;
      this.scoutNextPulseAt = now + SCOUT_PULSE_GAP_MS;
      this.tweens.killTweensOf(ring);
      ring.setScale(1).setAlpha(1);
      this.tweens.add({
        targets: ring,
        scale: 2.2,
        alpha: 0,
        duration: SCOUT_PULSE_MS,
        ease: "Sine.easeOut",
      });
    }

    if (this.scoutPingUntil > 0 && now >= this.scoutPingUntil) {
      this.scoutPingUntil = 0;
      this.scoutNextPulseAt = 0;
      this.scoutPulsesLeft = 0;
      if (ring?.active) {
        this.tweens.killTweensOf(ring);
        ring.destroy();
      }
      this.scoutPingRing = undefined;
    }
  }

  private spawnBoss(tx: number, ty: number, milestone: MilestoneDef): void {
    const b = milestone.boss;
    const enemy = this.enemies.create(
      tx * TILE + TILE / 2,
      ty * TILE + TILE / 2,
      b.texture,
    ) as Phaser.Physics.Arcade.Sprite;
    enemy.setDisplaySize(b.size, b.size);
    attachStepAnim(this, enemy, b.texture, false);
    enemy.setData("hp", b.hp + this.floor * 4);
    enemy.setData("dmg", b.dmg);
    enemy.setData("kind", "boss");
    enemy.setData("isBoss", true);
    enemy.setData("bossSpeed", b.speed);
    enemy.setData("bossName", b.name);
    enemy.setCollideWorldBounds(true);
    this.bossAlive = true;
    // No floating boss nameplate — HUD / toast names them
  }

  /** Floor number in the middle of the screen at the start of a level. */
  private showFloorBanner(): void {
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2 - 60;
    const label = this.add
      .text(cx, cy, `Floor ${this.floor}`, {
        fontFamily: "monospace",
        fontSize: "26px",
        color: "#ffe9a8",
        fontStyle: "bold",
        stroke: "#2a1a0a",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(UI_DEPTH + 5);
    this.tweens.add({
      targets: label,
      alpha: 0,
      delay: 1400,
      duration: 700,
      onComplete: () => label.destroy(),
    });
  }

  /** Red pulsing frame at the screen edges while HP is low. Hidden otherwise. */
  private makeLowHpVeil(): Phaser.GameObjects.Rectangle {
    const veil = this.add
      .rectangle(
        this.scale.width / 2,
        this.scale.height / 2,
        this.scale.width,
        this.scale.height,
      )
      .setStrokeStyle(34, 0xb0202a, 0.85)
      .setFillStyle(0x000000, 0)
      .setScrollFactor(0)
      .setDepth(UI_DEPTH - 1)
      .setVisible(false);
    this.tweens.add({
      targets: veil,
      alpha: 0.25,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    return veil;
  }

  /** Low HP = under 30% of max. */
  private updateLowHpVeil(): void {
    if (!this.lowHpVeil) return;
    const low =
      GameState.data.hp > 0 &&
      GameState.data.hp < GameState.data.maxHp * 0.3;
    this.lowHpVeil.setVisible(low);
  }

  update(_t: number, dt: number): void {
    this.updateLowHpVeil();
    if (!this.player?.active || this.leaving) return;

    // While a modal is up: A confirms OUT leave; otherwise ignore A (no combat)
    if (this.choosing) {
      this.prompt.hide();
      this.controls.getMoveVector();
      if (this.controls.consumeAction() && this.choiceRoot?.getData("kind") === "leaveConfirm") {
        this.leaveDungeonToTown();
      }
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.enemies.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (e.active && Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) < 190) {
        GameAudio.noteCombat(true);
      }
      return true;
    });
    const mv = this.controls.getMoveVector();
    if (mv.x !== 0 || mv.y !== 0) this.facing.set(mv.x, mv.y);
    this.updateRevolver(dt);
    this.player.move(mv, 155);
    this.hud.refresh();
    this.chasePlayer(dt);
    this.updateHintArrow();
    this.revealAroundPlayer(false);
    this.tickScoutPing();
    this.redrawMinimap();
    this.updateEntityFogVisibility();

    // Floor map pickup (walk onto it)
    if (this.mapPickup?.active) {
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.mapPickup.x,
        this.mapPickup.y,
      );
      if (d < 36) this.collectFloorMap();
    }

    // Blueprint scrap — walk-on also claims (A path below for floating prompt)
    if (this.blueprintPickup?.active) {
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.blueprintPickup.x,
        this.blueprintPickup.y,
      );
      if (d < 36) this.collectBlueprintScrap();
    }

    const nearEntry =
      Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.entryGate.x,
        this.entryGate.y,
      ) < GATE_REACH;

    const nearExit =
      Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.exit.x,
        this.exit.y,
      ) < GATE_REACH;

    const canShowPrompt = this.time.now >= this.hintHoldUntil;
    const pressedA = this.controls.consumeAction();
    const foeInRange = this.nearestEnemyInReach(ATTACK_REACH);
    const chestInRange = this.nearestChestInReach(CHEST_REACH);

    // Hard rule: at OUT, A is leave-only — never attack / open chests
    if (nearEntry) {
      if (canShowPrompt) this.prompt.showAt(this.entryGate.x, this.entryGate.y, -34, "enter");
      else this.prompt.hide();
      this.bossBlockToasted = false;
      if (pressedA) this.showLeaveDungeonConfirm();
      return;
    }

    // Deeper EXIT: fight first if a foe is in melee, else clear / claim
    if (nearExit && !this.bossAlive && !foeInRange) {
      if (canShowPrompt) this.prompt.showAt(this.exit.x, this.exit.y, -34, "enter");
      else this.prompt.hide();
      this.bossBlockToasted = false;
      if (pressedA) this.clearFloor();
      return;
    }

    if (nearExit && this.bossAlive) {
      if (!this.bossBlockToasted) {
        this.bossBlockToasted = true;
        this.hud.flash(
          `Defeat ${this.milestone?.boss.name ?? "the boss"} to open the EXIT`,
        );
      }
    } else {
      this.bossBlockToasted = false;
    }

    const scrapInRange = this.blueprintScrapInReach(CHEST_REACH);
    const lanternTarget = !foeInRange ? this.nearestWallLanternTarget() : null;

    // A foe in melee beats everything; otherwise scrap / lantern / chest are
    // listed in the old priority order and the one you face wins.
    const swing = () => {
      if (this.attackCooldown <= 0) this.swingAttack();
    };
    const cands: InteractCand[] = [];
    if (foeInRange) {
      cands.push({
        x: foeInRange.x,
        y: foeInRange.y,
        lift: -32,
        kind: "attack",
        act: swing,
      });
    } else {
      if (scrapInRange)
        cands.push({
          x: scrapInRange.x,
          y: scrapInRange.y,
          lift: -30,
          act: () => this.collectBlueprintScrap(),
        });
      if (lanternTarget)
        cands.push({
          x: lanternTarget.wx,
          y: lanternTarget.wy,
          lift: -30,
          act: () => this.handleWallLanternA(lanternTarget),
        });
      const oreInRange = this.nearestOreInReach(CHEST_REACH);
      if (oreInRange)
        cands.push({
          x: oreInRange.x,
          y: oreInRange.y,
          lift: -30,
          kind: GameState.hasPickaxe() ? "mine" : "interact",
          act: () => this.mineOre(oreInRange),
        });
      if (chestInRange)
        cands.push({
          x: chestInRange.x,
          y: chestInRange.y,
          lift: -30,
          act: () => this.openChest(chestInRange),
        });
    }

    if (cands.length === 0) {
      this.prompt.hide();
      if (pressedA) swing();
      return;
    }
    runInteraction(this.controls, this.prompt, this.player, cands, pressedA);
    if (!canShowPrompt) this.prompt.hide();
  }

  private nearestEnemyInReach(
    reach: number,
  ): Phaser.Physics.Arcade.Sprite | null {
    let best: Phaser.Physics.Arcade.Sprite | null = null;
    let bestD = reach;
    this.enemies.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active || !s.visible) return true;
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        s.x,
        s.y,
      );
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
      return true;
    });
    return best;
  }

  private nearestChestInReach(
    reach: number,
  ): Phaser.Physics.Arcade.Sprite | null {
    let best: Phaser.Physics.Arcade.Sprite | null = null;
    let bestD = reach;
    this.chests.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if ((s.getData("opened") && !s.getData("stored")) || !s.visible) return true;
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        s.x,
        s.y,
      );
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
      return true;
    });
    return best;
  }

  /** Player follow light: torch pool or tiny glint. Wall lanterns stack separately. */
  private cavePlayerVisionTiles(): number {
    return this.caveLit ? CAVE_TORCH_VISION_TILES : CAVE_UNLIT_VISION_TILES;
  }

  private litWallLanterns(): WallLanternMount[] {
    return GameState.wallLanternsOnFloor(this.floor).filter(
      (m) => m.fuelFloors > 0,
    );
  }

  private spawnWallLanterns(): void {
    for (const spr of this.wallLanternSprites) spr.destroy();
    this.wallLanternSprites = [];
    for (const m of GameState.wallLanternsOnFloor(this.floor)) {
      const lit = m.fuelFloors > 0;
      const key = lit ? "cave-wall-lantern" : "cave-wall-lantern-out";
      const spr = this.add
        .image(m.gx * TILE + TILE / 2, m.gy * TILE + TILE / 2, key)
        .setDepth(12)
        .setDisplaySize(22, 26);
      spr.setData("gx", m.gx);
      spr.setData("gy", m.gy);
      spr.setData("lit", lit);
      // Dim flame cue on last fuel floor
      if (lit && m.fuelFloors === 1) spr.setTint(0xc08060);
      this.wallLanternSprites.push(spr);
    }
  }

  private refreshWallLanternSprites(): void {
    this.spawnWallLanterns();
    this.revealAroundPlayer(true);
    this.updateEntityFogVisibility();
  }

  /**
   * A target: refill burned-out mount, or hang a kit on a wall-adjacent floor cell.
   */
  private nearestWallLanternTarget(): {
    kind: "refill" | "place";
    gx: number;
    gy: number;
    wx: number;
    wy: number;
  } | null {
    const px = this.player.x;
    const py = this.player.y;
    const reach = 44;

    // Prefer refill on nearby burned-out bracket
    let bestRefill: { gx: number; gy: number; d: number } | null = null;
    for (const m of GameState.wallLanternsOnFloor(this.floor)) {
      if (m.fuelFloors > 0) continue;
      const wx = m.gx * TILE + TILE / 2;
      const wy = m.gy * TILE + TILE / 2;
      const d = Phaser.Math.Distance.Between(px, py, wx, wy);
      if (d <= reach && (!bestRefill || d < bestRefill.d)) {
        bestRefill = { gx: m.gx, gy: m.gy, d };
      }
    }
    if (bestRefill) {
      return {
        kind: "refill",
        gx: bestRefill.gx,
        gy: bestRefill.gy,
        wx: bestRefill.gx * TILE + TILE / 2,
        wy: bestRefill.gy * TILE + TILE / 2,
      };
    }

    if (GameState.wallLanternKitCount() < 1) return null;

    // Place on nearest wall-adjacent floor cell near the player
    const pgx = Math.floor(px / TILE);
    const pgy = Math.floor(py / TILE);
    let bestPlace: { gx: number; gy: number; d: number } | null = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const gx = pgx + dx;
        const gy = pgy + dy;
        if (!this.isWallAdjacentFloor(gx, gy)) continue;
        if (
          GameState.wallLanternsOnFloor(this.floor).some(
            (m) => m.gx === gx && m.gy === gy,
          )
        ) {
          continue;
        }
        const wx = gx * TILE + TILE / 2;
        const wy = gy * TILE + TILE / 2;
        const d = Phaser.Math.Distance.Between(px, py, wx, wy);
        if (d <= reach && (!bestPlace || d < bestPlace.d)) {
          bestPlace = { gx, gy, d };
        }
      }
    }
    if (!bestPlace) return null;
    return {
      kind: "place",
      gx: bestPlace.gx,
      gy: bestPlace.gy,
      wx: bestPlace.gx * TILE + TILE / 2,
      wy: bestPlace.gy * TILE + TILE / 2,
    };
  }

  private isWallAdjacentFloor(gx: number, gy: number): boolean {
    if (gx < 0 || gy < 0 || gx >= this.mapW || gy >= this.mapH) return false;
    if (this.mapTiles[gy]![gx] !== 1) return false;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = gx + dx!;
      const ny = gy + dy!;
      if (nx < 0 || ny < 0 || nx >= this.mapW || ny >= this.mapH) continue;
      if (this.mapTiles[ny]![nx] === 0) return true;
    }
    return false;
  }

  private handleWallLanternA(target: {
    kind: "refill" | "place";
    gx: number;
    gy: number;
  }): void {
    if (target.kind === "refill") {
      const result = GameState.refillWallLantern(
        this.floor,
        target.gx,
        target.gy,
      );
      this.hud.flash(result.ok ? result.toast : result.message);
      if (result.ok) {
        this.refreshWallLanternSprites();
        this.hud.refresh();
      }
      return;
    }
    const result = GameState.placeWallLantern(this.floor, target.gx, target.gy);
    this.hud.flash(result.ok ? result.toast : result.message);
    if (result.ok) {
      this.refreshWallLanternSprites();
      this.hud.refresh();
    }
  }

  private revealAroundPlayer(_force: boolean): void {
    const playerR = this.cavePlayerVisionTiles();
    const softPad = this.caveLit ? 0.85 : 0.25;
    const px = this.player.x / TILE;
    const py = this.player.y / TILE;
    const lanterns = this.litWallLanterns();
    const lanternR = WALL_LANTERN_VISION_TILES;
    const lanternSoft = 0.85;

    // True fog: clear if inside player torch/glint OR any lit wall lantern pool
    for (let y = 0; y < this.mapH; y++) {
      for (let x = 0; x < this.mapW; x++) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        let bestAlpha = 1;
        let explored = false;

        const pdx = cx - px;
        const pdy = cy - py;
        const pDist = Math.sqrt(pdx * pdx + pdy * pdy);
        if (pDist <= playerR) {
          bestAlpha = 0;
          explored = true;
        } else if (pDist <= playerR + softPad) {
          const t = (pDist - playerR) / softPad;
          bestAlpha = Math.min(bestAlpha, Phaser.Math.Clamp(t, 0, 1));
          if (t < 0.55) explored = true;
        }

        for (const m of lanterns) {
          const ldx = cx - (m.gx + 0.5);
          const ldy = cy - (m.gy + 0.5);
          const lDist = Math.sqrt(ldx * ldx + ldy * ldy);
          if (lDist <= lanternR) {
            bestAlpha = 0;
            explored = true;
          } else if (lDist <= lanternR + lanternSoft) {
            const t = (lDist - lanternR) / lanternSoft;
            bestAlpha = Math.min(bestAlpha, Phaser.Math.Clamp(t, 0, 1));
            if (t < 0.55) explored = true;
          }
        }

        this.fogCells[y]![x]!.setAlpha(bestAlpha);
        if (explored) this.explored[y]![x] = true;
      }
    }
  }

  private updateEntityFogVisibility(): void {
    const playerRPx = this.cavePlayerVisionTiles() * TILE;
    const lanternRPx = WALL_LANTERN_VISION_TILES * TILE;
    const lanterns = this.litWallLanterns();
    const inVision = (x: number, y: number) => {
      if (
        Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) <=
        playerRPx + 8
      ) {
        return true;
      }
      for (const m of lanterns) {
        const wx = m.gx * TILE + TILE / 2;
        const wy = m.gy * TILE + TILE / 2;
        if (Phaser.Math.Distance.Between(wx, wy, x, y) <= lanternRPx + 8) {
          return true;
        }
      }
      return false;
    };

    this.exit.setVisible(inVision(this.exit.x, this.exit.y));
    this.entryGate.setVisible(inVision(this.entryGate.x, this.entryGate.y));

    this.chests.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active) return true;
      s.setVisible(inVision(s.x, s.y));
      return true;
    });

    this.oreDeposits.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active) return true;
      s.setVisible(inVision(s.x, s.y));
      return true;
    });

    this.enemies.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active) return true;
      s.setVisible(inVision(s.x, s.y));
      return true;
    });

    if (this.mapPickup?.active) {
      this.mapPickup.setVisible(inVision(this.mapPickup.x, this.mapPickup.y));
    }
    if (this.blueprintPickup?.active) {
      this.blueprintPickup.setVisible(
        inVision(this.blueprintPickup.x, this.blueprintPickup.y),
      );
    }
  }

  private redrawMinimap(): void {
    const g = this.minimapGfx;
    if (!g) return;
    const ox = g.getData("ox") as number;
    const oy = g.getData("oy") as number;
    const w = g.getData("w") as number;
    const h = g.getData("h") as number;
    const cellW = w / this.mapW;
    const cellH = h / this.mapH;

    g.clear();
    g.fillStyle(0x0a0806, 1);
    g.fillRect(ox, oy, w, h);

    for (let y = 0; y < this.mapH; y++) {
      for (let x = 0; x < this.mapW; x++) {
        if (this.mapTiles[y]![x] !== 1) continue;
        if (!this.minimapFull && !this.explored[y]![x]) continue;
        g.fillStyle(this.minimapFull ? 0x6b5344 : 0x5a4632, 1);
        g.fillRect(ox + x * cellW, oy + y * cellH, cellW + 0.5, cellH + 0.5);
      }
    }

    // Exit (deeper) + entry (OUT) markers if explored, map unlocked, or scout ping
    const ex = Math.floor(this.exit.x / TILE);
    const ey = Math.floor(this.exit.y / TILE);
    const scoutPing =
      this.scoutPingUntil > 0 && this.game.loop.time < this.scoutPingUntil;
    if (this.minimapFull || this.explored[ey]?.[ex] || scoutPing) {
      g.fillStyle(scoutPing ? Theme.accent : 0x5ad4a0, 1);
      g.fillRect(ox + ex * cellW, oy + ey * cellH, cellW + 0.5, cellH + 0.5);
    }
    const ix = Math.floor(this.entryGate.x / TILE);
    const iy = Math.floor(this.entryGate.y / TILE);
    if (this.minimapFull || this.explored[iy]?.[ix]) {
      g.fillStyle(0xc4a574, 1);
      g.fillRect(ox + ix * cellW, oy + iy * cellH, cellW + 0.5, cellH + 0.5);
    }

    // Player
    const px = Math.floor(this.player.x / TILE);
    const py = Math.floor(this.player.y / TILE);
    g.fillStyle(0xf0d9b5, 1);
    g.fillRect(ox + px * cellW, oy + py * cellH, cellW + 0.5, cellH + 0.5);

    if (this.minimapTitle) {
      this.minimapTitle.setText(this.minimapFull ? "Full map" : "Map");
    }
  }

  private collectFloorMap(): void {
    if (!this.mapPickup?.active || this.minimapFull) return;
    this.minimapFull = true;
    this.mapPickup.destroy();
    this.mapPickup = undefined;
    // Hold so update()'s idle hint doesn't eat the toast same frame
    this.flashHeld(
      "Floor map found! The minimap now shows the whole floor.",
    );
    this.redrawMinimap();
  }

  private blueprintScrapInReach(
    reach: number,
  ): Phaser.Physics.Arcade.Image | null {
    if (!this.blueprintPickup?.active) return null;
    const d = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.blueprintPickup.x,
      this.blueprintPickup.y,
    );
    return d <= reach ? this.blueprintPickup : null;
  }

  /**
   * D4g find beat — claim the pending milestone scrap from the world pickup.
   * World pickup: PLANS BeatBoard + toast. EXIT auto-claim: toast only so
   * Leave/Continue stays clickable (Board depth would bury the EXIT panel).
   * Returns the unlock toast when a new scrap was claimed.
   */
  private collectBlueprintScrap(opts?: { board?: boolean }): string | null {
    if (!this.blueprintPickup?.active) return null;
    const scrap = GameState.claimBlueprintFromFloor(this.floor);
    this.blueprintPickup.destroy();
    this.blueprintPickup = undefined;
    if (!scrap) return null;
    GameAudio.lootSfx();
    this.flashHeld(scrap.unlockToast, 4500);
    if (opts?.board !== false) {
      this.showBlueprintFindBoard(scrap.title, scrap.unlockToast);
    }
    return scrap.unlockToast;
  }

  /** Short find Board — world pickup only (not under Leave/Continue). */
  private showBlueprintFindBoard(title: string, line: string): void {
    this.beatBoard.show({
      title: "PLANS",
      lines: [title, line],
      holdMs: 3200,
      celebrate: true,
    });
  }

  /**
   * After milestone boss dies: drop a visible plan scrap if still unclaimed.
   * Icon only — floating A when in range; no permanent world label.
   */
  private spawnBlueprintScrapAt(x: number, y: number): void {
    if (this.blueprintPickup?.active) return;
    if (!GameState.pendingBlueprintForFloor(this.floor)) return;
    this.blueprintPickup = this.physics.add.staticImage(
      x,
      y,
      "blueprint-scrap",
    );
    this.blueprintPickup.setDisplaySize(26, 26).setDepth(12).refreshBody();
    // Soft pulse so the find reads as treasure under fog
    this.tweens.add({
      targets: this.blueprintPickup,
      scale: 1.12,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.time.delayedCall(400, () => {
      if (this.blueprintPickup?.active) {
        this.flashHeld("Blueprints on the ground. Tap them to take them.", 2800);
      }
    });
  }

  /** Flash a HUD toast and keep update() from overwriting it briefly. */
  private flashHeld(message: string, holdMs = 1800): void {
    this.hintHoldUntil = this.time.now + holdMs;
    this.hud.flash(message);
  }

  /**
   * B2: chase via tile BFS so coyotes route around walls instead of pinning
   * on a corner. Stuck timer picks a random open neighbor when progress dies.
   * Stuck samples accumulate over ~250ms vs expected speed*dt (not per-frame px).
   */
  private chasePlayer(dt: number): void {
    const playerTx = Math.floor(this.player.x / TILE);
    const playerTy = Math.floor(this.player.y / TILE);

    this.enemies.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active) return true;

      const dist = Phaser.Math.Distance.Between(
        e.x,
        e.y,
        this.player.x,
        this.player.y,
      );
      const isBoss = Boolean(e.getData("isBoss"));
      const aggro = isBoss ? AGGRO_BOSS : AGGRO_NORMAL;
      // Walls block sight: no chase through rock, even inside aggro range.
      const sees =
        dist < aggro &&
        hasLineOfSight(this.mapTiles, TILE, e.x, e.y, this.player.x, this.player.y);
      if (!sees) {
        e.setVelocity(0, 0);
        e.setData("stuckMs", 0);
        e.setData("stuckSampleMs", 0);
        e.setData("stuckSampleX", e.x);
        e.setData("stuckSampleY", e.y);
        return true;
      }

      const speed = isBoss
        ? (e.getData("bossSpeed") as number)
        : 52 + this.floor * 3;

      // Close enough: drive straight into the player for contact damage
      if (dist < TILE * 0.85) {
        this.physics.moveToObject(e, this.player, speed);
        e.setData("stuckMs", 0);
        e.setData("stuckSampleMs", 0);
        e.setData("stuckSampleX", e.x);
        e.setData("stuckSampleY", e.y);
        return true;
      }

      const ex = Math.floor(e.x / TILE);
      const ey = Math.floor(e.y / TILE);
      const step = nextStepToward(
        this.mapTiles,
        { x: ex, y: ey },
        { x: playerTx, y: playerTy },
      );

      let targetX = this.player.x;
      let targetY = this.player.y;
      if (step) {
        targetX = step.x * TILE + TILE / 2;
        targetY = step.y * TILE + TILE / 2;
      }

      const STUCK_WINDOW_MS = 250;
      const sampleX = (e.getData("stuckSampleX") as number) ?? e.x;
      const sampleY = (e.getData("stuckSampleY") as number) ?? e.y;
      let sampleMs = (e.getData("stuckSampleMs") as number) ?? 0;
      sampleMs += dt;

      let stuckMs = (e.getData("stuckMs") as number) ?? 0;
      if (sampleMs >= STUCK_WINDOW_MS) {
        const moved = Phaser.Math.Distance.Between(e.x, e.y, sampleX, sampleY);
        const expected = speed * (sampleMs / 1000);
        if (moved < expected * 0.35) stuckMs += sampleMs;
        else stuckMs = 0;
        e.setData("stuckSampleX", e.x);
        e.setData("stuckSampleY", e.y);
        e.setData("stuckSampleMs", 0);
      } else {
        e.setData("stuckSampleMs", sampleMs);
      }
      e.setData("stuckMs", stuckMs);

      if (stuckMs > 450) {
        const opens = openNeighbors(this.mapTiles, ex, ey);
        if (opens.length > 0) {
          opens.sort(
            (a, b) =>
              Math.abs(a.x - playerTx) +
              Math.abs(a.y - playerTy) -
              (Math.abs(b.x - playerTx) + Math.abs(b.y - playerTy)),
          );
          const pick =
            opens[stuckMs > 900 ? Math.floor(Math.random() * opens.length)! : 0]!;
          targetX = pick.x * TILE + TILE / 2;
          targetY = pick.y * TILE + TILE / 2;
        }
        if (stuckMs > 1200) e.setData("stuckMs", 0);
      }

      this.physics.moveTo(e, targetX, targetY, speed);
      return true;
    });
  }

  private updateHintArrow(): void {
    if (!this.hintArrow) return;
    const angle = Phaser.Math.Angle.Between(
      this.player.x,
      this.player.y,
      this.exit.x,
      this.exit.y,
    );
    this.hintArrow.setRotation(angle);
  }

  /** D8b: tick reload / cooldown and fire on the fire button (or F). */
  private updateRevolver(dt: number): void {
    const gun = GameState.revolver();
    this.gunCooldown = Math.max(0, this.gunCooldown - dt);
    if (this.gunReload > 0) {
      this.gunReload -= dt;
      if (this.gunReload <= 0) {
        this.gunReload = 0;
        this.gunAmmo = gun.cylinder;
      }
    }
    const pressed = this.controls.consumeFire();
    if (pressed && this.gunReload <= 0 && this.gunCooldown <= 0 && this.gunAmmo > 0) {
      this.fireRevolver(gun.damage);
    } else if (pressed && this.gunReload > 0) {
      GameAudio.play("revolverDry");
    }
    this.updateGunReticle();
    this.controls.setFireAmmo(
      this.gunAmmo,
      gun.cylinder,
      this.gunReload > 0 ? 1 - this.gunReload / REVOLVER_RELOAD_MS : -1,
    );
  }

  /** Enemy the auto-aim would shoot right now: in range and not behind a wall. */
  private revolverTarget(): Phaser.Physics.Arcade.Sprite | null {
    const targets: Phaser.Physics.Arcade.Sprite[] = [];
    this.enemies.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (e.active && e.visible) targets.push(e);
      return true;
    });
    const idx = pickRevolverTarget(
      this.player.x,
      this.player.y,
      this.facing.x,
      this.facing.y,
      targets,
      REVOLVER_RANGE,
      (t) =>
        hasLineOfSight(this.mapTiles, TILE, this.player.x, this.player.y, t.x, t.y),
    );
    return idx < 0 ? null : targets[idx]!;
  }

  /** Small reticle on whoever the gun would hit; hidden when nothing is shootable. */
  private updateGunReticle(): void {
    const t = this.gunReload > 0 || this.gunAmmo <= 0 ? null : this.revolverTarget();
    if (!t) {
      this.gunReticle?.setVisible(false);
      return;
    }
    if (!this.gunReticle) {
      this.gunReticle = this.add
        .circle(0, 0, 15)
        .setStrokeStyle(2, 0xe05a3a, 0.9)
        .setFillStyle(0xe05a3a, 0.12)
        .setDepth(12);
    }
    this.gunReticle.setVisible(true).setPosition(t.x, t.y);
    this.gunReticle.setScale(1 + 0.12 * Math.sin(this.time.now / 120));
  }

  private fireRevolver(damage: number): void {
    const e = this.revolverTarget();
    if (!e) return; // nothing shootable: no shot wasted
    this.gunAmmo -= 1;
    this.gunCooldown = REVOLVER_FIRE_COOLDOWN_MS;
    if (this.gunAmmo <= 0) {
      this.gunReload = REVOLVER_RELOAD_MS;
      this.time.delayedCall(250, () => GameAudio.play("revolverReload"));
    }
    GameAudio.play("revolverShot");

    const tracer = this.add
      .line(0, 0, this.player.x, this.player.y, e.x, e.y, 0xf0d9b5, 0.8)
      .setOrigin(0, 0)
      .setLineWidth(2)
      .setDepth(11);
    this.tweens.add({
      targets: tracer,
      alpha: 0,
      duration: 120,
      onComplete: () => tracer.destroy(),
    });

    const hp = (e.getData("hp") as number) - damage;
    e.setData("hp", hp);
    e.setTintFill(0xffffff);
    GameAudio.hitSfx();
    this.time.delayedCall(80, () => {
      if (e.active) e.clearTint();
    });
    // Game feel: a short camera shake on every shot, harder on a kill,
    // plus a tiny hit-stop so the impact reads.
    const killing = hp <= 0;
    this.cameras.main.shake(killing ? 160 : 90, killing ? 0.008 : 0.004);
    this.physics.world.pause();
    this.time.delayedCall(killing ? 70 : 40, () => this.physics.world.resume());
    if (killing) this.killEnemy(e);
  }

  private swingAttack(): void {
    this.attackCooldown = 280;
    GameAudio.swingSfx();
    const dmg = GameState.playerDamage();
    const swipe = this.add
      .circle(this.player.x, this.player.y, 18, 0xf0d9b5, 0.35)
      .setDepth(11);
    this.tweens.add({
      targets: swipe,
      scale: 2.2,
      alpha: 0,
      duration: 180,
      onComplete: () => swipe.destroy(),
    });

    this.enemies.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active || !e.visible) return true;
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        e.x,
        e.y,
      );
      if (d <= ATTACK_REACH) {
        const hp = (e.getData("hp") as number) - dmg;
        e.setData("hp", hp);
        e.setTintFill(0xffffff);
        GameAudio.hitSfx();
        this.time.delayedCall(80, () => {
          if (e.active) e.clearTint();
        });
        if (hp <= 0) this.killEnemy(e);
      }
      return true;
    });
  }

  private killEnemy(e: Phaser.Physics.Arcade.Sprite): void {
    const kind = e.getData("kind") as string;
    if (kind === "boss") {
      this.bossAlive = false;
      GameAudio.lootSfx();
      const name = (e.getData("bossName") as string) || "Boss";
      const loot: Partial<Record<MaterialId, number>> = {
        relics: 1,
        ore: 1,
        scrap: 1,
      };
      const gained = GameState.gainDungeonLoot(loot);
      const parts = (Object.keys(gained) as MaterialId[])
        .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
        .join(" ");
      const heal = 20;
      GameState.data.hp = Math.min(
        GameState.data.maxHp,
        GameState.data.hp + heal,
      );
      GameState.save();
      this.hud.refresh();
      this.flashHeld(
        `${name} defeated! ${parts || ""} +${heal} HP. The EXIT is open.`.trim(),
      );
      const dropX = e.x;
      const dropY = e.y;
      e.destroy();
      // D4g: visible Geostone find — scrap on the boss tile (first claim only)
      this.spawnBlueprintScrapAt(dropX, dropY);
      return;
    }

    // Ore is the bottleneck: bandits give 2, coyotes sometimes give 1.
    const loot =
      kind === "bandit"
        ? ({
            ore: 2,
            scrap: 1,
            relics: Math.random() < 0.15 ? 1 : 0,
          } as Partial<Record<MaterialId, number>>)
        : ({
            hide: 1,
            herbs: Math.random() < 0.4 ? 1 : 0,
            ore: Math.random() < 0.4 ? 1 : 0,
          } as Partial<Record<MaterialId, number>>);
    const gained = GameState.gainDungeonLoot(loot);
    if (Object.keys(gained).length > 0) GameAudio.lootSfx();
    const parts = (Object.keys(gained) as MaterialId[])
      .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
      .join(" ");
    if (parts) this.flashHeld(parts);
    e.destroy();
  }

  private nearestOreInReach(reach: number): Phaser.Physics.Arcade.Sprite | null {
    let best: Phaser.Physics.Arcade.Sprite | null = null;
    let bestD = reach;
    this.oreDeposits.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active || !s.visible) return true;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
      return true;
    });
    return best;
  }

  /** Tap a deposit: mine it with a pickaxe, or learn that one is needed. */
  private mineOre(rock: Phaser.Physics.Arcade.Sprite): void {
    if (!GameState.hasPickaxe()) {
      this.flashHeld("Solid rock with a glint in it. A pickaxe would crack it. Craft one from your pack.");
      return;
    }
    const hits = (rock.getData("hits") as number) + 1;
    rock.setData("hits", hits);
    GameAudio.hitSfx();
    rock.setTintFill(0xffffff);
    this.time.delayedCall(70, () => {
      if (rock.active) rock.clearTint();
    });
    if (hits < ORE_MINE_HITS) return;
    const gained = GameState.gainDungeonLoot({ ore: oreDepositYield(this.floor) }).ore ?? 0;
    if (gained <= 0) {
      rock.setData("hits", ORE_MINE_HITS - 1);
      this.flashHeld("Pack full. Nothing taken.");
      return;
    }
    GameAudio.lootSfx();
    rock.destroy();
    this.flashHeld(`+${gained} Ore`);
  }

  private openChest(chest: Phaser.Physics.Arcade.Sprite): void {
    type Haul = Partial<Record<MaterialId, number>>;
    const first = !chest.getData("opened");
    let loot: Haul;
    if (first) {
      chest.setData("opened", true);
      chest.setTint(0x555555);
      GameAudio.play("chestOpen");
      loot = {
        wood: 1,
        ore: 2 + Math.floor(Math.random() * 2),
        scrap: Math.random() < 0.5 ? 2 : 1,
      };
      if (Math.random() < 0.25 + this.floor * 0.05) loot.relics = 1;
      // D11: rare discovery scrap — claimed on the first open, never needs pack space
      const scrap = GameState.rollChestDiscoveryScrap(this.floor);
      if (scrap) {
        this.time.delayedCall(900, () => {
          GameAudio.lootSfx();
          this.flashHeld(scrap.toast, 4200);
        });
      }
    } else {
      loot = (chest.getData("stored") as Haul | undefined) ?? {};
    }

    const gained = GameState.gainDungeonLoot(loot);
    // What did not fit stays in the chest; open it again once there is room.
    const left: Haul = {};
    for (const k of Object.keys(loot) as MaterialId[]) {
      const rest = (loot[k] ?? 0) - (gained[k] ?? 0);
      if (rest > 0) left[k] = rest;
    }
    const hasLeft = Object.keys(left).length > 0;
    chest.setData("stored", hasLeft ? left : undefined);
    const parts = (Object.keys(gained) as MaterialId[])
      .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
      .join(" ");
    if (hasLeft) {
      this.flashHeld(
        `${parts ? `${parts} · ` : ""}Pack full. Make room and open the chest again for the rest.`,
        3600,
      );
    } else {
      this.flashHeld(parts || "Nothing to take.", 2400);
    }
  }

  private clearFloor(): void {
    // Stay in the dungeon run while choosing — only Leave sets leaving→Town
    this.choosing = true;
    this.player.setVelocity(0, 0);

    let clearLoot: Partial<Record<MaterialId, number>>;
    let banner: string;

    // D4g: claim leftover scrap on EXIT — toast only (Leave/Continue must stay on top)
    let blueprintToast: string | null = null;
    if (this.blueprintPickup?.active) {
      blueprintToast = this.collectBlueprintScrap({ board: false });
    } else if (
      this.milestone &&
      GameState.pendingBlueprintForFloor(this.floor)
    ) {
      // Safety net if boss skipped spawn somehow — still grant on first clear
      const scrap = GameState.claimBlueprintFromFloor(this.floor);
      if (scrap) {
        blueprintToast = scrap.unlockToast;
      }
    }

    if (this.milestone) {
      const result = GameState.milestoneClearLoot(this.floor);
      clearLoot = result.loot;
      banner = result.firstClear
        ? `Blueprint found! ${result.title}`
        : `Floor ${this.floor} cleared again`;
    } else {
      clearLoot = { ore: 1, scrap: 1 };
      banner = `Floor ${this.floor} cleared!`;
    }

    const gained = GameState.gainDungeonLoot(clearLoot);
    const parts = (Object.keys(gained) as MaterialId[])
      .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
      .join(" ");
    GameState.markFloorCleared(this.floor);
    const msg = `${banner}${parts ? ` ${parts}` : ""}`;
    // Hold so Leave/Continue panel toast is not eaten by floating-A rewrite
    this.flashHeld(msg, 4000);
    if (blueprintToast) {
      this.time.delayedCall(900, () => this.flashHeld(blueprintToast!, 4500));
    }
    this.showLeaveOrContinue();
  }

  /** Confirm bail via the START/OUT gate (replaces the old FLEE button). */
  private showLeaveDungeonConfirm(): void {
    if (this.choosing || this.leaving) return;
    this.choosing = true;
    this.player.setVelocity(0, 0);

    const w = Math.min(280, this.scale.width - 24);
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2 - 20;
    const root = this.add.container(0, 0).setDepth(UI_DEPTH + 20).setScrollFactor(0);
    root.setData("kind", "leaveConfirm");
    this.choiceRoot = root;

    root.add(
      this.add
        .rectangle(
          this.scale.width / 2,
          this.scale.height / 2,
          this.scale.width,
          this.scale.height,
          0x000000,
          0.5,
        )
        .setScrollFactor(0)
        .setInteractive(),
    );
    root.add(
      this.add
        .rectangle(cx, cy, w, 150, 0x1a1410, 0.96)
        .setStrokeStyle(1, 0xc4a574, 0.85)
        .setScrollFactor(0),
    );
    root.add(
      this.add
        .text(cx, cy - 48, "Leave the Cave?", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "18px",
          color: "#f0d9b5",
        })
        .setOrigin(0.5)
        .setScrollFactor(0),
    );
    root.add(
      this.add
        .text(cx, cy - 18, "Return to Dustwell with what you found.\nTap the marker again to confirm.", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#a89070",
          align: "center",
          wordWrap: { width: w - 24 },
        })
        .setOrigin(0.5)
        .setScrollFactor(0),
    );

    const yes = this.add
      .text(cx - 60, cy + 42, "YES", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#f0d9b5",
        backgroundColor: "#3d2a1a",
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    const no = this.add
      .text(cx + 60, cy + 42, "NO", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#1a1410",
        backgroundColor: "#c4a574",
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    root.add(yes);
    root.add(no);

    yes.on("pointerdown", () => this.leaveDungeonToTown());
    no.on("pointerdown", () => {
      root.destroy(true);
      this.choiceRoot = undefined;
      this.choosing = false;
    });
  }

  private leaveDungeonToTown(): void {
    this.leaving = true;
    this.choosing = false;
    GameState.resetContinueStreak();
    GameState.endCaveRun(this.floor, false);
    // Torch spent + whetstone expires when leaving the Cave run
    GameState.clearCraftBuffsOnLeaveCave();
    this.choiceRoot?.destroy(true);
    this.choiceRoot = undefined;
    this.prompt.destroy();
    this.controls.destroy();
    this.scene.start("Town");
  }

  /**
   * A3b: Leave → town (reset streak).
   * Continue → next floor inside this dungeon scene (same HP, bump streak).
   * Must not route through Town / Boot.
   */
  private showLeaveOrContinue(): void {
    const nextFloor = GameState.data.dungeon.currentFloor;
    const nextBonus = continueLootBonusPercent(
      GameState.data.dungeon.continueStreak + 1,
    );
    const pctLabel = Math.round(CONTINUE_LOOT_BONUS_PER_FLOOR * 100);

    const w = Math.min(300, this.scale.width - 24);
    const h = 168;
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2 - 20;

    const root = this.add.container(0, 0).setDepth(UI_DEPTH + 20).setScrollFactor(0);
    this.choiceRoot = root;

    const dim = this.add
      .rectangle(
        this.scale.width / 2,
        this.scale.height / 2,
        this.scale.width,
        this.scale.height,
        0x000000,
        0.55,
      )
      .setScrollFactor(0)
      .setInteractive();
    root.add(dim);

    const panel = this.add
      .rectangle(cx, cy, w, h, 0x1a1410, 0.96)
      .setStrokeStyle(1, 0xc4a574, 0.85)
      .setScrollFactor(0);
    root.add(panel);

    const title = this.add
      .text(cx, cy - 58, "Floor cleared", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "18px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    root.add(title);

    const sub = this.add
      .text(
        cx,
        cy - 32,
        `HP ${GameState.data.hp}/${GameState.data.maxHp} carries over if you continue`,
        {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#a89070",
          align: "center",
          wordWrap: { width: w - 24 },
        },
      )
      .setOrigin(0.5)
      .setScrollFactor(0);
    root.add(sub);

    const leaveBtn = this.add
      .text(cx - 70, cy + 28, "LEAVE", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#f0d9b5",
        backgroundColor: "#3d2a1a",
        padding: { x: 14, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    root.add(leaveBtn);

    const contBtn = this.add
      .text(cx + 70, cy + 18, "CONTINUE", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#1a1410",
        backgroundColor: "#d4a017",
        padding: { x: 12, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    root.add(contBtn);

    const contHint = this.add
      .text(
        cx + 70,
        cy + 48,
        `Floor ${nextFloor}: +${nextBonus}% loot\n(+${pctLabel}% for each floor deeper)`,
        {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: "#ffe6b0",
          align: "center",
        },
      )
      .setOrigin(0.5, 0)
      .setScrollFactor(0);
    root.add(contHint);

    leaveBtn.on("pointerdown", () => this.leaveDungeonToTown());

    // Back: close the window and keep exploring this floor (exit stays open)
    const backBtn = this.add
      .text(cx + w / 2 - 14, cy - h / 2 + 14, "Back", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#ffe6b0",
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    root.add(backBtn);
    backBtn.on("pointerdown", () => {
      this.choiceRoot?.destroy(true);
      this.choiceRoot = undefined;
      this.choosing = false;
    });

    contBtn.on("pointerdown", () => {
      // Stay in the active dungeon run — next floor, same HP, no Town hop
      GameState.bumpContinueStreak();
      this.choiceRoot?.destroy(true);
      this.choiceRoot = undefined;
      this.choosing = false;
      this.prompt.destroy();
      this.controls.destroy();
      this.scene.restart();
    });
  }
}
