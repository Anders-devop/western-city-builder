/**
 * Nearby forage zone — peaceful pickups (wood, herbs, hide, light scrap)
 * with A6 light risk/reward: day/night drop variance + coyote dens.
 * Soft-cap vs Cave: no ore/relics here so deeper builds need a dungeon trip.
 * Early scrap is padded so Mae's first quest (Campfire) plus Stash still fit
 * in one Forest sweep.
 * Walk over nodes or press A when close; return portal takes you home.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { MATERIALS, type MaterialId } from "../data/materials";
import { Player } from "../entities/Player";
import { TouchControls } from "../systems/TouchControls";
import {
  getTownPeriod,
  getTownPeriodLook,
  PERIOD_OVERLAY_DEPTH,
  TOWN_PERIOD_TRANSITION_MS,
  townPeriodLabel,
  type TownPeriod,
  type TownPeriodLook,
} from "../systems/townTime";
import { ForageToast } from "../ui/ForageToast";
import { Hud } from "../ui/Hud";
import { showSceneIntroOnce } from "../ui/SceneIntro";
import { Fonts, Theme } from "../ui/theme";

const TILE = 40;
const MAP_W = 16;
const MAP_H = 12;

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
  /** HUD period chip — updates when DEBUG pins / cycle advances. */
  private periodChip!: Phaser.GameObjects.Text;
  /**
   * Same townTime wash as Town (Anders: Forest must read Day/Evening/Night).
   * Dual-layer crossfade; no local light cutouts yet (no campfire/windows here).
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
    // Phaser reuses this scene — clear per-outing flags so re-entry toasts fire
    this.denWarned = false;
    this.densQuiet = false;
    this.bonusToasted = false;
    this.attackCooldown = 0;
    this.nipToastUntil = 0;
    this.dens = [];

    // D2 coach #2 success: entering Forest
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

    // No permanent map title / material letter / TOWN tags — HUD + toasts name things

    // Period chip — tiny HUD (A6 time feel; not a world label)
    this.periodChip = this.add
      .text(this.scale.width - 12, 64, townPeriodLabel(this.period), {
        fontFamily: Fonts.body,
        fontSize: "11px",
        color: Theme.ink,
        backgroundColor: "#2E2118cc",
        padding: { x: 5, y: 2 },
      })
      .setScrollFactor(0)
      .setOrigin(1, 0.5)
      .setDepth(PERIOD_OVERLAY_DEPTH + 20);

    this.pickups = this.physics.add.group();
    this.coyotes = this.physics.add.group();
    const nodes: NodeSpec[] = this.spawnNodes();
    for (const n of nodes) {
      const spr = this.pickups.create(
        n.x * TILE + TILE / 2,
        n.y * TILE + TILE / 2,
        "pickup",
      ) as Phaser.Physics.Arcade.Sprite;
      spr.setDisplaySize(22, 22);
      spr.setTint(MATERIALS[n.mat].color);
      spr.setData("mat", n.mat);
      spr.setData("amount", n.amount);
      spr.setImmovable(true);
      (spr.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
      // Soft pulse so nodes read as "pick me up" on phone screens
      this.tweens.add({
        targets: spr,
        scale: 1.25,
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
    this.hud = new Hud(
      this,
      "Flats: wood/hide/herbs + light scrap · metal depth is Cave · Town NW",
    );
    this.toast = new ForageToast(this);
    // First visit only — never a permanent Sagebrush banner / letter tags
    showSceneIntroOnce(this, "forage", "Sagebrush Flats · Forage");

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

    // D5 / Anders: Forest uses the same period wash as Town (Day clear → dark Night)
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

    // Toast once when period boosts this outing (not every pickup)
    this.time.delayedCall(350, () => this.toastPeriodBonus());
  }

  /**
   * Full outdoor wash (same alphas as Town). No light cutouts — flats have no
   * campfire/windows; night should feel dark until you return to town fire.
   */
  private refreshPeriodWash(instant = false): void {
    const look = getTownPeriodLook();
    this.periodChip.setText(townPeriodLabel(look.period));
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
   * Soft-cap vs Cave: no ore/relics. Scrap totals 3 so Campfire (1) + Stash (2)
   * clear in one trip; wood totals 10 for campfire+stash wood costs.
   * Evening/night add light +1 on herbs/hide (and night +1 scrap on one node)
   * without introducing Cave mats.
   */
  private spawnNodes(): NodeSpec[] {
    const dusk = this.period === "evening" || this.period === "night";
    const night = this.period === "night";
    const pool: Array<{ mat: MaterialId; amount: number }> = [
      { mat: "wood", amount: 2 },
      { mat: "wood", amount: 3 },
      { mat: "herbs", amount: 2 + (dusk ? 1 : 0) },
      { mat: "herbs", amount: 1 + (dusk ? 1 : 0) },
      { mat: "hide", amount: 1 + (dusk ? 1 : 0) },
      { mat: "hide", amount: 2 + (dusk ? 1 : 0) },
      { mat: "scrap", amount: 2 },
      { mat: "scrap", amount: 1 + (night ? 1 : 0) },
      { mat: "wood", amount: 3 },
      { mat: "wood", amount: 2 },
    ];
    const spots = [
      [4, 3], [7, 2], [10, 4], [13, 3],
      [5, 6], [8, 7], [12, 6], [14, 8],
      [3, 9], [9, 10], [6, 4], [11, 9],
    ];
    return spots.slice(0, pool.length).map(([x, y], i) => ({
      x: x!,
      y: y!,
      mat: pool[i]!.mat,
      amount: pool[i]!.amount,
    }));
  }

  /** Two dens on the east flats — clear of the NW town portal + HUD band. */
  private spawnDens(): void {
    this.dens = [
      { x: 12.5, y: 5.5 },
      { x: 13.5, y: 9.5 },
    ];
    for (const d of this.dens) {
      const wx = d.x * TILE;
      const wy = d.y * TILE;
      // Brush pile / den marker (matte, no glow)
      const g = this.add.graphics().setDepth(4);
      g.fillStyle(0x4a3828, 0.95);
      g.fillCircle(wx, wy, 16);
      g.fillStyle(0x2e2118, 0.9);
      g.fillCircle(wx - 4, wy + 2, 10);
      g.fillCircle(wx + 5, wy - 3, 8);
      g.lineStyle(1, Theme.inkMuted, 0.55);
      g.strokeCircle(wx, wy, 16);
      // Brush silhouette only — no permanent DEN text (risk toast warns)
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

    // Evening/night: wake on warn radius. Day: only if you linger in the den.
    const wakeR =
      this.period === "day" ? 48 : DEN_WARN_R;
    if (near < wakeR) {
      this.ensureCoyoteAwake();
    }
  }

  private ensureCoyoteAwake(): void {
    if (this.coyotes.countActive(true) > 0) return;
    if (this.densQuiet) return;
    // Spawn from nearest den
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
    // Only toast when damage actually lands (invuln frames return early).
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
      // Soft death on flats — bounce home rather than softlock.
      // Mirror portal exit so D2 coach #3 still fires if mats were gained.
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
    // Small hide drip — still Forest soft-cap (no ore/relics)
    const gained = GameState.gainMaterials({ hide: 1 });
    const got = gained.hide ?? 0;
    if (got > 0) {
      this.hud.flash(`+${got} Hide`);
    }
    this.hud.refresh();
    // Clear beats a queued nip toast so the kill read isn't delayed
    this.toast.show({
      severity: "clear",
      message: "Trail goes quiet",
      interrupt: true,
    });
    // Brief quiet so a dens linger doesn't instantly re-wake
    this.densQuiet = true;
    this.time.delayedCall(4500, () => {
      this.densQuiet = false;
    });
  }

  private collect(spr: Phaser.Physics.Arcade.Sprite): void {
    if (!spr.active) return;
    const mat = spr.getData("mat") as MaterialId;
    const amount = spr.getData("amount") as number;
    const gained = GameState.gainMaterials({ [mat]: amount });
    const got = gained[mat] ?? 0;
    spr.destroy();
    if (got > 0) {
      this.hud.flash(`+${got} ${MATERIALS[mat].name}`);
    } else {
      this.hud.flash("Pack full — build a Stash Shed!");
    }
    // After the flats are nearly empty, nudge the Cave so Forest doesn't
    // feel like the whole economy (phone-friendly one-liner, not a softlock).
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
    if (distHome < 48) {
      this.hud.setHint("Press A to return to town");
      if (this.controls.consumeAction()) {
        // D2: first Forest → Town with any mats gained this outing
        if (GameState.totalItems() > this.entryPackTotal) {
          GameState.markFirstForestReturn();
        }
        this.controls.destroy();
        this.toast.destroy();
        this.scene.start("Town");
      }
    } else {
      // A priority: coyote in reach > nearby node pickup
      const foe = this.nearestCoyoteInReach();
      if (foe && this.controls.consumeAction()) {
        if (this.attackCooldown <= 0) this.swingAttack();
        return;
      }

      let nearest: Phaser.Physics.Arcade.Sprite | null = null;
      let best = 40;
      this.pickups.children.each((c) => {
        const s = c as Phaser.Physics.Arcade.Sprite;
        if (!s.active) return true;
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
      if (nearest && this.controls.consumeAction()) {
        this.collect(nearest);
      } else if (this.controls.consumeAction()) {
        // Swing into empty air / wake dens if a coyote is nearby but out of reach
        if (this.attackCooldown <= 0 && this.coyotes.countActive(true) > 0) {
          this.swingAttack();
        }
      }
    }
  }
}
