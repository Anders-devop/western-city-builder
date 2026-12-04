/**
 * Ephemeral Georama paint tray — small Western palette swatches.
 * Opens on demand (Build yard PAINT / floating A on outdoor landmarks).
 * Not a permanent HUD label: Board chrome + color discs only, short-lived.
 */

import Phaser from "phaser";
import {
  BUILDING_PAINT_LIST,
  type BuildingPaintId,
  resolveBuildingColors,
} from "../data/buildingPaint";
import { BUILDINGS } from "../data/buildings";
import { GameState } from "../GameState";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type PaintPickerResult = BuildingPaintId | "cancel" | "reset";

interface PaintPickerOpts {
  placementId: number;
  onDone: (result: PaintPickerResult) => void;
}

export class PaintPicker {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly previewWall: Phaser.GameObjects.Rectangle;
  private readonly previewRoof: Phaser.GameObjects.Rectangle;
  private readonly hint!: Phaser.GameObjects.Text;
  private readonly swatchRings: Map<
    BuildingPaintId | "default",
    Phaser.GameObjects.Arc
  > = new Map();
  private open = false;
  private placementId = 0;
  private onDone: ((result: PaintPickerResult) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const { width, height } = scene.scale;
    const depth = 1120;
    const panelW = Math.min(width - SCREEN_MARGIN * 2, 320);
    const panelH = 188;
    const cx = width / 2;
    const cy = Math.min(height * 0.34, height - panelH / 2 - 120);
    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.5)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow world taps while painting */
    });

    const chrome = drawBoardChrome(scene, {
      x: panelX,
      y: panelY,
      width: panelW,
      height: panelH,
      depth: 0,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    chrome.setScrollFactor(0);

    const panelHit = scene.add
      .rectangle(cx, cy, panelW, panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    const title = scene.add
      .text(panelX + 14, panelY + 7, "PAINT", {
        fontFamily: Fonts.display,
        fontSize: "15px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    // Mini wall/roof preview (no name tags)
    this.previewWall = scene.add
      .rectangle(panelX + 36, panelY + 82, 36, 36, 0xc4a070)
      .setStrokeStyle(2, 0xf0d9b5, 0.9)
      .setScrollFactor(0);
    this.previewRoof = scene.add
      .rectangle(panelX + 36, panelY + 60, 36, 14, 0x8a6848)
      .setStrokeStyle(1, 0x1a1410, 0.35)
      .setScrollFactor(0);

    this.hint = scene.add
      .text(cx, panelY + panelH - 48, "", {
        fontFamily: Fonts.body,
        fontSize: "11px",
        color: Theme.inkMutedCss,
        align: "center",
        wordWrap: { width: panelW - 24 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0);

    this.root.add([
      dim,
      chrome,
      panelHit,
      title,
      this.previewWall,
      this.previewRoof,
      this.hint,
    ]);

    // Default (catalog) swatch + palette discs
    const swatchY = panelY + 78;
    const startX = panelX + 78;
    const gap = 28;
    this.addSwatch(startX, swatchY, "default", 0xb89868, () =>
      this.finish("reset"),
    );
    BUILDING_PAINT_LIST.forEach((paint, i) => {
      const unlocked = GameState.isPaintUnlocked(paint.id);
      this.addSwatch(
        startX + (i + 1) * gap,
        swatchY,
        paint.id,
        unlocked ? paint.wall : 0x4a4038,
        () => {
          if (!GameState.isPaintUnlocked(paint.id)) {
            const next = GameState.nextBlueprintGoal();
            this.hint.setColor("#f0c060");
            this.hint.setText(
              next?.id === "stain_ledger"
                ? `Sealed — Cave Floor ${next.floor} stain ledger`
                : "Sealed — need Canyon stain ledger",
            );
            return;
          }
          this.finish(paint.id);
        },
        unlocked,
      );
    });

    const never = scene.add
      .text(cx, panelY + panelH - 18, "Never mind", {
        fontFamily: Fonts.body,
        fontSize: "12px",
        color: Theme.inkMutedCss,
        backgroundColor: Theme.panelRaisedCss,
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    never.on("pointerdown", () => this.finish("cancel"));
    this.root.add(never);
  }

  isOpen(): boolean {
    return this.open;
  }

  show(opts: PaintPickerOpts): void {
    this.placementId = opts.placementId;
    this.onDone = opts.onDone;
    this.open = true;
    this.hint.setColor(Theme.inkMutedCss);
    this.hint.setText(
      GameState.isBlueprintUnlocked("stain_ledger")
        ? ""
        : "Dim discs need a Canyon scrap",
    );
    this.syncPreview();
    this.root.setVisible(true);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private addSwatch(
    x: number,
    y: number,
    key: BuildingPaintId | "default",
    fill: number,
    onPick: () => void,
    unlocked = true,
  ): void {
    const disc = this.scene.add
      .circle(x, y, 11, fill, unlocked ? 1 : 0.45)
      .setStrokeStyle(2, unlocked ? 0xf0d9b5 : 0x6a5a48, unlocked ? 0.85 : 0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    disc.on("pointerdown", onPick);
    this.swatchRings.set(key, disc);
    this.root.add(disc);
  }

  private syncPreview(): void {
    const placed = GameState.data.placements.find(
      (p) => p.id === this.placementId,
    );
    if (!placed) return;
    const colors = resolveBuildingColors(placed.buildingId, placed.paintId);
    this.previewWall.setFillStyle(colors.wall, 1);
    this.previewRoof.setFillStyle(colors.roof, 1);

    const active: BuildingPaintId | "default" = colors.paintId ?? "default";
    for (const [key, disc] of this.swatchRings) {
      const on = key === active;
      disc.setStrokeStyle(on ? 3 : 2, on ? 0xffe08a : 0xf0d9b5, on ? 1 : 0.85);
      disc.setScale(on ? 1.12 : 1);
    }
    // Default swatch uses catalog wall so "reset" is visible
    const defDisc = this.swatchRings.get("default");
    if (defDisc) {
      const catalog = BUILDINGS[placed.buildingId]?.color ?? 0xb89868;
      defDisc.setFillStyle(catalog, 1);
    }
  }

  private finish(result: PaintPickerResult): void {
    if (!this.open) return;
    this.open = false;
    this.root.setVisible(false);
    const cb = this.onDone;
    this.onDone = null;
    cb?.(result);
  }
}
