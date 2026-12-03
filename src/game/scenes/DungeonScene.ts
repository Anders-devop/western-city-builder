/**
 * Generative canyon dungeon: melee combat, chests, floor exit.
 * Seed comes from save so floors are reproducible per run.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { MATERIALS, type MaterialId } from "../data/materials";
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
  private hintArrow?: Phaser.GameObjects.Triangle;
  private attackCooldown = 0;

  constructor() {
    super("Dungeon");
  }

  create(): void {
    this.floor = GameState.data.dungeon.currentFloor;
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
      enemy.setCollideWorldBounds(true);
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
      if (!enemy.active) return;
      const dead = this.player.tryHurt(
        enemy.getData("dmg") as number,
        this.time.now,
      );
      this.hud.refresh();
      if (dead) {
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
    this.hud = new Hud(
      this,
      `Canyon floor ${this.floor} · A to strike / open chests · find EXIT`,
    );

    if (GameState.hasBenefit("dungeonHint")) {
      this.hintArrow = this.add
        .triangle(0, 0, 0, 12, 20, 0, 0, -12, 0x5ad4a0, 0.85)
        .setScrollFactor(0)
        .setDepth(950);
      this.hintArrow.setPosition(this.scale.width - 40, 70);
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
      this.controls.destroy();
      this.scene.start("Town");
    });
  }

  update(_t: number, dt: number): void {
    if (!this.player.active) return;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.player.move(this.controls.getMoveVector(), 155);
    this.hud.refresh();
    this.chasePlayer();
    this.updateHintArrow();

    const nearExit =
      Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.exit.x,
        this.exit.y,
      ) < 42;

    if (nearExit) {
      this.hud.setHint("Press A to clear floor & return richer");
      if (this.controls.consumeAction()) {
        this.clearFloor();
      }
      return;
    }

    // Chest open
    let nearChest: Phaser.Physics.Arcade.Sprite | null = null;
    this.chests.children.each((c) => {
      const s = c as Phaser.Physics.Arcade.Sprite;
      if (s.getData("opened")) return true;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
      if (d < 40) nearChest = s;
      return true;
    });

    if (this.controls.consumeAction()) {
      if (nearChest) {
        this.openChest(nearChest);
      } else if (this.attackCooldown <= 0) {
        this.swingAttack();
      }
    }
  }

  private chasePlayer(): void {
    this.enemies.children.each((c) => {
      const e = c as Phaser.Physics.Arcade.Sprite;
      if (!e.active) return true;
      const dist = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
      if (dist < 200) {
        this.physics.moveToObject(e, this.player, 48 + this.floor * 3);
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
        this.time.delayedCall(80, () => e.clearTint());
        if (hp <= 0) this.killEnemy(e);
      }
      return true;
    });
  }

  private killEnemy(e: Phaser.Physics.Arcade.Sprite): void {
    const kind = e.getData("kind") as string;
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
    // Bonus for clearing
    GameState.gainMaterials({
      ore: 1,
      scrap: 1,
      relics: this.floor % 3 === 0 ? 1 : 0,
    });
    GameState.markFloorCleared(this.floor);
    this.hud.flash(`Floor ${this.floor} cleared! Heading home.`);
    this.time.delayedCall(500, () => {
      this.controls.destroy();
      this.scene.start("Town");
    });
  }
}
