/**
 * Georama-lite build UI: pick a building, pick an empty plot, spend materials.
 * Large touch targets for thumbs.
 */

import Phaser from "phaser";
import {
  BUILDING_LIST,
  BUILDINGS,
  effectiveRecipe,
  type BuildingId,
} from "../data/buildings";
import { MATERIALS, canAfford, type MaterialId } from "../data/materials";
import { GameState } from "../GameState";

export class BuildScene extends Phaser.Scene {
  private selected: BuildingId | null = null;
  private status!: Phaser.GameObjects.Text;
  private plotButtons: Phaser.GameObjects.Container[] = [];

  constructor() {
    super("Build");
  }

  create(): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor("#241910");

    this.add
      .rectangle(0, 0, width, height, 0x1a1410, 0.92)
      .setOrigin(0)
      .setScrollFactor(0);

    this.add
      .text(width / 2, 28, "Town Rebuild · Georama", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "22px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 52, "1) Choose a building  2) Tap an empty plot", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#a89070",
      })
      .setOrigin(0.5);

    this.add
      .text(16, 74, this.invLine(), {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#e8d5b5",
        wordWrap: { width: width - 32 },
      });

    this.status = this.add
      .text(width / 2, height - 78, "Select a building below", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#c4a574",
        align: "center",
        wordWrap: { width: width - 40 },
        backgroundColor: "#00000088",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5);

    this.drawCatalog();
    this.drawPlots();

    const back = this.add
      .text(width / 2, height - 22, "← BACK TO TOWN", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "16px",
        color: "#fff8e7",
        backgroundColor: "#5a3a22",
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    back.on("pointerdown", () => this.scene.start("Town"));
  }

  private invLine(): string {
    const inv = GameState.data.inventory;
    const bits = (Object.keys(MATERIALS) as MaterialId[])
      .map((k) => `${MATERIALS[k].name} ${inv[k]}`)
      .join(" · ");
    return `Materials: ${bits}`;
  }

  private drawCatalog(): void {
    const startY = 100;
    const owned = new Set(GameState.ownedBuildings());
    const hasTrade = GameState.hasBenefit("tradeDiscount");

    BUILDING_LIST.forEach((b, i) => {
      const y = startY + i * 46;
      const recipe = effectiveRecipe(b, hasTrade);
      const recipeText = (Object.keys(recipe) as MaterialId[])
        .map((k) => `${recipe[k]} ${MATERIALS[k].name}`)
        .join(", ");
      const already = owned.has(b.id);
      const afford = canAfford(GameState.data.inventory, recipe);
      const bgColor = already ? 0x333333 : this.selected === b.id ? 0x6b4a28 : 0x3a2a1a;

      const bg = this.add
        .rectangle(16, y, this.scale.width - 32, 42, bgColor, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(2, already ? 0x555555 : b.color)
        .setInteractive({ useHandCursor: !already });

      const title = already ? `${b.name} (built)` : b.name;
      this.add
        .text(28, y + 4, title, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: already ? "#888" : "#f0d9b5",
        });
      this.add
        .text(28, y + 22, `${recipeText} · ${b.benefitText}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: afford && !already ? "#a8c090" : "#8a7060",
          wordWrap: { width: this.scale.width - 56 },
        });

      if (!already) {
        bg.on("pointerdown", () => {
          this.selected = b.id;
          this.status.setText(
            `${b.name}: ${b.description}\nTap a vacant plot button below.`,
          );
          this.refreshPlotButtons();
          this.highlightCatalog();
        });
      }
      bg.setData("buildingId", b.id);
      bg.setData("catalog", true);
    });
  }

  private highlightCatalog(): void {
    // Light pass: recolor catalog rows based on selection
    this.children.each((child) => {
      if (
        child instanceof Phaser.GameObjects.Rectangle &&
        child.getData("catalog")
      ) {
        const id = child.getData("buildingId") as BuildingId;
        const owned = GameState.ownedBuildings().includes(id);
        if (owned) child.setFillStyle(0x333333, 0.95);
        else if (id === this.selected) child.setFillStyle(0x6b4a28, 0.95);
        else child.setFillStyle(0x3a2a1a, 0.95);
      }
      return true;
    });
  }

  private drawPlots(): void {
    const y = 100 + BUILDING_LIST.length * 46 + 10;
    this.add
      .text(16, y, "Vacant plots:", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "14px",
        color: "#c4a574",
      });

    this.plotButtons = [];
    const empty = GameState.data.plots.filter((p) => p.buildingId === null);
    empty.forEach((plot, i) => {
      const x = 16 + (i % 3) * 110;
      const py = y + 28 + Math.floor(i / 3) * 48;
      const bg = this.add
        .rectangle(x, py, 100, 40, 0x4a3a28, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(2, 0xc4a574)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(x + 50, py + 20, `Vacant ${plot.id + 1}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#f0d9b5",
        })
        .setOrigin(0.5);
      const box = this.add.container(0, 0, [bg, label]);
      bg.on("pointerdown", () => this.tryPlace(plot.id));
      this.plotButtons.push(box);
    });

    if (empty.length === 0) {
      this.add
        .text(16, y + 28, "All plots filled — town looks alive!", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#a8c090",
        });
    }

    // Show occupied plots as reference
    const filled = GameState.data.plots.filter((p) => p.buildingId);
    if (filled.length) {
      const fy = y + 28 + Math.ceil(Math.max(empty.length, 1) / 3) * 48 + 8;
      this.add
        .text(
          16,
          fy,
          "Built: " +
            filled
              .map((p) => BUILDINGS[p.buildingId!].name)
              .join(", "),
          {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "12px",
            color: "#8a7060",
            wordWrap: { width: this.scale.width - 32 },
          },
        );
    }
  }

  private refreshPlotButtons(): void {
    // Visual nudge that placement is armed
    for (const box of this.plotButtons) {
      const bg = box.list[0] as Phaser.GameObjects.Rectangle;
      bg.setFillStyle(this.selected ? 0x5a6b38 : 0x4a3a28, 1);
    }
  }

  private tryPlace(plotId: number): void {
    if (!this.selected) {
      this.status.setText("Pick a building from the list first.");
      return;
    }
    const err = GameState.placeBuilding(plotId, this.selected);
    if (err) {
      this.status.setText(err);
      return;
    }
    const name = BUILDINGS[this.selected].name;
    this.status.setText(`Placed ${name}! Benefits are active.`);
    this.selected = null;
    // Rebuild UI to reflect new ownership / materials
    this.time.delayedCall(350, () => this.scene.restart());
  }
}
