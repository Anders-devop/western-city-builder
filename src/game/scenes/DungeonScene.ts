/**
 * Generative canyon dungeon: melee combat, chests, floor exit.
 * Seed comes from save so floors are reproducible per run.
 *
 * A3 depth goals: floors 3 / 5 / 7 spawn a boss-lite and pay a relic
 * milestone cache. You must defeat the boss before EXIT clears.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { MATERIALS, type MaterialId } from "../data/materials";
import { getMilestone, type MilestoneDef } from "../data/dungeonDepth";
import { Player } from "../entities/Player";
import { TouchControls } from "../systems/TouchControls";
import { Hud } from "../ui/Hud";
import { generateDungeon } from "../systems/DungeonGenerator";

const TILE = 36;

export class DungeonScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private enemies!: Phaser.Physics.Arcade.Group;
  private chests!: Phaser.Physics.Arcade.StaticGroup;
  private exit!: Phaser.Physics.Arcade.Image;
  private floor = 1;
  private milestone: MilestoneDef | null = null;
  private bossAlive = false;
  private leaving = false;
  private idleHint = "";
  /** While > now, update() won't overwrite a flash toast with EXIT hints */
  private hintHoldUntil = 0;
  private hintArrow?: Phaser.GameObjects.Triangle;
  private bossLabel?: Phaser.GameObjects.Text;
  private attackCooldown = 0;

  constructor() {
    super("Dungeon");
  }

  create(): void {
    this.floor = GameState.data.dungeon.currentFloor;
    this.milestone = getMilestone(this.floor);
    this.bossAlive = false;
    this.leaving = false;
    const map = generateDungeon(GameState.data.dungeon.seed, this.floor);
    this.cameras.main.setBackgroundColor("#1a1210");

    this.walls = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();
    this.chests = this.physics.add.staticGroup();

    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const px = x * TILE + TILE / 2;
        const py = y * TILE + TILE / 2;
        if (map.tiles[y]![x] === 1) {
          this.add
            .image(px, py, "tile-canyon")
            .setDisplaySize(TILE, TILE)
            .setAlpha(0.95);
        } else {
          const wall = this.walls
            .create(px, py, "tile-wall")
            .setDisplaySize(TILE, TILE)
            .refreshBody();
          void wall;
        }
      }
    }

    this.exit = this.physics.add.staticImage(
      map.exit.x * TILE + TILE / 2,
      map.exit.y * TILE + TILE / 2,
      "exit",
    );
    this.exit.setDisplaySize(28, 28).refreshBody();
    this.add
      .text(this.exit.x, this.exit.y - 20, "EXIT", {
        fontSize: "11px",
        color: "#d8ffe8",
        backgroundColor: "#00000088",
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5);

    for (const c of map.chests) {
      const chest = this.chests
        .create(c.x * TILE + TILE / 2, c.y * TILE + TILE / 2, "chest")
        .setDisplaySize(22, 22)
        .refreshBody();
      chest.setData("opened", false);
    }

    for (const e of map.enemies) {
      const isBandit = (e.x + e.y + this.floor) % 3 === 0;
      const key = isBandit ? "enemy-bandit" : "enemy-coyote";
      const enemy = this.enemies.create(
        e.x * TILE + TILE / 2,
        e.y * TILE + TILE / 2,
        key,
      ) as Phaser.Physics.Arcade.Sprite;
      enemy.setDisplaySize(26, 26);
      enemy.setData("hp", isBandit ? 20 + this.floor * 3 : 12 + this.floor * 2);
      enemy.setData("dmg", isBandit ? 8 + Math.floor(this.floor / 2) : 5 + Math.floor(this.floor / 3));
      enemy.setData("kind", isBandit ? "bandit" : "coyote");
      enemy.setData("isBoss", false);
      enemy.setCollideWorldBounds(true);
    }

    if (this.milestone && map.boss) {
      this.spawnBoss(map.boss.x, map.boss.y, this.milestone);
    }

    this.player = new Player(
      this,
      map.start.x * TILE + TILE / 2,
      map.start.y * TILE + TILE / 2,
    );

    const worldW = map.width * TILE;
    const worldH = map.height * TILE;
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);

    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.enemies);

    this.physics.add.overlap(this.player, this.enemies, (_p, obj) => {
      const enemy = obj as Phaser.Physics.Arcade.Sprite;
      if (!enemy.active || this.leaving) return;
      const dead = this.player.tryHurt(
        enemy.getData("dmg") as number,
        this.time.now,
      );
      this.hud.refresh();
      if (dead) {
        this.leaving = true;
        this.hud.flash("You collapsed… waking in town.");
        GameState.data.hp = Math.max(20, Math.floor(GameState.data.maxHp * 0.35));
        GameState.save();
        this.time.delayedCall(700, () => {
          this.controls.destroy();
          this.scene.start("Town");
        });
      }
    });

    this.controls = new TouchControls(this);
    const goalBit = this.milestone
      ? ` · BOSS: ${this.milestone.boss.name}`
      : ` · ${GameState.depthGoalText()}`;
    this.idleHint = `Canyon floor ${this.floor}${goalBit} · A to strike / open chests`;
    this.hud = new Hud(this, this.idleHint);

    if (GameState.hasBenefit("dungeonHint")) {
      this.hintArrow = this.add
        .triangle(0, 0, 0, 12, 20, 0, 0, -12, 0x5ad4a0, 0.85)
        .setScrollFactor(0)
        .setDepth(950);
      this.hintArrow.setPosition(this.scale.width - 40, 70);
    }

    // Milestone flash last so it isn't overwritten by the watchtower tip
    if (this.milestone) {
      const first = GameState.canClaimMilestone(this.floor);
      this.hud.flash(
        first
          ? `Milestone! Defeat ${this.milestone.boss.name}, then EXIT for the relic cache.`
          : `${this.milestone.boss.name} again — beat them to clear this floor.`,
      );
    } else if (GameState.hasBenefit("dungeonHint")) {
      this.hud.flash("Watchtower tip: arrow points toward the exit.");
    }

    // Escape hatch back to town without clearing
    const flee = this.add
      .text(12, this.scale.height - 160, "FLEE", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#f0d9b5",
        backgroundColor: "#000000aa",
        padding: { x: 10, y: 8 },
      })
      .setScrollFactor(0)
      .setDepth(1001)
      .setInteractive({ useHandCursor: true });
    flee.on("pointerdown", () => {
      if (this.leaving) return;
      this.leaving = true;
      this.controls.destroy();
      this.scene.start("Town");
    });
  }

  private spawnBoss(tx: number, ty: number, milestone: MilestoneDef): void {
    const b = milestone.boss;
    const enemy = this.enemies.create(
      tx * TILE + TILE / 2,
      ty * TILE + TILE / 2,
      b.texture,
    ) as Phaser.Physics.Arcade.Sprite;
    enemy.setDisplaySize(b.size, b.size);
    enemy.setData("hp", b.hp + this.floor * 4);
    enemy.setData("dmg", b.dmg);
    enemy.setData("kind", "boss");
    enemy.setData("isBoss", true);
    enemy.setData("bossSpeed", b.speed);
    enemy.setData("bossName", b.name);
    enemy.setCollideWorldBounds(true);
    this.bossAlive = true;

    // Follows the boss in update() — a static label at spawn looked broken
    this.bossLabel = this.add
      .text(enemy.x, enemy.y - b.size / 2 - 10, b.name, {
        fontSize: "12px",
        color: "#ffd28a",
        backgroundColor: "#000000aa",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(12);
  }

  update(_t: number, dt: number): void {
    if (!this.player.active || this.leaving) return;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.player.move(this.controls.getMoveVector(), 155);
    this.hud.refresh();
    this.chasePlayer();
    this.updateHintArrow();
    this.updateBossLabel();

    const nearExit =
      Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.exit.x,
        this.exit.y,
      ) < 42;

    const canOverwriteHint = this.time.now >= this.hintHoldUntil;

    if (nearExit) {
      if (this.bossAlive) {
        if (canOverwriteHint) {
          this.hud.setHint(
            `Defeat ${this.milestone?.boss.name ?? "the boss"} before the EXIT opens`,
          );
        }
        // Still allow combat / chests near exit while boss lives
      } else {
        if (canOverwriteHint) {
          this.hud.setHint(
            this.milestone
              ? "Press A to claim milestone & return richer"
              : "Press A to clear floor & return richer",
          );
        }
        if (this.controls.consumeAction()) {
          this.clearFloor();
        }
        return;
      }
    } else if (canOverwriteHint && (!this.bossAlive || !this.milestone)) {
      // Restore standing floor/boss line when you walk away from EXIT
      this.hud.setHint(this.idleHint);
    }

    // Prefer swinging at a live boss over opening a chest under its feet
    let nearBoss: Phaser.Physics.Arcade.Sprite | null = null;
    this.enemies.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (!s.active || !s.getData("isBoss")) return true;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
      if (d < 52) nearBoss = s;
      return true;
    });

    let nearChest: Phaser.Physics.Arcade.Sprite | null = null;
    this.chests.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (s.getData("opened")) return true;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
      if (d < 40) nearChest = s;
      return true;
    });

    if (this.controls.consumeAction()) {
      if (nearBoss && this.attackCooldown <= 0) {
        this.swingAttack();
      } else if (nearChest && !nearBoss) {
        this.openChest(nearChest);
      } else if (this.attackCooldown <= 0) {
        this.swingAttack();
      }
    }
  }

  private updateBossLabel(): void {
    if (!this.bossLabel) return;
    let boss: Phaser.Physics.Arcade.Sprite | null = null;
    this.enemies.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (s.active && s.getData("isBoss")) boss = s;
      return true;
    });
    if (!boss) {
      this.bossLabel.destroy();
      this.bossLabel = undefined;
      return;
    }
    const b = boss as Phaser.Physics.Arcade.Sprite;
    const size = (this.milestone?.boss.size ?? 36) / 2;
    this.bossLabel.setPosition(b.x, b.y - size - 10);
  }

  private chasePlayer(): void {
    this.enemies.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active) return true;
      const dist = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
      const isBoss = Boolean(e.getData("isBoss"));
      const aggro = isBoss ? 280 : 200;
      if (dist < aggro) {
        const speed = isBoss
          ? (e.getData("bossSpeed") as number)
          : 48 + this.floor * 3;
        this.physics.moveToObject(e, this.player, speed);
      } else {
        e.setVelocity(0, 0);
      }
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

  private swingAttack(): void {
    this.attackCooldown = 280;
    const reach = 46;
    const dmg = GameState.playerDamage();
    // Visual swipe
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
      if (!e.active) return true;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.x, e.y);
      if (d <= reach) {
        const hp = (e.getData("hp") as number) - dmg;
        e.setData("hp", hp);
        e.setTintFill(0xffffff);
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
      const name = (e.getData("bossName") as string) || "Boss";
      const loot: Partial<Record<MaterialId, number>> = {
        relics: 1,
        ore: 1,
        scrap: 1,
      };
      const gained = GameState.gainMaterials(loot);
      const parts = (Object.keys(gained) as MaterialId[])
        .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
        .join(" ");
      if (this.bossLabel) {
        this.bossLabel.destroy();
        this.bossLabel = undefined;
      }
      // Brief second wind so the walk to EXIT isn't a coin-flip after a long fight
      const heal = 20;
      GameState.data.hp = Math.min(
        GameState.data.maxHp,
        GameState.data.hp + heal,
      );
      GameState.save();
      this.hud.refresh();
      this.hintHoldUntil = this.time.now + 1600;
      this.hud.flash(
        `${name} down! ${parts || ""} +${heal} HP → EXIT is open.`.trim(),
      );
      e.destroy();
      return;
    }

    const loot =
      kind === "bandit"
        ? ({ ore: 1, scrap: 1, relics: Math.random() < 0.15 ? 1 : 0 } as Partial<
            Record<MaterialId, number>
          >)
        : ({ hide: 1, herbs: Math.random() < 0.4 ? 1 : 0 } as Partial<
            Record<MaterialId, number>
          >);
    const gained = GameState.gainMaterials(loot);
    const parts = (Object.keys(gained) as MaterialId[])
      .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
      .join(" ");
    if (parts) this.hud.flash(parts);
    e.destroy();
  }

  private openChest(chest: Phaser.Physics.Arcade.Sprite): void {
    chest.setData("opened", true);
    chest.setTint(0x555555);
    const loot: Partial<Record<MaterialId, number>> = {
      wood: 1 + Math.floor(Math.random() * 2),
      ore: 1 + Math.floor(Math.random() * 2),
      scrap: Math.random() < 0.5 ? 2 : 1,
    };
    if (Math.random() < 0.25 + this.floor * 0.05) loot.relics = 1;
    const gained = GameState.gainMaterials(loot);
    const parts = (Object.keys(gained) as MaterialId[])
      .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
      .join(" ");
    this.hud.flash(parts || "Chest empty — pack full?");
  }

  private clearFloor(): void {
    this.leaving = true;

    let clearLoot: Partial<Record<MaterialId, number>>;
    let banner: string;

    if (this.milestone) {
      const result = GameState.milestoneClearLoot(this.floor);
      clearLoot = result.loot;
      banner = result.firstClear
        ? `Milestone claimed! ${result.title}`
        : `Floor ${this.floor} cleared again`;
    } else {
      // Normal floors: light clear bonus (milestones own the big relic beats)
      clearLoot = {
        ore: 1,
        scrap: 1,
      };
      banner = `Floor ${this.floor} cleared!`;
    }

    const gained = GameState.gainMaterials(clearLoot);
    const parts = (Object.keys(gained) as MaterialId[])
      .map((k) => `+${gained[k]} ${MATERIALS[k].name}`)
      .join(" ");
    GameState.markFloorCleared(this.floor);
    this.hud.flash(
      `${banner}${parts ? ` ${parts}` : ""} Heading home.`,
    );
    this.time.delayedCall(900, () => {
      this.controls.destroy();
      this.scene.start("Town");
    });
  }
}
