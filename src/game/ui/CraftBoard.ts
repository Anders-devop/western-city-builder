/**
 * Smith Craft Board — Canyon mats → tools as a tap-to-craft image tile grid.
 * Same D1 Board chrome as Mae / Barkeeper / Trader / Wanted.
 * Opens from Smith Board › Craft (Day porch or Eve anvil), or from the
 * backpack header › Craft (simple crafts only, no Smith needed).
 */

import Phaser from "phaser";
import { canAfford, formatMissingMaterials } from "../data/materials";
import {
  CRAFT_HOME_IDS,
  CRAFT_OTHER_IDS,
  CRAFT_PORTABLE_IDS,
  craftIconKey,
  craftRecipesFor,
  formatCraftCostShort,
  type CraftRecipe,
} from "../data/craftBench";
import { GameState } from "../GameState";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type CraftBoardResult = "close" | "crafted";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

interface CraftTileView {
  root: Phaser.GameObjects.Container;
  plate: Phaser.GameObjects.Rectangle;
  rim: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  cost: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

/** Footer text rows only (Other / Back / Walk) — crafts are tiles. */
const MAX_FOOTER = 3;
const TILE_W = 88;
const TILE_H = 84;
const TILE_GAP_X = 12;
const TILE_GAP_Y = 10;
const TILE_COLS = 2;

export class CraftBoard {
  private readonly scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private tiles: CraftTileView[] = [];
  private open = false;
  private onDone: ((result: CraftBoardResult) => void) | null = null;
  private lastResult: CraftBoardResult = "close";
  private page: "home" | "other" = "home";
  private selectedId: string | null = null;
  /** Opened from the pack — no smith, simple crafts on one page. */
  private portable = false;

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly panelX: number;
  private readonly panelY: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly gridTop: number;
  private readonly footerTop: number;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    // Tall enough for body + 2×2 tiles + ≤2 footer rows on 390×780
    this.panelH = Math.min(420, height - 160);
    this.cx = width / 2;
    this.cy = Math.min(height * 0.4, height - this.panelH / 2 - 96);
    this.panelX = this.cx - this.panelW / 2;
    this.panelY = this.cy - this.panelH / 2;
    this.gridTop = this.panelY + BOARD_HEADER_H + 52;
    this.footerTop = this.panelY + this.panelH - 36;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow */
    });

    const chrome = drawBoardChrome(scene, {
      x: this.panelX,
      y: this.panelY,
      width: this.panelW,
      height: this.panelH,
      depth: 0,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    chrome.setScrollFactor(0);

    const panelHit = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    const title = scene.add
      .text(this.panelX + 14, this.panelY + 7, "CRAFT", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.body = scene.add
      .text(this.panelX + 14, this.panelY + BOARD_HEADER_H + 8, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        lineSpacing: 4,
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, chrome, panelHit, title, this.body]);

    // Pre-build up to 6 tile slots (2×3) — home uses 4, Other uses 1
    for (let i = 0; i < 6; i++) {
      this.tiles.push(this.makeTileSlot());
    }

    for (let i = 0; i < MAX_FOOTER; i++) {
      const t = scene.add
        .text(this.cx, this.footerTop, "", {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
          backgroundColor: Theme.panelRaisedCss,
          padding: { x: 12, y: 7 },
          align: "center",
          wordWrap: { width: this.panelW - 40 },
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.optionTexts.push(t);
      this.root.add(t);
    }
  }

  isOpen(): boolean {
    return this.open;
  }

  show(
    onDone: (result: CraftBoardResult) => void,
    opts?: { portable?: boolean },
  ): void {
    this.portable = !!opts?.portable;
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.selectedId = null;
    this.root.setVisible(true);
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.clearOptions();
    this.hideTiles();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private makeTileSlot(): CraftTileView {
    const plate = this.scene.add
      .rectangle(0, 0, TILE_W, TILE_H, Theme.panelRaised, 1)
      .setStrokeStyle(2, Theme.inkMuted, 0.55)
      .setScrollFactor(0);
    const rim = this.scene.add
      .rectangle(0, 0, TILE_W + 4, TILE_H + 4, Theme.accent, 0)
      .setStrokeStyle(2, Theme.accent, 0)
      .setScrollFactor(0);
    const icon = this.scene.add
      .image(0, -10, "icon-craft-torch")
      .setDisplaySize(40, 40)
      .setScrollFactor(0);
    const cost = this.scene.add
      .text(0, 28, "", {
        fontFamily: Fonts.body,
        fontSize: "11px",
        color: Theme.inkMutedCss,
        align: "center",
        wordWrap: { width: TILE_W - 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    // Invisible hit ≥44px for phone taps
    const hit = this.scene.add
      .rectangle(0, 0, Math.max(TILE_W, 48), Math.max(TILE_H, 48), Theme.bg, 0.001)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    const root = this.scene.add.container(0, 0, [rim, plate, icon, cost, hit]);
    root.setVisible(false).setScrollFactor(0);
    this.root.add(root);
    return { root, plate, rim, icon, cost, hit };
  }

  private showHome(): void {
    this.page = "home";
    this.selectedId = null;
    if (this.portable) {
      const hidden = CRAFT_PORTABLE_IDS.some((id) => !GameState.knowsCraftRecipe(id));
      this.body.setText(
        hidden
          ? "Craft from your pack.\nYou can learn other recipes from the Smith or by finding blueprints."
          : "Craft from your pack.\nTap an item to make it.",
      );
      this.renderTileGrid(this.portableRecipes());
      this.setOptions([
        {
          label: "› Close",
          run: () => this.finish(this.lastResult),
          muted: true,
        },
      ]);
      return;
    }
    this.body.setText("Smith: I turn Cave materials into tools.\nTap an item to craft it.");
    this.renderTileGrid(craftRecipesFor(CRAFT_HOME_IDS));
    this.setOptions([
      {
        label: "› See other items",
        run: () => this.showOther(),
      },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ]);
  }

  private showOther(): void {
    this.page = "other";
    this.selectedId = null;
    this.body.setText("More items to craft.\nWall lanterns hang in the Cave. Tune-ups make your revolver better.");
    this.renderTileGrid(this.otherRecipes());
    this.setOptions([
      {
        label: "› Back",
        run: () => this.showHome(),
      },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ]);
  }

  private renderTileGrid(recipes: CraftRecipe[]): void {
    this.hideTiles();
    const cols = TILE_COLS;
    const rows = Math.max(1, Math.ceil(recipes.length / cols));
    const gridW = cols * TILE_W + (cols - 1) * TILE_GAP_X;
    const gridH = rows * TILE_H + (rows - 1) * TILE_GAP_Y;
    const originX = this.cx - gridW / 2 + TILE_W / 2;
    // Keep grid between body and footer; center when Other has one tile
    const maxGridBottom = this.footerTop - 40;
    let top = this.gridTop;
    if (top + gridH > maxGridBottom) {
      top = Math.max(this.panelY + BOARD_HEADER_H + 44, maxGridBottom - gridH);
    }

    recipes.forEach((recipe, i) => {
      const slot = this.tiles[i];
      if (!slot) return;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = originX + col * (TILE_W + TILE_GAP_X);
      const y = top + TILE_H / 2 + row * (TILE_H + TILE_GAP_Y);
      this.bindTile(slot, recipe, x, y);
    });
  }

  private bindTile(
    slot: CraftTileView,
    recipe: CraftRecipe,
    x: number,
    y: number,
  ): void {
    const blocked = this.isBlocked(recipe);
    const afford = !blocked && canAfford(GameState.data.inventory, recipe.cost);
    const muted = blocked || !afford;
    const selected = this.selectedId === recipe.id;

    slot.root.setPosition(x, y).setVisible(true);
    slot.icon.setTexture(craftIconKey(recipe.id)).setDisplaySize(40, 40);
    slot.icon.setAlpha(muted ? 0.4 : 1);
    slot.cost.setText(formatCraftCostShort(recipe.cost));
    slot.cost.setColor(muted ? "#8a7050" : Theme.inkMutedCss);
    slot.plate.setFillStyle(Theme.panelRaised, muted ? 0.55 : 1);
    slot.plate.setStrokeStyle(
      2,
      muted ? 0x5a4838 : Theme.inkMuted,
      muted ? 0.35 : 0.55,
    );
    // Soft gold rim when selected (unaffordable / owned feedback)
    slot.rim.setStrokeStyle(2, Theme.accent, selected ? 1 : 0);
    slot.rim.setFillStyle(Theme.accent, 0);

    slot.hit.removeAllListeners("pointerdown");
    slot.hit.on("pointerdown", () => this.onTileTap(recipe));
  }

  /** Pack recipes the player has learned (torch from the start). */
  private portableRecipes(): CraftRecipe[] {
    return craftRecipesFor(
      CRAFT_PORTABLE_IDS.filter((id) => GameState.knowsCraftRecipe(id)),
    );
  }

  private isBlocked(recipe: CraftRecipe): boolean {
    return (
      recipe.effect === "pocketWatch" && GameState.hasPocketWatch()
    );
  }

  private onTileTap(recipe: CraftRecipe): void {
    this.selectedId = recipe.id;

    if (this.isBlocked(recipe)) {
      this.body.setText(
        `${recipe.title}\nYou already own this.`,
      );
      this.refreshTilesOnly();
      return;
    }

    if (!canAfford(GameState.data.inventory, recipe.cost)) {
      this.body.setText(
        `${recipe.title}\nStill need: ${formatMissingMaterials(GameState.data.inventory, recipe.cost)}`,
      );
      this.refreshTilesOnly();
      return;
    }

    // Single tap crafts when affordable + not blocked
    const result = this.portable
      ? GameState.craftFromPack(recipe.id)
      : GameState.craftAtSmith(recipe.id);
    if (!result.ok) {
      this.body.setText(result.message);
      this.refreshTilesOnly();
      return;
    }

    this.lastResult = "crafted";
    this.body.setText(`Done.\n${result.toast}`);
    this.selectedId = recipe.id;
    this.refreshTilesOnly();
  }

  /** Re-bind current page recipes after a craft / select (keep footer). */
  private refreshTilesOnly(): void {
    if (this.portable) {
      this.renderTileGrid(this.portableRecipes());
      return;
    }
    if (this.page === "other") {
      this.renderTileGrid(this.otherRecipes());
      return;
    }
    this.renderTileGrid(craftRecipesFor(CRAFT_HOME_IDS));
  }

  /** Other page: only the next revolver tune-up shows (hide done / locked tiers). */
  private otherRecipes(): CraftRecipe[] {
    return craftRecipesFor(CRAFT_OTHER_IDS).filter(
      (r) => r.effect !== "revolver" || GameState.revolverRecipeAvailable(r.id),
    );
  }

  private hideTiles(): void {
    for (const slot of this.tiles) {
      slot.root.setVisible(false);
      slot.hit.removeAllListeners("pointerdown");
      slot.rim.setStrokeStyle(2, Theme.accent, 0);
    }
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    const rowH = 40;
    const firstY = this.footerTop - (options.length - 1) * rowH;
    options.forEach((opt, i) => {
      const t = this.optionTexts[i];
      if (!t) return;
      t.setY(firstY + i * rowH);
      t.setText(opt.label);
      t.setVisible(true);
      t.removeAllListeners("pointerdown");
      t.on("pointerdown", () => opt.run());

      if (opt.muted || opt.label.includes("Walk away")) {
        t.setStyle({
          backgroundColor: Theme.bgCss,
          color: Theme.inkMutedCss,
          strokeThickness: 0,
        });
      } else if (opt.emphasize) {
        t.setStyle({
          backgroundColor: Theme.accentCss,
          color: Theme.bgCss,
          strokeThickness: 0,
        });
      } else {
        t.setStyle({
          backgroundColor: Theme.panelRaisedCss,
          color: Theme.ink,
          strokeThickness: 0,
        });
      }
    });
  }

  private clearOptions(): void {
    for (const t of this.optionTexts) {
      t.setVisible(false);
      t.removeAllListeners("pointerdown");
    }
  }

  private finish(result: CraftBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
