/**
 * Nearby forage zone — peaceful pickups (wood, herbs, hide, light scrap).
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
import { Hud } from "../ui/Hud";

const TILE = 40;
const MAP_W = 16;
const MAP_H = 12;

interface NodeSpec {
  x: number;
  y: number;
  mat: MaterialId;
  amount: number;
}

export class ForageScene extends Phaser.Scene {
  private player!: Player;
  private controls!: TouchControls;
  private hud!: Hud;
  private pickups!: Phaser.Physics.Arcade.Group;
  private homePortal!: Phaser.Physics.Arcade.Image;
  /** Pack size when the outing started — used for D2 firstForestReturn. */
  private entryPackTotal = 0;

  constructor() {
    super("Forage");
  }

  create(): void {
    // D2 coach #2 success: entering Forest
    GameState.markCoachForest();
    this.entryPackTotal = GameState.totalItems();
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

    this.add
      .text(this.scale.width / 2, 64, "Sagebrush Flats · Forage", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "15px",
        color: "#e8f0d0",
        backgroundColor: "#00000066",
        padding: { x: 8, y: 4 },
      })
      .setScrollFactor(0)
      .setOrigin(0.5)
      .setDepth(50);

    this.pickups = this.physics.add.group();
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
      const tag = this.add
        .text(spr.x, spr.y + 16, MATERIALS[n.mat].name[0]!, {
          fontSize: "11px",
          color: "#fff8e7",
          backgroundColor: "#00000088",
          padding: { x: 3, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(6);
      spr.setData("tag", tag);
    }

    this.homePortal = this.physics.add.staticImage(
      1.5 * TILE,
      1.5 * TILE,
      "exit",
    );
    this.homePortal.setDisplaySize(30, 30).refreshBody();
    this.add
      .text(this.homePortal.x, this.homePortal.y - 22, "TOWN", {
        fontSize: "12px",
        color: "#fff",
        backgroundColor: "#00000088",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5);

    this.player = new Player(this, 2.5 * TILE, 2.5 * TILE);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.player.setCollideWorldBounds(true);

    this.controls = new TouchControls(this);
    this.hud = new Hud(
      this,
      "Flats: wood/hide/herbs + light scrap · metal depth is Cave · Town NW",
    );

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

    this.physics.add.overlap(this.player, this.pickups, (_p, obj) => {
      this.collect(obj as Phaser.Physics.Arcade.Sprite);
    });
  }

  private spawnNodes(): NodeSpec[] {
    // Soft-cap vs Cave: no ore/relics. Scrap totals 3 so Campfire (1) + Stash (2)
    // clear in one trip; wood totals 10 for campfire+stash wood costs.
    const pool: Array<{ mat: MaterialId; amount: number }> = [
      { mat: "wood", amount: 2 },
      { mat: "wood", amount: 3 },
      { mat: "herbs", amount: 2 },
      { mat: "herbs", amount: 1 },
      { mat: "hide", amount: 1 },
      { mat: "hide", amount: 2 },
      { mat: "scrap", amount: 2 },
      { mat: "scrap", amount: 1 },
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

  private collect(spr: Phaser.Physics.Arcade.Sprite): void {
    if (!spr.active) return;
    const mat = spr.getData("mat") as MaterialId;
    const amount = spr.getData("amount") as number;
    const gained = GameState.gainMaterials({ [mat]: amount });
    const got = gained[mat] ?? 0;
    const tag = spr.getData("tag") as Phaser.GameObjects.Text | undefined;
    tag?.destroy();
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

  update(): void {
    this.player.move(this.controls.getMoveVector(), 170);
    this.hud.refresh();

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
        this.scene.start("Town");
      }
    } else {
      // Manual pickup assist for nearby node
      let nearest: Phaser.Physics.Arcade.Sprite | null = null;
      let best = 40;
      this.pickups.children.each((c) => {
        const s = c as Phaser.Physics.Arcade.Sprite;
        if (!s.active) return true;
        const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
        if (d < best) {
          best = d;
          nearest = s;
        }
        return true;
      });
      if (nearest && this.controls.consumeAction()) {
        this.collect(nearest);
      } else {
        this.controls.consumeAction();
      }
    }
  }
}
