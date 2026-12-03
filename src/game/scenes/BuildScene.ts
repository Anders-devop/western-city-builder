/**
 * Georama free placement: pick a catalog piece → ghost on the town grid → confirm.
 * Also: tap an already-placed piece to rotate it or relocate it (free, phone-first).
 *
 * Touch-first flow:
 * 1) Pick catalog OR tap a placed piece
 * 2) ROTATE (big button) before place / while editing
 * 3) PLACE new · or MOVE then CONFIRM for relocate
 *
 * Why a mini-grid here? Phone portrait can't show the full walkable town and a
 * long recipe list at once — this screen is the "dollhouse editor."
 */

import Phaser from "phaser";
import {
  BUILDINGS,
  PLACEABLE_LIST,
  ROADS,
  effectiveRecipe,
  getPlaceable,
  nextRotation,
  type BuildingId,
  type PlaceableId,
  type Rotation,
} from "../data/buildings";
import {
  isLureLockedBuilding,
  lotFootprint,
  lotSizeLabel,
  type LotSize,
} from "../data/lureRecipes";
import {
  MATERIALS,
  canAfford,
  formatMissingMaterials,
  type MaterialId,
} from "../data/materials";
import {
  MAP_H,
  MAP_W,
  footprintTiles,
  isBorder,
  isReservedPortal,
} from "../data/townGrid";
import { mountDebugPanel } from "../debug/DebugPanel";
import { GameState } from "../GameState";
import { focusLure } from "../systems/lureAdvisor";

/** Compact tile size so the full town fits in the build UI */
const GRID = 24;
const GRID_OX = 48;
/** Room for title + hint + lot size chips above the dollhouse grid */
const GRID_OY = 102;

const LOT_SIZES: LotSize[] = ["1x1", "2x1", "2x2"];

type EditKind = "building" | "road" | "lot";

interface EditingTarget {
  kind: EditKind;
  id: number;
  placeableId?: PlaceableId;
  lotSize?: LotSize;
}

/** Passed through scene.restart so keep-placing / edit selection survive a redraw. */
interface BuildResumeData {
  resumePlaceable?: PlaceableId;
  /** Enter Lot stake mode (sized empty footprint). */
  resumeLotStake?: boolean;
  resumeLotSize?: LotSize;
  resumeEdit?: EditingTarget;
  relocating?: boolean;
  ghostGx?: number;
  ghostGy?: number;
  ghostRotation?: Rotation;
  flash?: string;
}

export class BuildScene extends Phaser.Scene {
  /** Catalog pick for brand-new placement */
  private selected: PlaceableId | null = null;
  /** Lot stake mode — place a sized empty footprint (Lure B) */
  private lotStaking = false;
  private lotSize: LotSize = "2x2";
  /** Already-placed piece under edit / move */
  private editing: EditingTarget | null = null;
  /** True while dragging an existing piece to a new cell */
  private relocating = false;

  private ghostGx = 3;
  private ghostGy = 3;
  private ghostRotation: Rotation = 0;

  private status!: Phaser.GameObjects.Text;
  private ghostGfx!: Phaser.GameObjects.Graphics;
  private placeBtn!: Phaser.GameObjects.Text;
  private rotateBtn!: Phaser.GameObjects.Text;
  private moveBtn!: Phaser.GameObjects.Text;
  private cancelBtn!: Phaser.GameObjects.Text;
  private clearLotBtn!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private sizeChipTexts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super("Build");
  }

  create(data?: BuildResumeData): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor("#241910");

    // Phaser keeps class fields across scene.restart — always clear, then
    // re-apply only what the resume payload explicitly asks for.
    this.selected = null;
    this.lotStaking = false;
    this.lotSize = "2x2";
    this.editing = null;
    this.relocating = false;
    this.ghostGx = 3;
    this.ghostGy = 3;
    this.ghostRotation = 0;
    this.sizeChipTexts = [];

    this.add
      .rectangle(0, 0, width, height, 0x1a1410, 0.92)
      .setOrigin(0)
      .setScrollFactor(0);

    this.add
      .text(width / 2, 16, "Town Rebuild · Free placement", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "17px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5);

    this.hint = this.add
      .text(
        width / 2,
        36,
        "Pick below · Lot stake · or tap a placed piece / lot",
        {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "10px",
          color: "#a89070",
          align: "center",
          wordWrap: { width: width - 20 },
        },
      )
      .setOrigin(0.5);

    // Compact pack line — chips sit on the next row so they don't overlap mats
    this.add.text(12, 48, this.invLine(), {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "10px",
      color: "#e8d5b5",
      wordWrap: { width: width - 24 },
    });

    // Size chips for Lot stake (under header Board strip — not over the grid)
    this.drawSizeChips(width);

    // Restore edit/place selection before drawing so strokes match state
    if (data?.resumeEdit) {
      this.editing = data.resumeEdit;
      this.relocating = !!data.relocating;
      this.selected = null;
      this.lotStaking = data.resumeEdit.kind === "lot";
      if (data.resumeEdit.lotSize) this.lotSize = data.resumeEdit.lotSize;
      if (typeof data.ghostGx === "number") this.ghostGx = data.ghostGx;
      if (typeof data.ghostGy === "number") this.ghostGy = data.ghostGy;
      if (typeof data.ghostRotation === "number") {
        this.ghostRotation = data.ghostRotation;
      } else {
        this.syncGhostFromEdit();
      }
    } else if (data?.resumeLotStake) {
      this.lotStaking = true;
      this.lotSize = data.resumeLotSize ?? "2x2";
      if (typeof data.ghostGx === "number") this.ghostGx = data.ghostGx;
      if (typeof data.ghostGy === "number") this.ghostGy = data.ghostGy;
      if (typeof data.ghostRotation === "number") {
        this.ghostRotation = data.ghostRotation;
      }
    } else if (data?.resumePlaceable) {
      const def = getPlaceable(data.resumePlaceable);
      const locked =
        def.kind === "building" && isLureLockedBuilding(def.id as BuildingId);
      const stillOk =
        !locked &&
        (!def.unique || !GameState.ownedBuildings().includes(def.id as never));
      if (stillOk) {
        this.selected = data.resumePlaceable;
        if (typeof data.ghostGx === "number") this.ghostGx = data.ghostGx;
        if (typeof data.ghostGy === "number") this.ghostGy = data.ghostGy;
        if (typeof data.ghostRotation === "number") {
          this.ghostRotation = data.ghostRotation;
        }
      }
    }

    this.drawTownGrid();
    this.ghostGfx = this.add.graphics().setDepth(20);
    this.drawExistingPieces();

    const gridBottom = GRID_OY + MAP_H * GRID;
    this.status = this.add
      .text(width / 2, gridBottom + 4, "Select a building or road below", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#c4a574",
        align: "center",
        wordWrap: { width: width - 32 },
        backgroundColor: "#00000088",
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 0);

    // Phone action row: ROTATE · PLACE/CONFIRM · MOVE — large tap targets
    const btnY = gridBottom + 48;
    this.rotateBtn = this.makeActionBtn(width * 0.18, btnY, "ROTATE", "#4a3a28");
    this.placeBtn = this.makeActionBtn(width * 0.5, btnY, "PLACE", "#3a5a28");
    this.moveBtn = this.makeActionBtn(width * 0.82, btnY, "MOVE", "#2a4a5a");
    // Sit beside BACK-ish strip, not over the catalog (playtest overlap)
    this.cancelBtn = this.makeActionBtn(
      width * 0.18,
      btnY + 38,
      "CANCEL",
      "#5a3a22",
    );
    this.cancelBtn.setVisible(false);
    this.clearLotBtn = this.makeActionBtn(
      width * 0.55,
      btnY + 38,
      "CLEAR stake",
      "#6b2020",
    );
    this.clearLotBtn.setVisible(false);

    this.rotateBtn.on("pointerdown", () => this.tryRotate());
    this.placeBtn.on("pointerdown", () => this.tryConfirm());
    this.moveBtn.on("pointerdown", () => this.beginRelocate());
    this.cancelBtn.on("pointerdown", () => this.cancelEdit());
    this.clearLotBtn.on("pointerdown", () => this.clearSelectedLot());

    // Extra gap so CANCEL (btnY+38) does not cover the first catalog row
    this.drawCatalog(gridBottom + 108);

    const back = this.add
      .text(width / 2, height - 22, "← BACK TO TOWN", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#fff8e7",
        backgroundColor: "#5a3a22",
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    back.on("pointerdown", () => this.scene.start("Town"));

    // Tap grid: move ghost, or select a placed piece when idle
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const gx = Math.floor((p.x - GRID_OX) / GRID);
      const gy = Math.floor((p.y - GRID_OY) / GRID);
      if (gx < 0 || gy < 0 || gx >= MAP_W || gy >= MAP_H) return;
      if (p.y > gridBottom) return;

      if (this.selected || this.lotStaking || this.relocating) {
        this.ghostGx = gx;
        this.ghostGy = gy;
        this.refreshGhost();
        return;
      }

      if (this.editing) {
        const hit = this.hitExisting(gx, gy);
        if (hit) this.selectExisting(hit);
        return;
      }

      const hit = this.hitExisting(gx, gy);
      if (hit) this.selectExisting(hit);
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE).on("down", () =>
        this.tryConfirm(),
      );
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.A).on("down", () =>
        this.tryConfirm(),
      );
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.R).on("down", () =>
        this.tryRotate(),
      );
    }

    if (this.editing) {
      const label =
        this.editing.kind === "lot"
          ? `Lot ${lotSizeLabel(this.editing.lotSize ?? this.lotSize)}`
          : getPlaceable(this.editing.placeableId!).name;
      this.hint.setText(
        this.relocating
          ? "Relocate · tap grid · CONFIRM (free, no mats)"
          : this.editing.kind === "lot"
            ? "Editing lot · ROTATE / MOVE / CLEAR stake"
            : "Editing placed piece · ROTATE / MOVE / CANCEL",
      );
      if (!data?.flash) {
        this.status.setText(
          this.relocating
            ? `Moving ${label}: tap a new tile, ROTATE, then CONFIRM.`
            : `${label}: ROTATE in place, or MOVE to a new tile (free).`,
        );
      }
    } else if (this.lotStaking) {
      this.hint.setText("Lot stake · pick size · ROTATE · PLACE stake");
    } else if (this.selected) {
      this.hint.setText("Placing new · ROTATE · PLACE / A");
    }

    this.highlightCatalog();
    this.refreshSizeChips();
    this.refreshActionButtons();
    this.refreshGhost();

    if (data?.flash) {
      this.status.setText(data.flash);
      this.status.setColor("#a8c090");
    }

    // Removable DEBUG cheats — delete DebugPanel.ts + this call to remove
    mountDebugPanel(this, {
      onFlash: (msg) => {
        this.status.setText(msg);
        this.status.setColor("#ffe0a0");
      },
    });
  }

  private makeActionBtn(
    x: number,
    y: number,
    label: string,
    bg: string,
  ): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, label, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#fff8e7",
        backgroundColor: bg,
        padding: { x: 14, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .setAlpha(0.4);
  }

  private invLine(): string {
    const inv = GameState.data.inventory;
    const bits = (Object.keys(MATERIALS) as MaterialId[])
      .map((k) => `${MATERIALS[k].name} ${inv[k]}`)
      .join(" · ");
    return `Materials: ${bits}`;
  }

  private drawSizeChips(width: number): void {
    // Sit below the materials line (y≈48–58) and above GRID_OY
    const y = 78;
    this.add
      .text(10, y, "Lot", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#a89070",
      })
      .setOrigin(0, 0.5);

    LOT_SIZES.forEach((size, i) => {
      const x = 48 + i * 70;
      const chip = this.add
        .text(x, y, lotSizeLabel(size), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#f0d9b5",
          backgroundColor: "#2a2118",
          padding: { x: 12, y: 7 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      chip.setData("lotSize", size);
      chip.on("pointerdown", () => {
        this.lotSize = size;
        if (this.lotStaking || this.editing?.kind === "lot") {
          this.refreshSizeChips();
          this.refreshGhost();
        } else {
          // Enter stake mode with this size
          this.scene.restart({
            resumeLotStake: true,
            resumeLotSize: size,
            ghostGx: this.ghostGx,
            ghostGy: this.ghostGy,
            ghostRotation: 0,
            flash: `Lot stake ${lotSizeLabel(size)} — tap grid, then PLACE stake.`,
          } satisfies BuildResumeData);
        }
      });
      this.sizeChipTexts.push(chip);
    });
    void width;
  }

  private refreshSizeChips(): void {
    for (const chip of this.sizeChipTexts) {
      const size = chip.getData("lotSize") as LotSize;
      const selected =
        size === this.lotSize &&
        (this.lotStaking || this.editing?.kind === "lot");
      chip.setStyle({
        color: selected ? "#fff8e7" : "#f0d9b5",
        backgroundColor: selected ? "#6b4a28" : "#2a2118",
      });
      if (selected) {
        chip.setStroke("#c4893a", 2);
      } else {
        chip.setStroke("#00000000", 0);
      }
    }
  }

  private syncGhostFromEdit(): void {
    if (!this.editing) return;
    if (this.editing.kind === "lot") {
      const live = GameState.data.lots.find((l) => l.id === this.editing!.id);
      if (!live) return;
      this.ghostGx = live.gx;
      this.ghostGy = live.gy;
      this.ghostRotation = live.rotation;
      this.lotSize = live.size;
      return;
    }
    const live =
      this.editing.kind === "building"
        ? GameState.data.placements.find((p) => p.id === this.editing!.id)
        : GameState.data.roads.find((r) => r.id === this.editing!.id);
    if (!live) return;
    this.ghostGx = live.gx;
    this.ghostGy = live.gy;
    this.ghostRotation = live.rotation;
  }

  private drawTownGrid(): void {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const px = GRID_OX + x * GRID + GRID / 2;
        const py = GRID_OY + y * GRID + GRID / 2;
        let color = (x + y) % 2 === 0 ? 0xb89a6a : 0x8a6e45;
        if (isBorder(x, y)) color = 0x3d2a1a;
        if (isReservedPortal(x, y)) color = 0xd4a017;
        this.add
          .rectangle(px, py, GRID - 1, GRID - 1, color, 1)
          .setStrokeStyle(1, 0x000000, 0.2);
      }
    }
  }

  private roadGlyph(variant: "straight" | "corner", rotation: Rotation): string {
    if (variant === "corner") {
      if (rotation === 90) return "⌝";
      if (rotation === 180) return "⌞";
      if (rotation === 270) return "⌟";
      return "⌜";
    }
    return rotation === 90 || rotation === 270 ? "║" : "═";
  }

  private drawExistingPieces(): void {
    // Lots under buildings — dashed accent outline + corner nails (Build only)
    for (const lot of GameState.data.lots) {
      const { w, h } = lotFootprint(lot.size, lot.rotation);
      const cx = GRID_OX + (lot.gx + w / 2) * GRID;
      const cy = GRID_OY + (lot.gy + h / 2) * GRID;
      const selected =
        this.editing?.kind === "lot" && this.editing.id === lot.id;
      if (selected && this.relocating) continue;
      this.add
        .rectangle(cx, cy, w * GRID - 3, h * GRID - 3, 0x2a2118, 0.35)
        .setStrokeStyle(selected ? 3 : 2, selected ? 0xffe08a : 0xc4893a);
      // Corner nails (edit context only)
      const left = GRID_OX + lot.gx * GRID + 3;
      const top = GRID_OY + lot.gy * GRID + 3;
      const right = GRID_OX + (lot.gx + w) * GRID - 3;
      const bottom = GRID_OY + (lot.gy + h) * GRID - 3;
      for (const [nx, ny] of [
        [left, top],
        [right, top],
        [left, bottom],
        [right, bottom],
      ] as const) {
        this.add.circle(nx, ny, 2, 0xc4893a, 0.95);
      }
      if (lot.reservedFor) {
        const def = BUILDINGS[lot.reservedFor];
        this.add
          .rectangle(cx, cy, w * GRID - 10, h * GRID - 10, def.color, 0.45)
          .setStrokeStyle(1, def.color, 0.6);
      }
    }

    for (const road of GameState.data.roads) {
      const def = ROADS[road.roadId];
      const px = GRID_OX + road.gx * GRID + GRID / 2;
      const py = GRID_OY + road.gy * GRID + GRID / 2;
      const selected =
        this.editing?.kind === "road" && this.editing.id === road.id;
      // While relocating, hide the old road so the ghost is the source of truth
      if (selected && this.relocating) continue;
      this.add
        .rectangle(px, py, GRID - 3, GRID - 3, def.color, 0.95)
        .setStrokeStyle(selected ? 3 : 0, 0xffe08a, 1);
      this.add
        .text(px, py, this.roadGlyph(def.variant, road.rotation), {
          fontSize: "11px",
          color: "#d4c4a0",
        })
        .setOrigin(0.5);
    }

    for (const p of GameState.data.placements) {
      const def = BUILDINGS[p.buildingId];
      const { w, h } = GameState.footprintFor(p.buildingId, p.rotation);
      const cx = GRID_OX + (p.gx + w / 2) * GRID;
      const cy = GRID_OY + (p.gy + h / 2) * GRID;
      const selected =
        this.editing?.kind === "building" && this.editing.id === p.id;
      if (selected && this.relocating) continue;
      this.add
        .rectangle(cx, cy, w * GRID - 3, h * GRID - 3, def.color, 1)
        .setStrokeStyle(selected ? 3 : 2, selected ? 0xffe08a : 0xf0d9b5);
      this.add
        .text(cx, cy, def.name.split(" ")[0]!, {
          fontSize: "8px",
          color: "#fff8e7",
          fontFamily: "Trebuchet MS, sans-serif",
          align: "center",
        })
        .setOrigin(0.5);
      if (p.rotation !== 0) {
        this.add
          .text(cx, cy - (h * GRID) / 2 + 6, `${p.rotation}°`, {
            fontSize: "7px",
            color: "#ffe08a",
            fontFamily: "Trebuchet MS, sans-serif",
          })
          .setOrigin(0.5);
      }
    }
  }

  private hitExisting(gx: number, gy: number): EditingTarget | null {
    const building = GameState.buildingAt(gx, gy);
    if (building) {
      return {
        kind: "building",
        id: building.id,
        placeableId: building.buildingId,
      };
    }
    const road = GameState.roadAt(gx, gy);
    if (road) {
      return { kind: "road", id: road.id, placeableId: road.roadId };
    }
    const lot = GameState.lotAt(gx, gy);
    if (lot) {
      return { kind: "lot", id: lot.id, lotSize: lot.size };
    }
    return null;
  }

  /** Select a placed piece and redraw so the gold stroke is reliable. */
  private selectExisting(target: EditingTarget): void {
    if (target.kind === "lot") {
      const live = GameState.data.lots.find((l) => l.id === target.id);
      if (!live) return;
      this.scene.restart({
        resumeEdit: target,
        relocating: false,
        ghostGx: live.gx,
        ghostGy: live.gy,
        ghostRotation: live.rotation,
        resumeLotSize: live.size,
        flash: `Lot ${lotSizeLabel(live.size)} selected — ROTATE, MOVE, or CLEAR.`,
      } satisfies BuildResumeData);
      return;
    }
    const live =
      target.kind === "building"
        ? GameState.data.placements.find((p) => p.id === target.id)
        : GameState.data.roads.find((r) => r.id === target.id);
    if (!live) return;
    const def = getPlaceable(target.placeableId!);
    this.scene.restart({
      resumeEdit: target,
      relocating: false,
      ghostGx: live.gx,
      ghostGy: live.gy,
      ghostRotation: live.rotation,
      flash: `${def.name} selected — ROTATE or MOVE.`,
    } satisfies BuildResumeData);
  }

  private beginRelocate(): void {
    if (!this.editing) {
      this.status.setColor("#e8a090");
      this.status.setText("Tap a placed building, road, or lot first.");
      return;
    }
    const label =
      this.editing.kind === "lot"
        ? `Lot ${lotSizeLabel(this.editing.lotSize ?? this.lotSize)}`
        : getPlaceable(this.editing.placeableId!).name;
    this.scene.restart({
      resumeEdit: this.editing,
      relocating: true,
      ghostGx: this.ghostGx,
      ghostGy: this.ghostGy,
      ghostRotation: this.ghostRotation,
      resumeLotSize: this.editing.lotSize ?? this.lotSize,
      flash: `Moving ${label}: tap a new tile, ROTATE, then CONFIRM.`,
    } satisfies BuildResumeData);
  }

  private cancelEdit(): void {
    const wasPlacing =
      (!!this.selected || this.lotStaking) && !this.editing;
    this.scene.restart({
      flash: wasPlacing ? "Placement cancelled." : "Edit cancelled.",
    } satisfies BuildResumeData);
  }

  private clearSelectedLot(): void {
    if (!this.editing || this.editing.kind !== "lot") return;
    const err = GameState.clearLot(this.editing.id);
    if (err) {
      this.status.setColor("#e8a090");
      this.status.setText(err);
      return;
    }
    this.scene.restart({
      flash: "Lot stake cleared.",
    } satisfies BuildResumeData);
  }

  private drawCatalog(startY: number): void {
    const { width } = this.scale;
    const owned = new Set(GameState.ownedBuildings());
    const hasTrade = GameState.hasBenefit("tradeDiscount");
    const colW = (width - 28) / 2;
    const rowH = 36;

    // Lot stake row first — free mode, not a building recipe
    {
      const x = 12;
      const y = startY;
      const selected = this.lotStaking && !this.editing;
      const bg = this.add
        .rectangle(x, y, colW * 2 + 4, rowH - 4, selected ? 0x6b4a28 : 0x3a2a1a, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(2, 0xc4893a)
        .setInteractive({ useHandCursor: true });
      this.add.text(x + 6, y + 2, "Lot stake", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#f0d9b5",
      });
      this.add.text(x + 6, y + 17, "Reserve ground for a neighbor · free", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "9px",
        color: "#a8c090",
      });
      bg.on("pointerdown", () => {
        this.scene.restart({
          resumeLotStake: true,
          resumeLotSize: this.lotSize,
          ghostGx: this.ghostGx,
          ghostGy: this.ghostGy,
          ghostRotation: 0,
          flash: `Lot stake ${lotSizeLabel(this.lotSize)} — tap grid, then PLACE stake.`,
        } satisfies BuildResumeData);
      });
      bg.setData("lotStake", true);
      bg.setData("catalog", true);
    }

    PLACEABLE_LIST.forEach((b, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2) + 1; // +1 for Lot stake row
      const x = 12 + col * (colW + 4);
      const y = startY + row * rowH;
      const recipe = effectiveRecipe(b, hasTrade);
      const recipeText = (Object.keys(recipe) as MaterialId[])
        .map((k) => `${recipe[k]}${MATERIALS[k].name[0]}`)
        .join(" ");
      const already = b.unique && owned.has(b.id as never);
      const lureLocked =
        b.kind === "building" &&
        isLureLockedBuilding(b.id) &&
        !already;
      const afford = canAfford(GameState.data.inventory, recipe);
      const bgColor =
        already || lureLocked
          ? 0x333333
          : this.selected === b.id
            ? 0x6b4a28
            : 0x3a2a1a;

      const bg = this.add
        .rectangle(x, y, colW, rowH - 4, bgColor, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(2, already || lureLocked ? 0x555555 : b.color)
        .setInteractive({ useHandCursor: !already });

      const fp = `${b.footprint.w}×${b.footprint.h}`;
      const title = already
        ? `${b.name} ✓`
        : lureLocked
          ? `${b.name} (lure)`
          : `${b.name} ${fp}`;

      this.add.text(x + 6, y + 2, title, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: already || lureLocked ? "#888" : "#f0d9b5",
      });
      const tip = lureLocked
        ? "Raised by barkeeper lure"
        : b.kind === "road"
          ? b.benefitText
          : b.benefitText.length > 28
            ? `${b.benefitText.slice(0, 26)}…`
            : b.benefitText;
      this.add.text(
        x + 6,
        y + 17,
        lureLocked ? tip : `${recipeText} · ${tip}`,
        {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "9px",
          color: lureLocked
            ? "#8a7060"
            : afford && !already
              ? "#a8c090"
              : "#8a7060",
          wordWrap: { width: colW - 14 },
        },
      );

      if (lureLocked) {
        bg.on("pointerdown", () => {
          this.status.setColor("#c4a574");
          this.status.setText(
            "Frontier Saloon is raised by the barkeeper — stake a 2×2 lot.",
          );
        });
      } else if (!already) {
        bg.on("pointerdown", () => {
          this.scene.restart({
            resumePlaceable: b.id,
            ghostGx: this.ghostGx,
            ghostGy: this.ghostGy,
            ghostRotation: 0,
            flash: `${b.name}: tap grid, ROTATE, then PLACE.`,
          } satisfies BuildResumeData);
        });
      }
      bg.setData("placeableId", b.id);
      bg.setData("catalog", true);
    });
  }

  private highlightCatalog(): void {
    this.children.each((child) => {
      if (
        child instanceof Phaser.GameObjects.Rectangle &&
        child.getData("catalog")
      ) {
        if (child.getData("lotStake")) {
          child.setFillStyle(
            this.lotStaking && !this.editing ? 0x6b4a28 : 0x3a2a1a,
            0.95,
          );
          return true;
        }
        const id = child.getData("placeableId") as PlaceableId;
        if (!id) return true;
        const def = getPlaceable(id);
        const owned =
          def.unique && GameState.ownedBuildings().includes(def.id as never);
        const lureLocked =
          def.kind === "building" &&
          isLureLockedBuilding(def.id) &&
          !owned;
        if (owned || lureLocked) child.setFillStyle(0x333333, 0.95);
        else if (id === this.selected) child.setFillStyle(0x6b4a28, 0.95);
        else child.setFillStyle(0x3a2a1a, 0.95);
      }
      return true;
    });
  }

  private activePlaceableId(): PlaceableId | null {
    if (this.selected) return this.selected;
    if (this.editing?.placeableId) return this.editing.placeableId;
    return null;
  }

  private placeOptions() {
    if (this.editing && this.editing.kind !== "lot" && (this.relocating || !this.selected)) {
      return this.editing.kind === "building"
        ? {
            rotation: this.ghostRotation,
            ignorePlacementId: this.editing.id,
          }
        : {
            rotation: this.ghostRotation,
            ignoreRoadId: this.editing.id,
          };
    }
    return { rotation: this.ghostRotation };
  }

  private refreshActionButtons(): void {
    const placing = !!this.selected || (this.lotStaking && !this.editing);
    const editing = !!this.editing && !this.relocating;
    const moving = !!this.editing && this.relocating;
    const editingLot = editing && this.editing?.kind === "lot";

    this.rotateBtn.setAlpha(placing || editing || moving ? 1 : 0.35);
    this.rotateBtn.setBackgroundColor(
      placing || editing || moving ? "#4a3a28" : "#2a2018",
    );

    this.clearLotBtn.setVisible(false);

    if (moving) {
      this.placeBtn.setText("CONFIRM");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor("#3a5a28");
      this.moveBtn.setVisible(false);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (editingLot) {
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(0.3);
      this.placeBtn.setBackgroundColor("#2a2018");
      this.moveBtn.setVisible(true).setAlpha(1);
      this.cancelBtn.setVisible(true).setAlpha(1);
      this.clearLotBtn.setVisible(true).setAlpha(1);
    } else if (editing) {
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(0.3);
      this.placeBtn.setBackgroundColor("#2a2018");
      this.moveBtn.setVisible(true).setAlpha(1);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (this.lotStaking) {
      this.placeBtn.setText("PLACE stake");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor("#3a5a28");
      this.moveBtn.setVisible(true).setAlpha(0.3);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (placing) {
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor("#3a5a28");
      this.moveBtn.setVisible(true).setAlpha(0.3);
      // Always offer a way out of placing mode (phone thumbs need CANCEL)
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else {
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(0.35);
      this.placeBtn.setBackgroundColor("#2a2018");
      this.moveBtn.setVisible(true).setAlpha(0.3);
      this.cancelBtn.setVisible(false);
    }
  }

  /**
   * Ghost colors:
   * - green = legal tile + can afford (or free relocate)
   * - amber = legal tile but can't afford
   * - red = illegal tile (fence / gate / overlap)
   * - gold outline when editing in place (no relocate yet)
   */
  private refreshGhost(): void {
    this.ghostGfx.clear();

    // Lot stake ghost (new stake or move lot)
    const lotMode =
      (this.lotStaking && !this.editing) ||
      (this.editing?.kind === "lot" && this.relocating);
    if (lotMode || (this.editing?.kind === "lot" && !this.relocating)) {
      const size =
        this.editing?.kind === "lot"
          ? (this.editing.lotSize ?? this.lotSize)
          : this.lotSize;
      const { w, h } = lotFootprint(size, this.ghostRotation);

      if (this.editing?.kind === "lot" && !this.relocating) {
        for (const t of footprintTiles(this.ghostGx, this.ghostGy, w, h)) {
          const px = GRID_OX + t.gx * GRID;
          const py = GRID_OY + t.gy * GRID;
          this.ghostGfx.lineStyle(2, 0xffe08a, 0.95);
          this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
        }
        return;
      }

      const ignoreId =
        this.editing?.kind === "lot" ? this.editing.id : undefined;
      const geomErr = GameState.canStakeLot(
        size,
        this.ghostGx,
        this.ghostGy,
        this.ghostRotation,
        ignoreId,
      );

      // Soft hint when lot is valid but too small for Barkeeper
      const focus = focusLure(0);
      const need2x2 =
        !geomErr &&
        focus &&
        focus.gapKind !== "done" &&
        (w < 2 || h < 2) &&
        focus.recipe.requiresLotSize === "2x2";

      let fill: number;
      let stroke: number;
      let statusColor: string;
      let statusText: string;
      if (geomErr) {
        fill = 0xb85c38;
        stroke = 0xe8a090;
        statusColor = "#e8a090";
        statusText = `Blocked — ${geomErr}`;
      } else if (need2x2) {
        fill = 0x6a5a48;
        stroke = 0xa89070;
        statusColor = "#a89070";
        statusText = `Fits ${lotSizeLabel(size)} — Barkeeper needs 2×2`;
      } else {
        fill = 0xc4893a;
        stroke = 0xe8a050;
        statusColor = "#c4a574";
        statusText = this.relocating
          ? `Move lot → (${this.ghostGx},${this.ghostGy}) · CONFIRM`
          : `Lot OK — PLACE stake (${lotSizeLabel(size)})`;
      }

      for (const t of footprintTiles(this.ghostGx, this.ghostGy, w, h)) {
        const px = GRID_OX + t.gx * GRID;
        const py = GRID_OY + t.gy * GRID;
        this.ghostGfx.fillStyle(fill, geomErr ? 0.3 : 0.25);
        this.ghostGfx.fillRect(px + 1, py + 1, GRID - 2, GRID - 2);
        this.ghostGfx.lineStyle(2, stroke, 0.95);
        this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
      }

      this.status.setColor(statusColor);
      this.status.setText(statusText);
      if (this.lotStaking || this.relocating) {
        this.placeBtn.setAlpha(geomErr ? 0.45 : 1);
        this.placeBtn.setBackgroundColor(geomErr ? "#5a3a22" : "#3a5a28");
      }
      return;
    }

    const placeableId = this.activePlaceableId();
    if (!placeableId) return;

    // Editing in place (not relocating): gold outline on current footprint
    if (this.editing && !this.relocating && !this.selected) {
      const { w, h } = GameState.footprintFor(
        placeableId,
        this.ghostRotation,
      );
      for (const t of footprintTiles(this.ghostGx, this.ghostGy, w, h)) {
        const px = GRID_OX + t.gx * GRID;
        const py = GRID_OY + t.gy * GRID;
        this.ghostGfx.lineStyle(2, 0xffe08a, 0.95);
        this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
      }
      return;
    }

    const def = getPlaceable(placeableId);
    const { w, h } = GameState.footprintFor(placeableId, this.ghostRotation);
    const opts = this.placeOptions();
    const geomErr = GameState.canPlace(
      placeableId,
      this.ghostGx,
      this.ghostGy,
      opts,
    );

    const freeMove = this.relocating;
    const recipe = effectiveRecipe(
      def,
      GameState.hasBenefit("tradeDiscount"),
    );
    const afford = freeMove || canAfford(GameState.data.inventory, recipe);
    const missing = formatMissingMaterials(GameState.data.inventory, recipe);

    let fill: number;
    let stroke: number;
    let statusColor: string;
    let statusText: string;
    const rotLabel = `${this.ghostRotation}°`;

    if (geomErr) {
      fill = 0xb85c38;
      stroke = 0xe8a090;
      statusColor = "#e8a090";
      statusText = `${def.name} (${rotLabel}): ${geomErr}`;
    } else if (!afford) {
      fill = 0xc4893a;
      stroke = 0xf0c060;
      statusColor = "#f0c060";
      statusText = missing
        ? `${def.name}: Can't afford — need ${missing}.`
        : `${def.name}: Can't afford — not enough materials.`;
    } else {
      fill = 0x5a8f4a;
      stroke = 0xa8c090;
      statusColor = "#c4a574";
      statusText = freeMove
        ? `Move ${def.name} → (${this.ghostGx},${this.ghostGy}) ${rotLabel} · CONFIRM`
        : `${def.name} at (${this.ghostGx},${this.ghostGy}) ${rotLabel} · PLACE / A`;
    }

    for (const t of footprintTiles(this.ghostGx, this.ghostGy, w, h)) {
      const px = GRID_OX + t.gx * GRID;
      const py = GRID_OY + t.gy * GRID;
      this.ghostGfx.fillStyle(fill, 0.45);
      this.ghostGfx.fillRect(px + 1, py + 1, GRID - 2, GRID - 2);
      this.ghostGfx.lineStyle(2, stroke, 0.95);
      this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
    }

    this.status.setColor(statusColor);
    this.status.setText(statusText);

    if (this.selected || this.relocating) {
      this.placeBtn.setAlpha(geomErr || !afford ? 0.45 : 1);
      this.placeBtn.setBackgroundColor(
        geomErr || !afford ? "#5a3a22" : "#3a5a28",
      );
    }
  }

  private tryRotate(): void {
    // New place / lot stake / relocate ghost: spin without committing
    if (this.selected || this.lotStaking || this.relocating) {
      this.ghostRotation = nextRotation(this.ghostRotation);
      this.refreshGhost();
      return;
    }

    // Edit in place: commit +90° if the new footprint fits
    if (this.editing) {
      const err =
        this.editing.kind === "lot"
          ? GameState.rotateLot(this.editing.id)
          : this.editing.kind === "building"
            ? GameState.rotateBuilding(this.editing.id)
            : GameState.rotateRoad(this.editing.id);
      if (err) {
        this.status.setColor("#e8a090");
        this.status.setText(err);
        this.tweens.add({
          targets: this.rotateBtn,
          alpha: 0.2,
          yoyo: true,
          duration: 90,
          repeat: 1,
        });
        return;
      }
      if (this.editing.kind === "lot") {
        const live = GameState.data.lots.find((l) => l.id === this.editing!.id);
        this.scene.restart({
          resumeEdit: this.editing,
          relocating: false,
          ghostGx: live?.gx ?? this.ghostGx,
          ghostGy: live?.gy ?? this.ghostGy,
          ghostRotation: live?.rotation ?? 0,
          resumeLotSize: live?.size ?? this.lotSize,
          flash: `Rotated lot to ${live?.rotation ?? 0}°.`,
        } satisfies BuildResumeData);
        return;
      }
      const live =
        this.editing.kind === "building"
          ? GameState.data.placements.find((p) => p.id === this.editing!.id)
          : GameState.data.roads.find((r) => r.id === this.editing!.id);
      const rot = live?.rotation ?? 0;
      const def = getPlaceable(this.editing.placeableId!);
      this.scene.restart({
        resumeEdit: this.editing,
        relocating: false,
        ghostGx: live?.gx ?? this.ghostGx,
        ghostGy: live?.gy ?? this.ghostGy,
        ghostRotation: rot,
        flash: `Rotated ${def.name} to ${rot}°.`,
      } satisfies BuildResumeData);
      return;
    }

    this.status.setColor("#e8a090");
    this.status.setText("Pick a catalog piece, Lot stake, or tap a placed one first.");
  }

  private tryConfirm(): void {
    if (this.editing && this.relocating) {
      const err =
        this.editing.kind === "lot"
          ? GameState.moveLot(
              this.editing.id,
              this.ghostGx,
              this.ghostGy,
              this.ghostRotation,
            )
          : this.editing.kind === "building"
            ? GameState.moveBuilding(
                this.editing.id,
                this.ghostGx,
                this.ghostGy,
                this.ghostRotation,
              )
            : GameState.moveRoad(
                this.editing.id,
                this.ghostGx,
                this.ghostGy,
                this.ghostRotation,
              );
      if (err) {
        this.refreshGhost();
        this.status.setColor("#e8a090");
        this.status.setText(err);
        this.tweens.add({
          targets: this.placeBtn,
          alpha: 0.2,
          yoyo: true,
          duration: 90,
          repeat: 1,
        });
        return;
      }
      const label =
        this.editing.kind === "lot"
          ? `Lot ${lotSizeLabel(this.editing.lotSize ?? this.lotSize)}`
          : getPlaceable(this.editing.placeableId!).name;
      // Stay on the piece as "selected" so the next rotate/move is one tap away
      this.scene.restart({
        resumeEdit: this.editing,
        relocating: false,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: this.ghostRotation,
        resumeLotSize: this.editing.lotSize ?? this.lotSize,
        flash: `Moved ${label} to (${this.ghostGx},${this.ghostGy}).`,
      } satisfies BuildResumeData);
      return;
    }

    // New lot stake
    if (this.lotStaking && !this.editing) {
      const err = GameState.stakeLot(
        this.lotSize,
        this.ghostGx,
        this.ghostGy,
        this.ghostRotation,
      );
      if (err) {
        this.refreshGhost();
        this.status.setColor("#e8a090");
        this.status.setText(err);
        this.tweens.add({
          targets: this.placeBtn,
          alpha: 0.2,
          yoyo: true,
          duration: 90,
          repeat: 1,
        });
        return;
      }
      this.scene.restart({
        resumeLotStake: true,
        resumeLotSize: this.lotSize,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: this.ghostRotation,
        flash: `Lot ${lotSizeLabel(this.lotSize)} staked! Ask Mae who might move in.`,
      } satisfies BuildResumeData);
      return;
    }

    if (!this.selected) {
      this.status.setColor("#e8a090");
      this.status.setText(
        this.editing
          ? "Tap MOVE to relocate, or ROTATE in place."
          : "Pick a building, road, or Lot stake first.",
      );
      return;
    }

    const placeableId = this.selected;
    const gx = this.ghostGx;
    const gy = this.ghostGy;
    const err = GameState.placeAt(
      placeableId,
      gx,
      gy,
      this.ghostRotation,
    );
    if (err) {
      this.refreshGhost();
      if (
        GameState.canPlace(placeableId, gx, gy, {
          rotation: this.ghostRotation,
        }) === null
      ) {
        this.status.setColor("#f0c060");
        this.status.setText(err);
      }
      this.tweens.add({
        targets: this.placeBtn,
        alpha: 0.2,
        yoyo: true,
        duration: 90,
        repeat: 1,
      });
      return;
    }

    const def = getPlaceable(placeableId);
    const keepGoing =
      !def.unique || !GameState.ownedBuildings().includes(def.id as never);

    let nextGx = gx;
    let nextGy = gy;
    if (keepGoing) {
      const nudged = this.findNextGhostTile(
        placeableId,
        gx,
        gy,
        this.ghostRotation,
      );
      nextGx = nudged.gx;
      nextGy = nudged.gy;
    }

    this.scene.restart({
      resumePlaceable: keepGoing ? placeableId : undefined,
      ghostGx: nextGx,
      ghostGy: nextGy,
      ghostRotation: this.ghostRotation,
      flash: keepGoing
        ? `Placed ${def.name}! Tap next tile — still placing.`
        : `Placed ${def.name}! Pick another piece or back to town.`,
    } satisfies BuildResumeData);
  }

  /** Prefer a free neighbor so the next PLACE is one tap away (roads). */
  private findNextGhostTile(
    placeableId: PlaceableId,
    fromGx: number,
    fromGy: number,
    rotation: Rotation,
  ): { gx: number; gy: number } {
    const deltas = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 },
      { dx: 1, dy: 1 },
      { dx: -1, dy: 1 },
      { dx: 1, dy: -1 },
      { dx: -1, dy: -1 },
    ];
    for (const { dx, dy } of deltas) {
      const gx = fromGx + dx;
      const gy = fromGy + dy;
      if (
        GameState.canPlace(placeableId, gx, gy, { rotation }) !== null
      ) {
        continue;
      }
      return { gx, gy };
    }
    return { gx: fromGx, gy: fromGy };
  }
}
