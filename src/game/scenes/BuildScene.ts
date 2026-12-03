/**
 * Georama free placement: pick a catalog piece → ghost on the town grid → confirm.
 * Touch-first: tap catalog, tap grid to move ghost, PLACE / A to confirm.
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
  type PlaceableId,
} from "../data/buildings";
import { MATERIALS, canAfford, type MaterialId } from "../data/materials";
import {
  MAP_H,
  MAP_W,
  footprintTiles,
  isBorder,
  isReservedPortal,
} from "../data/townGrid";
import { GameState } from "../GameState";

/** Compact tile size so the full town fits in the build UI */
const GRID = 24;
const GRID_OX = 48;
const GRID_OY = 88;

export class BuildScene extends Phaser.Scene {
  private selected: PlaceableId | null = null;
  private ghostGx = 3;
  private ghostGy = 3;
  private status!: Phaser.GameObjects.Text;
  private ghostGfx!: Phaser.GameObjects.Graphics;
  private placeBtn!: Phaser.GameObjects.Text;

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
      .text(width / 2, 18, "Town Rebuild · Free placement", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "18px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 38, "1) Pick a piece  2) Tap grid  3) PLACE / A", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#a89070",
      })
      .setOrigin(0.5);

    this.add.text(12, 52, this.invLine(), {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "11px",
      color: "#e8d5b5",
      wordWrap: { width: width - 24 },
    });

    this.drawTownGrid();
    this.ghostGfx = this.add.graphics().setDepth(20);
    this.drawExistingPieces();

    const gridBottom = GRID_OY + MAP_H * GRID;
    this.status = this.add
      .text(width / 2, gridBottom + 6, "Select a building or road below", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#c4a574",
        align: "center",
        wordWrap: { width: width - 32 },
        backgroundColor: "#00000088",
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 0);

    this.placeBtn = this.add
      .text(width / 2, gridBottom + 48, "PLACE", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "16px",
        color: "#fff8e7",
        backgroundColor: "#3a5a28",
        padding: { x: 24, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .setAlpha(0.4);
    this.placeBtn.on("pointerdown", () => this.tryConfirm());

    this.drawCatalog(gridBottom + 72);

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

    // Tap on grid moves the ghost when something is selected
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (!this.selected) return;
      const gx = Math.floor((p.x - GRID_OX) / GRID);
      const gy = Math.floor((p.y - GRID_OY) / GRID);
      if (gx < 0 || gy < 0 || gx >= MAP_W || gy >= MAP_H) return;
      if (p.y > gridBottom) return;
      this.ghostGx = gx;
      this.ghostGy = gy;
      this.refreshGhost();
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE).on("down", () =>
        this.tryConfirm(),
      );
      kb.addKey(Phaser.Input.Keyboard.KeyCodes.A).on("down", () =>
        this.tryConfirm(),
      );
    }

    this.refreshGhost();
  }

  private invLine(): string {
    const inv = GameState.data.inventory;
    const bits = (Object.keys(MATERIALS) as MaterialId[])
      .map((k) => `${MATERIALS[k].name} ${inv[k]}`)
      .join(" · ");
    return `Materials: ${bits}`;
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

  private drawExistingPieces(): void {
    for (const road of GameState.data.roads) {
      const def = ROADS[road.roadId];
      const px = GRID_OX + road.gx * GRID + GRID / 2;
      const py = GRID_OY + road.gy * GRID + GRID / 2;
      this.add.rectangle(px, py, GRID - 3, GRID - 3, def.color, 0.95);
      this.add
        .text(px, py, def.variant === "corner" ? "⌜" : "═", {
          fontSize: "11px",
          color: "#d4c4a0",
        })
        .setOrigin(0.5);
    }

    for (const p of GameState.data.placements) {
      const def = BUILDINGS[p.buildingId];
      const { w, h } = def.footprint;
      const cx = GRID_OX + (p.gx + w / 2) * GRID;
      const cy = GRID_OY + (p.gy + h / 2) * GRID;
      this.add
        .rectangle(cx, cy, w * GRID - 3, h * GRID - 3, def.color, 1)
        .setStrokeStyle(2, 0xf0d9b5);
      this.add
        .text(cx, cy, def.name.split(" ")[0]!, {
          fontSize: "8px",
          color: "#fff8e7",
          fontFamily: "Trebuchet MS, sans-serif",
          align: "center",
        })
        .setOrigin(0.5);
    }
  }

  private drawCatalog(startY: number): void {
    const { width } = this.scale;
    const owned = new Set(GameState.ownedBuildings());
    const hasTrade = GameState.hasBenefit("tradeDiscount");
    const colW = (width - 28) / 2;
    const rowH = 38;

    PLACEABLE_LIST.forEach((b, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 12 + col * (colW + 4);
      const y = startY + row * rowH;
      const recipe = effectiveRecipe(b, hasTrade);
      const recipeText = (Object.keys(recipe) as MaterialId[])
        .map((k) => `${recipe[k]}${MATERIALS[k].name[0]}`)
        .join(" ");
      const already = b.unique && owned.has(b.id as never);
      const afford = canAfford(GameState.data.inventory, recipe);
      const bgColor =
        already ? 0x333333 : this.selected === b.id ? 0x6b4a28 : 0x3a2a1a;

      const bg = this.add
        .rectangle(x, y, colW, rowH - 4, bgColor, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(2, already ? 0x555555 : b.color)
        .setInteractive({ useHandCursor: !already });

      const fp = `${b.footprint.w}×${b.footprint.h}`;
      const title = already ? `${b.name} ✓` : `${b.name} ${fp}`;

      this.add.text(x + 6, y + 3, title, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: already ? "#888" : "#f0d9b5",
      });
      // Short benefit line so two-column cards don't clip on a phone
      const tip =
        b.kind === "road"
          ? b.benefitText
          : b.benefitText.length > 28
            ? `${b.benefitText.slice(0, 26)}…`
            : b.benefitText;
      this.add.text(x + 6, y + 18, `${recipeText} · ${tip}`, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "9px",
        color: afford && !already ? "#a8c090" : "#8a7060",
        wordWrap: { width: colW - 14 },
      });

      if (!already) {
        bg.on("pointerdown", () => {
          this.selected = b.id;
          this.status.setText(
            `${b.name}: ${b.description}\nTap the grid, then PLACE or A.`,
          );
          this.placeBtn.setAlpha(1);
          this.highlightCatalog();
          this.refreshGhost();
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

  private refreshGhost(): void {
    this.ghostGfx.clear();
    if (!this.selected) return;

    const def = getPlaceable(this.selected);
    const { w, h } = def.footprint;
    const err = GameState.canPlace(this.selected, this.ghostGx, this.ghostGy);
    const ok = !err;
    const fill = ok ? 0x5a8f4a : 0xb85c38;

    for (const t of footprintTiles(this.ghostGx, this.ghostGy, w, h)) {
      const px = GRID_OX + t.gx * GRID;
      const py = GRID_OY + t.gy * GRID;
      this.ghostGfx.fillStyle(fill, 0.45);
      this.ghostGfx.fillRect(px + 1, py + 1, GRID - 2, GRID - 2);
      this.ghostGfx.lineStyle(2, ok ? 0xa8c090 : 0xe8a090, 0.95);
      this.ghostGfx.strokeRect(px + 1, py + 1, GRID - 2, GRID - 2);
    }

    this.status.setText(
      err
        ? `${def.name}: ${err}`
        : `${def.name} at (${this.ghostGx},${this.ghostGy}) · PLACE / A`,
    );
  }

  private tryConfirm(): void {
    if (!this.selected) {
      this.status.setText("Pick a building or road from the list first.");
      return;
    }
    const err = GameState.placeAt(this.selected, this.ghostGx, this.ghostGy);
    if (err) {
      this.status.setText(err);
      this.refreshGhost();
      return;
    }
    const name = getPlaceable(this.selected).name;
    this.status.setText(`Placed ${name}!`);
    this.selected = null;
    this.placeBtn.setAlpha(0.4);
    this.time.delayedCall(280, () => this.scene.restart());
  }
}
