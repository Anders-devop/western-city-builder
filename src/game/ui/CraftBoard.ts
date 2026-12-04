/**
 * Smith Craft Board (WES-99) — convert Cave mats into short run buffs.
 * Same D1 Board chrome as Mae / Barkeeper / Trader / Wanted.
 * Opens on floating A when the settled smith is present (Day porch or Eve anvil).
 */

import Phaser from "phaser";
import { canAfford, formatMissingMaterials } from "../data/materials";
import {
  CRAFT_HOME_IDS,
  CRAFT_OTHER_IDS,
  craftRecipesFor,
  formatCraftCost,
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

/** Home: 4 crafts + Other + Walk · Other page: kits + Back + Walk */
const MAX_CHOICES = 6;

export class CraftBoard {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: CraftBoardResult) => void) | null = null;
  private lastResult: CraftBoardResult = "close";

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    this.panelH = Math.min(400, height - 180);
    this.cx = width / 2;
    this.cy = Math.min(height * 0.38, height - this.panelH / 2 - 100);
    this.optionsTop = this.cy + this.panelH / 2 - 48;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow */
    });

    const panelX = this.cx - this.panelW / 2;
    const panelY = this.cy - this.panelH / 2;
    const chrome = drawBoardChrome(scene, {
      x: panelX,
      y: panelY,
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
      .text(panelX + 14, panelY + 7, "CRAFT", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.body = scene.add
      .text(panelX + 14, panelY + BOARD_HEADER_H + 10, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        lineSpacing: 5,
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, chrome, panelHit, title, this.body]);

    for (let i = 0; i < MAX_CHOICES; i++) {
      const t = scene.add
        .text(this.cx, this.optionsTop, "", {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
          backgroundColor: Theme.panelRaisedCss,
          padding: { x: 12, y: 8 },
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

  show(onDone: (result: CraftBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.root.setVisible(true);
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.clearOptions();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private recipeStatusLine(r: CraftRecipe): string {
    const costTxt = formatCraftCost(r.cost);
    const kits =
      r.effect === "wallLantern"
        ? ` · kits ${GameState.wallLanternKitCount()}`
        : "";
    const owned =
      r.effect === "pocketWatch" && GameState.hasPocketWatch()
        ? " · owned"
        : GameState.craftEffectArmed(r.effect) && r.effect !== "wallLantern"
          ? " · armed"
          : kits;
    const afford = canAfford(GameState.data.inventory, r.cost)
      ? "ready"
      : "short";
    return `· ${r.title} — ${costTxt} (${afford}${owned})`;
  }

  private showHome(): void {
    const home = craftRecipesFor(CRAFT_HOME_IDS);
    const lines = home.map((r) => this.recipeStatusLine(r)).join("\n");

    this.body.setText(
      `Smith: Canyon mats make tools.\nForest wood alone won't cut it.\n\n${lines}`,
    );

    const opts: MenuOption[] = home.map((recipe) => ({
      label: `› ${recipe.title}`,
      run: () => this.showRecipe(recipe, "home"),
    }));
    opts.push({
      label: "› Other crafts",
      run: () => this.showOther(),
    });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showOther(): void {
    const other = craftRecipesFor(CRAFT_OTHER_IDS);
    const lines = other.map((r) => this.recipeStatusLine(r)).join("\n");
    this.body.setText(
      `More forge work.\nWall lanterns hang in the Cave.\n\n${lines}`,
    );
    const opts: MenuOption[] = other.map((recipe) => ({
      label: `› ${recipe.title}`,
      run: () => this.showRecipe(recipe, "other"),
    }));
    opts.push({
      label: "› Back",
      run: () => this.showHome(),
    });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showRecipe(
    recipe: CraftRecipe,
    back: "home" | "other" = "home",
  ): void {
    const goBack = () => (back === "other" ? this.showOther() : this.showHome());
    const costTxt = formatCraftCost(recipe.cost);
    const afford = canAfford(GameState.data.inventory, recipe.cost);
    const ownedWatch =
      recipe.effect === "pocketWatch" && GameState.hasPocketWatch();
    const armed =
      recipe.effect !== "wallLantern" && GameState.craftEffectArmed(recipe.effect);
    const kitLine =
      recipe.effect === "wallLantern"
        ? `\nKits in pack: ${GameState.wallLanternKitCount()}`
        : "";

    this.body.setText(
      `${recipe.title}\n\n${recipe.blurb}\n\nPay: ${costTxt}\n${recipe.effectLine}${kitLine}${
        ownedWatch
          ? "\nYou already carry a watch."
          : armed
            ? "\nAlready armed — crafting again refreshes it."
            : ""
      }\n\n${
        ownedWatch
          ? "Nothing more to forge here."
          : afford
            ? "You've got the mats."
            : "Short on canyon mats for this one."
      }`,
    );

    const opts: MenuOption[] = [];
    if (ownedWatch) {
      opts.push({
        label: "› Already own",
        muted: true,
        run: () => goBack(),
      });
    } else if (afford) {
      opts.push({
        label: `› Craft · ${costTxt}`,
        emphasize: true,
        run: () => {
          const result = GameState.craftAtSmith(recipe.id);
          if (!result.ok) {
            this.body.setText(result.message);
            this.setOptions([
              {
                label: "› Back",
                run: () => goBack(),
              },
            ]);
            return;
          }
          this.lastResult = "crafted";
          this.body.setText(`Done.\n\n${result.toast}`);
          this.setOptions([
            {
              label: "› Craft more",
              run: () => goBack(),
            },
            {
              label: "› Walk away",
              run: () => this.finish("crafted"),
              muted: true,
            },
          ]);
        },
      });
    } else {
      opts.push({
        label: "› Can't afford",
        muted: true,
        run: () => {
          this.body.setText(
            `Short.\n\n${formatMissingMaterials(GameState.data.inventory, recipe.cost)}`,
          );
          this.setOptions([
            {
              label: "› Back",
              run: () => goBack(),
            },
            {
              label: "› Walk away",
              run: () => this.finish(this.lastResult),
              muted: true,
            },
          ]);
        },
      });
    }
    opts.push({
      label: "› Back",
      run: () => goBack(),
    });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    const rowH = 42;
    const firstY = this.optionsTop - (options.length - 1) * rowH;
    options.forEach((opt, i) => {
      const t = this.optionTexts[i];
      if (!t) return;
      t.setY(firstY + i * rowH);
      t.setText(opt.label);
      t.setVisible(true);
      t.removeAllListeners("pointerdown");
      t.on("pointerdown", () => opt.run());

      if (
        opt.muted ||
        opt.label.includes("Walk away") ||
        opt.label.includes("Can't afford")
      ) {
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
