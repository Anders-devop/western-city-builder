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
  getPlaceable,
  nextRotation,
  type PlaceableId,
  type Rotation,
} from "../data/buildings";
import { isLureSiteBuilding } from "../data/lureRecipes";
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

/** Compact tile size so the full town fits in the build UI */
const GRID = 24;
const GRID_OX = 48;
const GRID_OY = 88;

type EditKind = "building" | "road";

interface EditingTarget {
  kind: EditKind;
  id: number;
  placeableId: PlaceableId;
}

/** Passed through scene.restart so keep-placing / edit selection survive a redraw. */
interface BuildResumeData {
  resumePlaceable?: PlaceableId;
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
  private hint!: Phaser.GameObjects.Text;

  constructor() {
    super("Build");
  }

  create(data?: BuildResumeData): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor("#241910");

    // Phaser keeps class fields across scene.restart — always clear, then
    // re-apply only what the resume payload explicitly asks for.
    this.selected = null;
    this.editing = null;
    this.relocating = false;
    this.ghostGx = 3;
    this.ghostGy = 3;
    this.ghostRotation = 0;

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
        "Pick below · or tap a placed piece to rotate / move",
        {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "10px",
          color: "#a89070",
          align: "center",
          wordWrap: { width: width - 20 },
        },
      )
      .setOrigin(0.5);

    this.add.text(12, 52, this.invLine(), {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "11px",
      color: "#e8d5b5",
      wordWrap: { width: width - 24 },
    });

    // Restore edit/place selection before drawing so strokes match state
    if (data?.resumeEdit) {
      this.editing = data.resumeEdit;
      this.relocating = !!data.relocating;
      this.selected = null;
      if (typeof data.ghostGx === "number") this.ghostGx = data.ghostGx;
      if (typeof data.ghostGy === "number") this.ghostGy = data.ghostGy;
      if (typeof data.ghostRotation === "number") {
        this.ghostRotation = data.ghostRotation;
      } else {
        this.syncGhostFromEdit();
      }
    } else if (data?.resumePlaceable) {
      const def = getPlaceable(data.resumePlaceable);
      const stillOk =
        !def.unique || !GameState.ownedBuildings().includes(def.id as never);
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

    this.rotateBtn.on("pointerdown", () => this.tryRotate());
    this.placeBtn.on("pointerdown", () => this.tryConfirm());
    this.moveBtn.on("pointerdown", () => this.beginRelocate());
    this.cancelBtn.on("pointerdown", () => this.cancelEdit());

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

      if (this.selected || this.relocating) {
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
      const def = getPlaceable(this.editing.placeableId);
      this.hint.setText(
        this.relocating
          ? "Relocate · tap grid · CONFIRM (free, no mats)"
          : "Editing placed piece · ROTATE / MOVE / CANCEL",
      );
      if (!data?.flash) {
        this.status.setText(
          this.relocating
            ? `Moving ${def.name}: tap a new tile, ROTATE, then CONFIRM.`
            : `${def.name}: ROTATE in place, or MOVE to a new tile (free).`,
        );
      }
    } else if (this.selected) {
      this.hint.setText("Placing new · ROTATE · PLACE / A");
    }

    this.highlightCatalog();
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

  private syncGhostFromEdit(): void {
    if (!this.editing) return;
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
      const site = GameState.isConstructionSite(p);
      // Sites: dashed scaffold look, no permanent name label (WES-22 / Lure C)
      this.add
        .rectangle(
          cx,
          cy,
          w * GRID - 3,
          h * GRID - 3,
          def.color,
          site ? 0.35 : 1,
        )
        .setStrokeStyle(
          selected ? 3 : 2,
          selected ? 0xffe08a : site ? 0xc4a574 : 0xf0d9b5,
        );
      if (site) {
        // Scaffold X — readable on phone without a text tag
        this.add
          .text(cx, cy, "╳", {
            fontSize: "14px",
            color: "#c4a574",
            fontFamily: "Trebuchet MS, sans-serif",
          })
          .setOrigin(0.5);
      } else {
        this.add
          .text(cx, cy, def.name.split(" ")[0]!, {
            fontSize: "8px",
            color: "#fff8e7",
            fontFamily: "Trebuchet MS, sans-serif",
            align: "center",
          })
          .setOrigin(0.5);
      }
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
    return null;
  }

  /** Select a placed piece and redraw so the gold stroke is reliable. */
  private selectExisting(target: EditingTarget): void {
    const live =
      target.kind === "building"
        ? GameState.data.placements.find((p) => p.id === target.id)
        : GameState.data.roads.find((r) => r.id === target.id);
    if (!live) return;
    const def = getPlaceable(target.placeableId);
    const site =
      target.kind === "building" &&
      GameState.isConstructionSite(
        live as (typeof GameState.data.placements)[number],
      );
    this.scene.restart({
      resumeEdit: target,
      relocating: false,
      ghostGx: live.gx,
      ghostGy: live.gy,
      ghostRotation: live.rotation,
      flash: site
        ? `Saloon site — ROTATE / MOVE / CLEAR.`
        : `${def.name} selected — ROTATE or MOVE.`,
    } satisfies BuildResumeData);
  }

  private beginRelocate(): void {
    if (!this.editing) {
      this.status.setColor("#e8a090");
      this.status.setText("Tap a placed building or road first.");
      return;
    }
    const def = getPlaceable(this.editing.placeableId);
    this.scene.restart({
      resumeEdit: this.editing,
      relocating: true,
      ghostGx: this.ghostGx,
      ghostGy: this.ghostGy,
      ghostRotation: this.ghostRotation,
      flash: `Moving ${def.name}: tap a new tile, ROTATE, then CONFIRM.`,
    } satisfies BuildResumeData);
  }

  private cancelEdit(): void {
    const wasPlacing = !!this.selected && !this.editing;
    this.scene.restart({
      flash: wasPlacing ? "Placement cancelled." : "Edit cancelled.",
    } satisfies BuildResumeData);
  }

  private drawCatalog(startY: number): void {
    const { width } = this.scale;
    const owned = new Set(GameState.ownedBuildings());
    const colW = (width - 28) / 2;
    const rowH = 36;

    PLACEABLE_LIST.forEach((b, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 12 + col * (colW + 4);
      const y = startY + row * rowH;
      const recipe = GameState.placementRecipe(b.id);
      const recipeText = (Object.keys(recipe) as MaterialId[])
        .map((k) => `${recipe[k]}${MATERIALS[k].name[0]}`)
        .join(" ");
      const already = b.unique && owned.has(b.id as never);
      const afford = canAfford(GameState.data.inventory, recipe);
      const siteRow = b.kind === "building" && isLureSiteBuilding(b.id);
      const bgColor =
        already ? 0x333333 : this.selected === b.id ? 0x6b4a28 : 0x3a2a1a;

      const bg = this.add
        .rectangle(x, y, colW, rowH - 4, bgColor, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(2, already ? 0x555555 : b.color)
        .setInteractive({ useHandCursor: !already });

      const fp = `${b.footprint.w}×${b.footprint.h}`;
      const title = already
        ? siteRow
          ? `${b.name} site ✓`
          : `${b.name} ✓`
        : siteRow
          ? `${b.name} site ${fp}`
          : `${b.name} ${fp}`;

      this.add.text(x + 6, y + 2, title, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: already ? "#888" : "#f0d9b5",
      });
      const tip = siteRow
        ? "Frame only — neighbor finishes"
        : b.kind === "road"
          ? b.benefitText
          : b.benefitText.length > 28
            ? `${b.benefitText.slice(0, 26)}…`
            : b.benefitText;
      this.add.text(x + 6, y + 17, `${recipeText} · ${tip}`, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "9px",
        color: afford && !already ? "#a8c090" : "#8a7060",
        wordWrap: { width: colW - 14 },
      });

      if (!already) {
        bg.on("pointerdown", () => {
          this.scene.restart({
            resumePlaceable: b.id,
            ghostGx: this.ghostGx,
            ghostGy: this.ghostGy,
            ghostRotation: 0,
            flash: siteRow
              ? `${b.name} site: tap grid, ROTATE, then PLACE (scaffold).`
              : `${b.name}: tap grid, ROTATE, then PLACE.`,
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
        const id = child.getData("placeableId") as PlaceableId;
        const def = getPlaceable(id);
        const owned =
          def.unique && GameState.ownedBuildings().includes(def.id as never);
        if (owned) child.setFillStyle(0x333333, 0.95);
        else if (id === this.selected) child.setFillStyle(0x6b4a28, 0.95);
        else child.setFillStyle(0x3a2a1a, 0.95);
      }
      return true;
    });
  }

  private activePlaceableId(): PlaceableId | null {
    if (this.selected) return this.selected;
    if (this.editing) return this.editing.placeableId;
    return null;
  }

  private placeOptions() {
    if (this.editing && (this.relocating || !this.selected)) {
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

  private editingSite(): boolean {
    if (!this.editing || this.editing.kind !== "building") return false;
    const live = GameState.data.placements.find((p) => p.id === this.editing!.id);
    return !!live && GameState.isConstructionSite(live);
  }

  private refreshActionButtons(): void {
    const placing = !!this.selected;
    const editing = !!this.editing && !this.relocating;
    const moving = !!this.editing && this.relocating;
    const siteEdit = editing && this.editingSite();

    this.rotateBtn.setAlpha(placing || editing || moving ? 1 : 0.35);
    this.rotateBtn.setBackgroundColor(
      placing || editing || moving ? "#4a3a28" : "#2a2018",
    );

    if (moving) {
      this.placeBtn.setText("CONFIRM");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor("#3a5a28");
      this.moveBtn.setVisible(false);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (siteEdit) {
      // Lure C sites: CLEAR frees the footprint (like clearing a lot stake)
      this.placeBtn.setText("CLEAR");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor("#6b2020");
      this.moveBtn.setVisible(true).setAlpha(1);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (editing) {
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(0.3);
      this.placeBtn.setBackgroundColor("#2a2018");
      this.moveBtn.setVisible(true).setAlpha(1);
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
    const recipe = GameState.placementRecipe(placeableId);
    const afford = freeMove || canAfford(GameState.data.inventory, recipe);
    const missing = formatMissingMaterials(GameState.data.inventory, recipe);
    const sitePlace =
      !freeMove &&
      def.kind === "building" &&
      isLureSiteBuilding(def.id);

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
        : sitePlace
          ? `Saloon site at (${this.ghostGx},${this.ghostGy}) ${rotLabel} · PLACE scaffold`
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
    // New place or relocate ghost: spin without committing
    if (this.selected || this.relocating) {
      this.ghostRotation = nextRotation(this.ghostRotation);
      this.refreshGhost();
      return;
    }

    // Edit in place: commit +90° if the new footprint fits
    if (this.editing) {
      const err =
        this.editing.kind === "building"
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
      const live =
        this.editing.kind === "building"
          ? GameState.data.placements.find((p) => p.id === this.editing!.id)
          : GameState.data.roads.find((r) => r.id === this.editing!.id);
      const rot = live?.rotation ?? 0;
      const def = getPlaceable(this.editing.placeableId);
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
    this.status.setText("Pick a catalog piece or tap a placed one first.");
  }

  private tryConfirm(): void {
    if (this.editing && this.relocating) {
      const err =
        this.editing.kind === "building"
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
      const def = getPlaceable(this.editing.placeableId);
      // Stay on the piece as "selected" so the next rotate/move is one tap away
      this.scene.restart({
        resumeEdit: this.editing,
        relocating: false,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: this.ghostRotation,
        flash: `Moved ${def.name} to (${this.ghostGx},${this.ghostGy}).`,
      } satisfies BuildResumeData);
      return;
    }

    // Lure C: CLEAR unfinished site from the edit tray
    if (this.editing && !this.relocating && this.editingSite()) {
      const err = GameState.clearConstructionSite(this.editing.id);
      if (err) {
        this.status.setColor("#e8a090");
        this.status.setText(err);
        return;
      }
      this.scene.restart({
        flash: "Saloon site cleared.",
      } satisfies BuildResumeData);
      return;
    }

    if (!this.selected) {
      this.status.setColor("#e8a090");
      this.status.setText(
        this.editing
          ? "Tap MOVE to relocate, or ROTATE in place."
          : "Pick a building or road from the list first.",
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

    const sitePlaced =
      def.kind === "building" && isLureSiteBuilding(def.id as never);
    this.scene.restart({
      resumePlaceable: keepGoing ? placeableId : undefined,
      ghostGx: nextGx,
      ghostGy: nextGy,
      ghostRotation: this.ghostRotation,
      flash: sitePlaced
        ? "Saloon site staked! Gather mats — Mae tips what's short."
        : keepGoing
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
