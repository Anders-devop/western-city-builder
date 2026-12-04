/**
 * Smith Tip + soft Edge (WES-116) — once-per-period consult beyond Craft.
 * Spec: docs/design/wes-116-smith-soft-repair-tip-kickoff.md
 * Reuses Craft gate; no forge minigame; no Prosperity edits.
 */

import {
  canAfford,
  formatMissingMaterials,
  payCost,
  type Inventory,
} from "../data/materials";
import { GameState } from "../GameState";
import { getTownCycleIndex, getTownPeriod } from "./townTime";

/** Soft Edge heal — smaller than Saloon sip; mats→care, not Rest. */
export const SMITH_EDGE_HEAL = 5;

export const SMITH_EDGE_ORE_COST: Partial<Inventory> = { ore: 1 };
export const SMITH_EDGE_SCRAP_COST: Partial<Inventory> = { scrap: 2 };

/** Stamp so Tip / Edge reset each Day / Evening / Night beat. */
export function currentSmithStamp(nowMs = Date.now()): string {
  return `${getTownCycleIndex(nowMs)}:${getTownPeriod(nowMs)}`;
}

export function canSmithTipThisPeriod(): boolean {
  return GameState.data.interiorVerbs.lastSmithTipStamp !== currentSmithStamp();
}

export function canSmithEdgeThisPeriod(): boolean {
  return (
    GameState.data.interiorVerbs.lastSmithEdgeStamp !== currentSmithStamp()
  );
}

export function markSmithTipUsed(): void {
  GameState.data.interiorVerbs.lastSmithTipStamp = currentSmithStamp();
  GameState.save();
}

export function markSmithEdgeUsed(): void {
  GameState.data.interiorVerbs.lastSmithEdgeStamp = currentSmithStamp();
  GameState.save();
}

/** Short Cave / forge nudges — Board body or toast; once per period. */
const SMITH_TIPS = [
  "Canyon ore sings for tools — Forest wood alone won't cut it.",
  "Whetstone before the dark — Cave hits harder when the edge is true.",
  "Watch the dark — torch first, then the deep floors.",
] as const;

/**
 * Pick a tip for this period (stable within the stamp, rotates across periods).
 */
export function smithTipForPeriod(nowMs = Date.now()): string {
  const stamp = currentSmithStamp(nowMs);
  let hash = 0;
  for (let i = 0; i < stamp.length; i++) {
    hash = (hash + stamp.charCodeAt(i) * (i + 1)) % 997;
  }
  return SMITH_TIPS[hash % SMITH_TIPS.length]!;
}

export type SmithEdgePay = "ore" | "scrap";

export interface SmithEdgeQuote {
  pay: SmithEdgePay;
  cost: Partial<Inventory>;
  label: string;
  afford: boolean;
}

/** Ore 1 preferred when both affordable; scrap 2 as alternate. */
export function smithEdgeQuotes(): SmithEdgeQuote[] {
  const inv = GameState.data.inventory;
  return [
    {
      pay: "ore",
      cost: SMITH_EDGE_ORE_COST,
      label: "1 Ore",
      afford: canAfford(inv, SMITH_EDGE_ORE_COST),
    },
    {
      pay: "scrap",
      cost: SMITH_EDGE_SCRAP_COST,
      label: "2 Scrap",
      afford: canAfford(inv, SMITH_EDGE_SCRAP_COST),
    },
  ];
}

export interface SmithTipResult {
  ok: boolean;
  tip: string;
  toast: string;
}

/** Free Tip once per town period when the forge is open. */
export function trySmithTip(): SmithTipResult {
  if (!GameState.canOpenCraftBench()) {
    return {
      ok: false,
      tip: "",
      toast: "Smith's away — come back when the forge is open.",
    };
  }
  if (!canSmithTipThisPeriod()) {
    return {
      ok: false,
      tip: "",
      toast: "Already spun that yarn this period.",
    };
  }
  const tip = smithTipForPeriod();
  markSmithTipUsed();
  return { ok: true, tip, toast: tip };
}

export interface SmithEdgeResult {
  ok: boolean;
  healed: number;
  hp: number;
  maxHp: number;
  toast: string;
  paid?: Partial<Inventory>;
}

/**
 * Soft Edge — spend ore 1 or scrap 2 for +5 HP once per period.
 * Stamp only on successful pay+heal. Full HP: "Edge is fine", no stamp, no mats.
 */
export function trySmithEdge(pay: SmithEdgePay): SmithEdgeResult {
  const { hp, maxHp } = GameState.data;

  if (!GameState.canOpenCraftBench()) {
    return {
      ok: false,
      healed: 0,
      hp,
      maxHp,
      toast: "Smith's away — come back when the forge is open.",
    };
  }

  if (!canSmithEdgeThisPeriod()) {
    return {
      ok: false,
      healed: 0,
      hp,
      maxHp,
      toast: "Edge already true this period.",
    };
  }

  if (hp >= maxHp) {
    // Do not stamp — player can Edge later this period after taking damage
    return {
      ok: false,
      healed: 0,
      hp,
      maxHp,
      toast: "Edge is fine",
    };
  }

  const cost =
    pay === "ore" ? SMITH_EDGE_ORE_COST : SMITH_EDGE_SCRAP_COST;
  if (!canAfford(GameState.data.inventory, cost)) {
    return {
      ok: false,
      healed: 0,
      hp,
      maxHp,
      toast: `Short: ${formatMissingMaterials(GameState.data.inventory, cost)}.`,
    };
  }

  GameState.data.inventory = payCost(GameState.data.inventory, cost);
  const healed = Math.min(SMITH_EDGE_HEAL, maxHp - hp);
  GameState.data.hp = hp + healed;
  markSmithEdgeUsed();
  GameState.save();

  return {
    ok: true,
    healed,
    hp: GameState.data.hp,
    maxHp,
    toast: `Edge true · +${healed} HP`,
    paid: cost,
  };
}
