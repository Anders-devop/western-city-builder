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
  private slotKey: string | null = null;
  private onDone: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "STASH");
    this.body = this.panel.body;
    this.grid = new IconTileGrid(scene, this.panel, MAT_ORDER.length);
  }

  isOpen(): boolean {
    return this.open;
  }

  show(slotKey: string, onDone: () => void): void {
    this.slotKey = slotKey;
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

  private slot() {
    return this.slotKey ? GameState.stashSlot(this.slotKey) : null;
  }

  private name(): string {
    return this.slot()?.name ?? "Stash";
  }

  private summary(): string {
    const s = this.slot();
    return s ? `${s.name} ${s.stored}/${s.capacity}` : "";
  }

  /** "Wood 12 · Ore 3", or "Empty". */
  private contents(): string {
    const slot = this.slot();
    if (!slot) return "";
    const parts = MAT_ORDER.filter((id) => (slot.storage[id] ?? 0) > 0).map(
      (id) => `${MATERIALS[id].name} ${slot.storage[id]}`,
    );
    return parts.length ? parts.join(" · ") : "Empty";
  }

  /** Ask for a new name (phone browsers show their own keyboard). */
  private rename(): void {
    const s = this.slot();
    if (!s) return;
    const answer = window.prompt("Name this stash", s.name);
    if (answer === null) return;
    GameState.renameStashSlot(s.key, answer);
    this.showHome(`Now called ${this.name()}.`);
  }

  private showHome(msg?: string): void {
    this.grid.hide();
    this.body.setText(
      `${msg ? `${msg}\n\n` : ""}${this.summary()}\nInside: ${this.contents()}\nSettlers build from every stash.`,
    );
    this.panel.setTiles([
      { label: "› Store materials", tone: "emphasize", run: () => this.showList("store") },
      { label: "› Take out", tone: "normal", run: () => this.showList("take") },
      { label: "› Rename", tone: "normal", run: () => this.rename() },
      { label: "› Done", tone: "exit", run: () => this.finish() },
    ]);
  }

  private showList(mode: "store" | "take"): void {
    const slot = this.slot();
    if (!slot) return;
    const inv = mode === "store" ? GameState.data.inventory : slot.storage;
    this.body.setText(
      mode === "store"
        ? `Tap a material to store all of it.\n${this.summary()}`
        : `Tap a material to take it all out.\nInside: ${this.contents()}\nPack ${GameState.totalItems()}/${GameState.inventoryCap()}`,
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
              ? GameState.storeMaterial(id, amount, slot.key)
              : GameState.takeMaterial(id, amount, slot.key);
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
