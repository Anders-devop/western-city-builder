/**
 * Removable on-screen DEBUG panel (phone-friendly).
 *
 * To delete later:
 *  1. Delete this file (src/game/debug/DebugPanel.ts)
 *  2. Remove the mountDebugPanel(...) call in Hud.ts
 *  3. Remove the mountDebugPanel(...) call in BuildScene.ts
 *
 * Flip DEBUG_PANEL to false to hide without deleting.
 */

import Phaser from "phaser";
import { GameAudio } from "../audio/GameAudio";
import { GameState } from "../GameState";
import {
  caravanPolicyLabel,
} from "../systems/caravanArrival";
import {
  getMoonPhase,
  getTownPeriod,
  setMoonPhaseOverride,
  setTownPeriodOverride,
  townPeriodLabel,
  type MoonPhase,
  type TownPeriod,
} from "../systems/townTime";

/** Master switch — set false (or delete this file + mounts) to kill the panel. */
export const DEBUG_PANEL = true;

const FLOORS = [1, 3, 5, 7] as const;

type DebugGroup = "basics" | "world" | "items" | "buildings" | "people" | "checks";
const GROUPS: { id: DebugGroup; label: string; color: number }[] = [
  { id: "basics", label: "Basics", color: 0x3a5a28 },
  { id: "world", label: "Time & world", color: 0x2a5a5a },
  { id: "items", label: "Items & plans", color: 0x5a4828 },
  { id: "buildings", label: "Buildings", color: 0x5a3a18 },
  { id: "people", label: "Residents", color: 0x3a4a2a },
  { id: "checks", label: "Checks", color: 0x3a3a50 },
];
const DEPTH = 1200;

export interface DebugPanelHooks {
  /** Refresh HUD / scene UI after a cheat changes state. */
  onRefresh?: () => void;
  /** Optional toast (uses Hud.flash when available). */
  onFlash?: (message: string) => void;
}

/**
 * Mount the DEBUG control on a scene. No-op when DEBUG_PANEL is false.
 * Safe to call once per scene create().
 */
export function mountDebugPanel(
  scene: Phaser.Scene,
  hooks: DebugPanelHooks = {},
): void {
  if (!DEBUG_PANEL) return;
  new DebugPanel(scene, hooks);
}

class DebugPanel {
  private scene: Phaser.Scene;
  private hooks: DebugPanelHooks;
  private open = false;
  /** null = home list of groups; otherwise one group's cheats. */
  private view: DebugGroup | null = null;
  private panelRoot: Phaser.GameObjects.GameObject[] = [];
  private btnBg!: Phaser.GameObjects.Rectangle;
  /** Tear down scroll listeners when the panel closes. */
  private scrollCleanup: (() => void) | null = null;

  constructor(scene: Phaser.Scene, hooks: DebugPanelHooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.makeToggle();
  }

  private makeToggle(): void {
    const { height } = this.scene.scale;
    // Slim tab on the left edge, mid-screen: clear of the HUD, minimap,
    // joystick and action buttons.
    const cx = 13;
    const cy = Math.round(height * 0.42);

    this.btnBg = this.scene.add
      .rectangle(cx, cy, 26, 44, 0x3a2010, 0.7)
      .setStrokeStyle(1, 0xe8a050, 0.7)
      .setScrollFactor(0)
      .setDepth(DEPTH)
      .setInteractive({ useHandCursor: true });

    this.scene.add
      .text(cx, cy, "⚙", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "16px",
        color: "#ffe0a0",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH + 1);

    this.btnBg.on("pointerdown", () => this.toggle());
  }

  private toggle(): void {
    if (this.open) this.closePanel();
    else {
      this.view = null;
      this.openPanel();
    }
  }

  private closePanel(): void {
    this.open = false;
    this.scrollCleanup?.();
    this.scrollCleanup = null;
    for (const g of this.panelRoot) g.destroy();
    this.panelRoot = [];
  }

  private openPanel(): void {
    this.open = true;
    const { width, height } = this.scene.scale;
    const panelW = Math.min(280, width - 24);
    // Fit inside the phone viewport; body scrolls when cheats overflow
    const y = 56;
    const panelH = Math.max(220, Math.min(700, height - y - 16));
    const x = (width - panelW) / 2;
    const headerH = 40;
    const scrollTop = y + headerH;
    const scrollH = panelH - headerH - 8;

    const bg = this.scene.add
      .rectangle(x, y, panelW, panelH, 0x1a1410, 0.96)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0xe8a050, 0.85)
      .setScrollFactor(0)
      .setDepth(DEPTH + 2)
      .setInteractive();
    bg.on("pointerdown", () => {
      /* swallow so world / drag-move don't get the tap */
    });
    this.panelRoot.push(bg);

    const floorNow = GameState.data.dungeon.currentFloor;
    const title = this.scene.add
      .text(
        x + 12,
        y + 10,
        this.view
          ? `DEBUG · ${GROUPS.find((g) => g.id === this.view)!.label}`
          : `DEBUG · floor ${floorNow}`,
        {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "15px",
          color: "#ffe0a0",
        },
      )
      .setScrollFactor(0)
      .setDepth(DEPTH + 4);
    this.panelRoot.push(title);

    const close = this.scene.add
      .text(x + panelW - 12, y + 10, "✕", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "16px",
        color: "#c4a574",
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH + 4)
      .setInteractive({ useHandCursor: true });
    close.on("pointerdown", () => this.closePanel());
    this.panelRoot.push(close);

    // Scrollable cheat list — clipped so 390×780 can reach Wipe / Rust / Wanted
    const content = this.scene.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH + 3);
    this.panelRoot.push(content);

    const maskGfx = this.scene.make.graphics({ x: 0, y: 0 });
    maskGfx.setScrollFactor(0);
    maskGfx.fillStyle(0xffffff, 1);
    maskGfx.fillRect(x + 2, scrollTop, panelW - 4, scrollH);
    content.setMask(maskGfx.createGeometryMask());
    this.panelRoot.push(maskGfx);

    /** Ignore tap if the finger moved — that was a scroll. */
    const TAP_SLOP = 10;
    let dragPointerId: number | null = null;
    let dragLastY = 0;
    let dragMoved = 0;
    let contentY = 0;
    let contentH = 0;

    const clampScroll = (nextY: number): number => {
      const minY = Math.min(0, scrollH - contentH);
      return Phaser.Math.Clamp(nextY, minY, 0);
    };

    const applyScroll = (nextY: number): void => {
      contentY = clampScroll(nextY);
      content.y = contentY;
    };

    const onPointerDown = (pointer: Phaser.Input.Pointer): void => {
      if (dragPointerId !== null) return;
      if (
        pointer.x < x ||
        pointer.x > x + panelW ||
        pointer.y < scrollTop ||
        pointer.y > scrollTop + scrollH
      ) {
        return;
      }
      dragPointerId = pointer.id;
      dragLastY = pointer.y;
      dragMoved = 0;
    };

    const onPointerMove = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.id !== dragPointerId) return;
      const dy = pointer.y - dragLastY;
      dragLastY = pointer.y;
      dragMoved += Math.abs(dy);
      applyScroll(contentY + dy);
    };

    const onPointerUp = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.id !== dragPointerId) return;
      dragPointerId = null;
    };

    const onWheel = (
      pointer: Phaser.Input.Pointer,
      _currentlyOver: unknown,
      _dx: number,
      dy: number,
    ): void => {
      if (
        pointer.x < x ||
        pointer.x > x + panelW ||
        pointer.y < y ||
        pointer.y > y + panelH
      ) {
        return;
      }
      applyScroll(contentY - dy);
    };

    this.scene.input.on("pointerdown", onPointerDown);
    this.scene.input.on("pointermove", onPointerMove);
    this.scene.input.on("pointerup", onPointerUp);
    this.scene.input.on("wheel", onWheel);
    this.scrollCleanup = () => {
      this.scene.input.off("pointerdown", onPointerDown);
      this.scene.input.off("pointermove", onPointerMove);
      this.scene.input.off("pointerup", onPointerUp);
      this.scene.input.off("wheel", onWheel);
      content.clearMask(true);
    };

    /** True when the last gesture was a drag, not a tap. */
    const wasDrag = (): boolean => dragMoved > TAP_SLOP;

    let rowY = scrollTop + 4;
    const addBtn = (
      label: string,
      color: number,
      action: () => void,
    ): void => {
      const btn = this.scene.add
        .text(x + panelW / 2, rowY, label, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#fff8e7",
          backgroundColor: `#${color.toString(16).padStart(6, "0")}`,
          padding: { x: 14, y: 10 },
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      btn.on("pointerup", () => {
        if (wasDrag()) return;
        action();
      });
      content.add(btn);
      rowY += 44;
    };

    const view = this.view;
    const inView = (g: DebugGroup): boolean => view === g;

    if (view === null) {
      for (const g of GROUPS) {
        addBtn(g.label + "  ›", g.color, () => {
          this.view = g.id;
          this.closePanel();
          this.openPanel();
        });
      }
    } else {
      addBtn("‹ Back", 0x2a2218, () => {
        this.view = null;
        this.closePanel();
        this.openPanel();
      });
    }

    if (inView("basics")) {
    addBtn("Fill pack ×100", 0x3a5a28, () => this.fillPack());
    addBtn("Full heal", 0x2a5a5a, () => this.fullHeal());
    addBtn(
      GameAudio.isMuted() ? "Unmute audio" : "Mute audio",
      0x3a3a50,
      () => this.toggleAudioMute(),
    );

    }

    if (inView("world")) {
    // Floor row — four compact taps
    const floorLabel = this.scene.add
      .text(x + 12, rowY, "Dungeon floor", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#a89070",
      })
      .setScrollFactor(0);
    content.add(floorLabel);
    rowY += 22;

    const gap = 8;
    const cellW = (panelW - 24 - gap * (FLOORS.length - 1)) / FLOORS.length;
    FLOORS.forEach((floor, i) => {
      const cx = x + 12 + i * (cellW + gap) + cellW / 2;
      const cell = this.scene.add
        .text(cx, rowY, `F${floor}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "15px",
          color: "#fff8e7",
          backgroundColor: "#5a3a22",
          padding: { x: 12, y: 10 },
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      cell.on("pointerup", () => {
        if (wasDrag()) return;
        this.setFloor(floor);
      });
      content.add(cell);
    });
    rowY += 52;

    }

    if (inView("basics")) {
    addBtn("Reset continue streak", 0x4a3a28, () => this.resetStreak());

    }

    if (inView("world")) {
    const timeLabel = this.scene.add
      .text(x + 12, rowY, `Town time · ${townPeriodLabel(getTownPeriod())}`, {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#a89070",
      })
      .setScrollFactor(0);
    content.add(timeLabel);
    rowY += 22;

    const periods: TownPeriod[] = ["day", "evening", "night"];
    const pGap = 8;
    const pW = (panelW - 24 - pGap * (periods.length - 1)) / periods.length;
    periods.forEach((period, i) => {
      const cx = x + 12 + i * (pW + pGap) + pW / 2;
      const cell = this.scene.add
        .text(cx, rowY, townPeriodLabel(period), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#fff8e7",
          backgroundColor: "#3a2a18",
          padding: { x: 8, y: 10 },
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      cell.on("pointerup", () => {
        if (wasDrag()) return;
        this.setTownPeriod(period);
      });
      content.add(cell);
    });
    rowY += 52;

    // WES-99 moon pin — outdoor Night wash Try Live
    const moons: MoonPhase[] = ["new", "waxing", "full", "waning"];
    const moonNow = getMoonPhase();
    const mGap = 6;
    const mW = (panelW - 24 - mGap * (moons.length - 1)) / moons.length;
    moons.forEach((phase, i) => {
      const cx = x + 12 + i * (mW + mGap) + mW / 2;
      const on = phase === moonNow;
      const cell = this.scene.add
        .text(cx, rowY, phase, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: "#fff8e7",
          backgroundColor: on ? "#5a4820" : "#2a2218",
          padding: { x: 4, y: 8 },
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      cell.on("pointerup", () => {
        if (wasDrag()) return;
        setMoonPhaseOverride(phase);
        this.flash(`Moon: ${phase}`);
        this.closePanel();
        const key = this.scene.scene.key;
        // Restart Town/Forest so Night wash + watch rim pick up the moon
        if (key === "Town" || key === "Interior") {
          this.scene.time.delayedCall(80, () => {
            this.scene.scene.start("Town", { skipHeal: true });
          });
          return;
        }
        if (key === "Forage") {
          this.scene.time.delayedCall(80, () => {
            this.scene.scene.restart();
          });
          return;
        }
        this.hooks.onRefresh?.();
      });
      content.add(cell);
    });
    rowY += 44;

    }

    if (inView("items")) {
    addBtn("Craft: watch", 0x5a4828, () => {
      GameState.debugGrantPocketWatch();
      this.flash("Pocket watch granted");
      this.hooks.onRefresh?.();
      this.closePanel();
    });
    addBtn("Craft: torch", 0x5a3a20, () => {
      GameState.debugGrantTorch();
      this.flash("Torch ready for Cave");
      this.hooks.onRefresh?.();
      this.closePanel();
    });
    addBtn("Craft: wall kit×2", 0x4a3820, () => {
      GameState.debugGrantWallLanternKits(2);
      this.flash("Wall lantern kits +2");
      this.hooks.onRefresh?.();
      this.closePanel();
    });
    addBtn("Cave: clear lanterns", 0x3a2a18, () => {
      GameState.debugClearWallLanterns();
      this.flash("Wall lanterns cleared");
      this.closePanel();
      if (this.scene.scene.key === "Dungeon") {
        this.scene.time.delayedCall(80, () => this.scene.scene.restart());
      }
    });

    }

    if (inView("basics")) {
    addBtn("Reset first-run flags", 0x4a3a50, () => this.resetTutorial());

    }

    if (inView("world")) {
    // Caravan A/B — Anders phone test (persists in save)
    const policy = GameState.getCaravanPolicy();
    addBtn(
      `Caravan: ${caravanPolicyLabel(policy)}`,
      0x4a3a28,
      () => this.toggleCaravanPolicy(),
    );

    }

    if (inView("buildings")) {
    // Lure C Try Live cheats
    addBtn("Lure: force ready", 0x5a3a18, () => this.forceLure());
    addBtn("Workshop: force ready", 0x5a4820, () => this.forceWorkshop());
    addBtn("Trading Post: force ready", 0x5a4a28, () => this.forceTradingPost());
    addBtn("Watchtower: complete", 0x4a4830, () => this.forceWatchtower());
    addBtn("Lure: skip stage", 0x4a3a28, () => this.skipLureStage());
    addBtn("Lure: force finish", 0x3a4a28, () => this.forceLureFinish());
    addBtn("Lure: reset", 0x4a2a28, () => this.resetLure());
    }

    if (inView("people")) {
    // Barkeeper trade — settle Saloon + mats for food/drink Board
    addBtn("Barkeeper: settle", 0x5a4020, () => this.forceBarkeeper());
    }

    if (inView("buildings")) {
    // A2 Tier-2 improve — ops at T1 then start / finish upgrade
    addBtn("Ops T1: ready", 0x3a4a38, () => this.forceOpsT1());
    addBtn("Upgrade: start/fin", 0x2a4a38, () => this.forceUpgrade());
    }

    if (inView("people")) {
    // D3 Regular — settle cabin / clear for passers-by checks
    addBtn("Rust: settle", 0x5a4828, () => this.forceRust());
    addBtn("Rust: clear", 0x4a3020, () => this.clearRust());
    // WES-100 second Regular
    addBtn("Cal: settle", 0x5a4030, () => this.forceCal());
    addBtn("Cal: clear", 0x4a3428, () => this.clearCal());
    // D6 Wanted board — pin ore haul + seed canyon mats
    addBtn("Wanted: ready", 0x5a3a28, () => this.seedWanted());
    // Immigrant wants v1 — barkeeper Well layout + porch lantern
    addBtn("Want: complete", 0x3a4a2a, () => this.forceBarkeeperWant());
    addBtn("Want: clear", 0x4a3028, () => this.clearBarkeeperWant());
    // Soft multi-want — Cal Well near cabin
    addBtn("Cal want: complete", 0x3a4a3a, () => this.forceCalWant());
    addBtn("Cal want: clear", 0x4a3430, () => this.clearCalWant());
    }

    if (inView("checks")) {
    // WES-87 soft prosperity — show score / force Settled / recompute
    addBtn("Prosper: status", 0x3a4a38, () => this.prosperityStatus());
    addBtn("Prosper: Settled", 0x2a4a3a, () => this.forceProsperity(45));
    addBtn("Prosper: recompute", 0x3a3a28, () => this.recomputeProsperity());
    // Roads matter — linked landmarks yes/no
    addBtn("Roads: linked?", 0x3a4838, () => this.roadsLinkedStatus());
    }

    if (inView("buildings")) {
    // Demolish / soft sell-back — tear nearest finished landmark
    addBtn("Demolish: force", 0x5a3028, () => this.forceDemolish());
    }

    if (inView("items")) {
    // D4g blueprint scraps — Floor 3 / all milestone unlocks
    addBtn("Blueprint: F3", 0x4a3a28, () => this.unlockBlueprint(false));
    addBtn("Blueprint: all", 0x3a4a28, () => this.unlockBlueprint(true));

    }

    if (inView("basics")) {
      addBtn("Wipe save", 0x6b2020, () => this.wipeSave());
    }

    // Bottom pad so the last button isn't flush against the clip edge
    contentH = rowY + 12 - scrollTop;
    applyScroll(0);
  }

  private toggleCaravanPolicy(): void {
    const msg = GameState.toggleCaravanPolicy();
    this.flash(msg);
    this.closePanel();
    // Rebuild so pad unlock / hard-block catalog refresh immediately
    this.restartAfterLure(msg);
  }

  private seedWanted(): void {
    const msg = GameState.debugSeedWantedReady();
    this.flash(msg);
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private unlockBlueprint(all: boolean): void {
    const msg = GameState.debugUnlockBlueprints(all);
    this.flash(msg);
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private forceLure(): void {
    const msg = GameState.debugForceLureReady();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceBarkeeper(): void {
    const msg = GameState.debugForceBarkeeperSettled();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceWorkshop(): void {
    const msg = GameState.debugForceWorkshopReady();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceTradingPost(): void {
    const msg = GameState.debugForceTradingPostReady();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceWatchtower(): void {
    const msg = GameState.debugForceWatchtowerComplete();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceOpsT1(): void {
    const msg = GameState.debugForceOpsTier1Ready();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceUpgrade(): void {
    const msg = GameState.debugForceUpgradeStart();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private skipLureStage(): void {
    const msg = GameState.debugSkipConstructStage();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceLureFinish(): void {
    const msg = GameState.debugForceFinishConstruction();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private resetLure(): void {
    const msg = GameState.debugResetLure();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceRust(): void {
    const msg = GameState.debugForceRustSettle();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private clearRust(): void {
    const msg = GameState.debugClearRust();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceCal(): void {
    const msg = GameState.debugForceCalSettle();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private clearCal(): void {
    const msg = GameState.debugClearCal();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceBarkeeperWant(): void {
    const msg = GameState.debugForceBarkeeperWantComplete();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private clearBarkeeperWant(): void {
    const msg = GameState.debugClearBarkeeperWant();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private forceCalWant(): void {
    const msg = GameState.debugForceCalWantComplete();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private clearCalWant(): void {
    const msg = GameState.debugClearCalWant();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private prosperityStatus(): void {
    const msg = GameState.debugProsperityStatus();
    this.flash(msg);
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private forceProsperity(score: number): void {
    const msg = GameState.debugForceProsperityScore(score);
    this.flash(msg);
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private recomputeProsperity(): void {
    const result = GameState.recomputeProsperity({ persist: true });
    const msg = GameState.debugProsperityStatus();
    this.flash(
      result.toasts[0] ? `${msg} · ${result.toasts[0]}` : msg,
    );
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private roadsLinkedStatus(): void {
    const msg = GameState.debugRoadsLinkedStatus();
    this.flash(msg);
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private forceDemolish(): void {
    const msg = GameState.debugForceDemolish();
    this.flash(msg);
    this.closePanel();
    this.restartAfterLure(msg);
  }

  private restartAfterLure(msg: string): void {
    const key = this.scene.scene.key;
    this.scene.time.delayedCall(80, () => {
      if (key === "Build") {
        this.scene.scene.restart({ flash: msg });
      } else {
        this.scene.scene.start("Town", { skipHeal: true });
      }
    });
  }

  private resetTutorial(): void {
    GameState.resetTutorialFlags();
    this.flash("First-run coach flags cleared.");
    this.closePanel();
    if (this.scene.scene.key === "Town" || this.scene.scene.key === "Interior") {
      this.scene.time.delayedCall(80, () => {
        this.scene.scene.start("Town", { skipHeal: true });
      });
    }
  }

  private setTownPeriod(period: TownPeriod): void {
    setTownPeriodOverride(period);
    this.flash(`Town time → ${townPeriodLabel(period)} (pinned).`);
    this.closePanel();
    const key = this.scene.scene.key;
    // Restart town so outdoor Mae shows/hides; leave interiors back to town
    if (key === "Town" || key === "Interior") {
      this.scene.time.delayedCall(80, () => {
        this.scene.scene.start("Town", { skipHeal: true });
      });
      return;
    }
    this.hooks.onRefresh?.();
  }

  private flash(msg: string): void {
    this.hooks.onFlash?.(msg);
  }

  /** B4: mute/unmute procedural audio (persists; no HUD speaker icon). */
  private toggleAudioMute(): void {
    const muted = GameAudio.toggleMute();
    this.flash(muted ? "Audio muted" : "Audio on");
    this.closePanel();
  }

  private fillPack(): void {
    GameState.seedAllMaterials(100);
    this.flash("Pack filled ×100 (town kept).");
    this.closePanel();
    // Build yard draws inventory once — restart so the mat line updates
    if (this.scene.scene.key === "Build") {
      this.scene.time.delayedCall(50, () => {
        this.scene.scene.restart({ flash: "Pack filled ×100 (town kept)." });
      });
      return;
    }
    this.hooks.onRefresh?.();
  }

  private fullHeal(): void {
    // DEBUG always heals even before the campfire is built
    const rested = GameState.restAtCampfire();
    if (!rested) {
      GameState.recomputeMaxHp();
      GameState.data.hp = GameState.data.maxHp;
      GameState.setStatus(null);
    }
    const cleared = rested?.clearedStatus;
    const statusBit = cleared ? ` · cleared ${cleared}` : "";
    this.flash(
      `Full heal · HP ${GameState.data.hp}/${GameState.data.maxHp}${statusBit}`,
    );
    this.closePanel();
    this.hooks.onRefresh?.();
  }

  private setFloor(floor: number): void {
    GameState.data.dungeon.currentFloor = floor;
    // Fresh dive into a chosen floor — streak would skew loot tests
    GameState.data.dungeon.continueStreak = 0;
    GameState.save();

    const key = this.scene.scene.key;
    if (key === "Dungeon") {
      this.flash(`Jumping to floor ${floor}…`);
      this.closePanel();
      // Hold long enough to read the toast, then restart on the new floor
      this.scene.time.delayedCall(450, () => {
        this.scene.scene.restart();
      });
      return;
    }

    this.flash(`Floor set to ${floor} — enter Cave to dive.`);
    this.closePanel();
    // Town / forage HUD: refresh floor toast path via flash only (no scene restart)
  }

  private resetStreak(): void {
    GameState.resetContinueStreak();
    this.flash("Continue streak reset to 0.");
    this.closePanel();
  }

  private wipeSave(): void {
    GameState.reset();
    this.flash("Save wiped — reloading town.");
    this.closePanel();
    // Do not call onRefresh — Build's refresh restarts the yard and races Town
    this.scene.time.delayedCall(120, () => {
      this.scene.scene.start("Town");
    });
  }
}
