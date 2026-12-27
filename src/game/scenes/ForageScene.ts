/**
 * Nearby forage zone — peaceful pickups (wood, herbs, hide, light scrap)
 * with A6 light risk/reward: day/night drop variance + coyote dens.
 * Larger map + slow regrowth (several day cycles). No world letter tags.
 *
 * Anders dens feedback: coyotes roam the flats from dens; smash a den with A
 * and that hole stops spawning (persisted in save).
 */

import { runInteraction, type InteractCand } from "../systems/interactPick";
import { attachStepAnim, makeForestSignpost } from "../art/jrpgArt";
import Phaser from "phaser";
import {
  FORAGE_DEN_SPOTS,
  RIDER_MAP_SPOT,
  FORAGE_MAP_H,
  FORAGE_MAP_W,
  FORAGE_NODE_DEFS,
  FORAGE_TILE,
  FORAGE_TREE_SPOTS,
  TREE_CHOP_HITS,
  TREE_WOOD_YIELD,
} from "../data/forageMap";
import { GameState } from "../GameState";
import {
  MATERIALS,
  materialIconKey,
  type MaterialId,
} from "../data/materials";
import { Player } from "../entities/Player";
import { followPlayerInWorld } from "../systems/cameraCover";
import { TouchControls } from "../systems/TouchControls";
import {
  FORAGE_REGROW_CYCLES,
  getTownCycleIndex,
  getTownPeriod,
  getTownPeriodLook,
  PERIOD_OVERLAY_DEPTH,
  TOWN_PERIOD_TRANSITION_MS,
  type TownPeriod,
  type TownPeriodLook,
} from "../systems/townTime";
import { ForageToast } from "../ui/ForageToast";
import { GameAudio } from "../audio/GameAudio";
import { Hud, HUD_SAFE_TOP } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { Theme } from "../ui/theme";
import {
  REVOLVER_FIRE_COOLDOWN_MS,
  REVOLVER_RANGE,
  REVOLVER_RELOAD_MS,
  pickRevolverTarget,
} from "../data/revolver";

const TILE = FORAGE_TILE;
const MAP_W = FORAGE_MAP_W;
const MAP_H = FORAGE_MAP_H;

/** Den proximity: warn toast. */
const DEN_WARN_R = 110;
/** Coyote aggro once awake / roaming nearby. */
const COYOTE_AGGRO = 160;
const COYOTE_CHASE_SPEED = 58;
const COYOTE_ROAM_SPEED = 34;
const COYOTE_DMG = 3;
const COYOTE_HP = 10;
/** How far a coyote wanders from its home den before turning back. */
const COYOTE_ROAM_R = 150;
const ATTACK_REACH = 42;
const ATTACK_COOLDOWN_MS = 320;
/** Live coyotes allowed per intact den. */
const COYOTE_MAX_PER_DEN = 2;
/** Delay between spawns from the same den (ms). */
const COYOTE_SPAWN_MS = 6500;
/** First spawn shortly after entering so dens feel alive. */
const COYOTE_FIRST_SPAWN_MS = 900;

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  mat: MaterialId;
  amount: number;
}

interface DenSpec {
  id: string;
  /** World pixel position. */
  x: number;
  y: number;
  destroyed: boolean;
  sprite: Phaser.GameObjects.Image;
  /** Next time this den may spit out a coyote. */
  nextSpawnAt: number;
}

export class ForageScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private prompt!: InteractPrompt;
  private toast!: ForageToast;
  private pickups!: Phaser.Physics.Arcade.Group;
  private coyotes!: Phaser.Physics.Arcade.Group;
  private trees!: Phaser.Physics.Arcade.StaticGroup;
  private homePortal!: Phaser.Physics.Arcade.Image;
  /** Pack size when the outing started — used for D2 firstForestReturn. */
  private entryPackTotal = 0;
  private period!: TownPeriod;
  private dens: DenSpec[] = [];
  private denWarned = false;
  private attackCooldown = 0;
  /** Revolver runtime (same gun as the Cave). */
  private gunAmmo = 0;
  private gunCooldown = 0;
  private gunReload = 0;
  private gunReticle?: Phaser.GameObjects.Arc;
  private facing = new Phaser.Math.Vector2(0, 1);
  private bonusToasted = false;
  /** Don't re-queue the same nip scrap while one is still "fresh". */
  private nipToastUntil = 0;
  /**
   * Same townTime wash as Town (Anders: Forest must read Day/Evening/Night).
   * Dual-layer crossfade; no local light cutouts / no period chip / no titles.
   */
  private washLayers!: [
    Phaser.GameObjects.Rectangle,
    Phaser.GameObjects.Rectangle,
  ];
  private periodLayer = 0;
  private appliedPeriod: TownPeriod | null = null;
  private appliedMoon: string | null = null;

  constructor() {
    super("Forage");
  }

  create(): void {
    GameAudio.playMusic("forest");
    this.denWarned = false;
    this.bonusToasted = false;
    this.attackCooldown = 0;
    this.nipToastUntil = 0;
    this.dens = [];

    GameState.markCoachForest();
    GameState.recordForageTrip();
    this.entryPackTotal = GameState.totalItems();
    this.period = getTownPeriod();
    this.cameras.main.setBackgroundColor("#3a4a2a");

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const key = (x * 3 + y) % 5 === 0 ? "jrpg-forest-b" : "jrpg-forest-a";
        this.add
          .image(x * TILE + TILE / 2, y * TILE + TILE / 2, key)
          .setDisplaySize(TILE, TILE);
      }
    }

    // No Sagebrush title, period chip, TOWN tag, or W/H/S letter tags

    this.pickups = this.physics.add.group();
    this.coyotes = this.physics.add.group();
    const nodes: NodeSpec[] = this.spawnNodes();
    const night = this.period === "night";
    for (const n of nodes) {
      const wx = n.x * TILE + TILE / 2;
      const wy = n.y * TILE + TILE / 2;
      const spr = this.pickups.create(
        wx,
        wy,
        materialIconKey(n.mat),
      ) as Phaser.Physics.Arcade.Sprite;
      // Dark round plate under each pickup so the icon pops off tan/green
      // tiles; slightly larger than before so the shape reads on phones.
      const plate = this.add.graphics().setDepth(5);
      plate.fillStyle(0x2a1d14, 0.8);
      plate.fillCircle(wx, wy, 19);
      plate.lineStyle(2, 0xf0e2c0, 0.9);
      plate.strokeCircle(wx, wy, 19);
      spr.once("destroy", () => {
        if (plate.active) plate.destroy();
      });
      spr.setDisplaySize(32, 32);
      spr.setDepth(6);
      spr.setData("id", n.id);
      spr.setData("mat", n.mat);
      spr.setData("amount", n.amount);
      // Soft accent under-glow at night — destroyed with the sprite (any path)
      if (night) {
        const glow = this.add
          .circle(wx, wy, 22, Theme.accent, 0.25)
          .setDepth(4);
        spr.setData("glow", glow);
        spr.once("destroy", () => {
          if (glow.active) glow.destroy();
        });
      }
      spr.setImmovable(true);
      (spr.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
      this.tweens.add({
        targets: spr,
        scale: 1.18,
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }

    this.spawnDens();
    this.spawnTrees();
    if (
      GameState.isStoryBeatSeen("beat3_rider_trail") &&
      !GameState.isRiderMapFound()
    ) {
      this.spawnRiderMap();
    }

    // Path-arch gate (same art as the Town's forest gate) sits on the forest
    // map's left edge, where the trail leaves the pines back toward town.
    this.homePortal = this.physics.add.staticImage(
      0.5 * TILE,
      10.5 * TILE,
      "jrpg-gate-forest",
    );
    this.homePortal.setRotation(-Math.PI / 2);
    this.homePortal.setDepth(3);
    this.add
      .image(0.5 * TILE + 3, 10.5 * TILE - 16, makeForestSignpost(this))
      .setDepth(4);

    this.player = new Player(this, 2.5 * TILE, 10.5 * TILE);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.trees);
    // Pines either side of the exit: they frame the gate and block the way around it.
    const exitTrees = this.physics.add.staticGroup();
    // Pines all down the left edge, leaving the gate rows clear
    for (let row = 0; row < FORAGE_MAP_H; row++) {
      if (Math.abs(row + 0.5 - 10.5) < 1.5) continue;
      const ty = row + 0.5;
      const t = exitTrees
        .create(0.5 * TILE, ty * TILE, "forest-tree")
        .setDisplaySize(56, 56)
        .setDepth(8) as Phaser.Physics.Arcade.Sprite;
      const body = t.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(14, 12);
      body.setOffset(t.width / 2 - 7, t.height - 14);
      body.updateFromGameObject?.();
    }
    this.physics.add.collider(this.player, exitTrees);

    this.controls = new TouchControls(this);
    this.controls.enableFire();
    this.gunAmmo = GameState.revolver().cylinder;
    this.gunCooldown = 0;
    this.gunReload = 0;
    this.gunReticle = undefined;
    this.facing.set(0, 1);
    this.hud = new Hud(this, "");
    // Depth 850 — above Forest period wash (100), below HUD (~900)
    this.prompt = new InteractPrompt(this);
    this.prompt.bindControls(this.controls);
    this.controls.bindPlayer(() => ({ x: this.player.x, y: this.player.y }));
    this.toast = new ForageToast(this);

    followPlayerInWorld(this, this.player, MAP_W * TILE, MAP_H * TILE);

    const makeWash = () =>
      this.add
        .rectangle(0, 0, this.scale.width, this.scale.height, 0x1a1410, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(PERIOD_OVERLAY_DEPTH)
        .setAlpha(0);
    this.washLayers = [makeWash(), makeWash()];
    this.periodLayer = 0;
    this.appliedPeriod = null;
    this.appliedMoon = null;
    this.refreshPeriodWash(true);

    this.physics.add.overlap(this.player, this.pickups, (_p, obj) => {
      this.collect(obj as Phaser.Physics.Arcade.Sprite);
    });
    this.physics.add.overlap(this.player, this.coyotes, (_p, obj) => {
      this.nipFrom(obj as Phaser.Physics.Arcade.Sprite);
    });

    this.time.delayedCall(350, () => this.toastPeriodBonus());
  }

  private refreshPeriodWash(instant = false): void {
    const look = getTownPeriodLook();
    if (this.appliedPeriod === look.period && this.appliedMoon === look.moon) {
      return;
    }

    const prev = this.appliedPeriod;
    const moonOnly =
      prev === look.period && this.appliedMoon !== look.moon;
    this.appliedPeriod = look.period;
    this.appliedMoon = look.moon;
    GameAudio.setTownPeriod(look.period);
    const duration =
      instant || prev === null || moonOnly
        ? moonOnly && !instant
          ? Math.min(400, TOWN_PERIOD_TRANSITION_MS)
          : 0
        : TOWN_PERIOD_TRANSITION_MS;

    this.tweens.killTweensOf(this.washLayers);

    if (duration <= 0) {
      const slot = this.periodLayer as 0 | 1;
      const other = (1 - slot) as 0 | 1;
      this.applyWashLook(slot, look, 1);
      this.applyWashLook(other, look, 0);
      return;
    }

    const from = this.periodLayer as 0 | 1;
    const to = (1 - from) as 0 | 1;
    this.periodLayer = to;
    this.applyWashLook(to, look, 0);

    const ease = "Sine.easeInOut";
    this.tweens.add({
      targets: this.washLayers[from],
      alpha: 0,
      duration,
      ease,
    });
    this.tweens.add({
      targets: this.washLayers[to],
      alpha: look.washAlpha,
      duration,
      ease,
    });
  }

  private applyWashLook(
    slot: 0 | 1,
    look: TownPeriodLook,
    alphaScale: number,
  ): void {
    this.washLayers[slot]
      .setFillStyle(look.washColor, 1)
      .setAlpha(look.washAlpha * alphaScale);
  }

  /**
   * Stable catalog + regrowth filter. Evening/night bump herbs/hide/(night scrap).
   */
  private spawnNodes(): NodeSpec[] {
    const dusk = this.period === "evening" || this.period === "night";
    const night = this.period === "night";
    const cycle = getTownCycleIndex();
    const out: NodeSpec[] = [];
    for (const def of FORAGE_NODE_DEFS) {
      if (
        !GameState.isForageNodeReady(def.id, cycle, FORAGE_REGROW_CYCLES)
      ) {
        continue;
      }
      let amount = def.amount;
      if (dusk && (def.mat === "herbs" || def.mat === "hide")) amount += 1;
      if (night && def.mat === "scrap" && def.id === "n13") amount += 1;
      out.push({
        id: def.id,
        x: def.gx,
        y: def.gy,
        mat: def.mat,
        amount,
      });
    }
    return out;
  }

  private spawnDens(): void {
    const now = this.time.now;
    this.dens = FORAGE_DEN_SPOTS.map((d) => {
      const wx = d.x * TILE;
      const wy = d.y * TILE;
      const destroyed = GameState.isDenDestroyed(d.id);
      const sprite = this.add
        .image(wx, wy, destroyed ? "den-ruined" : "den-hole")
        .setDisplaySize(36, 32)
        .setDepth(4);
      if (!destroyed) {
        // Soft pulse so intact holes catch the eye on the flats
        this.tweens.add({
          targets: sprite,
          scaleX: 1.08,
          scaleY: 1.08,
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }
      return {
        id: d.id,
        x: wx,
        y: wy,
        destroyed,
        sprite,
        nextSpawnAt: destroyed
          ? Number.POSITIVE_INFINITY
          : now + COYOTE_FIRST_SPAWN_MS,
      };
    });
  }

  private toastPeriodBonus(): void {
    if (this.bonusToasted || !this.scene.isActive()) return;
    if (this.period === "evening") {
      this.bonusToasted = true;
      this.toast.show({
        severity: "bonus",
        message: "Evening bonus: more herbs",
        sub: "More hide too",
      });
    } else if (this.period === "night") {
      this.bonusToasted = true;
      this.toast.show({
        severity: "bonus",
        message: "Night bonus: bigger hauls",
        sub: "Coyote dens are more aggressive",
      });
    }
  }

  private nearestActiveDenDist(): number {
    let best = Infinity;
    for (const d of this.dens) {
      if (d.destroyed) continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        d.x,
        d.y,
      );
      if (dist < best) best = dist;
    }
    return best;
  }

  private nearestDenInReach(): DenSpec | null {
    let best: DenSpec | null = null;
    let bestD = ATTACK_REACH;
    for (const d of this.dens) {
      if (d.destroyed) continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        d.x,
        d.y,
      );
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private updateDensThreat(): void {
    const near = this.nearestActiveDenDist();
    if (near < DEN_WARN_R && !this.denWarned) {
      this.denWarned = true;
      this.toast.show({
        severity: "risk",
        message: "Coyote dens nearby",
      });
    }
  }

  private coyotesFromDen(denId: string): number {
    let n = 0;
    this.coyotes.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (e.active && e.getData("denId") === denId) n += 1;
      return true;
    });
    return n;
  }

  /** Intact dens keep the flats stocked — night spawns a little faster. */
  private updateDenSpawns(): void {
    const now = this.time.now;
    const interval =
      this.period === "night" ? COYOTE_SPAWN_MS * 0.65 : COYOTE_SPAWN_MS;
    for (const d of this.dens) {
      if (d.destroyed) continue;
      if (now < d.nextSpawnAt) continue;
      if (this.coyotesFromDen(d.id) >= COYOTE_MAX_PER_DEN) {
        d.nextSpawnAt = now + interval * 0.5;
        continue;
      }
      this.spawnCoyoteFrom(d);
      d.nextSpawnAt = now + interval;
    }
  }

  private spawnCoyoteFrom(den: DenSpec): void {
    // Pop out just beside the hole so the link is readable
    const ang = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const ox = Math.cos(ang) * 18;
    const oy = Math.sin(ang) * 14;
    const spr = this.coyotes.create(
      den.x + ox,
      den.y + oy,
      "enemy-coyote",
    ) as Phaser.Physics.Arcade.Sprite;
    spr.setDisplaySize(30, 24);
    spr.setDepth(9);
    attachStepAnim(this, spr, "enemy-coyote");
    spr.setData("hp", COYOTE_HP);
    spr.setData("dmg", COYOTE_DMG);
    spr.setData("denId", den.id);
    spr.setData("homeX", den.x);
    spr.setData("homeY", den.y);
    spr.setData("roamUntil", 0);
    spr.setData("roamVx", 0);
    spr.setData("roamVy", 0);
    spr.setCollideWorldBounds(true);
    (spr.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
  }

  /**
   * Roam the flats around the home den; chase when the player is close.
   * Why not idle? Anders: coyotes should visibly run around, not sit as squares.
   */
  private updateCoyotes(): void {
    const now = this.time.now;
    this.coyotes.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active) return true;
      const dist = Phaser.Math.Distance.Between(
        e.x,
        e.y,
        this.player.x,
        this.player.y,
      );
      if (dist < COYOTE_AGGRO) {
        this.physics.moveToObject(e, this.player, COYOTE_CHASE_SPEED);
        e.setFlipX(this.player.x < e.x);
        return true;
      }

      const homeX = e.getData("homeX") as number;
      const homeY = e.getData("homeY") as number;
      const homeDist = Phaser.Math.Distance.Between(e.x, e.y, homeX, homeY);
      const roamUntil = e.getData("roamUntil") as number;
      if (now >= roamUntil || homeDist > COYOTE_ROAM_R) {
        // Pick a new wander heading; bias back toward home when far
        let ang = Phaser.Math.FloatBetween(0, Math.PI * 2);
        if (homeDist > COYOTE_ROAM_R * 0.7) {
          ang = Phaser.Math.Angle.Between(e.x, e.y, homeX, homeY);
          ang += Phaser.Math.FloatBetween(-0.7, 0.7);
        }
        e.setData("roamVx", Math.cos(ang) * COYOTE_ROAM_SPEED);
        e.setData("roamVy", Math.sin(ang) * COYOTE_ROAM_SPEED);
        e.setData("roamUntil", now + Phaser.Math.Between(700, 1800));
      }
      const vx = e.getData("roamVx") as number;
      const vy = e.getData("roamVy") as number;
      e.setVelocity(vx, vy);
      if (Math.abs(vx) > 4) e.setFlipX(vx < 0);
      return true;
    });
  }

  private leaveToTown(): void {
    this.prompt.destroy();
    this.controls.destroy();
    this.toast.destroy();
    this.scene.start("Town");
  }

  private nipFrom(enemy: Phaser.Physics.Arcade.Sprite): void {
    if (!enemy.active) return;
    const hpBefore = GameState.data.hp;
    const dead = this.player.tryHurt(
      enemy.getData("dmg") as number,
      this.time.now,
    );
    this.hud.refresh();
    if (GameState.data.hp < hpBefore && this.time.now >= this.nipToastUntil) {
      this.nipToastUntil = this.time.now + 1600;
      this.toast.show({
        severity: "hurt",
        message: "A coyote bit you",
        interrupt: true,
      });
    }
    if (dead) {
      if (GameState.totalItems() > this.entryPackTotal) {
        GameState.markFirstForestReturn();
      }
      GameState.data.hp = Math.max(1, Math.floor(GameState.data.maxHp * 0.35));
      GameState.save();
      this.leaveToTown();
    }
  }

  /** Coyote the gun would hit: in range, nothing blocks shots in the open forest. */
  private revolverTarget(): Phaser.Physics.Arcade.Sprite | null {
    const targets: Phaser.Physics.Arcade.Sprite[] = [];
    this.coyotes.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (e.active) targets.push(e);
      return true;
    });
    const idx = pickRevolverTarget(
      this.player.x,
      this.player.y,
      this.facing.x,
      this.facing.y,
      targets,
      REVOLVER_RANGE,
    );
    return idx < 0 ? null : targets[idx]!;
  }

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
    const target = this.revolverTarget();
    if (
      this.controls.consumeFire() &&
      target &&
      this.gunReload <= 0 &&
      this.gunCooldown <= 0 &&
      this.gunAmmo > 0
    ) {
      this.fireRevolver(target, gun.damage);
    }
    const show = target && this.gunReload <= 0 && this.gunAmmo > 0;
    if (!show) {
      this.gunReticle?.setVisible(false);
    } else {
      if (!this.gunReticle) {
        this.gunReticle = this.add
          .circle(0, 0, 15)
          .setStrokeStyle(2, 0xe05a3a, 0.9)
          .setFillStyle(0xe05a3a, 0.12)
          .setDepth(12);
      }
      this.gunReticle.setVisible(true).setPosition(target.x, target.y);
      this.gunReticle.setScale(1 + 0.12 * Math.sin(this.time.now / 120));
    }
    this.controls.setFireAmmo(
      this.gunAmmo,
      gun.cylinder,
      this.gunReload > 0 ? 1 - this.gunReload / REVOLVER_RELOAD_MS : -1,
    );
  }

  private fireRevolver(e: Phaser.Physics.Arcade.Sprite, damage: number): void {
    this.gunAmmo -= 1;
    this.gunCooldown = REVOLVER_FIRE_COOLDOWN_MS;
    if (this.gunAmmo <= 0) this.gunReload = REVOLVER_RELOAD_MS;
    GameAudio.swingSfx();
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
    this.hitCoyote(e, damage);
  }

  private hitCoyote(e: Phaser.Physics.Arcade.Sprite, dmg: number): void {
    const hp = (e.getData("hp") as number) - dmg;
    e.setData("hp", hp);
    e.setTintFill(0xffffff);
    GameAudio.hitSfx();
    this.time.delayedCall(80, () => {
      if (e.active) e.clearTint();
    });
    if (hp <= 0) this.killCoyote(e);
  }

  private swingAttack(): void {
    this.attackCooldown = ATTACK_COOLDOWN_MS;
    const dmg = GameState.playerDamage();
    const swipe = this.add
      .circle(this.player.x, this.player.y, 16, 0xf0d9b5, 0.35)
      .setDepth(11);
    this.tweens.add({
      targets: swipe,
      scale: 2,
      alpha: 0,
      duration: 160,
      onComplete: () => swipe.destroy(),
    });

    this.coyotes.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active) return true;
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
        this.time.delayedCall(80, () => {
          if (e.active) e.clearTint();
        });
        if (hp <= 0) this.killCoyote(e);
      }
      return true;
    });

    // Dens are smashable with the same A swing
    const den = this.nearestDenInReach();
    if (den) this.destroyDenHole(den);
  }

  private destroyDenHole(den: DenSpec): void {
    if (den.destroyed) return;
    den.destroyed = true;
    den.nextSpawnAt = Number.POSITIVE_INFINITY;
    GameState.destroyDen(den.id);
    this.tweens.killTweensOf(den.sprite);
    den.sprite.setTexture("den-ruined");
    den.sprite.setDisplaySize(36, 32);
    den.sprite.setScale(1);
    den.sprite.setTintFill(0xffffff);
    this.time.delayedCall(100, () => {
      if (den.sprite.active) den.sprite.clearTint();
    });
    this.toast.show({
      severity: "clear",
      message: "Den destroyed",
      sub: "No more coyotes will come from here",
      interrupt: true,
    });
    this.hud.flash("Den smashed");
  }

  private killCoyote(e: Phaser.Physics.Arcade.Sprite): void {
    e.destroy();
    const gained = GameState.gainMaterials({ hide: 1 });
    const got = gained.hide ?? 0;
    if (got > 0) {
      this.hud.flash(`+${got} Hide`);
    }
    this.hud.refresh();
    this.toast.show({
      severity: "clear",
      message: "Coyote down",
      interrupt: true,
    });
  }

  private spawnTrees(): void {
    this.trees = this.physics.add.staticGroup();
    const cycle = getTownCycleIndex();
    for (const def of FORAGE_TREE_SPOTS) {
      const x = def.gx * TILE + TILE / 2;
      const y = def.gy * TILE + TILE / 2;
      const down = !GameState.isForageNodeReady(
        `tree_${def.id}`,
        cycle,
        FORAGE_REGROW_CYCLES,
      );
      if (down) {
        this.add.image(x, y + 4, "forest-stump").setDisplaySize(30, 30).setDepth(3);
        continue;
      }
      const t = this.trees
        .create(x, y, "forest-tree")
        .setDisplaySize(56, 56)
        .setDepth(8) as Phaser.Physics.Arcade.Sprite;
      t.setData("id", def.id);
      t.setData("hits", 0);
      // Trunk-sized hitbox at the foot so you can walk around the canopy
      const body = t.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(14, 12);
      body.setOffset(t.width / 2 - 7, t.height - 14);
      body.updateFromGameObject?.();
    }
  }

  private nearestTreeInReach(reach: number): Phaser.Physics.Arcade.Sprite | null {
    let best: Phaser.Physics.Arcade.Sprite | null = null;
    let bestD = reach;
    this.trees.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active) return true;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y + 10);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
      return true;
    });
    return best;
  }

  /** Tap a tree: chop it with an axe, or learn that one is needed. */
  private useTree(tree: Phaser.Physics.Arcade.Sprite): void {
    if (!GameState.hasAxe()) {
      this.hud.flash("Too thick to break by hand. Craft an axe from your pack.");
      return;
    }
    const hits = (tree.getData("hits") as number) + 1;
    tree.setData("hits", hits);
    GameAudio.play("chop");
    this.tweens.add({
      targets: tree,
      angle: { from: -4, to: 4 },
      duration: 60,
      yoyo: true,
      repeat: 1,
      onComplete: () => tree.setAngle(0),
    });
    if (hits < TREE_CHOP_HITS) return;
    const gained = GameState.gainMaterials({ wood: TREE_WOOD_YIELD }).wood ?? 0;
    if (gained <= 0) {
      tree.setData("hits", TREE_CHOP_HITS - 1);
      this.hud.flash("Pack full. Build a Stash Shed for more space.");
      return;
    }
    GameState.markForageHarvested(`tree_${tree.getData("id") as string}`, getTownCycleIndex());
    this.add.image(tree.x, tree.y + 4, "forest-stump").setDisplaySize(30, 30).setDepth(3);
    tree.destroy();
    this.hud.flash(`+${gained} Wood`);
    this.hud.refresh();
  }

  /** Story beat 3: the dead rider's map, lying far east in the flats. */
  private spawnRiderMap(): void {
    const wx = RIDER_MAP_SPOT.gx * TILE + TILE / 2;
    const wy = RIDER_MAP_SPOT.gy * TILE + TILE / 2;
    const spr = this.pickups.create(
      wx,
      wy,
      "rider-map",
    ) as Phaser.Physics.Arcade.Sprite;
    const plate = this.add.graphics().setDepth(5);
    plate.fillStyle(0x2a1d14, 0.8);
    plate.fillCircle(wx, wy, 19);
    plate.lineStyle(2, 0xf0e2c0, 0.9);
    plate.strokeCircle(wx, wy, 19);
    spr.once("destroy", () => {
      if (plate.active) plate.destroy();
    });
    spr.setDisplaySize(32, 32);
    spr.setDepth(6);
    spr.setData("id", RIDER_MAP_SPOT.id);
    spr.setData("mat", "scrap");
    spr.setData("amount", 0);
    spr.setImmovable(true);
    (spr.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.tweens.add({
      targets: spr,
      scale: 1.18,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  private collectRiderMap(spr: Phaser.Physics.Arcade.Sprite): void {
    GameState.markRiderMapFound();
    GameAudio.play("pickup");
    spr.destroy();
    this.hud.flash("A folded map. The old mine is marked on it, with one name: Lars Larsen.");
  }

  private collect(spr: Phaser.Physics.Arcade.Sprite): void {
    if (!spr.active) return;
    const id = spr.getData("id") as string;
    if (id === RIDER_MAP_SPOT.id) {
      this.collectRiderMap(spr);
      return;
    }
    const mat = spr.getData("mat") as MaterialId;
    const amount = spr.getData("amount") as number;
    const gained = GameState.gainMaterials({ [mat]: amount });
    const got = gained[mat] ?? 0;
    // Pack full: leave the node (+ glow); do not harvest-lock for 3 day cycles
    if (got <= 0) {
      this.hud.flash("Pack full. Build a Stash Shed for more space.");
      this.hud.refresh();
      return;
    }
    GameAudio.play(mat === "wood" ? "chop" : "pickup");
    GameState.markForageHarvested(id, getTownCycleIndex());
    const glow = spr.getData("glow") as Phaser.GameObjects.Arc | undefined;
    glow?.destroy();
    spr.destroy();
    this.hud.flash(`+${got} ${MATERIALS[mat].name}`);
    const left = this.pickups.countActive(true);
    if (left <= 2 && GameState.data.dungeon.deepestFloor < 1) {
      this.time.delayedCall(700, () => {
        if (this.scene.isActive()) {
          this.hud.flash("There's no metal here. Look for ore and relics in the Cave.");
        }
      });
    }
    this.hud.refresh();
  }

  private nearestCoyoteInReach(): Phaser.Physics.Arcade.Sprite | null {
    let best: Phaser.Physics.Arcade.Sprite | null = null;
    let bestD = ATTACK_REACH;
    this.coyotes.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active) return true;
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        s.x,
        s.y,
      );
      if (d < bestD) {
        bestD = d;
        best = s;
      }
      return true;
    });
    return best;
  }

  private nearestPickupInReach(
    reach: number,
  ): Phaser.Physics.Arcade.Sprite | null {
    let best: Phaser.Physics.Arcade.Sprite | null = null;
    let bestD = reach;
    this.pickups.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active) return true;
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        s.x,
        s.y,
      );
      if (d < bestD) {
        bestD = d;
        best = s;
      }
      return true;
    });
    return best;
  }

  update(_t: number, dt: number): void {
    this.refreshPeriodWash();
    const mv = this.controls.getMoveVector();
    if (mv.x !== 0 || mv.y !== 0) this.facing.set(mv.x, mv.y);
    this.player.move(mv, 170);
    this.updateRevolver(dt);
    this.hud.refresh();
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.updateDensThreat();
    this.updateDenSpawns();
    this.updateCoyotes();
    this.coyotes.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (e.active && Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) < 170) {
        GameAudio.noteCombat(true);
      }
      return true;
    });

    const cands: InteractCand[] = [];
    const distHome = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.homePortal.x,
      this.homePortal.y,
    );
    if (distHome < 48) {
      // NW portal sits under the HP/pack HUD when the camera clamps to the
      // top edge (playtest: A at ~screen y=26). Anchor to the player and
      // clamp so the badge clears HUD_SAFE_TOP (#36 hotfix on main).
      const cam = this.cameras.main;
      const playerScreenY = this.player.y - cam.scrollY;
      const abovePlayer = -40;
      const minScreenY = HUD_SAFE_TOP + 18;
      const offsetY = Math.max(abovePlayer, minScreenY - playerScreenY);
      cands.push({
        x: this.player.x,
        y: this.player.y,
        lift: offsetY,
        kind: "enter",
        act: () => {
          if (GameState.totalItems() > this.entryPackTotal) {
            GameState.markFirstForestReturn();
          }
          this.leaveToTown();
        },
      });
    }

    const swing = () => {
      if (this.attackCooldown <= 0) this.swingAttack();
    };
    const foe = this.nearestCoyoteInReach();
    if (foe) cands.push({ x: foe.x, y: foe.y, lift: -32, kind: "attack", act: swing });
    const den = this.nearestDenInReach();
    if (den) cands.push({ x: den.x, y: den.y, lift: -30, kind: "attack", act: swing });
    const nearestPickup = this.nearestPickupInReach(40);
    if (nearestPickup) {
      cands.push({
        x: nearestPickup.x,
        y: nearestPickup.y,
        lift: -28,
        act: () => this.collect(nearestPickup),
      });
    }

    const tree = this.nearestTreeInReach(54);
    if (tree) {
      cands.push({
        x: tree.x,
        y: tree.y,
        lift: -44,
        kind: GameState.hasAxe() ? "chop" : "interact",
        act: () => this.useTree(tree),
      });
    }

    if (cands.length === 0) {
      this.prompt.hide();
      if (this.controls.consumeAction()) {
        if (this.attackCooldown <= 0 && this.coyotes.countActive(true) > 0) {
          this.swingAttack();
        }
      }
      return;
    }
    runInteraction(this.controls, this.prompt, this.player, cands);
  }
}
