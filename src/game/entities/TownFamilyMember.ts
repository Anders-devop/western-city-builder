/**
 * One member of a resident family (spouse or kid). Placement comes from
 * systems/families.ts; this class only walks, idles and plays.
 *  - yard: wander near the cabin.
 *  - site: spouse stands on site and helps (small squash bob); kids run about nearby.
 *  - hidden: sprite hidden, no movement.
 */
import Phaser from "phaser";
import { attachWalkAnim } from "../art/jrpgArt";
import { TILE } from "../data/townGrid";
import {
  OutdoorGridStepper,
  registerTownActor,
} from "../systems/outdoorGridStep";
import { isTownWanderTile } from "../systems/townWalkability";
import {
  familyTilesAround,
  type FamilyPlace,
  type TileXY,
} from "../systems/families";

export type FamilyRole = "spouse" | "kid";

export interface FamilyMemberOpts {
  name: string;
  role: FamilyRole;
  textureKey: string;
  tint?: number;
  lines: string[];
}

export interface FamilyAnchor {
  gx: number;
  gy: number;
  w: number;
  h: number;
}

const SPEED: Record<FamilyRole, number> = { spouse: 30, kid: 52 };
const RADIUS: Record<FamilyRole, number> = { spouse: 1, kid: 2 };
const IDLE_MS: Record<FamilyRole, [number, number]> = {
  spouse: [1800, 3200],
  // Kids barely pause: they run between their playmate and the yard
  kid: [120, 420],
};
/** Chance a kid runs toward its playmate instead of a random spot. */
const PLAY_CHANCE = 0.75;

export class TownFamilyMember {
  readonly sprite: Phaser.GameObjects.Image;
  readonly name: string;
  readonly role: FamilyRole;
  readonly lines: string[];
  private place: FamilyPlace = "hidden";
  private anchor: FamilyAnchor | null = null;
  private stepper: OutdoorGridStepper;
  private waiting = true;
  private idleUntil = 0;
  private helpTween: Phaser.Tweens.Tween | null = null;
  private playmate: TownFamilyMember | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    opts: FamilyMemberOpts,
    startGx: number,
    startGy: number,
  ) {
    this.name = opts.name;
    this.role = opts.role;
    this.lines = opts.lines;
    const kid = opts.role === "kid";
    this.sprite = scene.add
      .image((startGx + 0.5) * TILE, (startGy + 0.5) * TILE, opts.textureKey)
      .setDisplaySize(kid ? 26 : 40, kid ? 38 : 52)
      .setDepth(7)
      .setVisible(false);
    if (opts.tint != null) this.sprite.setTint(opts.tint);
    attachWalkAnim(scene, this.sprite, opts.textureKey);
    this.stepper = new OutdoorGridStepper(startGx, startGy);
    registerTownActor(this.sprite, "npc");
  }

  /** Sibling (or the spouse for an only child) this kid plays with. */
  setPlaymate(m: TownFamilyMember | null): void {
    this.playmate = m;
  }

  tileX(): number {
    return Math.floor(this.sprite.x / TILE);
  }

  tileY(): number {
    return Math.floor(this.sprite.y / TILE);
  }

  isVisible(): boolean {
    return this.sprite.visible;
  }

  /** Chebyshev <= 1 from the player tile, only while outside. */
  isNear(px: number, py: number): boolean {
    if (this.place === "hidden") return false;
    const pgx = Math.floor(px / TILE);
    const pgy = Math.floor(py / TILE);
    const gx = Math.floor(this.sprite.x / TILE);
    const gy = Math.floor(this.sprite.y / TILE);
    return Math.max(Math.abs(pgx - gx), Math.abs(pgy - gy)) <= 1;
  }

  /** Move the member to a placement. Teleports to the anchor when the place changes. */
  setPlace(place: FamilyPlace, anchor: FamilyAnchor | null): void {
    const changed =
      place !== this.place ||
      anchor?.gx !== this.anchor?.gx ||
      anchor?.gy !== this.anchor?.gy;
    this.place = place;
    this.anchor = anchor;
    if (place === "hidden" || !anchor) {
      this.hide();
      return;
    }
    if (!changed && this.sprite.visible) return;
    const options = this.spotNear(anchor);
    const spot = options[Math.floor(Math.random() * options.length)];
    if (spot) {
      this.sprite.setPosition((spot.gx + 0.5) * TILE, (spot.gy + 0.5) * TILE);
      this.stepper = new OutdoorGridStepper(spot.gx, spot.gy);
    }
    this.sprite.setVisible(true);
    this.waiting = true;
    this.idleUntil = this.scene.time.now + 400;
    this.syncHelpTween();
  }

  update(time: number, delta: number): void {
    if (this.place === "hidden" || !this.anchor) return;
    this.stepper.ensureWalkableStand(this.sprite);
    // The spouse on site helps in place; nobody else wanders during the help beat.
    if (this.place === "site" && this.role === "spouse") return;

    if (!this.waiting) {
      const result = this.stepper.step(this.sprite, delta, SPEED[this.role]);
      if (result === "moving") return;
      this.waiting = true;
      const [lo, hi] = IDLE_MS[this.role];
      this.idleUntil = time + lo + Math.random() * (hi - lo);
      return;
    }
    if (time < this.idleUntil) return;

    const options = this.spotNear(this.anchor).filter(
      (t) => t.gx !== this.stepper.goalGx || t.gy !== this.stepper.goalGy,
    );
    const pick = this.pickPlaySpot(options) ?? options[Math.floor(Math.random() * options.length)];
    if (pick && this.stepper.setGoal(this.sprite, pick)) {
      this.waiting = false;
      return;
    }
    this.idleUntil = time + 500;
  }

  destroy(): void {
    this.helpTween?.remove();
    this.helpTween = null;
    this.sprite.destroy();
  }

  private hide(): void {
    this.sprite.setVisible(false);
    this.helpTween?.pause();
  }

  /** Spouse on site: gentle squash bob, like hammering. */
  private syncHelpTween(): void {
    const helping = this.place === "site" && this.role === "spouse";
    if (helping && !this.helpTween) {
      this.helpTween = this.scene.tweens.add({
        targets: this.sprite,
        scaleY: { from: 1, to: 0.93 },
        duration: 320,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    } else if (helping && this.helpTween) {
      this.helpTween.resume();
    } else if (!helping && this.helpTween) {
      this.helpTween.remove();
      this.helpTween = null;
      this.sprite.setScale(1, 1);
    }
  }

  /** Kids usually dash to a tile next to their playmate, so they keep moving together. */
  private pickPlaySpot(options: TileXY[]): TileXY | null {
    if (this.role !== "kid" || !this.playmate || !this.playmate.isVisible()) return null;
    if (Math.random() > PLAY_CHANCE) return null;
    const px = this.playmate.tileX();
    const py = this.playmate.tileY();
    // Nearest free tile to the playmate, but not the playmate's own tile
    const near = options
      .filter((t) => t.gx !== px || t.gy !== py)
      .sort(
        (a, b) =>
          Math.hypot(a.gx - px, a.gy - py) - Math.hypot(b.gx - px, b.gy - py),
      );
    const pool = near.slice(0, 3);
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private spotNear(anchor: FamilyAnchor): TileXY[] {
    const tiles = familyTilesAround(
      anchor.gx,
      anchor.gy,
      anchor.w,
      anchor.h,
      RADIUS[this.role],
      (x, y) => isTownWanderTile(x, y),
    );
    if (this.place === "site" && this.role === "spouse") {
      // Stand on the south edge, where the builder works
      const tx = anchor.gx + Math.floor(anchor.w / 2);
      const ty = anchor.gy + anchor.h;
      tiles.sort(
        (a, b) =>
          Math.hypot(a.gx - tx, a.gy - ty) - Math.hypot(b.gx - tx, b.gy - ty),
      );
      return tiles.slice(0, 1);
    }
    return tiles;
  }
}
