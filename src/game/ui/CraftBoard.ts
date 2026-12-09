/**
 * Smith Craft Board — Canyon mats → tools as a tap-to-craft image tile grid.
 * Same D1 Board chrome as Mae / Barkeeper / Trader / Wanted.
 * Opens from Smith Board › Craft (Day porch or Eve anvil), or from the
 * backpack header › Craft (simple crafts only, no Smith needed).
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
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
  Fonts,
  Theme,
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

const TILE_W = 88;
const TILE_H = 84;
const TILE_GAP_X = 12;
const TILE_GAP_Y = 10;
const TILE_COLS = 2;

export class CraftBoard {
  private readonly scene: Phaser.Scene;
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private tiles: CraftTileView[] = [];
  private open = false;
  private onDone: ((result: CraftBoardResult) => void) | null = null;
  private lastResult: CraftBoardResult = "close";
  private page: "home" | "other" = "home";
  private selectedId: string | null = null;
  /** Opened from the pack — no smith, simple crafts on one page. */
  private portable = false;
  /** How many of the selected item to make (stackable items only). */
  private qty = 1;


  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.panel = new JrpgPanel(scene, "CRAFT");
    this.body = this.panel.body;
    // Pre-build up to 6 tile slots (2×3) — home uses 4, Other uses 1
    for (let i = 0; i < 6; i++) {
      this.tiles.push(this.makeTileSlot());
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
    this.qty = 1;
    this.panel.show();
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.clearOptions();
    this.hideTiles();
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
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
      .image(0, -12, "icon-craft-torch")
      .setDisplaySize(40, 40)
      .setScrollFactor(0);
    const cost = this.scene.add
      .text(0, 22, "", {
        fontFamily: Fonts.body,
        fontSize: "10px",
        lineSpacing: -2,
        color: Theme.inkMutedCss,
        align: "center",
        wordWrap: { width: TILE_W - 6 },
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
    this.panel.root.add(root);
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
      this.setOptions([
        {
          label: "› Close",
          run: () => this.finish(this.lastResult),
          muted: true,
        },
      ]);
      this.renderTileGrid(this.portableRecipes());
      return;
    }
    this.body.setText("I turn Cave materials into tools.\nTap an item to craft it.");
    this.setOptions([
      {
        label: "› See other items",
        run: () => this.showOther(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
    this.renderTileGrid(this.homeRecipes());
  }

  private showOther(): void {
    this.page = "other";
    this.selectedId = null;
    this.body.setText("More items to craft.\nWall lanterns hang in the Cave. Tune-ups make your revolver better.");
    this.setOptions([
      {
        label: "› Back",
        run: () => this.showHome(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
    this.renderTileGrid(this.otherRecipes());
  }

  private renderTileGrid(recipes: CraftRecipe[]): void {
    this.hideTiles();
    const cols = TILE_COLS;
    const rows = Math.max(1, Math.ceil(recipes.length / cols));
    const gridW = cols * TILE_W + (cols - 1) * TILE_GAP_X;
    const gridH = rows * TILE_H + (rows - 1) * TILE_GAP_Y;
    // Reserve room for the grid between the text and the buttons, then place it there
    this.panel.setSlotHeight(gridH + 8);
    this.panel.relayout();
    const slot = this.panel.slotRect();
    const originX = slot.x + slot.w / 2 - gridW / 2 + TILE_W / 2;
    const top = slot.y + (slot.h - gridH) / 2;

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
      (recipe.effect === "pocketWatch" && GameState.hasPocketWatch()) ||
      (recipe.effect === "axe" && GameState.hasAxe()) ||
      (recipe.effect === "pickaxe" && GameState.hasPickaxe())
    );
  }

  /** Items you can hold several of; everything else is one at a time. */
  private maxQty(recipe: CraftRecipe): number {
    if (recipe.effect !== "wallLantern") return 1;
    let n = 0;
    const inv = { ...GameState.data.inventory };
    for (; n < 9; n++) {
      if (!canAfford(inv, recipe.cost)) break;
      for (const k of Object.keys(recipe.cost) as (keyof typeof inv)[]) {
        inv[k] = (inv[k] ?? 0) - (recipe.cost[k] ?? 0);
      }
    }
    return Math.max(1, n);
  }

  private selectedRecipe(): CraftRecipe | null {
    return this.selectedId
      ? (craftRecipesFor([this.selectedId as CraftRecipe["id"]])[0] ?? null)
      : null;
  }

  /** Picking an item only selects it. Nothing is made until Craft is pressed. */
  private onTileTap(recipe: CraftRecipe): void {
    this.selectedId = recipe.id;
    this.qty = 1;
    this.showSelection();
  }

  private showSelection(note?: string): void {
    const recipe = this.selectedRecipe();
    if (!recipe) return;
    const max = this.maxQty(recipe);
    this.qty = Math.min(Math.max(1, this.qty), max);
    const stackable = recipe.effect === "wallLantern";
    const blocked = this.isBlocked(recipe);
    const total = this.totalCost(recipe, this.qty);
    const afford = !blocked && canAfford(GameState.data.inventory, total);

    const lock =
      recipe.effect === "revolver" ? GameState.revolverLockReason(recipe.id) : null;
    const lines = note ? [note, recipe.title] : [recipe.title, recipe.blurb];
    if (lock) {
      lines.push(lock);
    } else if (blocked) {
      lines.push("You already own this.");
    } else if (stackable) {
      lines.push(`Amount: ${this.qty}   Needs: ${formatCraftCostShort(total)}`);
    } else {
      lines.push(`Needs: ${formatCraftCostShort(total)}`);
    }
    if (!blocked && !afford) {
      lines.push(
        `Still need: ${formatMissingMaterials(GameState.data.inventory, total)}`,
      );
    }
    this.body.setText(lines.join("\n"));

    const opts: MenuOption[] = [];
    if (stackable && !blocked) {
      opts.push({
        label: "› Less",
        muted: this.qty <= 1,
        run: () => {
          this.qty = Math.max(1, this.qty - 1);
          this.showSelection();
        },
      });
      opts.push({
        label: "› More",
        muted: this.qty >= max,
        run: () => {
          this.qty = Math.min(max, this.qty + 1);
          this.showSelection();
        },
      });
    }
    opts.push({
      label: stackable ? `› Craft ×${this.qty}` : "› Craft",
      emphasize: afford && !lock,
      muted: !afford || !!lock,
      run: () => this.craftSelected(),
    });
    opts.push({
      label: "› Back",
      run: () => {
        this.selectedId = null;
        this.qty = 1;
        if (this.portable || this.page === "home") this.showHome();
        else this.showOther();
      },
    });
    this.setOptions(opts);
    this.refreshTilesOnly();
  }

  private totalCost(recipe: CraftRecipe, qty: number): CraftRecipe["cost"] {
    const out: CraftRecipe["cost"] = {};
    for (const k of Object.keys(recipe.cost) as (keyof CraftRecipe["cost"])[]) {
      out[k] = (recipe.cost[k] ?? 0) * qty;
    }
    return out;
  }

  private craftSelected(): void {
    const recipe = this.selectedRecipe();
    if (!recipe) return;
    let made = 0;
    let lastToast = "";
    let fail = "";
    for (let i = 0; i < this.qty; i++) {
      const result = this.portable
        ? GameState.craftFromPack(recipe.id)
        : GameState.craftAtSmith(recipe.id);
      if (!result.ok) {
        fail = result.message;
        break;
      }
      made += 1;
      lastToast = result.toast;
    }
    if (made > 0) this.lastResult = "crafted";
    this.qty = 1;
    if (made === 0) {
      this.body.setText(fail || "Couldn't craft that.");
      this.refreshTilesOnly();
      return;
    }
    // Stay on the item so a second batch is one more press away.
    this.showSelection(
      `Done.${made > 1 ? ` Made ${made}.` : ""} ${lastToast}${fail ? ` ${fail}` : ""}`,
    );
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
    this.renderTileGrid(this.homeRecipes());
  }

  /** Home page: the usual crafts, plus the next revolver upgrade once its plan is held. */
  private homeRecipes(): CraftRecipe[] {
    const next = GameState.nextRevolverTuneId();
    const show = next && GameState.revolverRecipeAvailable(next) ? next : null;
    return craftRecipesFor(show ? [...CRAFT_HOME_IDS, show] : CRAFT_HOME_IDS);
  }

  /** Other page: wall lantern, axe and pickaxe. Revolver upgrades live on Home. */
  private otherRecipes(): CraftRecipe[] {
    return craftRecipesFor(CRAFT_OTHER_IDS).filter((r) => r.effect !== "revolver");
  }

  private hideTiles(): void {
    for (const slot of this.tiles) {
      slot.root.setVisible(false);
      slot.hit.removeAllListeners("pointerdown");
      slot.rim.setStrokeStyle(2, Theme.accent, 0);
    }
    if (this.panel.slotRect().h > 0) {
      this.panel.setSlotHeight(0);
      this.panel.relayout();
    }
  }

  private setOptions(options: MenuOption[]): void {
    this.panel.setTiles(
      options.map((opt) => ({
        label: opt.label,
        tone: opt.muted
          ? "muted"
          : opt.emphasize
            ? "emphasize"
            : opt.label.includes("Goodbye")
              ? "exit"
              : "normal",
        run: opt.run,
      })),
    );
  }

  private clearOptions(): void {
    this.panel.clearTiles();
  }

  private finish(result: CraftBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
