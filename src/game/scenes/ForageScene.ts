/**
 * Nearby forage zone — peaceful pickups (wood, herbs, hide, light scrap)
 * with A6 light risk/reward: day/night drop variance + coyote dens.
 * Larger map + slow regrowth (several day cycles). No world letter tags.
 */

import Phaser from "phaser";
import {
  FORAGE_DEN_SPOTS,
  FORAGE_MAP_H,
  FORAGE_MAP_W,
  FORAGE_NODE_DEFS,
  FORAGE_TILE,
} from "../data/forageMap";
import { GameState } from "../GameState";
import {
  MATERIALS,
  materialIconKey,
  type MaterialId,
} from "../data/materials";
import { Player } from "../entities/Player";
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
import { Hud, HUD_SAFE_TOP } from "../ui/Hud";
import { InteractPrompt } from "../ui/InteractPrompt";
import { Theme } from "../ui/theme";

const TILE = FORAGE_TILE;
const MAP_W = FORAGE_MAP_W;
const MAP_H = FORAGE_MAP_H;

/** Den proximity: warn toast + wake check. */
const DEN_WARN_R = 110;
/** Coyote aggro once awake. */
const COYOTE_AGGRO = 160;
const COYOTE_SPEED = 58;
const COYOTE_DMG = 3;
const COYOTE_HP = 10;
const ATTACK_REACH = 42;
const ATTACK_COOLDOWN_MS = 320;

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  mat: MaterialId;
  amount: number;
}

interface DenSpec {
  x: number;
  y: number;
}

export class ForageScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private prompt!: InteractPrompt;
  private toast!: ForageToast;
  private pickups!: Phaser.Physics.Arcade.Group;
  private coyotes!: Phaser.Physics.Arcade.Group;
  private homePortal!: Phaser.Physics.Arcade.Image;
  /** Pack size when the outing started — used for D2 firstForestReturn. */
  private entryPackTotal = 0;
  private period!: TownPeriod;
  private dens: DenSpec[] = [];
  private denWarned = false;
  private densQuiet = false;
  private attackCooldown = 0;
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

  constructor() {
    super("Forage");
  }

  create(): void {
    this.denWarned = false;
    this.densQuiet = false;
    this.bonusToasted = false;
    this.attackCooldown = 0;
    this.nipToastUntil = 0;
    this.dens = [];

    GameState.markCoachForest();
    this.entryPackTotal = GameState.totalItems();
    this.period = getTownPeriod();
    this.cameras.main.setBackgroundColor("#3a4a2a");

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const key = (x * 3 + y) % 5 === 0 ? "tile-forage" : "tile-dust";
        this.add
          .image(x * TILE + TILE / 2, y * TILE + TILE / 2, key)
          .setDisplaySize(TILE, TILE)
          .setAlpha(0.95);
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
      // Spec: ~24–28px silhouette, no tinted square / letter chip
      spr.setDisplaySize(26, 26);
      spr.setDepth(6);
      spr.setData("id", n.id);
      spr.setData("mat", n.mat);
      spr.setData("amount", n.amount);
      // Soft accent under-glow at night — destroyed with the sprite (any path)
      if (night) {
        const glow = this.add
          .circle(wx, wy, 14, Theme.accent, 0.2)
          .setDepth(5);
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

    this.homePortal = this.physics.add.staticImage(
      1.5 * TILE,
      1.5 * TILE,
      "exit",
    );
    this.homePortal.setDisplaySize(30, 30).refreshBody();

    this.player = new Player(this, 2.5 * TILE, 2.5 * TILE);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);

    this.controls = new TouchControls(this);
    this.hud = new Hud(this, "");
    this.prompt = new InteractPrompt(this);
    this.toast = new ForageToast(this);

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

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
    if (this.appliedPeriod === look.period) return;

    const prev = this.appliedPeriod;
    this.appliedPeriod = look.period;
    const duration =
      instant || prev === null ? 0 : TOWN_PERIOD_TRANSITION_MS;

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
    this.dens = FORAGE_DEN_SPOTS.map((d) => ({ ...d }));
    for (const d of this.dens) {
      const wx = d.x * TILE;
      const wy = d.y * TILE;
      const g = this.add.graphics().setDepth(4);
      g.fillStyle(0x4a3828, 0.95);
      g.fillCircle(wx, wy, 16);
      g.fillStyle(0x2e2118, 0.9);
      g.fillCircle(wx - 4, wy + 2, 10);
      g.fillCircle(wx + 5, wy - 3, 8);
      g.lineStyle(1, Theme.inkMuted, 0.55);
      g.strokeCircle(wx, wy, 16);
    }
  }

  private toastPeriodBonus(): void {
    if (this.bonusToasted || !this.scene.isActive()) return;
    if (this.period === "evening") {
      this.bonusToasted = true;
      this.toast.show({
        severity: "bonus",
        message: "Dusk haul — richer herbs",
        sub: "Hide runs fat too",
      });
    } else if (this.period === "night") {
      this.bonusToasted = true;
      this.toast.show({
        severity: "bonus",
        message: "Night trail — richer haul",
        sub: "Dens wake hungry",
      });
    }
  }

  private nearestDenDist(): number {
    let best = Infinity;
    for (const d of this.dens) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        d.x * TILE,
        d.y * TILE,
      );
      if (dist < best) best = dist;
    }
    return best;
  }

  private updateDensThreat(): void {
    const near = this.nearestDenDist();
    if (near < DEN_WARN_R && !this.denWarned) {
      this.denWarned = true;
      this.toast.show({
        severity: "risk",
        message: "Coyote dens nearby",
      });
    }

    const wakeR = this.period === "day" ? 48 : DEN_WARN_R;
    if (near < wakeR) {
      this.ensureCoyoteAwake();
    }
  }

  private ensureCoyoteAwake(): void {
    if (this.coyotes.countActive(true) > 0) return;
    if (this.densQuiet) return;
    let best = this.dens[0]!;
    let bestD = Infinity;
    for (const d of this.dens) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        d.x * TILE,
        d.y * TILE,
      );
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    const spr = this.coyotes.create(
      best.x * TILE,
      best.y * TILE,
      "enemy-coyote",
    ) as Phaser.Physics.Arcade.Sprite;
    spr.setDisplaySize(24, 24);
    spr.setData("hp", COYOTE_HP);
    spr.setData("dmg", COYOTE_DMG);
    spr.setCollideWorldBounds(true);
    (spr.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.densQuiet = false;
  }

  private chaseCoyotes(): void {
    this.coyotes.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active) return true;
      const dist = Phaser.Math.Distance.Between(
        e.x,
        e.y,
        this.player.x,
        this.player.y,
      );
      if (dist >= COYOTE_AGGRO) {
        e.setVelocity(0, 0);
        return true;
      }
      this.physics.moveToObject(e, this.player, COYOTE_SPEED);
      return true;
    });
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
        message: "Coyote nipped you",
        interrupt: true,
      });
    }
    if (dead) {
      if (GameState.totalItems() > this.entryPackTotal) {
        GameState.markFirstForestReturn();
      }
      GameState.data.hp = Math.max(1, Math.floor(GameState.data.maxHp * 0.35));
      GameState.save();
      this.controls.destroy();
      this.toast.destroy();
      this.scene.start("Town");
    }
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
      message: "Trail goes quiet",
      interrupt: true,
    });
    this.densQuiet = true;
    this.time.delayedCall(4500, () => {
      this.densQuiet = false;
    });
  }

  private collect(spr: Phaser.Physics.Arcade.Sprite): void {
    if (!spr.active) return;
    const id = spr.getData("id") as string;
    const mat = spr.getData("mat") as MaterialId;
    const amount = spr.getData("amount") as number;
    const gained = GameState.gainMaterials({ [mat]: amount });
    const got = gained[mat] ?? 0;
    // Pack full: leave the node (+ glow); do not harvest-lock for 3 day cycles
    if (got <= 0) {
      this.hud.flash("Pack full — build a Stash Shed!");
      this.hud.refresh();
      return;
    }
    GameState.markForageHarvested(id, getTownCycleIndex());
    const glow = spr.getData("glow") as Phaser.GameObjects.Arc | undefined;
    glow?.destroy();
    spr.destroy();
    this.hud.flash(`+${got} ${MATERIALS[mat].name}`);
    const left = this.pickups.countActive(true);
    if (left <= 2 && GameState.data.dungeon.deepestFloor < 1) {
      this.time.delayedCall(700, () => {
        if (this.scene.isActive()) {
          this.hud.flash("Flats are bare of metal — Cave has ore & relics.");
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
    this.player.move(this.controls.getMoveVector(), 170);
    this.hud.refresh();
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.updateDensThreat();
    this.chaseCoyotes();

    const distHome = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      this.homePortal.x,
      this.homePortal.y,
    );
    const atPortal = distHome < 48;
    if (atPortal) {
      // NW portal sits under the HP/pack HUD when the camera clamps to the
      // top edge (playtest: A at ~screen y=26). Anchor to the player and
      // clamp so the badge clears HUD_SAFE_TOP (same intent as PR #33).
      const cam = this.cameras.main;
      const playerScreenY = this.player.y - cam.scrollY;
      const abovePlayer = -40;
      const minScreenY = HUD_SAFE_TOP + 18;
      const offsetY = Math.max(abovePlayer, minScreenY - playerScreenY);
      this.prompt.showAt(this.player.x, this.player.y, offsetY);
      if (this.controls.consumeAction()) {
        if (GameState.totalItems() > this.entryPackTotal) {
          GameState.markFirstForestReturn();
        }
        this.prompt.destroy();
        this.controls.destroy();
        this.toast.destroy();
        this.scene.start("Town");
      }
      return;
    }

    const foe = this.nearestCoyoteInReach();
    if (foe) {
      this.prompt.showAt(foe.x, foe.y, -32);
      if (this.controls.consumeAction()) {
        if (this.attackCooldown <= 0) this.swingAttack();
      }
      return;
    }

    const nearestPickup = this.nearestPickupInReach(40);
    if (nearestPickup) {
      this.prompt.showAt(nearestPickup.x, nearestPickup.y, -28);
      if (this.controls.consumeAction()) {
        this.collect(nearestPickup);
      }
      return;
    }

    this.prompt.hide();
    if (this.controls.consumeAction()) {
      if (this.attackCooldown <= 0 && this.coyotes.countActive(true) > 0) {
        this.swingAttack();
      }
    }
  }
}
