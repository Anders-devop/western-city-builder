/**
 * Georama free placement: pick a catalog piece → ghost on the town grid → confirm.
 * Also: tap an already-placed piece to rotate it or relocate it (free, phone-first).
 *
 * Phone place UX (WES-95 / Claude critique):
 * - Offset drag: ghost sits 48–64px *above* the finger so the thumb never covers it
 * - ROTATE keeps the door notch turning with the footprint
 * - UNDO rewinds last place / move / rotate (session stack)
 * - SNAP toggle: sticky tile centers vs free-float until release
 *
 * Why a mini-grid here? Phone portrait can't show the full walkable town and a
 * long recipe list at once — this screen is the "dollhouse editor."
 */

import Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio";
import { resolveBuildingColors } from "../data/buildingPaint";
import {
  PLACEABLE_LIST,
  type PlaceableDef,
  ROADS,
  SCENERY,
  isSceneryId,
  isRoadId,
  getPlaceable,
  type BuildingId,
  type PlaceableId,
  type Rotation,
} from "../data/buildings";
import { MENU_TIP, menuName } from "../data/placeableLabels";
import { materialPicKey, placeablePicKey } from "../ui/placeableIconArt";
import { BLUEPRINT_SCRAP_LIST } from "../data/blueprintScraps";
import { isLureSiteBuilding } from "../data/lureRecipes";
import { doorWorldMark, hasFacing } from "../data/doorFacing";
import {
  MATERIALS,
  missingMaterials,
  canAfford,
  formatMissingMaterials,
  type MaterialId,
} from "../data/materials";
import {
  landTier,
  mapH,
  mapW,
  footprintTiles,
  isBorder,
  isReservedTownProp,
} from "../data/townGrid";
import { mountDebugPanel } from "../debug/DebugPanel";
import { GameState } from "../GameState";
import { extendPathTo, type PathTile } from "../systems/roadPath";
import {
  calWantZoneTiles,
  rustWantZoneTiles,
  wantZoneTiles,
} from "../systems/residentWants";
import { TABLE_WANTS } from "../data/wants";
import { PaintPicker } from "../ui/PaintPicker";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "../ui/theme";

function formatCost(cost: Partial<Record<MaterialId, number>>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

/** Compact tile size so the full town fits in the build UI */
const GRID = 24;
const GRID_OX = 48;
/** Leave room for title + hint + single-line mats strip above the map */
/** The map window keeps the start-map size; bigger land zooms to fit. */
const VIEW_H = 16 * 24;
const GRID_OY = 50;
/** Ghost sits this many px above the finger while dragging (UI brief 48–64). */
const DRAG_OFFSET_Y = 56;
/** Movement past this starts a drag (else it's a tap-to-cell). */
const DRAG_SLOP_PX = 8;
/** Hold this long on a placed piece to pick it up. */
const LONG_PRESS_MS = 380;

/** Once per tab session — status tip while first drag. */
let dragTipShown = false;
/** Soft snap preference survives scene.restart within Build. */
let snapPref = true;


type BtnIcon = "check" | "cross" | "undo" | "bin" | "brush" | "dot";

/** Small square icon button (no text). Keeps the old text-button API the scene uses. */
class IconBtn extends Phaser.GameObjects.Container {
  private bgG: Phaser.GameObjects.Graphics;
  private iconG: Phaser.GameObjects.Graphics;
  private bgCss = "#3D2A1A";
  private iconCss = "#F4E9D0";
  private kind: BtnIcon = "dot";
  static readonly SIZE = 38;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, bg: string) {
    super(scene, x, y);
    this.bgG = scene.add.graphics();
    this.iconG = scene.add.graphics();
    this.add([this.bgG, this.iconG]);
    this.setSize(IconBtn.SIZE, IconBtn.SIZE);
    this.setInteractive({ useHandCursor: true });
    scene.add.existing(this);
    this.bgCss = bg;
    this.kind = IconBtn.kindOf(label);
    this.redraw();
  }

  private static kindOf(label: string): BtnIcon {
    switch (label) {
      case "PLACE":
      case "CONFIRM":
        return "check";
      case "CANCEL":
        return "cross";
      case "UNDO":
        return "undo";
      case "CLEAR":
        return "bin";
      case "PAINT":
        return "brush";
      default:
        return "dot";
    }
  }

  setText(label: string): this {
    this.kind = IconBtn.kindOf(label);
    this.redraw();
    return this;
  }

  setBackgroundColor(css: string): this {
    this.bgCss = css;
    this.redraw();
    return this;
  }

  setColor(css: string): this {
    this.iconCss = css;
    this.redraw();
    return this;
  }

  private redraw(): void {
    const h = IconBtn.SIZE / 2;
    const bg = Phaser.Display.Color.HexStringToColor(this.bgCss).color;
    const ink = Phaser.Display.Color.HexStringToColor(this.iconCss).color;
    this.bgG.clear();
    this.bgG.fillStyle(bg, 1).fillRoundedRect(-h, -h, IconBtn.SIZE, IconBtn.SIZE, 8);
    this.bgG.lineStyle(2, 0xd8a24a, 0.9).strokeRoundedRect(-h, -h, IconBtn.SIZE, IconBtn.SIZE, 8);
    const g = this.iconG;
    g.clear();
    g.lineStyle(4, ink, 1);
    switch (this.kind) {
      case "check":
        g.beginPath().moveTo(-9, 0).lineTo(-3, 7).lineTo(10, -8).strokePath();
        break;
      case "cross":
        g.beginPath().moveTo(-8, -8).lineTo(8, 8).moveTo(8, -8).lineTo(-8, 8).strokePath();
        break;
      case "undo":
        g.beginPath().arc(1, 1, 8, Math.PI * 1.1, Math.PI * 2.1, false).strokePath();
        g.fillStyle(ink, 1).fillTriangle(-12, -2, -4, -2, -8, 6);
        break;
      case "bin":
        g.lineStyle(3, ink, 1);
        g.strokeRect(-7, -3, 14, 11);
        g.beginPath().moveTo(-9, -5).lineTo(9, -5).moveTo(-3, -8).lineTo(3, -8).strokePath();
        break;
      case "brush":
        g.fillStyle(ink, 1).fillCircle(-5, -4, 3).fillCircle(4, -5, 3).fillCircle(7, 3, 3).fillCircle(-4, 5, 3);
        break;
      default:
        g.fillStyle(ink, 1).fillCircle(0, 0, 4);
    }
  }
}

type EditKind = "building" | "road";

type CatalogTab = "buildings" | "scenery";
const TABS: { id: CatalogTab; label: string }[] = [
  { id: "buildings", label: "Buildings" },
  { id: "scenery", label: "Scenery" },
];
const TAB_OF: Record<PlaceableDef["kind"], CatalogTab> = {
  building: "buildings",
  road: "buildings",
  scenery: "scenery",
};
/** Survive scene.restart within Build. */
let catalogTab: CatalogTab = "buildings";
/** Build map zoom / pan (survive scene.restart). */
let mapZoom = 1;
/** Land step the saved zoom was set for. */
let mapZoomFor = -1;
let mapPanX = 0;
let mapPanY = 0;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
let catalogScroll = 0;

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

  /** Soft snap to tile centers while dragging (default on). */
  private snapOn = true;
  /** Active finger drag of the place/relocate ghost. */
  private dragging = false;
  private dragPointerId = -1;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  /**
   * When SNAP is off during drag: screen-space center of the footprint
   * (ghost floats freely until release → nearest tile).
   */
  private freeGhostCx: number | null = null;
  private freeGhostCy: number | null = null;

  /** Drag-drawn road in progress / awaiting PLACE. */
  private roadPath: PathTile[] = [];
  private roadDrawing = false;
  private mapLayer!: Phaser.GameObjects.Container;
  private arrowGfx!: Phaser.GameObjects.Graphics;
  /** Pinch state */
  private pinching = false;
  private pinchDist = 0;
  private pinchMidX = 0;
  private pinchMidY = 0;
  /** Hold-to-move: pending hit (tap selects, hold lifts) and active lift. */
  private pressHit: EditingTarget | null = null;
  private pressPointerId = -1;
  private pressX = 0;
  private pressY = 0;
  private pressTimer: Phaser.Time.TimerEvent | null = null;
  private liftMove = false;

  private status!: Phaser.GameObjects.Text;
  private ghostGfx!: Phaser.GameObjects.Graphics;
  private ghostImg!: Phaser.GameObjects.Image;
  private handleGfx!: Phaser.GameObjects.Graphics;
  private placeBtn!: IconBtn;
  private rotateBtn!: IconBtn;
  private moveBtn!: IconBtn;
  private undoBtn!: IconBtn;
  private snapBtn!: IconBtn;
  private cancelBtn!: IconBtn;
  private hint!: Phaser.GameObjects.Text;
  private paintPicker!: PaintPicker;

  constructor() {
    super("Build");
  }

  create(data?: BuildResumeData): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(Theme.bgCss);

    // Phaser keeps class fields across scene.restart — always clear, then
    // re-apply only what the resume payload explicitly asks for.
    this.selected = null;
    this.editing = null;
    this.relocating = false;
    this.ghostGx = 3;
    this.ghostGy = 3;
    this.ghostRotation = 0;
    this.roadPath = [];
    this.roadDrawing = false;
    this.pressHit = null;
    this.pressTimer = null;
    this.liftMove = false;
    this.pinching = false;

    this.add
      .rectangle(0, 0, width, height, Theme.bg, 0.92)
      .setOrigin(0)
      .setScrollFactor(0);

    // Light Board strip behind the tool hint only — no permanent "Town Rebuild"
    // title (WES-40 / first-visit intro stays elsewhere).
    const headerW = width - SCREEN_MARGIN * 2;
    drawBoardChrome(this, {
      x: SCREEN_MARGIN,
      y: 6,
      width: headerW,
      height: 36,
      depth: 1,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });

    // Menu chrome: short tool hint stays; title is first-visit intro only
    this.hint = this.add
      .text(
        width / 2 - 4,
        24,
        "Pick a piece below. Hold a placed piece to move it",
        {
          fontFamily: Fonts.body,
          fontSize: "11px",
          color: Theme.inkMutedCss,
          align: "center",
          wordWrap: { width: 236 },
        },
      )
      .setOrigin(0.5)
      .setDepth(2);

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

    this.snapOn = snapPref;
    this.dragging = false;
    this.freeGhostCx = null;
    this.freeGhostCy = null;

    const mapMark = this.children.list.length;
    this.drawTownGrid();
    this.ghostGfx = this.add.graphics().setDepth(20);
    this.ghostImg = this.add
      .image(0, 0, "pic-campfire")
      .setDepth(21)
      .setVisible(false);
    this.arrowGfx = this.add.graphics().setDepth(25);
    this.handleGfx = this.add.graphics().setDepth(30).setVisible(false);
    this.drawExistingPieces();
    // Immigrant want yards — Build mode only (prefs Anders 2026-12-04)
    this.placeWantZoneHighlight();

    // Everything on the map lives in one layer so pinch-zoom and pan move it
    // together. A mask keeps a zoomed map from painting over the menu.
    this.mapLayer = this.add.container(
      0,
      0,
      this.children.list.slice(mapMark),
    );
    this.mapLayer.sort("depth");
    const maskG = this.make.graphics({ x: 0, y: 0 });
    maskG.fillStyle(0xffffff, 1);
    maskG.fillRect(0, GRID_OY, width, VIEW_H);
    this.mapLayer.setMask(maskG.createGeometryMask());
    // New land opened since the last visit: start zoomed out to fit it all
    if (mapZoomFor !== landTier()) {
      mapZoomFor = landTier();
      mapZoom = Math.min(
        ZOOM_MAX,
        VIEW_H / (mapH() * GRID),
        width / (mapW() * GRID),
      );
      mapPanX = 0;
      mapPanY = 0;
    }
    this.applyMapView();
    this.input.addPointer(1);

    const gridBottom = GRID_OY + VIEW_H;
    // One slim row under the map: status on the left, icon buttons grouped right
    const rowY = gridBottom + 24;
    this.status = this.add
      .text(14, rowY, "Pick a piece below", {
        fontFamily: Fonts.body,
        fontSize: "11px",
        color: Theme.inkMutedCss,
        wordWrap: { width: width - 14 - 3 * 44 - 14 },
      })
      .setOrigin(0, 0.5);

    // Icon buttons grouped at the right edge: UNDO, CANCEL, PLACE (MOVE/ROTATE/SNAP stay hidden)
    const bx = (i: number) => width - 14 - IconBtn.SIZE / 2 - i * 44;
    this.placeBtn = this.makeActionBtn(bx(0), rowY, "PLACE", Theme.successCss);
    this.moveBtn = this.makeActionBtn(bx(0), rowY, "MOVE", "#2a4a5a");
    this.rotateBtn = this.makeActionBtn(bx(2), rowY, "ROTATE", Theme.panelRaisedCss);
    this.snapBtn = this.makeActionBtn(bx(2), rowY, "SNAP: on", Theme.panelRaisedCss);
    this.cancelBtn = this.makeActionBtn(bx(1), rowY, "CANCEL", Theme.dangerCss);
    this.undoBtn = this.makeActionBtn(bx(2), rowY, "UNDO", Theme.panelCss);
    this.cancelBtn.setVisible(false);

    this.paintPicker = new PaintPicker(this);

    this.rotateBtn.on("pointerdown", () => {
      if (this.paintPicker.isOpen()) return;
      this.tryRotate();
    });
    this.placeBtn.on("pointerdown", () => {
      if (this.paintPicker.isOpen()) return;
      this.tryConfirm();
    });
    this.moveBtn.on("pointerdown", () => {
      if (this.paintPicker.isOpen()) return;
      this.beginRelocate();
    });
    this.undoBtn.on("pointerdown", () => {
      if (this.paintPicker.isOpen()) return;
      this.tryUndo();
    });
    this.snapBtn.on("pointerdown", () => {
      if (this.paintPicker.isOpen()) return;
      this.toggleSnap();
    });
    this.cancelBtn.on("pointerdown", () => {
      if (this.paintPicker.isOpen()) return;
      this.cancelEdit();
    });

    // Catalog below the second action row (≥44px taps + gap)
    this.drawCatalog(gridBottom + 46);

    // Back to town: small arrow-only button in the top-left of the header
    // strip, so it no longer sits on top of the bottom catalog/action buttons.
    const backX = SCREEN_MARGIN + 24;
    const backY = 24;
    const back = this.add
      .circle(backX, backY, 20, Theme.panelRaised, 0.95)
      .setStrokeStyle(2, Theme.accent, 1)
      .setDepth(5)
      .setInteractive(new Phaser.Geom.Circle(20, 20, 24), Phaser.Geom.Circle.Contains);
    this.add
      .text(backX, backY - 1, "←", {
        fontFamily: Fonts.body,
        fontSize: "24px",
        color: Theme.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setDepth(6);
    back.on("pointerdown", () => {
      GameState.clearPlaceUndo();
      this.scene.start("Town");
    });

    this.bindPlaceDrag(gridBottom);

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
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.U).on("down", () =>
        this.tryUndo(),
      );
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.S).on("down", () =>
        this.toggleSnap(),
      );
    }

    if (this.editing) {
      const def = getPlaceable(this.editing.placeableId);
      const canPaint = this.editingPaintable();
      this.hint.setText(
        this.relocating
          ? "Moving: tap the map, then CONFIRM (free)"
          : canPaint
            ? "Arrows turn it. Hold to move"
            : "Arrows turn it. Hold to move",
      );
      if (!data?.flash) {
        this.status.setText(
          this.relocating
            ? `Moving ${def.name}: tap a new tile, ROTATE, then CONFIRM.`
            : canPaint
              ? `${def.name}: ROTATE, MOVE, or PAINT.`
              : `${def.name}: ROTATE in place, or MOVE to a new tile (free).`,
        );
      }
    } else if (this.selected) {
      this.hint.setText("Drag to position, use the arrows to turn, then PLACE");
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

  private makeActionBtn(x: number, y: number, label: string, bg: string): IconBtn {
    return new IconBtn(this, x, y, label, bg).setAlpha(0.4);
  }

  /**
   * Phone drag: ghost sits DRAG_OFFSET_Y above the finger; brass grip at contact.
   * Tap (no move) still jumps the ghost to the cell under the finger — no offset.
   */
  private bindPlaceDrag(gridBottom: number): void {
    this.input.on("wheel", (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (p.y > gridBottom || p.y < GRID_OY) return;
      this.zoomAt(p.x, p.y, mapZoom * (dy < 0 ? 1.15 : 1 / 1.15));
    });

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.paintPicker.isOpen()) return;
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
        this.beginPinch();
        return;
      }
      if (p.y > gridBottom || p.y < GRID_OY) return;
      const q = this.lp(p);
      if (this.tapRotateArrow(q.x, q.y)) return;
      const gx = Math.floor((q.x - GRID_OX) / GRID);
      const gy = Math.floor((q.y - GRID_OY) / GRID);
      if (gx < 0 || gy < 0 || gx >= mapW() || gy >= mapH()) return;

      if (this.roadDrawMode()) {
        this.roadDrawing = true;
        this.dragPointerId = p.id;
        this.roadPath = [];
        this.roadPath = extendPathTo(this.roadPath, { gx, gy }, (c) =>
          this.roadCellOk(c),
        );
        this.refreshGhost();
        return;
      }

      if (this.selected || this.relocating) {
        this.dragging = true;
        this.dragPointerId = p.id;
        this.dragStartX = q.x;
        this.dragStartY = q.y;
        this.dragMoved = false;
        this.freeGhostCx = null;
        this.freeGhostCy = null;
        return;
      }

      // Tap selects a placed piece; holding it lifts it so you can drag it
      const hit = this.hitExisting(gx, gy);
      if (!hit) return;
      this.pressHit = hit;
      this.pressPointerId = p.id;
      this.pressX = p.x;
      this.pressY = p.y;
      this.pressTimer?.remove(false);
      this.pressTimer = this.time.delayedCall(LONG_PRESS_MS, () =>
        this.beginLift(this.lp(p)),
      );
    });

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (this.pinching) {
        if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
          this.updatePinch();
        }
        return;
      }
      const q = this.lp(p);
      if (this.pressHit && p.id === this.pressPointerId && !this.liftMove) {
        if (
          Phaser.Math.Distance.Between(this.pressX, this.pressY, p.x, p.y) >
          DRAG_SLOP_PX
        ) {
          // A piece that is already selected lifts the moment you drag it
          // (no hold needed); otherwise a drag is just a scroll/pan.
          const sel = this.editing;
          if (
            sel &&
            this.pressHit &&
            sel.kind === this.pressHit.kind &&
            sel.id === this.pressHit.id
          ) {
            this.pressTimer?.remove(false);
            this.beginLift(q);
          } else {
            this.clearPress();
          }
        }
      }
      if (this.roadDrawing && p.id === this.dragPointerId) {
        const gx = Phaser.Math.Clamp(Math.floor((q.x - GRID_OX) / GRID), 0, mapW() - 1);
        const gy = Phaser.Math.Clamp(Math.floor((q.y - GRID_OY) / GRID), 0, mapH() - 1);
        const next = extendPathTo(this.roadPath, { gx, gy }, (c) =>
          this.roadCellOk(c),
        );
        if (next.length !== this.roadPath.length) {
          this.roadPath = next;
          this.refreshGhost();
        }
        return;
      }
      if (!this.dragging || p.id !== this.dragPointerId) return;
      if (!this.selected && !this.relocating) return;

      const dist = Phaser.Math.Distance.Between(
        this.dragStartX,
        this.dragStartY,
        q.x,
        q.y,
      );
      if (!this.dragMoved && dist * mapZoom < DRAG_SLOP_PX) return;
      this.dragMoved = true;

      // Aim point = contact lifted so ghost stays above the thumb
      const aimX = q.x;
      const aimY = q.y - DRAG_OFFSET_Y / mapZoom;
      this.applyDragAim(aimX, aimY);
      this.drawDragHandle(q.x, q.y);

      if (!dragTipShown) {
        dragTipShown = true;
        this.status.setColor(Theme.inkMutedCss);
        this.status.setText("Drag to position");
      }
    });

    const endPress = (p: Phaser.Input.Pointer): boolean => {
      if (p.id !== this.pressPointerId) return false;
      if (this.liftMove) return false; // endDrag handles the lifted piece
      const hit = this.pressHit;
      this.clearPress();
      if (hit) {
        this.selectExisting(hit);
        return true;
      }
      return false;
    };
    const endRoad = (p: Phaser.Input.Pointer): boolean => {
      if (!this.roadDrawing || p.id !== this.dragPointerId) return false;
      this.roadDrawing = false;
      this.dragPointerId = -1;
      this.refreshGhost();
      return true;
    };
    const endAny = (p: Phaser.Input.Pointer): void => {
      if (this.pinching) {
        if (!(this.input.pointer1.isDown && this.input.pointer2.isDown)) {
          this.pinching = false;
        }
        return;
      }
      if (endPress(p)) return;
      if (endRoad(p)) return;
      if (!this.dragging || p.id !== this.dragPointerId) return;
      this.endDrag(this.lp(p));
    };
    this.input.on("pointerup", endAny);
    this.input.on("pointerupoutside", endAny);
  }

  /** Pointer in unzoomed map coordinates (what all the grid math uses). */
  private lp(p: Phaser.Input.Pointer): Phaser.Input.Pointer {
    return {
      x: (p.x - this.mapLayer.x) / this.mapLayer.scaleX,
      y: (p.y - this.mapLayer.y) / this.mapLayer.scaleY,
      id: p.id,
      isDown: p.isDown,
    } as unknown as Phaser.Input.Pointer;
  }

  /** Keep the map covering its window; center it on an axis that fits. */
  private clampPan(): void {
    const { width } = this.scale;
    const z = mapZoom;
    const fit = (
      pan: number,
      contentMin: number,
      contentSize: number,
      viewMin: number,
      viewSize: number,
    ): number => {
      const size = contentSize * z;
      if (size <= viewSize) {
        return viewMin + (viewSize - size) / 2 - contentMin * z;
      }
      const lo = viewMin + viewSize - (contentMin * z + size);
      const hi = viewMin - contentMin * z;
      return Phaser.Math.Clamp(pan, lo, hi);
    };
    mapPanX = fit(mapPanX, GRID_OX, mapW() * GRID, 0, width);
    mapPanY = fit(mapPanY, GRID_OY, mapH() * GRID, GRID_OY, VIEW_H);
  }

  private applyMapView(): void {
    this.clampPan();
    this.mapLayer.setScale(mapZoom);
    this.mapLayer.setPosition(mapPanX, mapPanY);
  }

  /** Zoom keeping the map point under (sx, sy) in place. */
  private zoomAt(sx: number, sy: number, next: number): void {
    const z = Phaser.Math.Clamp(next, ZOOM_MIN, ZOOM_MAX);
    const lx = (sx - mapPanX) / mapZoom;
    const ly = (sy - mapPanY) / mapZoom;
    mapZoom = z;
    mapPanX = sx - lx * z;
    mapPanY = sy - ly * z;
    this.applyMapView();
    this.refreshGhost();
  }

  private beginPinch(): void {
    // A second finger cancels any one-finger gesture in progress
    this.clearPress();
    this.roadDrawing = false;
    if (this.liftMove) {
      this.liftMove = false;
      this.relocating = false;
    }
    this.dragging = false;
    this.dragPointerId = -1;
    this.handleGfx.clear().setVisible(false);
    this.pinching = true;
    const a = this.input.pointer1;
    const b = this.input.pointer2;
    this.pinchDist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
    this.pinchMidX = (a.x + b.x) / 2;
    this.pinchMidY = (a.y + b.y) / 2;
  }

  private updatePinch(): void {
    const a = this.input.pointer1;
    const b = this.input.pointer2;
    const dist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (this.pinchDist > 0) {
      // pan with the midpoint, zoom with the spread
      mapPanX += mx - this.pinchMidX;
      mapPanY += my - this.pinchMidY;
      this.zoomAt(mx, my, mapZoom * (dist / this.pinchDist));
    }
    this.pinchDist = dist;
    this.pinchMidX = mx;
    this.pinchMidY = my;
  }

  /** Footprint (map px) of the piece the rotate arrows belong to, or null. */
  private arrowTarget(): { x0: number; y0: number; x1: number; y1: number } | null {
    if (this.liftMove || this.roadDrawing || this.pinching) return null;
    let id: PlaceableId | null = null;
    if (this.selected && !this.relocating) id = this.selected;
    else if (this.editing && !this.relocating) id = this.editing.placeableId;
    if (!id || getPlaceable(id).kind !== "building") return null;
    const { w, h } = GameState.footprintFor(id, this.ghostRotation);
    return {
      x0: GRID_OX + this.ghostGx * GRID,
      y0: GRID_OY + this.ghostGy * GRID,
      x1: GRID_OX + (this.ghostGx + w) * GRID,
      y1: GRID_OY + (this.ghostGy + h) * GRID,
    };
  }

  /** Centers of the two curved rotate arrows (map px): left = counter, right = clockwise. */
  private arrowCenters(): { ccw: { x: number; y: number }; cw: { x: number; y: number } } | null {
    const t = this.arrowTarget();
    if (!t) return null;
    const above = t.y0 - 22 >= GRID_OY;
    const y = above ? t.y0 - 15 : t.y1 + 15;
    return { ccw: { x: t.x0 - 4, y }, cw: { x: t.x1 + 4, y } };
  }

  private drawRotateArrows(): void {
    const g = this.arrowGfx;
    g.clear();
    const c = this.arrowCenters();
    if (!c) return;
    const draw = (cx: number, cy: number, clockwise: boolean): void => {
      const r = 8;
      g.fillStyle(0x1a1410, 0.78);
      g.fillCircle(cx, cy, 13);
      g.lineStyle(1.5, Theme.accent, 0.9);
      g.strokeCircle(cx, cy, 13);
      // Open arc with an arrowhead at its end, mirrored for counter-clockwise
      const sgn = clockwise ? 1 : -1;
      const a0 = clockwise ? -2.6 : -0.54;
      const a1 = a0 + sgn * 4.0;
      g.lineStyle(3, 0xf3e6d0, 1);
      g.beginPath();
      g.arc(cx, cy, r, a0, a1, !clockwise);
      g.strokePath();
      const ex = cx + Math.cos(a1) * r;
      const ey = cy + Math.sin(a1) * r;
      const tx = -Math.sin(a1) * sgn;
      const ty = Math.cos(a1) * sgn;
      const nx = Math.cos(a1);
      const ny = Math.sin(a1);
      g.fillStyle(0xf3e6d0, 1);
      g.fillTriangle(
        ex + tx * 6, ey + ty * 6,
        ex + nx * 4.5, ey + ny * 4.5,
        ex - nx * 4.5, ey - ny * 4.5,
      );
    };
    draw(c.ccw.x, c.ccw.y, false);
    draw(c.cw.x, c.cw.y, true);
  }

  /** Tap on a rotate arrow? Returns true when it was handled. */
  private tapRotateArrow(lx: number, ly: number): boolean {
    const c = this.arrowCenters();
    if (!c) return false;
    const R = 16;
    if (Math.hypot(lx - c.ccw.x, ly - c.ccw.y) <= R) {
      this.tryRotate(270);
      return true;
    }
    if (Math.hypot(lx - c.cw.x, ly - c.cw.y) <= R) {
      this.tryRotate(90);
      return true;
    }
    return false;
  }

  private clearPress(): void {
    this.pressTimer?.remove(false);
    this.pressTimer = null;
    this.pressHit = null;
    this.pressPointerId = -1;
  }

  /** Hold on a placed piece: lift it so the finger can drag it to a new spot. */
  private beginLift(p: Phaser.Input.Pointer): void {
    const hit = this.pressHit;
    this.pressTimer = null;
    if (!hit || !p.isDown) return;
    const live =
      hit.kind === "building"
        ? GameState.data.placements.find((b) => b.id === hit.id)
        : GameState.data.roads.find((r) => r.id === hit.id);
    if (!live) return;
    if (
      hit.kind === "building" &&
      GameState.isConstructionSite(
        live as (typeof GameState.data.placements)[number],
      )
    ) {
      // Sites can be moved too (free), same as MOVE did
    }
    this.selected = null;
    this.editing = hit;
    this.relocating = true;
    this.liftMove = true;
    this.ghostGx = live.gx;
    this.ghostGy = live.gy;
    this.ghostRotation = live.rotation;
    this.dragging = true;
    this.dragPointerId = p.id;
    this.dragStartX = p.x;
    this.dragStartY = p.y;
    this.dragMoved = false;
    this.freeGhostCx = null;
    this.freeGhostCy = null;
    this.children.each((c) => {
      // hide nothing: the ghost draws over the old spot
      return c;
    });
    this.status.setColor(Theme.inkMutedCss);
    this.status.setText(
      `${getPlaceable(hit.placeableId).name}: drag to a new spot, then let go.`,
    );
    this.drawDragHandle(p.x, p.y);
    this.refreshGhost();
  }

  /** Let go of a lifted piece: move it there, or snap back with the reason. */
  private dropLift(): void {
    const target = this.editing;
    this.liftMove = false;
    if (!target) return;
    const err =
      target.kind === "building"
        ? GameState.moveBuilding(
            target.id,
            this.ghostGx,
            this.ghostGy,
            this.ghostRotation,
          )
        : GameState.moveRoad(
            target.id,
            this.ghostGx,
            this.ghostGy,
            this.ghostRotation,
          );
    const live =
      target.kind === "building"
        ? GameState.data.placements.find((b) => b.id === target.id)
        : GameState.data.roads.find((r) => r.id === target.id);
    const name = getPlaceable(target.placeableId).name;
    this.scene.restart({
      resumeEdit: target,
      relocating: false,
      ghostGx: live?.gx ?? this.ghostGx,
      ghostGy: live?.gy ?? this.ghostGy,
      ghostRotation: live?.rotation ?? this.ghostRotation,
      flash: err ? `${name} can't go there: ${err}` : `Moved ${name}.`,
    } satisfies BuildResumeData);
  }

  /** A road piece is picked from the menu (not editing / moving a placed piece). */
  private roadDrawMode(): boolean {
    return (
      !!this.selected &&
      !this.relocating &&
      !this.editing &&
      isRoadId(this.selected)
    );
  }

  /** Can the drawn road enter this cell? (existing road is fine, it's free) */
  private roadCellOk(c: PathTile): boolean {
    if (GameState.roadAt(c.gx, c.gy)) {
      return !isSceneryId(GameState.roadAt(c.gx, c.gy)!.roadId);
    }
    return GameState.canPlace("road_straight", c.gx, c.gy) === null;
  }

  private drawRoadPreview(): void {
    const g = this.ghostGfx;
    const plan = GameState.roadPathPlan(this.roadPath);
    // Pack plus Stash, same as GameState.payBuildCost
    const afford = canAfford(GameState.buildMats(), plan.cost);
    const newKeys = new Set(plan.tiles.map((t) => `${t.gx},${t.gy}`));
    for (const t of this.roadPath) {
      const isNew = newKeys.has(`${t.gx},${t.gy}`);
      const px = GRID_OX + t.gx * GRID;
      const py = GRID_OY + t.gy * GRID;
      g.fillStyle(isNew ? (afford ? Theme.success : 0xc4893a) : 0x6a5a48, 0.55);
      g.fillRect(px + 1, py + 1, GRID - 2, GRID - 2);
      g.lineStyle(2, isNew ? Theme.accent : 0x8a7a60, 0.95);
      g.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
    }
    for (const t of plan.tiles) {
      const px = GRID_OX + t.gx * GRID + GRID / 2;
      const py = GRID_OY + t.gy * GRID + GRID / 2;
      g.lineStyle(3, 0xd4c4a0, 0.9);
      const e = GRID / 2 - 3;
      const arm = (dx: number, dy: number) =>
        g.lineBetween(px, py, px + dx * e, py + dy * e);
      if (t.roadId === "road_straight") {
        if (t.rotation === 0) { arm(-1, 0); arm(1, 0); } else { arm(0, -1); arm(0, 1); }
      } else if (t.rotation === 0) { arm(-1, 0); arm(0, -1); }
      else if (t.rotation === 90) { arm(0, -1); arm(1, 0); }
      else if (t.rotation === 180) { arm(1, 0); arm(0, 1); }
      else { arm(0, 1); arm(-1, 0); }
    }
    this.status.setColor(afford ? Theme.inkMutedCss : "#f0c060");
    if (this.roadPath.length === 0) {
      this.status.setText("Drag across the map to draw a road. Corners connect by themselves.");
    } else if (plan.tiles.length === 0) {
      this.status.setText("That road is already there. Drag somewhere new.");
    } else {
      const cost = formatCost(plan.cost);
      this.status.setText(
        afford
          ? `Road: ${plan.tiles.length} tiles · ${cost} · PLACE`
          : `Road: ${plan.tiles.length} tiles · you still need ${formatMissingMaterials(GameState.data.inventory, plan.cost)}.`,
      );
    }
    const ok = afford && plan.tiles.length > 0;
    this.placeBtn.setAlpha(ok ? 1 : 0.45);
    this.placeBtn.setBackgroundColor(ok ? Theme.successCss : "#5a3a22");
  }

  private endDrag(p: Phaser.Input.Pointer): void {
    const wasDrag = this.dragMoved;
    this.dragging = false;
    this.dragPointerId = -1;
    this.handleGfx.clear().setVisible(false);

    if (this.liftMove) {
      if (!wasDrag) {
        // Held but never dragged: just keep it selected where it is
        this.liftMove = false;
        this.dragMoved = false;
        this.scene.restart({
          resumeEdit: this.editing!,
          relocating: false,
          ghostGx: this.ghostGx,
          ghostGy: this.ghostGy,
          ghostRotation: this.ghostRotation,
        } satisfies BuildResumeData);
        return;
      }
      if (!this.snapOn) this.commitFreeGhostToTile();
      this.dragMoved = false;
      this.freeGhostCx = null;
      this.freeGhostCy = null;
      this.dropLift();
      return;
    }

    if (!this.selected && !this.relocating) {
      this.dragMoved = false;
      this.freeGhostCx = null;
      this.freeGhostCy = null;
      return;
    }

    if (!wasDrag) {
      // Tap-to-place: jump ghost to the cell under the finger (no offset)
      const gx = Math.floor((p.x - GRID_OX) / GRID);
      const gy = Math.floor((p.y - GRID_OY) / GRID);
      if (gx >= 0 && gy >= 0 && gx < mapW() && gy < mapH()) {
        this.ghostGx = gx;
        this.ghostGy = gy;
      }
    } else if (!this.snapOn) {
      // Free float → nearest tile on release
      this.commitFreeGhostToTile();
    }

    this.dragMoved = false;
    this.freeGhostCx = null;
    this.freeGhostCy = null;
    this.refreshGhost();
  }

  private applyDragAim(aimX: number, aimY: number): void {
    const placeableId = this.activePlaceableId();
    if (!placeableId) return;
    const { w, h } = GameState.footprintFor(placeableId, this.ghostRotation);

    if (this.snapOn) {
      this.freeGhostCx = null;
      this.freeGhostCy = null;
      // Aim is footprint center → top-left tile
      let gx = Math.round((aimX - GRID_OX) / GRID - w / 2);
      let gy = Math.round((aimY - GRID_OY) / GRID - h / 2);
      gx = Phaser.Math.Clamp(gx, 0, mapW() - w);
      gy = Phaser.Math.Clamp(gy, 0, mapH() - h);
      this.ghostGx = gx;
      this.ghostGy = gy;
    } else {
      this.freeGhostCx = aimX;
      this.freeGhostCy = aimY;
      // Keep tile coords as nearest for PLACE validity while floating
      this.commitFreeGhostToTile();
    }
    this.refreshGhost();
  }

  private commitFreeGhostToTile(): void {
    const placeableId = this.activePlaceableId();
    if (!placeableId) return;
    const { w, h } = GameState.footprintFor(placeableId, this.ghostRotation);
    const cx = this.freeGhostCx ?? GRID_OX + (this.ghostGx + w / 2) * GRID;
    const cy = this.freeGhostCy ?? GRID_OY + (this.ghostGy + h / 2) * GRID;
    let gx = Math.round((cx - GRID_OX) / GRID - w / 2);
    let gy = Math.round((cy - GRID_OY) / GRID - h / 2);
    gx = Phaser.Math.Clamp(gx, 0, mapW() - w);
    gy = Phaser.Math.Clamp(gy, 0, mapH() - h);
    this.ghostGx = gx;
    this.ghostGy = gy;
  }

  /** Brass 12×12 grip + nail at the finger contact (not on ghost center). */
  private drawDragHandle(fingerX: number, fingerY: number): void {
    // fingerX/Y are map coordinates
    const g = this.handleGfx;
    g.clear().setVisible(true);
    const s = 12;
    g.fillStyle(Theme.accent, 1);
    g.fillRoundedRect(fingerX - s / 2, fingerY - s / 2, s, s, 2);
    g.lineStyle(1, 0x1a1410, 0.55);
    g.strokeRoundedRect(fingerX - s / 2, fingerY - s / 2, s, s, 2);
    // Nail
    g.fillStyle(Theme.panelRaised, 1);
    g.fillRect(fingerX - 1.5, fingerY - 1.5, 3, 3);
  }

  private toggleSnap(): void {
    this.snapOn = !this.snapOn;
    snapPref = this.snapOn;
    this.refreshActionButtons();
    this.status.setColor(Theme.inkMutedCss);
    this.status.setText(this.snapOn ? "Snap on" : "Snap off");
    if (this.selected || this.relocating) this.refreshGhost();
  }

  private tryUndo(): void {
    if (!GameState.canPlaceUndo()) {
      this.status.setColor(Theme.inkMutedCss);
      this.status.setText("Nothing to undo.");
      this.tweens.add({
        targets: this.undoBtn,
        alpha: 0.2,
        yoyo: true,
        duration: 90,
        repeat: 1,
      });
      return;
    }
    const undoneId = this.editing?.id;
    const flash = GameState.undoLastPlaceAction();
    if (!flash) {
      this.status.setColor("#e8a090");
      this.status.setText("Nothing to undo.");
      return;
    }
    // Keep edit selection when undoing rotate/move of the same piece
    const keepEdit =
      this.editing &&
      flash !== "Undid last place" &&
      (this.editing.kind === "building"
        ? GameState.data.placements.some((p) => p.id === undoneId)
        : GameState.data.roads.some((r) => r.id === undoneId));
    const live = keepEdit
      ? this.editing!.kind === "building"
        ? GameState.data.placements.find((p) => p.id === this.editing!.id)
        : GameState.data.roads.find((r) => r.id === this.editing!.id)
      : null;
    this.scene.restart({
      resumePlaceable: keepEdit ? undefined : (this.selected ?? undefined),
      resumeEdit: keepEdit ? this.editing! : undefined,
      relocating: keepEdit ? this.relocating : false,
      ghostGx: live?.gx ?? this.ghostGx,
      ghostGy: live?.gy ?? this.ghostGy,
      ghostRotation: live?.rotation ?? this.ghostRotation,
      flash,
    } satisfies BuildResumeData);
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
    for (let y = 0; y < mapH(); y++) {
      for (let x = 0; x < mapW(); x++) {
        const px = GRID_OX + x * GRID + GRID / 2;
        const py = GRID_OY + y * GRID + GRID / 2;
        let color = (x + y) % 2 === 0 ? 0xb89a6a : 0x8a6e45;
        if (isBorder(x, y)) color = 0x3d2a1a;
        if (isReservedTownProp(x, y)) color = 0xd4a017;
        this.add
          .rectangle(px, py, GRID - 1, GRID - 1, color, 1)
          .setStrokeStyle(1, 0x000000, 0.2);
      }
    }
  }

  /**
   * Soft glow on yard tiles for active layout wants — no text labels.
   * Kickoff: Build / construction mode only (hide on Town walk).
   * Same mint/amber outline ring + pulse as the former Town draw.
   */
  private placeWantZoneHighlight(): void {
    // Above grid + placed pieces (default 0); below ghost (20) / handle (30)
    const zoneDepth = 10;
    // Match former Town day alphas (no Night wash on Build dollhouse)
    const fillA = 0.2;
    const strokeA = 0.4;
    const pulseA = 0.32;

    const drawTiles = (
      tiles: Array<{ gx: number; gy: number }>,
      color: number,
    ) => {
      for (const t of tiles) {
        const x = GRID_OX + (t.gx + 0.5) * GRID;
        const y = GRID_OY + (t.gy + 0.5) * GRID;
        const glow = this.add
          .rectangle(x, y, GRID - 4, GRID - 4, color, fillA)
          .setStrokeStyle(2, color, strokeA)
          .setDepth(zoneDepth);
        this.tweens.add({
          targets: glow,
          alpha: pulseA,
          duration: 1100,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }
    };

    const b = GameState.barkeeperWant();
    if (b.status === "active" || b.status === "building") {
      drawTiles(wantZoneTiles(GameState.data.placements), 0x5ad4a0);
    }
    const r = GameState.rustWant();
    if (r.status === "active" || r.status === "building") {
      drawTiles(rustWantZoneTiles(GameState.data.placements), 0xd4a05a);
    }
    // Cal: cool blue-grey ring around cabin (Build-only glow lock)
    const c = GameState.calWant();
    if (c.status === "active" || c.status === "building") {
      drawTiles(calWantZoneTiles(GameState.data.placements), 0x7a9ab0);
    }
    // Table-only wants (data/wants.ts)
    for (const def of TABLE_WANTS) {
      if (GameState.tableWantState(def.id).status !== "active") continue;
      drawTiles(GameState.tableWantZoneTiles(def), def.zoneColor);
    }
  }

  private drawExistingPieces(): void {
    for (const road of GameState.data.roads) {
      const px = GRID_OX + road.gx * GRID + GRID / 2;
      const py = GRID_OY + road.gy * GRID + GRID / 2;
      const selected =
        this.editing?.kind === "road" && this.editing.id === road.id;
      // While relocating, hide the old road so the ghost is the source of truth
      if (selected && this.relocating) continue;
      if (isSceneryId(road.roadId)) {
        const sc = SCENERY[road.roadId];
        this.add.image(px, py, sc.texture).setDisplaySize(GRID - 2, GRID - 2);
        if (selected) {
          this.add
            .rectangle(px, py, GRID - 2, GRID - 2, 0xffe08a, 0)
            .setStrokeStyle(2, 0xffe08a, 1);
        }
        continue;
      }
      const def = ROADS[road.roadId];
      this.add
        .image(
          px,
          py,
          def.variant === "corner" ? "tile-road-corner" : "tile-road",
        )
        .setDisplaySize(GRID - 2, GRID - 2)
        .setAngle(road.rotation);
      if (selected) {
        this.add
          .rectangle(px, py, GRID - 2, GRID - 2, 0xffe08a, 0)
          .setStrokeStyle(2, 0xffe08a, 1);
      }
    }

    for (const p of GameState.data.placements) {
      const { w, h } = GameState.footprintFor(p.buildingId, p.rotation);
      const cx = GRID_OX + (p.gx + w / 2) * GRID;
      const cy = GRID_OY + (p.gy + h / 2) * GRID;
      const selected =
        this.editing?.kind === "building" && this.editing.id === p.id;
      if (selected && this.relocating) continue;
      const site = GameState.isConstructionSite(p);
      const stakedOnly = GameState.buildingPhaseOf(p) === "site";
      const colors = resolveBuildingColors(p.buildingId, p.paintId);
      const bw = w * GRID - 3;
      const bh = h * GRID - 3;
      // Same drawn art as the menu card. Sites show it faded with stakes.
      const art = Math.min(w, h) * GRID - 2;
      this.add
        .rectangle(cx, cy, bw, bh, colors.wall, site ? 0.12 : 0.25)
        .setStrokeStyle(
          selected ? 3 : 1,
          selected ? 0xffe08a : site ? 0xe8a050 : 0xf0d9b5,
          selected ? 1 : 0.5,
        );
      this.add
        .image(cx, cy, placeablePicKey(p.buildingId))
        .setDisplaySize(art, art)
        .setAlpha(site ? (stakedOnly ? 0.4 : 0.6) : 1);
      if (p.paintId) {
        // Georama paint shows as a small swatch on the corner
        this.add
          .rectangle(cx + bw / 2 - 4, cy - bh / 2 + 4, 6, 6, colors.wall, 1)
          .setStrokeStyle(1, 0x1a1410, 0.8);
      }
      if (site) {
        // Corner stakes — geometric markers, not letter tags
        const hw = bw / 2 - 2;
        const hh = bh / 2 - 2;
        for (const [ox, oy] of [
          [-hw, -hh],
          [hw, -hh],
          [-hw, hh],
          [hw, hh],
        ] as const) {
          this.add.rectangle(cx + ox, cy + oy, 4, 4, 0xe8a050, 0.95);
        }
      }
      // Door arrow follows rotation (sites too), so turning is always visible
      if (hasFacing(p.buildingId)) {
        const a = this.doorArrowPts(p.gx, p.gy, w, h, p.rotation);
        const tg = this.add.graphics();
        tg.fillStyle(0xffe08a, selected ? 1 : 0.8);
        tg.fillTriangle(
          a.x + a.pts[0], a.y + a.pts[1],
          a.x + a.pts[2], a.y + a.pts[3],
          a.x + a.pts[4], a.y + a.pts[5],
        );
      }
      // Door notch follows rotation so ROTATE preview matches town entrance
      if (!site && hasFacing(p.buildingId)) {
        const door = doorWorldMark(p.gx, p.gy, w, h, p.rotation, GRID);
        this.add
          .rectangle(
            GRID_OX + door.x,
            GRID_OY + door.y,
            Math.max(4, door.slabW * 0.85),
            Math.max(4, door.slabH * 0.85),
            0x1a1410,
            0.9,
          )
          .setStrokeStyle(1, 0xc4a574, 0.85);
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
        ? `${def.name} site: arrows turn it, hold to move.`
        : target.kind === "building" &&
            GameState.canPaintBuilding(
              live as (typeof GameState.data.placements)[number],
            )
          ? `${def.name} selected: arrows turn it, hold to move.`
          : `${def.name} selected: turn it with the arrows, or hold it to move.`,
    } satisfies BuildResumeData);
  }

  private beginRelocate(): void {
    if (!this.editing) {
      this.status.setColor("#e8a090");
      this.status.setText("Tap a building or road first.");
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
    // UI brief: clearing catalog / place mode drops the undo stack
    if (wasPlacing) GameState.clearPlaceUndo();
    this.scene.restart({
      flash: wasPlacing ? "Placement cancelled." : "Edit cancelled.",
    } satisfies BuildResumeData);
  }

  /** Payload that rebuilds the scene with the current pick / edit intact. */
  private resumePayload(): BuildResumeData {
    if (this.editing) {
      return {
        resumeEdit: this.editing,
        relocating: this.relocating,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: this.ghostRotation,
      };
    }
    if (this.selected) {
      return {
        resumePlaceable: this.selected,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: this.ghostRotation,
      };
    }
    return { ghostGx: this.ghostGx, ghostGy: this.ghostGy };
  }

  /** Why a catalog piece can't be picked at all (null = pickable). */
  private catalogLock(b: PlaceableDef): string | null {
    if (b.kind !== "building") return null;
    if (b.unique && GameState.ownedBuildings().includes(b.id)) {
      return "Already built.";
    }
    if (b.id !== "campfire" && !GameState.hasCampfire()) {
      return "Build the campfire first.";
    }
    if (b.id === "caravan_pad" && !GameState.isCaravanPadUnlocked()) {
      return GameState.getCaravanPolicy() === "B"
        ? "Place a building site first."
        : "Build the campfire first.";
    }
    if (!GameState.isCatalogBuildingUnlocked(b.id)) {
      const scrap = BLUEPRINT_SCRAP_LIST.find((x) =>
        (x.catalogBuildings as readonly string[]).includes(b.id),
      );
      return scrap
        ? `Needs the ${scrap.title} from Cave Floor ${scrap.floor}.`
        : "Needs a blueprint scrap from the Cave.";
    }
    return null;
  }

  /**
   * Modern card menu: category tabs, a swipeable row of icon cards, and a
   * detail panel (cost + attributes) for the selected piece.
   * Greyed card = locked or you can't afford it yet.
   */
  private drawCatalog(startY: number): void {
    const { width, height } = this.scale;
    // Cards glow by pack plus Stash, same as the buy check
    const inv = GameState.buildMats();

    if (this.selected) {
      catalogTab = TAB_OF[getPlaceable(this.selected).kind];
    }

    // --- Tabs ---
    const tabW = (width - 24 - 4 * (TABS.length - 1)) / TABS.length;
    TABS.forEach((t, i) => {
      const x = 12 + i * (tabW + 4);
      const on = t.id === catalogTab;
      const bg = this.add
        .rectangle(x, startY, tabW, 26, on ? Theme.accent : Theme.panelRaised, 1)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      this.add
        .text(x + tabW / 2, startY + 13, t.label, {
          fontFamily: Fonts.body,
          fontSize: "12px",
          color: on ? "#1A1410" : Theme.ink,
        })
        .setOrigin(0.5);
      bg.on("pointerdown", () => {
        if (t.id === catalogTab) return;
        catalogTab = t.id;
        catalogScroll = 0;
        this.scene.restart(this.resumePayload());
      });
    });

    // --- Card row (drag to scroll) ---
    // One "Road" card: corners are chosen automatically while you drag
    const pool = GameState.hasTowerToken()
      ? [...PLACEABLE_LIST, getPlaceable("water_tower")]
      : PLACEABLE_LIST;
    const items = pool.filter(
      (b) =>
        TAB_OF[b.kind] === catalogTab &&
        b.id !== "road_corner" &&
        // not unlocked yet: stays off the menu until its milestone
        !(
          b.kind === "building" &&
          (GameState.buildUnlockHint(b.id) ||
            !GameState.isCatalogBuildingUnlocked(b.id))
        ) &&
        // wish-unlocked scenery (June's grave marker) stays hidden until earned
        !GameState.isSceneryLocked(b.id) &&
        // one-of-a-kind buildings vanish from the menu once built
        !(b.unique && GameState.ownedBuildings().includes(b.id as never)),
    ).sort((a, b) => Number(b.kind === "road") - Number(a.kind === "road"));
    const cardW = 66;
    const gap = 6;
    const cardH = 68;
    const rowY = startY + 32;
    const rowW = width - 24;
    const landSlot = catalogTab === "buildings" && !GameState.landBuyInfo().hidden ? 1 : 0;
    const contentW = (items.length + landSlot) * (cardW + gap) - gap;
    const minScroll = Math.min(0, rowW - contentW);
    catalogScroll = Phaser.Math.Clamp(catalogScroll, minScroll, 0);
    const holder = this.add.container(12 + catalogScroll, rowY);

    items.forEach((b, i) => {
      const x = i * (cardW + gap);
      const lock = this.catalogLock(b);
      const recipe = GameState.placementRecipe(b.id);
      const afford = canAfford(inv, recipe);
      const dim = !!lock || !afford;
      const sel = this.selected === b.id;
      const card = this.add
        .rectangle(x, 0, cardW, cardH, sel ? 0x6b4a28 : Theme.panel, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(sel ? 3 : 1, sel ? Theme.accentHot : 0x5a4632, 1);
      const icon = this.add
        .image(x + cardW / 2, 24, placeablePicKey(b.id))
        .setDisplaySize(40, 40);
      const name = this.add
        .text(x + cardW / 2, 52, menuName(b.id, b.name), {
          fontFamily: Fonts.body,
          fontSize: "10px",
          color: Theme.ink,
          align: "center",
          wordWrap: { width: cardW - 4 },
        })
        .setOrigin(0.5);
      const parts: Phaser.GameObjects.GameObject[] = [card, icon, name];
      if (lock) {
        parts.push(
          this.add.text(x + cardW - 12, 4, "🔒", { fontSize: "11px" }),
        );
      }
      if (dim) {
        card.setAlpha(0.45);
        icon.setAlpha(0.35);
        name.setAlpha(0.5);
      }
      holder.add(parts);
    });

    // "Buy land" card at the end of the Buildings row
    const land = GameState.landBuyInfo();
    const showLand = catalogTab === "buildings" && !land.hidden;
    const landOk = !land.locked && canAfford(GameState.buildMats(), land.cost);
    if (showLand) {
      const lx = items.length * (cardW + gap);
      const lcard = this.add
        .rectangle(lx, 0, cardW, cardH, Theme.panel, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(1, 0xd4a017, 1);
      const plot = this.add.graphics();
      plot.fillStyle(0xdcbb7c, 1).fillRect(lx + 14, 6, 38, 22);
      plot.lineStyle(2, 0x6e4727, 1).strokeRect(lx + 14, 6, 38, 22);
      plot.fillStyle(0xb8483a, 1).fillRect(lx + 30, 10, 6, 14).fillRect(lx + 26, 14, 14, 6);
      const lparts: Phaser.GameObjects.GameObject[] = [lcard, plot];
      const mats = Object.keys(land.cost) as MaterialId[];
      mats.forEach((m, i) => {
        const mx = lx + 8 + i * 29;
        lparts.push(
          this.add.image(mx + 6, 41, materialPicKey(m)).setDisplaySize(13, 13),
          this.add
            .text(mx + 14, 35, `${land.cost[m]}`, {
              fontFamily: Fonts.body,
              fontSize: "11px",
              color: Theme.ink,
            }),
        );
      });
      lparts.push(
        this.add
          .text(lx + cardW / 2, 57, "Buy land", {
            fontFamily: Fonts.body,
            fontSize: "10px",
            color: Theme.ink,
          })
          .setOrigin(0.5),
      );
      if (!landOk) lparts.forEach((o) => (o as unknown as { setAlpha(a: number): void }).setAlpha(0.45));
      holder.add(lparts);
    }

    // Swipe to scroll; a tap without movement picks the card under the finger
    let downX = 0;
    let startScroll = 0;
    let tracking = false;
    let moved = false;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (this.paintPicker.isOpen()) return;
      if (p.y < rowY || p.y > rowY + cardH) return;
      tracking = true;
      moved = false;
      downX = p.x;
      startScroll = catalogScroll;
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!tracking) return;
      if (Math.abs(p.x - downX) > 8) moved = true;
      if (!moved) return;
      catalogScroll = Phaser.Math.Clamp(
        startScroll + (p.x - downX),
        minScroll,
        0,
      );
      holder.x = 12 + catalogScroll;
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (!tracking) return;
      tracking = false;
      if (moved) return;
      const idx = Math.floor((p.x - 12 - catalogScroll) / (cardW + gap));
      const within = (p.x - 12 - catalogScroll) - idx * (cardW + gap) <= cardW;
      if (within && idx === items.length && landSlot) {
        const res = GameState.buyLandStep();
        if (!res.ok) {
          this.status.setColor("#f0c060");
          this.status.setText(res.message);
          return;
        }
        this.scene.restart({ ...this.resumePayload(), flash: res.message });
        return;
      }
      const b = items[idx];
      if (!b || !within || idx < 0) return;
      const lock = this.catalogLock(b);
      if (lock) {
        this.status.setColor("#f0c060");
        this.status.setText(`${b.name}: ${lock}`);
        return;
      }
      this.scene.restart({
        resumePlaceable: b.id,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: 0,
        flash: "Tap the map, then PLACE.",
      } satisfies BuildResumeData);
    });

    // --- Detail panel ---
    const detY = rowY + cardH + 6;
    const detH = Math.max(40, Math.min(86, height - 46 - detY));
    this.add
      .rectangle(12, detY, width - 24, detH, Theme.panelRaised, 1)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x5a4632, 1);
    const sel = this.selected ? getPlaceable(this.selected) : null;
    if (!sel) {
      this.add
        .text(width / 2, detY + detH / 2, "Tap a piece to see what it costs", {
          fontFamily: Fonts.body,
          fontSize: "12px",
          color: Theme.inkMutedCss,
        })
        .setOrigin(0.5);
      return;
    }
    const recipe = GameState.placementRecipe(sel.id);
    this.add
      .image(32, detY + 17, placeablePicKey(sel.id))
      .setDisplaySize(26, 26);
    this.add.text(52, detY + 5, menuName(sel.id, sel.name), {
      fontFamily: Fonts.body,
      fontSize: "14px",
      color: Theme.ink,
      fontStyle: "bold",
    });
    this.add.text(52, detY + 23, MENU_TIP[sel.id], {
      fontFamily: Fonts.body,
      fontSize: "11px",
      color: "#d9c7a3",
    });
    // Cost chips sit inline on the name row, right-aligned (green = enough, red = short)
    const costItems = (Object.keys(recipe) as MaterialId[]).map((m) => {
      const need = recipe[m] ?? 0;
      const have = inv[m] ?? 0;
      const label = this.add
        .text(0, 0, `${have}/${need}`, {
          fontFamily: Fonts.body,
          fontSize: "11px",
          color: "#ffffff",
        })
        .setDepth(2);
      return { m, ok: have >= need, label, w: 20 + label.width + 6 };
    });
    let cx = width - 18 - costItems.reduce((n, it) => n + it.w + 4, -4);
    const cy = detY + 4;
    costItems.forEach((it) => {
      this.add
        .rectangle(cx, cy, it.w, 20, it.ok ? 0x3f5f2c : 0x8a3426, 1)
        .setOrigin(0, 0)
        .setDepth(1);
      this.add
        .image(cx + 11, cy + 10, materialPicKey(it.m))
        .setDisplaySize(15, 15)
        .setDepth(2);
      it.label.setPosition(cx + 20, cy + 4);
      cx += it.w + 4;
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
    const live = GameState.data.placements.find(
      (p) => p.id === this.editing!.id,
    );
    return !!live && GameState.isConstructionSite(live);
  }

  private editingPaintable(): boolean {
    if (!this.editing || this.editing.kind !== "building") return false;
    const live = GameState.data.placements.find(
      (p) => p.id === this.editing!.id,
    );
    return !!live && GameState.canPaintBuilding(live);
  }

  private refreshActionButtons(): void {
    const placing = !!this.selected;
    const editing = !!this.editing && !this.relocating;
    const moving = !!this.editing && this.relocating;
    const siteEdit = editing && this.editingSite();
    const paintEdit = editing && this.editingPaintable();

    this.rotateBtn.setAlpha(placing || editing || moving ? 1 : 0.35);
    this.rotateBtn.setBackgroundColor(
      placing || editing || moving ? Theme.panelRaisedCss : "#2a2018",
    );

    // UNDO: muted when empty; ink + accent feel when armed
    const canUndo = GameState.canPlaceUndo();
    this.undoBtn.setAlpha(canUndo ? 1 : 0.4);
    this.undoBtn.setColor(canUndo ? Theme.ink : Theme.inkMutedCss);
    this.undoBtn.setBackgroundColor(canUndo ? Theme.panelRaisedCss : Theme.panelCss);

    // SNAP toggle chrome
    this.snapBtn.setText(this.snapOn ? "SNAP: on" : "SNAP: off");
    this.snapBtn.setAlpha(1);
    this.snapBtn.setColor(this.snapOn ? Theme.ink : Theme.inkMutedCss);
    this.snapBtn.setBackgroundColor(
      this.snapOn ? Theme.panelRaisedCss : Theme.panelCss,
    );

    if (moving) {
      this.placeBtn.setText("CONFIRM");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor(Theme.successCss);
      this.moveBtn.setVisible(false);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (siteEdit) {
      // Ops sites: CLEAR frees the footprint
      this.placeBtn.setText("CLEAR");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor(Theme.dangerCss);
      this.moveBtn.setVisible(true).setAlpha(1);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (paintEdit) {
      // Finished landmark: middle button opens Georama paint tray
      this.placeBtn.setText("PAINT");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor("#5a3a4a");
      this.moveBtn.setVisible(true).setAlpha(1);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (editing) {
      // A placed piece is selected: the check button accepts it as it stands
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor(Theme.successCss);
      this.moveBtn.setVisible(true).setAlpha(1);
      this.cancelBtn.setVisible(true).setAlpha(1);
    } else if (placing) {
      this.placeBtn.setText("PLACE");
      this.placeBtn.setAlpha(1);
      this.placeBtn.setBackgroundColor(Theme.successCss);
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

    // Fewer buttons: only show what can act right now. MOVE is hold-and-drag.
    const idle = !placing && !editing && !moving;
    this.moveBtn.setVisible(false);
    this.snapBtn.setVisible(false);
    this.undoBtn.setVisible(canUndo);
    // Rotation lives on the curved arrows around the piece, not a button
    this.rotateBtn.setVisible(false);
    this.placeBtn.setVisible(!idle);
  }

  /**
   * Ghost colors (UI brief):
   * - fill alpha ≤0.45
   * - valid = accent stroke; blocked = danger stroke
   * - gold outline when editing in place (no relocate yet)
   * - free-float drag draws at finger-offset center when SNAP is off
   */
  private refreshGhost(): void {
    this.refreshGhostInner();
    this.drawGhostArt();
    this.drawRotateArrows();
  }

  /** The piece's own drawn art rides on the placement ghost. */
  private drawGhostArt(): void {
    const img = this.ghostImg;
    const id = this.activePlaceableId();
    const placing = this.selected || this.relocating;
    if (!id || !placing || this.roadDrawMode() || this.roadDrawing) {
      img.setVisible(false);
      return;
    }
    const { w, h } = GameState.footprintFor(id, this.ghostRotation);
    const floating =
      this.dragging &&
      this.dragMoved &&
      !this.snapOn &&
      this.freeGhostCx !== null &&
      this.freeGhostCy !== null;
    const cx = floating
      ? this.freeGhostCx!
      : GRID_OX + (this.ghostGx + w / 2) * GRID;
    const cy = floating
      ? this.freeGhostCy!
      : GRID_OY + (this.ghostGy + h / 2) * GRID;
    const bad = GameState.canPlace(id, this.ghostGx, this.ghostGy, this.placeOptions()) !== null;
    const size = Math.min(w, h) * GRID - 2;
    img
      .setTexture(placeablePicKey(id))
      .setPosition(cx, cy)
      .setDisplaySize(size, size)
      .setAlpha(bad ? 0.45 : 0.9)
      .setTint(bad ? 0xff8a7a : 0xffffff)
      .setVisible(true);
  }

  private refreshGhostInner(): void {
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
      if (hasFacing(placeableId)) {
        this.drawGhostDoor(this.ghostGx, this.ghostGy, w, h);
      }
      return;
    }

    if (this.roadDrawMode()) {
      this.drawRoadPreview();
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
    const afford = freeMove || canAfford(GameState.buildMats(), recipe);
    const sitePlace =
      !freeMove &&
      def.kind === "building" &&
      isLureSiteBuilding(def.id);

    let fill: number;
    let stroke: number;
    let statusColor: string;
    let statusText: string;
    const nameBit = sitePlace
      ? `${menuName(def.id, def.name)} site`
      : menuName(def.id, def.name);
    const need = missingMaterials(GameState.buildMats(), recipe)
      .map((m) => `${m.short} ${MATERIALS[m.id].name}`)
      .join(", ");

    if (geomErr) {
      fill = Theme.danger;
      stroke = Theme.danger;
      statusColor = Theme.dangerCss;
      statusText = `${nameBit}: ${geomErr}`;
    } else if (!afford) {
      fill = 0xc4893a;
      stroke = Theme.accent;
      statusColor = "#f0c060";
      statusText = need ? `Need ${need}` : "Not enough materials";
    } else {
      fill = Theme.success;
      stroke = Theme.accent;
      statusColor = Theme.inkMutedCss;
      statusText = freeMove
        ? "Let go to drop it here"
        : sitePlace
          ? "Tap PLACE to stake it"
          : "Tap PLACE";
    }

    // Free-float: draw footprint centered on finger-offset aim, not tile-locked
    const floating =
      this.dragging &&
      this.dragMoved &&
      !this.snapOn &&
      this.freeGhostCx !== null &&
      this.freeGhostCy !== null;

    if (floating) {
      const ox = this.freeGhostCx! - (w * GRID) / 2;
      const oy = this.freeGhostCy! - (h * GRID) / 2;
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const px = ox + dx * GRID;
          const py = oy + dy * GRID;
          this.ghostGfx.fillStyle(fill, 0.45);
          this.ghostGfx.fillRect(px + 1, py + 1, GRID - 2, GRID - 2);
          this.ghostGfx.lineStyle(2, stroke, 0.95);
          this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
        }
      }
      if (def.kind === "building" && hasFacing(def.id)) {
        // Door notch relative to free float top-left (fake gx/gy in px space)
        const door = doorWorldMark(0, 0, w, h, this.ghostRotation, GRID);
        this.ghostGfx.fillStyle(0x1a1410, 0.85);
        this.ghostGfx.fillRect(
          ox + door.x - door.slabW / 2,
          oy + door.y - door.slabH / 2,
          Math.max(4, door.slabW * 0.85),
          Math.max(4, door.slabH * 0.85),
        );
      }
    } else {
      for (const t of footprintTiles(this.ghostGx, this.ghostGy, w, h)) {
        const px = GRID_OX + t.gx * GRID;
        const py = GRID_OY + t.gy * GRID;
        this.ghostGfx.fillStyle(fill, 0.45);
        this.ghostGfx.fillRect(px + 1, py + 1, GRID - 2, GRID - 2);
        this.ghostGfx.lineStyle(2, stroke, 0.95);
        this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
      }
      if (def.kind === "building" && hasFacing(def.id)) {
        this.drawGhostDoor(this.ghostGx, this.ghostGy, w, h);
      }
    }

    // Ops/dwelling site: ghost silhouette of the finished landmark inside the
    // footprint so staking shows the reward shape (not only colored tiles).
    if (sitePlace && !geomErr) {
      const colors = resolveBuildingColors(def.id as BuildingId, undefined);
      const gx0 = GRID_OX + this.ghostGx * GRID;
      const gy0 = GRID_OY + this.ghostGy * GRID;
      const fw = w * GRID;
      const fh = h * GRID;
      const pad = 4;
      this.ghostGfx.fillStyle(colors.wall, 0.38);
      this.ghostGfx.fillRect(gx0 + pad, gy0 + pad, fw - pad * 2, fh - pad * 2);
      const roofH = Math.max(8, Math.round(fh * 0.34));
      this.ghostGfx.fillStyle(colors.roof, 0.5);
      this.ghostGfx.fillRect(gx0 + pad + 1, gy0 + pad, fw - pad * 2 - 2, roofH);
      this.ghostGfx.lineStyle(2, 0xe8a050, 0.85);
      this.ghostGfx.strokeRect(gx0 + pad - 1, gy0 + pad - 1, fw - pad * 2 + 2, fh - pad * 2 + 2);
    }

    this.status.setColor(statusColor);
    this.status.setText(statusText);

    if (this.selected || this.relocating) {
      this.placeBtn.setAlpha(geomErr || !afford ? 0.45 : 1);
      this.placeBtn.setBackgroundColor(
        geomErr || !afford ? "#5a3a22" : Theme.successCss,
      );
    }
  }

  /** Door notch on the ghost — turns with ROTATE so entrance side is obvious. */
  /** Bright arrow just outside the door face: the one thing that shows which way a piece faces. */
  private doorArrowPts(
    gx: number,
    gy: number,
    w: number,
    h: number,
    rotation: Rotation,
  ): { x: number; y: number; pts: [number, number, number, number, number, number] } {
    const door = doorWorldMark(gx, gy, w, h, rotation, GRID);
    const cx = (gx + w / 2) * GRID;
    const cy = (gy + h / 2) * GRID;
    const dx = door.x - cx;
    const dy = door.y - cy;
    let ux = 0;
    let uy = 0;
    if (Math.abs(dx) > Math.abs(dy)) ux = dx > 0 ? 1 : -1;
    else uy = dy > 0 ? 1 : -1;
    const bx = GRID_OX + door.x + ux * 9;
    const by = GRID_OY + door.y + uy * 9;
    // Tip points away from the building; base sits on the wall
    const tipX = ux * 6;
    const tipY = uy * 6;
    const px = -uy * 5;
    const py = ux * 5;
    return {
      x: bx,
      y: by,
      pts: [tipX, tipY, -tipX * 0.6 + px, -tipY * 0.6 + py, -tipX * 0.6 - px, -tipY * 0.6 - py],
    };
  }

  private drawGhostDoor(gx: number, gy: number, w: number, h: number): void {
    const door = doorWorldMark(gx, gy, w, h, this.ghostRotation, GRID);
    this.ghostGfx.fillStyle(0x1a1410, 0.85);
    this.ghostGfx.fillRect(
      GRID_OX + door.x - door.slabW / 2,
      GRID_OY + door.y - door.slabH / 2,
      Math.max(4, door.slabW * 0.85),
      Math.max(4, door.slabH * 0.85),
    );
    const a = this.doorArrowPts(gx, gy, w, h, this.ghostRotation);
    this.ghostGfx.fillStyle(0xffe08a, 1);
    this.ghostGfx.lineStyle(1, 0x1a1410, 0.9);
    this.ghostGfx.fillTriangle(
      a.x + a.pts[0], a.y + a.pts[1],
      a.x + a.pts[2], a.y + a.pts[3],
      a.x + a.pts[4], a.y + a.pts[5],
    );
  }

  private tryRotate(step: 90 | 270 = 90): void {
    if (this.roadDrawMode()) {
      this.status.setColor(Theme.inkMutedCss);
      this.status.setText("Roads turn by themselves. Just drag the path you want.");
      return;
    }
    // New place or relocate ghost: spin without committing
    if (this.selected || this.relocating) {
      this.ghostRotation = ((this.ghostRotation + step) % 360) as Rotation;
      this.refreshGhost();
      // Quick spin so you see the piece turn, then it settles upright
      this.ghostImg.setAngle(step === 90 ? -90 : 90);
      this.tweens.add({
        targets: this.ghostImg,
        angle: 0,
        duration: 180,
        ease: "Sine.easeOut",
      });
      return;
    }

    // Edit in place: commit +90° if the new footprint fits
    if (this.editing) {
      const err =
        this.editing.kind === "building"
          ? GameState.rotateBuilding(this.editing.id, step)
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
    this.status.setText("Choose a building from the list or tap a placed one first.");
  }

  private openPaintForEdit(): void {
    if (!this.editing || this.editing.kind !== "building") return;
    const placementId = this.editing.id;
    const def = getPlaceable(this.editing.placeableId);
    this.paintPicker.show({
      placementId,
      onDone: (result) => {
        if (result === "cancel") return;
        const err =
          result === "reset"
            ? GameState.setBuildingPaint(placementId, null)
            : GameState.setBuildingPaint(placementId, result);
        if (err) {
          this.status.setColor("#e8a090");
          this.status.setText(err);
          return;
        }
        this.scene.restart({
          resumeEdit: this.editing!,
          relocating: false,
          ghostGx: this.ghostGx,
          ghostGy: this.ghostGy,
          ghostRotation: this.ghostRotation,
          flash:
            result === "reset"
              ? `${def.name}: paint removed.`
              : `${def.name}: painted.`,
        } satisfies BuildResumeData);
      },
    });
  }

  private tryConfirm(): void {
    // Finished landmark edit tray: middle button is PAINT
    if (
      this.editing &&
      !this.relocating &&
      !this.selected &&
      this.editingPaintable()
    ) {
      this.openPaintForEdit();
      return;
    }

    // Placed piece selected, nothing pending (turns are already saved): accept it as it is
    if (
      this.editing &&
      !this.relocating &&
      !this.selected &&
      !this.editingSite() &&
      !this.editingPaintable()
    ) {
      const def = getPlaceable(this.editing.placeableId);
      this.scene.restart({ flash: `${def.name} is placed.` } satisfies BuildResumeData);
      return;
    }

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

    // Ops site: CLEAR unfinished scaffold from the edit tray
    if (this.editing && !this.relocating && this.editingSite()) {
      const err = GameState.clearConstructionSite(this.editing.id);
      if (err) {
        this.status.setColor("#e8a090");
        this.status.setText(err);
        return;
      }
      const def = getPlaceable(this.editing.placeableId);
      this.scene.restart({
        flash: `${def.name} site cleared.`,
      } satisfies BuildResumeData);
      return;
    }

    if (!this.selected) {
      this.status.setColor("#e8a090");
      this.status.setText(
        this.editing
          ? this.editingPaintable()
            ? "Tap PAINT, or use the arrows or hold to move."
            : "Use the arrows to turn it, or hold to move."
          : "Choose a building or road from the list below the map.",
      );
      return;
    }

    if (this.roadDrawMode()) {
      if (this.roadPath.length === 0) {
        this.status.setColor("#e8a090");
        this.status.setText("Drag across the map to draw a road first.");
        return;
      }
      const plan = GameState.roadPathPlan(this.roadPath);
      const n = plan.tiles.length;
      const rerr = GameState.placeRoadPath(this.roadPath);
      if (rerr) {
        this.status.setColor("#f0c060");
        this.status.setText(rerr);
        return;
      }
      this.scene.restart({
        resumePlaceable: this.selected!,
        ghostGx: this.ghostGx,
        ghostGy: this.ghostGy,
        ghostRotation: 0,
        flash: `Laid ${n} road ${n === 1 ? "tile" : "tiles"}. Drag to draw more.`,
      } satisfies BuildResumeData);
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

    GameAudio.play("buildPlace");
    GameState.noteRecentPlacement(
      GameState.data.placements[GameState.data.placements.length - 1]?.id,
    );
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

    // D2: only planting Campfire clears coach #3 — roads/other places must
    // not kill the rebuild coach before the first Forest-return beat.
    if (placeableId === "campfire") {
      GameState.markCoachReturnMae();
    }
    const campfireFlash =
      placeableId === "campfire"
        ? "Campfire built. Walk up and tap it to sleep until morning, evening or night."
        : null;
    const homesteadFlash =
      placeableId === "homestead"
        ? "Homestead built. Go inside and tap the bed to rest."
        : null;
    const sitePlaced =
      def.kind === "building" && isLureSiteBuilding(def.id as never);

    this.scene.restart({
      resumePlaceable: keepGoing ? placeableId : undefined,
      ghostGx: nextGx,
      ghostGy: nextGy,
      ghostRotation: this.ghostRotation,
      flash:
        campfireFlash ??
        homesteadFlash ??
        (sitePlaced
          ? `${def.name} site placed. Gather the materials; Mae can tell you what's missing.`
          : keepGoing
            ? `Placed ${def.name}. Tap another tile to place more.`
            : `Placed ${def.name} at (${gx},${gy}) ${GameState.footprintFor(placeableId, this.ghostRotation).w}×${GameState.footprintFor(placeableId, this.ghostRotation).h}. Choose another or go back to town.`),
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
