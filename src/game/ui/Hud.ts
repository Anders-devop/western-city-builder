/**
 * Thumb-friendly top HUD: HP + backpack button (tap for inventory) + short toasts.
 *
 * Interaction prompts are NOT here — when in range of an A-target, scenes show
 * a floating world-space A via InteractPrompt (no "A · rest" text boxes).
 *
 * Why a backpack button? The old always-on "Pack 29/60: Wood…" line cluttered
 * the screen. Capacity and counts now live in a panel you open on purpose.
 *
 * D1 Saloon Board: pack sheet uses shared Board chrome; rows keep WES-42
 * material silhouette icons. Interactive pieces stay plain GameObjects with
 * scrollFactor(0) — not Containers (Phaser hit-testing drifts with camera).
 */

import { DISCOVERY_SCRAPS } from "../data/discoveryScraps";
import { BLUEPRINT_SCRAPS } from "../data/blueprintScraps";
import Phaser from "phaser";
import { mountDebugPanel } from "../debug/DebugPanel";
import { GameAudio } from "../audio/GameAudio";
import { GameState } from "../GameState";
import {
  CONSUMABLE_IDS,
  CONSUMABLES,
  consumableIconKey,
  type ConsumableId,
} from "../data/barkeeperTrade";
import {
  MATERIALS,
  materialIconKey,
  type MaterialId,
} from "../data/materials";
import { CraftBoard } from "./CraftBoard";
import { PocketWatchHud } from "./PocketWatchHud";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

/** Screen band reserved for HUD taps so drag-to-move does not steal them. */
export const HUD_SAFE_TOP = 88;

export class Hud {
  private scene: Phaser.Scene;
  private hpText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private barFill!: Phaser.GameObjects.Rectangle;
  private packBadge!: Phaser.GameObjects.Text;
  private panelChrome!: Phaser.GameObjects.Graphics;
  private panelHit!: Phaser.GameObjects.Rectangle;
  private panelTitle!: Phaser.GameObjects.Text;
  private panelCap!: Phaser.GameObjects.Text;
  private panelClose!: Phaser.GameObjects.Text;
  private panelRows: Array<
    Phaser.GameObjects.Image | Phaser.GameObjects.Text
  > = [];
  private panelX = 0;
  private panelY = 0;
  private panelW = 220;
  private panelOpen = false;
  /** Last inventory signature used to build panel rows — skip rebuild if unchanged. */
  private panelInvSig = "";
  private readonly depth = 900;
  /** Clears toast/hint text after a short beat so nothing stays on-screen. */
  private hintClearAt = 0;
  /** Corner watch face once crafted (WES-99) — no period text chip. */
  private pocketWatch!: PocketWatchHud;
  /** Pack-opened craft menu (no smith) — torches etc. Not offered in the Cave. */
  private craftBoard!: CraftBoard;
  private panelCraft!: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, hint = "") {
    this.scene = scene;
    const pad = SCREEN_MARGIN;

    scene.add
      .rectangle(pad, pad + 8, 140, 14, Theme.bg, 0.85)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(this.depth)
      .setStrokeStyle(1, Theme.inkMuted, 0.5);

    this.barFill = scene.add
      .rectangle(pad + 2, pad + 8, 136, 10, Theme.danger, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 1);

    this.hpText = scene.add
      .text(pad + 148, pad, "", {
        fontFamily: Fonts.body,
        fontSize: "14px",
        color: Theme.ink,
      })
      .setScrollFactor(0)
      .setDepth(this.depth);

    this.makePackButton(pad + 22, pad + 48);
    this.makeSoundButton();
    this.makeInventoryPanel(pad, pad + 72);

    // Toast-only line (right of pack). Starts empty — never a permanent banner.
    this.hintText = scene.add
      .text(pad + 52, pad + 30, hint, {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        backgroundColor: "#1A141099",
        padding: { x: 6, y: 3 },
        wordWrap: { width: scene.scale.width - pad - 64 },
      })
      .setScrollFactor(0)
      .setDepth(this.depth);

    if (hint) {
      // Rare constructor toast — auto-clear so it never sticks
      this.flash(hint, 2200);
    }

    this.pocketWatch = new PocketWatchHud(scene);
    this.craftBoard = new CraftBoard(scene);
    this.refresh();

    // Removable DEBUG cheats — delete DebugPanel.ts + this call to remove
    mountDebugPanel(scene, {
      onRefresh: () => this.refresh(),
      onFlash: (msg) => this.flash(msg),
    });
  }

  private makePackButton(cx: number, cy: number): void {
    const bg = this.scene.add
      .rectangle(cx, cy, 44, 44, Theme.panelRaised, 0.95)
      .setStrokeStyle(2, Theme.accent, 1)
      .setScrollFactor(0)
      .setDepth(this.depth + 2)
      .setInteractive({ useHandCursor: true });

    this.scene.add
      .image(cx, cy - 2, "icon-backpack")
      .setDisplaySize(28, 28)
      .setScrollFactor(0)
      .setDepth(this.depth + 3);

    this.packBadge = this.scene.add
      .text(cx + 14, cy + 14, "", {
        fontFamily: Fonts.body,
        fontSize: "10px",
        color: Theme.ink,
        backgroundColor: "#1A1410aa",
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 4);

    bg.on("pointerdown", () => {
      GameAudio.play("uiTap");
      this.togglePanel();
    });
  }

  /** Top-right speaker: music + effects → effects only → silent. */
  private makeSoundButton(): void {
    const cx = this.scene.scale.width - SCREEN_MARGIN - 20;
    const cy = SCREEN_MARGIN + 70;
    const bg = this.scene.add
      .rectangle(cx, cy, 40, 40, Theme.panelRaised, 0.85)
      .setStrokeStyle(2, Theme.accent, 0.8)
      .setScrollFactor(0)
      .setDepth(this.depth + 2)
      .setInteractive({ useHandCursor: true });
    const icon = this.scene.add
      .text(cx, cy, "", { fontFamily: Fonts.body, fontSize: "18px", color: Theme.ink })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 3);
    const draw = () => {
      const m = GameAudio.getMode();
      icon.setText(m === "full" ? "♫" : m === "sfx" ? "FX" : "✕");
      icon.setAlpha(m === "off" ? 0.6 : 1);
    };
    draw();
    bg.on("pointerdown", () => {
      const m = GameAudio.cycleMode();
      draw();
      GameAudio.play("uiTap");
      this.flash(
        m === "full" ? "Music and sound on" : m === "sfx" ? "Sound effects only" : "Sound off",
        1400,
        { keepPanel: true },
      );
    });
  }

  private makeInventoryPanel(x: number, y: number): void {
    const width = Math.min(220, this.scene.scale.width - SCREEN_MARGIN * 2);
    // Tall enough for capacity line + several icon rows
    const height = 188;
    this.panelX = x;
    this.panelY = y;
    this.panelW = width;

    this.panelChrome = drawBoardChrome(this.scene, {
      x,
      y,
      width,
      height,
      depth: this.depth + 5,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    this.panelChrome.setVisible(false);

    // Invisible hit plate so taps don't fall through to the world
    this.panelHit = this.scene.add
      .rectangle(x, y, width, height, Theme.bg, 0.001)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(this.depth + 5)
      .setInteractive()
      .setVisible(false);

    this.panelTitle = this.scene.add
      .text(x + 14, y + 8, "Backpack", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
      })
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(false);

    this.panelCap = this.scene.add
      .text(x + 14, y + BOARD_HEADER_H + 8, "", {
        fontFamily: Fonts.body,
        fontSize: "12px",
        color: Theme.inkMutedCss,
      })
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(false);

    this.panelClose = this.scene.add
      .text(x + width - 14, y + 8, "✕", {
        fontFamily: Fonts.body,
        fontSize: "14px",
        color: Theme.inkMutedCss,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    // Craft entry sits in the pack header — a torch before the Cave needs no NPC.
    this.panelCraft = this.scene.add
      .text(x + width - 44, y + 6, "Craft", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.accentCss,
        padding: { x: 8, y: 6 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    this.panelCraft.on("pointerdown", () => this.openCraft());

    this.panelClose.on("pointerdown", () => this.setPanelOpen(false));
    this.panelHit.on("pointerdown", () => {
      /* swallow taps so they don't hit the world */
    });
  }

  private togglePanel(): void {
    this.setPanelOpen(!this.panelOpen);
  }

  /** D4 Stash browse — open the pack panel from a world verb. */
  openPack(): void {
    this.setPanelOpen(true);
  }

  isCraftOpen(): boolean {
    return this.craftBoard.isOpen();
  }

  private openCraft(): void {
    if (this.scene.scene.key === "Dungeon") {
      this.flash("Craft before you head into the Cave.", 1800, {
        keepPanel: true,
      });
      return;
    }
    this.setPanelOpen(false);
    this.craftBoard.show(
      () => {
        this.panelInvSig = "";
        this.refresh();
      },
      { portable: true },
    );
  }

  isPackOpen(): boolean {
    return this.panelOpen;
  }

  private setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.panelChrome.setVisible(open);
    this.panelHit.setVisible(open);
    this.panelTitle.setVisible(open);
    this.panelCap.setVisible(open);
    this.panelClose.setVisible(open);
    this.panelCraft.setVisible(open);
    for (const row of this.panelRows) row.setVisible(open);
    // Toast sits above the pack sheet (y≈pad+30 vs panel y≈pad+72) — keep it
    // visible so Stash browse can confirm with a capacity flash.
    if (!open) this.hintText.setVisible(true);
    if (open) {
      // Force a rebuild on open so rows match current inventory
      this.panelInvSig = "";
      this.refreshPanelBody();
    }
  }

  private clearPanelRows(): void {
    for (const row of this.panelRows) row.destroy();
    this.panelRows = [];
  }

  /** Stable signature of pack contents — capacity + mat + consumable counts. */
  private inventorySignature(): string {
    const { inventory, consumables } = GameState.data;
    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    const mats = (Object.keys(MATERIALS) as MaterialId[])
      .map((k) => `${k}:${inventory[k] ?? 0}`)
      .join(",");
    const eats = CONSUMABLE_IDS.map(
      (k) => `${k}:${consumables[k] ?? 0}`,
    ).join(",");
    const keys = this.keyItemTitles().join(",");
    return `${used}/${cap}|${mats}|${eats}|${keys}`;
  }

  /** Plans, sketches and notes the player has found (never take pack space). */
  private keyItemTitles(): string[] {
    const found = GameState.data.blueprints.found.map(
      (id) => DISCOVERY_SCRAPS[id]?.title ?? id,
    );
    const plans = GameState.data.blueprints.unlocked.map(
      (id) => BLUEPRINT_SCRAPS[id]?.title ?? id,
    );
    return [...found, ...plans];
  }

  private refreshPanelBody(): void {
    const sig = this.inventorySignature();
    if (sig === this.panelInvSig) return;
    this.panelInvSig = sig;

    const { inventory, consumables } = GameState.data;
    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    this.panelCap.setText(`Pack space: ${used}/${cap}`);
    this.clearPanelRows();

    const held = (Object.keys(MATERIALS) as MaterialId[]).filter(
      (k) => inventory[k] > 0,
    );
    const heldEats = CONSUMABLE_IDS.filter((k) => (consumables[k] ?? 0) > 0);
    const rowsTop = this.panelY + BOARD_HEADER_H + 28;
    const keyItems = this.keyItemTitles();
    if (held.length === 0 && heldEats.length === 0 && keyItems.length === 0) {
      const empty = this.scene.add
        .text(this.panelX + 14, rowsTop, "Empty. Gather materials in the Forest or the Cave.", {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
          wordWrap: { width: this.panelW - 28 },
        })
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      this.panelRows.push(empty);
      return;
    }

    let rowY = rowsTop;
    for (const k of heldEats) {
      rowY = this.addConsumableRow(k, consumables[k] ?? 0, rowY);
    }
    for (const k of held) {
      const icon = this.scene.add
        .image(this.panelX + 22, rowY + 8, materialIconKey(k))
        .setDisplaySize(16, 16)
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      const label = this.scene.add
        .text(this.panelX + 36, rowY, `${MATERIALS[k].name}  ${inventory[k]}`, {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
        })
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      this.panelRows.push(icon, label);
      rowY += 20;
    }
    if (keyItems.length > 0) {
      rowY += 8;
      const head = this.scene.add
        .text(this.panelX + 14, rowY, "Key items", {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.accentCss ?? Theme.ink,
        })
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setVisible(this.panelOpen);
      this.panelRows.push(head);
      rowY += 20;
      for (const title of keyItems) {
        const row = this.scene.add
          .text(this.panelX + 22, rowY, title, {
            fontFamily: Fonts.body,
            fontSize: "13px",
            color: Theme.ink,
          })
          .setScrollFactor(0)
          .setDepth(this.depth + 6)
          .setVisible(this.panelOpen);
        this.panelRows.push(row);
        rowY += 20;
      }
    }
  }

  /** Tap food/drink rows to soft-heal (separate from free Saloon Sip). */
  private addConsumableRow(
    id: ConsumableId,
    count: number,
    rowY: number,
  ): number {
    const def = CONSUMABLES[id];
    const icon = this.scene.add
      .image(this.panelX + 22, rowY + 8, consumableIconKey(id))
      .setDisplaySize(16, 16)
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(this.panelOpen);
    const label = this.scene.add
      .text(
        this.panelX + 36,
        rowY,
        `${def.name}  ${count}  · tap to heal ${def.heal} HP`,
        {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
        },
      )
      .setScrollFactor(0)
      .setDepth(this.depth + 6)
      .setVisible(this.panelOpen)
      .setInteractive({ useHandCursor: true });
    label.on("pointerdown", () => {
      const result = GameState.useConsumable(id);
      if (!result.ok) {
        this.flash(result.message, 1800, { keepPanel: true });
        return;
      }
      this.flash(result.toast, 1800, { keepPanel: true });
      this.panelInvSig = "";
      this.refreshPanelBody();
      this.refresh();
    });
    this.panelRows.push(icon, label);
    return rowY + 22;
  }

  /**
   * Clear the toast line. Kept for call-site compatibility — do NOT use this
   * for "A · …" interaction prompts (those belong on InteractPrompt).
   */
  setHint(text: string): void {
    if (text) {
      // Accidental non-empty calls become short toasts, never sticky labels
      this.flash(text);
      return;
    }
    this.hintClearAt = 0;
    this.scene.tweens.killTweensOf(this.hintText);
    this.hintText.setAlpha(1);
    this.hintText.setText("");
    this.hintText.setVisible(!this.panelOpen);
  }

  /**
   * Short toast — auto-clears so it never sits as a permanent label.
   * Pass `keepPanel: true` for Stash browse (pack stays open; toast confirms).
   */
  flash(
    message: string,
    holdMs = 2200,
    opts?: { keepPanel?: boolean },
  ): void {
    if (this.panelOpen && !opts?.keepPanel) this.setPanelOpen(false);
    this.hintText.setVisible(true);
    this.hintText.setAlpha(1);
    this.hintText.setText(message);
    this.hintClearAt = this.scene.time.now + holdMs;
    this.scene.tweens.killTweensOf(this.hintText);
    this.scene.tweens.add({
      targets: this.hintText,
      alpha: 0.35,
      yoyo: true,
      duration: 180,
      repeat: 2,
      onComplete: () => this.hintText.setAlpha(1),
    });
  }

  refresh(): void {
    const { hp, maxHp } = GameState.data;
    const ratio = maxHp > 0 ? hp / maxHp : 0;
    this.barFill.width = Math.max(0, 136 * ratio);
    // Low HP reads dried-blood danger; otherwise brass-warm fill
    this.barFill.setFillStyle(ratio <= 0.3 ? Theme.danger : Theme.accent, 1);
    this.hpText.setText(`HP ${hp}/${maxHp}`);

    const cap = GameState.inventoryCap();
    const used = GameState.totalItems();
    this.packBadge.setText(`${used}`);
    this.packBadge.setColor(used >= cap ? Theme.dangerCss : Theme.ink);

    if (this.hintClearAt > 0 && this.scene.time.now >= this.hintClearAt) {
      this.hintClearAt = 0;
      this.hintText.setText("");
    }

    this.pocketWatch.refresh();
    if (this.panelOpen) this.refreshPanelBody();
  }
}
