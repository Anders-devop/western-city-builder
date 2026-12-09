/**
 * Stash / Barn storage menu. Tap the stash to open it; store materials from
 * your pack or take them back. Settlers build from the stash too, so whatever
 * sits here counts toward building costs.
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import { IconTileGrid } from "./IconTileGrid";
import {
  MATERIALS,
  MATERIAL_ICON,
  type MaterialId,
} from "../data/materials";
import { GameState } from "../GameState";

const MAT_ORDER: MaterialId[] = ["wood", "scrap", "hide", "ore", "herbs", "relics"];

export class StashBoard {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private grid: IconTileGrid;
  private open = false;
  private onDone: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "STASH");
    this.body = this.panel.body;
    this.grid = new IconTileGrid(scene, this.panel, MAT_ORDER.length);
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: () => void): void {
    this.onDone = onDone;
    this.open = true;
    this.panel.show();
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.panel.clearTiles();
    this.grid.hide();
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
  }

  private name(): string {
    return GameState.isBarn() ? "Barn" : "Stash";
  }

  private summary(): string {
    return `${this.name()} ${GameState.stashStored()}/${GameState.stashCapacity()}`;
  }

  private showHome(msg?: string): void {
    this.grid.hide();
    this.body.setText(
      `${msg ? `${msg}\n\n` : ""}${this.summary()}\nSettlers build from what is stored here.`,
    );
    this.panel.setTiles([
      { label: "› Store materials", tone: "emphasize", run: () => this.showList("store") },
      { label: "› Take materials", tone: "normal", run: () => this.showList("take") },
      { label: "› Done", tone: "exit", run: () => this.finish() },
    ]);
  }

  private showList(mode: "store" | "take"): void {
    const inv = mode === "store" ? GameState.data.inventory : GameState.data.storage;
    this.body.setText(
      mode === "store"
        ? `Tap a material to store all of it.\n${this.summary()}`
        : `Tap a material to take it back.\nPack ${GameState.totalItems()}/${GameState.inventoryCap()}`,
    );
    this.panel.setTiles([
      { label: "› Back", tone: "normal", run: () => this.showHome() },
      { label: "› Done", tone: "exit", run: () => this.finish() },
    ]);
    this.grid.render(
      MAT_ORDER.map((id) => ({
        iconKey: MATERIAL_ICON[id],
        caption: `${MATERIALS[id].name} ${inv[id] ?? 0}`,
        muted: (inv[id] ?? 0) <= 0,
        onTap: () => {
          const amount = inv[id] ?? 0;
          const err =
            mode === "store"
              ? GameState.storeMaterial(id, amount)
              : GameState.takeMaterial(id, amount);
          this.showList(mode);
          if (err) this.body.setText(`${err}\n${this.summary()}`);
        },
      })),
    );
  }

  private finish(): void {
    const cb = this.onDone;
    this.hide();
    cb?.();
  }
}
